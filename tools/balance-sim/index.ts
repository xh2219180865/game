import { writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';
import { DAILY_BUFF_IDS, MAX_DAILY_BUFF_STACKS, type DailyBuffId } from '../../src/core/daily-buffs.ts';
import { CARDS } from '../../src/core/progress.ts';
import { COMBO_RECIPES } from '../../src/core/strategy-combos.ts';
import { SELECTABLE_ACTIVE_IDS, TACTICS } from '../../src/core/tactics.ts';
import type { ActiveCardId } from '../../src/core/types.ts';
import type { BotKind } from './bots.ts';
import { createRng, deriveSeed, sampleWithoutReplacement } from './rng.ts';
import type { SimJob, SimOutcome } from './runner.ts';
import {
  ALL_SCENARIOS,
  CAMPAIGN_SCENARIOS,
  NEW_MAP_SCENARIOS,
  type ScenarioDef,
} from './scenarios.ts';
import {
  buildMarkdownReport,
  summarizeBot,
  type BoundarySummary,
  type ComboEvalRow,
  type MapBiasRow,
  type ReportPayload,
  type ScenarioRow,
  type StrategyEvalRow,
} from './report.ts';

const BOTS: readonly BotKind[] = ['randomBot', 'strategyBot', 'optimalBot'];
const STANDARD_4_LOADOUT: ActiveCardId[] = ['feint', 'barrage', 'march', 'supply'];

function parseArgs(argv: string[]) {
  let games = 1000;
  let workers = Math.max(1, availableParallelism());
  let outPath = 'BALANCE_REPORT.md';
  let seedBase = 20261221;
  let maxMs = 150_000;

  for (const arg of argv) {
    if (arg.startsWith('--games=')) games = Math.max(20, Number(arg.slice(8)) || 1000);
    else if (arg.startsWith('--workers=')) workers = Math.max(1, Number(arg.slice(10)) || workers);
    else if (arg.startsWith('--out=')) outPath = arg.slice(6);
    else if (arg.startsWith('--seed=')) seedBase = Number(arg.slice(7)) || seedBase;
    else if (arg.startsWith('--max-ms=')) maxMs = Math.max(60_000, Number(arg.slice(9)) || maxMs);
  }
  return { games, workers, outPath, seedBase, maxMs };
}

/** Persistent dynamic work-stealing pool so all CPU cores stay 100% utilized without tail stragglers. */
class SimWorkerPool {
  private workers: Worker[];
  constructor(count: number) {
    const workerUrl = new URL('./worker.ts', import.meta.url);
    this.workers = Array.from({ length: count }, () => new Worker(workerUrl));
  }

  async run(jobs: SimJob[], label: string): Promise<SimOutcome[]> {
    if (jobs.length === 0) return [];
    const results: SimOutcome[] = new Array(jobs.length);
    const batchSize = Math.max(4, Math.min(12, Math.ceil(jobs.length / (this.workers.length * 8))));
    let nextIdx = 0;
    let completed = 0;
    let nextLogAt = Math.max(100, Math.floor(jobs.length / 4));
    const tStart = performance.now();

    await new Promise<void>((resolveAll, rejectAll) => {
      let activeWorkers = 0;
      let failed = false;

      const dispatchNext = (w: Worker) => {
        if (failed || nextIdx >= jobs.length) {
          if (activeWorkers === 0 && !failed) resolveAll();
          return;
        }
        const start = nextIdx;
        const end = Math.min(jobs.length, start + batchSize);
        nextIdx = end;
        activeWorkers++;
        const batch = jobs.slice(start, end);

        const onMsg = (msg: { batchId: number; results: SimOutcome[] }) => {
          w.off('message', onMsg);
          w.off('error', onErr);
          for (let i = 0; i < msg.results.length; i++) {
            results[start + i] = msg.results[i]!;
          }
          completed += msg.results.length;
          activeWorkers--;
          if (completed >= nextLogAt || completed === jobs.length) {
            const sec = ((performance.now() - tStart) / 1000).toFixed(1);
            console.log(`  [${label}] ${completed}/${jobs.length} (${sec}s)`);
            nextLogAt += Math.max(100, Math.floor(jobs.length / 4));
          }
          dispatchNext(w);
        };
        const onErr = (err: Error) => {
          w.off('message', onMsg);
          w.off('error', onErr);
          if (!failed) {
            failed = true;
            rejectAll(err);
          }
        };
        w.on('message', onMsg);
        w.on('error', onErr);
        w.postMessage({ batchId: start, jobs: batch });
      };

      for (const w of this.workers) {
        if (nextIdx < jobs.length) dispatchNext(w);
      }
    });

    return results;
  }

  async close(): Promise<void> {
    await Promise.all(
      this.workers.map((w) => {
        w.postMessage({ shutdown: true });
        return w.terminate();
      }),
    );
  }
}

function buildScenarioJobs(
  scenarios: readonly ScenarioDef[],
  gamesPerBot: number,
  maxMs: number,
  tagPrefix: string,
): { jobs: SimJob[]; meta: { scenarioId: string; bot: BotKind; seedIdx: number }[] } {
  const jobs: SimJob[] = [];
  const meta: { scenarioId: string; bot: BotKind; seedIdx: number }[] = [];

  for (let g = 0; g < gamesPerBot; g++) {
    const sc = scenarios[g % scenarios.length]!;
    const localIdx = Math.floor(g / scenarios.length);
    const { mapId, topology, seed } = sc.build(localIdx);
    for (const bot of BOTS) {
      jobs.push({
        jobId: `${tagPrefix}:${sc.id}:${localIdx}:${bot}`,
        mapId,
        topology,
        seed,
        bot,
        loadout: STANDARD_4_LOADOUT,
        maxMs,
      });
      meta.push({ scenarioId: sc.id, bot, seedIdx: localIdx });
    }
  }
  return { jobs, meta };
}

function aggregateScenarios(
  scenarios: readonly ScenarioDef[],
  outcomes: readonly SimOutcome[],
  meta: readonly { scenarioId: string; bot: BotKind; seedIdx: number }[],
): ScenarioRow[] {
  const grouped = new Map<string, Record<BotKind, SimOutcome[]>>();
  for (const sc of scenarios) {
    grouped.set(sc.id, { randomBot: [], strategyBot: [], optimalBot: [] });
  }
  for (let i = 0; i < outcomes.length; i++) {
    const m = meta[i]!;
    grouped.get(m.scenarioId)![m.bot].push(outcomes[i]!);
  }

  return scenarios.map((sc) => {
    const rec = grouped.get(sc.id)!;
    const optOutcomes = rec.optimalBot;
    const unsolvableCount = optOutcomes.filter((o) => !o.won).length;
    return {
      scenarioId: sc.id,
      label: sc.label,
      category: sc.category,
      sides: sc.sides,
      byBot: {
        randomBot: summarizeBot(rec.randomBot),
        strategyBot: summarizeBot(rec.strategyBot),
        optimalBot: summarizeBot(rec.optimalBot),
      },
      unsolvableCount,
      totalSeeds: optOutcomes.length,
      unsolvableRate: optOutcomes.length ? unsolvableCount / optOutcomes.length : 0,
    };
  });
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const t0 = performance.now();

  console.log(
    `[balance-sim] Starting simulation: gamesPerCondition=${opts.games}, workers=${opts.workers}, maxMs=${opts.maxMs}, seed=${opts.seedBase}`,
  );

  const pool = new SimWorkerPool(opts.workers);

  try {
    // ==========================================================================
    // Suite 1: Unified Difficulty Curve (8 Pools + 3 Campaigns + 7 New Maps)
    // Each Bot runs >= opts.games (1,000) fixed-seed games across all 18 scenarios
    // ==========================================================================
    const s1 = buildScenarioJobs(ALL_SCENARIOS, opts.games, opts.maxMs, 's1');
    console.log(`[balance-sim] Suite 1 (All Levels & 7 New Maps × 3 Bots): ${s1.jobs.length} battles...`);
    const s1Out = await pool.run(s1.jobs, 'Suite1-Diff');
    const s1Rows = aggregateScenarios(ALL_SCENARIOS, s1Out, s1.meta);
    const poolRows = s1Rows.filter((r) => r.category === 'pool');
    const campaignRows = s1Rows.filter((r) => r.category === 'campaign');
    const newMapRows = s1Rows.filter((r) => r.category === 'new-map');

    // ==========================================================================
    // Suite 2: Single Strategy Power + New Map Bias
    // 1,000 baseline (0 cards) + 1,500 random 4-card games on 7 New Maps + 3 Campaigns
    // ==========================================================================
    const mapEvalScenarios = [...NEW_MAP_SCENARIOS, ...CAMPAIGN_SCENARIOS];
    const baseJobs: SimJob[] = [];
    for (let i = 0; i < opts.games; i++) {
      const sc = mapEvalScenarios[i % mapEvalScenarios.length]!;
      const localIdx = Math.floor(i / mapEvalScenarios.length);
      const { mapId, topology, seed } = sc.build(localIdx + 500);
      baseJobs.push({
        jobId: `s2base:${sc.id}:${localIdx}`,
        mapId,
        topology,
        seed,
        bot: 'strategyBot',
        loadout: [],
        maxMs: opts.maxMs,
      });
    }

    const stratGames = Math.max(opts.games, Math.round(opts.games * 1.5));
    const stratJobs: SimJob[] = [];
    const stratScenarioIds: string[] = [];
    for (let i = 0; i < stratGames; i++) {
      const sc = mapEvalScenarios[i % mapEvalScenarios.length]!;
      const localIdx = Math.floor(i / mapEvalScenarios.length);
      const { mapId, topology, seed } = sc.build(localIdx + 1000);
      const rng = createRng(deriveSeed(opts.seedBase, 202, i));
      const loadout = sampleWithoutReplacement(rng, SELECTABLE_ACTIVE_IDS, 4);
      stratJobs.push({
        jobId: `s2card:${sc.id}:${localIdx}`,
        mapId,
        topology,
        seed,
        bot: 'strategyBot',
        loadout,
        maxMs: opts.maxMs,
      });
      stratScenarioIds.push(sc.id);
    }

    console.log(`[balance-sim] Suite 2A (0-Card Baseline): ${baseJobs.length} battles...`);
    const baseOut = await pool.run(baseJobs, 'Suite2A-Base');
    console.log(`[balance-sim] Suite 2B (Strategy Power & Map Bias): ${stratJobs.length} battles...`);
    const stratOut = await pool.run(stratJobs, 'Suite2B-Strat');

    const baselineNoCardWinRate = baseOut.filter((o) => o.won).length / Math.max(1, baseOut.length);

    const strategyRows: StrategyEvalRow[] = SELECTABLE_ACTIVE_IDS.map((cardId) => {
      let eqGames = 0;
      let eqWins = 0;
      let absGames = 0;
      let absWins = 0;
      let totalCasts = 0;
      for (const o of stratOut) {
        if (o.loadout.includes(cardId)) {
          eqGames++;
          if (o.won) eqWins++;
          totalCasts += o.cardCasts[cardId] ?? 0;
        } else {
          absGames++;
          if (o.won) absWins++;
        }
      }
      const winRateEquipped = eqGames ? eqWins / eqGames : 0;
      const winRateNotEquipped = absGames ? absWins / absGames : 0;
      const deltaAbsent = winRateEquipped - winRateNotEquipped;
      const deltaBase = winRateEquipped - baselineNoCardWinRate;
      const avgCasts = eqGames ? totalCasts / eqGames : 0;

      let tag = '正常';
      if (deltaAbsent >= 0.055) tag = '超模神技 (偏强)';
      else if (deltaAbsent <= -0.04 || avgCasts < 0.25) tag = '废柴技 (弱/低效)';
      else if (deltaAbsent >= 0.03) tag = '强势';
      else if (deltaAbsent <= -0.02) tag = '偏弱';

      return {
        cardId,
        name: CARDS[cardId].name,
        cooldownSec: TACTICS[cardId].cooldown / 1000,
        appearances: eqGames,
        winRateEquipped,
        winRateNotEquipped,
        winRateDeltaVsBaseline: deltaBase,
        winRateDeltaVsAbsent: deltaAbsent,
        avgCastsPerGame: avgCasts,
        tag,
      };
    }).sort((a, b) => b.winRateDeltaVsAbsent - a.winRateDeltaVsAbsent);

    const mapBiasRows: MapBiasRow[] = mapEvalScenarios.map((sc) => {
      const mapOutcomes: SimOutcome[] = [];
      for (let i = 0; i < stratOut.length; i++) {
        if (stratScenarioIds[i] === sc.id) mapOutcomes.push(stratOut[i]!);
      }
      const mapBaseWinRate = mapOutcomes.filter((o) => o.won).length / Math.max(1, mapOutcomes.length);

      const cardStats = SELECTABLE_ACTIVE_IDS.map((cardId) => {
        const withCard = mapOutcomes.filter((o) => o.loadout.includes(cardId));
        const wr = withCard.filter((o) => o.won).length / Math.max(1, withCard.length);
        const casts = withCard.reduce((s, o) => s + (o.cardCasts[cardId] ?? 0), 0) / Math.max(1, withCard.length);
        return { cardId, name: CARDS[cardId].name, delta: wr - mapBaseWinRate, avgCasts: casts, n: withCard.length };
      });

      const strongest = cardStats
        .filter((x) => x.delta >= 0.075 && x.n >= 10)
        .sort((a, b) => b.delta - a.delta)
        .slice(0, 3);
      const ineffective = cardStats
        .filter((x) => (x.avgCasts < 0.25 || x.delta <= -0.08) && x.n >= 10)
        .sort((a, b) => a.delta - b.delta)
        .slice(0, 3);
      const weakest = cardStats
        .filter((x) => x.n >= 10)
        .sort((a, b) => a.delta - b.delta)
        .slice(0, 2);

      return {
        scenarioId: sc.id,
        label: sc.label,
        mapBaseWinRate,
        strongest,
        weakest,
        ineffective,
      };
    });

    // ==========================================================================
    // Suite 3: Combo Deep-Dive (strategyBot with full 11-card deck, >= 1,000 games)
    // Also includes games from Suite 2B where both cards of a recipe were drawn!
    // ==========================================================================
    const comboFullJobs: SimJob[] = [];
    for (let i = 0; i < opts.games; i++) {
      const sc = mapEvalScenarios[i % mapEvalScenarios.length]!;
      const localIdx = Math.floor(i / mapEvalScenarios.length);
      const { mapId, topology, seed } = sc.build(localIdx + 2000);
      comboFullJobs.push({
        jobId: `s3full:${sc.id}:${localIdx}`,
        mapId,
        topology,
        seed,
        bot: 'strategyBot',
        loadout: [...SELECTABLE_ACTIVE_IDS],
        maxMs: opts.maxMs,
      });
    }

    console.log(`[balance-sim] Suite 3 (Combo Evaluation, 11-card strategyBot): ${comboFullJobs.length} battles...`);
    const comboFullOut = await pool.run(comboFullJobs, 'Suite3-Combo');

    const comboRows: ComboEvalRow[] = COMBO_RECIPES.map((recipe) => {
      // Combine full-deck games + Suite 2B 4-card games where BOTH recipe cards were equipped
      const pairedFromStrat = stratOut.filter(
        (o) => o.loadout.includes(recipe.first) && o.loadout.includes(recipe.second),
      );
      const relevant: SimOutcome[] = [...comboFullOut, ...pairedFromStrat];

      let totalTriggers = 0;
      let trigGames = 0;
      let trigWins = 0;
      let nonTrigGames = 0;
      let nonTrigWins = 0;

      for (const o of relevant) {
        const cnt = o.comboTriggers[recipe.id] ?? 0;
        totalTriggers += cnt;
        if (cnt > 0) {
          trigGames++;
          if (o.won) trigWins++;
        } else {
          nonTrigGames++;
          if (o.won) nonTrigWins++;
        }
      }

      const totalG = Math.max(1, relevant.length);
      const triggerRate = trigGames / totalG;
      const avgTriggersPerGame = totalTriggers / totalG;
      const winRateWhenTriggered = trigGames ? trigWins / trigGames : 0;
      const winRateWhenNotTriggered = nonTrigGames ? nonTrigWins / nonTrigGames : 0;
      const winRateLift = trigGames && nonTrigGames ? winRateWhenTriggered - winRateWhenNotTriggered : 0;

      let tag = '正常';
      if (triggerRate < 0.05) tag = '条件过于苛刻 (难凑出)';
      else if (winRateLift >= 0.25 || (trigGames >= 20 && winRateWhenTriggered >= 0.95 && winRateLift >= 0.12)) {
        tag = '无脑清屏 (收益过高)';
      } else if (triggerRate < 0.12) tag = '触发偏低';
      else if (winRateLift >= 0.15) tag = '强力连携';

      return {
        comboId: recipe.id,
        name: recipe.name,
        first: recipe.first,
        second: recipe.second,
        pairGames: pairedFromStrat.length,
        fullDeckGames: comboFullOut.length,
        avgTriggersPerGame,
        triggerRate,
        winRateWhenTriggered,
        winRateWhenNotTriggered,
        winRateLift,
        tag,
      };
    }).sort((a, b) => b.triggerRate - a.triggerRate);

    // ==========================================================================
    // Suite 4: Extreme Boundary & Property-Based Invariant Checking (1,000 games)
    // ==========================================================================
    const maxBuffs = Object.fromEntries(
      DAILY_BUFF_IDS.map((id) => [id, MAX_DAILY_BUFF_STACKS]),
    ) as Partial<Record<DailyBuffId, number>>;

    const boundaryJobs: SimJob[] = [];
    for (let i = 0; i < opts.games; i++) {
      const sc = mapEvalScenarios[i % mapEvalScenarios.length]!;
      const localIdx = Math.floor(i / mapEvalScenarios.length);
      const { mapId, topology, seed } = sc.build(localIdx + 4000);
      boundaryJobs.push({
        jobId: `s4bound:${sc.id}:${localIdx}`,
        mapId,
        topology,
        seed,
        bot: i % 2 === 0 ? 'optimalBot' : 'randomBot',
        loadout: [...SELECTABLE_ACTIVE_IDS],
        playerBuffs: maxBuffs,
        maxMs: opts.maxMs,
        verifyInvariants: true,
      });
    }

    console.log(`[balance-sim] Suite 4 (Extreme Boundary Invariants): ${boundaryJobs.length} battles...`);
    const boundaryOut = await pool.run(boundaryJobs, 'Suite4-Bound');

    const boundary: BoundarySummary = {
      totalGames: boundaryOut.length,
      passedGames: boundaryOut.filter((o) => !o.error && !o.invariantViolation).length,
      runtimeErrors: boundaryOut
        .filter((o) => o.error)
        .map((o) => ({ jobId: o.jobId, error: o.error! })),
      violations: boundaryOut
        .filter((o) => o.invariantViolation)
        .map((o) => o.invariantViolation!),
    };

    const totalBattles =
      s1Out.length +
      baseOut.length +
      stratOut.length +
      comboFullOut.length +
      boundaryOut.length;

    const elapsedSec = (performance.now() - t0) / 1000;

    const payload: ReportPayload = {
      generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      elapsedSec,
      totalBattles,
      gamesPerCondition: opts.games,
      workers: opts.workers,
      seedBase: opts.seedBase,
      baselineNoCardWinRate,
      poolRows,
      campaignRows,
      newMapRows,
      strategyRows,
      comboRows,
      mapBiasRows,
      boundary,
    };

    const markdown = buildMarkdownReport(payload);
    const absOut = resolve(process.cwd(), opts.outPath);
    writeFileSync(absOut, markdown, 'utf8');

    console.log(
      `[balance-sim] Done! ${totalBattles.toLocaleString()} battles completed in ${elapsedSec.toFixed(1)}s. Report written to ${absOut}`,
    );
    if (boundary.runtimeErrors.length > 0 || boundary.violations.length > 0) {
      console.warn(
        `[balance-sim] WARNING: Boundary check found ${boundary.runtimeErrors.length} errors and ${boundary.violations.length} invariant violations!`,
      );
    }
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error('[balance-sim] Fatal error:', err);
  process.exit(1);
});
