import * as THREE from 'three';
import { InputState, Targetable } from '@/types/index';

export interface TargetProvider {
  getAlive(): Targetable[];
  getSortedByDistance(ref: THREE.Vector3): Targetable[];
  getMeshes(): THREE.Mesh[];
}

export class TargetingSystem {
  private targetProvider: TargetProvider;
  private camera: THREE.PerspectiveCamera;
  private scene: THREE.Scene;
  private lockedTarget: Targetable | null = null;

  // 3D Lock-on indicator
  private indicatorGroup: THREE.Group;
  private pulseTimer = 0;

  // For click-to-lock raycasting
  private raycaster = new THREE.Raycaster();
  private screenCenter = new THREE.Vector2(0, 0);

  // Reference to titan position (for distance sorting)
  private titanPosition: THREE.Vector3;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    targetProvider: TargetProvider,
    titanPosition: THREE.Vector3,
  ) {
    this.scene = scene;
    this.camera = camera;
    this.targetProvider = targetProvider;
    this.titanPosition = titanPosition;

    this.indicatorGroup = new THREE.Group();
    this.indicatorGroup.visible = false;
    this.indicatorGroup.renderOrder = 998;
    this.createLockOnIndicator();
    scene.add(this.indicatorGroup);
  }

  private createLockOnIndicator(): void {
    const bracketMaterial = new THREE.MeshBasicMaterial({
      color: 0xFFD700,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
    });

    // 4 corner bracket groups, each an "L" shape
    for (let i = 0; i < 4; i++) {
      const cornerGroup = new THREE.Group();

      // Horizontal arm of the L
      const hGeo = new THREE.BoxGeometry(1, 0.5, 0.5);
      const hMesh = new THREE.Mesh(hGeo, bracketMaterial.clone());

      // Vertical arm of the L
      const vGeo = new THREE.BoxGeometry(0.5, 0.5, 1);
      const vMesh = new THREE.Mesh(vGeo, bracketMaterial.clone());

      cornerGroup.add(hMesh);
      cornerGroup.add(vMesh);

      this.indicatorGroup.add(cornerGroup);
    }

    // Center diamond indicator (small rotated square lying flat)
    const diamondGeo = new THREE.PlaneGeometry(3, 3);
    const diamondMat = new THREE.MeshBasicMaterial({
      color: 0xFFD700,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const diamond = new THREE.Mesh(diamondGeo, diamondMat);
    diamond.rotation.x = -Math.PI / 2;
    diamond.rotation.z = Math.PI / 4;
    this.indicatorGroup.add(diamond);
  }

  update(inputState: InputState, deltaTime: number): void {
    // Handle target cycling input
    if (inputState.cycleTargetNext) {
      this.cycleTarget(1);
    } else if (inputState.cycleTargetPrev) {
      this.cycleTarget(-1);
    }

    // Check if locked target is still alive
    if (this.lockedTarget && !this.lockedTarget.isAlive()) {
      this.autoAdvanceTarget();
    }

    // Update indicator position and animation
    this.updateIndicator(deltaTime);
  }

  private cycleTarget(direction: 1 | -1): void {
    const sorted = this.targetProvider.getSortedByDistance(this.titanPosition);

    if (sorted.length === 0) {
      this.lockedTarget = null;
      this.indicatorGroup.visible = false;
      return;
    }

    if (this.lockedTarget === null) {
      // No target locked - lock the nearest alive target
      this.lockedTarget = sorted[0];
    } else {
      // Find current target in the sorted list
      const currentIndex = sorted.findIndex(t => t.getId() === this.lockedTarget!.getId());

      if (currentIndex === -1) {
        // Current locked target not in alive list, lock nearest
        this.lockedTarget = sorted[0];
      } else {
        // Cycle forward or backward with wrapping
        let nextIndex = currentIndex + direction;
        if (nextIndex >= sorted.length) nextIndex = 0;
        if (nextIndex < 0) nextIndex = sorted.length - 1;
        this.lockedTarget = sorted[nextIndex];
      }
    }

    this.indicatorGroup.visible = this.lockedTarget !== null;
  }

  private autoAdvanceTarget(): void {
    const sorted = this.targetProvider.getSortedByDistance(this.titanPosition);

    if (sorted.length === 0) {
      this.lockedTarget = null;
      this.indicatorGroup.visible = false;
      return;
    }

    this.lockedTarget = sorted[0];
    this.indicatorGroup.visible = true;
  }

  private updateIndicator(deltaTime: number): void {
    if (!this.lockedTarget || !this.indicatorGroup.visible) return;

    const targetPos = this.lockedTarget.getPosition();
    const targetRadius = this.lockedTarget.getRadius();

    // Position indicator at target center
    this.indicatorGroup.position.copy(targetPos);

    // Scale brackets proportional to target radius
    // Bracket square extends 50% beyond target
    const bracketSize = targetRadius * 2.0;
    const armLength = bracketSize * 0.4;

    // Position the 4 corner groups
    for (let i = 0; i < 4; i++) {
      const corner = this.indicatorGroup.children[i] as THREE.Group;
      const angle = (i * Math.PI) / 2 + Math.PI / 4; // 45, 135, 225, 315 degrees
      const cornerDist = bracketSize * 0.707; // sqrt(2)/2 for diagonal

      corner.position.set(
        Math.cos(angle) * cornerDist,
        0,
        Math.sin(angle) * cornerDist,
      );

      // Scale and position each arm of the L
      const hMesh = corner.children[0];
      hMesh.scale.set(armLength, 1, 1);
      hMesh.position.set(armLength * 0.5, 0, 0);

      const vMesh = corner.children[1];
      vMesh.scale.set(1, 1, armLength);
      vMesh.position.set(0, 0, armLength * 0.5);

      corner.rotation.y = (i * Math.PI) / 2;
    }

    // Pulse animation
    this.pulseTimer += deltaTime * 3;
    const pulseFactor = 1.0 + 0.08 * Math.sin(this.pulseTimer);
    this.indicatorGroup.scale.setScalar(pulseFactor);
  }

  tryLockFromClick(): void {
    this.raycaster.setFromCamera(this.screenCenter, this.camera);

    const targetMeshes = this.targetProvider.getMeshes();
    const intersects = this.raycaster.intersectObjects(targetMeshes, false);

    if (intersects.length > 0) {
      const hitMesh = intersects[0].object as THREE.Mesh;
      const aliveTargets = this.targetProvider.getAlive();

      for (const target of aliveTargets) {
        if (target.getMesh() === hitMesh) {
          this.lockedTarget = target;
          this.indicatorGroup.visible = true;
          return;
        }
      }
    }
  }

  getLockedTarget(): Targetable | null {
    return this.lockedTarget;
  }

  getLockedTargetPosition(): THREE.Vector3 | null {
    if (this.lockedTarget && this.lockedTarget.isAlive()) {
      return this.lockedTarget.getPosition();
    }
    return null;
  }

  hasLockedTarget(): boolean {
    return this.lockedTarget !== null && this.lockedTarget.isAlive();
  }

  clearLock(): void {
    this.lockedTarget = null;
    this.indicatorGroup.visible = false;
  }

  getLockedTargetDistance(): number {
    if (!this.lockedTarget) return 0;
    return this.lockedTarget.getPosition().distanceTo(this.titanPosition);
  }

  getLockedTargetHealthRatio(): number {
    if (!this.lockedTarget) return 0;
    return this.lockedTarget.getHealth() / this.lockedTarget.getMaxHealth();
  }

  dispose(): void {
    this.scene.remove(this.indicatorGroup);
    for (const child of this.indicatorGroup.children) {
      if (child instanceof THREE.Group) {
        for (const subChild of child.children) {
          if (subChild instanceof THREE.Mesh) {
            subChild.geometry.dispose();
            (subChild.material as THREE.Material).dispose();
          }
        }
      } else if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }
}
