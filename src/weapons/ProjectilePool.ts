import * as THREE from 'three';
import { Projectile } from '@/weapons/Projectile';
import { Targetable, HeightQuery } from '@/types/index';
import { Faction, isHostile } from '@/factions/Faction';

export interface ProjectileHit {
  target: Targetable;
  damage: number;
}

// Impact flash effect at projectile hit locations
class ImpactFlash {
  private mesh: THREE.Mesh;
  private material: THREE.MeshBasicMaterial;
  private active = false;
  private timer = 0;
  private readonly expandDuration = 0.1;
  private readonly fadeDuration = 0.15;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.SphereGeometry(1, 8, 6);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xFFA500,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.visible = false;
    this.mesh.renderOrder = 998;
    scene.add(this.mesh);
  }

  trigger(position: THREE.Vector3, color: number): void {
    this.active = true;
    this.timer = 0;
    this.mesh.position.copy(position);
    this.material.color.setHex(color);
    this.material.opacity = 1.0;
    this.mesh.scale.setScalar(0.1);
    this.mesh.visible = true;
  }

  update(deltaTime: number): void {
    if (!this.active) return;
    this.timer += deltaTime;

    if (this.timer <= this.expandDuration) {
      // Expand phase: grow from 0 to 3m
      const t = this.timer / this.expandDuration;
      this.mesh.scale.setScalar(0.1 + t * 3.0);
      this.material.opacity = 1.0;
    } else if (this.timer <= this.expandDuration + this.fadeDuration) {
      // Fade phase: hold size, reduce opacity
      const fadeT = (this.timer - this.expandDuration) / this.fadeDuration;
      this.mesh.scale.setScalar(3.1);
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

export class ProjectilePool {
  private pool: Projectile[];
  private scene: THREE.Scene;
  private impactFlashes: ImpactFlash[];
  private nextFlashIndex = 0;
  private getHeightAt: HeightQuery;

  constructor(scene: THREE.Scene, poolSize: number, getHeightAt: HeightQuery) {
    this.scene = scene;
    this.getHeightAt = getHeightAt;
    this.pool = [];

    for (let i = 0; i < poolSize; i++) {
      const projectile = new Projectile();
      this.pool.push(projectile);
      this.scene.add(projectile.mesh);
    }

    // Create impact flash pool (10 flashes)
    this.impactFlashes = [];
    for (let i = 0; i < 10; i++) {
      this.impactFlashes.push(new ImpactFlash(scene));
    }
  }

  acquire(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    lifetime: number,
    damage: number,
    color: number,
    scale: number,
    firedByFaction: Faction = Faction.PLAYER,
  ): Projectile | null {
    for (const projectile of this.pool) {
      if (!projectile.alive) {
        projectile.activate(position, velocity, lifetime, damage, color, scale, firedByFaction);
        return projectile;
      }
    }
    return null;
  }

  update(deltaTime: number, targets: Targetable[]): ProjectileHit[] {
    const hits: ProjectileHit[] = [];

    for (const projectile of this.pool) {
      if (!projectile.alive) continue;

      projectile.update(deltaTime, this.getHeightAt);

      if (!projectile.alive) continue;

      // Check collisions with targets (only hit hostile faction targets)
      for (const target of targets) {
        if (!target.isAlive()) continue;
        if (!isHostile(projectile.firedByFaction, target.getFaction())) continue;

        // Use 2D XZ (horizontal) distance — projectiles passing through a target's
        // vertical column hit regardless of Y offset (critical for tall Titans)
        const dx = projectile.mesh.position.x - target.getPosition().x;
        const dz = projectile.mesh.position.z - target.getPosition().z;
        const distance = Math.sqrt(dx * dx + dz * dz);
        if (distance < target.getRadius() + projectile.radius) {
          hits.push({ target, damage: projectile.damage });

          // Trigger impact flash at collision point
          this.triggerImpactFlash(
            projectile.mesh.position,
            (projectile.mesh.material as THREE.MeshBasicMaterial).color.getHex(),
          );

          projectile.deactivate();
          break;
        }
      }
    }

    // Update all impact flash animations
    for (const flash of this.impactFlashes) {
      flash.update(deltaTime);
    }

    return hits;
  }

  private triggerImpactFlash(position: THREE.Vector3, color: number): void {
    // Find an inactive flash, or reuse oldest
    let flash: ImpactFlash | null = null;
    for (const f of this.impactFlashes) {
      if (!f.isActive()) {
        flash = f;
        break;
      }
    }
    if (!flash) {
      flash = this.impactFlashes[this.nextFlashIndex];
      this.nextFlashIndex = (this.nextFlashIndex + 1) % this.impactFlashes.length;
    }
    flash.trigger(position, color);
  }
}
