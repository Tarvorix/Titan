import * as THREE from 'three';
import { Targetable, HeightQuery, SquadConfig } from '@/types/index';
import { Faction, FACTION_COLORS } from '@/factions/Faction';

export class Squad implements Targetable {
  private static nextId = 0;
  private readonly id: number;
  private scene: THREE.Scene;
  private faction: Faction;
  private config: SquadConfig;

  // Soldier rendering
  private instancedMesh: THREE.InstancedMesh;
  private soldierCount: number;
  private soldierOffsets: THREE.Vector3[] = [];
  private soldierDrifts: THREE.Vector3[] = [];

  // Hitbox for raycasting
  private hitboxMesh: THREE.Mesh;

  // Overhead indicator
  private indicatorGroup: THREE.Group;
  private diamondMesh: THREE.Mesh;
  private healthBarFill: THREE.Mesh;
  private healthBarBg: THREE.Mesh;

  // Position and state
  private position: THREE.Vector3;
  private health: number;
  private alive = true;
  private destroying = false;
  private destroyTimer = 0;

  // Attack
  private attackTimer = 0;

  // Emissive muzzle flash
  private flashTimer = 0;
  private readonly flashDuration = 0.1;

  // Reusable objects for per-frame calculations
  private tempMatrix = new THREE.Matrix4();
  private tempPosition = new THREE.Vector3();
  private tempDirection = new THREE.Vector3();
  private getHeightAt: HeightQuery;

  constructor(
    scene: THREE.Scene,
    position: THREE.Vector3,
    faction: Faction,
    config: SquadConfig,
    getHeightAt: HeightQuery,
  ) {
    this.id = Squad.nextId++;
    this.scene = scene;
    this.faction = faction;
    this.config = config;
    this.position = position.clone();
    this.health = config.maxHealth;
    this.soldierCount = config.maxSoldiers;
    this.getHeightAt = getHeightAt;

    const colors = FACTION_COLORS[faction];

    // Generate random soldier offsets within 4m radius cluster
    for (let i = 0; i < config.maxSoldiers; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * 4;
      this.soldierOffsets.push(new THREE.Vector3(
        Math.cos(angle) * dist,
        0,
        Math.sin(angle) * dist,
      ));
      // Random drift velocities for organic movement
      this.soldierDrifts.push(new THREE.Vector3(
        (Math.random() - 0.5) * 0.6,
        0,
        (Math.random() - 0.5) * 0.6,
      ));
    }

    // Create soldier geometry
    const soldierGeometry = new THREE.BoxGeometry(
      config.soldierWidth,
      config.soldierHeight,
      config.soldierDepth,
    );
    const soldierMaterial = new THREE.MeshStandardMaterial({
      color: colors.primary,
      roughness: 0.8,
      metalness: faction === Faction.PLAYER ? 0.2 : 0.1,
    });
    this.instancedMesh = new THREE.InstancedMesh(soldierGeometry, soldierMaterial, config.maxSoldiers);
    this.instancedMesh.count = this.soldierCount;
    this.instancedMesh.castShadow = true;
    this.instancedMesh.receiveShadow = true;
    this.updateInstanceMatrices();
    scene.add(this.instancedMesh);

    // Create invisible hitbox sphere for raycasting
    const hitboxGeometry = new THREE.SphereGeometry(config.radius, 8, 6);
    const hitboxMaterial = new THREE.MeshBasicMaterial({
      visible: false,
    });
    this.hitboxMesh = new THREE.Mesh(hitboxGeometry, hitboxMaterial);
    this.hitboxMesh.position.copy(this.position);
    this.hitboxMesh.position.y = this.position.y + 1;
    scene.add(this.hitboxMesh);

    // Create overhead indicator group
    this.indicatorGroup = new THREE.Group();
    this.indicatorGroup.position.copy(this.position);
    this.indicatorGroup.position.y = this.position.y + 15;

    // Diamond indicator
    const diamondGeo = new THREE.PlaneGeometry(4, 4);
    const diamondMat = new THREE.MeshBasicMaterial({
      color: colors.indicator,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.diamondMesh = new THREE.Mesh(diamondGeo, diamondMat);
    this.diamondMesh.rotation.z = Math.PI / 4;
    this.indicatorGroup.add(this.diamondMesh);

    // Health bar background
    const healthBgGeo = new THREE.PlaneGeometry(6, 1);
    const healthBgMat = new THREE.MeshBasicMaterial({
      color: 0x333333,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.healthBarBg = new THREE.Mesh(healthBgGeo, healthBgMat);
    this.healthBarBg.position.y = -4;
    this.indicatorGroup.add(this.healthBarBg);

    // Health bar fill
    const healthFillGeo = new THREE.PlaneGeometry(6, 1);
    const healthFillMat = new THREE.MeshBasicMaterial({
      color: colors.healthBar,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.healthBarFill = new THREE.Mesh(healthFillGeo, healthFillMat);
    this.healthBarFill.position.y = -4;
    this.indicatorGroup.add(this.healthBarFill);

    scene.add(this.indicatorGroup);
  }

  private updateInstanceMatrices(): void {
    for (let i = 0; i < this.soldierCount; i++) {
      this.tempPosition.copy(this.position).add(this.soldierOffsets[i]);
      this.tempPosition.y = this.getHeightAt(this.tempPosition.x, this.tempPosition.z) + this.config.soldierHeight * 0.5;
      this.tempMatrix.makeTranslation(this.tempPosition.x, this.tempPosition.y, this.tempPosition.z);
      this.instancedMesh.setMatrixAt(i, this.tempMatrix);
    }
    this.instancedMesh.instanceMatrix.needsUpdate = true;
  }

  update(
    deltaTime: number,
    hostileSquads: Array<{ takeDamage(amount: number): void; isAlive(): boolean; getPosition(): THREE.Vector3 }>,
    hostileTitanPosition: THREE.Vector3 | null,
    controlPointPosition: THREE.Vector3 | null,
    camera: THREE.PerspectiveCamera,
  ): number {
    if (!this.alive) {
      if (this.destroying) {
        return this.updateDestruction(deltaTime);
      }
      return 0;
    }

    // --- AI: Priority-based target selection ---
    // Priority 1: Engage nearby hostile squads
    // Priority 2: March to control point if within 200m
    // Priority 3: March toward hostile Titan (if any)

    let moveTarget: THREE.Vector3 | null = null;
    let attackingSquad = false;
    let nearestHostile: { takeDamage(amount: number): void; isAlive(): boolean; getPosition(): THREE.Vector3 } | null = null;
    let nearestHostileDist = Infinity;

    // Check for nearby hostile squads
    for (const hostile of hostileSquads) {
      if (!hostile.isAlive()) continue;
      const dist = this.position.distanceTo(hostile.getPosition());
      if (dist < nearestHostileDist && dist <= this.config.engagementRange) {
        nearestHostileDist = dist;
        nearestHostile = hostile;
      }
    }

    if (nearestHostile) {
      // Priority 1: Engage the nearest hostile squad
      moveTarget = nearestHostile.getPosition();
      attackingSquad = true;
    } else if (controlPointPosition) {
      // Priority 2: March toward control point if within 200m
      const distToCP = this.position.distanceTo(controlPointPosition);
      if (distToCP <= 200) {
        moveTarget = controlPointPosition;
      }
    }

    // Priority 3: Fall through to hostile Titan
    if (!moveTarget && hostileTitanPosition) {
      moveTarget = hostileTitanPosition;
    }

    // Movement toward selected target
    if (moveTarget) {
      const distToTarget = this.position.distanceTo(moveTarget);
      const effectiveRange = attackingSquad ? this.config.attackRange * 0.8 : this.config.attackRange;

      if (distToTarget > (attackingSquad ? effectiveRange : 5)) {
        this.tempDirection.subVectors(moveTarget, this.position).normalize();
        this.tempDirection.y = 0;
        this.tempDirection.normalize();
        this.position.addScaledVector(this.tempDirection, this.config.moveSpeed * deltaTime);
      }
    }

    // Update Y from terrain height
    this.position.y = this.getHeightAt(this.position.x, this.position.z);

    // Apply soldier drift for organic movement
    for (let i = 0; i < this.soldierCount; i++) {
      this.soldierOffsets[i].addScaledVector(this.soldierDrifts[i], deltaTime);

      // Clamp offset distance to 4m radius
      const offsetDist = this.soldierOffsets[i].length();
      if (offsetDist > 4) {
        this.soldierOffsets[i].multiplyScalar(4 / offsetDist);
        // Reverse drift direction when hitting boundary
        this.soldierDrifts[i].negate();
      }

      // Randomly change drift direction occasionally
      if (Math.random() < deltaTime * 0.5) {
        this.soldierDrifts[i].set(
          (Math.random() - 0.5) * 0.6,
          0,
          (Math.random() - 0.5) * 0.6,
        );
      }
    }

    // Update visual positions
    this.updateInstanceMatrices();
    this.hitboxMesh.position.copy(this.position);
    this.hitboxMesh.position.y = this.position.y + 1;

    // Update indicator position and billboard
    this.indicatorGroup.position.copy(this.position);
    this.indicatorGroup.position.y = this.position.y + 15;
    this.indicatorGroup.quaternion.copy(camera.quaternion);

    // Update health bar scale
    const healthRatio = this.health / this.config.maxHealth;
    this.healthBarFill.scale.x = healthRatio;
    this.healthBarFill.position.x = -3 * (1 - healthRatio);

    // Update emissive muzzle flash
    if (this.flashTimer > 0) {
      this.flashTimer -= deltaTime;
      if (this.flashTimer <= 0) {
        (this.instancedMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
        (this.instancedMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
      }
    }

    // Attack logic
    let titanDamageDealt = 0;
    this.attackTimer -= deltaTime;

    if (this.attackTimer <= 0) {
      if (attackingSquad && nearestHostile && nearestHostileDist <= this.config.attackRange) {
        // Attack the hostile squad directly
        nearestHostile.takeDamage(this.config.attackDamage);
        this.attackTimer = this.config.attackCooldown;
        this.triggerMuzzleFlash();
      } else if (!attackingSquad && hostileTitanPosition) {
        const distToTitan = this.position.distanceTo(hostileTitanPosition);
        if (distToTitan <= this.config.attackRange) {
          // Attack the Titan — return damage dealt
          titanDamageDealt = this.config.attackDamage;
          this.attackTimer = this.config.attackCooldown;
          this.triggerMuzzleFlash();
        }
      }
    }

    return titanDamageDealt;
  }

  private triggerMuzzleFlash(): void {
    const colors = FACTION_COLORS[this.faction];
    this.flashTimer = this.flashDuration;
    (this.instancedMesh.material as THREE.MeshStandardMaterial).emissive.setHex(colors.flash);
    (this.instancedMesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 3.0;
  }

  private updateDestruction(deltaTime: number): number {
    this.destroyTimer += deltaTime;

    // Fade out over 1 second
    const fadeProgress = Math.min(this.destroyTimer / 1.0, 1.0);
    const opacity = 1.0 - fadeProgress;

    (this.instancedMesh.material as THREE.MeshStandardMaterial).transparent = true;
    (this.instancedMesh.material as THREE.MeshStandardMaterial).opacity = opacity;

    (this.diamondMesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * opacity;
    (this.healthBarFill.material as THREE.MeshBasicMaterial).opacity = 0.9 * opacity;
    (this.healthBarBg.material as THREE.MeshBasicMaterial).opacity = 0.7 * opacity;

    if (this.destroyTimer >= 1.0) {
      this.cleanup();
    }

    return 0;
  }

  private cleanup(): void {
    this.scene.remove(this.instancedMesh);
    this.instancedMesh.geometry.dispose();
    (this.instancedMesh.material as THREE.Material).dispose();

    this.scene.remove(this.hitboxMesh);
    this.hitboxMesh.geometry.dispose();
    (this.hitboxMesh.material as THREE.Material).dispose();

    this.scene.remove(this.indicatorGroup);
    for (const child of this.indicatorGroup.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }

    this.destroying = false;
  }

  takeDamage(amount: number): void {
    if (!this.alive) return;

    this.health -= amount;

    // Remove soldiers proportionally to damage
    const healthRatio = Math.max(0, this.health / this.config.maxHealth);
    const newCount = Math.max(1, Math.ceil(healthRatio * this.config.maxSoldiers));
    if (newCount < this.soldierCount) {
      this.soldierCount = newCount;
      this.instancedMesh.count = this.soldierCount;
    }

    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.destroying = true;
      this.destroyTimer = 0;
    }
  }

  isAlive(): boolean {
    return this.alive;
  }

  isDestroying(): boolean {
    return this.destroying;
  }

  isFullyDead(): boolean {
    return !this.alive && !this.destroying;
  }

  getPosition(): THREE.Vector3 {
    return this.position;
  }

  getRadius(): number {
    return this.config.radius;
  }

  getId(): number {
    return this.id;
  }

  getMesh(): THREE.Mesh {
    return this.hitboxMesh;
  }

  getHealth(): number {
    return this.health;
  }

  getMaxHealth(): number {
    return this.config.maxHealth;
  }

  getFaction(): Faction {
    return this.faction;
  }
}
