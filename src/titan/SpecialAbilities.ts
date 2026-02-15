import {
  HOLD_DURATION,
  HOLD_COOLDOWN,
  OVERCHARGE_DURATION,
  OVERCHARGE_COOLDOWN,
} from '@/types/index';

/**
 * Manages special ability state for Titans.
 * Player Warlord: Hold (V) and Overcharge (B)
 * Enemy Psi-Titan: Aura of Dread and Aura of Courage
 */
export class SpecialAbilities {
  // Hold ability state (player Warlord - shield boost + damage reduction)
  private holdActive = false;
  private holdTimer = 0;
  private holdCooldownTimer = 0;

  // Overcharge ability state (player Warlord - weapon overcharge)
  private overchargeActive = false;
  private overchargeTimer = 0;
  private overchargeCooldownTimer = 0;

  // AI aura states (enemy Psi-Titan)
  private dreadActive = false;
  private courageActive = false;

  update(deltaTime: number): void {
    // Update Hold ability
    if (this.holdActive) {
      this.holdTimer -= deltaTime;
      if (this.holdTimer <= 0) {
        this.holdActive = false;
        this.holdTimer = 0;
        this.holdCooldownTimer = HOLD_COOLDOWN;
      }
    } else if (this.holdCooldownTimer > 0) {
      this.holdCooldownTimer = Math.max(0, this.holdCooldownTimer - deltaTime);
    }

    // Update Overcharge ability
    if (this.overchargeActive) {
      this.overchargeTimer -= deltaTime;
      if (this.overchargeTimer <= 0) {
        this.overchargeActive = false;
        this.overchargeTimer = 0;
        this.overchargeCooldownTimer = OVERCHARGE_COOLDOWN;
      }
    } else if (this.overchargeCooldownTimer > 0) {
      this.overchargeCooldownTimer = Math.max(0, this.overchargeCooldownTimer - deltaTime);
    }
  }

  activateHold(): boolean {
    if (this.holdActive || this.holdCooldownTimer > 0) return false;
    this.holdActive = true;
    this.holdTimer = HOLD_DURATION;
    return true;
  }

  activateOvercharge(): boolean {
    if (this.overchargeActive || this.overchargeCooldownTimer > 0) return false;
    this.overchargeActive = true;
    this.overchargeTimer = OVERCHARGE_DURATION;
    return true;
  }

  setDreadActive(active: boolean): void {
    this.dreadActive = active;
  }

  setCourageActive(active: boolean): void {
    this.courageActive = active;
  }

  isHoldActive(): boolean {
    return this.holdActive;
  }

  isOverchargeActive(): boolean {
    return this.overchargeActive;
  }

  isDreadActive(): boolean {
    return this.dreadActive;
  }

  isCourageActive(): boolean {
    return this.courageActive;
  }

  getHoldCooldownRatio(): number {
    if (this.holdActive) return 1;
    if (this.holdCooldownTimer <= 0) return 0;
    return this.holdCooldownTimer / HOLD_COOLDOWN;
  }

  getOverchargeCooldownRatio(): number {
    if (this.overchargeActive) return 1;
    if (this.overchargeCooldownTimer <= 0) return 0;
    return this.overchargeCooldownTimer / OVERCHARGE_COOLDOWN;
  }

  getHoldRemainingRatio(): number {
    if (!this.holdActive) return 0;
    return this.holdTimer / HOLD_DURATION;
  }

  getOverchargeRemainingRatio(): number {
    if (!this.overchargeActive) return 0;
    return this.overchargeTimer / OVERCHARGE_DURATION;
  }

  isHoldReady(): boolean {
    return !this.holdActive && this.holdCooldownTimer <= 0;
  }

  isOverchargeReady(): boolean {
    return !this.overchargeActive && this.overchargeCooldownTimer <= 0;
  }
}
