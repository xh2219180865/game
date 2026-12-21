import { CARDS } from '../../src/core/progress.ts';
import { COMBO_RECIPES, COMBOS, type ComboId } from '../../src/core/strategy-combos.ts';
import { SELECTABLE_ACTIVE_IDS, TACTICS } from '../../src/core/tactics.ts';
import type { ActiveCardId } from '../../src/core/types.ts';
import type { BotKind } from './bots.ts';
import type { InvariantViolation } from './invariants.ts';
import type { SimOutcome } from './runner.ts';

export interface ScenarioRow {
  scenarioId: string;
  label: string;
  category: 'pool' | 'campaign' | 'new-map';
  sides: number;
  byBot: Record<BotKind, BotSummary>;
  unsolvableRate: number;
  unsolvableCount: number;
  totalSeeds: number;
}

export interface BotSummary {
  games: number;
  winRate: number;
  lossRate: number;
  timeoutRate: number;
  earlyDeathRate: number;
  avgTurns: number;
  p50Sec: number;
  p90Sec: number;
}

export interface StrategyEvalRow {
  cardId: ActiveCardId;
  name: string;
  cooldownSec: number;
  appearances: number;
  winRateEquipped: number;
  winRateNotEquipped: number;
  winRateDeltaVsBaseline: number;
  winRateDeltaVsAbsent: number;
  avgCastsPerGame: number;
  tag: string;
}

export interface ComboEvalRow {
  comboId: Exclude<ComboId, 'relief'>;
  name: string;
  first: ActiveCardId;
  second: ActiveCardId;
  pairGames: number;
  fullDeckGames: number;
  avgTriggersPerGame: number;
  triggerRate: number;
  winRateWhenTriggered: number;
  winRateWhenNotTriggered: number;
  winRateLift: number;
  tag: string;
}

export interface MapBiasRow {
  scenarioId: string;
  label: string;
  mapBaseWinRate: number;
  strongest: { cardId: ActiveCardId; name: string; delta: number; avgCasts: number }[];
  weakest: { cardId: ActiveCardId; name: string; delta: number; avgCasts: number }[];
  ineffective: { cardId: ActiveCardId; name: string; avgCasts: number; delta: number }[];
}

export interface BoundarySummary {
  totalGames: number;
  passedGames: number;
  runtimeErrors: { jobId: string; error: string }[];
  violations: InvariantViolation[];
}

export interface ReportPayload {
  generatedAt: string;
  elapsedSec: number;
  totalBattles: number;
  gamesPerCondition: number;
  workers: number;
  seedBase: number;
  baselineNoCardWinRate: number;
  poolRows: ScenarioRow[];
  campaignRows: ScenarioRow[];
  newMapRows: ScenarioRow[];
  strategyRows: StrategyEvalRow[];
  comboRows: ComboEvalRow[];
  mapBiasRows: MapBiasRow[];
  boundary: BoundarySummary;
}

function pct(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}

function pp(v: number): string {
  const n = v * 100;
  return `${n >= 0 ? '+' : ''}${n.toFixed(1)}pp`;
}

export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx]!;
}

export function summarizeBot(outcomes: readonly SimOutcome[]): BotSummary {
  const n = outcomes.length || 1;
  let wins = 0;
  let losses = 0;
  let timeouts = 0;
  let early = 0;
  let turns = 0;
  const durations: number[] = [];
  for (const o of outcomes) {
    if (o.won) wins++;
    if (o.lost) losses++;
    if (o.timeout) timeouts++;
    if (o.earlyDeath) early++;
    turns += o.turns;
    durations.push(o.durationMs / 1000);
  }
  durations.sort((a, b) => a - b);
  return {
    games: outcomes.length,
    winRate: wins / n,
    lossRate: losses / n,
    timeoutRate: timeouts / n,
    earlyDeathRate: early / n,
    avgTurns: turns / n,
    p50Sec: percentile(durations, 0.5),
    p90Sec: percentile(durations, 0.9),
  };
}

export function buildMarkdownReport(data: ReportPayload): string {
  const lines: string[] = [];

  lines.push('# 《点兵破城》关卡难度、策略平衡与组合技压测报告');
  lines.push('');
  lines.push(
    `> 生成时间：${data.generatedAt} ｜ 总模拟局数：**${data.totalBattles.toLocaleString()}** 局（每组基准条件 ≥ ${data.gamesPerCondition} 局，固定随机种子基准 \`${data.seedBase}\`）｜ 并发线程：${data.workers} ｜ 总耗时：${data.elapsedSec.toFixed(1)}s`,
  );
  lines.push('> 说明：本报告完全基于现有 `src/core/` 真实 TS 战斗、地图、策略与组合技仿真逻辑无头运行，未修改任何游戏本体数值与玩法代码。一键重跑命令：`npm run sim:balance`。');
  lines.push('');

  // Executive findings
  lines.push('## 一、核心异常结论与优先调整清单');
  lines.push('');
  const cliffs = detectDifficultyCliffs([...data.poolRows, ...data.campaignRows, ...data.newMapRows]);
  const opCards = data.strategyRows.filter((r) => r.tag.includes('超模'));
  const weakCards = data.strategyRows.filter((r) => r.tag.includes('废柴'));
  const hardCombos = data.comboRows.filter((r) => r.tag.includes('苛刻'));
  const opCombos = data.comboRows.filter((r) => r.tag.includes('清屏'));

  lines.push(`- **关卡与新图难度断层**：${cliffs.length ? cliffs.join('；') : '未检测到显著断层（相邻难度梯度平滑）。'}`);
  lines.push(
    `- **超模必带神技**：${opCards.length ? opCards.map((c) => `${c.name}(${c.cardId}, ${pp(c.winRateDeltaVsAbsent)})`).join('、') : '无显著超模单卡（所有单卡胜率差均在阈值内）。'}`,
  );
  lines.push(
    `- **负收益/低效废柴技**：${weakCards.length ? weakCards.map((c) => `${c.name}(${c.cardId}, ${pp(c.winRateDeltaVsAbsent)}, 局均${c.avgCastsPerGame.toFixed(2)}次)`).join('、') : '无显著负收益单卡。'}`,
  );
  lines.push(
    `- **组合技失衡项**：难以凑出 → ${hardCombos.length ? hardCombos.map((c) => `${c.name}(触发率${pct(c.triggerRate)})`).join('、') : '无'}；收益过高 → ${opCombos.length ? opCombos.map((c) => `${c.name}(胜率提升${pp(c.winRateLift)})`).join('、') : '无'}。`,
  );
  lines.push(
    `- **极端边界校验**：共压测 ${data.boundary.totalGames} 局（满级 9 种每日增益 + 11 种策略全带 + 7 张新图 & 3 张名战），通过 **${data.boundary.passedGames}/${data.boundary.totalGames}**，运行时异常 ${data.boundary.runtimeErrors.length} 起，数值/状态不变量违例 ${data.boundary.violations.length} 起。`,
  );
  lines.push('');

  // Section 2: Difficulty Curve
  lines.push('## 二、关卡与新地图难度曲线（3 档 Bot 对比）');
  lines.push('');
  lines.push('统一固定随机种子、标准 4 卡配置（火烧连营 / 万箭齐发 / 兵贵神速 / 奇兵天降），对比 `randomBot`（新手）、`strategyBot`（常规玩家）、`optimalBot`（高玩）。');
  lines.push('');

  const emitScenarioTable = (title: string, rows: readonly ScenarioRow[]) => {
    lines.push(`### ${title}`);
    lines.push('');
    lines.push(
      '| 关卡 / 地图 | 阵营 | 新手胜率 | 常规胜率 | 高玩胜率 | 常规平均回合 | 常规时长 P50/P90 | 新手暴毙率(≤60s) | 高玩必输死局率 |',
    );
    lines.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|');
    for (const r of rows) {
      const rb = r.byBot.randomBot;
      const sb = r.byBot.strategyBot;
      const ob = r.byBot.optimalBot;
      lines.push(
        `| ${r.label} | ${r.sides}P | ${pct(rb.winRate)} | ${pct(sb.winRate)} | ${pct(ob.winRate)} | ${sb.avgTurns.toFixed(1)} | ${sb.p50Sec.toFixed(0)}s / ${sb.p90Sec.toFixed(0)}s | ${pct(rb.earlyDeathRate)} | ${pct(r.unsolvableRate)} |`,
      );
    }
    lines.push('');
  };

  emitScenarioTable('2.1 匹配难度池梯度（Pool Progression）', data.poolRows);
  emitScenarioTable('2.2 特色名战关卡（官渡 / 赤壁 / 虎牢关）', data.campaignRows);
  emitScenarioTable('2.3 7 张新地图专项难度曲线（Standard 池）', data.newMapRows);

  // Section 3: Single Strategy Power
  lines.push('## 三、单策略强度评估（全部 11 张主动策略）');
  lines.push('');
  lines.push(
    `基于 \`strategyBot\` 随机 4 卡构筑与无策略基准（0 卡基准胜率：**${pct(data.baselineNoCardWinRate)}**）对比。**出场胜率差（相对未携带）** = 携带该策略胜率 − 未携带该策略胜率；**相对无卡基准** = 携带该策略胜率 − 0 卡基准胜率。`,
  );
  lines.push('');
  lines.push('| 策略名称 (ID) | 冷却 | 采样局数 | 携带胜率 | 相对未带胜率差 | 相对无卡基准 | 局均释放次数 | 判定 |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---|');
  for (const s of data.strategyRows) {
    lines.push(
      `| ${s.name} (\`${s.cardId}\`) | ${s.cooldownSec}s | ${s.appearances} | ${pct(s.winRateEquipped)} | ${pp(s.winRateDeltaVsAbsent)} | ${pp(s.winRateDeltaVsBaseline)} | ${s.avgCastsPerGame.toFixed(2)} | ${s.tag} |`,
    );
  }
  lines.push('');

  // Section 4: Combos
  lines.push('## 四、组合技专项评估（12 组策略连携）');
  lines.push('');
  lines.push(
    '统计 `strategyBot` 在携带对应组合技对局中的**局均触发次数**、**实战触发率（至少触发 1 次的局数占比）**以及**触发后胜率提升幅度（触发局胜率 − 未触发局胜率）**。',
  );
  lines.push('');
  lines.push('| 组合技 | 配方（先手→后手） | 采样局数 | 局均触发 | 实战触发率 | 触发局胜率 | 胜率提升幅度 | 判定 |');
  lines.push('|---|---|---:|---:|---:|---:|---:|---|');
  for (const c of data.comboRows) {
    const firstName = CARDS[c.first].name;
    const secondName = CARDS[c.second].name;
    lines.push(
      `| ${c.name} (\`${c.comboId}\`) | ${firstName} → ${secondName} | ${c.pairGames + c.fullDeckGames} | ${c.avgTriggersPerGame.toFixed(2)} | ${pct(c.triggerRate)} | ${c.triggerRate > 0 ? pct(c.winRateWhenTriggered) : '—'} | ${c.triggerRate > 0 ? pp(c.winRateLift) : '—'} | ${c.tag} |`,
    );
  }
  lines.push('');

  // Section 5: New Map Bias Detection
  lines.push('## 五、新地图偏科检测（Map × Strategy 适配度）');
  lines.push('');
  lines.push('检测 7 张新地图及 3 张名战地图中，是否存在让部分策略**几乎失效**（局均释放 < 0.25 或胜率显著下滑）或**异常强力**（相对该图均胜率超出 +8pp）的地形/机制偏科。');
  lines.push('');
  lines.push('| 地图 | 该图均胜率 | 异常强力策略（胜率差 / 局均释放） | 弱势或失效策略（胜率差 / 局均释放） |');
  lines.push('|---|---:|---|---|');
  for (const m of data.mapBiasRows) {
    const strongTxt =
      m.strongest.length > 0
        ? m.strongest.map((x) => `${x.name}(${pp(x.delta)}, ${x.avgCasts.toFixed(1)}次)`).join('、')
        : '分布均衡';
    const weakList = m.ineffective.length > 0 ? m.ineffective : m.weakest;
    const weakTxt =
      weakList.length > 0
        ? weakList.map((x) => `${x.name}(${pp(x.delta)}, ${x.avgCasts.toFixed(1)}次)`).join('、')
        : '无明显失效';
    lines.push(`| ${m.label} | ${pct(m.mapBaseWinRate)} | ${strongTxt} | ${weakTxt} |`);
  }
  lines.push('');

  // Section 6: Boundary & Invariant Verification
  lines.push('## 六、极端边界属性校验');
  lines.push('');
  lines.push(
    `校验条件：7 张新地图 + 3 张名战地图 × 全 11 种策略 × 全 9 种每日增益满层（5 层）叠加，共 **${data.boundary.totalGames}** 局，每步推进与每次操作后强制检验：时间单调递增（无回合死锁）、事件数上界（无无限连）、驻军/部队/冷却/护盾/坐标无 \`NaN\` 或负数、\`validManeuverState\` 一致性。`,
  );
  lines.push('');
  if (data.boundary.runtimeErrors.length === 0 && data.boundary.violations.length === 0) {
    lines.push('- **校验结果：全部通过（0 死锁、0 无限连、0 NaN/负数异常、0 机动状态异常）。**');
  } else {
    lines.push(`- **发现异常**：运行时错误 ${data.boundary.runtimeErrors.length} 起，不变量违例 ${data.boundary.violations.length} 起。`);
    for (const e of data.boundary.runtimeErrors.slice(0, 10)) {
      lines.push(`  - [RuntimeError] \`${e.jobId}\`: ${e.error}`);
    }
    for (const v of data.boundary.violations.slice(0, 10)) {
      lines.push(`  - [${v.code}] \`${v.battleId}\` @ ${v.atMs}ms: ${v.message}`);
    }
  }
  lines.push('');

  // Section 7: Concrete Tuning Recommendations
  lines.push('## 七、数值与机制调整建议（仅建议，未改动本体代码）');
  lines.push('');
  const recs = buildRecommendations(data, cliffs);
  for (let i = 0; i < recs.length; i++) {
    lines.push(`${i + 1}. ${recs[i]}`);
  }
  lines.push('');

  return lines.join('\n');
}

function detectDifficultyCliffs(rows: readonly ScenarioRow[]): string[] {
  const findings: string[] = [];
  // Check adjacent pool transitions within same side count
  const bySides = new Map<number, ScenarioRow[]>();
  for (const r of rows.filter((x) => x.category === 'pool')) {
    const arr = bySides.get(r.sides) ?? [];
    arr.push(r);
    bySides.set(r.sides, arr);
  }
  for (const [sides, list] of bySides) {
    for (let i = 1; i < list.length; i++) {
      const prev = list[i - 1]!;
      const cur = list[i]!;
      const drop = prev.byBot.strategyBot.winRate - cur.byBot.strategyBot.winRate;
      if (drop >= 0.18) {
        findings.push(
          `${sides}P 难度池「${prev.label} → ${cur.label}」常规胜率骤降 ${(drop * 100).toFixed(1)}pp`,
        );
      }
    }
  }
  // Check extreme unsolvable or early death rates across all maps
  for (const r of rows) {
    if (r.unsolvableRate >= 0.35) {
      findings.push(
        `「${r.label}」高玩必输死局率偏高（${pct(r.unsolvableRate)}，常规胜率 ${pct(r.byBot.strategyBot.winRate)}）`,
      );
    } else if (r.byBot.randomBot.earlyDeathRate >= 0.35) {
      findings.push(`「${r.label}」新手 60s 内暴毙率偏高（${pct(r.byBot.randomBot.earlyDeathRate)}）`);
    }
  }
  return findings;
}

function buildRecommendations(data: ReportPayload, cliffs: readonly string[]): string[] {
  const recs: string[] = [];

  // 1. Difficulty curve recommendations
  const hardestNewMaps = [...data.newMapRows].sort(
    (a, b) => a.byBot.strategyBot.winRate - b.byBot.strategyBot.winRate,
  );
  const easiestNewMaps = [...data.newMapRows].sort(
    (a, b) => b.byBot.strategyBot.winRate - a.byBot.strategyBot.winRate,
  );
  if (hardestNewMaps[0] && hardestNewMaps[0].byBot.strategyBot.winRate < 0.45) {
    const m = hardestNewMaps[0];
    recs.push(
      `**下调高压新图「${m.label}」前期压迫**：当前常规玩家胜率仅 ${pct(m.byBot.strategyBot.winRate)}（高玩死局率 ${pct(m.unsolvableRate)}）。建议在 \`src/core/topology.ts\` 中将该图邻近玩家主城的中立城初始守军下调 1–2 兵，或放宽该图标准池 AI 首次决策时间（\`ai-config.ts\` 的 \`firstAt\` +1000ms）。`,
    );
  }
  if (easiestNewMaps[0] && easiestNewMaps[0].byBot.randomBot.winRate > 0.75) {
    const m = easiestNewMaps[0];
    recs.push(
      `**适度收紧偏易地图「${m.label}」**：新手 Bot 胜率已达 ${pct(m.byBot.randomBot.winRate)}，缺乏策略博弈感。建议略微提高中立核心要塞守军（+2 兵）以拉开策略收益差。`,
    );
  }
  const hardCampaigns = data.campaignRows.filter((r) => r.byBot.strategyBot.winRate < 0.4 || r.unsolvableRate >= 0.35);
  for (const c of hardCampaigns) {
    recs.push(
      `**平滑名战关卡「${c.label}」难度**：常规胜率 ${pct(c.byBot.strategyBot.winRate)}、高玩死局率 ${pct(c.unsolvableRate)}。建议适度降低敌方核心城初始驻军或延后四方合围节奏，避免无解开局。`,
    );
  }

  // 2. Strategy power recommendations
  for (const s of data.strategyRows) {
    if (s.tag.includes('超模')) {
      const cd = TACTICS[s.cardId].cooldown / 1000;
      recs.push(
        `**回调超模策略「${s.name} (\`${s.cardId}\`)」**：相对未携带胜率差达 ${pp(s.winRateDeltaVsAbsent)}（局均释放 ${s.avgCastsPerGame.toFixed(2)} 次）。建议在 \`src/core/tactics.ts\` 将冷却从 ${cd}s 上调至 ${cd + 4}s，或在 \`src/core/config.ts\` 将核心效果系数下调 15%–20%。`,
      );
    } else if (s.tag.includes('废柴')) {
      const cd = TACTICS[s.cardId].cooldown / 1000;
      recs.push(
        `**增强弱势策略「${s.name} (\`${s.cardId}\`)」**：相对未携带胜率差为 ${pp(s.winRateDeltaVsAbsent)}（局均释放仅 ${s.avgCastsPerGame.toFixed(2)} 次）。建议在 \`src/core/tactics.ts\` 将冷却从 ${cd}s 缩短至 ${Math.max(16, cd - 4)}s，并放宽施放前提或提高单次兵力收益。`,
      );
    }
  }

  // 3. Combo recommendations
  for (const c of data.comboRows) {
    if (c.tag.includes('苛刻')) {
      recs.push(
        `**放宽组合技「${c.name} (\`${c.comboId}\`)」触发条件**：实战触发率仅 ${pct(c.triggerRate)}（局均 ${c.avgTriggersPerGame.toFixed(2)} 次）。建议在 \`src/core/strategy-combos.ts\` 将 \`COMBO_WINDOW_MS\`（当前 6s）延长至 8s，或扩大后手判定范围（例如无需精确卡在极窄行军/守城窗口）。`,
      );
    } else if (c.tag.includes('清屏')) {
      recs.push(
        `**收敛组合技「${c.name} (\`${c.comboId}\`)」爆发上限**：触发后胜率提升 ${pp(c.winRateLift)}（触发局胜率 ${pct(c.winRateWhenTriggered)}）。建议下调 \`COMBO_RULES.${c.comboId}\` 的额外伤害/返还冷却数值约 25%–30%，保留正反馈同时防止一次连招直接终结对局。`,
      );
    }
  }

  // 4. Map bias recommendations
  const biasedMaps = data.mapBiasRows.filter((m) => m.ineffective.length >= 2);
  if (biasedMaps.length > 0) {
    recs.push(
      `**缓解新图策略偏科**：${biasedMaps.map((m) => `「${m.label}」(${m.ineffective.map((x) => x.name).join('、')}偏低效)`).join('；')}。建议检查对应地图的城池等级分布（如 2/3 级城数量决定「破壁拆城」可用性）与道路连通度（决定「十面埋伏 / 万箭齐发」覆盖面）。`,
    );
  }

  if (recs.length === 0) {
    recs.push('当前整体难度曲线、单策略强度与组合技收益分布均在健康区间内，建议保持现有数值并在新增关卡或策略后复跑 `npm run sim:balance` 回归验证。');
  }
  return recs;
}
