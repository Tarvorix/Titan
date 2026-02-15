import { InputState, WeaponGroup } from '@/types/index';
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

  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onMouseMove: (e: MouseEvent) => void;
  private onMouseDown: (e: MouseEvent) => void;
  private onMouseUp: (e: MouseEvent) => void;
  private onClick: () => void;
  private onPointerLockChange: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.onKeyDown = (e: KeyboardEvent) => {
      if (!this.activated) return;
      this.keys.add(e.code);

      if (e.code === 'Digit1') this.selectedWeaponGroup = 1;
      if (e.code === 'Digit2') this.selectedWeaponGroup = 2;
      if (e.code === 'Digit3') this.selectedWeaponGroup = 3;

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
    };

    this.onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.onMouseMove = (e: MouseEvent) => {
      if (!this.pointerLocked || !this.activated) return;
      this.aimYaw += e.movementX * this.sensitivity;
      this.aimPitch -= e.movementY * this.sensitivity;
      // Clamp pitch to prevent flipping
      this.aimPitch = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, this.aimPitch));
    };

    this.onMouseDown = (e: MouseEvent) => {
      if (!this.activated) return;
      if (e.button === 0 && this.pointerLocked) {
        this.firing = true;
      }
    };

    this.onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        this.firing = false;
      }
    };

    this.onClick = () => {
      if (!this.activated) return;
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

  getState(): InputState {
    const state: InputState = {
      moveForward: this.keys.has('KeyW') || this.keys.has('ArrowUp'),
      moveBackward: this.keys.has('KeyS') || this.keys.has('ArrowDown'),
      moveLeft: this.keys.has('KeyA') || this.keys.has('ArrowLeft'),
      moveRight: this.keys.has('KeyD') || this.keys.has('ArrowRight'),
      aimYaw: this.aimYaw,
      aimPitch: this.aimPitch,
      selectedWeaponGroup: this.selectedWeaponGroup,
      fire: this.firing,
      cycleTargetNext: this.cycleNextTarget,
      cycleTargetPrev: this.cyclePrevTarget,
      summonTroops: this.summonTroopsFlag,
    };

    this.cycleNextTarget = false;
    this.cyclePrevTarget = false;
    this.summonTroopsFlag = false;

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
