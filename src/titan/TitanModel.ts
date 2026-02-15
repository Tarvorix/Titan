import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { SkeletonRefs, MuzzleRefs, BONE_NAMES, MUZZLE_NAMES } from '@/types/index';

export interface BoneRestPose {
  x: number;
  y: number;
  z: number;
}

export class TitanModel {
  private model: THREE.Group;
  private skeleton: SkeletonRefs;
  private muzzles: MuzzleRefs;
  private scaleFactor: number;
  private restPoses: Map<string, BoneRestPose> = new Map();
  private hitboxMesh: THREE.Mesh;

  constructor(scene: THREE.Scene, gltf: GLTF, targetHeight: number) {
    this.model = gltf.scene;

    // Compute bounding box to determine model's native height
    const box = new THREE.Box3().setFromObject(this.model);
    const modelHeight = box.max.y - box.min.y;

    // Scale model to target height (55 meters)
    this.scaleFactor = targetHeight / modelHeight;
    this.model.scale.setScalar(this.scaleFactor);

    // Enable shadows on all meshes
    this.model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Extract skeleton bone references
    const skeletonMap: Record<string, THREE.Bone> = {};
    this.model.traverse((child) => {
      if ((child as THREE.Bone).isBone && BONE_NAMES.includes(child.name as typeof BONE_NAMES[number])) {
        skeletonMap[child.name] = child as THREE.Bone;
      }
    });
    this.skeleton = skeletonMap as unknown as SkeletonRefs;

    // Validate bones and store rest pose rotations
    for (const name of BONE_NAMES) {
      if (!skeletonMap[name]) {
        console.warn(`Bone "${name}" not found in model`);
      } else {
        const bone = skeletonMap[name];
        this.restPoses.set(name, {
          x: bone.rotation.x,
          y: bone.rotation.y,
          z: bone.rotation.z,
        });
      }
    }

    // Extract muzzle point references
    const muzzleMap: Record<string, THREE.Object3D> = {};
    for (const name of MUZZLE_NAMES) {
      const obj = this.model.getObjectByName(name);
      if (obj) {
        muzzleMap[name] = obj;
      } else {
        console.warn(`Muzzle "${name}" not found in model`);
      }
    }
    this.muzzles = muzzleMap as unknown as MuzzleRefs;

    // Position model at origin on the ground
    // Adjust Y so feet are on the ground after scaling
    const scaledBox = new THREE.Box3().setFromObject(this.model);
    this.model.position.y = -scaledBox.min.y;

    scene.add(this.model);

    // Create invisible hitbox for targeting raycasts (cylinder approximating Titan body)
    const hitboxGeometry = new THREE.CylinderGeometry(15, 15, targetHeight, 12);
    const hitboxMaterial = new THREE.MeshBasicMaterial({ visible: false });
    this.hitboxMesh = new THREE.Mesh(hitboxGeometry, hitboxMaterial);
    this.hitboxMesh.position.copy(this.model.position);
    this.hitboxMesh.position.y = this.model.position.y + targetHeight / 2;
    scene.add(this.hitboxMesh);
  }

  getModel(): THREE.Group {
    return this.model;
  }

  getSkeleton(): SkeletonRefs {
    return this.skeleton;
  }

  getMuzzles(): MuzzleRefs {
    return this.muzzles;
  }

  getScaleFactor(): number {
    return this.scaleFactor;
  }

  getRestPose(boneName: string): BoneRestPose {
    return this.restPoses.get(boneName) ?? { x: 0, y: 0, z: 0 };
  }

  getPosition(): THREE.Vector3 {
    return this.model.position;
  }

  getHitboxMesh(): THREE.Mesh {
    return this.hitboxMesh;
  }

  setPosition(x: number, y: number, z: number): void {
    this.model.position.set(x, y, z);
    // Keep hitbox in sync
    this.hitboxMesh.position.set(x, y + 25, z);
  }

  setRotationY(angle: number): void {
    this.model.rotation.y = angle;
  }

  getRotationY(): number {
    return this.model.rotation.y;
  }
}
