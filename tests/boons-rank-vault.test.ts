import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, advanceBattle } from '../src/core/battle.ts';
import { boonOptionsFor, boonSitesForBattle, resolvePendingBoon } from '../src/core/boons.ts';
import { claimableRankLevels, RANK_ROAD_REWARDS } from '../src/core/rank-road.ts';
import { CHEST_DRAW_COST, MAX_STRATEGY_STAR, starCooldownMultiplier } from '../src/core/strategy-growth.ts';
import { CHIBI } from '../src/core/chibi.ts';
import { GUANDU, HULAO, PRESET_SEEDS, PRESET_TOPOLOGY } from '../src/core/topology.ts';
import { GameSession } from '../src/app/session.ts';
import type { StoragePort } from '../src/app/storage.ts';
import { MockAdService } from '../src/platform/ads.ts';

function memoryPort(): StoragePort {
  const map = new Map<string, string>();
  return {
    async read(k) { return map.get(k) ?? null; },
    async write(k, v) { map.set(k, v); },
    async remove(k) { map.delete(k); },
  };
}

test('Phase 1: boon sites are symmetric across all 6 main-route maps and disabled on tutorials', () => {
  const tut = createBattle('L01', { id: 'tut-1', boonsEnabled: true });
  assert.equal(tut.boons, undefined);

  const radial = createBattle('A01', { id: 'r-1', topology: { version: PRESET_TOPOLOGY, template: 'radial', seed: PRESET_SEEDS.radial }, boonsEnabled: true });
  assert.equal(radial.boons?.sites.length, 1);

  const pass = createBattle('A02', { id: 'p-1', topology: { version: 7, template: 'pass', seed: PRESET_SEEDS.pass }, boonsEnabled: true });
  assert.equal(pass.boons?.sites.length, 2);

  const guandu = createBattle('A04', { id: 'g-1', topology: GUANDU, boonsEnabled: true });
  assert.equal(guandu.boons?.sites.length, 2);

  const chibi = createBattle('A05', { id: 'c-1', topology: CHIBI, boonsEnabled: true });
  assert.deepEqual(chibi.boons?.sites, ['A05-N6', 'A05-N7']);

  const hulao = createBattle('A06', { id: 'h-1', topology: HULAO, boonsEnabled: true });
  assert.deepEqual(hulao.boons?.sites, ['A06-E3']);
});

test('Phase 1: fair mode gives identical seeded 3-pick-1 choices and blocks boon-all', () => {
  const topo = { version: PRESET_TOPOLOGY, template: 'radial' as const, seed: PRESET_SEEDS.radial };
  const b1 = createBattle('A01', { id: 'fair-1', topology: topo, boonsEnabled: true, fair: true });
  const b2 = createBattle('A01', { id: 'fair-2', topology: topo, boonsEnabled: true, fair: true });
  const site = b1.boons!.sites[0]!;
  assert.deepEqual(boonOptionsFor(b1, site), boonOptionsFor(b2, site));
  assert.equal(boonOptionsFor(b1, site).length, 3);

  b1.boons!.pending = { campId: site, options: boonOptionsFor(b1, site), fair: true };
  assert.equal(advanceBattle(b1, b1.gameMs + 500).length, 0, 'battle pauses while boon modal is open');
  assert.equal(resolvePendingBoon(b1, 'all'), false, 'fair mode forbids claiming all 3 boons');
  assert.equal(resolvePendingBoon(b1, b1.boons!.pending.options[0]!), true);
  assert.equal(b1.boons!.pending, undefined);
});

test('Phase 1: non-fair mode allows claiming all 3 boons once via boon-all', () => {
  const topo = { version: PRESET_TOPOLOGY, template: 'radial' as const, seed: PRESET_SEEDS.radial };
  const b = createBattle('A01', { id: 'norm-1', topology: topo, boonsEnabled: true, fair: false });
  const site = b.boons!.sites[0]!;
  const opts = boonOptionsFor(b, site);
  b.boons!.pending = { campId: site, options: opts, fair: false };
  assert.equal(resolvePendingBoon(b, 'all'), true);
  assert.equal(b.boons!.allClaimed, true);
  assert.equal(b.boons!.taken?.P?.length, 3);
});

test('Phase 2 & 3: Rank Road claiming, Strategy Chest drawing, daily share draw, and 5-star trial work end-to-end', async () => {
  const storage = memoryPort();
  const notes: string[] = [];
  const session = new GameSession({
    storage,
    now: () => 1700000000000,
    random: () => 0.1,
    notify: msg => notes.push(msg),
    events: () => {},
    ads: new MockAdService('completed'),
    rewardsEnabled: true,
  });
  await session.load();
  session.profile!.tutorialFirstWins = ['L01', 'L02', 'L03', 'L04'];
  session.profile!.firstDragCompleted = true;

  // Lv.1 milestone is immediately claimable for a brand new commander
  assert.ok(claimableRankLevels(session.profile!.highestRankPoints, session.profile!.claimedRankLevels).includes(1));
  assert.equal(RANK_ROAD_REWARDS.length, 10);

  // Claim Lv.1 chest -> grants 30 shards + 10 bonus merit
  const claimed = await session.claimRankMilestone(1, false);
  assert.equal(claimed, true);
  assert.equal(session.profile!.strategyShards, 30);
  assert.equal(await session.claimRankMilestone(1, false), false, 'duplicate claim blocked');

  // Draw strategy chest with 30 shards -> unlocks or upgrades star
  const rolled = await session.drawStrategyChest('shards');
  assert.ok(rolled);
  assert.equal(session.profile!.strategyShards, 0);
  assert.ok(session.profile!.unlockedActiveManeuvers.includes(rolled!.cardId));

  // Daily share free draw works once per Beijing day
  const freeRoll = await session.drawStrategyChest('share');
  assert.ok(freeRoll);
  assert.equal(await session.drawStrategyChest('share'), null, 'second share draw same day blocked');

  // Activate 5-star trial strategy
  const trialOk = await session.activateTrialStrategy('ambush', 'ad');
  assert.equal(trialOk, true);
  assert.equal(session.profile!.trialStrategy, 'ambush');

  // Star cooldown multiplier applies in normal mode and is neutral (1) in fair mode
  assert.ok(starCooldownMultiplier({ ambush: MAX_STRATEGY_STAR }, 'ambush', false) < 1);
  assert.equal(starCooldownMultiplier({ ambush: MAX_STRATEGY_STAR }, 'ambush', true), 1);
  assert.equal(CHEST_DRAW_COST, 30);
  assert.ok(boonSitesForBattle(createBattle('A01', { id: 'x' })).length >= 1);
  assert.ok(notes.length >= 3);
});
