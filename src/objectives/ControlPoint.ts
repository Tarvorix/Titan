import * as THREE from 'three';
import { ControlPointOwner, HeightQuery } from '@/types/index';

export class ControlPoint {
  private scene: THREE.Scene;
  private position: THREE.Vector3;
  private captureRadius: number;
  private captureProgress = 0; // -1.0 (enemy) to +1.0 (player)
  private owner: ControlPointOwner = 'neutral';
  private contested = false;

  // Capture rate constants
  private readonly titanCaptureRate = 0.05;
  private readonly friendlySquadCaptureRate = 0.02;
  private readonly enemySquadCaptureRate = 0.03;
  private readonly ownerThreshold = 0.8;

  // Visual elements
  private platformMesh: THREE.Mesh;
  private pillarMeshes: THREE.Mesh[] = [];
  private ringMesh: THREE.Mesh;
  private beamMesh: THREE.Mesh;
  private beamMaterial: THREE.MeshBasicMaterial;
  private ringMaterial: THREE.MeshBasicMaterial;
  private pillarMaterial: THREE.MeshStandardMaterial;

  // Animation
  private pulseTime = 0;

  // Reusable objects for per-frame distance calculations (eliminates ~22 Vector2 allocations/frame)
  private tempVec2 = new THREE.Vector2();
  private tempColor = new THREE.Color();
  private tempEmissiveColor = new THREE.Color();

  constructor(scene: THREE.Scene, position: THREE.Vector3, radius: number = 40, getHeightAt?: HeightQuery) {
    this.scene = scene;
    this.position = position.clone();
    this.captureRadius = radius;

    // Sample terrain height at control point center
    const baseY = getHeightAt ? getHeightAt(this.position.x, this.position.z) : 0;
    this.position.y = baseY;

    // --- Platform: flat circular base ---
    const platformGeometry = new THREE.CylinderGeometry(radius, radius, 0.5, 64);
    const platformMaterial = new THREE.MeshStandardMaterial({
      color: 0x2A2A2A,
      roughness: 0.6,
      metalness: 0.8,
    });
    this.platformMesh = new THREE.Mesh(platformGeometry, platformMaterial);
    this.platformMesh.position.copy(this.position);
    this.platformMesh.position.y = baseY + 0.25;
    this.platformMesh.receiveShadow = true;
    scene.add(this.platformMesh);

    // --- 6 Pillars around the edge ---
    this.pillarMaterial = new THREE.MeshStandardMaterial({
      color: 0x444444,
      roughness: 0.5,
      metalness: 0.7,
    });
    const pillarGeometry = new THREE.CylinderGeometry(1, 1.2, 15, 12);

    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const pillarX = this.position.x + Math.cos(angle) * (radius - 3);
      const pillarZ = this.position.z + Math.sin(angle) * (radius - 3);
      const pillarY = getHeightAt ? getHeightAt(pillarX, pillarZ) : 0;

      const pillar = new THREE.Mesh(pillarGeometry, this.pillarMaterial);
      pillar.position.set(pillarX, pillarY + 7.5, pillarZ);
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      scene.add(pillar);
      this.pillarMeshes.push(pillar);
    }

    // --- Glowing ring at capture zone boundary ---
    const ringGeometry = new THREE.TorusGeometry(radius, 0.5, 8, 64);
    this.ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xAAAAAA,
      transparent: true,
      opacity: 0.6,
    });
    this.ringMesh = new THREE.Mesh(ringGeometry, this.ringMaterial);
    this.ringMesh.position.copy(this.position);
    this.ringMesh.position.y = baseY + 0.6;
    this.ringMesh.rotation.x = -Math.PI / 2;
    scene.add(this.ringMesh);

    // --- Vertical beam of light from center ---
    const beamGeometry = new THREE.CylinderGeometry(0.8, 0.8, 80, 8);
    this.beamMaterial = new THREE.MeshBasicMaterial({
      color: 0xAAAAAA,
      transparent: true,
      opacity: 0.4,
    });
    this.beamMesh = new THREE.Mesh(beamGeometry, this.beamMaterial);
    this.beamMesh.position.copy(this.position);
    this.beamMesh.position.y = baseY + 40;
    scene.add(this.beamMesh);
  }

  update(
    deltaTime: number,
    titanPosition: THREE.Vector3,
    friendlySquadPositions: THREE.Vector3[],
    enemySquadPositions: THREE.Vector3[],
  ): void {
    // Count presence within capture radius
    let playerPresence = 0;
    let enemyPresence = 0;

    // Titan presence (reusing pooled vector)
    const titanDist = this.tempVec2.set(
      titanPosition.x - this.position.x,
      titanPosition.z - this.position.z,
    ).length();
    if (titanDist <= this.captureRadius) {
      playerPresence += 1;
    }

    // Friendly squad presence
    for (const pos of friendlySquadPositions) {
      const dist = this.tempVec2.set(
        pos.x - this.position.x,
        pos.z - this.position.z,
      ).length();
      if (dist <= this.captureRadius) {
        playerPresence += 1;
      }
    }

    // Enemy squad presence
    for (const pos of enemySquadPositions) {
      const dist = this.tempVec2.set(
        pos.x - this.position.x,
        pos.z - this.position.z,
      ).length();
      if (dist <= this.captureRadius) {
        enemyPresence += 1;
      }
    }

    // Determine contested state and capture direction
    this.contested = playerPresence > 0 && enemyPresence > 0;

    if (this.contested) {
      // Contested: slow progress toward side with more presence
      const balance = playerPresence - enemyPresence;
      if (balance > 0) {
        this.captureProgress += 0.01 * deltaTime;
      } else if (balance < 0) {
        this.captureProgress -= 0.01 * deltaTime;
      }
      // If equal, no change
    } else if (playerPresence > 0) {
      // Player capturing
      // Titan contributes base rate, each friendly squad adds extra
      const titanContribution = titanDist <= this.captureRadius ? this.titanCaptureRate : 0;
      let friendlyContribution = 0;
      for (const pos of friendlySquadPositions) {
        const dist = this.tempVec2.set(
          pos.x - this.position.x,
          pos.z - this.position.z,
        ).length();
        if (dist <= this.captureRadius) {
          friendlyContribution += this.friendlySquadCaptureRate;
        }
      }
      this.captureProgress += (titanContribution + friendlyContribution) * deltaTime;
    } else if (enemyPresence > 0) {
      // Enemy capturing
      this.captureProgress -= enemyPresence * this.enemySquadCaptureRate * deltaTime;
    }

    // Clamp progress
    this.captureProgress = Math.max(-1.0, Math.min(1.0, this.captureProgress));

    // Determine owner
    if (this.captureProgress >= this.ownerThreshold) {
      this.owner = 'player';
    } else if (this.captureProgress <= -this.ownerThreshold) {
      this.owner = 'enemy';
    } else {
      this.owner = 'neutral';
    }

    // Update visuals
    this.updateVisuals(deltaTime);
  }

  private updateVisuals(deltaTime: number): void {
    this.pulseTime += deltaTime;

    // Calculate color based on capture progress (reusing pooled color)
    // -1.0 = red, 0.0 = white/gray, +1.0 = blue/gold
    if (this.captureProgress > 0) {
      // Lerp from white to blue as progress goes 0 -> 1
      this.tempColor.setRGB(
        1.0 - this.captureProgress * 0.73,  // 1.0 -> 0.27
        1.0 - this.captureProgress * 0.47,  // 1.0 -> 0.53
        1.0,                                  // stays 1.0 (blue)
      );
    } else {
      // Lerp from white to red as progress goes 0 -> -1
      const t = -this.captureProgress;
      this.tempColor.setRGB(
        1.0,                                  // stays 1.0 (red)
        1.0 - t * 0.8,                        // 1.0 -> 0.2
        1.0 - t * 0.8,                        // 1.0 -> 0.2
      );
    }

    // Beam color and opacity
    this.beamMaterial.color.copy(this.tempColor);
    let beamOpacity = 0.3 + Math.abs(this.captureProgress) * 0.4;
    if (this.contested) {
      // Pulse when contested
      beamOpacity += Math.sin(this.pulseTime * 4) * 0.15;
    }
    this.beamMaterial.opacity = Math.max(0.1, Math.min(0.8, beamOpacity));

    // Ring color and pulse
    this.ringMaterial.color.copy(this.tempColor);
    let ringOpacity = 0.4 + Math.abs(this.captureProgress) * 0.3;
    if (this.contested) {
      ringOpacity += Math.sin(this.pulseTime * 4) * 0.2;
    }
    this.ringMaterial.opacity = Math.max(0.2, Math.min(0.9, ringOpacity));

    // Ring scale pulse when contested
    if (this.contested) {
      const pulse = 1.0 + Math.sin(this.pulseTime * 3) * 0.03;
      this.ringMesh.scale.set(pulse, pulse, pulse);
    } else {
      this.ringMesh.scale.set(1, 1, 1);
    }

    // Pillar emissive glow based on ownership (reusing pooled color)
    if (this.owner === 'player') {
      this.tempEmissiveColor.setHex(0x1133AA);
    } else if (this.owner === 'enemy') {
      this.tempEmissiveColor.setHex(0xAA1111);
    } else {
      this.tempEmissiveColor.setHex(0x222222);
    }
    this.pillarMaterial.emissive.copy(this.tempEmissiveColor);
    this.pillarMaterial.emissiveIntensity = 0.5 + Math.abs(this.captureProgress) * 0.5;
  }

  getCaptureProgress(): number {
    return this.captureProgress;
  }

  getOwner(): ControlPointOwner {
    return this.owner;
  }

  isContested(): boolean {
    return this.contested;
  }

  isPlayerOwned(): boolean {
    return this.owner === 'player';
  }

  getPosition(): THREE.Vector3 {
    return this.position;
  }

  getRadius(): number {
    return this.captureRadius;
  }

  dispose(): void {
    this.scene.remove(this.platformMesh);
    this.platformMesh.geometry.dispose();
    (this.platformMesh.material as THREE.Material).dispose();

    for (const pillar of this.pillarMeshes) {
      this.scene.remove(pillar);
      pillar.geometry.dispose();
    }
    this.pillarMaterial.dispose();

    this.scene.remove(this.ringMesh);
    this.ringMesh.geometry.dispose();
    this.ringMaterial.dispose();

    this.scene.remove(this.beamMesh);
    this.beamMesh.geometry.dispose();
    this.beamMaterial.dispose();
  }
}
