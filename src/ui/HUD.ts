import { WeaponGroup, WEAPON_GROUPS, ControlPointOwner, VP_TO_WIN, UnitType, UNIT_TYPE_CONFIGS } from '@/types/index';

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

  // Nexus display (two lanes)
  private nexusPanel: HTMLDivElement;
  private leftNexusBarMarker: HTMLDivElement;
  private leftNexusStatus: HTMLDivElement;
  private rightNexusBarMarker: HTMLDivElement;
  private rightNexusStatus: HTMLDivElement;

  // Friendly troops panel
  private friendlyTroopsPanel: HTMLDivElement;
  private friendlyTroopsCount: HTMLDivElement;
  private summonCooldownBarFill: HTMLDivElement;
  private summonReadyLabel: HTMLDivElement;

  // Ability panel
  private abilityPanel: HTMLDivElement;
  private holdSlot: HTMLDivElement;
  private holdCooldownBar: HTMLDivElement;
  private holdStatusLabel: HTMLDivElement;
  private overchargeSlot: HTMLDivElement;
  private overchargeCooldownBar: HTMLDivElement;
  private overchargeStatusLabel: HTMLDivElement;

  // Resource display
  private resourceDisplay: HTMLDivElement;

  // Victory Points tracker
  private vpPanel: HTMLDivElement;
  private playerVPBar: HTMLDivElement;
  private enemyVPBar: HTMLDivElement;
  private vpLabel: HTMLDivElement;

  // Deploy type indicator
  private deployTypeLabel: HTMLDivElement;
  private orderHintLabel: HTMLDivElement;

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

    // Nexus panel (top-right, below infantry counter) — two lane nexuses
    this.nexusPanel = document.createElement('div');
    this.nexusPanel.style.cssText = `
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

    // --- LEFT NEXUS ---
    const leftNexusLabel = document.createElement('div');
    leftNexusLabel.style.cssText = `
      color: #FFD700;
      font-size: 10px;
      letter-spacing: 2px;
      margin-bottom: 3px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
      text-align: center;
    `;
    leftNexusLabel.textContent = 'LEFT NEXUS';
    this.nexusPanel.appendChild(leftNexusLabel);

    const leftBarContainer = document.createElement('div');
    leftBarContainer.style.cssText = `
      width: 100%;
      height: 8px;
      background: linear-gradient(to right, rgba(255, 50, 50, 0.3), rgba(255, 255, 255, 0.2), rgba(68, 136, 255, 0.3));
      border-radius: 4px;
      overflow: visible;
      margin-bottom: 2px;
      position: relative;
      border: 1px solid rgba(255, 255, 255, 0.15);
    `;

    this.leftNexusBarMarker = document.createElement('div');
    this.leftNexusBarMarker.style.cssText = `
      width: 4px;
      height: 14px;
      background: #FFFFFF;
      border-radius: 2px;
      position: absolute;
      top: -3px;
      left: 50%;
      transform: translateX(-50%);
      box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
    `;
    leftBarContainer.appendChild(this.leftNexusBarMarker);
    this.nexusPanel.appendChild(leftBarContainer);

    this.leftNexusStatus = document.createElement('div');
    this.leftNexusStatus.style.cssText = `
      color: #AAAAAA;
      font-size: 9px;
      letter-spacing: 2px;
      text-align: center;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
      margin-bottom: 8px;
    `;
    this.leftNexusStatus.textContent = 'NEUTRAL';
    this.nexusPanel.appendChild(this.leftNexusStatus);

    // --- RIGHT NEXUS ---
    const rightNexusLabel = document.createElement('div');
    rightNexusLabel.style.cssText = `
      color: #FFD700;
      font-size: 10px;
      letter-spacing: 2px;
      margin-bottom: 3px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
      text-align: center;
    `;
    rightNexusLabel.textContent = 'RIGHT NEXUS';
    this.nexusPanel.appendChild(rightNexusLabel);

    const rightBarContainer = document.createElement('div');
    rightBarContainer.style.cssText = `
      width: 100%;
      height: 8px;
      background: linear-gradient(to right, rgba(255, 50, 50, 0.3), rgba(255, 255, 255, 0.2), rgba(68, 136, 255, 0.3));
      border-radius: 4px;
      overflow: visible;
      margin-bottom: 2px;
      position: relative;
      border: 1px solid rgba(255, 255, 255, 0.15);
    `;

    this.rightNexusBarMarker = document.createElement('div');
    this.rightNexusBarMarker.style.cssText = `
      width: 4px;
      height: 14px;
      background: #FFFFFF;
      border-radius: 2px;
      position: absolute;
      top: -3px;
      left: 50%;
      transform: translateX(-50%);
      box-shadow: 0 0 4px rgba(255, 255, 255, 0.8);
    `;
    rightBarContainer.appendChild(this.rightNexusBarMarker);
    this.nexusPanel.appendChild(rightBarContainer);

    this.rightNexusStatus = document.createElement('div');
    this.rightNexusStatus.style.cssText = `
      color: #AAAAAA;
      font-size: 9px;
      letter-spacing: 2px;
      text-align: center;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.rightNexusStatus.textContent = 'NEUTRAL';
    this.nexusPanel.appendChild(this.rightNexusStatus);

    this.overlay.appendChild(this.nexusPanel);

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

    // Deploy type indicator (shows selected unit type + cost)
    this.deployTypeLabel = document.createElement('div');
    this.deployTypeLabel.style.cssText = `
      color: #FFD700;
      font-size: 10px;
      letter-spacing: 1px;
      margin-top: 4px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.deployTypeLabel.textContent = '[G] INFANTRY - 25R';
    this.friendlyTroopsPanel.appendChild(this.deployTypeLabel);

    // Order hint
    this.orderHintLabel = document.createElement('div');
    this.orderHintLabel.style.cssText = `
      color: rgba(255, 215, 0, 0.5);
      font-size: 9px;
      letter-spacing: 1px;
      margin-top: 4px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
    `;
    this.orderHintLabel.textContent = 'CTRL+1-4: ORDERS';
    this.friendlyTroopsPanel.appendChild(this.orderHintLabel);

    this.overlay.appendChild(this.friendlyTroopsPanel);

    // Ability panel (bottom-center, left of weapon bar)
    this.abilityPanel = document.createElement('div');
    this.abilityPanel.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 10px;
      margin-left: -370px;
    `;

    // Hold ability slot
    this.holdSlot = document.createElement('div');
    this.holdSlot.style.cssText = `
      width: 80px;
      padding: 6px 8px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(68, 136, 255, 0.3);
      border-radius: 4px;
      text-align: center;
    `;

    const holdLabel = document.createElement('div');
    holdLabel.style.cssText = `
      color: #4488FF;
      font-size: 10px;
      letter-spacing: 1px;
      margin-bottom: 3px;
    `;
    holdLabel.textContent = '[V] HOLD';
    this.holdSlot.appendChild(holdLabel);

    const holdBarContainer = document.createElement('div');
    holdBarContainer.style.cssText = `
      width: 100%;
      height: 3px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 2px;
      overflow: hidden;
      margin-bottom: 2px;
    `;
    this.holdCooldownBar = document.createElement('div');
    this.holdCooldownBar.style.cssText = `
      width: 100%;
      height: 100%;
      background: #4488FF;
      transition: width 0.1s linear;
    `;
    holdBarContainer.appendChild(this.holdCooldownBar);
    this.holdSlot.appendChild(holdBarContainer);

    this.holdStatusLabel = document.createElement('div');
    this.holdStatusLabel.style.cssText = `
      color: #4488FF;
      font-size: 9px;
      letter-spacing: 1px;
    `;
    this.holdStatusLabel.textContent = 'READY';
    this.holdSlot.appendChild(this.holdStatusLabel);

    this.abilityPanel.appendChild(this.holdSlot);

    // Overcharge ability slot
    this.overchargeSlot = document.createElement('div');
    this.overchargeSlot.style.cssText = `
      width: 80px;
      padding: 6px 8px;
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(255, 140, 0, 0.3);
      border-radius: 4px;
      text-align: center;
    `;

    const overchargeLabel = document.createElement('div');
    overchargeLabel.style.cssText = `
      color: #FF8C00;
      font-size: 10px;
      letter-spacing: 1px;
      margin-bottom: 3px;
    `;
    overchargeLabel.textContent = '[B] CHARGE';
    this.overchargeSlot.appendChild(overchargeLabel);

    const overchargeBarContainer = document.createElement('div');
    overchargeBarContainer.style.cssText = `
      width: 100%;
      height: 3px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 2px;
      overflow: hidden;
      margin-bottom: 2px;
    `;
    this.overchargeCooldownBar = document.createElement('div');
    this.overchargeCooldownBar.style.cssText = `
      width: 100%;
      height: 100%;
      background: #FF8C00;
      transition: width 0.1s linear;
    `;
    overchargeBarContainer.appendChild(this.overchargeCooldownBar);
    this.overchargeSlot.appendChild(overchargeBarContainer);

    this.overchargeStatusLabel = document.createElement('div');
    this.overchargeStatusLabel.style.cssText = `
      color: #FF8C00;
      font-size: 9px;
      letter-spacing: 1px;
    `;
    this.overchargeStatusLabel.textContent = 'READY';
    this.overchargeSlot.appendChild(this.overchargeStatusLabel);

    this.abilityPanel.appendChild(this.overchargeSlot);
    this.overlay.appendChild(this.abilityPanel);

    // Resource display (top-right, above infantry counter)
    this.resourceDisplay = document.createElement('div');
    this.resourceDisplay.style.cssText = `
      position: absolute;
      top: 20px;
      right: 230px;
      color: #FFD700;
      font-size: 14px;
      letter-spacing: 2px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8), 0 0 2px rgba(0, 0, 0, 1);
      pointer-events: none;
    `;
    this.resourceDisplay.textContent = 'RESOURCES: 50';
    this.overlay.appendChild(this.resourceDisplay);

    // Victory Points tracker (top-center, above enemy Titan panel)
    this.vpPanel = document.createElement('div');
    this.vpPanel.style.cssText = `
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.6);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 4px;
      padding: 4px 12px;
      min-width: 300px;
      pointer-events: none;
      text-align: center;
    `;

    this.vpLabel = document.createElement('div');
    this.vpLabel.style.cssText = `
      color: #FFD700;
      font-size: 10px;
      letter-spacing: 2px;
      margin-bottom: 3px;
      text-shadow: 0 0 4px rgba(0, 0, 0, 0.8);
    `;
    this.vpLabel.textContent = 'VICTORY POINTS';
    this.vpPanel.appendChild(this.vpLabel);

    const vpBarWrapper = document.createElement('div');
    vpBarWrapper.style.cssText = `
      display: flex;
      gap: 4px;
      align-items: center;
    `;

    const playerVPLabel = document.createElement('div');
    playerVPLabel.style.cssText = `
      color: #4488FF;
      font-size: 9px;
      letter-spacing: 1px;
      width: 25px;
      text-align: right;
    `;
    playerVPLabel.textContent = '0';
    vpBarWrapper.appendChild(playerVPLabel);

    const vpBarContainer = document.createElement('div');
    vpBarContainer.style.cssText = `
      flex: 1;
      height: 6px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 3px;
      overflow: hidden;
      display: flex;
      position: relative;
    `;

    this.playerVPBar = document.createElement('div');
    this.playerVPBar.style.cssText = `
      width: 0%;
      height: 100%;
      background: #4488FF;
      transition: width 0.3s linear;
      border-radius: 3px 0 0 3px;
    `;
    vpBarContainer.appendChild(this.playerVPBar);

    // Spacer in the middle
    const vpSpacer = document.createElement('div');
    vpSpacer.style.cssText = `
      flex: 1;
    `;
    vpBarContainer.appendChild(vpSpacer);

    this.enemyVPBar = document.createElement('div');
    this.enemyVPBar.style.cssText = `
      width: 0%;
      height: 100%;
      background: #FF3333;
      transition: width 0.3s linear;
      border-radius: 0 3px 3px 0;
      position: absolute;
      right: 0;
      top: 0;
    `;
    vpBarContainer.appendChild(this.enemyVPBar);

    vpBarWrapper.appendChild(vpBarContainer);

    const enemyVPLabel = document.createElement('div');
    enemyVPLabel.style.cssText = `
      color: #FF3333;
      font-size: 9px;
      letter-spacing: 1px;
      width: 25px;
      text-align: left;
    `;
    enemyVPLabel.textContent = '0';
    vpBarWrapper.appendChild(enemyVPLabel);

    this.vpPanel.appendChild(vpBarWrapper);
    this.overlay.appendChild(this.vpPanel);

    // Enemy Titan boss bar (top-center, below VP tracker)
    this.enemyTitanPanel = document.createElement('div');
    this.enemyTitanPanel.style.cssText = `
      position: absolute;
      top: 55px;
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

  updateNexusStatus(
    leftProgress: number,
    leftOwner: ControlPointOwner,
    leftContested: boolean,
    rightProgress: number,
    rightOwner: ControlPointOwner,
    rightContested: boolean,
  ): void {
    // Update left nexus
    this.updateNexusMarker(this.leftNexusBarMarker, this.leftNexusStatus, leftProgress, leftOwner, leftContested);
    // Update right nexus
    this.updateNexusMarker(this.rightNexusBarMarker, this.rightNexusStatus, rightProgress, rightOwner, rightContested);

    // Panel border reflects overall state
    const playerHolds = (leftOwner === 'player' ? 1 : 0) + (rightOwner === 'player' ? 1 : 0);
    const enemyHolds = (leftOwner === 'enemy' ? 1 : 0) + (rightOwner === 'enemy' ? 1 : 0);
    if (leftContested || rightContested) {
      this.nexusPanel.style.borderColor = 'rgba(255, 170, 0, 0.6)';
    } else if (playerHolds === 2) {
      this.nexusPanel.style.borderColor = 'rgba(68, 136, 255, 0.6)';
    } else if (enemyHolds === 2) {
      this.nexusPanel.style.borderColor = 'rgba(255, 50, 50, 0.6)';
    } else if (playerHolds > enemyHolds) {
      this.nexusPanel.style.borderColor = 'rgba(68, 136, 255, 0.3)';
    } else if (enemyHolds > playerHolds) {
      this.nexusPanel.style.borderColor = 'rgba(255, 50, 50, 0.3)';
    } else {
      this.nexusPanel.style.borderColor = 'rgba(255, 255, 255, 0.2)';
    }
  }

  private updateNexusMarker(
    marker: HTMLDivElement,
    statusEl: HTMLDivElement,
    progress: number,
    owner: ControlPointOwner,
    contested: boolean,
  ): void {
    // Update marker position (progress -1.0 to +1.0 mapped to 0% to 100%)
    const markerPercent = ((progress + 1.0) / 2.0) * 100;
    marker.style.left = `${markerPercent}%`;

    // Update marker colors based on progress
    if (progress > 0.2) {
      marker.style.background = '#4488FF';
      marker.style.boxShadow = '0 0 6px rgba(68, 136, 255, 0.8)';
    } else if (progress < -0.2) {
      marker.style.background = '#FF3333';
      marker.style.boxShadow = '0 0 6px rgba(255, 50, 50, 0.8)';
    } else {
      marker.style.background = '#FFFFFF';
      marker.style.boxShadow = '0 0 4px rgba(255, 255, 255, 0.8)';
    }

    // Update status text
    if (contested) {
      statusEl.textContent = 'CONTESTED';
      statusEl.style.color = '#FFAA00';
    } else if (owner === 'player') {
      statusEl.textContent = 'CONTROLLED';
      statusEl.style.color = '#4488FF';
    } else if (owner === 'enemy') {
      statusEl.textContent = 'ENEMY HELD';
      statusEl.style.color = '#FF3333';
    } else {
      if (progress > 0.05) {
        statusEl.textContent = 'CAPTURING...';
        statusEl.style.color = '#88AAFF';
      } else if (progress < -0.05) {
        statusEl.textContent = 'LOSING...';
        statusEl.style.color = '#FF8888';
      } else {
        statusEl.textContent = 'NEUTRAL';
        statusEl.style.color = '#AAAAAA';
      }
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

  updateAbilities(
    holdActive: boolean,
    holdCooldownRatio: number,
    holdRemainingRatio: number,
    holdReady: boolean,
    overchargeActive: boolean,
    overchargeCooldownRatio: number,
    overchargeRemainingRatio: number,
    overchargeReady: boolean,
  ): void {
    // Hold ability
    if (holdActive) {
      this.holdCooldownBar.style.width = `${holdRemainingRatio * 100}%`;
      this.holdCooldownBar.style.background = '#66BBFF';
      this.holdStatusLabel.textContent = 'ACTIVE';
      this.holdStatusLabel.style.color = '#66BBFF';
      this.holdSlot.style.borderColor = 'rgba(102, 187, 255, 0.8)';
      this.holdSlot.style.boxShadow = '0 0 8px rgba(68, 136, 255, 0.4)';
    } else if (holdReady) {
      this.holdCooldownBar.style.width = '100%';
      this.holdCooldownBar.style.background = '#4488FF';
      this.holdStatusLabel.textContent = 'READY';
      this.holdStatusLabel.style.color = '#4488FF';
      this.holdSlot.style.borderColor = 'rgba(68, 136, 255, 0.6)';
      this.holdSlot.style.boxShadow = 'none';
    } else {
      this.holdCooldownBar.style.width = `${(1 - holdCooldownRatio) * 100}%`;
      this.holdCooldownBar.style.background = '#333';
      this.holdStatusLabel.textContent = 'COOLDOWN';
      this.holdStatusLabel.style.color = '#666';
      this.holdSlot.style.borderColor = 'rgba(68, 136, 255, 0.2)';
      this.holdSlot.style.boxShadow = 'none';
    }

    // Overcharge ability
    if (overchargeActive) {
      this.overchargeCooldownBar.style.width = `${overchargeRemainingRatio * 100}%`;
      this.overchargeCooldownBar.style.background = '#FFAA00';
      this.overchargeStatusLabel.textContent = 'ACTIVE';
      this.overchargeStatusLabel.style.color = '#FFAA00';
      this.overchargeSlot.style.borderColor = 'rgba(255, 170, 0, 0.8)';
      this.overchargeSlot.style.boxShadow = '0 0 8px rgba(255, 140, 0, 0.4)';
    } else if (overchargeReady) {
      this.overchargeCooldownBar.style.width = '100%';
      this.overchargeCooldownBar.style.background = '#FF8C00';
      this.overchargeStatusLabel.textContent = 'READY';
      this.overchargeStatusLabel.style.color = '#FF8C00';
      this.overchargeSlot.style.borderColor = 'rgba(255, 140, 0, 0.6)';
      this.overchargeSlot.style.boxShadow = 'none';
    } else {
      this.overchargeCooldownBar.style.width = `${(1 - overchargeCooldownRatio) * 100}%`;
      this.overchargeCooldownBar.style.background = '#333';
      this.overchargeStatusLabel.textContent = 'COOLDOWN';
      this.overchargeStatusLabel.style.color = '#666';
      this.overchargeSlot.style.borderColor = 'rgba(255, 140, 0, 0.2)';
      this.overchargeSlot.style.boxShadow = 'none';
    }
  }

  updateDeployType(unitType: UnitType, canAfford: boolean): void {
    const config = UNIT_TYPE_CONFIGS[unitType];
    this.deployTypeLabel.textContent = `[G] ${config.displayName.toUpperCase()} - ${config.spawnCost}R`;
    this.deployTypeLabel.style.color = canAfford ? '#44FF44' : '#FF3333';
  }

  updateResources(playerBalance: number): void {
    this.resourceDisplay.textContent = `RESOURCES: ${playerBalance}`;
  }

  updateVictoryPoints(playerVP: number, enemyVP: number): void {
    const playerPercent = Math.min(100, (playerVP / VP_TO_WIN) * 100);
    const enemyPercent = Math.min(100, (enemyVP / VP_TO_WIN) * 100);

    this.playerVPBar.style.width = `${playerPercent}%`;
    this.enemyVPBar.style.width = `${enemyPercent}%`;

    // Update the VP numeric labels
    const vpBarWrapper = this.vpPanel.children[1] as HTMLDivElement;
    if (vpBarWrapper) {
      const playerLabel = vpBarWrapper.children[0] as HTMLDivElement;
      const enemyLabel = vpBarWrapper.children[vpBarWrapper.children.length - 1] as HTMLDivElement;
      if (playerLabel) playerLabel.textContent = `${playerVP}`;
      if (enemyLabel) enemyLabel.textContent = `${enemyVP}`;
    }

    this.vpLabel.textContent = `VICTORY POINTS (${VP_TO_WIN})`;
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
