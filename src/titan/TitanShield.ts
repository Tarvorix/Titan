import * as THREE from 'three';
import { TitanModel } from '@/titan/TitanModel';

export class TitanShield {
  private scene: THREE.Scene;
  private shieldMesh: THREE.Mesh;
  private wireframeMesh: THREE.Mesh;
  private shieldMaterial: THREE.MeshBasicMaterial;
  private wireframeMaterial: THREE.MeshBasicMaterial;

  private health: number;
  private readonly maxHealth = 5000;
  private active = true;

  // Flash effect on damage
  private flashTimer = 0;
  private readonly flashDuration = 0.15;
  private readonly flashOpacity = 0.35;

  // Break effect
  private breaking = false;
  private breakTimer = 0;
  private readonly breakFlashDuration = 0.2;
  private readonly breakFadeDuration = 0.5;

  // Base opacity when not flashing
  private readonly baseOpacity = 0.08;
  private readonly wireframeBaseOpacity = 0.04;

  constructor(scene: THREE.Scene, _titanModel: TitanModel) {
    this.scene = scene;
    this.health = this.maxHealth;

    // Create shield dome sphere (35m radius, covering the 50m tall Titan)
    const shieldGeometry = new THREE.SphereGeometry(35, 32, 24);

    // Main shield material - additive blending blue energy
    this.shieldMaterial = new THREE.MeshBasicMaterial({
      color: 0x4488FF,
      transparent: true,
      opacity: this.baseOpacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shieldMesh = new THREE.Mesh(shieldGeometry, this.shieldMaterial);
    this.shieldMesh.position.y = 25; // Center at spine height
    this.shieldMesh.renderOrder = 999;
    scene.add(this.shieldMesh);

    // Wireframe overlay for energy field look
    const wireframeGeometry = new THREE.SphereGeometry(35.1, 32, 24);
    this.wireframeMaterial = new THREE.MeshBasicMaterial({
      color: 0x6699FF,
      transparent: true,
      opacity: this.wireframeBaseOpacity,
      wireframe: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.wireframeMesh = new THREE.Mesh(wireframeGeometry, this.wireframeMaterial);
    this.wireframeMesh.position.y = 25;
    this.wireframeMesh.renderOrder = 999;
    scene.add(this.wireframeMesh);
  }

  takeDamage(amount: number): number {
    if (!this.active) return amount;

    this.health -= amount;

    // Trigger flash effect
    this.flashTimer = this.flashDuration;

    if (this.health <= 0) {
      const overflow = Math.abs(this.health);
      this.health = 0;
      this.active = false;

      // Trigger break effect
      this.breaking = true;
      this.breakTimer = 0;

      return overflow;
    }

    return 0;
  }

  update(deltaTime: number, titanPosition: THREE.Vector3): void {
    // Position shield at Titan (Y tracks terrain via titanPosition.y)
    this.shieldMesh.position.x = titanPosition.x;
    this.shieldMesh.position.y = titanPosition.y + 25;
    this.shieldMesh.position.z = titanPosition.z;
    this.wireframeMesh.position.x = titanPosition.x;
    this.wireframeMesh.position.y = titanPosition.y + 25;
    this.wireframeMesh.position.z = titanPosition.z;

    // Handle break animation
    if (this.breaking) {
      this.breakTimer += deltaTime;

      if (this.breakTimer < this.breakFlashDuration) {
        // Bright flash phase
        const t = this.breakTimer / this.breakFlashDuration;
        this.shieldMaterial.opacity = 0.5 * (1 - t) + this.flashOpacity * t;
        this.wireframeMaterial.opacity = 0.3 * (1 - t) + 0.15 * t;
      } else if (this.breakTimer < this.breakFlashDuration + this.breakFadeDuration) {
        // Fade out phase
        const fadeT = (this.breakTimer - this.breakFlashDuration) / this.breakFadeDuration;
        this.shieldMaterial.opacity = this.flashOpacity * (1 - fadeT);
        this.wireframeMaterial.opacity = 0.15 * (1 - fadeT);
      } else {
        // Fully faded - hide meshes
        this.shieldMesh.visible = false;
        this.wireframeMesh.visible = false;
        this.breaking = false;
      }
      return;
    }

    // Handle damage flash
    if (this.flashTimer > 0 && this.active) {
      this.flashTimer -= deltaTime;
      const flashProgress = Math.max(0, this.flashTimer / this.flashDuration);
      this.shieldMaterial.opacity = this.baseOpacity + (this.flashOpacity - this.baseOpacity) * flashProgress;
      this.wireframeMaterial.opacity = this.wireframeBaseOpacity + (0.15 - this.wireframeBaseOpacity) * flashProgress;
    } else if (this.active) {
      this.shieldMaterial.opacity = this.baseOpacity;
      this.wireframeMaterial.opacity = this.wireframeBaseOpacity;
    }
  }

  getHealth(): number {
    return this.health;
  }

  getMaxHealth(): number {
    return this.maxHealth;
  }

  isActive(): boolean {
    return this.active;
  }

  regenShield(amount: number): void {
    if (this.health >= this.maxHealth) return;

    this.health = Math.min(this.maxHealth, this.health + amount);

    // Reactivate shield if it was broken and health restored
    if (!this.active && this.health > 0) {
      this.active = true;
      this.breaking = false;
      this.shieldMesh.visible = true;
      this.wireframeMesh.visible = true;
    }
  }

  getHealthRatio(): number {
    return this.health / this.maxHealth;
  }

  dispose(): void {
    this.scene.remove(this.shieldMesh);
    this.shieldMesh.geometry.dispose();
    this.shieldMaterial.dispose();

    this.scene.remove(this.wireframeMesh);
    this.wireframeMesh.geometry.dispose();
    this.wireframeMaterial.dispose();
  }
}
