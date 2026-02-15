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
import { TargetingSystem } from '@/targeting/TargetingSystem';
import { ControlPoint } from '@/objectives/ControlPoint';
import { TitanEntity } from '@/titan/TitanEntity';
import { AITitanController } from '@/titan/AITitanController';
import { SquadManager } from '@/units/SquadManager';
import { Faction } from '@/factions/Faction';
import { DEFAULT_CONFIG, INFANTRY_CONFIG, Targetable } from '@/types/index';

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
  private targetingSystem!: TargetingSystem;
  private controlPoint!: ControlPoint;

  // Titan entities
  private playerTitan!: TitanEntity;
  private enemyTitan!: TitanEntity;
  private aiController!: AITitanController;

  // AI weapon systems (shared projectile pool, separate beam pool)
  private aiBeamPool!: BeamEffectPool;

  // Squad managers
  private enemySquadManager!: SquadManager;
  private playerSquadManager!: SquadManager;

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
    // Position enemy Titan at far end of map, facing the player (heading = PI)
    const enemySpawnZ = 400;
    this.enemyTitan.controller.setSpawnPosition(0, enemySpawnZ, Math.PI);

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

    // Enemy squad manager (wave spawning)
    this.enemySquadManager = new SquadManager(
      this.scene,
      Faction.ENEMY,
      INFANTRY_CONFIG,
      DEFAULT_CONFIG.mapSize,
      getHeightAt,
      {
        mode: 'wave',
        waveInterval: 30,
        waveSize: 4,
        maxActiveSquads: 16,
        initialSpawnRings: [
          { min: 150, max: 250, count: 4 },
          { min: 250, max: 400, count: 4 },
          { min: 400, max: 480, count: 4 },
        ],
      },
    );

    // Player squad manager (summon spawning)
    this.playerSquadManager = new SquadManager(
      this.scene,
      Faction.PLAYER,
      INFANTRY_CONFIG,
      DEFAULT_CONFIG.mapSize,
      getHeightAt,
      {
        mode: 'summon',
        summonCooldown: 15,
        maxSquads: 6,
        spawnDistance: 30,
        spawnOffsetRange: 10,
      },
    );

    // Control point at map center
    this.controlPoint = new ControlPoint(this.scene, new THREE.Vector3(0, 0, 0), 40, getHeightAt);

    // Targeting system (lock-on) with provider for enemy Titan + enemy squads
    this.targetingSystem = new TargetingSystem(
      this.scene,
      this.camera,
      {
        getAlive: () => [
          ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
          ...this.enemySquadManager.getAliveSquads(),
        ],
        getSortedByDistance: (ref: THREE.Vector3) => {
          const all: Targetable[] = [
            ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
            ...this.enemySquadManager.getAliveSquads(),
          ];
          return all.sort((a, b) => a.getPosition().distanceTo(ref) - b.getPosition().distanceTo(ref));
        },
        getMeshes: () => [
          ...(this.enemyTitan.isAlive() ? [this.enemyTitan.getMesh()] : []),
          ...this.enemySquadManager.getSquadMeshes(),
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
    ]);
    this.weaponSystem.setHeightQuery(getHeightAt);

    // Ground targeting reticle
    this.targetReticle = new TargetReticle(this.scene, this.camera, getHeightAt);
    this.targetReticle.setTargetingSystem(this.targetingSystem);

    // UI
    this.hud = new HUD();
    this.mobileControls = new MobileControls(this.isMobile, this.inputManager);

    // Show start prompt
    this.loadingScreen.showStartPrompt(() => {
      this.loadingScreen.hide();
      this.hud.show();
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

    // 2. Player Titan movement
    this.playerTitan.controller.update(inputState, deltaTime);

    // 3. Player Titan aim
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

    // 6b. Click-to-lock: when player fires, also attempt to lock target under crosshair
    if (inputState.fire) {
      this.targetingSystem.tryLockFromClick();
    }

    // 6c. Summon friendly troops
    if (inputState.summonTroops) {
      this.playerSquadManager.summonSquad(
        this.playerTitan.getPosition(),
        this.playerTitan.getHeading(),
      );
    }

    // 7. Player Weapons (uses locked target position if available, checks firing arc)
    this.weaponSystem.update(inputState, deltaTime, this.playerTitan.controller.getHeading());

    // 8. Projectiles + collisions against ALL hostile targets (enemy Titan + enemy squads + player Titan)
    const allTargetables: Targetable[] = [
      ...(this.enemyTitan.isAlive() ? [this.enemyTitan as Targetable] : []),
      ...this.enemySquadManager.getSquads(),
      ...(this.playerTitan.isAlive() ? [this.playerTitan as Targetable] : []),
    ];
    const allHits = this.projectilePool.update(deltaTime, allTargetables);

    // Separate hits by target faction for routing to correct managers
    const enemySquadHits = allHits.filter(h => {
      const target = h.target;
      return target.getFaction() === Faction.ENEMY && target !== this.enemyTitan;
    });

    // 8a. AI beam pool update
    this.aiBeamPool.update(deltaTime);

    // 9. Enemy squad manager update
    this.enemySquadManager.update(
      deltaTime,
      this.playerSquadManager.getAliveSquads(), // hostile squads for enemy = player squads
      this.playerTitan.getPosition(),             // hostile Titan for enemy = player Titan
      this.controlPoint.getPosition(),
      this.camera,
      (damage: number) => this.playerTitan.takeDamage(damage), // damage route to player Titan
      enemySquadHits,
      this.playerTitan.getPosition(), // stomp position (player Titan stomps enemy squads)
    );

    // 10. Player squad manager update
    this.playerSquadManager.update(
      deltaTime,
      this.enemySquadManager.getAliveSquads(), // hostile squads for player = enemy squads
      this.enemyTitan.isAlive() ? this.enemyTitan.getPosition() : null, // hostile Titan for player squads = enemy Titan
      this.controlPoint.getPosition(),
      this.camera,
    );

    // 11. Control point update (capture progress based on presence)
    this.controlPoint.update(
      deltaTime,
      this.playerTitan.getPosition(),
      this.playerSquadManager.getAliveSquadPositions(),
      this.enemySquadManager.getAliveSquadPositions(),
    );

    // 12. Shield regeneration when control point is player-owned (50 HP/s)
    if (this.controlPoint.isPlayerOwned()) {
      this.playerTitan.regenShield(50 * deltaTime);
    }

    // 13. Shield visual updates
    this.playerTitan.shield.update(deltaTime, this.playerTitan.getPosition());
    if (this.enemyTitan.isAlive()) {
      this.enemyTitan.shield.update(deltaTime, this.enemyTitan.getPosition());
    }

    // 14. Camera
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

    // 17e. Control point status on HUD
    this.hud.updateControlPoint(
      this.controlPoint.getCaptureProgress(),
      this.controlPoint.getOwner(),
      this.controlPoint.isContested(),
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

    // 18. Render
    this.renderer.render(this.scene, this.camera);
  };

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }
}
