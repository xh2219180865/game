import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, applyBattleAction, advanceBattle, factionOf } from '../src/core/battle.ts';
import { dispatchRoute } from '../src/core/dispatch.ts';
import { battleMap, neighbors } from '../src/core/maps.ts';
import { roadId } from '../src/core/maneuvers.ts';
import { preset } from '../src/core/conquest.ts';
import { BASE_ACTIVE_IDS } from '../src/core/config.ts';
import { validateBattle } from '../src/app/validation.ts';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { loadFourSideProfile } from './four-side-fixture.ts';
import { canvasRecorder } from './canvas-recorder.ts';

import { weaponOf, weaponInterval, STONE } from '../src/core/city-abilities.ts';

function findTriangle(b: ReturnType<typeof createBattle>): [string, string, string] {
  const camps = b.camps;
  const dist = (id1: string, id2: string) => {
    const c1 = camps.find(c => c.id === id1)!, c2 = camps.find(c => c.id === id2)!;
    return Math.hypot(c1.x - c2.x, c1.y - c2.y);
  };
  let best: { tri: [string, string, string]; ratio: number } | null = null;
  for (const a of camps) {
    const na = neighbors(b, a.id);
    for (const bid of na) {
      for (const cid of na) {
        if (bid === cid) continue;
        if (neighbors(b, bid).includes(cid)) {
          // Prefer a triangle where A—C is long relative to A—B + B—C so ambush on A—C makes A—B—C strictly faster.
          const ratio = dist(a.id, cid) / (dist(a.id, bid) + dist(bid, cid));
          if (!best || ratio > best.ratio) best = { tri: [a.id, bid, cid], ratio };
        }
      }
    }
  }
  if (!best) throw new Error('No triangle found in map ' + battleMap(b).id);
  return best.tri;
}

function triangleFixture(slowDirect = true) {
  const b = createBattle('A03', { strategyLoadout: BASE_ACTIVE_IDS, id: 'route-choice', topology: preset('poisson'), ruleRevision: '1.8' });
  const [A, B, C] = findTriangle(b);
  for (const camp of b.camps) {
    if (camp.id === A) { camp.owner = 'P'; camp.garrison = 40; }
    else if (camp.id === B) { camp.owner = 'P'; camp.garrison = 10; }
    else if (camp.id === C) { camp.owner = 'E1'; camp.garrison = 20; }
    if (camp.owner && camp.owner !== 'P') camp.feintUntil = 200000;
    const weapon = weaponOf(b, camp);
    camp.nextShotAtMs = weapon && camp.owner ? b.gameMs + weaponInterval(weapon, 1) : null;
    camp.nextSiegeAtMs = weapon === 'stone' && camp.owner ? b.gameMs + STONE.siegeMs : undefined;
  }
  for (const f of b.factions) {
    f.eliminated = !b.camps.some(c => c.owner === f.id);
    f.nextAiAtMs = 240001;
  }
  if (slowDirect) {
    // Triggered enemy ambush on A—C makes A—B—C faster than direct A—C.
    b.maneuverVersion = 1;
    b.ambushes = [{ roadId: roadId(A, C), faction: 'E1', untilMs: 200000, triggered: true }];
  }
  return { b, A, B, C };
}

async function sessionFixture(slowDirect = true) {
  const data = new Map<string, string>();
  const now = 1796263200000;
  const s = new GameSession({
    storage: {
      async read(k) { return data.get(k) ?? null; },
      async write(k, v) { data.set(k, v); },
      async remove(k) { data.delete(k); },
    },
    now: () => now,
    random: () => 0.694,
    notify: () => {},
    events: () => {},
  });
  await loadFourSideProfile(s);
  for (const id of BASE_ACTIVE_IDS) s.profile!.strategies[id].charges = 2;
  await s.startFormal();
  const { b, A, B, C } = triangleFixture(slowDirect);
  b.id = s.match!.battle.id;
  b.aiStage = 3;
  s.profile!.activeMatch!.battle = b;
  return { s, A, B, C };
}

async function idle(s: GameSession) {
  while (s.busy) await new Promise(r => setImmediate(r));
}

test('directOnly forces direct A→C even when A→B→C is faster, while default preserves fastest path', () => {
  const { b, A, B, C } = triangleFixture(true);
  const source = b.camps.find(c => c.id === A)!;
  const target = b.camps.find(c => c.id === C)!;
  const actor = factionOf(b, 'P')!;

  const autoRoute = dispatchRoute(b, source, target, actor, false);
  assert.ok(autoRoute);
  assert.deepEqual(autoRoute.stops.map(c => c.id), [A, B, C]);

  const directRoute = dispatchRoute(b, source, target, actor, false, true);
  assert.ok(directRoute);
  assert.deepEqual(directRoute.stops.map(c => c.id), [A, C]);

  const res = applyBattleAction(b, { kind: 'dispatch', faction: 'P', sequence: 1, sourceId: A, targetId: C, directOnly: true });
  assert.ok(res.ok);
  assert.equal(b.armies.length, 1);
  assert.equal(b.armies[0]!.targetId, C);
  assert.equal(b.armies[0]!.route, undefined);
  validateBattle(b);
});

test('viaId forces A→B→C even when direct A→C is faster, and advances through B to C', () => {
  const { b, A, B, C } = triangleFixture(false);
  const source = b.camps.find(c => c.id === A)!;
  const target = b.camps.find(c => c.id === C)!;
  const actor = factionOf(b, 'P')!;

  const autoRoute = dispatchRoute(b, source, target, actor, false);
  assert.ok(autoRoute);
  assert.deepEqual(autoRoute.stops.map(c => c.id), [A, C]);

  const viaRoute = dispatchRoute(b, source, target, actor, false, false, B);
  assert.ok(viaRoute);
  assert.deepEqual(viaRoute.stops.map(c => c.id), [A, B, C]);

  const res = applyBattleAction(b, { kind: 'dispatch', faction: 'P', sequence: 1, sourceId: A, targetId: C, viaId: B });
  assert.ok(res.ok);
  assert.equal(b.armies.length, 1);
  assert.equal(b.armies[0]!.targetId, B);
  assert.deepEqual(b.armies[0]!.route?.ids, [A, B, C]);
  validateBattle(b);

  advanceBattle(b, b.armies[0]!.arrivalAtMs);
  assert.equal(b.armies[0]!.sourceId, B);
  assert.equal(b.armies[0]!.targetId, C);
  assert.equal(b.armies[0]!.remainingCount, 20);
  assert.ok(b.camps.find(c => c.id === B)!.garrison < 25);
  validateBattle(b);
});

test('invalid viaId combinations are rejected cleanly', () => {
  const { b, A, B, C } = triangleFixture(false);
  const before = structuredClone(b);
  assert.equal(applyBattleAction(b, { kind: 'dispatch', faction: 'P', sequence: 1, sourceId: A, targetId: C, directOnly: true, viaId: B }).ok, false);
  assert.deepEqual(b, before);

  b.camps.find(c => c.id === B)!.owner = 'E1';
  const beforeEnemy = structuredClone(b);
  assert.equal(applyBattleAction(b, { kind: 'dispatch', faction: 'P', sequence: 1, sourceId: A, targetId: C, viaId: B }).ok, false);
  assert.deepEqual(b, beforeEnemy);
});

test('GameView: straight drag A→C chooses direct route even when A→B→C is faster', async () => {
  const { s, A, C } = await sessionFixture(true);
  const d = canvasRecorder();
  const v = new GameView(d.ctx, s);
  v.viewport = { width: 390, height: 844, top: 16, bottom: 12 };
  v.draw(0);
  const pt = (id: string) => (v as any).point(s.match!.battle.camps.find(c => c.id === id)!);
  const pA = pt(A), pC = pt(C);

  v.down(1, pA.x, pA.y);
  v.move(1, (pA.x + pC.x) / 2, (pA.y + pC.y) / 2);
  v.draw(50);
  v.move(1, pC.x, pC.y);
  v.draw(100);
  v.up(1, pC.x, pC.y);
  await idle(s);

  const armies = s.match!.battle.armies;
  assert.equal(armies.length, 1);
  assert.equal(armies[0]!.sourceId, A);
  assert.equal(armies[0]!.targetId, C);
  assert.equal(armies[0]!.route, undefined);
});

test('GameView: curved drag closer to B→C switches live to via-B route and back to direct', async () => {
  const { s, A, B, C } = await sessionFixture(false);
  const d = canvasRecorder();
  const v = new GameView(d.ctx, s);
  const snaps: string[] = [];
  v.haptic = (e) => { if (e === 'snap') snaps.push(e); };
  v.viewport = { width: 390, height: 844, top: 16, bottom: 12 };
  v.draw(0);
  const pt = (id: string) => (v as any).point(s.match!.battle.camps.find(c => c.id === id)!);
  const pA = pt(A), pB = pt(B), pC = pt(C);

  // Offset 18px from C toward A (on the direct road side) vs toward B (on the B—C road side).
  const toward = (from: { x: number; y: number }, to: { x: number; y: number }, dist: number) => {
    const len = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: from.x + (to.x - from.x) / len * dist, y: from.y + (to.y - from.y) / len * dist };
  };
  const directSide = toward(pC, pA, 18);
  const viaSide = toward(pC, pB, 18);

  v.down(1, pA.x, pA.y);
  // First approach on the direct side of C.
  v.move(1, directSide.x, directSide.y);
  v.draw(50);
  assert.equal((v as any).gesture.routePref.directOnly, true);
  const snapsAfterDirect = snaps.length;

  // Nudge finger to the B—C side of C: switches live to via B with haptic snap.
  v.move(1, viaSide.x, viaSide.y);
  v.draw(100);
  assert.equal((v as any).gesture.routePref.directOnly, false);
  assert.equal((v as any).gesture.routePref.viaId, B);
  assert.ok(snaps.length > snapsAfterDirect);

  // Release on C center: keeps via B route.
  v.up(1, pC.x, pC.y);
  await idle(s);

  const armies = s.match!.battle.armies;
  assert.equal(armies.length, 1);
  assert.equal(armies[0]!.sourceId, A);
  assert.equal(armies[0]!.targetId, B);
  assert.deepEqual(armies[0]!.route?.ids, [A, B, C]);
});

test('GameView: quick-swipe through friendly B (garrison >= 2) to C preserves multi-city coordinated dispatch', async () => {
  const { s, A, B, C } = await sessionFixture(true);
  const d = canvasRecorder();
  const v = new GameView(d.ctx, s);
  v.viewport = { width: 390, height: 844, top: 16, bottom: 12 };
  v.draw(0);
  const pt = (id: string) => (v as any).point(s.match!.battle.camps.find(c => c.id === id)!);
  const pA = pt(A), pB = pt(B), pC = pt(C);

  v.down(1, pA.x, pA.y);
  v.move(1, pB.x, pB.y);
  v.draw(60); // Quick swipe (< 220ms relay dwell)
  v.move(1, pC.x, pC.y);
  v.draw(120);
  v.up(1, pC.x, pC.y);
  await idle(s);

  const armies = s.match!.battle.armies;
  assert.equal(armies.length, 2);
  assert.deepEqual(armies.map(a => `${a.sourceId}->${a.targetId}`).sort(), [`${A}->${C}`, `${B}->${C}`].sort());
  assert.ok(armies.every(a => a.route === undefined));
});
