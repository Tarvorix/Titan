import { InputState, WeaponGroup } from '@/types/index';
import { IInputHandler } from '@/input/InputManager';
import nipplejs from 'nipplejs';

export class MobileInput implements IInputHandler {
  private canvas: HTMLCanvasElement;
  private joystickManager: nipplejs.JoystickManager | null = null;
  private moveForward = false;
  private moveBackward = false;
  private moveLeft = false;
  private moveRight = false;
  private aimYaw = 0;
  private aimPitch = 0;
  private firing = false;
  private selectedWeaponGroup: WeaponGroup = 1;
  private sensitivity = 0.005;
  private activated = false;
  private cycleNextTarget = false;
  private cyclePrevTarget = false;
  private summonTroopsFlag = false;

  private aimTouchId: number | null = null;
  private aimTouchStartX = 0;
  private aimTouchStartY = 0;

  private joystickZone: HTMLDivElement | null = null;

  private onTouchStart: (e: TouchEvent) => void;
  private onTouchMove: (e: TouchEvent) => void;
  private onTouchEnd: (e: TouchEvent) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.onTouchStart = (e: TouchEvent) => {
      if (!this.activated) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        // Right half of screen is aim zone
        if (touch.clientX > window.innerWidth * 0.4 && this.aimTouchId === null) {
          // Don't capture if touching a fire button
          const target = touch.target as HTMLElement;
          if (target.classList.contains('fire-button')) continue;

          this.aimTouchId = touch.identifier;
          this.aimTouchStartX = touch.clientX;
          this.aimTouchStartY = touch.clientY;
        }
      }
    };

    this.onTouchMove = (e: TouchEvent) => {
      if (!this.activated) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.aimTouchId) {
          const deltaX = touch.clientX - this.aimTouchStartX;
          const deltaY = touch.clientY - this.aimTouchStartY;
          this.aimYaw += deltaX * this.sensitivity;
          this.aimPitch -= deltaY * this.sensitivity;
          this.aimPitch = Math.max(-Math.PI / 4, Math.min(Math.PI / 4, this.aimPitch));
          this.aimTouchStartX = touch.clientX;
          this.aimTouchStartY = touch.clientY;
        }
      }
    };

    this.onTouchEnd = (e: TouchEvent) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        if (touch.identifier === this.aimTouchId) {
          this.aimTouchId = null;
        }
      }
    };
  }

  init(): void {
    // Create joystick zone on the left side
    this.joystickZone = document.createElement('div');
    this.joystickZone.id = 'joystick-zone';
    this.joystickZone.style.cssText = `
      position: absolute;
      bottom: 0;
      left: 0;
      width: 40%;
      height: 50%;
      z-index: 25;
    `;
    document.body.appendChild(this.joystickZone);

    // Touch events for aim (right side)
    document.addEventListener('touchstart', this.onTouchStart, { passive: false });
    document.addEventListener('touchmove', this.onTouchMove, { passive: false });
    document.addEventListener('touchend', this.onTouchEnd);
  }

  activate(): void {
    this.activated = true;

    if (this.joystickZone) {
      this.joystickManager = nipplejs.create({
        zone: this.joystickZone,
        mode: 'semi',
        catchDistance: 80,
        color: 'rgba(255, 215, 0, 0.5)',
        size: 120,
        position: { left: '50%', bottom: '30%' },
      });

      this.joystickManager.on('move', (_evt, data) => {
        if (!data.direction) return;
        const force = Math.min(data.force, 1);
        const deadzone = 0.3;

        if (force < deadzone) {
          this.moveForward = false;
          this.moveBackward = false;
          this.moveLeft = false;
          this.moveRight = false;
          return;
        }

        const angle = data.angle.radian;

        // Map angle to 8-directional movement
        this.moveForward = angle > Math.PI / 6 && angle < 5 * Math.PI / 6;
        this.moveBackward = angle > 7 * Math.PI / 6 || angle < 11 * Math.PI / 6 && angle > Math.PI;
        this.moveLeft = angle > 2 * Math.PI / 3 && angle < 4 * Math.PI / 3;
        this.moveRight = angle < Math.PI / 3 || angle > 5 * Math.PI / 3;
      });

      this.joystickManager.on('end', () => {
        this.moveForward = false;
        this.moveBackward = false;
        this.moveLeft = false;
        this.moveRight = false;
      });
    }
  }

  update(): void {
    // Input is event-driven
  }

  getState(): InputState {
    const state: InputState = {
      moveForward: this.moveForward,
      moveBackward: this.moveBackward,
      moveLeft: this.moveLeft,
      moveRight: this.moveRight,
      aimYaw: this.aimYaw,
      aimPitch: this.aimPitch,
      selectedWeaponGroup: this.selectedWeaponGroup,
      fire: this.firing,
      cycleTargetNext: this.cycleNextTarget,
      cycleTargetPrev: this.cyclePrevTarget,
      summonTroops: this.summonTroopsFlag,
      lockTarget: false,
      cycleUnitType: false,
      // Tactical mode not supported on mobile
      toggleTactical: false,
      tacticalMode: false,
      tacticalClick: null,
      orderHotkey: null,
      activateHold: false,
      activateOvercharge: false,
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

  enterTacticalMode(): void {
    // Tactical mode not supported on mobile
  }

  exitTacticalMode(): void {
    // Tactical mode not supported on mobile
  }

  isTacticalMode(): boolean {
    return false;
  }

  dispose(): void {
    if (this.joystickManager) {
      this.joystickManager.destroy();
    }
    if (this.joystickZone && this.joystickZone.parentElement) {
      this.joystickZone.parentElement.removeChild(this.joystickZone);
    }
    document.removeEventListener('touchstart', this.onTouchStart);
    document.removeEventListener('touchmove', this.onTouchMove);
    document.removeEventListener('touchend', this.onTouchEnd);
  }
}
