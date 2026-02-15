import * as THREE from 'three';
import { Squad } from '@/units/Squad';
import { LaneNexus } from '@/objectives/LaneNexus';
import { Base } from '@/objectives/Base';
import { TitanEntity } from '@/titan/TitanEntity';
import { Faction } from '@/factions/Faction';
import {
  ControlPointOwner,
  OrderType,
  UnitType,
  DEFAULT_CONFIG,
  LEFT_LANE_X,
  RIGHT_LANE_X,
  LANE_HALF_WIDTH,
  PLAYER_BASE_Z,
  ENEMY_BASE_Z,
} from '@/types/index';

/**
 * TacticalMap renders a 2D top-down minimap overlay of the battlefield.
 *
 * In tactical mode (M key) it shows as a full-screen semi-transparent overlay.
 * In combat mode it shows as a small corner minimap (bottom-left).
 */
export class TacticalMap {
  private container: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  // Full-screen tactical overlay
  private tacticalOverlay: HTMLDivElement;
  private tacticalCanvas: HTMLCanvasElement;
  private tacticalCtx: CanvasRenderingContext2D;

  // Map dimensions
  private mapSize: number;
  private readonly minimapSize = 200;      // Corner minimap pixel size
  private readonly tacticalPadding = 60;   // Padding from screen edges in tactical mode

  // Mode label
  private modeLabel: HTMLDivElement;

  // Order hotkey legend
  private orderLegend: HTMLDivElement;

  constructor() {
    this.mapSize = DEFAULT_CONFIG.mapSize;

    // --- Corner minimap (always visible in combat mode) ---
    this.container = document.createElement('div');
    this.container.style.cssText = `
      position: absolute;
      bottom: 100px;
      left: 20px;
      width: ${this.minimapSize}px;
      height: ${this.minimapSize}px;
      border: 1px solid rgba(255, 215, 0, 0.4);
      border-radius: 4px;
      overflow: hidden;
      background: rgba(0, 0, 0, 0.6);
      pointer-events: none;
      z-index: 15;
      display: none;
    `;

    this.canvas = document.createElement('canvas');
    this.canvas.width = this.minimapSize;
    this.canvas.height = this.minimapSize;
    this.canvas.style.cssText = `width: 100%; height: 100%;`;
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;

    document.body.appendChild(this.container);

    // --- Full-screen tactical overlay ---
    this.tacticalOverlay = document.createElement('div');
    this.tacticalOverlay.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.5);
      z-index: 30;
      display: none;
    `;

    this.tacticalCanvas = document.createElement('canvas');
    this.tacticalCanvas.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      border: 1px solid rgba(255, 215, 0, 0.5);
      border-radius: 4px;
    `;
    this.tacticalOverlay.appendChild(this.tacticalCanvas);
    this.tacticalCtx = this.tacticalCanvas.getContext('2d')!;

    // Mode label
    this.modeLabel = document.createElement('div');
    this.modeLabel.style.cssText = `
      position: absolute;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      color: #FFD700;
      font-family: 'Courier New', monospace;
      font-size: 18px;
      letter-spacing: 4px;
      text-shadow: 0 0 10px rgba(255, 215, 0, 0.5);
    `;
    this.modeLabel.textContent = 'TACTICAL VIEW [M] EXIT';
    this.tacticalOverlay.appendChild(this.modeLabel);

    // Order hotkey legend
    this.orderLegend = document.createElement('div');
    this.orderLegend.style.cssText = `
      position: absolute;
      bottom: 30px;
      left: 50%;
      transform: translateX(-50%);
      color: #CCCCCC;
      font-family: 'Courier New', monospace;
      font-size: 13px;
      letter-spacing: 2px;
      text-shadow: 0 0 6px rgba(0, 0, 0, 0.8);
      display: flex;
      gap: 20px;
    `;
    this.orderLegend.innerHTML = `
      <span style="color: #FFCC00">[1] SCOUT</span>
      <span style="color: #FF3333">[2] ATTACK</span>
      <span style="color: #4488FF">[3] DEFEND</span>
      <span style="color: #FFFFFF">[4] RETREAT</span>
      <span style="color: #888888">| CLICK TO SELECT</span>
    `;
    this.tacticalOverlay.appendChild(this.orderLegend);

    document.body.appendChild(this.tacticalOverlay);

    // Resize handler for tactical canvas
    window.addEventListener('resize', () => this.resizeTacticalCanvas());
    this.resizeTacticalCanvas();
  }

  private resizeTacticalCanvas(): void {
    const maxW = window.innerWidth - this.tacticalPadding * 2;
    const maxH = window.innerHeight - this.tacticalPadding * 2 - 80; // Extra space for label + legend
    const size = Math.min(maxW, maxH);
    this.tacticalCanvas.width = size;
    this.tacticalCanvas.height = size;
    this.tacticalCanvas.style.width = `${size}px`;
    this.tacticalCanvas.style.height = `${size}px`;
  }

  show(): void {
    this.container.style.display = 'block';
  }

  hide(): void {
    this.container.style.display = 'none';
  }

  setTacticalMode(enabled: boolean): void {
    if (enabled) {
      this.tacticalOverlay.style.display = 'block';
      this.container.style.display = 'none'; // Hide corner minimap when tactical is open
      this.resizeTacticalCanvas();
    } else {
      this.tacticalOverlay.style.display = 'none';
      this.container.style.display = 'block';
    }
  }

  isTacticalOverlayVisible(): boolean {
    return this.tacticalOverlay.style.display !== 'none';
  }

  /**
   * Update and render both minimap and tactical overlay.
   */
  update(
    playerTitan: TitanEntity,
    enemyTitan: TitanEntity,
    playerSquads: Squad[],
    enemySquads: Squad[],
    leftNexus: LaneNexus,
    rightNexus: LaneNexus,
    playerBase: Base,
    enemyBase: Base,
    selectedIds: Set<number>,
  ): void {
    // Always render corner minimap (unless tactical overlay is open)
    if (this.container.style.display !== 'none') {
      this.renderMap(
        this.ctx,
        this.canvas.width,
        this.canvas.height,
        playerTitan,
        enemyTitan,
        playerSquads,
        enemySquads,
        leftNexus,
        rightNexus,
        playerBase,
        enemyBase,
        selectedIds,
        false,
      );
    }

    // Render tactical overlay when active
    if (this.tacticalOverlay.style.display !== 'none') {
      this.renderMap(
        this.tacticalCtx,
        this.tacticalCanvas.width,
        this.tacticalCanvas.height,
        playerTitan,
        enemyTitan,
        playerSquads,
        enemySquads,
        leftNexus,
        rightNexus,
        playerBase,
        enemyBase,
        selectedIds,
        true,
      );
    }
  }

  /**
   * Convert world coordinates to map pixel coordinates.
   * World: x in [-mapSize/2, mapSize/2], z in [-mapSize/2, mapSize/2]
   * Map: (0,0) top-left, (width, height) bottom-right
   * Z axis: negative = player (bottom), positive = enemy (top)
   * So we flip Z: world z=-500 maps to pixel bottom, z=+500 maps to pixel top
   */
  private worldToMap(
    worldX: number,
    worldZ: number,
    mapWidth: number,
    mapHeight: number,
  ): { x: number; y: number } {
    const halfMap = this.mapSize / 2;
    const x = ((worldX + halfMap) / this.mapSize) * mapWidth;
    // Flip Z so player base (negative Z) is at bottom
    const y = ((-worldZ + halfMap) / this.mapSize) * mapHeight;
    return { x, y };
  }

  private renderMap(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    playerTitan: TitanEntity,
    enemyTitan: TitanEntity,
    playerSquads: Squad[],
    enemySquads: Squad[],
    leftNexus: LaneNexus,
    rightNexus: LaneNexus,
    playerBase: Base,
    enemyBase: Base,
    selectedIds: Set<number>,
    isLargeView: boolean,
  ): void {
    // Clear
    ctx.fillStyle = 'rgba(10, 15, 10, 0.95)';
    ctx.fillRect(0, 0, width, height);

    // Draw lane paths
    this.drawLanes(ctx, width, height, isLargeView);

    // Draw bases
    this.drawBase(ctx, width, height, playerBase, '#2244AA', isLargeView);
    this.drawBase(ctx, width, height, enemyBase, '#AA2222', isLargeView);

    // Draw nexuses
    this.drawNexus(ctx, width, height, leftNexus, isLargeView);
    this.drawNexus(ctx, width, height, rightNexus, isLargeView);

    // Draw squads
    for (const squad of enemySquads) {
      if (!squad.isAlive()) continue;
      this.drawSquad(ctx, width, height, squad, false, selectedIds, isLargeView);
    }
    for (const squad of playerSquads) {
      if (!squad.isAlive()) continue;
      this.drawSquad(ctx, width, height, squad, true, selectedIds, isLargeView);
    }

    // Draw Titans
    this.drawTitan(ctx, width, height, playerTitan, '#4488FF', isLargeView);
    if (enemyTitan.isAlive()) {
      this.drawTitan(ctx, width, height, enemyTitan, '#FF3333', isLargeView);
    }
  }

  private drawLanes(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    isLargeView: boolean,
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = '#556655';
    ctx.lineWidth = isLargeView ? 2 : 1;

    // Left lane
    const leftTop = this.worldToMap(LEFT_LANE_X, ENEMY_BASE_Z, width, height);
    const leftBottom = this.worldToMap(LEFT_LANE_X, PLAYER_BASE_Z, width, height);

    // Lane width markers
    const leftLaneLeftTop = this.worldToMap(LEFT_LANE_X - LANE_HALF_WIDTH, ENEMY_BASE_Z, width, height);
    const leftLaneLeftBottom = this.worldToMap(LEFT_LANE_X - LANE_HALF_WIDTH, PLAYER_BASE_Z, width, height);
    const leftLaneRightTop = this.worldToMap(LEFT_LANE_X + LANE_HALF_WIDTH, ENEMY_BASE_Z, width, height);
    const leftLaneRightBottom = this.worldToMap(LEFT_LANE_X + LANE_HALF_WIDTH, PLAYER_BASE_Z, width, height);

    ctx.fillStyle = 'rgba(40, 50, 40, 0.4)';
    ctx.beginPath();
    ctx.moveTo(leftLaneLeftTop.x, leftLaneLeftTop.y);
    ctx.lineTo(leftLaneRightTop.x, leftLaneRightTop.y);
    ctx.lineTo(leftLaneRightBottom.x, leftLaneRightBottom.y);
    ctx.lineTo(leftLaneLeftBottom.x, leftLaneLeftBottom.y);
    ctx.closePath();
    ctx.fill();

    // Center line
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.moveTo(leftTop.x, leftTop.y);
    ctx.lineTo(leftBottom.x, leftBottom.y);
    ctx.stroke();

    // Right lane
    const rightTop = this.worldToMap(RIGHT_LANE_X, ENEMY_BASE_Z, width, height);
    const rightBottom = this.worldToMap(RIGHT_LANE_X, PLAYER_BASE_Z, width, height);

    const rightLaneLeftTop = this.worldToMap(RIGHT_LANE_X - LANE_HALF_WIDTH, ENEMY_BASE_Z, width, height);
    const rightLaneLeftBottom = this.worldToMap(RIGHT_LANE_X - LANE_HALF_WIDTH, PLAYER_BASE_Z, width, height);
    const rightLaneRightTop = this.worldToMap(RIGHT_LANE_X + LANE_HALF_WIDTH, ENEMY_BASE_Z, width, height);
    const rightLaneRightBottom = this.worldToMap(RIGHT_LANE_X + LANE_HALF_WIDTH, PLAYER_BASE_Z, width, height);

    ctx.globalAlpha = 0.2;
    ctx.fillStyle = 'rgba(40, 50, 40, 0.4)';
    ctx.beginPath();
    ctx.moveTo(rightLaneLeftTop.x, rightLaneLeftTop.y);
    ctx.lineTo(rightLaneRightTop.x, rightLaneRightTop.y);
    ctx.lineTo(rightLaneRightBottom.x, rightLaneRightBottom.y);
    ctx.lineTo(rightLaneLeftBottom.x, rightLaneLeftBottom.y);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.moveTo(rightTop.x, rightTop.y);
    ctx.lineTo(rightBottom.x, rightBottom.y);
    ctx.stroke();

    ctx.restore();
  }

  private drawBase(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    base: Base,
    color: string,
    isLargeView: boolean,
  ): void {
    const pos = base.getPosition();
    const { x, y } = this.worldToMap(pos.x, pos.z, width, height);
    const size = isLargeView ? 14 : 6;

    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = base.isAlive() ? 0.8 : 0.3;
    ctx.fillRect(x - size / 2, y - size / 2, size, size);

    // Border
    ctx.strokeStyle = color;
    ctx.lineWidth = isLargeView ? 2 : 1;
    ctx.globalAlpha = 1;
    ctx.strokeRect(x - size / 2, y - size / 2, size, size);

    // Health bar below base
    if (base.isAlive() && isLargeView) {
      const barW = 20;
      const barH = 3;
      const hpRatio = base.getHealth() / base.getMaxHealth();
      ctx.fillStyle = '#333333';
      ctx.fillRect(x - barW / 2, y + size / 2 + 2, barW, barH);
      ctx.fillStyle = hpRatio > 0.5 ? '#44FF44' : hpRatio > 0.25 ? '#FFAA00' : '#FF3333';
      ctx.fillRect(x - barW / 2, y + size / 2 + 2, barW * hpRatio, barH);
    }

    ctx.restore();
  }

  private drawNexus(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    nexus: LaneNexus,
    isLargeView: boolean,
  ): void {
    const pos = nexus.getPosition();
    const { x, y } = this.worldToMap(pos.x, pos.z, width, height);
    const size = isLargeView ? 8 : 4;

    const owner = nexus.getOwner();
    let color: string;
    if (owner === 'player') {
      color = '#4488FF';
    } else if (owner === 'enemy') {
      color = '#FF3333';
    } else {
      color = '#888888';
    }

    // Draw diamond
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = nexus.isContested() ? 0.5 + 0.3 * Math.sin(Date.now() * 0.005) : 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size, y);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = isLargeView ? 2 : 1;
    ctx.globalAlpha = 1;
    ctx.stroke();

    // Label in tactical view
    if (isLargeView) {
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.7;
      ctx.font = '10px Courier New';
      ctx.textAlign = 'center';
      ctx.fillText(nexus.getLaneId().toUpperCase(), x, y - size - 4);
    }

    ctx.restore();
  }

  private drawSquad(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    squad: Squad,
    isPlayer: boolean,
    selectedIds: Set<number>,
    isLargeView: boolean,
  ): void {
    const pos = squad.getPosition();
    const { x, y } = this.worldToMap(pos.x, pos.z, width, height);
    const isSelected = selectedIds.has(squad.getId());

    // Size based on unit type
    let dotSize: number;
    const unitType = squad.getUnitType();
    if (isLargeView) {
      switch (unitType) {
        case UnitType.INFANTRY: dotSize = 4; break;
        case UnitType.HEAVY_INFANTRY: dotSize = 5; break;
        case UnitType.ARMOR: dotSize = 6; break;
        case UnitType.ARTILLERY: dotSize = 5; break;
        default: dotSize = 4;
      }
    } else {
      dotSize = 2;
    }

    const baseColor = isPlayer ? '#4488FF' : '#FF3333';

    ctx.save();

    // Selection ring (green glow)
    if (isSelected) {
      ctx.beginPath();
      ctx.arc(x, y, dotSize + 3, 0, Math.PI * 2);
      ctx.strokeStyle = '#44FF44';
      ctx.lineWidth = isLargeView ? 2 : 1;
      ctx.globalAlpha = 0.7 + 0.3 * Math.sin(Date.now() * 0.004);
      ctx.stroke();
    }

    // Squad dot
    ctx.beginPath();
    ctx.arc(x, y, dotSize, 0, Math.PI * 2);
    ctx.fillStyle = baseColor;
    ctx.globalAlpha = 0.9;
    ctx.fill();

    // Order indicator in tactical view (small colored mark)
    if (isLargeView && isPlayer) {
      const order = squad.getOrder();
      let orderColor: string;
      switch (order) {
        case OrderType.SCOUT: orderColor = '#FFCC00'; break;
        case OrderType.ATTACK: orderColor = '#FF3333'; break;
        case OrderType.DEFEND: orderColor = '#4488FF'; break;
        case OrderType.RETREAT: orderColor = '#FFFFFF'; break;
        default: orderColor = '#FF3333';
      }

      ctx.fillStyle = orderColor;
      ctx.globalAlpha = 0.8;
      ctx.fillRect(x + dotSize + 1, y - 2, 3, 3);
    }

    // Unit type indicator in tactical view
    if (isLargeView) {
      let typeChar: string;
      switch (unitType) {
        case UnitType.INFANTRY: typeChar = 'I'; break;
        case UnitType.HEAVY_INFANTRY: typeChar = 'H'; break;
        case UnitType.ARMOR: typeChar = 'A'; break;
        case UnitType.ARTILLERY: typeChar = 'R'; break;
        default: typeChar = '?';
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = 0.6;
      ctx.font = '8px Courier New';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(typeChar, x, y);
    }

    ctx.restore();
  }

  private drawTitan(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    titan: TitanEntity,
    color: string,
    isLargeView: boolean,
  ): void {
    if (!titan.isAlive()) return;

    const pos = titan.getPosition();
    const { x, y } = this.worldToMap(pos.x, pos.z, width, height);
    const size = isLargeView ? 10 : 5;
    const heading = titan.getHeading();

    ctx.save();

    // Draw triangle pointing in heading direction
    ctx.translate(x, y);
    // heading is yaw angle; on minimap, 0 = up (negative Z = down on screen)
    // We need to rotate so that heading=0 points up on the map
    ctx.rotate(-heading + Math.PI);

    ctx.beginPath();
    ctx.moveTo(0, -size);           // Tip (forward)
    ctx.lineTo(-size * 0.7, size * 0.5);  // Bottom-left
    ctx.lineTo(size * 0.7, size * 0.5);   // Bottom-right
    ctx.closePath();

    ctx.fillStyle = color;
    ctx.globalAlpha = 0.9;
    ctx.fill();

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = isLargeView ? 2 : 1;
    ctx.globalAlpha = 0.6;
    ctx.stroke();

    ctx.restore();

    // Health bar in tactical view
    if (isLargeView) {
      const barW = 24;
      const barH = 3;
      const hullRatio = titan.getHullHealthRatio();
      ctx.save();
      ctx.fillStyle = '#333333';
      ctx.fillRect(x - barW / 2, y + size + 3, barW, barH);
      ctx.fillStyle = hullRatio > 0.5 ? '#44FF44' : hullRatio > 0.25 ? '#FFAA00' : '#FF3333';
      ctx.fillRect(x - barW / 2, y + size + 3, barW * hullRatio, barH);
      ctx.restore();
    }
  }

  dispose(): void {
    if (this.container.parentElement) {
      this.container.parentElement.removeChild(this.container);
    }
    if (this.tacticalOverlay.parentElement) {
      this.tacticalOverlay.parentElement.removeChild(this.tacticalOverlay);
    }
  }
}
