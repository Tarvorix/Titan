import * as THREE from 'three';
import { Targetable, HeightQuery, BaseDefinition, BASE_HALF_WIDTH, BASE_HALF_DEPTH } from '@/types/index';
import { Faction, FACTION_COLORS } from '@/factions/Faction';

export class Base implements Targetable {
  private static nextId = 1000; // Start at 1000 to avoid collision with squad IDs
  private readonly id: number;
  private scene: THREE.Scene;
  private faction: Faction;
  private position: THREE.Vector3;
  private maxHealth: number;
  private health: number;
  private radius: number;
  private alive = true;

  // Visual elements
  private platformMesh: THREE.Mesh;
  private towerMesh: THREE.Mesh;
  private towerMaterial: THREE.MeshStandardMaterial;
  private pillarMeshes: THREE.Mesh[] = [];
  private pillarMaterial: THREE.MeshStandardMaterial;
  private hitboxMesh: THREE.Mesh;
  private beamMesh: THREE.Mesh;
  private beamMaterial: THREE.MeshBasicMaterial;

  // Damage state tracking
  private lastDamageState = 0; // 0=full, 1=75%, 2=50%, 3=25%

  // Animation
  private pulseTime = 0;

  constructor(
    scene: THREE.Scene,
    definition: BaseDefinition,
    faction: Faction,
    getHeightAt: HeightQuery,
  ) {
    this.id = Base.nextId++;
    this.scene = scene;
    this.faction = faction;
    this.position = definition.position.clone();
    this.maxHealth = definition.maxHealth;
    this.health = definition.maxHealth;
    this.radius = definition.radius;

    const baseY = getHeightAt(this.position.x, this.position.z);
    this.position.y = baseY;

    const colors = FACTION_COLORS[faction];

    // --- Platform: wide rectangular base spanning both lanes ---
    const platformWidth = BASE_HALF_WIDTH * 2;  // 400m wide (x=-200 to x=+200)
    const platformDepth = BASE_HALF_DEPTH * 2;  // 140m deep
    const platformGeo = new THREE.BoxGeometry(platformWidth, 1, platformDepth);
    const platformMat = new THREE.MeshStandardMaterial({
      color: 0x1A1A1A,
      roughness: 0.5,
      metalness: 0.9,
    });
    this.platformMesh = new THREE.Mesh(platformGeo, platformMat);
    this.platformMesh.position.copy(this.position);
    this.platformMesh.position.y = baseY + 0.5;
    this.platformMesh.receiveShadow = true;
    scene.add(this.platformMesh);

    // --- Central tower ---
    this.towerMaterial = new THREE.MeshStandardMaterial({
      color: colors.primary,
      roughness: 0.4,
      metalness: 0.8,
      emissive: new THREE.Color(colors.primary),
      emissiveIntensity: 0.3,
    });
    const towerGeo = new THREE.CylinderGeometry(4, 6, 40, 8);
    this.towerMesh = new THREE.Mesh(towerGeo, this.towerMaterial);
    this.towerMesh.position.copy(this.position);
    this.towerMesh.position.y = baseY + 20;
    this.towerMesh.castShadow = true;
    scene.add(this.towerMesh);

    // --- 4 Defensive pillars at lane entrances ---
    this.pillarMaterial = new THREE.MeshStandardMaterial({
      color: 0x555555,
      roughness: 0.5,
      metalness: 0.7,
      emissive: new THREE.Color(colors.primary),
      emissiveIntensity: 0.2,
    });
    const pillarGeo = new THREE.CylinderGeometry(3, 3.5, 30, 8);

    // Position pillars at the 4 corners where lanes meet the base edges
    const pillarPositions = [
      { x: this.position.x - BASE_HALF_WIDTH * 0.75, z: this.position.z - BASE_HALF_DEPTH * 0.7 },
      { x: this.position.x + BASE_HALF_WIDTH * 0.75, z: this.position.z - BASE_HALF_DEPTH * 0.7 },
      { x: this.position.x - BASE_HALF_WIDTH * 0.75, z: this.position.z + BASE_HALF_DEPTH * 0.7 },
      { x: this.position.x + BASE_HALF_WIDTH * 0.75, z: this.position.z + BASE_HALF_DEPTH * 0.7 },
    ];

    for (const pos of pillarPositions) {
      const pillarY = getHeightAt(pos.x, pos.z);
      const pillar = new THREE.Mesh(pillarGeo, this.pillarMaterial);
      pillar.position.set(pos.x, pillarY + 15, pos.z);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
      this.pillarMeshes.push(pillar);
    }

    // --- Vertical beam from tower top ---
    this.beamMaterial = new THREE.MeshBasicMaterial({
      color: colors.primary,
      transparent: true,
      opacity: 0.5,
    });
    const beamGeo = new THREE.CylinderGeometry(1.5, 1.5, 100, 8);
    this.beamMesh = new THREE.Mesh(beamGeo, this.beamMaterial);
    this.beamMesh.position.copy(this.position);
    this.beamMesh.position.y = baseY + 90;
    scene.add(this.beamMesh);

    // --- Invisible hitbox for targeting ---
    const hitboxGeo = new THREE.CylinderGeometry(this.radius * 0.5, this.radius * 0.5, 40, 12);
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitboxMesh = new THREE.Mesh(hitboxGeo, hitboxMat);
    this.hitboxMesh.position.copy(this.position);
    this.hitboxMesh.position.y = baseY + 20;
    scene.add(this.hitboxMesh);
  }

  update(deltaTime: number): void {
    if (!this.alive) return;

    this.pulseTime += deltaTime;

    // Update beam pulse
    this.beamMaterial.opacity = 0.3 + Math.sin(this.pulseTime * 1.5) * 0.15;

    // Check for visual damage states
    const healthRatio = this.health / this.maxHealth;
    let damageState = 0;
    if (healthRatio <= 0.25) damageState = 3;
    else if (healthRatio <= 0.50) damageState = 2;
    else if (healthRatio <= 0.75) damageState = 1;

    if (damageState !== this.lastDamageState) {
      this.lastDamageState = damageState;
      this.updateDamageVisuals(damageState);
    }
  }

  private updateDamageVisuals(state: number): void {
    // Remove pillars as damage increases
    for (let i = 0; i < this.pillarMeshes.length; i++) {
      if (i < state) {
        // "Crumble" — shrink and darken the pillar
        this.pillarMeshes[i].scale.set(0.5, 0.3, 0.5);
        this.pillarMeshes[i].position.y -= 8;
      }
    }

    // Tower darkens and shrinks slightly with damage
    const darkening = state * 0.2;
    this.towerMaterial.emissiveIntensity = Math.max(0, 0.3 - darkening);
    this.towerMesh.scale.y = 1.0 - state * 0.1;

    // Beam weakens
    this.beamMaterial.opacity = Math.max(0.1, 0.5 - state * 0.1);
  }

  // --- Targetable interface ---

  takeDamage(amount: number): void {
    if (!this.alive) return;
    this.health = Math.max(0, this.health - amount);
    if (this.health <= 0) {
      this.alive = false;
      this.onDestroyed();
    }
  }

  private onDestroyed(): void {
    // Collapse visuals — tower shrinks, beam disappears, everything darkens
    this.towerMesh.scale.set(0.3, 0.1, 0.3);
    this.towerMaterial.emissiveIntensity = 0;
    this.towerMaterial.color.setHex(0x222222);
    this.beamMesh.visible = false;
    this.pillarMaterial.emissiveIntensity = 0;
    this.pillarMaterial.color.setHex(0x222222);

    for (const pillar of this.pillarMeshes) {
      pillar.scale.set(0.3, 0.1, 0.3);
    }
  }

  isAlive(): boolean {
    return this.alive;
  }

  getPosition(): THREE.Vector3 {
    return this.position;
  }

  getRadius(): number {
    return this.radius;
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
    return this.maxHealth;
  }

  getFaction(): Faction {
    return this.faction;
  }

  getHealthRatio(): number {
    return this.health / this.maxHealth;
  }

  dispose(): void {
    this.scene.remove(this.platformMesh);
    this.platformMesh.geometry.dispose();
    (this.platformMesh.material as THREE.Material).dispose();

    this.scene.remove(this.towerMesh);
    this.towerMesh.geometry.dispose();
    this.towerMaterial.dispose();

    for (const pillar of this.pillarMeshes) {
      this.scene.remove(pillar);
      pillar.geometry.dispose();
    }
    this.pillarMaterial.dispose();

    this.scene.remove(this.beamMesh);
    this.beamMesh.geometry.dispose();
    this.beamMaterial.dispose();

    this.scene.remove(this.hitboxMesh);
    this.hitboxMesh.geometry.dispose();
    (this.hitboxMesh.material as THREE.Material).dispose();
  }
}
