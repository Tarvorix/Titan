import { WeaponGroup, WEAPON_GROUPS, ControlPointOwner } from '@/types/index';

export class HUD {
  private overlay: HTMLDivElement;
  private crosshair: HTMLDivElement;
  private weaponBar: HTMLDivElement;
  private weaponSlots: Map<WeaponGroup, HTMLDivElement> = new Map();
  private cooldownBars: Map<WeaponGroup, HTMLDivElement> = new Map();
  private targetInfoPanel: HTMLDivElement;
  private targetInfoName: HTMLDivElement;
  private targetInfoHealthFill: HTMLDivElement;
  private targetInfoDistance: HTMLDivElement;

  // Titan status bars
  private titanStatusPanel: HTMLDivElement;
  private shieldBarFill: HTMLDivElement;
  private shieldLabel: HTMLDivElement;
  private hullBarFill: HTMLDivElement;
  private hullLabel: HTMLDivElement;

  // Infantry counter
  private infantryCounter: HTMLDivElement;

  // Control point display
  private controlPointPanel: HTMLDivElement;
  private controlPointLabel: HTMLDivElement;
  private controlPointBarFill: HTMLDivElement;
  private controlPointBarMarker: HTMLDivElement;
  private controlPointStatus: HTMLDivElement;

  // Friendly troops panel
  private friendlyTroopsPanel: HTMLDivElement;
  private friendlyTroopsCount: HTMLDivElement;
  private summonCooldownBarFill: HTMLDivElement;
  private summonReadyLabel: HTMLDivElement;

  // Enemy Titan boss bar
  private enemyTitanPanel: HTMLDivElement;
  private enemyTitanLabel: HTMLDivElement;
  private enemyShieldBarFill: HTMLDivElement;
  private enemyShieldLabel: HTMLDivElement;
  private enemyHullBarFill: HTMLDivElement;
  private enemyHullLabel: HTMLDivElement;

  constructor() {
    this.overlay = document.getElementById('hud-overlay') as HTMLDivElement;

    // Crosshair
    this.crosshair = document.createElement('div');
    this.crosshair.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      pointer-events: none;
    `;
    this.crosshair.innerHTML = `
      <div style="
        width: 2px; height: 20px;
        background: rgba(255, 215, 0, 0.8);
        position: absolute;
        left: 50%; top: 50%;
        transform: translate(-50%, -50%);
        box-shadow: 0 0 4px rgba(255, 215, 0, 0.4);
      "></div>
      <div style="
        width: 20px; height: 2px;
        background: rgba(255, 215, 0, 0.8);
        position: absolute;
        left: 50%; top: 50%;
        transform: translate(-50%, -50%);
        box-shadow: 0 0 4px rgba(255, 215, 0, 0.4);
      "></div>
      <div style="
        width: 6px; height: 6px;
        border: 1px solid rgba(255, 215, 0, 0.6);
        border-radius: 50%;
        position: absolute;
        left: 50%; top: 50%;
        transform: translate(-50%, -50%);
      "></div>
    `;
    this.overlay.appendChild(this.crosshair);

    // Locked target info panel (top-left)
    this.targetInfoPanel = document.createElement('div');
    this.targetInfoPanel.style.cssText = `
      position: absolute;
      top: 20px;
      left: 20px;
      background: rgba(0, 0, 0, 0.7);
      border: 1px solid rgba(255, 215, 0, 0.4);
      border-radius: 4px;
      padding: 10px 16px;
      min-width: 180px;
      display: none;
      pointer-events: none;
    `;

    this.targetInfoName = document.createElement('div');
    this.targetInfoName.style.cssText = `
      color: #FFD700;
      font-size: 14px;
      letter-spacing: 2px;
      margin-bottom: 6px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.targetInfoPanel.appendChild(this.targetInfoName);

    const healthBarContainer = document.createElement('div');
    healthBarContainer.style.cssText = `
      width: 100%;
      height: 6px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 3px;
      overflow: hidden;
      margin-bottom: 6px;
    `;

    this.targetInfoHealthFill = document.createElement('div');
    this.targetInfoHealthFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: #44FF44;
      transition: width 0.15s linear;
      border-radius: 3px;
    `;
    healthBarContainer.appendChild(this.targetInfoHealthFill);
    this.targetInfoPanel.appendChild(healthBarContainer);

    this.targetInfoDistance = document.createElement('div');
    this.targetInfoDistance.style.cssText = `
      color: rgba(255, 215, 0, 0.7);
      font-size: 12px;
      letter-spacing: 1px;
    `;
    this.targetInfoPanel.appendChild(this.targetInfoDistance);

    this.overlay.appendChild(this.targetInfoPanel);

    // Weapon bar (bottom-center)
    this.weaponBar = document.createElement('div');
    this.weaponBar.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 10px;
    `;
    this.overlay.appendChild(this.weaponBar);

    // Create weapon group slots
    for (const group of [1, 2, 3] as WeaponGroup[]) {
      const config = WEAPON_GROUPS[group];

      const slot = document.createElement('div');
      slot.style.cssText = `
        width: 160px;
        padding: 8px 12px;
        background: rgba(0, 0, 0, 0.6);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 4px;
        text-align: center;
      `;

      const label = document.createElement('div');
      label.style.cssText = `
        color: #CCC;
        font-size: 11px;
        letter-spacing: 1px;
        margin-bottom: 4px;
      `;
      label.textContent = `[${group}] ${config.name}`;
      slot.appendChild(label);

      const cooldownContainer = document.createElement('div');
      cooldownContainer.style.cssText = `
        width: 100%;
        height: 3px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 2px;
        overflow: hidden;
      `;

      const cooldownBar = document.createElement('div');
      cooldownBar.style.cssText = `
        width: 100%;
        height: 100%;
        background: #FFD700;
        transition: width 0.05s linear;
      `;
      cooldownContainer.appendChild(cooldownBar);
      slot.appendChild(cooldownContainer);

      this.weaponBar.appendChild(slot);
      this.weaponSlots.set(group, slot);
      this.cooldownBars.set(group, cooldownBar);
    }

    // Titan status panel (top-center area, below crosshair)
    this.titanStatusPanel = document.createElement('div');
    this.titanStatusPanel.style.cssText = `
      position: absolute;
      top: calc(50% + 40px);
      left: 50%;
      transform: translateX(-50%);
      pointer-events: none;
      text-align: center;
    `;

    // Void Shields bar
    this.shieldLabel = document.createElement('div');
    this.shieldLabel.style.cssText = `
      color: #4488FF;
      font-size: 11px;
      letter-spacing: 2px;
      margin-bottom: 3px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8), 0 0 2px rgba(0, 0, 0, 1);
    `;
    this.shieldLabel.textContent = 'VOID SHIELDS 100%';
    this.titanStatusPanel.appendChild(this.shieldLabel);

    const shieldBarContainer = document.createElement('div');
    shieldBarContainer.style.cssText = `
      width: 200px;
      height: 8px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 4px;
      overflow: hidden;
      margin: 0 auto 8px auto;
      border: 1px solid rgba(68, 136, 255, 0.3);
    `;

    this.shieldBarFill = document.createElement('div');
    this.shieldBarFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: #4488FF;
      transition: width 0.15s linear;
      border-radius: 4px;
    `;
    shieldBarContainer.appendChild(this.shieldBarFill);
    this.titanStatusPanel.appendChild(shieldBarContainer);

    // Hull Integrity bar
    this.hullLabel = document.createElement('div');
    this.hullLabel.style.cssText = `
      color: #FFA500;
      font-size: 11px;
      letter-spacing: 2px;
      margin-bottom: 3px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8), 0 0 2px rgba(0, 0, 0, 1);
    `;
    this.hullLabel.textContent = 'HULL INTEGRITY 100%';
    this.titanStatusPanel.appendChild(this.hullLabel);

    const hullBarContainer = document.createElement('div');
    hullBarContainer.style.cssText = `
      width: 200px;
      height: 8px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 4px;
      overflow: hidden;
      margin: 0 auto;
      border: 1px solid rgba(255, 165, 0, 0.3);
    `;

    this.hullBarFill = document.createElement('div');
    this.hullBarFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: #44FF44;
      transition: width 0.15s linear;
      border-radius: 4px;
    `;
    hullBarContainer.appendChild(this.hullBarFill);
    this.titanStatusPanel.appendChild(hullBarContainer);

    this.overlay.appendChild(this.titanStatusPanel);

    // Infantry counter (top-right)
    this.infantryCounter = document.createElement('div');
    this.infantryCounter.style.cssText = `
      position: absolute;
      top: 20px;
      right: 20px;
      color: #FF3333;
      font-size: 16px;
      letter-spacing: 2px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8), 0 0 2px rgba(0, 0, 0, 1);
    `;
    this.overlay.appendChild(this.infantryCounter);

    // Control Point panel (top-right, below infantry counter)
    this.controlPointPanel = document.createElement('div');
    this.controlPointPanel.style.cssText = `
      position: absolute;
      top: 50px;
      right: 20px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 4px;
      padding: 8px 12px;
      min-width: 200px;
      pointer-events: none;
    `;

    this.controlPointLabel = document.createElement('div');
    this.controlPointLabel.style.cssText = `
      color: #FFD700;
      font-size: 11px;
      letter-spacing: 2px;
      margin-bottom: 4px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
      text-align: center;
    `;
    this.controlPointLabel.textContent = 'CONTROL POINT';
    this.controlPointPanel.appendChild(this.controlPointLabel);

    // Capture progress bar container
    const cpBarContainer = document.createElement('div');
    cpBarContainer.style.cssText = `
      width: 100%;
      height: 10px;
      background: linear-gradient(to right, rgba(255, 50, 50, 0.3), rgba(255, 255, 255, 0.2), rgba(68, 136, 255, 0.3));
      border-radius: 5px;
      overflow: visible;
      margin-bottom: 4px;
      position: relative;
      border: 1px solid rgba(255, 255, 255, 0.15);
    `;

    this.controlPointBarFill = document.createElement('div');
    this.controlPointBarFill.style.cssText = `
      width: 100%;
      height: 100%;
      border-radius: 5px;
      position: absolute;
      top: 0;
      left: 0;
    `;
    cpBarContainer.appendChild(this.controlPointBarFill);

    // Progress marker (small indicator that moves along the bar)
    this.controlPointBarMarker = document.createElement('div');
    this.controlPointBarMarker.style.cssText = `
      width: 4px;
      height: 16px;
      background: #FFFFFF;
      border-radius: 2px;
      position: absolute;
      top: -3px;
      left: 50%;
      transform: translateX(-50%);
      box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
    `;
    cpBarContainer.appendChild(this.controlPointBarMarker);
    this.controlPointPanel.appendChild(cpBarContainer);

    this.controlPointStatus = document.createElement('div');
    this.controlPointStatus.style.cssText = `
      color: #AAAAAA;
      font-size: 10px;
      letter-spacing: 2px;
      text-align: center;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.controlPointStatus.textContent = 'NEUTRAL';
    this.controlPointPanel.appendChild(this.controlPointStatus);

    this.overlay.appendChild(this.controlPointPanel);

    // Friendly Troops panel (bottom-left)
    this.friendlyTroopsPanel = document.createElement('div');
    this.friendlyTroopsPanel.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 20px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(68, 136, 255, 0.3);
      border-radius: 4px;
      padding: 8px 12px;
      min-width: 160px;
      pointer-events: none;
    `;

    this.friendlyTroopsCount = document.createElement('div');
    this.friendlyTroopsCount.style.cssText = `
      color: #4488FF;
      font-size: 12px;
      letter-spacing: 2px;
      margin-bottom: 4px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.friendlyTroopsCount.textContent = 'SUPPORT: 0/6';
    this.friendlyTroopsPanel.appendChild(this.friendlyTroopsCount);

    // Summon cooldown bar
    const summonBarContainer = document.createElement('div');
    summonBarContainer.style.cssText = `
      width: 100%;
      height: 4px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 2px;
      overflow: hidden;
      margin-bottom: 4px;
    `;

    this.summonCooldownBarFill = document.createElement('div');
    this.summonCooldownBarFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: #4488FF;
      transition: width 0.1s linear;
      border-radius: 2px;
    `;
    summonBarContainer.appendChild(this.summonCooldownBarFill);
    this.friendlyTroopsPanel.appendChild(summonBarContainer);

    this.summonReadyLabel = document.createElement('div');
    this.summonReadyLabel.style.cssText = `
      color: #FFD700;
      font-size: 10px;
      letter-spacing: 1px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.summonReadyLabel.textContent = '[F] DEPLOY - READY';
    this.friendlyTroopsPanel.appendChild(this.summonReadyLabel);

    this.overlay.appendChild(this.friendlyTroopsPanel);

    // Enemy Titan boss bar (top-center)
    this.enemyTitanPanel = document.createElement('div');
    this.enemyTitanPanel.style.cssText = `
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.7);
      border: 1px solid rgba(255, 50, 50, 0.4);
      border-radius: 4px;
      padding: 8px 16px;
      min-width: 300px;
      pointer-events: none;
      text-align: center;
      display: none;
    `;

    this.enemyTitanLabel = document.createElement('div');
    this.enemyTitanLabel.style.cssText = `
      color: #FF3333;
      font-size: 13px;
      letter-spacing: 3px;
      margin-bottom: 6px;
      text-shadow: 0 0 8px rgba(255, 50, 50, 0.6);
    `;
    this.enemyTitanLabel.textContent = 'ENEMY WARLORD TITAN';
    this.enemyTitanPanel.appendChild(this.enemyTitanLabel);

    // Enemy shield bar
    this.enemyShieldLabel = document.createElement('div');
    this.enemyShieldLabel.style.cssText = `
      color: #AA4444;
      font-size: 10px;
      letter-spacing: 1px;
      margin-bottom: 2px;
      text-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
    `;
    this.enemyShieldLabel.textContent = 'VOID SHIELDS 100%';
    this.enemyTitanPanel.appendChild(this.enemyShieldLabel);

    const enemyShieldBarContainer = document.createElement('div');
    enemyShieldBarContainer.style.cssText = `
      width: 100%;
      height: 6px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 3px;
      overflow: hidden;
      margin-bottom: 6px;
      border: 1px solid rgba(170, 68, 68, 0.3);
    `;

    this.enemyShieldBarFill = document.createElement('div');
    this.enemyShieldBarFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: #AA4444;
      transition: width 0.15s linear;
      border-radius: 3px;
    `;
    enemyShieldBarContainer.appendChild(this.enemyShieldBarFill);
    this.enemyTitanPanel.appendChild(enemyShieldBarContainer);

    // Enemy hull bar
    this.enemyHullLabel = document.createElement('div');
    this.enemyHullLabel.style.cssText = `
      color: #FF6633;
      font-size: 10px;
      letter-spacing: 1px;
      margin-bottom: 2px;
      text-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
    `;
    this.enemyHullLabel.textContent = 'HULL INTEGRITY 100%';
    this.enemyTitanPanel.appendChild(this.enemyHullLabel);

    const enemyHullBarContainer = document.createElement('div');
    enemyHullBarContainer.style.cssText = `
      width: 100%;
      height: 6px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 3px;
      overflow: hidden;
      border: 1px solid rgba(255, 102, 51, 0.3);
    `;

    this.enemyHullBarFill = document.createElement('div');
    this.enemyHullBarFill.style.cssText = `
      width: 100%;
      height: 100%;
      background: #FF6633;
      transition: width 0.15s linear;
      border-radius: 3px;
    `;
    enemyHullBarContainer.appendChild(this.enemyHullBarFill);
    this.enemyTitanPanel.appendChild(enemyHullBarContainer);

    this.overlay.appendChild(this.enemyTitanPanel);
  }

  show(): void {
    this.overlay.style.display = 'block';
  }

  hide(): void {
    this.overlay.style.display = 'none';
  }

  update(
    selectedGroup: WeaponGroup,
    cooldowns: Record<WeaponGroup, { current: number; max: number }>,
  ): void {
    // Update weapon slots
    for (const group of [1, 2, 3] as WeaponGroup[]) {
      const slot = this.weaponSlots.get(group)!;
      const cooldownBar = this.cooldownBars.get(group)!;
      const cooldown = cooldowns[group];

      // Highlight selected group
      if (group === selectedGroup) {
        slot.style.borderColor = '#FFD700';
        slot.style.boxShadow = '0 0 8px rgba(255, 215, 0, 0.3)';
      } else {
        slot.style.borderColor = 'rgba(255, 255, 255, 0.2)';
        slot.style.boxShadow = 'none';
      }

      // Update cooldown bar
      const readyRatio = cooldown.max > 0 ? 1 - (cooldown.current / cooldown.max) : 1;
      cooldownBar.style.width = `${readyRatio * 100}%`;

      if (readyRatio >= 1) {
        cooldownBar.style.background = '#FFD700';
      } else {
        cooldownBar.style.background = '#666';
      }
    }
  }

  updateTargetInfo(
    hasTarget: boolean,
    healthRatio: number,
    distance: number,
  ): void {
    if (!hasTarget) {
      this.targetInfoPanel.style.display = 'none';
      return;
    }

    this.targetInfoPanel.style.display = 'block';
    this.targetInfoName.textContent = 'TARGET LOCKED';

    const healthPercent = Math.max(0, Math.min(100, healthRatio * 100));
    this.targetInfoHealthFill.style.width = `${healthPercent}%`;

    if (healthRatio > 0.6) {
      this.targetInfoHealthFill.style.background = '#44FF44';
    } else if (healthRatio > 0.3) {
      this.targetInfoHealthFill.style.background = '#FFAA00';
    } else {
      this.targetInfoHealthFill.style.background = '#FF3333';
    }

    this.targetInfoDistance.textContent = `RANGE: ${Math.round(distance)}m`;
  }

  updateTitanStatus(
    shieldRatio: number,
    shieldActive: boolean,
    hullRatio: number,
  ): void {
    // Shield bar
    const shieldPercent = Math.max(0, Math.min(100, shieldRatio * 100));
    this.shieldBarFill.style.width = `${shieldPercent}%`;
    this.shieldLabel.textContent = `VOID SHIELDS ${Math.round(shieldPercent)}%`;

    if (!shieldActive) {
      this.shieldBarFill.style.background = '#333';
      this.shieldLabel.style.color = '#666';
    } else {
      this.shieldBarFill.style.background = '#4488FF';
      this.shieldLabel.style.color = '#4488FF';
    }

    // Hull bar
    const hullPercent = Math.max(0, Math.min(100, hullRatio * 100));
    this.hullBarFill.style.width = `${hullPercent}%`;
    this.hullLabel.textContent = `HULL INTEGRITY ${Math.round(hullPercent)}%`;

    if (hullRatio > 0.6) {
      this.hullBarFill.style.background = '#44FF44';
    } else if (hullRatio > 0.3) {
      this.hullBarFill.style.background = '#FFAA00';
    } else {
      this.hullBarFill.style.background = '#FF3333';
    }
  }

  updateInfantryCount(active: number, total: number): void {
    this.infantryCounter.textContent = `ENEMY FORCES: ${active} / ${total}`;
  }

  updateControlPoint(
    progress: number,
    owner: ControlPointOwner,
    contested: boolean,
  ): void {
    // Update marker position (progress -1.0 to +1.0 mapped to 0% to 100%)
    const markerPercent = ((progress + 1.0) / 2.0) * 100;
    this.controlPointBarMarker.style.left = `${markerPercent}%`;

    // Update marker and bar colors based on progress
    if (progress > 0.2) {
      this.controlPointBarMarker.style.background = '#4488FF';
      this.controlPointBarMarker.style.boxShadow = '0 0 6px rgba(68, 136, 255, 0.8)';
    } else if (progress < -0.2) {
      this.controlPointBarMarker.style.background = '#FF3333';
      this.controlPointBarMarker.style.boxShadow = '0 0 6px rgba(255, 50, 50, 0.8)';
    } else {
      this.controlPointBarMarker.style.background = '#FFFFFF';
      this.controlPointBarMarker.style.boxShadow = '0 0 4px rgba(255, 255, 255, 0.8)';
    }

    // Update status text
    if (contested) {
      this.controlPointStatus.textContent = 'CONTESTED';
      this.controlPointStatus.style.color = '#FFAA00';
      // Pulsing border when contested
      this.controlPointPanel.style.borderColor = 'rgba(255, 170, 0, 0.6)';
    } else if (owner === 'player') {
      this.controlPointStatus.textContent = 'CONTROLLED';
      this.controlPointStatus.style.color = '#4488FF';
      this.controlPointPanel.style.borderColor = 'rgba(68, 136, 255, 0.5)';
    } else if (owner === 'enemy') {
      this.controlPointStatus.textContent = 'ENEMY HELD';
      this.controlPointStatus.style.color = '#FF3333';
      this.controlPointPanel.style.borderColor = 'rgba(255, 50, 50, 0.5)';
    } else {
      // Neutral - show capture direction
      if (progress > 0.05) {
        this.controlPointStatus.textContent = 'CAPTURING...';
        this.controlPointStatus.style.color = '#88AAFF';
      } else if (progress < -0.05) {
        this.controlPointStatus.textContent = 'LOSING...';
        this.controlPointStatus.style.color = '#FF8888';
      } else {
        this.controlPointStatus.textContent = 'NEUTRAL';
        this.controlPointStatus.style.color = '#AAAAAA';
      }
      this.controlPointPanel.style.borderColor = 'rgba(255, 255, 255, 0.2)';
    }
  }

  updateFriendlyTroops(
    activeCount: number,
    maxSquads: number,
    cooldownRatio: number,
    summonReady: boolean,
  ): void {
    this.friendlyTroopsCount.textContent = `SUPPORT: ${activeCount}/${maxSquads}`;

    // Update cooldown bar
    this.summonCooldownBarFill.style.width = `${cooldownRatio * 100}%`;

    if (summonReady) {
      this.summonCooldownBarFill.style.background = '#FFD700';
      this.summonReadyLabel.textContent = '[F] DEPLOY - READY';
      this.summonReadyLabel.style.color = '#FFD700';
      this.friendlyTroopsPanel.style.borderColor = 'rgba(255, 215, 0, 0.4)';
    } else if (activeCount >= maxSquads) {
      this.summonCooldownBarFill.style.background = '#666';
      this.summonReadyLabel.textContent = '[F] DEPLOY - MAX';
      this.summonReadyLabel.style.color = '#666';
      this.friendlyTroopsPanel.style.borderColor = 'rgba(68, 136, 255, 0.3)';
    } else {
      this.summonCooldownBarFill.style.background = '#4488FF';
      this.summonReadyLabel.textContent = '[F] DEPLOY - COOLDOWN';
      this.summonReadyLabel.style.color = '#4488FF';
      this.friendlyTroopsPanel.style.borderColor = 'rgba(68, 136, 255, 0.3)';
    }
  }

  updateEnemyTitan(
    shieldRatio: number,
    shieldActive: boolean,
    hullRatio: number,
  ): void {
    // Hide panel if enemy Titan is destroyed (both at 0)
    if (shieldRatio <= 0 && hullRatio <= 0) {
      this.enemyTitanPanel.style.display = 'none';
      return;
    }

    this.enemyTitanPanel.style.display = 'block';

    // Shield bar
    const shieldPercent = Math.max(0, Math.min(100, shieldRatio * 100));
    this.enemyShieldBarFill.style.width = `${shieldPercent}%`;
    this.enemyShieldLabel.textContent = `VOID SHIELDS ${Math.round(shieldPercent)}%`;

    if (!shieldActive) {
      this.enemyShieldBarFill.style.background = '#333';
      this.enemyShieldLabel.style.color = '#666';
    } else {
      this.enemyShieldBarFill.style.background = '#AA4444';
      this.enemyShieldLabel.style.color = '#AA4444';
    }

    // Hull bar
    const hullPercent = Math.max(0, Math.min(100, hullRatio * 100));
    this.enemyHullBarFill.style.width = `${hullPercent}%`;
    this.enemyHullLabel.textContent = `HULL INTEGRITY ${Math.round(hullPercent)}%`;

    if (hullRatio > 0.6) {
      this.enemyHullBarFill.style.background = '#FF6633';
    } else if (hullRatio > 0.3) {
      this.enemyHullBarFill.style.background = '#FF4400';
    } else {
      this.enemyHullBarFill.style.background = '#FF0000';
    }
  }
}
