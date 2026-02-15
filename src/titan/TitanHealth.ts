import { TitanShield } from '@/titan/TitanShield';

export class TitanHealth {
  private shield: TitanShield;
  private hullHealth: number;
  private readonly maxHullHealth = 10000;

  constructor(titanShield: TitanShield) {
    this.shield = titanShield;
    this.hullHealth = this.maxHullHealth;
  }

  takeDamage(amount: number): void {
    if (this.shield.isActive()) {
      // Shield absorbs damage, overflow goes to hull
      const overflow = this.shield.takeDamage(amount);
      if (overflow > 0) {
        this.hullHealth = Math.max(0, this.hullHealth - overflow);
      }
    } else {
      // No shield - direct hull damage
      this.hullHealth = Math.max(0, this.hullHealth - amount);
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
    this.shield.regenShield(amount);
  }

  isAlive(): boolean {
    return this.hullHealth > 0;
  }
}
