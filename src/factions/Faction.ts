export enum Faction {
  PLAYER = 'player',
  ENEMY = 'enemy',
}

// Returns true if factions are hostile to each other
export function isHostile(a: Faction, b: Faction): boolean {
  return a !== b;
}

// Faction visual config
export interface FactionColors {
  primary: number;      // soldier mesh color
  indicator: number;    // overhead diamond color
  healthBar: number;    // health bar fill color
  flash: number;        // muzzle flash emissive color
}

export const FACTION_COLORS: Record<Faction, FactionColors> = {
  [Faction.PLAYER]: {
    primary: 0x2244AA,
    indicator: 0x4488FF,
    healthBar: 0x4488FF,
    flash: 0x4488FF,
  },
  [Faction.ENEMY]: {
    primary: 0x8B7355,
    indicator: 0xFF3333,
    healthBar: 0xFF3333,
    flash: 0xFFFF44,
  },
};
