import { WeaponGroup, WEAPON_GROUPS } from '@/types/index';
import { InputManager } from '@/input/InputManager';

export class MobileControls {
  private container: HTMLDivElement;
  private isMobile: boolean;
  private inputManager: InputManager;
  private buttons: HTMLButtonElement[] = [];

  constructor(isMobile: boolean, inputManager: InputManager) {
    this.container = document.getElementById('mobile-controls') as HTMLDivElement;
    this.isMobile = isMobile;
    this.inputManager = inputManager;

    if (!this.isMobile) return;

    this.createFireButtons();
    this.createTargetCycleButton();
    this.createSummonButton();
  }

  private createFireButtons(): void {
    const buttonConfigs: { group: WeaponGroup; label: string; color: string }[] = [
      { group: 1, label: '1\nMAIN', color: 'rgba(255, 165, 0, 0.6)' },
      { group: 2, label: '2\nSHLDR', color: 'rgba(255, 34, 0, 0.6)' },
      { group: 3, label: '3\nSIDE', color: 'rgba(51, 153, 255, 0.6)' },
    ];

    for (let i = 0; i < buttonConfigs.length; i++) {
      const config = buttonConfigs[i];
      const button = document.createElement('button');
      button.className = 'fire-button';
      button.style.cssText = `
        position: absolute;
        right: 20px;
        bottom: ${80 + i * 80}px;
        width: 65px;
        height: 65px;
        border-radius: 50%;
        border: 2px solid ${config.color};
        background: ${config.color.replace('0.6', '0.3')};
        color: white;
        font-family: 'Courier New', monospace;
        font-size: 10px;
        font-weight: bold;
        letter-spacing: 1px;
        white-space: pre-line;
        text-align: center;
        line-height: 1.3;
        pointer-events: auto;
        touch-action: none;
        -webkit-tap-highlight-color: transparent;
        user-select: none;
      `;
      button.textContent = config.label;

      button.addEventListener('touchstart', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const handler = this.inputManager.getHandler();
        handler.setWeaponGroup(config.group);
        handler.setFiring(true);
        button.style.background = config.color;
        button.style.transform = 'scale(1.1)';
      }, { passive: false });

      button.addEventListener('touchend', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const handler = this.inputManager.getHandler();
        handler.setFiring(false);
        button.style.background = config.color.replace('0.6', '0.3');
        button.style.transform = 'scale(1)';
      });

      button.addEventListener('touchcancel', () => {
        const handler = this.inputManager.getHandler();
        handler.setFiring(false);
        button.style.background = config.color.replace('0.6', '0.3');
        button.style.transform = 'scale(1)';
      });

      this.container.appendChild(button);
      this.buttons.push(button);
    }
  }

  private createTargetCycleButton(): void {
    const button = document.createElement('button');
    button.className = 'fire-button';
    button.style.cssText = `
      position: absolute;
      right: 100px;
      bottom: 80px;
      width: 55px;
      height: 55px;
      border-radius: 50%;
      border: 2px solid rgba(255, 215, 0, 0.6);
      background: rgba(255, 215, 0, 0.2);
      color: #FFD700;
      font-family: 'Courier New', monospace;
      font-size: 9px;
      font-weight: bold;
      letter-spacing: 1px;
      white-space: pre-line;
      text-align: center;
      line-height: 1.3;
      pointer-events: auto;
      touch-action: none;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
    `;
    button.textContent = 'TAB\nTGT';

    button.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const handler = this.inputManager.getHandler();
      handler.cycleTarget();
      button.style.background = 'rgba(255, 215, 0, 0.6)';
      button.style.transform = 'scale(1.1)';
    }, { passive: false });

    button.addEventListener('touchend', (e) => {
      e.preventDefault();
      e.stopPropagation();
      button.style.background = 'rgba(255, 215, 0, 0.2)';
      button.style.transform = 'scale(1)';
    });

    button.addEventListener('touchcancel', () => {
      button.style.background = 'rgba(255, 215, 0, 0.2)';
      button.style.transform = 'scale(1)';
    });

    this.container.appendChild(button);
    this.buttons.push(button);
  }

  private createSummonButton(): void {
    const button = document.createElement('button');
    button.className = 'fire-button';
    button.style.cssText = `
      position: absolute;
      right: 100px;
      bottom: 160px;
      width: 55px;
      height: 55px;
      border-radius: 50%;
      border: 2px solid rgba(0, 200, 100, 0.6);
      background: rgba(0, 200, 100, 0.2);
      color: #00CC66;
      font-family: 'Courier New', monospace;
      font-size: 9px;
      font-weight: bold;
      letter-spacing: 1px;
      white-space: pre-line;
      text-align: center;
      line-height: 1.3;
      pointer-events: auto;
      touch-action: none;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
    `;
    button.textContent = 'F\nDEPLOY';

    button.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const handler = this.inputManager.getHandler();
      handler.summonTroops();
      button.style.background = 'rgba(0, 200, 100, 0.6)';
      button.style.transform = 'scale(1.1)';
    }, { passive: false });

    button.addEventListener('touchend', (e) => {
      e.preventDefault();
      e.stopPropagation();
      button.style.background = 'rgba(0, 200, 100, 0.2)';
      button.style.transform = 'scale(1)';
    });

    button.addEventListener('touchcancel', () => {
      button.style.background = 'rgba(0, 200, 100, 0.2)';
      button.style.transform = 'scale(1)';
    });

    this.container.appendChild(button);
    this.buttons.push(button);
  }

  show(): void {
    if (this.isMobile) {
      this.container.style.display = 'block';
    }
  }

  hide(): void {
    this.container.style.display = 'none';
  }
}
