import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { validateBattle, validateProfile } from '../src/app/validation.ts';
import { advanceBattle, applyBattleAction, createBattle, factionOf } from '../src/core/battle.ts';
import { defenseMultiplier } from '../src/core/city-abilities.ts';
import { movementSpeed, productionRate, RAMPART } from '../src/core/config.ts';
import {
  DAILY_BUFF_IDS,
  DAILY_BUFFS,
  MAX_DAILY_BUFF_STACKS,
  activeDailyBuffs,
  dailyBuffBonus,
  formatDailyBuffBonus,
  localDayKey,
} from '../src/core/daily-buffs.ts';
import { asNumber } from '../src/core/fraction.ts';
import { neighbors } from '../src/core/maps.ts';
import { claimChoice, DRY_LIMIT, freshProfile, generateRewards } from '../src/core/progress.ts';
import { tacticCooldown } from '../src/core/tactics.ts';
import { GameView } from '../src/render/game.ts';
import { canvasRecorder } from './canvas-recorder.ts';
import { loadPaintedFixture } from './painted-fixture.ts';

test('daily buffs reset strictly on local calendar midnight, not rolling 24 hours', () => {
  const day1Late = new Date(2026, 5, 15, 23, 59, 0).getTime();
  const day2Early = new Date(2026, 5, 16, 0, 1, 0).getTime();
  assert.notEqual(localDayKey(day1Late), localDayKey(day2Early));

  const p = freshProfile(day1Late, 'midnight');
  for (let i = 0; i < 6; i++) {
    const id = `m-${i}`;
    p.latestResult = { matchId: id, sides: 2, cities: 7, won: true, firstWin: i === 0, atMs: 50000, claimed: null };
    p.choice = { id, options: [{ kind: 'daily', buffId: 'prod' }] };
    assert.ok(claimChoice(p, id, 'prod', day1Late));
  }
  // Capped at MAX_DAILY_BUFF_STACKS (5)
  assert.equal(activeDailyBuffs(p.dailyBuffs, day1Late).prod, MAX_DAILY_BUFF_STACKS);
  assert.equal(dailyBuffBonus(activeDailyBuffs(p.dailyBuffs, day1Late), 'prod'), 25);
  assert.equal(formatDailyBuffBonus('prod', 5), '产兵 +25%');

  // Two minutes later, across local midnight -> completely reset
  assert.deepEqual(activeDailyBuffs(p.dailyBuffs, day2Early), {});

  // Claiming a new buff on day2 resets prior day's stacks cleanly
  p.wonBefore = true;
  p.careerWins = 7;
  p.nextMatchSequence = 2;
  const nextId = `${p.generation}-1`;
  p.latestResult = { matchId: nextId, sides: 2, cities: 7, won: true, firstWin: false, atMs: 50000, claimed: null };
  p.choice = { id: nextId, options: [{ kind: 'daily', buffId: 'speed' }] };
  assert.ok(claimChoice(p, nextId, 'speed', day2Early));
  assert.deepEqual(activeDailyBuffs(p.dailyBuffs, day2Early), { speed: 1 });
  validateProfile(p);
});

test('all 5 daily buffs apply exact cumulative math to player only', () => {
  const base = createBattle('A01', { id: 'base' });
  const buffed = createBattle('A01', {
    id: 'buffed',
    playerBuffs: { prod: 3, speed: 5, guard: 4, strike: 2, cooldown: 5 },
  });
  validateBattle(buffed);

  const baseP = factionOf(base, 'P')!;
  const buffP = factionOf(buffed, 'P')!;
  const baseE = factionOf(base, 'E1')!;
  const buffE = factionOf(buffed, 'E1')!;
  const campBaseP = base.camps.find(c => c.owner === 'P')!;
  const campBuffP = buffed.camps.find(c => c.owner === 'P')!;
  const campBaseE = base.camps.find(c => c.owner === 'E1')!;
  const campBuffE = buffed.camps.find(c => c.owner === 'E1')!;

  // 1. prod (+5%/stack -> +15% at 3 stacks)
  const prodRatio = asNumber(productionRate(buffed, campBuffP, buffP, 0)) / asNumber(productionRate(base, campBaseP, baseP, 0));
  assert.ok(Math.abs(prodRatio - 1.15) < 1e-9);
  assert.equal(asNumber(productionRate(buffed, campBuffE, buffE, 0)), asNumber(productionRate(base, campBaseE, baseE, 0)));

  // 2. speed (+4%/stack -> +20% at 5 stacks)
  const speedRatio = movementSpeed(buffed, campBuffP, buffP) / movementSpeed(base, campBaseP, baseP);
  assert.ok(Math.abs(speedRatio - 1.2) < 1e-9);
  assert.equal(movementSpeed(buffed, campBuffE, buffE), movementSpeed(base, campBaseE, baseE));

  // 3. guard (+4%/stack -> -16% incoming damage at 4 stacks; still respects RAMPART.maximum)
  const baseDef = defenseMultiplier(base, campBaseP, true);
  const buffDef = defenseMultiplier(buffed, campBuffP, true);
  assert.ok(Math.abs(buffDef - Math.max(1 - RAMPART.maximum, baseDef * 0.84)) < 1e-9);
  assert.equal(defenseMultiplier(buffed, campBuffE, true), defenseMultiplier(base, campBaseE, true));

  // 4. cooldown (-4%/stack -> -20% at 5 stacks)
  assert.equal(tacticCooldown(buffed, 'march', 'P'), Math.round(tacticCooldown(base, 'march', 'P') * 0.8 / 100) * 100);
  assert.equal(tacticCooldown(buffed, 'march', 'E1'), tacticCooldown(base, 'march', 'E1'));

  // 5. strike (+5%/stack -> +10% attack power at 2 stacks)
  const targetId = neighbors(base, campBaseP.id)[0]!;
  const bTargetBase = base.camps.find(c => c.id === targetId)!;
  const bTargetBuff = buffed.camps.find(c => c.id === targetId)!;
  campBaseP.garrison = 40;
  campBuffP.garrison = 40;
  bTargetBase.owner = 'E1';
  bTargetBuff.owner = 'E1';
  bTargetBase.garrison = 100;
  bTargetBuff.garrison = 100;
  for (const f of [...base.factions, ...buffed.factions]) f.nextAiAtMs = 999999;
  assert.ok(applyBattleAction(base, { kind: 'dispatch', faction: 'P', sequence: 1, sourceId: campBaseP.id, targetId }).ok);
  assert.ok(applyBattleAction(buffed, { kind: 'dispatch', faction: 'P', sequence: 1, sourceId: campBuffP.id, targetId }).ok);
  advanceBattle(base, base.armies[0]!.arrivalAtMs + 100);
  advanceBattle(buffed, buffed.armies[0]!.arrivalAtMs + 100);
  assert.ok(bTargetBuff.garrison < bTargetBase.garrison, 'strike buff should deal more damage');
});

test('reward pool excludes maxed daily buffs and falls back to 3 active charge cards when all 5 are maxed', () => {
  const allMax = Object.fromEntries(DAILY_BUFF_IDS.map(id => [id, MAX_DAILY_BUFF_STACKS])) as Record<typeof DAILY_BUFF_IDS[number], number>;
  const opts = generateRewards(true, DRY_LIMIT, () => 0.1, undefined, allMax);
  assert.equal(opts.length, 3);
  assert.ok(opts.every(o => o.kind === 'charges'));

  const fourMax = { ...allMax, cooldown: 4 };
  const opts2 = generateRewards(true, 0, () => 0.99, undefined, fourMax);
  assert.equal(opts2[0]?.kind, 'daily');
  if (opts2[0]?.kind === 'daily') assert.equal(opts2[0].buffId, 'cooldown');
});

test('validation rejects invalid daily buff states in profile and battle', () => {
  const p = freshProfile(1000, 'val');
  assert.throws(() => validateProfile({ ...p, dailyBuffs: { dayKey: 'bad', stacks: { prod: 1 } } }), /军阵/);
  assert.throws(() => validateProfile({ ...p, dailyBuffs: { dayKey: '2026-06-15', stacks: { prod: 6 } } }), /军阵/);
  const b = createBattle('A01', { id: 'val-b' });
  assert.throws(() => validateBattle({ ...b, playerBuffs: { prod: 6 } }), /军阵/);
});

test('daily buffs apply silently on the field and all five remain in the catalogue', async () => {
  const data = new Map<string, string>();
  const now = new Date(2026, 5, 15, 14, 0, 0).getTime();
  const session = new GameSession({
    storage: {
      async read(k) { return data.get(k) ?? null; },
      async write(k, v) { data.set(k, v); },
      async remove(k) { data.delete(k); },
    },
    now: () => now,
    random: () => 0.2,
    notify() {},
    events() {},
  });
  await session.load();
  await loadPaintedFixture();
  const stacks = { prod: 2, speed: 1, cooldown: 3, guard: 4, strike: 5 };
  session.profile!.dailyBuffs = { dayKey: localDayKey(now), stacks };
  session.profile!.strategies.march.charges = 2;
  session.profile!.strategies.feint.charges = 2;

  const d = canvasRecorder();
  const v = new GameView(d.ctx, session);
  v.viewport = { width: 390, height: 844, top: 47, bottom: 34 };

  // Home page keeps the landing screen clean without strategy/daily buff strips
  v.draw(0);
  assert.equal(v.regions.find(r => r.id === 'home-daily-buffs'), undefined);
  assert.equal(v.regions.find(r => r.id === 'loadout'), undefined);
  assert.ok(!d.texts.some(t => /每日军令|每日加成|日卡加成|休养生息|兵贵神速|火烧连营/.test(t.text)));

  // Tap '策略库' on home -> opens Guide '策略库' with daily buffs integrated
  const libBtn = v.regions.find(r => r.id === 'library');
  assert.ok(libBtn);
  libBtn.run();
  d.texts.length = 0;
  v.draw(10);
  const guideTexts = d.texts.map(t => t.text);
  assert.ok(guideTexts.includes('主动策略') && guideTexts.includes('日卡加成'));
  assert.doesNotMatch(guideTexts.join(''),/未激活|已上阵|×\d|\d+\/\d+\s*层/);
  const seenRegions=new Map(v.regions.map(r=>[r.id,r]));
  v.wheel(1000);v.draw(12);
  for(const r of v.regions)seenRegions.set(r.id,r);
  for(const id of DAILY_BUFF_IDS){
    const entry=seenRegions.get('daily-buff-'+id);
    assert.ok(entry?.label.includes(DAILY_BUFFS[id].role),`missing ${id}`);
  }
  v.wheel(-1000);v.draw(13);
  for (const name of ['休养生息', '长驱直入', '以逸待劳', '破釜沉舟', '运筹帷幄']) {
    assert.ok(guideTexts.some(t => t.includes(name)) || d.texts.some(t => t.text.includes(name)), `missing ${name} in library`);
  }

  v.regions.find(r=>r.id==='daily-buff-prod')!.run();
  d.texts.length=0;v.draw(15);
  assert.deepEqual(v.regions.map(r=>r.id),['modal-cancel']);
  assert.doesNotMatch(d.texts.map(t=>t.text).join(''),/未激活|×\d|\d+\/\d+\s*层/);
  v.escape();
  await session.startFormal();
  const battle=session.match!.battle;
  assert.deepEqual(battle.playerBuffs,stacks);
  assert.ok(tacticCooldown(battle,'march','P')<tacticCooldown(battle,'march','E1'));
  for (const width of [390, 320, 280]) {
    v.viewport = { ...v.viewport, width };
    d.texts.length = 0;
    v.draw(30);
    assert.ok(!v.regions.some(r=>r.id==='battle-daily-buffs'||r.label.includes('日卡加成')));
    for (const id of DAILY_BUFF_IDS) {
      assert.ok(!d.texts.some(t=>t.text.includes(DAILY_BUFFS[id].name)));
    }
    const cards=v.regions.filter(r=>r.id.startsWith('card-'));
    assert.deepEqual(cards.map(r=>r.id),['card-march','card-feint']);
    assert.ok(cards.every(r=>r.y>v.viewport.height/2));
  }
});
