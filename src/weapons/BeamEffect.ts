import * as THREE from 'three';

/**
 * A single beam visual effect: a cylinder stretched between two points
 * with an additive-blending glow overlay. The beam holds at full brightness
 * then fades out.
 */
class BeamEffect {
  private beamMesh: THREE.Mesh;
  private glowMesh: THREE.Mesh;
  private beamMaterial: THREE.MeshBasicMaterial;
  private glowMaterial: THREE.MeshBasicMaterial;

  private active = false;
  private timer = 0;
  private readonly holdDuration = 0.15;
  private readonly fadeDuration = 0.2;

  // Impact glow at beam endpoint
  private impactMesh: THREE.Mesh;
  private impactMaterial: THREE.MeshBasicMaterial;

  // Reusable vectors for positioning
  private tempMidpoint = new THREE.Vector3();
  private tempDirection = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    // Core beam cylinder (thin, bright)
    const beamGeo = new THREE.CylinderGeometry(0.3, 0.3, 1, 6);
    // Rotate so Y-axis aligns with length for lookAt-based orientation
    beamGeo.rotateX(Math.PI / 2);
    this.beamMaterial = new THREE.MeshBasicMaterial({
      color: 0xFF2200,
      transparent: true,
      opacity: 1.0,
    });
    this.beamMesh = new THREE.Mesh(beamGeo, this.beamMaterial);
    this.beamMesh.visible = false;
    this.beamMesh.renderOrder = 998;
    scene.add(this.beamMesh);

    // Glow beam cylinder (wider, semi-transparent, additive blending)
    const glowGeo = new THREE.CylinderGeometry(0.9, 0.9, 1, 6);
    glowGeo.rotateX(Math.PI / 2);
    this.glowMaterial = new THREE.MeshBasicMaterial({
      color: 0xFF2200,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.glowMesh = new THREE.Mesh(glowGeo, this.glowMaterial);
    this.glowMesh.visible = false;
    this.glowMesh.renderOrder = 997;
    scene.add(this.glowMesh);

    // Impact glow sphere at beam endpoint
    const impactGeo = new THREE.SphereGeometry(1, 12, 8);
    this.impactMaterial = new THREE.MeshBasicMaterial({
      color: 0xFF4400,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.impactMesh = new THREE.Mesh(impactGeo, this.impactMaterial);
    this.impactMesh.visible = false;
    this.impactMesh.renderOrder = 999;
    scene.add(this.impactMesh);
  }

  fire(origin: THREE.Vector3, target: THREE.Vector3, color: number): void {
    this.active = true;
    this.timer = 0;

    // Set beam colors
    this.beamMaterial.color.setHex(color);
    this.glowMaterial.color.setHex(color);
    this.impactMaterial.color.setHex(color);

    // Calculate midpoint and distance
    this.tempMidpoint.addVectors(origin, target).multiplyScalar(0.5);
    const distance = origin.distanceTo(target);

    // Position and orient beam core
    this.beamMesh.position.copy(this.tempMidpoint);
    this.tempDirection.subVectors(target, origin);
    this.beamMesh.lookAt(target);
    this.beamMesh.scale.set(1, 1, distance);
    this.beamMesh.visible = true;
    this.beamMaterial.opacity = 1.0;

    // Position and orient glow beam
    this.glowMesh.position.copy(this.tempMidpoint);
    this.glowMesh.lookAt(target);
    this.glowMesh.scale.set(1, 1, distance);
    this.glowMesh.visible = true;
    this.glowMaterial.opacity = 0.35;

    // Position impact glow at target
    this.impactMesh.position.copy(target);
    this.impactMesh.scale.setScalar(2);
    this.impactMesh.visible = true;
    this.impactMaterial.opacity = 0.8;
  }

  update(deltaTime: number): void {
    if (!this.active) return;

    this.timer += deltaTime;

    if (this.timer <= this.holdDuration) {
      // Hold phase: full brightness, slight pulse
      const pulse = 1.0 + Math.sin(this.timer * 60) * 0.1;
      this.beamMaterial.opacity = 1.0;
      this.glowMaterial.opacity = 0.35 * pulse;

      // Impact glow expands slightly during hold
      const impactScale = 2 + (this.timer / this.holdDuration) * 2;
      this.impactMesh.scale.setScalar(impactScale);
    } else if (this.timer <= this.holdDuration + this.fadeDuration) {
      // Fade phase
      const fadeT = (this.timer - this.holdDuration) / this.fadeDuration;
      const fadeAlpha = 1.0 - fadeT;
      this.beamMaterial.opacity = fadeAlpha;
      this.glowMaterial.opacity = 0.35 * fadeAlpha;
      this.impactMaterial.opacity = 0.8 * fadeAlpha;

      // Impact glow continues expanding as it fades
      const impactScale = 4 + fadeT * 3;
      this.impactMesh.scale.setScalar(impactScale);
    } else {
      // Done - hide everything
      this.active = false;
      this.beamMesh.visible = false;
      this.glowMesh.visible = false;
      this.impactMesh.visible = false;
    }
  }

  isActive(): boolean {
    return this.active;
  }
}

/**
 * Pool of BeamEffect instances for efficient reuse.
 * Allocates a fixed number of beams that cycle for overlapping shots.
 */
export class BeamEffectPool {
  private beams: BeamEffect[];
  private nextIndex = 0;

  constructor(scene: THREE.Scene, poolSize: number = 4) {
    this.beams = [];
    for (let i = 0; i < poolSize; i++) {
      this.beams.push(new BeamEffect(scene));
    }
  }

  fire(origin: THREE.Vector3, target: THREE.Vector3, color: number): void {
    // Find an inactive beam, or reuse the oldest
    let beam: BeamEffect | null = null;
    for (let i = 0; i < this.beams.length; i++) {
      if (!this.beams[i].isActive()) {
        beam = this.beams[i];
        break;
      }
    }

    if (!beam) {
      // All active: overwrite the next in round-robin order
      beam = this.beams[this.nextIndex];
      this.nextIndex = (this.nextIndex + 1) % this.beams.length;
    }

    beam.fire(origin, target, color);
  }

  update(deltaTime: number): void {
    for (const beam of this.beams) {
      beam.update(deltaTime);
    }
  }
}
