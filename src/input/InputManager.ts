import { InputState, WeaponGroup } from '@/types/index';
import { DesktopInput } from '@/input/DesktopInput';
import { MobileInput } from '@/input/MobileInput';

export interface IInputHandler {
  init(): void;
  activate(): void;
  update(): void;
  getState(): InputState;
  dispose(): void;
  setWeaponGroup(group: WeaponGroup): void;
  setFiring(firing: boolean): void;
  cycleTarget(): void;
  summonTroops(): void;
  enterTacticalMode(): void;
  exitTacticalMode(): void;
  isTacticalMode(): boolean;
}

export class InputManager {
  private handler: IInputHandler;
  private active = false;

  constructor(isMobile: boolean, canvas: HTMLCanvasElement) {
    if (isMobile) {
      this.handler = new MobileInput(canvas);
    } else {
      this.handler = new DesktopInput(canvas);
    }
    this.handler.init();
  }

  activate(): void {
    this.active = true;
    this.handler.activate();
  }

  update(): void {
    if (!this.active) return;
    this.handler.update();
  }

  getState(): InputState {
    return this.handler.getState();
  }

  getHandler(): IInputHandler {
    return this.handler;
  }

  enterTacticalMode(): void {
    this.handler.enterTacticalMode();
  }

  exitTacticalMode(): void {
    this.handler.exitTacticalMode();
  }

  isTacticalMode(): boolean {
    return this.handler.isTacticalMode();
  }

  dispose(): void {
    this.handler.dispose();
  }
}
