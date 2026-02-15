import { InputState, WeaponGroup, OrderType } from '@/types/index';
import { IInputHandler } from '@/input/InputManager';

export class DesktopInput implements IInputHandler {
  private canvas: HTMLCanvasElement;
  private keys: Set<string> = new Set();
  private pointerLocked = false;
  private aimYaw = 0;
  private aimPitch = 0;
  private firing = false;
  private selectedWeaponGroup: WeaponGroup = 1;
  private sensitivity = 0.002;
  private activated = false;
  private cycleNextTarget = false;
  private cyclePrevTarget = false;
  private summonTroopsFlag = false;

  // Ability activation flags
  private holdAbilityFlag = false;
  private overchargeAbilityFlag = false;

  // Middle-click target lock
  private lockTargetFlag = false;

  // Unit type cycling
  private cycleUnitTypeFlag = false;

  // Tactical mode state
  private tacticalMode = false;
  private toggleTacticalFlag = false;
  private tacticalClickData: { x: number; y: number; shiftHeld: boolean } | null = null;
  private orderHotkeyData: OrderType | null = null;

  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onMouseMove: (e: MouseEvent) => void;
  private onMouseDown: (e: MouseEvent) => void;
  private onMouseUp: (e: MouseEvent) => void;
  private onClick: (e: MouseEvent) => void;
  private onPointerLockChange: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.activated) return;
      this.keys.add(e.code);

      // M key toggles tactical mode
      if (e.code === 'KeyM') {
        this.toggleTacticalFlag = true;
        return;
      }

      // Ctrl+1-4 for orders works in BOTH modes
      if (e.ctrlKey && !this.tacticalMode) {
        if (e.code === 'Digit1') { this.orderHotkeyData = OrderType.SCOUT; return; }
        if (e.code === 'Digit2') { this.orderHotkeyData = OrderType.ATTACK; return; }
        if (e.code === 'Digit3') { this.orderHotkeyData = OrderType.DEFEND; return; }
        if (e.code === 'Digit4') { this.orderHotkeyData = OrderType.RETREAT; return; }
      }

      if (this.tacticalMode) {
        // In tactical mode: 1-4 = order hotkeys
        if (e.code === 'Digit1') {
          this.orderHotkeyData = OrderType.SCOUT;
          return;
        }
        if (e.code === 'Digit2') {
          this.orderHotkeyData = OrderType.ATTACK;
          return;
        }
        if (e.code === 'Digit3') {
          this.orderHotkeyData = OrderType.DEFEND;
          return;
        }
        if (e.code === 'Digit4') {
          this.orderHotkeyData = OrderType.RETREAT;
          return;
        }
      } else {
        // In combat mode: 1-3 = weapon groups (only when Ctrl not held)
        if (!e.ctrlKey) {
          if (e.code === 'Digit1') this.selectedWeaponGroup = 1;
          if (e.code === 'Digit2') this.selectedWeaponGroup = 2;
          if (e.code === 'Digit3') this.selectedWeaponGroup = 3;
        }

        if (e.code === 'Tab') {
          e.preventDefault();
          if (e.shiftKey) {
            this.cyclePrevTarget = true;
          } else {
            this.cycleNextTarget = true;
          }
        }

        if (e.code === 'KeyF') {
          this.summonTroopsFlag = true;
        }

        // G key: cycle spawn unit type
        if (e.code === 'KeyG') {
          this.cycleUnitTypeFlag = true;
        }

        // Special ability keys
        if (e.code === 'KeyV') {
          this.holdAbilityFlag = true;
        }
        if (e.code === 'KeyB') {
          this.overchargeAbilityFlag = true;
        }
      }
    };

    this.onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.onMouseMove = (e: MouseEvent) => {
      if (!this.activated) return;
      // Only process mouse aim when pointer is locked (combat mode)
      if (!this.pointerLocked || this.tacticalMode) return;
      this.aimYaw += e.movementX * this.sensitivity;
      this.aimPitch -= e.movementY * this.sensitivity;
      // Clamp pitch to prevent flipping
      this.aimPitch = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, this.aimPitch));
    };

    this.onMouseDown = (e: MouseEvent) => {
      if (!this.activated) return;

      if (this.tacticalMode) {
        // In tactical mode: left click = selection click with screen coords
        if (e.button === 0) {
          this.tacticalClickData = {
            x: e.clientX,
            y: e.clientY,
            shiftHeld: e.shiftKey,
          };
        }
        return;
      }

      // Combat mode: fire weapon (left click) or lock target (middle click)
      if (e.button === 0 && this.pointerLocked) {
        this.firing = true;
      }
      if (e.button === 1 && this.pointerLocked) {
        e.preventDefault();
        this.lockTargetFlag = true;
      }
    };

    this.onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.firing = false;
      }
    };

    this.onClick = (e: MouseEvent) => {
      if (!this.activated) return;
      // In tactical mode, clicks are handled by mousedown for selection
      if (this.tacticalMode) return;
      // In combat mode, clicking re-engages pointer lock
      if (!this.pointerLocked) {
        this.canvas.requestPointerLock();
      }
    };

    this.onPointerLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (!this.pointerLocked) {
        this.firing = false;
      }
    };
  }

  init(): void {
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('mousemove', this.onMouseMove);
    document.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('mouseup', this.onMouseUp);
    this.canvas.addEventListener('click', this.onClick);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
  }

  activate(): void {
    this.activated = true;
  }

  update(): void {
    // Input is event-driven, nothing to poll
  }

  /**
   * Enter tactical mode: release pointer lock, show cursor.
   */
  enterTacticalMode(): void {
    this.tacticalMode = true;
    this.firing = false;
    if (this.pointerLocked) {
      document.exitPointerLock();
    }
  }

  /**
   * Exit tactical mode: re-engage pointer lock for Titan controls.
   */
  exitTacticalMode(): void {
    this.tacticalMode = false;
    this.orderHotkeyData = null;
    this.tacticalClickData = null;
    // Re-request pointer lock after a small delay (browser requires user gesture)
    // The next click on the canvas will re-lock via the onClick handler
  }

  isTacticalMode(): boolean {
    return this.tacticalMode;
  }

  getState(): InputState {
    const state: InputState = {
      // Movement keys pass through in both modes — GameEngine decides usage (titan move vs tactical pan)
      moveForward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      moveBackward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      moveLeft: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      moveRight: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      aimYaw: this.aimYaw,
      aimPitch: this.aimPitch,
      selectedWeaponGroup: this.selectedWeaponGroup,
      fire: this.tacticalMode ? false : this.firing,
      cycleTargetNext: this.cycleNextTarget,
      cycleTargetPrev: this.cyclePrevTarget,
      summonTroops: this.summonTroopsFlag,
      // Middle-click target lock
      lockTarget: this.lockTargetFlag,
      // Unit type cycling
      cycleUnitType: this.cycleUnitTypeFlag,
      // Tactical mode fields
      toggleTactical: this.toggleTacticalFlag,
      tacticalMode: this.tacticalMode,
      tacticalClick: this.tacticalClickData,
      orderHotkey: this.orderHotkeyData,
      // Special ability activation
      activateHold: this.holdAbilityFlag,
      activateOvercharge: this.overchargeAbilityFlag,
    };

    // Clear one-shot flags
    this.cycleNextTarget = false;
    this.cyclePrevTarget = false;
    this.summonTroopsFlag = false;
    this.lockTargetFlag = false;
    this.cycleUnitTypeFlag = false;
    this.toggleTacticalFlag = false;
    this.tacticalClickData = null;
    this.orderHotkeyData = null;
    this.holdAbilityFlag = false;
    this.overchargeAbilityFlag = false;

    return state;
  }

  setWeaponGroup(group: WeaponGroup): void {
    this.selectedWeaponGroup = group;
  }

  setFiring(firing: boolean): void {
    this.firing = firing;
  }

  cycleTarget(): void {
    this.cycleNextTarget = true;
  }

  summonTroops(): void {
    this.summonTroopsFlag = true;
  }

  dispose(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('mousemove', this.onMouseMove);
    document.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('mouseup', this.onMouseUp);
    this.canvas.removeEventListener('click', this.onClick);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    if (this.pointerLocked) {
      document.exitPointerLock();
    }
  }
}
