import * as THREE from 'three';

/**
 * Visual aura effect rendered as a ground ring (TorusGeometry) and
 * semi-transparent vertical cylinder (CylinderGeometry).
 * Used for Hold (blue), Dread (purple), and Courage (gold) auras.
 * Animated opacity pulse using sin(time * 2).
 */
export class AuraEffect {
  private scene: THREE.Scene;
  private groundRing: THREE.Mesh;
  private ringMaterial: THREE.MeshBasicMaterial;
  private cylinder: THREE.Mesh;
  private cylinderMaterial: THREE.MeshBasicMaterial;
  private visible = false;
  private elapsed = 0;
  private readonly baseRingOpacity = 0.3;
  private readonly baseCylinderOpacity = 0.15;

  constructor(scene: THREE.Scene, color: number, radius: number) {
    this.scene = scene;

    // Ground ring: torus at Titan feet
    const torusGeometry = new THREE.TorusGeometry(radius, 1, 8, 64);
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.groundRing = new THREE.Mesh(torusGeometry, this.ringMaterial);
    this.groundRing.rotation.x = -Math.PI / 2; // Lay flat on ground
    this.groundRing.visible = false;
    this.groundRing.renderOrder = 998;
    scene.add(this.groundRing);

    // Vertical cylinder: semi-transparent aura field
    const cylinderGeometry = new THREE.CylinderGeometry(radius, radius, 5, 32, 1, true);
    this.cylinderMaterial = new THREE.MeshBasicMaterial({
      color: color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.cylinder = new THREE.Mesh(cylinderGeometry, this.cylinderMaterial);
    this.cylinder.visible = false;
    this.cylinder.renderOrder = 998;
    scene.add(this.cylinder);
  }

  show(): void {
    if (this.visible) return;
    this.visible = true;
    this.groundRing.visible = true;
    this.cylinder.visible = true;
  }

  hide(): void {
    if (!this.visible) return;
    this.visible = false;
    this.groundRing.visible = false;
    this.cylinder.visible = false;
    this.ringMaterial.opacity = 0;
    this.cylinderMaterial.opacity = 0;
  }

  isVisible(): boolean {
    return this.visible;
  }

  update(position: THREE.Vector3, deltaTime: number): void {
    if (!this.visible) return;

    this.elapsed += deltaTime;

    // Position at Titan feet
    this.groundRing.position.set(position.x, position.y + 0.5, position.z);
    this.cylinder.position.set(position.x, position.y + 2.5, position.z);

    // Animated opacity pulse using sin(time * 2)
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 2);
    const ringOpacity = this.baseRingOpacity * (0.6 + 0.4 * pulse);
    const cylinderOpacity = this.baseCylinderOpacity * (0.5 + 0.5 * pulse);

    this.ringMaterial.opacity = ringOpacity;
    this.cylinderMaterial.opacity = cylinderOpacity;
  }

  dispose(): void {
    this.scene.remove(this.groundRing);
    this.groundRing.geometry.dispose();
    this.ringMaterial.dispose();

    this.scene.remove(this.cylinder);
    this.cylinder.geometry.dispose();
    this.cylinderMaterial.dispose();
  }
}
