import * as THREE from 'three';
import { TargetingSystem } from '@/targeting/TargetingSystem';
import { HeightQuery } from '@/types/index';

export class TargetReticle {
  private group: THREE.Group;
  private camera: THREE.PerspectiveCamera;
  private targetingSystem: TargetingSystem | null = null;
  private raycaster = new THREE.Raycaster();
  private screenCenter = new THREE.Vector2(0, 0);
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private getHeightAt: HeightQuery;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, getHeightAt: HeightQuery) {
    this.camera = camera;
    this.getHeightAt = getHeightAt;
    this.group = new THREE.Group();

    // Outer ring — 14m diameter, clearly visible from Commander's View
    const outerRingGeo = new THREE.RingGeometry(6, 7, 48);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xFFD700,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    this.group.add(outerRing);

    // Inner ring — 4m diameter
    const innerRingGeo = new THREE.RingGeometry(1.5, 2, 32);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xFFD700,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    this.group.add(innerRing);

    // Cross lines (4 short bars connecting inner and outer rings)
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0xFFD700,
      transparent: true,
      opacity: 0.4,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (let i = 0; i < 4; i++) {
      const lineGeo = new THREE.PlaneGeometry(0.5, 3.5);
      const line = new THREE.Mesh(lineGeo, lineMat);
      line.rotation.x = -Math.PI / 2;
      const angle = (i * Math.PI) / 2;
      // Position between inner ring (2m) and outer ring (6m) — centered at 4m
      line.position.x = Math.cos(angle) * 4;
      line.position.z = Math.sin(angle) * 4;
      line.rotation.z = -angle;
      this.group.add(line);
    }

    // Center dot
    const dotGeo = new THREE.CircleGeometry(0.5, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xFFD700,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dot = new THREE.Mesh(dotGeo, dotMat);
    dot.rotation.x = -Math.PI / 2;
    this.group.add(dot);

    // Slightly above ground to prevent z-fighting
    this.group.position.y = 0.15;
    this.group.renderOrder = 999;

    scene.add(this.group);
  }

  setTargetingSystem(targetingSystem: TargetingSystem): void {
    this.targetingSystem = targetingSystem;
  }

  update(): void {
    // If a target is locked, snap reticle to target's ground position
    if (this.targetingSystem && this.targetingSystem.hasLockedTarget()) {
      const lockedPos = this.targetingSystem.getLockedTargetPosition();
      if (lockedPos) {
        this.group.position.x = lockedPos.x;
        this.group.position.z = lockedPos.z;
        this.group.position.y = this.getHeightAt(lockedPos.x, lockedPos.z) + 0.15;
        return;
      }
    }

    // Fallback: ground raycast for XZ, then sample terrain for Y
    this.raycaster.setFromCamera(this.screenCenter, this.camera);

    const aimPoint = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, aimPoint);

    if (hit) {
      this.group.position.x = aimPoint.x;
      this.group.position.z = aimPoint.z;
      this.group.position.y = this.getHeightAt(aimPoint.x, aimPoint.z) + 0.15;
    }
  }
}
