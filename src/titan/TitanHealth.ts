import { TitanShield } from '@/titan/TitanShield';
import { HOLD_DAMAGE_REDUCTION, HOLD_SHIELD_REGEN_MULTIPLIER } from '@/types/index';

export class TitanHealth {
  private shield: TitanShield;
  private hullHealth: number;
  private readonly maxHullHealth = 10000;

  // Hold ability integration
  private holdActive = false;

  constructor(titanShield: TitanShield) {
    this.shield = titanShield;
    this.hullHealth = this.maxHullHealth;
  }

  setHoldActive(active: boolean): void {
    this.holdActive = active;
  }

  takeDamage(amount: number): void {
    // Hold reduces all incoming damage by 50%
    let effectiveAmount = amount;
    if (this.holdActive) {
      effectiveAmount *= HOLD_DAMAGE_REDUCTION;
    }

    if (this.shield.isActive()) {
      // Shield absorbs damage, overflow goes to hull
      const overflow = this.shield.takeDamage(effectiveAmount);
      if (overflow > 0) {
        this.hullHealth = Math.max(0, this.hullHealth - overflow);
      }
    } else {
      // No shield - direct hull damage
      this.hullHealth = Math.max(0, this.hullHealth - effectiveAmount);
    }
  }

  getHullHealth(): number {
    return this.hullHealth;
  }

  getMaxHullHealth(): number {
    return this.maxHullHealth;
  }

  getHullHealthRatio(): number {
    return this.hullHealth / this.maxHullHealth;
  }

  getShieldHealthRatio(): number {
    return this.shield.getHealthRatio();
  }

  isShieldActive(): boolean {
    return this.shield.isActive();
  }

  regenShield(amount: number): void {
    // Hold multiplies shield regen rate by 5
    let effectiveAmount = amount;
    if (this.holdActive) {
      effectiveAmount *= HOLD_SHIELD_REGEN_MULTIPLIER;
    }
    this.shield.regenShield(effectiveAmount);
  }

  isAlive(): boolean {
    return this.hullHealth > 0;
  }
}
