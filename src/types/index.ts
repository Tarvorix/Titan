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
  // Middle-click target lock (combat mode)
  lockTarget: boolean;
  // G key: cycle spawn unit type
  cycleUnitType: boolean;
  // Tactical mode fields
  toggleTactical: boolean;
  tacticalMode: boolean;
  tacticalClick: { x: number; y: number; shiftHeld: boolean } | null;
  orderHotkey: OrderType | null;
  // Special ability activation
  activateHold: boolean;
  activateOvercharge: boolean;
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

// ===== Phase 2 Types =====

/** Unit type categories for support units */
export enum UnitType {
  INFANTRY = 'infantry',
  HEAVY_INFANTRY = 'heavy_infantry',
  ARMOR = 'armor',
  ARTILLERY = 'artillery',
}

/** Orders that can be issued to squads */
export enum OrderType {
  SCOUT = 'scout',
  ATTACK = 'attack',
  DEFEND = 'defend',
  RETREAT = 'retreat',
}

/** Special abilities for Titans */
export enum SpecialAbility {
  HOLD = 'hold',
  OVERCHARGE = 'overcharge',
  AURA_DREAD = 'aura_dread',
  AURA_COURAGE = 'aura_courage',
}

/** Game camera/input mode */
export enum GameMode {
  COMBAT = 'combat',
  TACTICAL = 'tactical',
}

/** Victory condition types */
export type VictoryCondition = 'base_destroyed' | 'nexus_control' | 'victory_points';

/** Configuration for a specific unit type */
export interface UnitTypeConfig {
  unitType: UnitType;
  squadConfig: SquadConfig;
  unlockCost: number;
  spawnCost: number;
  displayName: string;
}

/** Lane definition for the two-lane map */
export interface LaneDefinition {
  id: string;
  centerX: number;
  nexusZ: number;
  waypointsPlayer: THREE.Vector3[];
  waypointsEnemy: THREE.Vector3[];
}

/** Base structure definition */
export interface BaseDefinition {
  position: THREE.Vector3;
  maxHealth: number;
  radius: number;
}

/** Full map layout */
export interface MapLayout {
  lanes: LaneDefinition[];
  playerBase: BaseDefinition;
  enemyBase: BaseDefinition;
}

// ===== Unit Type Configs =====

export const HEAVY_INFANTRY_CONFIG: SquadConfig = {
  maxSoldiers: 6,
  maxHealth: 300,
  moveSpeed: 1.8,
  attackRange: 80,
  attackCooldown: 2.5,
  attackDamage: 12,
  engagementRange: 100,
  radius: 6,
  soldierWidth: 0.6,
  soldierHeight: 2.0,
  soldierDepth: 0.5,
};

export const ARMOR_CONFIG: SquadConfig = {
  maxSoldiers: 3,
  maxHealth: 500,
  moveSpeed: 3.0,
  attackRange: 150,
  attackCooldown: 3.0,
  attackDamage: 25,
  engagementRange: 180,
  radius: 8,
  soldierWidth: 2.0,
  soldierHeight: 1.5,
  soldierDepth: 3.0,
};

export const ARTILLERY_CONFIG: SquadConfig = {
  maxSoldiers: 2,
  maxHealth: 200,
  moveSpeed: 1.5,
  attackRange: 300,
  attackCooldown: 5.0,
  attackDamage: 40,
  engagementRange: 350,
  radius: 7,
  soldierWidth: 1.5,
  soldierHeight: 1.2,
  soldierDepth: 4.0,
};

/** All unit type configurations indexed by UnitType */
export const UNIT_TYPE_CONFIGS: Record<UnitType, UnitTypeConfig> = {
  [UnitType.INFANTRY]: {
    unitType: UnitType.INFANTRY,
    squadConfig: INFANTRY_CONFIG,
    unlockCost: 0,
    spawnCost: 25,
    displayName: 'Infantry',
  },
  [UnitType.HEAVY_INFANTRY]: {
    unitType: UnitType.HEAVY_INFANTRY,
    squadConfig: HEAVY_INFANTRY_CONFIG,
    unlockCost: 100,
    spawnCost: 50,
    displayName: 'Heavy Infantry',
  },
  [UnitType.ARMOR]: {
    unitType: UnitType.ARMOR,
    squadConfig: ARMOR_CONFIG,
    unlockCost: 200,
    spawnCost: 75,
    displayName: 'Armor',
  },
  [UnitType.ARTILLERY]: {
    unitType: UnitType.ARTILLERY,
    squadConfig: ARTILLERY_CONFIG,
    unlockCost: 300,
    spawnCost: 100,
    displayName: 'Artillery',
  },
};

// ===== Map Layout Constants =====

/** Lane center X positions */
export const LEFT_LANE_X = -150;
export const RIGHT_LANE_X = 150;

/** Lane width (half-width from center) */
export const LANE_HALF_WIDTH = 40;

/** Lane widening radius near nexus */
export const LANE_NEXUS_WIDEN_RADIUS = 60;

/** Base positions */
export const PLAYER_BASE_Z = -400;
export const ENEMY_BASE_Z = 400;

/** Base structure radius (legacy, used for hitbox) */
export const BASE_RADIUS = 60;

/** Rectangular base half-width (covers x=-200 to x=+200, spanning both lanes at ±150) */
export const BASE_HALF_WIDTH = 200;

/** Rectangular base half-depth (z extent of the flat base area) */
export const BASE_HALF_DEPTH = 70;

/** Base max health */
export const BASE_MAX_HEALTH = 5000;

/** Nexus Z position (both nexus at z=0 in their respective lanes) */
export const NEXUS_Z = 0;

/** Nexus capture radius */
export const NEXUS_RADIUS = 30;

/** Default map layout */
export const MAP_LAYOUT: MapLayout = {
  lanes: [
    {
      id: 'left',
      centerX: LEFT_LANE_X,
      nexusZ: NEXUS_Z,
      waypointsPlayer: [
        new THREE.Vector3(LEFT_LANE_X, 0, PLAYER_BASE_Z + 60),
        new THREE.Vector3(LEFT_LANE_X, 0, PLAYER_BASE_Z / 2),
        new THREE.Vector3(LEFT_LANE_X, 0, NEXUS_Z),
        new THREE.Vector3(LEFT_LANE_X, 0, ENEMY_BASE_Z / 2),
        new THREE.Vector3(LEFT_LANE_X, 0, ENEMY_BASE_Z - 60),
      ],
      waypointsEnemy: [
        new THREE.Vector3(LEFT_LANE_X, 0, ENEMY_BASE_Z - 60),
        new THREE.Vector3(LEFT_LANE_X, 0, ENEMY_BASE_Z / 2),
        new THREE.Vector3(LEFT_LANE_X, 0, NEXUS_Z),
        new THREE.Vector3(LEFT_LANE_X, 0, PLAYER_BASE_Z / 2),
        new THREE.Vector3(LEFT_LANE_X, 0, PLAYER_BASE_Z + 60),
      ],
    },
    {
      id: 'right',
      centerX: RIGHT_LANE_X,
      nexusZ: NEXUS_Z,
      waypointsPlayer: [
        new THREE.Vector3(RIGHT_LANE_X, 0, PLAYER_BASE_Z + 60),
        new THREE.Vector3(RIGHT_LANE_X, 0, PLAYER_BASE_Z / 2),
        new THREE.Vector3(RIGHT_LANE_X, 0, NEXUS_Z),
        new THREE.Vector3(RIGHT_LANE_X, 0, ENEMY_BASE_Z / 2),
        new THREE.Vector3(RIGHT_LANE_X, 0, ENEMY_BASE_Z - 60),
      ],
      waypointsEnemy: [
        new THREE.Vector3(RIGHT_LANE_X, 0, ENEMY_BASE_Z - 60),
        new THREE.Vector3(RIGHT_LANE_X, 0, ENEMY_BASE_Z / 2),
        new THREE.Vector3(RIGHT_LANE_X, 0, NEXUS_Z),
        new THREE.Vector3(RIGHT_LANE_X, 0, PLAYER_BASE_Z / 2),
        new THREE.Vector3(RIGHT_LANE_X, 0, PLAYER_BASE_Z + 60),
      ],
    },
  ],
  playerBase: {
    position: new THREE.Vector3(0, 0, PLAYER_BASE_Z),
    maxHealth: BASE_MAX_HEALTH,
    radius: BASE_RADIUS,
  },
  enemyBase: {
    position: new THREE.Vector3(0, 0, ENEMY_BASE_Z),
    maxHealth: BASE_MAX_HEALTH,
    radius: BASE_RADIUS,
  },
};

// ===== Economy Constants =====

/** Passive resource generation rate (per second) */
export const RESOURCE_PASSIVE_RATE = 1;

/** Resource generation rate per nexus held (per second) */
export const RESOURCE_PER_NEXUS_RATE = 5;

/** Starting resources */
export const STARTING_RESOURCES = 50;

/** Victory points needed to win */
export const VP_TO_WIN = 1000;

/** Victory points generated per nexus held per second */
export const VP_PER_NEXUS_RATE = 1;

/** Seconds of dual-nexus control needed for nexus control victory */
export const NEXUS_CONTROL_DURATION = 60;

// ===== Special Ability Constants =====

export const HOLD_DURATION = 8;
export const HOLD_COOLDOWN = 45;
export const HOLD_SHIELD_REGEN_MULTIPLIER = 5;
export const HOLD_DAMAGE_REDUCTION = 0.5;

export const OVERCHARGE_DURATION = 6;
export const OVERCHARGE_COOLDOWN = 60;
export const OVERCHARGE_DAMAGE_MULTIPLIER = 1.5;

export const AURA_RADIUS = 200;
export const DREAD_MORALE_DRAIN_RATE = 10;
export const COURAGE_DAMAGE_MULTIPLIER = 1.3;
export const COURAGE_DEFENSE_MULTIPLIER = 0.7;

/** Default morale value for squads */
export const DEFAULT_MORALE = 80;
export const MAX_MORALE = 100;
export const MORALE_ROUT_THRESHOLD = 30;
export const MORALE_LOW_THRESHOLD = 50;
export const MORALE_REGEN_RATE = 5;
export const MORALE_NEAR_TITAN_REGEN_RATE = 10;
export const MORALE_ROUT_CHANCE_PER_SECOND = 0.1;
