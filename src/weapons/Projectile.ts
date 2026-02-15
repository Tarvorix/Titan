import * as THREE from 'three';
import { HeightQuery } from '@/types/index';
import { Faction } from '@/factions/Faction';

export class Projectile {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  lifetime: number;
  damage: number;
  alive: boolean;
  radius: number;
  firedByFaction: Faction;

  // Glow mesh (larger, semi-transparent, additive blending) replaces PointLight
  private glowMesh: THREE.Mesh;
  private glowMaterial: THREE.MeshBasicMaterial;

  constructor() {
    const geometry = new THREE.SphereGeometry(1, 8, 6);
    const material = new THREE.MeshBasicMaterial({
      color: 0xFFA500,
      transparent: true,
      opacity: 1,
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.visible = false;

    // Glow halo mesh - 3x larger, additive blending, semi-transparent
    const glowGeometry = new THREE.SphereGeometry(1, 8, 6);
    this.glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xFFA500,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowMesh = new THREE.Mesh(glowGeometry, this.glowMaterial);
    this.glowMesh.scale.setScalar(3);
    this.mesh.add(this.glowMesh);

    this.velocity = new THREE.Vector3();
    this.lifetime = 0;
    this.damage = 0;
    this.alive = false;
    this.radius = 1;
    this.firedByFaction = Faction.PLAYER;
  }

  activate(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    lifetime: number,
    damage: number,
    color: number,
    scale: number,
    firedByFaction: Faction = Faction.PLAYER,
  ): void {
    this.mesh.position.copy(position);
    this.velocity.copy(velocity);
    this.lifetime = lifetime;
    this.damage = damage;
    this.alive = true;
    this.mesh.visible = true;
    this.radius = scale;
    this.firedByFaction = firedByFaction;

    this.mesh.scale.setScalar(scale);
    (this.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);

    // Update glow color and scale to match weapon config
    this.glowMaterial.color.setHex(color);
    this.glowMesh.scale.setScalar(3);
  }

  update(deltaTime: number, getHeightAt?: HeightQuery): void {
    if (!this.alive) return;

    this.mesh.position.addScaledVector(this.velocity, deltaTime);
    this.lifetime -= deltaTime;

    // Kill if expired or below terrain surface
    const groundY = getHeightAt
      ? getHeightAt(this.mesh.position.x, this.mesh.position.z)
      : 0;
    if (this.lifetime <= 0 || this.mesh.position.y < groundY - 1) {
      this.deactivate();
    }
  }

  deactivate(): void {
    this.alive = false;
    this.mesh.visible = false;
  }
}
