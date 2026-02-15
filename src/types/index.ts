import * as THREE from 'three';
import { Faction } from '@/factions/Faction';

/** Function that returns terrain height at world coordinates (x, z) */
export type HeightQuery = (x: number, z: number) => number;

export interface Targetable {
  takeDamage(amount: number): void;
  isAlive(): boolean;
  getPosition(): THREE.Vector3;
  getRadius(): number;
  getId(): number;
  getMesh(): THREE.Mesh;
  getHealth(): number;
  getMaxHealth(): number;
  getFaction(): Faction;
}

export interface SquadConfig {
  maxSoldiers: number;
  maxHealth: number;
  moveSpeed: number;
  attackRange: number;
  attackCooldown: number;
  attackDamage: number;
  engagementRange: number;
  radius: number;
  soldierWidth: number;
  soldierHeight: number;
  soldierDepth: number;
}

export const INFANTRY_CONFIG: SquadConfig = {
  maxSoldiers: 10,
  maxHealth: 150,
  moveSpeed: 2.5,
  attackRange: 100,
  attackCooldown: 2.0,
  attackDamage: 5,
  engagementRange: 120,
  radius: 5,
  soldierWidth: 0.4,
  soldierHeight: 1.8,
  soldierDepth: 0.3,
};

export interface InputState {
  moveForward: boolean;
  moveBackward: boolean;
  moveLeft: boolean;
  moveRight: boolean;
  aimYaw: number;
  aimPitch: number;
  selectedWeaponGroup: WeaponGroup;
  fire: boolean;
  cycleTargetNext: boolean;
  cycleTargetPrev: boolean;
  summonTroops: boolean;
}

export type ControlPointOwner = 'neutral' | 'player' | 'enemy';

export type WeaponGroup = 1 | 2 | 3;

export interface SkeletonRefs {
  root: THREE.Bone;
  pelvis: THREE.Bone;
  spine: THREE.Bone;
  arm_L: THREE.Bone;
  arm_R: THREE.Bone;
  hip_L: THREE.Bone;
  hip_R: THREE.Bone;
  knee_L: THREE.Bone;
  knee_R: THREE.Bone;
  shin_L: THREE.Bone;
  shin_R: THREE.Bone;
}

export interface MuzzleRefs {
  MUZZLE_L: THREE.Object3D;
  MUZZLE_R: THREE.Object3D;
  MUZZLE_SHOULDER_L: THREE.Object3D;
  MUZZLE_SHOULDER_R: THREE.Object3D;
  MUZZLE_SIDE_L: THREE.Object3D;
  MUZZLE_SIDE_R: THREE.Object3D;
}

export interface GameConfig {
  mapSize: number;
  titanHeight: number;
  titanMoveSpeed: number;
  titanTurnSpeed: number;
  projectileSpeed: number;
  projectileLifetime: number;
  cameraOffset: THREE.Vector3;
}

export const DEFAULT_CONFIG: GameConfig = {
  mapSize: 1000,
  titanHeight: 50,
  titanMoveSpeed: 8,
  titanTurnSpeed: 0.5,
  projectileSpeed: 200,
  projectileLifetime: 5,
  cameraOffset: new THREE.Vector3(0, 35, -60),
};

export const BONE_NAMES = [
  'root', 'pelvis', 'spine',
  'arm_L', 'arm_R',
  'hip_L', 'hip_R',
  'knee_L', 'knee_R',
  'shin_L', 'shin_R',
] as const;

export const MUZZLE_NAMES = [
  'MUZZLE_L', 'MUZZLE_R',
  'MUZZLE_SHOULDER_L', 'MUZZLE_SHOULDER_R',
  'MUZZLE_SIDE_L', 'MUZZLE_SIDE_R',
] as const;

export interface WeaponGroupConfig {
  name: string;
  muzzles: (keyof MuzzleRefs)[];
  cooldown: number;
  projectileSpeed: number;
  projectileColor: number;
  projectileScale: number;
  damage: number;
  isBeam?: boolean;
}

export const WEAPON_GROUPS: Record<WeaponGroup, WeaponGroupConfig> = {
  1: {
    name: 'MAIN CANNONS',
    muzzles: ['MUZZLE_L', 'MUZZLE_R'],
    cooldown: 1.0,
    projectileSpeed: 250,
    projectileColor: 0xFF2200,
    projectileScale: 2.0,
    damage: 100,
    isBeam: true,
  },
  2: {
    name: 'SHOULDER CANNONS',
    muzzles: ['MUZZLE_SHOULDER_L', 'MUZZLE_SHOULDER_R'],
    cooldown: 0.5,
    projectileSpeed: 300,
    projectileColor: 0xFF2200,
    projectileScale: 1.5,
    damage: 60,
  },
  3: {
    name: 'SIDE GUNS',
    muzzles: ['MUZZLE_SIDE_L', 'MUZZLE_SIDE_R'],
    cooldown: 0.25,
    projectileSpeed: 350,
    projectileColor: 0x3399FF,
    projectileScale: 1.0,
    damage: 30,
  },
};
