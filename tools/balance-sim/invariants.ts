import { campCapacity, mobilizeCapacity } from '../../src/core/config.ts';
import { factionOf } from '../../src/core/battle.ts';
import { asNumber, isFraction } from '../../src/core/fraction.ts';
import { armyPosition } from '../../src/core/geometry.ts';
import { validManeuverState } from '../../src/core/maneuvers.ts';
import { cooldownLeft, SELECTABLE_ACTIVE_IDS } from '../../src/core/tactics.ts';
import type { Battle, BattleEvent } from '../../src/core/types.ts';

export interface InvariantViolation {
  code: string;
  message: string;
  atMs: number;
  battleId: string;
}

function badNum(v: unknown): boolean {
  return typeof v !== 'number' || !Number.isFinite(v) || Number.isNaN(v);
}

/** Verifies numerical, cooldown, shield, garrison, army, and maneuver invariants at any tick. */
export function checkBattleInvariants(
  b: Battle,
  prevGameMs: number,
  tickEvents?: readonly BattleEvent[],
): InvariantViolation | null {
  const fail = (code: string, message: string): InvariantViolation => ({
    code,
    message,
    atMs: b.gameMs,
    battleId: b.id,
  });

  if (badNum(b.gameMs) || b.gameMs < 0 || b.gameMs < prevGameMs) {
    return fail('TIME_INVALID', `gameMs=${b.gameMs} prev=${prevGameMs}`);
  }

  for (const f of b.factions) {
    if (badNum(f.nextAiAtMs) || f.nextAiAtMs < 0) {
      return fail('AI_CLOCK_INVALID', `faction ${f.id} nextAiAtMs=${f.nextAiAtMs}`);
    }
    if (f.orders) {
      for (const id of SELECTABLE_ACTIVE_IDS) {
        const readyAt = f.orders.readyAt[id];
        if (badNum(readyAt) || readyAt < 0) {
          return fail('COOLDOWN_INVALID', `faction ${f.id} card ${id} readyAt=${readyAt}`);
        }
        const left = cooldownLeft(b, f, id);
        if (badNum(left) || left < 0) {
          return fail('COOLDOWN_NEG', `faction ${f.id} card ${id} cooldownLeft=${left}`);
        }
      }
    }
  }

  for (const c of b.camps) {
    if (badNum(c.garrison) || c.garrison < 0 || !Number.isInteger(c.garrison)) {
      return fail('GARRISON_INVALID', `camp ${c.id} garrison=${c.garrison}`);
    }
    if (c.tier !== 1 && c.tier !== 2 && c.tier !== 3) {
      return fail('TIER_INVALID', `camp ${c.id} tier=${String(c.tier)}`);
    }
    if (c.defenseCredit !== undefined && (badNum(c.defenseCredit) || c.defenseCredit < 0 || c.defenseCredit >= 10000)) {
      return fail('DEFENSE_CREDIT_INVALID', `camp ${c.id} defenseCredit=${c.defenseCredit}`);
    }
    if (!isFraction(c.credit) || asNumber(c.credit) < 0) {
      return fail('CREDIT_FRACTION_INVALID', `camp ${c.id} credit=${c.credit?.numerator}/${c.credit?.denominator}`);
    }
    for (const [field, val] of [
      ['rampartUntil', c.rampartUntil],
      ['recallUntil', c.recallUntil],
      ['feintUntil', c.feintUntil],
      ['mobilizeUntil', c.mobilizeUntil],
      ['surrenderUntil', c.surrenderUntil],
      ['barrageUntil', c.barrageUntil],
    ] as const) {
      if (val !== undefined && (badNum(val) || val < 0)) {
        return fail('TIMER_INVALID', `camp ${c.id} ${field}=${val}`);
      }
    }
    // Check garrison does not exceed generous upper bound (mobilizeCapacity + spoils/surrender bursts)
    const owner = factionOf(b, c.owner);
    const maxReasonable = mobilizeCapacity(campCapacity(c, owner, b)) + 40;
    if (c.garrison > maxReasonable) {
      return fail('GARRISON_OVERFLOW', `camp ${c.id} garrison=${c.garrison} > bound ${maxReasonable}`);
    }
  }

  for (const a of b.armies) {
    if (badNum(a.remainingCount) || a.remainingCount <= 0 || !Number.isInteger(a.remainingCount)) {
      return fail('ARMY_COUNT_INVALID', `army ${a.id} remainingCount=${a.remainingCount}`);
    }
    if (badNum(a.speed) || a.speed <= 0) {
      return fail('ARMY_SPEED_INVALID', `army ${a.id} speed=${a.speed}`);
    }
    if (badNum(a.arrivalAtMs) || a.arrivalAtMs < a.departedAtMs) {
      return fail('ARMY_ARRIVAL_INVALID', `army ${a.id} arrival=${a.arrivalAtMs} departed=${a.departedAtMs}`);
    }
    const owner = factionOf(b, a.faction);
    if (!owner || owner.eliminated) {
      return fail('ELIMINATED_ARMY_ALIVE', `army ${a.id} belongs to eliminated faction ${a.faction}`);
    }
    const pos = armyPosition(a, b.gameMs);
    if (badNum(pos.x) || badNum(pos.y)) {
      return fail('ARMY_POS_NAN', `army ${a.id} pos=(${pos.x},${pos.y})`);
    }
  }

  if (tickEvents) {
    if (tickEvents.length > 5000) {
      return fail('INFINITE_EVENT_BURST', `single tick emitted ${tickEvents.length} events`);
    }
    for (const e of tickEvents) {
      if (e.amount !== undefined && (badNum(e.amount) || (e.type !== 'garrison-change' && e.amount < 0))) {
        return fail('EVENT_AMOUNT_INVALID', `event ${e.type} amount=${e.amount}`);
      }
      if (e.defenderLoss !== undefined && (badNum(e.defenderLoss) || e.defenderLoss < 0)) {
        return fail('DEFENDER_LOSS_INVALID', `event ${e.type} defenderLoss=${e.defenderLoss}`);
      }
      if (e.rampartBlocked !== undefined && (badNum(e.rampartBlocked) || e.rampartBlocked < 0)) {
        return fail('SHIELD_BLOCKED_INVALID', `event ${e.type} rampartBlocked=${e.rampartBlocked}`);
      }
      if (e.cooldownRefundMs !== undefined && (badNum(e.cooldownRefundMs) || e.cooldownRefundMs < 0)) {
        return fail('REFUND_INVALID', `event ${e.type} cooldownRefundMs=${e.cooldownRefundMs}`);
      }
    }
  }

  if (!validManeuverState(b)) {
    return fail('MANEUVER_STATE_INVALID', 'validManeuverState(b) returned false');
  }

  return null;
}
