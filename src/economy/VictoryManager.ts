import { Faction } from '@/factions/Faction';
import {
  VictoryCondition,
  VP_TO_WIN,
  VP_PER_NEXUS_RATE,
  NEXUS_CONTROL_DURATION,
  ControlPointOwner,
} from '@/types/index';

export interface VictoryState {
  playerVP: number;
  enemyVP: number;
  nexusControlTimer: number;
  nexusControlFaction: Faction | null;
  playerBaseAlive: boolean;
  enemyBaseAlive: boolean;
  gameOver: boolean;
  winner: Faction | null;
  winCondition: VictoryCondition | null;
}

export class VictoryManager {
  private playerVP = 0;
  private enemyVP = 0;

  // Tracks how long one faction has held BOTH nexus points continuously
  private nexusControlTimer = 0;
  private nexusControlFaction: Faction | null = null;

  private playerBaseAlive = true;
  private enemyBaseAlive = true;

  private gameOver = false;
  private winner: Faction | null = null;
  private winCondition: VictoryCondition | null = null;

  update(
    deltaTime: number,
    leftNexusOwner: ControlPointOwner,
    rightNexusOwner: ControlPointOwner,
    playerBaseHP: number,
    enemyBaseHP: number,
  ): void {
    if (this.gameOver) return;

    // --- Victory Condition 1: Base Destroyed ---
    if (playerBaseHP <= 0) {
      this.playerBaseAlive = false;
      this.setWinner(Faction.ENEMY, 'base_destroyed');
      return;
    }
    if (enemyBaseHP <= 0) {
      this.enemyBaseAlive = false;
      this.setWinner(Faction.PLAYER, 'base_destroyed');
      return;
    }

    // --- Victory Condition 3: Victory Points ---
    // Count nexus ownership for VP generation
    let playerNexusCount = 0;
    let enemyNexusCount = 0;

    if (leftNexusOwner === 'player') playerNexusCount++;
    if (rightNexusOwner === 'player') playerNexusCount++;
    if (leftNexusOwner === 'enemy') enemyNexusCount++;
    if (rightNexusOwner === 'enemy') enemyNexusCount++;

    this.playerVP += playerNexusCount * VP_PER_NEXUS_RATE * deltaTime;
    this.enemyVP += enemyNexusCount * VP_PER_NEXUS_RATE * deltaTime;

    if (this.playerVP >= VP_TO_WIN) {
      this.setWinner(Faction.PLAYER, 'victory_points');
      return;
    }
    if (this.enemyVP >= VP_TO_WIN) {
      this.setWinner(Faction.ENEMY, 'victory_points');
      return;
    }

    // --- Victory Condition 2: Nexus Control (hold BOTH for duration) ---
    const playerHoldsBoth = leftNexusOwner === 'player' && rightNexusOwner === 'player';
    const enemyHoldsBoth = leftNexusOwner === 'enemy' && rightNexusOwner === 'enemy';

    if (playerHoldsBoth) {
      if (this.nexusControlFaction === Faction.PLAYER) {
        this.nexusControlTimer += deltaTime;
      } else {
        this.nexusControlFaction = Faction.PLAYER;
        this.nexusControlTimer = deltaTime;
      }
    } else if (enemyHoldsBoth) {
      if (this.nexusControlFaction === Faction.ENEMY) {
        this.nexusControlTimer += deltaTime;
      } else {
        this.nexusControlFaction = Faction.ENEMY;
        this.nexusControlTimer = deltaTime;
      }
    } else {
      // Neither holds both — reset timer
      this.nexusControlFaction = null;
      this.nexusControlTimer = 0;
    }

    if (this.nexusControlTimer >= NEXUS_CONTROL_DURATION && this.nexusControlFaction) {
      this.setWinner(this.nexusControlFaction, 'nexus_control');
      return;
    }
  }

  private setWinner(faction: Faction, condition: VictoryCondition): void {
    this.gameOver = true;
    this.winner = faction;
    this.winCondition = condition;
  }

  getState(): VictoryState {
    return {
      playerVP: Math.floor(this.playerVP),
      enemyVP: Math.floor(this.enemyVP),
      nexusControlTimer: this.nexusControlTimer,
      nexusControlFaction: this.nexusControlFaction,
      playerBaseAlive: this.playerBaseAlive,
      enemyBaseAlive: this.enemyBaseAlive,
      gameOver: this.gameOver,
      winner: this.winner,
      winCondition: this.winCondition,
    };
  }

  isGameOver(): boolean {
    return this.gameOver;
  }

  getWinner(): Faction | null {
    return this.winner;
  }

  getWinCondition(): VictoryCondition | null {
    return this.winCondition;
  }

  getPlayerVP(): number {
    return Math.floor(this.playerVP);
  }

  getEnemyVP(): number {
    return Math.floor(this.enemyVP);
  }

  getNexusControlTimer(): number {
    return this.nexusControlTimer;
  }

  getNexusControlFaction(): Faction | null {
    return this.nexusControlFaction;
  }

  /** Get number of nexus points held by a faction based on owner strings */
  static countNexus(leftOwner: ControlPointOwner, rightOwner: ControlPointOwner, faction: Faction): number {
    const target = faction === Faction.PLAYER ? 'player' : 'enemy';
    let count = 0;
    if (leftOwner === target) count++;
    if (rightOwner === target) count++;
    return count;
  }
}
