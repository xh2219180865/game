import test from 'node:test';
import assert from 'node:assert/strict';
import { BOON_BY_ID, initBattleBoons, resolvePendingBoon } from '../src/core/boons.ts';
import { CHEST_DRAW_COST, DRAW_POOL, starCooldownMultiplier } from '../src/core/strategy-growth.ts';
import { TACTICS } from '../src/core/tactics.ts';
import { dailyCode } from '../src/core/campaign.ts';
import { RAMPART } from '../src/core/config.ts';
import { SKINS } from '../src/core/cosmetics.ts';
import { COMBOS } from '../src/core/strategy-combos.ts';
import { createBattle } from '../src/core/battle.ts';
import { syncUnlocks } from '../src/core/progress.ts';
import { GameSession } from '../src/app/session.ts';
import { GameView } from '../src/render/game.ts';
import { ComboCinematic } from '../src/render/combo-cinematic.ts';
import { drawTerrain } from '../src/render/terrain.ts';

function recordingCtx() {
  const texts: string[] = [];
  const stops: string[] = [];
  const state: Record<string, unknown> = { globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get(t, key) {
      if (key in t) return t[String(key)];
      if (key === 'measureText') return (s: string) => ({ width: [...s].length * 8 });
      if (key === 'fillText') return (s: string) => { texts.push(String(s)); };
      if (key === 'createLinearGradient' || key === 'createRadialGradient') {
        return () => ({ addColorStop(_o: number, c: string) { stops.push(c); } });
      }
      return () => {};
    },
    set(t, key, value) {
      t[String(key)] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts, stops, clear: () => { texts.length = 0; stops.length = 0; } };
}

async function bootSession(rewardsEnabled = false) {
  const now = Date.UTC(2026, 4, 18, 4, 0, 0);
  const data = new Map<string, string>();
  const notes: string[] = [];
  const session = new GameSession({
    storage: {
      async read(k) { return data.get(k) ?? null; },
      async write(k, v) { data.set(k, v); },
      async remove(k) { data.delete(k); },
    },
    now: () => now,
    random: () => 0.25,
    notify: m => notes.push(m),
    events: () => {},
    rewardsEnabled,
    boonsEnabled: true,
    ads: rewardsEnabled ? { mode: 'mock', watch: async () => 'completed' } : undefined,
  });
  await session.load();
  session.profile!.firstDragCompleted = true;
  session.profile!.tutorialFirstWins = ['L01'];
  session.profile!.conquest = { inherited: 3, best: {} };
  syncUnlocks(session.profile!);
  return { session, notes };
}

test('#01: settings page at 320x568 compacts rows (>=44px) and renders bottom scroll cue until scrolled to end', async () => {
  const { session } = await bootSession();
  session.page = 'settings';
  const rec = recordingCtx();
  const view = new GameView(rec.ctx, session);
  view.viewport = { width: 320, height: 568, top: 48, bottom: 12 };
  view.draw(1000);
  assert.ok(rec.texts.includes('↓ 下滑查看更多'), 'should show scroll cue when settings overflows 320x568');
  for (const r of view.regions) {
    if (r.id === 'back') continue;
    assert.ok(r.h >= 44, `region ${r.id} height ${r.h} should be >= 44px`);
  }
  view.wheel(400);
  rec.clear();
  view.draw(1200);
  assert.ok(!rec.texts.includes('↓ 下滑查看更多'), 'scroll cue should hide at bottom');
});

test('#04: iron-bastion boon description dynamically reflects RAMPART.durationMs', () => {
  assert.ok(
    BOON_BY_ID['iron-bastion'].desc.includes(`${RAMPART.durationMs / 1000} 秒铁壁护盾`),
    `expected ${RAMPART.durationMs / 1000}s in desc, got: ${BOON_BY_ID['iron-bastion'].desc}`,
  );
});

test('#05: 12-city A02 map tightens horizontal inset for edge-swipe safety while A01 stays exact', async () => {
  const { session } = await bootSession();
  session.selectMap('pass', 'preset');
  const started = await session.start('A02');
  assert.equal(started, true);
  const rec = recordingCtx();
  const view = new GameView(rec.ctx, session);
  view.viewport = { width: 390, height: 844, top: 44, bottom: 34 };
  view.draw(1000);
  const xs = session.match!.battle.camps.map(c => {
    const r = view.regions.find(reg => reg.id === c.id);
    return r ? r.x + r.w / 2 : 195;
  });
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  assert.ok(minX >= 45, `A02 leftmost city center ${minX} should clear edge swipe zone`);
  assert.ok(maxX <= 345, `A02 rightmost city center ${maxX} should clear edge swipe zone`);
});

test('#06 & #17: legion skin palette distinguishes dragon from yellow enemy faction and improves silver/obsidian contrast', () => {
  const byId = Object.fromEntries(SKINS.map(s => [s.id, s.color]));
  assert.notEqual(byId.dragon, '#FFDA75');
  assert.equal(byId.dragon, '#FF8A3D');
  assert.equal(byId.silver, '#8EC8D4');
  assert.equal(byId.obsidian, '#E8C06E');
  assert.equal(byId.ember, '#FF6B35');
});

test('#07: boon-all is hidden and rejected when rewardsEnabled is false, and available when rewardsEnabled is true', async () => {
  const { session: offSession } = await bootSession(false);
  assert.equal(await offSession.start('A01'), true);
  const battleOff = offSession.match!.battle;
  battleOff.boons = initBattleBoons(battleOff, false);
  battleOff.boons!.pending = { campId: battleOff.boons!.sites[0]!, options: ['cavalry-rush', 'supply-surge', 'war-drums'], fair: false };

  const recOff = recordingCtx();
  const viewOff = new GameView(recOff.ctx, offSession);
  viewOff.viewport = { width: 390, height: 844, top: 44, bottom: 34 };
  viewOff.draw(1000);
  assert.ok(!viewOff.regions.some(r => r.id === 'boon-all'), 'boon-all button must not render when rewardsEnabled=false');
  assert.equal(await offSession.chooseBoon('all'), false, 'chooseBoon("all") must return false when rewardsEnabled=false');

  const { session: onSession } = await bootSession(true);
  assert.equal(await onSession.start('A01'), true);
  const battleOn = onSession.match!.battle;
  battleOn.boons = initBattleBoons(battleOn, false);
  battleOn.boons!.pending = { campId: battleOn.boons!.sites[0]!, options: ['cavalry-rush', 'supply-surge', 'war-drums'], fair: false };

  const recOn = recordingCtx();
  const viewOn = new GameView(recOn.ctx, onSession);
  viewOn.viewport = { width: 390, height: 844, top: 44, bottom: 34 };
  viewOn.draw(1000);
  assert.ok(viewOn.regions.some(r => r.id === 'boon-all'), 'boon-all button should render when rewardsEnabled=true');
  assert.equal(await onSession.chooseBoon('all'), true, 'chooseBoon("all") should succeed when rewardsEnabled=true');
});

test('#09: ComboCinematic queues back-to-back Tier-3 combos instead of swallowing the second combo', () => {
  const cinematic = new ComboCinematic();
  const battle = createBattle('A01', { id: 'combo-q' });
  battle.gameMs = 1300;
  cinematic.consume(battle, [
    { id: 1, atMs: 1000, type: 'card', faction: 'P', targetId: battle.camps[0]!.id, combo: 'firestorm' },
    { id: 2, atMs: 1200, type: 'card', faction: 'P', targetId: battle.camps[1]!.id, combo: 'fortress' },
  ]);
  const rec = recordingCtx();
  const project = (x: number, y: number) => ({ x, y });
  battle.gameMs = 1500;
  cinematic.draw(rec.ctx, battle, 390, 844, 44, 700, false, project);
  assert.ok(rec.texts.some(t => t.includes(COMBOS.firestorm[0])), `first combo (${COMBOS.firestorm[0]}) should play first`);

  rec.clear();
  battle.gameMs = 2200; // past first combo's 1100ms duration
  cinematic.draw(rec.ctx, battle, 390, 844, 44, 700, false, project);
  assert.ok(rec.texts.some(t => t.includes(COMBOS.fortress[0])), `queued second combo (${COMBOS.fortress[0]}) should play immediately after first`);
});

test('#10: A04 (Guandu) and A06 (Hulao) apply distinct atmospheric lighting washes', () => {
  const stopsFor = (mapId: string) => {
    const rec = recordingCtx();
    drawTerrain(rec.ctx, 390, 844, [], mapId, [], true);
    return rec.stops;
  };
  const a01 = stopsFor('A01');
  const a04 = stopsFor('A04');
  const a06 = stopsFor('A06');
  assert.ok(a04.includes('#D9943E2E'), 'A04 should include autumn dusk amber wash');
  assert.ok(a06.includes('#A63A242E'), 'A06 should include iron-crimson pass wash');
  assert.notDeepEqual(a04, a01);
  assert.notDeepEqual(a06, a01);
});

test('Missed #1: quickGuide chapter 3 copy matches state-window combo rules', async () => {
  const { session } = await bootSession();
  session.page = 'settings';
  const rec = recordingCtx();
  const view = new GameView(rec.ctx, session);
  view.viewport = { width: 390, height: 844, top: 44, bottom: 34 };
  view.draw(1000);
  const about = view.regions.find(r => r.id === 'about');
  assert.ok(about, 'about button should exist in settings');
  view.down(1, about!.x + about!.w / 2, about!.y + about!.h / 2);
  view.up(1, about!.x + about!.w / 2, about!.y + about!.h / 2);
  view.draw(1100);
  const ch3 = view.regions.find(r => r.id === 'about-chapter-2');
  assert.ok(ch3, 'chapter 3 tab should exist');
  view.down(1, ch3!.x + ch3!.w / 2, ch3!.y + ch3!.h / 2);
  view.up(1, ch3!.x + ch3!.w / 2, ch3!.y + ch3!.h / 2);
  rec.clear();
  view.draw(1200);
  assert.ok(rec.texts.some(t => t.includes('6 秒窗口或状态期间搭配特定两策')), `expected updated combo copy, got: ${rec.texts.join(' | ')}`);
  assert.ok(!rec.texts.some(t => t.includes('6 秒内按序施放特定两策')), 'old copy should not remain');
});

test('Missed #3: campSummary highlights fire suppression with remaining seconds and warning color', async () => {
  const { session } = await bootSession();
  assert.equal(await session.start('A01'), true);
  const battle = session.match!.battle;
  const target = battle.camps.find(c => !c.ability) ?? battle.camps[0]!;
  target.owner = 'P';
  target.garrison = 20;
  target.feintUntil = battle.gameMs + 4200;

  const styles: Array<{ text: string; fillStyle: unknown }> = [];
  const state: Record<string, unknown> = { globalAlpha: 1, fillStyle: '' };
  const ctx = new Proxy(state, {
    get(t, key) {
      if (key in t) return t[String(key)];
      if (key === 'measureText') return (s: string) => ({ width: [...s].length * 8 });
      if (key === 'fillText') return (s: string) => { styles.push({ text: String(s), fillStyle: t.fillStyle }); };
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, key, value) { t[String(key)] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;

  const view = new GameView(ctx, session);
  view.viewport = { width: 390, height: 844, top: 44, bottom: 34 };
  view.draw(1000);
  const p = (view as unknown as { point(c: typeof target): { x: number; y: number } }).point(target);
  view.down(1, p.x, p.y);
  view.up(1, p.x, p.y);
  styles.length = 0;
  view.draw(1200);
  const warn = styles.find(s => s.text.includes('火攻压制中') && s.text.includes('余 5 秒'));
  assert.ok(warn, `expected fire suppression countdown in popover, got: ${styles.map(s => s.text).join(' | ')}`);
  assert.equal(warn!.fillStyle, '#FF9B73', 'suppressed detail should use coral warning color');
});

test('Missed #4: core resolvePendingBoon rejects "all" when battle is created with rewardsEnabled=false', () => {
  const battleOff = createBattle('A01', { id: 'boon-off', boonsEnabled: true, fair: false, rewardsEnabled: false });
  assert.ok(battleOff.boons, 'boons should initialize');
  assert.equal(battleOff.boons!.allowAll, false);
  battleOff.boons!.pending = { campId: battleOff.boons!.sites[0]!, options: ['cavalry-rush', 'supply-surge', 'war-drums'], fair: false };
  assert.equal(resolvePendingBoon(battleOff, 'all'), false, 'core state machine must reject "all" when rewardsEnabled=false');

  const battleOn = createBattle('A01', { id: 'boon-on', boonsEnabled: true, fair: false, rewardsEnabled: true });
  assert.equal(battleOn.boons!.allowAll, true);
  battleOn.boons!.pending = { campId: battleOn.boons!.sites[0]!, options: ['cavalry-rush', 'supply-surge', 'war-drums'], fair: false };
  assert.equal(resolvePendingBoon(battleOn, 'all'), true, 'core state machine should allow "all" when rewardsEnabled=true');
});

test('boon cards isolate input, freeze through pause and resolve just once after confirmation', async () => {
  const { session } = await bootSession(true);
  assert.ok(await session.start('A01'));
  const b = session.match!.battle, boons = b.boons!;
  boons.allowAll = false;
  boons.pending = { campId: boons.sites[0]!, options: ['war-drums', 'fire-fury', 'iron-bastion'], fair: false };
  const rec = recordingCtx(), view = new GameView(rec.ctx, session);
  view.viewport = { width: 320, height: 568, top: 47, bottom: 34 };
  view.draw(0);view.draw(500);
  const cards = view.regions;
  assert.equal(cards.length, 3);
  assert.ok(cards.every((r,i) => r.id.startsWith('boon-pick-') && r.y>=47 && r.y+r.h<=534 &&
    r.w>=44 && r.x>=0 && r.x+r.w<=320 && (!i || cards[i-1]!.x+cards[i-1]!.w<r.x)));
  assert.ok(rec.texts.includes(`${RAMPART.durationMs/1000} 秒铁壁护盾`));
  assert.equal(await session.chooseBoon('all'), false);
  assert.equal(await session.chooseBoon('supply-surge',true), false);
  view.down(1,160,100);view.up(1,160,100);assert.equal(view.selected,null);
  cards[0]!.run();cards[1]!.run();
  view.draw(2000);assert.ok(boons.pending,'drawing alone cannot grant a reward');
  session.tick(80);assert.equal(session.confirmingBoon?.progress,.5);
  await session.pause();session.tick(250);await session.resume();
  assert.equal(session.confirmingBoon?.progress,.5);
  session.tick(80);
  assert.equal(session.match!.battle.gameMs,b.gameMs);
  assert.deepEqual(session.match!.battle.boons?.taken?.P,['war-drums']);
  assert.equal(session.match!.battle.boons?.pending,undefined);
});

test('reduced motion skips the boon delay and fair play never offers take-all', async () => {
  const {session}=await bootSession(true);
  session.profile!.settings.reducedMotion=true;
  assert.ok(await session.start('A01'));
  const boons=session.match!.battle.boons!;
  boons.pending={campId:boons.sites[0]!,options:['iron-bastion','cavalry-rush','supply-surge'],fair:true};
  const v=new GameView(recordingCtx().ctx,session);
  v.viewport={width:390,height:844,top:47,bottom:34};v.draw(0);
  assert.equal(v.regions.length,3);
  assert.equal(await session.chooseBoon('all'),false);
  v.regions[0]!.run();
  assert.deepEqual(boons.taken?.P,['iron-bastion']);
  assert.equal(boons.pending,undefined);
});

test('daily invitation states the daily rules without a fair-mode toggle',async()=>{
  const {session}=await bootSession();
  assert.ok(session.receiveChallenge(dailyCode(session.today)));
  const v=new GameView(recordingCtx().ctx,session);
  v.viewport={width:320,height:568,top:47,bottom:34};v.draw(0);
  assert.equal(v.modal?.title,'每日挑战帖');
  assert.match(v.modal!.body,/周兵法生效/);
  assert.doesNotMatch(v.modal!.body,/公平切磋|娱乐场/);
  assert.ok(v.regions.every(r=>r.y>=47&&r.y+r.h<=534));
});

test('compact preparation keeps six equipped cards and both duration targets above the footer',async()=>{
  const {session}=await bootSession();
  assert.ok(session.selectMap('radial','preset'));
  session.page='prepare';
  const v=new GameView(recordingCtx().ctx,session);
  v.viewport={width:320,height:568,top:47,bottom:34};v.draw(0);
  const cards=v.regions.filter(r=>r.id.startsWith('equipped-'));
  const segments=v.regions.filter(r=>r.id.startsWith('prepare-duration'));
  const footer=v.regions.find(r=>r.id==='prepare-combos')!;
  assert.equal(cards.length,6);assert.equal(segments.length,2);
  assert.ok([...cards,...segments].every(r=>r.y>=47&&r.y+r.h<=footer.y&&r.w>=44&&r.h>=44));
  assert.ok(segments[0]!.x+segments[0]!.w<=segments[1]!.x);
  const best={won:true,rank:1,camps:6,troops:150,atMs:180000};
  session.profile!.conquest!.best={poisson:best,guandu:best,chibi:best};
  for(const template of ['radial','pass','poisson','guandu','chibi','hulao'] as const){
    assert.ok(session.selectMap(template,'preset'));
    v.wheel(-10000);v.draw(100);
    const cities=v.regions.filter(r=>r.id.startsWith('preview-'));
    assert.equal(cities.length,session.formalPreview.camps.length);
    for(const [index,a] of cities.entries())for(const b of cities.slice(index+1)){
      assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,`${a.id} overlaps ${b.id}`);
    }
    v.wheel(10000);v.draw(200);
    assert.equal(v.regions.filter(r=>r.id.startsWith('equipped-')&&r.h>=44).length,6);
  }
});

for(const reduced of [false,true])test(`vault reveals the awarded star and its real cooldown, reduced=${reduced}`, async()=>{
  const {session}=await bootSession(), p=session.profile!;
  p.unlockedActiveManeuvers=[...DRAW_POOL];p.strategyShards=CHEST_DRAW_COST;p.settings.reducedMotion=reduced;
  const rec=recordingCtx(),v=new GameView(rec.ctx,session);
  session.page='ranks';v.viewport={width:320,height:568,top:47,bottom:34};v.draw(0);
  v.regions.find(r=>r.id==='profile-vault')!.run();v.draw(100);
  for(let i=0;i<100&&!v.regions.some(r=>r.id==='vault-draw');i++){v.wheel(20);v.draw(101+i);}
  v.regions.find(r=>r.id==='vault-draw')!.run();await new Promise(r=>setImmediate(r));
  rec.clear();v.draw(300);
  const card=v.modal!.showcase!.cardId,base=TACTICS[card].cooldown;
  assert.equal(session.profile!.strategyStars![card],2);
  assert.equal(v.modal!.emphasis,`冷却 ${base/1000}s → ${Math.round(base*starCooldownMultiplier({[card]:2},card))/1000}s`);
  assert.equal(rec.texts.filter(t=>t==='★').length,reduced?2:1);
  rec.clear();v.draw(1000);
  assert.equal(rec.texts.filter(t=>t==='★').length,2);
  assert.ok(v.regions.some(r=>r.id==='modal-confirm'&&r.h>=44&&r.y+r.h<=534));
});
