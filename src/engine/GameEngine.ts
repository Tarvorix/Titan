import * as THREE from 'three';
import { AssetLoader, LoadedAssets } from '@/utils/AssetLoader';
import { Lighting } from '@/world/Lighting';
import { Skybox } from '@/world/Skybox';
import { Terrain } from '@/world/Terrain';
import { ChaseCamera } from '@/camera/ChaseCamera';
import { InputManager } from '@/input/InputManager';
import { WeaponSystem } from '@/weapons/WeaponSystem';
import { ProjectilePool } from '@/weapons/ProjectilePool';
import { BeamEffectPool } from '@/weapons/BeamEffect';
import { LoadingScreen } from '@/ui/LoadingScreen';
import { HUD } from '@/ui/HUD';
import { MobileControls } from '@/ui/MobileControls';
import { TargetReticle } from '@/ui/TargetReticle';
import { TacticalMap } from '@/ui/TacticalMap';
import { TargetingSystem } from '@/targeting/TargetingSystem';
import { LaneNexus } from '@/objectives/LaneNexus';
import { Base } from '@/objectives/Base';
import { ResourceManager } from '@/economy/ResourceManager';
import { VictoryManager } from '@/economy/VictoryManager';
import { OrderSystem } from '@/orders/OrderSystem';
import { SelectionManager } from '@/orders/SelectionManager';
import { SpecialAbilities } from '@/titan/SpecialAbilities';
import { AuraEffect } from '@/effects/AuraEffect';
import {
  LEFT_LANE_X,
  RIGHT_LANE_X,
  NEXUS_Z,
  NEXUS_RADIUS,
  MAP_LAYOUT,
  GameMode,
  AURA_RADIUS,
  UnitType,
  UNIT_TYPE_CONFIGS,
} from '@/types/index';
import { TitanEntity } from '@/titan/TitanEntity';
import { AITitanController } from '@/titan/AITitanController';
import { SquadManager } from '@/units/SquadManager';
import { Faction } from '@/factions/Faction';
import { DEFAULT_CONFIG, Targetable } from '@/types/index';

export class GameEngine {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private clock: THREE.Clock;
  private canvas: HTMLCanvasElement;
  private isMobile: boolean;

  private lighting!: Lighting;
  private skybox!: Skybox;
  private terrain!: Terrain;
  private chaseCamera!: ChaseCamera;
  private inputManager!: InputManager;
  private weaponSystem!: WeaponSystem;
  private projectilePool!: ProjectilePool;
  private loadingScreen!: LoadingScreen;
  private hud!: HUD;
  private mobileControls!: MobileControls;
  private targetReticle!: TargetReticle;
  private tacticalMap!: TacticalMap;
  private targetingSystem!: TargetingSystem;
  private leftNexus!: LaneNexus;
  private rightNexus!: LaneNexus;
  private playerBase!: Base;
  private enemyBase!: Base;
  private resourceManager!: ResourceManager;
  private victoryManager!: VictoryManager;
  private orderSystem!: OrderSystem;
  private selectionManager!: SelectionManager;

  // Titan entities
  private playerTitan!: TitanEntity;
  private enemyTitan!: TitanEntity;
  private aiController!: AITitanController;

  // AI weapon systems (shared projectile pool, separate beam pool)
  private aiBeamPool!: BeamEffectPool;

  // Squad managers
  private enemySquadManager!: SquadManager;
  private playerSquadManager!: SquadManager;

  // Special abilities
  private playerAbilities!: SpecialAbilities;
  private enemyAbilities!: SpecialAbilities;

  // Aura visual effects
  private holdAuraEffect!: AuraEffect;
  private overchargeAuraEffect!: AuraEffect;
  private dreadAuraEffect!: AuraEffect;
  private courageAuraEffect!: AuraEffect;

  // Game mode (combat vs tactical)
  private gameMode: GameMode = GameMode.COMBAT;

  // Selected spawn unit type (cycled with G key)
  private selectedSpawnType: UnitType = UnitType.INFANTRY;

  // Tactical camera pan offset (WASD in tactical mode)
  private tacticalPanOffset = new THREE.Vector3();

  private running = false;

  constructor() {
    this.canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.isMobile = 'ontouchstart' in window && navigator.maxTouchPoints > 0;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      60,
      window.innerWidth / window.innerHeight,
      0.5,
      2000
    );

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.clock = new THREE.Clock();

    window.addEventListener('resize', this.onResize.bind(this));
  }

  async init(): Promise<void> {
    this.loadingScreen = new LoadingScreen();

    const assetLoader = new AssetLoader((progress, status) => {
      this.loadingScreen.updateProgress(progress, status);
    });

    let assets: LoadedAssets;
    try {
      assets = await assetLoader.loadAll();
    } catch (e) {
      console.error('Failed to load assets:', e);
      this.loadingScreen.updateProgress(0, 'LOAD FAILED - CHECK CONSOLE');
      return;
    }

    // World
    this.skybox = new Skybox(this.scene);
    this.lighting = new Lighting(this.scene);
    this.terrain = new Terrain(
      this.scene,
      DEFAULT_CONFIG.mapSize,
      assets.diffuseMap,
      assets.normalMap,
      assets.roughnessMap,
    );

    // Bound height query function for all systems
    const getHeightAt = (x: number, z: number) => this.terrain.getHeightAt(x, z);

    // Player Titan
    this.playerTitan = new TitanEntity(
      this.scene,
      assets.titanGLTF,
      Faction.PLAYER,
      {
        height: DEFAULT_CONFIG.titanHeight,
        moveSpeed: DEFAULT_CONFIG.titanMoveSpeed,
        turnSpeed: DEFAULT_CONFIG.titanTurnSpeed,
      },
      DEFAULT_CONFIG.mapSize,
      getHeightAt,
    );

    // Enemy Titan — positioned at far end of map
    this.enemyTitan = new TitanEntity(
      this.scene,
      assets.enemyTitanGLTF,
      Faction.ENEMY,
      {
        height: DEFAULT_CONFIG.titanHeight,
        moveSpeed: DEFAULT_CONFIG.titanMoveSpeed * 0.8, // Slightly slower
        turnSpeed: DEFAULT_CONFIG.titanTurnSpeed,
      },
      DEFAULT_CONFIG.mapSize,
      getHeightAt,
    );
    // Position player Titan at player base area
    this.playerTitan.controller.setSpawnPosition(0, MAP_LAYOUT.playerBase.position.z + 80, 0);

    // Position enemy Titan at enemy base area in left lane, facing the player (heading = PI)
    this.enemyTitan.controller.setSpawnPosition(LEFT_LANE_X, MAP_LAYOUT.enemyBase.position.z - 80, Math.PI);

    // AI Controller for enemy Titan
    this.aiController = new AITitanController(
      this.enemyTitan,
      this.playerTitan.getPosition(),
    );

    // Camera
    this.chaseCamera = new ChaseCamera(this.camera, DEFAULT_CONFIG.cameraOffset, getHeightAt);

    // Input
    this.inputManager = new InputManager(this.isMobile, this.canvas);

    // Weapons — shared projectile pool for player weapons + AI projectiles
    this.projectilePool = new ProjectilePool(this.scene, 200, getHeightAt);
    this.weaponSystem = new WeaponSystem(this.playerTitan.model, this.projectilePool, this.camera, this.scene);

    // AI beam pool (separate from player's beam pool inside WeaponSystem)
    this.aiBeamPool = new BeamEffectPool(this.scene, 4);

    // Connect AI weapon systems
    this.aiController.setWeaponSystems(this.projectilePool, this.aiBeamPool, getHeightAt);

    // Economy systems (must be created before SquadManagers that reference them)
    this.resourceManager = new ResourceManager();
    this.victoryManager = new VictoryManager();

    // Enemy squad manager (wave spawning from enemy base down lanes)
    this.enemySquadManager = new SquadManager(
      this.scene,
      Faction.ENEMY,
      DEFAULT_CONFIG.mapSize,
      getHeightAt,
      {
        mode: 'wave',
        waveInterval: 30,
        waveSize: 4,
        maxActiveSquads: 16,
        lanes: MAP_LAYOUT.lanes,
        basePosition: MAP_LAYOUT.enemyBase.position,
        initialSquadsPerLane: 1,
      },
    );

    // Player squad manager (summon spawning with economy)
    this.playerSquadManager = new SquadManager(
      this.scene,
      Faction.PLAYER,
      DEFAULT_CONFIG.mapSize,
      getHeightAt,
      {
        mode: 'summon',
        summonCooldown: 15,
        maxSquads: 12,
        spawnDistance: 30,
        spawnOffsetRange: 10,
        lanes: MAP_LAYOUT.lanes,
        basePosition: MAP_LAYOUT.playerBase.position,
        initialSquadsPerLane: 1,
      },
      this.resourceManager,
    );

    // Two lane nexus points
    this.leftNexus = new LaneNexus(
      this.scene,
      new THREE.Vector3(LEFT_LANE_X, 0, NEXUS_Z),
      'left',
      NEXUS_RADIUS,
      getHeightAt,
    );
    this.rightNexus = new LaneNexus(
      this.scene,
      new THREE.Vector3(RIGHT_LANE_X, 0, NEXUS_Z),
      'right',
      NEXUS_RADIUS,
      getHeightAt,
    );

    // Base structures
    this.playerBase = new Base(this.scene, MAP_LAYOUT.playerBase, Faction.PLAYER, getHeightAt);
    this.enemyBase = new Base(this.scene, MAP_LAYOUT.enemyBase, Faction.ENEMY, getHeightAt);

    // Order & selection systems
    this.orderSystem = new OrderSystem();
    this.selectionManager = new SelectionManager(this.scene, this.camera);

    // Special abilities
    this.playerAbilities = new SpecialAbilities();
    this.enemyAbilities = new SpecialAbilities();

    // Aura visual effects
    this.holdAuraEffect = new AuraEffect(this.scene, 0x4488FF, 40);       // Blue, around player Titan
    this.overchargeAuraEffect = new AuraEffect(this.scene, 0xFF8C00, 30); // Orange, around player Titan
    this.dreadAuraEffect = new AuraEffect(this.scene, 0x8800AA, AURA_RADIUS);   // Purple, around enemy Titan
    this.courageAuraEffect = new AuraEffect(this.scene, 0xFFD700, AURA_RADIUS); // Gold, around enemy Titan

    // Targeting system (lock-on) with provider for enemy Titan + enemy squads + enemy base
    this.targetingSystem = new TargetingSystem(
      this.scene,
      this.camera,
      {
        getAlive: () => [
          ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
          ...this.enemySquadManager.getAliveSquads(),
          ...(this.enemyBase.isAlive() ? [this.enemyBase as Targetable] : []),
        ],
        getSortedByDistance: (ref: THREE.Vector3) => {
          const all: Targetable[] = [
            ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
            ...this.enemySquadManager.getAliveSquads(),
            ...(this.enemyBase.isAlive() ? [this.enemyBase as Targetable] : []),
          ];
          return all.sort((a, b) => a.getPosition().distanceTo(ref) - b.getPosition().distanceTo(ref));
        },
        getMeshes: () => [
          ...(this.enemyTitan.isAlive() ? [this.enemyTitan.getMesh()] : []),
          ...this.enemySquadManager.getSquadMeshes(),
          ...(this.enemyBase.isAlive() ? [this.enemyBase.getMesh()] : []),
        ],
      },
      this.playerTitan.getPosition(),
    );

    // Connect targeting system, titan reference, targetable getter, and height query to weapon system
    this.weaponSystem.setTargetingSystem(this.targetingSystem);
    this.weaponSystem.setTitanReference(this.playerTitan.getPosition());
    this.weaponSystem.setTargetableGetter(() => [
      ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
      ...this.enemySquadManager.getSquads(),
      ...(this.enemyBase.isAlive() ? [this.enemyBase as Targetable] : []),
    ]);
    this.weaponSystem.setHeightQuery(getHeightAt);

    // Ground targeting reticle
    this.targetReticle = new TargetReticle(this.scene, this.camera, getHeightAt);
    this.targetReticle.setTargetingSystem(this.targetingSystem);

    // UI
    this.hud = new HUD();
    this.mobileControls = new MobileControls(this.isMobile, this.inputManager);
    this.tacticalMap = new TacticalMap();

    // Show start prompt
    this.loadingScreen.showStartPrompt(() => {
      this.loadingScreen.hide();
      this.hud.show();
      this.tacticalMap.show(); // Show corner minimap
      if (this.isMobile) {
        this.mobileControls.show();
      }
      this.inputManager.activate();
      this.start();
    });
  }

  private start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.update();
  }

  private update = (): void => {
    if (!this.running) return;
    requestAnimationFrame(this.update);

    const deltaTime = Math.min(this.clock.getDelta(), 0.1);

    // 1. Player Input
    this.inputManager.update();
    const inputState = this.inputManager.getState();

    // 6d. Check tactical mode toggle (M key)
    if (inputState.toggleTactical) {
      if (this.gameMode === GameMode.COMBAT) {
        this.gameMode = GameMode.TACTICAL;
        this.inputManager.enterTacticalMode();
        this.chaseCamera.setTacticalMode(true);
        this.tacticalMap.setTacticalMode(true);
      } else {
        this.gameMode = GameMode.COMBAT;
        this.inputManager.exitTacticalMode();
        this.chaseCamera.setTacticalMode(false);
        this.tacticalMap.setTacticalMode(false);
        // Reset tactical pan offset
        this.tacticalPanOffset.set(0, 0, 0);
        this.chaseCamera.setPanOffset(this.tacticalPanOffset);
      }
    }

    // Tactical mode: WASD pans the camera instead of moving the Titan
    if (this.gameMode === GameMode.TACTICAL) {
      const panSpeed = 300; // m/s
      if (inputState.moveForward) this.tacticalPanOffset.z += panSpeed * deltaTime;
      if (inputState.moveBackward) this.tacticalPanOffset.z -= panSpeed * deltaTime;
      if (inputState.moveLeft) this.tacticalPanOffset.x -= panSpeed * deltaTime;
      if (inputState.moveRight) this.tacticalPanOffset.x += panSpeed * deltaTime;
      // Clamp to map bounds
      const half = DEFAULT_CONFIG.mapSize / 2;
      this.tacticalPanOffset.x = Math.max(-half, Math.min(half, this.tacticalPanOffset.x));
      this.tacticalPanOffset.z = Math.max(-half, Math.min(half, this.tacticalPanOffset.z));
      this.chaseCamera.setPanOffset(this.tacticalPanOffset);
    }

    // 2. Player Titan movement (skip in tactical mode — WASD used for camera panning)
    if (this.gameMode === GameMode.COMBAT) {
      this.playerTitan.controller.update(inputState, deltaTime);
    }

    // 3. Player Titan aim (continues even in tactical mode to maintain current orientation)
    this.playerTitan.aimSystem.update(inputState, this.playerTitan.controller.getHeading(), deltaTime);

    // 4. Player Titan walk animation
    this.playerTitan.animator.update(
      deltaTime,
      this.playerTitan.controller.isMoving(),
      this.playerTitan.controller.getCurrentSpeed(),
      this.playerTitan.controller.getRelativeMoveAngle(),
    );

    // 5. AI Titan controller — generates synthetic input and drives enemy Titan
    if (this.enemyTitan.isAlive()) {
      const aiInput = this.aiController.update(deltaTime, this.playerTitan);

      // Apply AI input to enemy Titan
      this.enemyTitan.controller.update(aiInput, deltaTime);
      this.enemyTitan.aimSystem.update(aiInput, this.enemyTitan.controller.getHeading(), deltaTime);
      this.enemyTitan.animator.update(
        deltaTime,
        this.enemyTitan.controller.isMoving(),
        this.enemyTitan.controller.getCurrentSpeed(),
        this.enemyTitan.controller.getRelativeMoveAngle(),
      );
    }

    // 6. Target lock-on system
    this.targetingSystem.update(inputState, deltaTime);

    // 6b. Middle-click-to-lock: attempt to lock target under crosshair
    if (inputState.lockTarget) {
      this.targetingSystem.tryLockFromClick();
    }

    // 6c. Cycle spawn unit type (G key)
    if (inputState.cycleUnitType) {
      const types = [UnitType.INFANTRY, UnitType.HEAVY_INFANTRY, UnitType.ARMOR, UnitType.ARTILLERY];
      const currentIdx = types.indexOf(this.selectedSpawnType);
      for (let i = 1; i <= types.length; i++) {
        const nextType = types[(currentIdx + i) % types.length];
        if (this.resourceManager.isUnlocked(Faction.PLAYER, nextType)) {
          this.selectedSpawnType = nextType;
          break;
        }
      }
    }

    // 6c2. Summon friendly troops with selected type (combat mode only)
    if (inputState.summonTroops && this.gameMode === GameMode.COMBAT) {
      this.playerSquadManager.summonSquad(
        this.playerTitan.getPosition(),
        this.playerTitan.getHeading(),
        this.selectedSpawnType,
      );
    }

    // 6f. Player ability activation (V/B keys, combat mode only)
    if (this.gameMode === GameMode.COMBAT) {
      if (inputState.activateHold) {
        this.playerAbilities.activateHold();
      }
      if (inputState.activateOvercharge) {
        this.playerAbilities.activateOvercharge();
      }
    }

    // 6e. Tactical mode: process selection clicks and order hotkeys
    if (this.gameMode === GameMode.TACTICAL) {
      // Handle tactical click (unit selection)
      if (inputState.tacticalClick) {
        this.selectionManager.handleClick(
          inputState.tacticalClick.x,
          inputState.tacticalClick.y,
          this.playerSquadManager.getAliveSquads(),
          inputState.tacticalClick.shiftHeld,
        );
      }

      // Handle order hotkeys (apply to selected squads)
      if (inputState.orderHotkey !== null && this.selectionManager.hasSelection()) {
        const selectedSquads = this.selectionManager.getSelectedSquads(
          this.playerSquadManager.getAliveSquads(),
        );
        this.orderSystem.issueOrder(selectedSquads, inputState.orderHotkey);
      }
    }

    // 6e2. Combat mode: Ctrl+1-4 orders apply to ALL alive player squads
    if (this.gameMode === GameMode.COMBAT && inputState.orderHotkey !== null) {
      const allSquads = this.playerSquadManager.getAliveSquads();
      if (allSquads.length > 0) {
        this.orderSystem.issueOrder(allSquads, inputState.orderHotkey);
      }
    }

    // 7. Player Weapons (uses locked target position if available, checks firing arc)
    this.weaponSystem.update(inputState, deltaTime, this.playerTitan.controller.getHeading());

    // 8. Projectiles + collisions against ALL hostile targets (Titans + squads + bases)
    const allTargetables: Targetable[] = [
      ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
      ...this.enemySquadManager.getSquads(),
      ...(this.playerTitan.isAlive() ? [this.playerTitan as Targetable] : []),
      ...this.playerSquadManager.getSquads(),
      ...(this.enemyBase.isAlive() ? [this.enemyBase as Targetable] : []),
      ...(this.playerBase.isAlive() ? [this.playerBase as Targetable] : []),
    ];
    const allHits = this.projectilePool.update(deltaTime, allTargetables);

    // Apply ALL projectile hit damage directly — this covers:
    // enemy projectiles → player Titan, player projectiles → enemy Titan,
    // any projectile → any squad, any projectile → bases
    for (const hit of allHits) {
      hit.target.takeDamage(hit.damage);
    }

    // 8a. AI beam pool update
    this.aiBeamPool.update(deltaTime);

    // 8b. Special abilities update
    this.playerAbilities.update(deltaTime);
    this.enemyAbilities.update(deltaTime);

    // Sync Hold state to player TitanHealth
    this.playerTitan.health.setHoldActive(this.playerAbilities.isHoldActive());

    // Sync Overcharge state to player WeaponSystem
    this.weaponSystem.setOverchargeActive(this.playerAbilities.isOverchargeActive());

    // AI aura activation based on AI state
    this.enemyAbilities.setDreadActive(this.aiController.getDreadDesired());
    this.enemyAbilities.setCourageActive(this.aiController.getCourageDesired());

    // 8c. Aura effects: apply to squads in range
    // Dread aura: drain morale of PLAYER squads near enemy Psi-Titan
    if (this.enemyAbilities.isDreadActive() && this.enemyTitan.isAlive()) {
      const enemyTitanPos = this.enemyTitan.getPosition();
      for (const squad of this.playerSquadManager.getAliveSquads()) {
        if (squad.getPosition().distanceTo(enemyTitanPos) <= AURA_RADIUS) {
          squad.applyDreadAura(deltaTime);
        }
      }
    }

    // Courage aura: buff ENEMY squads near enemy Psi-Titan
    if (this.enemyAbilities.isCourageActive() && this.enemyTitan.isAlive()) {
      const enemyTitanPos = this.enemyTitan.getPosition();
      for (const squad of this.enemySquadManager.getAliveSquads()) {
        if (squad.getPosition().distanceTo(enemyTitanPos) <= AURA_RADIUS) {
          squad.applyCourageAura(deltaTime);
        }
      }
    }

    // Set near-friendly-titan flag for morale regen bonus
    const playerTitanPos = this.playerTitan.getPosition();
    for (const squad of this.playerSquadManager.getAliveSquads()) {
      squad.setNearFriendlyTitan(squad.getPosition().distanceTo(playerTitanPos) <= 100);
    }
    if (this.enemyTitan.isAlive()) {
      const enemyTitanPos = this.enemyTitan.getPosition();
      for (const squad of this.enemySquadManager.getAliveSquads()) {
        squad.setNearFriendlyTitan(squad.getPosition().distanceTo(enemyTitanPos) <= 100);
      }
    }

    // 8d. Update aura visual effects
    // Hold aura (player Titan)
    if (this.playerAbilities.isHoldActive()) {
      this.holdAuraEffect.show();
      this.holdAuraEffect.update(this.playerTitan.getPosition(), deltaTime);
    } else {
      this.holdAuraEffect.hide();
    }

    // Overcharge aura (player Titan)
    if (this.playerAbilities.isOverchargeActive()) {
      this.overchargeAuraEffect.show();
      this.overchargeAuraEffect.update(this.playerTitan.getPosition(), deltaTime);
    } else {
      this.overchargeAuraEffect.hide();
    }

    // Dread aura (enemy Psi-Titan)
    if (this.enemyAbilities.isDreadActive() && this.enemyTitan.isAlive()) {
      this.dreadAuraEffect.show();
      this.dreadAuraEffect.update(this.enemyTitan.getPosition(), deltaTime);
    } else {
      this.dreadAuraEffect.hide();
    }

    // Courage aura (enemy Psi-Titan)
    if (this.enemyAbilities.isCourageActive() && this.enemyTitan.isAlive()) {
      this.courageAuraEffect.show();
      this.courageAuraEffect.update(this.enemyTitan.getPosition(), deltaTime);
    } else {
      this.courageAuraEffect.hide();
    }

    // 9. Enemy squad manager update
    const nexusPositions = [this.leftNexus.getPosition(), this.rightNexus.getPosition()];
    this.enemySquadManager.update(
      deltaTime,
      this.playerSquadManager.getAliveSquads(), // hostile squads for enemy = player squads
      this.playerTitan.getPosition(),             // hostile Titan for enemy = player Titan
      nexusPositions,
      this.camera,
      (damage: number) => this.playerTitan.takeDamage(damage), // damage route to player Titan
      undefined, // hits already applied directly above
      this.playerTitan.getPosition(), // stomp position (player Titan stomps enemy squads)
    );

    // 10. Player squad manager update
    this.playerSquadManager.update(
      deltaTime,
      this.enemySquadManager.getAliveSquads(), // hostile squads for player = enemy squads
      this.enemyTitan.isAlive() ? this.enemyTitan.getPosition() : null, // hostile Titan for player squads = enemy Titan
      nexusPositions,
      this.camera,
      (damage: number) => { if (this.enemyTitan.isAlive()) this.enemyTitan.takeDamage(damage); }, // squad melee damage to enemy Titan
      undefined, // hits already applied directly above
      this.enemyTitan.isAlive() ? this.enemyTitan.getPosition() : undefined, // enemy Titan stomps player squads
    );

    // 10b. Selection ring visual updates (follow selected squads)
    this.selectionManager.update(this.playerSquadManager.getAliveSquads());

    // 10c. Base updates (damage visuals)
    this.playerBase.update(deltaTime);
    this.enemyBase.update(deltaTime);

    // 11. Lane nexus updates (capture progress based on presence)
    const playerSquadPositions = this.playerSquadManager.getAliveSquadPositions();
    const enemySquadPositions = this.enemySquadManager.getAliveSquadPositions();

    this.leftNexus.update(
      deltaTime,
      this.playerTitan.getPosition(),
      playerSquadPositions,
      enemySquadPositions,
    );
    this.rightNexus.update(
      deltaTime,
      this.playerTitan.getPosition(),
      playerSquadPositions,
      enemySquadPositions,
    );

    // 11b. Resource manager update (passive + nexus-based resource generation)
    const leftOwner = this.leftNexus.getOwner();
    const rightOwner = this.rightNexus.getOwner();
    const playerNexusCount = (leftOwner === 'player' ? 1 : 0) + (rightOwner === 'player' ? 1 : 0);
    const enemyNexusCount = (leftOwner === 'enemy' ? 1 : 0) + (rightOwner === 'enemy' ? 1 : 0);
    this.resourceManager.update(deltaTime, playerNexusCount, enemyNexusCount);

    // 11c. Victory manager update (check all victory conditions)
    this.victoryManager.update(
      deltaTime,
      leftOwner,
      rightOwner,
      this.playerBase.getHealth(),
      this.enemyBase.getHealth(),
    );

    // 12. Shield regeneration when any nexus is player-owned (50 HP/s per nexus)
    if (this.leftNexus.isPlayerOwned()) {
      this.playerTitan.regenShield(50 * deltaTime);
    }
    if (this.rightNexus.isPlayerOwned()) {
      this.playerTitan.regenShield(50 * deltaTime);
    }

    // 13. Shield visual updates
    this.playerTitan.shield.update(deltaTime, this.playerTitan.getPosition());
    if (this.enemyTitan.isAlive()) {
      this.enemyTitan.shield.update(deltaTime, this.enemyTitan.getPosition());
    }

    // 14. Camera (handles tactical mode transition internally)
    this.chaseCamera.update(
      this.playerTitan.getPosition(),
      this.playerTitan.getHeading(),
      inputState.aimYaw,
      inputState.aimPitch,
      deltaTime
    );

    // 15. Ground targeting reticle
    this.targetReticle.update();

    // 16. Shadow camera follows player titan
    this.lighting.updateShadowCamera(this.playerTitan.getPosition());

    // 17. HUD - weapon bar
    this.hud.update(
      inputState.selectedWeaponGroup,
      this.weaponSystem.getCooldowns(),
    );

    // 17b. Update locked target info on HUD
    if (this.targetingSystem.hasLockedTarget()) {
      this.hud.updateTargetInfo(
        true,
        this.targetingSystem.getLockedTargetHealthRatio(),
        this.targetingSystem.getLockedTargetDistance(),
      );
    } else {
      this.hud.updateTargetInfo(false, 0, 0);
    }

    // 17c. Player Titan status on HUD
    this.hud.updateTitanStatus(
      this.playerTitan.getShieldHealthRatio(),
      this.playerTitan.isShieldActive(),
      this.playerTitan.getHullHealthRatio(),
    );

    // 17d. Enemy infantry counter on HUD
    this.hud.updateInfantryCount(
      this.enemySquadManager.getActiveCount(),
      this.enemySquadManager.getTotalCount(),
    );

    // 17e. Nexus status on HUD
    this.hud.updateNexusStatus(
      this.leftNexus.getCaptureProgress(),
      this.leftNexus.getOwner(),
      this.leftNexus.isContested(),
      this.rightNexus.getCaptureProgress(),
      this.rightNexus.getOwner(),
      this.rightNexus.isContested(),
    );

    // 17f. Friendly troops status on HUD
    this.hud.updateFriendlyTroops(
      this.playerSquadManager.getActiveCount(),
      this.playerSquadManager.getMaxSquads(),
      this.playerSquadManager.getSummonCooldownRatio(),
      this.playerSquadManager.isSummonReady(),
    );

    // 17g. Enemy Titan boss bar on HUD
    if (this.enemyTitan.isAlive()) {
      this.hud.updateEnemyTitan(
        this.enemyTitan.getShieldHealthRatio(),
        this.enemyTitan.isShieldActive(),
        this.enemyTitan.getHullHealthRatio(),
      );
    } else {
      this.hud.updateEnemyTitan(0, false, 0);
    }

    // 17h. Update ability cooldowns on HUD
    this.hud.updateAbilities(
      this.playerAbilities.isHoldActive(),
      this.playerAbilities.getHoldCooldownRatio(),
      this.playerAbilities.getHoldRemainingRatio(),
      this.playerAbilities.isHoldReady(),
      this.playerAbilities.isOverchargeActive(),
      this.playerAbilities.getOverchargeCooldownRatio(),
      this.playerAbilities.getOverchargeRemainingRatio(),
      this.playerAbilities.isOverchargeReady(),
    );

    // 17i. Update resource counter on HUD
    this.hud.updateResources(
      this.resourceManager.getBalance(Faction.PLAYER),
    );

    // 17i2. Update deploy type indicator on HUD
    this.hud.updateDeployType(
      this.selectedSpawnType,
      this.resourceManager.canSpawn(Faction.PLAYER, this.selectedSpawnType),
    );

    // 17j. Update victory points on HUD
    this.hud.updateVictoryPoints(
      this.victoryManager.getPlayerVP(),
      this.victoryManager.getEnemyVP(),
    );

    // 17l. Tactical map update (minimap and tactical overlay)
    this.tacticalMap.update(
      this.playerTitan,
      this.enemyTitan,
      this.playerSquadManager.getAliveSquads(),
      this.enemySquadManager.getAliveSquads(),
      this.leftNexus,
      this.rightNexus,
      this.playerBase,
      this.enemyBase,
      this.selectionManager.getSelectedIds(),
    );

    // 18. Render
    this.renderer.render(this.scene, this.camera);
  };

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
