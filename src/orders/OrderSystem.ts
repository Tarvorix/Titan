import { OrderType } from '@/types/index';
import { Squad } from '@/units/Squad';

/**
 * Order behavior modifiers applied to squads based on their current order.
 */
export interface OrderModifiers {
  moveSpeedMultiplier: number;
  engagementRangeMultiplier: number;
  shouldEngage: boolean;      // whether to actively seek combat
  shouldAdvance: boolean;     // whether to move toward objectives
  shouldRetreat: boolean;     // whether to move back toward own base
  moraleRegenMultiplier: number;
}

const ORDER_MODIFIERS: Record<OrderType, OrderModifiers> = {
  [OrderType.SCOUT]: {
    moveSpeedMultiplier: 1.5,
    engagementRangeMultiplier: 0.5,
    shouldEngage: false,
    shouldAdvance: true,
    shouldRetreat: false,
    moraleRegenMultiplier: 1.0,
  },
  [OrderType.ATTACK]: {
    moveSpeedMultiplier: 1.0,
    engagementRangeMultiplier: 1.5,
    shouldEngage: true,
    shouldAdvance: true,
    shouldRetreat: false,
    moraleRegenMultiplier: 1.0,
  },
  [OrderType.DEFEND]: {
    moveSpeedMultiplier: 0.0,
    engagementRangeMultiplier: 2.0,
    shouldEngage: true,
    shouldAdvance: false,
    shouldRetreat: false,
    moraleRegenMultiplier: 1.5,
  },
  [OrderType.RETREAT]: {
    moveSpeedMultiplier: 1.3,
    engagementRangeMultiplier: 0.3,
    shouldEngage: false,
    shouldAdvance: false,
    shouldRetreat: true,
    moraleRegenMultiplier: 2.0,
  },
};

/**
 * Manages order issuance for squads. Issues orders and provides
 * modifier lookups for Squad AI behavior.
 */
export class OrderSystem {
  /**
   * Issue an order to a set of squads by ID.
   */
  issueOrder(squads: Squad[], order: OrderType): void {
    for (const squad of squads) {
      if (squad.isAlive()) {
        squad.setOrder(order);
      }
    }
  }

  /**
   * Issue an order to squads by their IDs, looking them up from a squad list.
   */
  issueOrderByIds(allSquads: Squad[], squadIds: number[], order: OrderType): void {
    const idSet = new Set(squadIds);
    for (const squad of allSquads) {
      if (idSet.has(squad.getId()) && squad.isAlive()) {
        squad.setOrder(order);
      }
    }
  }

  /**
   * Get the behavior modifiers for a given order type.
   */
  static getModifiers(order: OrderType): OrderModifiers {
    return ORDER_MODIFIERS[order];
  }
}
