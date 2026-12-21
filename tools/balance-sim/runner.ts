import { advanceSimulation } from '../../src/core/ai.ts';
import { applyBattleAction, createBattle, factionOf } from '../../src/core/battle.ts';
import type { ComboId } from '../../src/core/strategy-combos.ts';
import type { ActiveCardId, BattleEvent, MapId, TopologySpec } from '../../src/core/types.ts';
import type { DailyBuffId } from '../../src/core/daily-buffs.ts';
import { BOT_CONFIGS, chooseBotAction, type BotKind } from './bots.ts';
import { checkBattleInvariants, type InvariantViolation } from './invariants.ts';
import { createRng, deriveSeed } from './rng.ts';

export const EARLY_DEATH_MS = 60_000;
export const DEFAULT_MAX_MS = 240_000;

export interface SimJob {
  jobId: string;
  mapId: MapId;
  topology: TopologySpec;
  seed: number;
  bot: BotKind;
  loadout: ActiveCardId[];
  playerBuffs?: Partial<Record<DailyBuffId, number>>;
  maxMs?: number;
  verifyInvariants?: boolean;
}

export interface SimOutcome {
  jobId: string;
  seed: number;
  bot: BotKind;
  won: boolean;
  lost: boolean;
  timeout: boolean;
  earlyDeath: boolean;
  durationMs: number;
  turns: number;
  loadout: ActiveCardId[];
  cardCasts: Partial<Record<ActiveCardId, number>>;
  comboTriggers: Partial<Record<ComboId, number>>;
  invariantViolation?: InvariantViolation;
  error?: string;
}

export function runSingleBattle(job: SimJob): SimOutcome {
  const maxMs = job.maxMs ?? DEFAULT_MAX_MS;
  const botCfg = BOT_CONFIGS[job.bot];
  const rng = createRng(deriveSeed(job.seed, job.bot.length * 131, job.loadout.length * 17));
  const comboTriggers: Partial<Record<ComboId, number>> = {};

  const recordCombos = (events: readonly BattleEvent[]) => {
    for (const e of events) {
      if (e.combo) {
        comboTriggers[e.combo] = (comboTriggers[e.combo] ?? 0) + 1;
      }
    }
  };

  try {
    const b = createBattle(job.mapId, {
      id: job.jobId,
      topology: job.topology,
      strategyLoadout: job.loadout,
      ...(job.playerBuffs ? { playerBuffs: job.playerBuffs } : {}),
    });

    let prevGameMs = 0;
    let turns = 0;
    let nextBotAt = botCfg.firstAtMs;

    if (job.verifyInvariants) {
      const v = checkBattleInvariants(b, prevGameMs);
      if (v) {
        return {
          jobId: job.jobId,
          seed: job.seed,
          bot: job.bot,
          won: false,
          lost: false,
          timeout: false,
          earlyDeath: false,
          durationMs: b.gameMs,
          turns,
          loadout: job.loadout,
          cardCasts: b.maneuverUses ?? {},
          comboTriggers,
          invariantViolation: v,
        };
      }
    }

    while (b.status === 'running' && b.gameMs < maxMs) {
      const targetMs = Math.min(nextBotAt, maxMs);
      prevGameMs = b.gameMs;
      const simEvents = advanceSimulation(b, targetMs);
      recordCombos(simEvents);

      if (job.verifyInvariants) {
        const v = checkBattleInvariants(b, prevGameMs, simEvents);
        if (v) {
          return {
            jobId: job.jobId,
            seed: job.seed,
            bot: job.bot,
            won: false,
            lost: false,
            timeout: false,
            earlyDeath: false,
            durationMs: b.gameMs,
            turns,
            loadout: job.loadout,
            cardCasts: b.maneuverUses ?? {},
            comboTriggers,
            invariantViolation: v,
          };
        }
      }

      if (b.status !== 'running' || b.gameMs >= maxMs) break;

      turns++;
      for (let step = 0; step < botCfg.maxActionsPerTick && b.status === 'running'; step++) {
        const action = chooseBotAction(job.bot, b, rng);
        if (!action) break;
        const res = applyBattleAction(b, action);
        if (!res.ok) break;
        recordCombos(res.events);
        if (job.verifyInvariants) {
          const v = checkBattleInvariants(b, b.gameMs, res.events);
          if (v) {
            return {
              jobId: job.jobId,
              seed: job.seed,
              bot: job.bot,
              won: false,
              lost: false,
              timeout: false,
              earlyDeath: false,
              durationMs: b.gameMs,
              turns,
              loadout: job.loadout,
              cardCasts: b.maneuverUses ?? {},
              comboTriggers,
              invariantViolation: v,
            };
          }
        }
        // Only continue chaining in the same tick if we just cast a card (combo setup)
        if (action.kind !== 'card') break;
      }

      nextBotAt += botCfg.intervalMs;
    }

    const won = b.result?.independentWinner === 'P';
    const timeout = !b.result;
    const lost = !won && !timeout;
    const earlyDeath = lost && b.gameMs <= EARLY_DEATH_MS;

    return {
      jobId: job.jobId,
      seed: job.seed,
      bot: job.bot,
      won,
      lost,
      timeout,
      earlyDeath,
      durationMs: b.gameMs,
      turns,
      loadout: job.loadout,
      cardCasts: { ...(b.maneuverUses ?? {}) },
      comboTriggers,
    };
  } catch (err) {
    return {
      jobId: job.jobId,
      seed: job.seed,
      bot: job.bot,
      won: false,
      lost: false,
      timeout: false,
      earlyDeath: false,
      durationMs: 0,
      turns: 0,
      loadout: job.loadout,
      cardCasts: {},
      comboTriggers,
      error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
    };
  }
}
