import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { Targetable, HeightQuery } from '@/types/index';
import { Faction } from '@/factions/Faction';
import { TitanModel } from '@/titan/TitanModel';
import { TitanController } from '@/titan/TitanController';
import { TitanAnimator } from '@/titan/TitanAnimator';
import { TitanAimSystem } from '@/titan/TitanAimSystem';
import { TitanHealth } from '@/titan/TitanHealth';
import { TitanShield } from '@/titan/TitanShield';

export class TitanEntity implements Targetable {
  readonly faction: Faction;
  readonly model: TitanModel;
  readonly controller: TitanController;
  readonly animator: TitanAnimator;
  readonly aimSystem: TitanAimSystem;
  readonly health: TitanHealth;
  readonly shield: TitanShield;

  private readonly id: number;
  private static nextId = 1000; // Start at 1000 to avoid collisions with squad IDs
  private readonly hitRadius = 15;

  constructor(
    scene: THREE.Scene,
    gltf: GLTF,
    faction: Faction,
    config: { height: number; moveSpeed: number; turnSpeed: number },
    mapSize: number,
    getHeightAt: HeightQuery,
  ) {
    this.id = TitanEntity.nextId++;
    this.faction = faction;

    this.model = new TitanModel(scene, gltf, config.height);
    this.controller = new TitanController(
      this.model,
      config.moveSpeed,
      config.turnSpeed,
      mapSize,
      getHeightAt,
    );
    this.animator = new TitanAnimator(this.model);
    this.aimSystem = new TitanAimSystem(this.model);
    this.shield = new TitanShield(scene, this.model);
    this.health = new TitanHealth(this.shield);
  }

  // Targetable interface
  takeDamage(amount: number): void {
    this.health.takeDamage(amount);
  }

  isAlive(): boolean {
    return this.health.isAlive();
  }

  getPosition(): THREE.Vector3 {
    return this.controller.getPosition();
  }

  getRadius(): number {
    return this.hitRadius;
  }

  getId(): number {
    return this.id;
  }

  getMesh(): THREE.Mesh {
    return this.model.getHitboxMesh();
  }

  getHealth(): number {
    return this.health.getHullHealth();
  }

  getMaxHealth(): number {
    return this.health.getMaxHullHealth();
  }

  getFaction(): Faction {
    return this.faction;
  }

  // Titan-specific accessors
  getHeading(): number {
    return this.controller.getHeading();
  }

  isMoving(): boolean {
    return this.controller.isMoving();
  }

  getShieldHealthRatio(): number {
    return this.health.getShieldHealthRatio();
  }

  getHullHealthRatio(): number {
    return this.health.getHullHealthRatio();
  }

  isShieldActive(): boolean {
    return this.health.isShieldActive();
  }

  regenShield(amount: number): void {
    this.health.regenShield(amount);
  }
}
