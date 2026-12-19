import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { CARD_IDS } from '../src/core/progress.ts';
import { canvasRecorder } from './canvas-recorder.ts';

const NOW = Date.parse('2026-12-19T12:00:00+08:00');

async function idle(s: GameSession) {
  for (let i = 0; s.busy && i < 100; i++) await new Promise(r => setImmediate(r));
  assert.equal(s.busy, 0);
}

async function setupBattle() {
  const data = new Map<string, string>();
  const d = canvasRecorder();
  const s = new GameSession({
    storage: {
      async read(k) { return data.get(k) ?? null; },
      async write(k, v) { data.set(k, v); },
      async remove(k) { data.delete(k); },
    },
    now: () => NOW,
    random: () => 0.4,
    notify: () => {},
    events: (ev) => v.events(ev),
  });
  const v = new GameView(d.ctx, s);
  v.viewport = { width: 390, height: 844, top: 16, bottom: 16 };
  await s.load();
  s.profile!.firstDragCompleted = true;
  s.profile!.tutorialFirstWins = ['L01', 'L02', 'L03'];
  s.profile!.unlockedCardIds = [...CARD_IDS];
  await (s.selectDuration(180000), s.start('A01'));
  v.draw(0);
  const point = (id: string): [number, number] => {
    const c = s.match!.battle.camps.find(x => x.id === id)!;
    const board = (v as unknown as { board: { x: number; y: number; k: number } }).board;
    return [board.x + c.x * board.k, board.y + c.y * board.k];
  };
  return { s, v, d, point };
}

test('gameplay feel: 2x speed toggle doubles simulation step and yields cleanly to slow-aim', async () => {
  const { s, v } = await setupBattle();
  assert.equal(s.fastForward, false);
  const btn = v.regions.find(r => r.id === 'speed-toggle');
  assert.ok(btn, 'speed-toggle button exists in timed battle HUD');
  btn.run();
  assert.equal(s.fastForward, true);
  const before = s.match!.battle.gameMs;
  s.tick(100, false);
  assert.equal(s.match!.battle.gameMs - before, 200, '2x speed advances 200ms per 100ms tick');
  // Selecting a card triggers slow-aim and overrides 2x speed
  const beforeSlow = s.match!.battle.gameMs;
  s.tick(100, true);
  assert.ok(s.match!.battle.gameMs - beforeSlow < 100, 'slow-aim overrides 2x speed cleanly');
  btn.run();
  assert.equal(s.fastForward, false);
});

test('gameplay feel: multi-city chain-drag dispatches simultaneously from swept owned camps', async () => {
  const { s, v, point } = await setupBattle();
  const b = s.match!.battle;
  // Give player A01-P1 and A01-N2 (both connect to A01-N5 / A01-N4)
  const p1 = b.camps.find(c => c.id === 'A01-P1')!;
  const n2 = b.camps.find(c => c.id === 'A01-N2')!;
  n2.owner = 'P';
  p1.garrison = 20;
  n2.garrison = 20;
  v.draw(0);
  // Drag from A01-P1 -> sweep across A01-N2 -> drop on A01-N5 (central tower, neighbor of both? Wait: P1 connects to N2 and N4; N2 connects to P1, N5, E3; N4 connects to P1, N5, E1)
  // Give player A01-N2 and A01-N4, sweep N2 -> N4 -> release on A01-N5 (neighbor of BOTH N2 and N4!)
  const n4 = b.camps.find(c => c.id === 'A01-N4')!;
  n4.owner = 'P';
  n4.garrison = 20;
  v.draw(1);
  v.down(1, ...point('A01-N2'));
  v.move(1, ...point('A01-N4'));
  v.draw(2);
  v.move(1, ...point('A01-N5'));
  v.draw(3);
  v.up(1, ...point('A01-N5'));
  await idle(s);
  const sources = s.match!.battle.armies.map(a => a.sourceId).sort();
  assert.deepEqual(sources, ['A01-N2', 'A01-N4'], 'both swept owned camps dispatch simultaneously to target');
});

test('gameplay feel: defeat result surfaces 5-star revenge trial hook when no higher reward CTA is active', async () => {
  const { s, v } = await setupBattle();
  // Settle as defeat with 0 claimable rank chests so revenge trial CTA occupies the mutex slot
  s.profile!.claimedRankLevels = [1];
  const b = s.match!.battle;
  b.gameMs = 179999;
  b.hasPlayerDispatch = true;
  for (const f of b.factions) f.nextAiAtMs = 180001;
  for (const c of b.camps) {
    if (c.owner) c.garrison = c.owner === 'P' ? 0 : 30;
    if (c.nextShotAtMs !== null) c.nextShotAtMs = 180001;
  }
  s.tick(1);
  await idle(s);
  assert.equal(s.page, 'result');
  v.draw(0);
  const revenge = v.regions.find(r => r.id === 'result-revenge-trial');
  assert.ok(revenge, 'defeat screen shows 5-star revenge trial button');
  assert.match(revenge.label, /借5★.*复仇再战/);
});
