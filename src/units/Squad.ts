import * as THREE from 'three';
import {
  Targetable, HeightQuery, SquadConfig, UnitType, OrderType,
  DEFAULT_MORALE, MAX_MORALE, MORALE_ROUT_THRESHOLD, MORALE_LOW_THRESHOLD,
  MORALE_REGEN_RATE, MORALE_NEAR_TITAN_REGEN_RATE, MORALE_ROUT_CHANCE_PER_SECOND,
  DREAD_MORALE_DRAIN_RATE, COURAGE_DAMAGE_MULTIPLIER, COURAGE_DEFENSE_MULTIPLIER,
} from '@/types/index';
import { Faction, FACTION_COLORS } from '@/factions/Faction';
import { OrderSystem, OrderModifiers } from '@/orders/OrderSystem';

/** Per-unit-type color adjustments per faction */
const UNIT_TYPE_COLORS: Record<UnitType, Record<Faction, number>> = {
  [UnitType.INFANTRY]: {
    [Faction.PLAYER]: 0x2244AA,
    [Faction.ENEMY]: 0x8B7355,
  },
  [UnitType.HEAVY_INFANTRY]: {
    [Faction.PLAYER]: 0x1A3366,
    [Faction.ENEMY]: 0x664422,
  },
  [UnitType.ARMOR]: {
    [Faction.PLAYER]: 0x335577,
    [Faction.ENEMY]: 0x665533,
  },
  [UnitType.ARTILLERY]: {
    [Faction.PLAYER]: 0x3A4A5A,
    [Faction.ENEMY]: 0x5A4A3A,
  },
};

export class Squad implements Targetable {
  private static nextId = 0;
  private readonly id: number;
  private scene: THREE.Scene;
  private faction: Faction;
  private config: SquadConfig;
  private unitType: UnitType;
  private assignedLane: string | null = null;
  private currentOrder: OrderType = OrderType.ATTACK;

  // Morale system
  private morale: number = DEFAULT_MORALE;
  private routed = false;
  private courageBuffActive = false;
  private nearFriendlyTitan = false;

  // Order indicator visual
  private orderIndicator: THREE.Mesh;
  private orderIndicatorMaterial: THREE.MeshBasicMaterial;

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
    unitType: UnitType = UnitType.INFANTRY,
    assignedLane: string | null = null,
  ) {
    this.id = Squad.nextId++;
    this.scene = scene;
    this.faction = faction;
    this.config = config;
    this.unitType = unitType;
    this.assignedLane = assignedLane;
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
    // Unit type determines color and metalness
    const unitColor = UNIT_TYPE_COLORS[unitType][faction];
    const isVehicle = unitType === UnitType.ARMOR || unitType === UnitType.ARTILLERY;
    const soldierMaterial = new THREE.MeshStandardMaterial({
      color: unitColor,
      roughness: isVehicle ? 0.5 : 0.8,
      metalness: isVehicle ? 0.6 : (faction === Faction.PLAYER ? 0.2 : 0.1),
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

    // Order indicator pip (small sphere below health bar)
    const orderGeo = new THREE.SphereGeometry(0.8, 8, 6);
    this.orderIndicatorMaterial = new THREE.MeshBasicMaterial({
      color: 0xFF3333, // default ATTACK = red
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.orderIndicator = new THREE.Mesh(orderGeo, this.orderIndicatorMaterial);
    this.orderIndicator.position.y = -6;
    this.indicatorGroup.add(this.orderIndicator);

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
    objectivePositions: THREE.Vector3[],
    camera: THREE.PerspectiveCamera,
  ): number {
    if (!this.alive) {
      if (this.destroying) {
        return this.updateDestruction(deltaTime);
      }
      return 0;
    }

    // --- Morale system ---
    // Rout check: below threshold, random chance to rout each second
    if (this.morale < MORALE_ROUT_THRESHOLD && !this.routed) {
      if (Math.random() < MORALE_ROUT_CHANCE_PER_SECOND * deltaTime) {
        this.routed = true;
      }
    }
    // Recover from rout when morale rises above low threshold
    if (this.routed && this.morale > MORALE_LOW_THRESHOLD) {
      this.routed = false;
    }

    // --- Order-aware AI ---
    const mods = OrderSystem.getModifiers(this.routed ? OrderType.RETREAT : this.currentOrder);
    const effectiveEngagementRange = this.config.engagementRange * mods.engagementRangeMultiplier;
    // Morale speed penalty: -20% below low threshold
    const moraleSpeedMultiplier = this.morale < MORALE_LOW_THRESHOLD ? 0.8 : 1.0;
    const effectiveMoveSpeed = this.config.moveSpeed * mods.moveSpeedMultiplier * moraleSpeedMultiplier;

    let moveTarget: THREE.Vector3 | null = null;
    let attackingSquad = false;
    let nearestHostile: { takeDamage(amount: number): void; isAlive(): boolean; getPosition(): THREE.Vector3 } | null = null;
    let nearestHostileDist = Infinity;

    // Check for nearby hostile squads (only if order allows engagement)
    if (mods.shouldEngage) {
      for (const hostile of hostileSquads) {
        if (!hostile.isAlive()) continue;
        const dist = this.position.distanceTo(hostile.getPosition());
        if (dist < nearestHostileDist && dist <= effectiveEngagementRange) {
          nearestHostileDist = dist;
          nearestHostile = hostile;
        }
      }
    }

    if (nearestHostile) {
      // Priority 1: Engage the nearest hostile squad
      moveTarget = nearestHostile.getPosition();
      attackingSquad = true;
    } else if (mods.shouldRetreat) {
      // RETREAT: move toward own base position (z=-400 for player, z=+400 for enemy)
      const retreatZ = this.faction === Faction.PLAYER ? -400 : 400;
      moveTarget = this.tempDirection.set(this.position.x, 0, retreatZ);
    } else if (mods.shouldAdvance && objectivePositions.length > 0) {
      // ATTACK/SCOUT: March toward nearest objective if within 200m
      let nearestObjDist = Infinity;
      let nearestObj: THREE.Vector3 | null = null;
      for (const objPos of objectivePositions) {
        const dist = this.position.distanceTo(objPos);
        if (dist < nearestObjDist) {
          nearestObjDist = dist;
          nearestObj = objPos;
        }
      }
      if (nearestObj && nearestObjDist <= 200) {
        moveTarget = nearestObj;
      }
    }

    // Priority 3: Fall through to hostile Titan (only if advancing)
    if (!moveTarget && mods.shouldAdvance && hostileTitanPosition) {
      moveTarget = hostileTitanPosition;
    }

    // Movement toward selected target (speed modified by order)
    if (moveTarget && effectiveMoveSpeed > 0) {
      const distToTarget = this.position.distanceTo(moveTarget);
      const stopRange = attackingSquad ? this.config.attackRange * 0.8 : 5;

      if (distToTarget > stopRange) {
        this.tempDirection.subVectors(moveTarget, this.position).normalize();
        this.tempDirection.y = 0;
        this.tempDirection.normalize();
        this.position.addScaledVector(this.tempDirection, effectiveMoveSpeed * deltaTime);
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
      // Courage buff: +30% damage output
      const damageMultiplier = this.courageBuffActive ? COURAGE_DAMAGE_MULTIPLIER : 1.0;

      if (attackingSquad && nearestHostile && nearestHostileDist <= this.config.attackRange) {
        // Attack the hostile squad directly
        nearestHostile.takeDamage(this.config.attackDamage * damageMultiplier);
        this.attackTimer = this.config.attackCooldown;
        this.triggerMuzzleFlash();
      } else if (!attackingSquad && hostileTitanPosition) {
        const distToTitan = this.position.distanceTo(hostileTitanPosition);
        if (distToTitan <= this.config.attackRange) {
          // Attack the Titan — return damage dealt
          titanDamageDealt = this.config.attackDamage * damageMultiplier;
          this.attackTimer = this.config.attackCooldown;
          this.triggerMuzzleFlash();
        }
      }
    }

    // --- Morale regeneration ---
    // Natural regen: +5/sec base, +10/sec if near own Titan
    // Order modifiers affect regen rate (e.g., RETREAT = x2, DEFEND = x1.5)
    const baseRegenRate = this.nearFriendlyTitan ? MORALE_NEAR_TITAN_REGEN_RATE : MORALE_REGEN_RATE;
    const moraleRegenRate = baseRegenRate * mods.moraleRegenMultiplier;
    if (!this.courageBuffActive) {
      // Courage buff locks morale at MAX, so only regen if not under courage
      this.morale = Math.min(MAX_MORALE, this.morale + moraleRegenRate * deltaTime);
    }

    // Reset per-frame aura buff flags
    this.courageBuffActive = false;
    this.nearFriendlyTitan = false;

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
    this.orderIndicatorMaterial.opacity = 0.9 * opacity;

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

    // Courage buff: take 30% less damage (multiply by 0.7)
    const effectiveAmount = this.courageBuffActive ? amount * COURAGE_DEFENSE_MULTIPLIER : amount;
    this.health -= effectiveAmount;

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

  getUnitType(): UnitType {
    return this.unitType;
  }

  getAssignedLane(): string | null {
    return this.assignedLane;
  }

  setAssignedLane(laneId: string | null): void {
    this.assignedLane = laneId;
  }

  getOrder(): OrderType {
    return this.currentOrder;
  }

  // --- Morale & Aura methods ---

  getMorale(): number {
    return this.morale;
  }

  isRouted(): boolean {
    return this.routed;
  }

  /**
   * Called by GameEngine each frame for player squads within enemy Psi-Titan's Dread aura.
   * Drains morale at DREAD_MORALE_DRAIN_RATE per second.
   */
  applyDreadAura(deltaTime: number): void {
    this.morale = Math.max(0, this.morale - DREAD_MORALE_DRAIN_RATE * deltaTime);
  }

  /**
   * Called by GameEngine each frame for enemy squads within enemy Psi-Titan's Courage aura.
   * Locks morale at 100, grants +30% damage and +30% defense for this frame.
   */
  applyCourageAura(_deltaTime: number): void {
    this.courageBuffActive = true;
    this.morale = MAX_MORALE;
  }

  /**
   * Called by GameEngine each frame to indicate whether this squad is near its own Titan.
   * Affects morale regeneration rate.
   */
  setNearFriendlyTitan(near: boolean): void {
    this.nearFriendlyTitan = near;
  }

  setOrder(order: OrderType): void {
    this.currentOrder = order;
    // Update order indicator color
    switch (order) {
      case OrderType.SCOUT:
        this.orderIndicatorMaterial.color.setHex(0xFFCC00); // yellow
        break;
      case OrderType.ATTACK:
        this.orderIndicatorMaterial.color.setHex(0xFF3333); // red
        break;
      case OrderType.DEFEND:
        this.orderIndicatorMaterial.color.setHex(0x4488FF); // blue
        break;
      case OrderType.RETREAT:
        this.orderIndicatorMaterial.color.setHex(0xFFFFFF); // white
        break;
    }
  }
}
