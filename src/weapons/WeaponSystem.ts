import * as THREE from 'three';
import { InputState, WeaponGroup, WEAPON_GROUPS, Targetable, HeightQuery, OVERCHARGE_DAMAGE_MULTIPLIER } from '@/types/index';
import { TitanModel } from '@/titan/TitanModel';
import { ProjectilePool } from '@/weapons/ProjectilePool';
import { BeamEffectPool } from '@/weapons/BeamEffect';
import { MuzzleRefs } from '@/types/index';
import { TargetingSystem } from '@/targeting/TargetingSystem';

// Muzzle flash sprite for visual weapon fire feedback
class MuzzleFlash {
  private mesh: THREE.Mesh;
  private material: THREE.MeshBasicMaterial;
  private active = false;
  private timer = 0;
  private readonly holdDuration = 0.05;
  private readonly fadeDuration = 0.1;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(4, 4);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xFFCC44,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.visible = false;
    this.mesh.renderOrder = 1000;
    scene.add(this.mesh);
  }

  fire(position: THREE.Vector3, camera: THREE.PerspectiveCamera, color: number, scale: number): void {
    this.active = true;
    this.timer = 0;
    this.mesh.position.copy(position);
    this.mesh.quaternion.copy(camera.quaternion); // Billboard to camera
    this.mesh.scale.setScalar(scale);
    this.material.color.setHex(color);
    this.material.opacity = 1.0;
    this.mesh.visible = true;
  }

  update(deltaTime: number): void {
    if (!this.active) return;
    this.timer += deltaTime;

    if (this.timer <= this.holdDuration) {
      this.material.opacity = 1.0;
    } else if (this.timer <= this.holdDuration + this.fadeDuration) {
      const fadeT = (this.timer - this.holdDuration) / this.fadeDuration;
      this.material.opacity = 1.0 - fadeT;
    } else {
      this.active = false;
      this.mesh.visible = false;
    }
  }

  isActive(): boolean {
    return this.active;
  }
}

// Pool of muzzle flash sprites
class MuzzleFlashPool {
  private flashes: MuzzleFlash[];
  private nextIndex = 0;

  constructor(scene: THREE.Scene, poolSize: number = 8) {
    this.flashes = [];
    for (let i = 0; i < poolSize; i++) {
      this.flashes.push(new MuzzleFlash(scene));
    }
  }

  fire(position: THREE.Vector3, camera: THREE.PerspectiveCamera, color: number, scale: number): void {
    let flash: MuzzleFlash | null = null;
    for (const f of this.flashes) {
      if (!f.isActive()) {
        flash = f;
        break;
      }
    }
    if (!flash) {
      flash = this.flashes[this.nextIndex];
      this.nextIndex = (this.nextIndex + 1) % this.flashes.length;
    }
    flash.fire(position, camera, color, scale);
  }

  update(deltaTime: number): void {
    for (const flash of this.flashes) {
      flash.update(deltaTime);
    }
  }
}

export class WeaponSystem {
  private titanModel: TitanModel;
  private projectilePool: ProjectilePool;
  private camera: THREE.PerspectiveCamera;
  private targetingSystem: TargetingSystem | null = null;
  private titanPosition: THREE.Vector3 | null = null;
  private titanHeading = 0;
  private cooldowns: Record<WeaponGroup, number> = { 1: 0, 2: 0, 3: 0 };

  // Beam weapon system for hitscan weapons
  private beamPool: BeamEffectPool;

  // Muzzle flash visual effects
  private muzzleFlashPool: MuzzleFlashPool;

  // Targetable getter for hitscan beam damage resolution
  private targetableGetter: (() => Targetable[]) | null = null;

  // Terrain height query for aim point adjustment
  private getHeightAt: HeightQuery | null = null;

  // Overcharge ability integration
  private overchargeActive = false;

  // Max firing arc: ±30° waist + ±20° arm swing = ±50° from body heading
  private readonly maxFiringArc = 50 * (Math.PI / 180);

  // Reusable objects to avoid per-frame allocations
  private raycaster = new THREE.Raycaster();
  private screenCenter = new THREE.Vector2(0, 0);
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private tempAimPoint = new THREE.Vector3();
  private tempOrigin = new THREE.Vector3();
  private tempDirection = new THREE.Vector3();
  private tempBeamDir = new THREE.Vector3();
  private tempToTarget = new THREE.Vector3();

  constructor(titanModel: TitanModel, projectilePool: ProjectilePool, camera: THREE.PerspectiveCamera, scene: THREE.Scene) {
    this.titanModel = titanModel;
    this.projectilePool = projectilePool;
    this.camera = camera;
    this.beamPool = new BeamEffectPool(scene, 4);
    this.muzzleFlashPool = new MuzzleFlashPool(scene, 8);
  }

  setTargetingSystem(targetingSystem: TargetingSystem): void {
    this.targetingSystem = targetingSystem;
  }

  setTitanReference(position: THREE.Vector3): void {
    this.titanPosition = position;
  }

  setTargetableGetter(getter: () => Targetable[]): void {
    this.targetableGetter = getter;
  }

  setHeightQuery(getHeightAt: HeightQuery): void {
    this.getHeightAt = getHeightAt;
  }

  setOverchargeActive(active: boolean): void {
    this.overchargeActive = active;
  }

  update(inputState: InputState, deltaTime: number, titanHeading: number): void {
    this.titanHeading = titanHeading;

    // Decrement cooldowns
    for (const group of [1, 2, 3] as WeaponGroup[]) {
      this.cooldowns[group] = Math.max(0, this.cooldowns[group] - deltaTime);
    }

    // Fire if button pressed and cooldown ready (Overcharge bypasses cooldowns)
    if (inputState.fire) {
      const group = inputState.selectedWeaponGroup;
      if (this.overchargeActive || this.cooldowns[group] <= 0) {
        this.fireGroup(group);
        if (this.overchargeActive) {
          // During overcharge, use a minimal cooldown for rapid fire
          this.cooldowns[group] = 0.1;
        } else {
          this.cooldowns[group] = WEAPON_GROUPS[group].cooldown;
        }
      }
    }

    // Update beam visuals
    this.beamPool.update(deltaTime);

    // Update muzzle flash visuals
    this.muzzleFlashPool.update(deltaTime);
  }

  private isTargetInFiringArc(targetPos: THREE.Vector3): boolean {
    if (!this.titanPosition) return true;

    // Direction from Titan to target on the XZ plane
    const dx = targetPos.x - this.titanPosition.x;
    const dz = targetPos.z - this.titanPosition.z;
    const angleToTarget = Math.atan2(dx, dz);

    // Relative angle from body heading to target
    let relativeAngle = angleToTarget - this.titanHeading;

    // Normalize to -PI to PI
    while (relativeAngle > Math.PI) relativeAngle -= Math.PI * 2;
    while (relativeAngle < -Math.PI) relativeAngle += Math.PI * 2;

    return Math.abs(relativeAngle) <= this.maxFiringArc;
  }

  private getAimPoint(): THREE.Vector3 {
    // If a target is locked and within firing arc, aim at it
    if (this.targetingSystem) {
      const lockedPos = this.targetingSystem.getLockedTargetPosition();
      if (lockedPos && this.isTargetInFiringArc(lockedPos)) {
        return lockedPos.clone();
      }
    }

    // Fallback: original ground raycast behavior
    this.raycaster.setFromCamera(this.screenCenter, this.camera);

    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.tempAimPoint);

    if (hit) {
      // Adjust Y to terrain height
      if (this.getHeightAt) {
        this.tempAimPoint.y = this.getHeightAt(this.tempAimPoint.x, this.tempAimPoint.z);
      }
      return this.tempAimPoint.clone();
    }

    // Fallback: 500m along the ray direction (if looking above horizon)
    return this.raycaster.ray.at(500, this.tempAimPoint).clone();
  }

  private fireGroup(group: WeaponGroup): void {
    const config = WEAPON_GROUPS[group];
    const muzzles = this.titanModel.getMuzzles();
    const damageMultiplier = this.overchargeActive ? OVERCHARGE_DAMAGE_MULTIPLIER : 1.0;

    // All projectiles/beams converge on the point under the crosshair
    const aimPoint = this.getAimPoint();

    if (config.isBeam) {
      // Hitscan beam weapon: instant hit, no travel time
      this.fireBeamGroup(config, muzzles, aimPoint, damageMultiplier);
    } else {
      // Projectile weapon: traditional ballistic
      this.fireProjectileGroup(config, muzzles, aimPoint, damageMultiplier);
    }
  }

  private fireBeamGroup(
    config: typeof WEAPON_GROUPS[WeaponGroup],
    muzzles: MuzzleRefs,
    aimPoint: THREE.Vector3,
    damageMultiplier: number = 1.0,
  ): void {
    for (const muzzleName of config.muzzles) {
      const muzzle = muzzles[muzzleName as keyof MuzzleRefs];
      if (!muzzle) continue;

      muzzle.getWorldPosition(this.tempOrigin);

      // Direction from muzzle toward aim point
      this.tempBeamDir.subVectors(aimPoint, this.tempOrigin).normalize();

      // Hitscan: find closest targetable along the beam line
      let hitPoint = aimPoint.clone();
      let hitTarget: Targetable | null = null;
      let closestDist = this.tempOrigin.distanceTo(aimPoint);

      if (this.targetableGetter) {
        const targetables = this.targetableGetter();
        for (const target of targetables) {
          if (!target.isAlive()) continue;

          const targetPos = target.getPosition();
          const targetRadius = target.getRadius();

          // Project target center onto beam line
          this.tempToTarget.subVectors(targetPos, this.tempOrigin);
          const projLength = this.tempToTarget.dot(this.tempBeamDir);

          // Must be in front of muzzle and closer than current best
          if (projLength <= 0 || projLength >= closestDist) continue;

          // Closest point on beam to target center
          const closestOnBeam = this.tempDirection
            .copy(this.tempBeamDir)
            .multiplyScalar(projLength)
            .add(this.tempOrigin);

          // Use 2D XZ perpendicular distance (ignores Y offset for tall targets)
          const pdx = closestOnBeam.x - targetPos.x;
          const pdz = closestOnBeam.z - targetPos.z;
          const perpDist = Math.sqrt(pdx * pdx + pdz * pdz);

          // Hit if within target radius + beam thickness tolerance
          if (perpDist <= targetRadius + 1.5) {
            closestDist = projLength;
            hitTarget = target;
            hitPoint.copy(closestOnBeam);
          }
        }
      }

      // Apply hitscan damage directly (with overcharge multiplier)
      if (hitTarget) {
        hitTarget.takeDamage(config.damage * damageMultiplier);
      }

      // Show beam visual from muzzle to hit point
      this.beamPool.fire(this.tempOrigin.clone(), hitPoint, config.projectileColor);

      // Show muzzle flash sprite at muzzle point
      this.muzzleFlashPool.fire(this.tempOrigin.clone(), this.camera, config.projectileColor, config.projectileScale * 2);
    }
  }

  private fireProjectileGroup(
    config: typeof WEAPON_GROUPS[WeaponGroup],
    muzzles: MuzzleRefs,
    aimPoint: THREE.Vector3,
    damageMultiplier: number = 1.0,
  ): void {
    for (const muzzleName of config.muzzles) {
      const muzzle = muzzles[muzzleName as keyof MuzzleRefs];
      if (!muzzle) continue;

      muzzle.getWorldPosition(this.tempOrigin);

      // Direction from muzzle TOWARD the aim point (convergence)
      this.tempDirection.subVectors(aimPoint, this.tempOrigin).normalize();
      const velocity = this.tempDirection.clone().multiplyScalar(config.projectileSpeed);

      this.projectilePool.acquire(
        this.tempOrigin.clone(),
        velocity,
        5, // lifetime in seconds
        config.damage * damageMultiplier,
        config.projectileColor,
        config.projectileScale,
      );

      // Show muzzle flash sprite at muzzle point
      this.muzzleFlashPool.fire(this.tempOrigin.clone(), this.camera, config.projectileColor, config.projectileScale * 1.5);
    }
  }

  getCooldowns(): Record<WeaponGroup, { current: number; max: number }> {
    return {
      1: { current: this.cooldowns[1], max: WEAPON_GROUPS[1].cooldown },
      2: { current: this.cooldowns[2], max: WEAPON_GROUPS[2].cooldown },
      3: { current: this.cooldowns[3], max: WEAPON_GROUPS[3].cooldown },
    };
  }
}
