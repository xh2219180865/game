import {loadPaintedFixture} from './painted-fixture.ts';
import {marchingSoldier} from '../src/render/art.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PNG } from 'pngjs';
import { BANNERS, SKINS, bannerOpen, syncCosmetics, syncResultUnlocks } from '../src/core/cosmetics.ts';
import { freshProfile, commanderProgress } from '../src/core/progress.ts';
import type { TroopType } from '../src/core/types.ts';
import { ART_SOURCES } from '../src/render/assets.ts';
import { SUBPACKAGE_ART_PATHS } from '../src/render/subpackage-art.ts';
import { drawBannerCaptureBurst, drawCosmeticTrail, drawRankBannerArt, drawSkinCampAura, drawUnitSkinAura } from '../src/render/cosmetics.ts';
import { shotAccent } from '../src/render/tactical-art.ts';
import { canvasRecorder } from './canvas-recorder.ts';

const TROOPS: readonly TroopType[] = ['infantry', 'archer', 'cavalry', 'guard'];

test('all 4 troop classes across all 5 legion skins keep Canvas save/restore balanced', () => {
  const rec = canvasRecorder();
  for (const skin of SKINS) {
    for (const troop of TROOPS) {
      for (const reduced of [false, true]) {
        drawUnitSkinAura(rec.ctx, 180, 320, troop, skin.id, 1200, reduced, 1);
        drawCosmeticTrail(rec.ctx, 180, 320, 0.4, skin.id, 1200, reduced, troop);
        assert.equal(rec.depth(), 0, `${skin.id}/${troop}/${reduced}`);
      }
    }
    drawSkinCampAura(rec.ctx, 180, 320, 2, skin.id, 1200, false, 1);
    shotAccent(rec.ctx, { x: 120, y: 260 }, { x: 240, y: 210 }, 'P', 120, true, false, false, skin.id);
    assert.equal(rec.depth(), 0, `camp/shot ${skin.id}`);
  }
  // Invalid inputs must not throw or leave unbalanced Canvas state.
  drawUnitSkinAura(rec.ctx, NaN, 100, 'cavalry', 'dragon', 100, false, 1);
  drawRankBannerArt(rec.ctx, 0, 0, 0, 0, 'dragon', 100, false);
  drawBannerCaptureBurst(rec.ctx, 100, 100, 'dragon', -10, false, 1);
  assert.equal(rec.depth(), 0);
});

test('all 6 rank banners render capture bursts and unlock strictly by rank merit with zero stat inflation', () => {
  const rec = canvasRecorder();
  const p = freshProfile(1796356800000, 'banner-test');
  assert.equal(BANNERS.length, 6);
  for (const b of BANNERS) {
    for (const reduced of [false, true]) {
      drawRankBannerArt(rec.ctx, 40, 60, 48, 64, b.id, 1500, reduced);
      drawBannerCaptureBurst(rec.ctx, 160, 220, b.id, 360, reduced, 1);
      assert.equal(rec.depth(), 0, `${b.id}/${reduced}`);
    }
    // Check merit boundary & nextBanner progression.
    if (b.merit > 0) {
      p.highestRankPoints = b.merit - 1;
      assert.equal(bannerOpen(p.cosmetics, b.id, p.highestRankPoints), false);
      const before = commanderProgress(p.highestRankPoints);
      assert.equal(before.nextBanner?.id, b.id);
      p.highestRankPoints = b.merit;
      const changed = syncCosmetics(p);
      assert.equal(bannerOpen(p.cosmetics, b.id, p.highestRankPoints), true);
      assert.ok(p.cosmetics.unlockedBanners?.includes(b.id));
      assert.equal(changed, true);
    }
  }
  // Settlement unlock hook populates newBanners once.
  const q = freshProfile(1796356800000, 'banner-settle');
  q.highestRankPoints = 30;
  const dummyResult = { newCosmetics: [] as string[], newBanners: undefined as typeof BANNERS[number]['id'][] | undefined } as Parameters<typeof syncResultUnlocks>[1];
  syncResultUnlocks(q, dummyResult);
  assert.deepEqual(dummyResult.newBanners, ['ember']);
  for(const item of [...BANNERS,...SKINS]){
    assert.equal('bonus' in item,false);
    assert.doesNotMatch(item.detail,/%/);
  }
});

test('rank-banners PNG atlas is a valid 3x2 transparent sheet shipped in the WeChat subpackage', async () => {
  assert.ok(SUBPACKAGE_ART_PATHS.includes(ART_SOURCES['rank-banners']));
  const png = PNG.sync.read(await readFile(new URL('../' + ART_SOURCES['rank-banners'], import.meta.url)));
  assert.equal(png.width, 768);
  assert.equal(png.height, 512);
  // Corner pixels of every 256x256 cell must be transparent (no opaque white box halo).
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 3; col++) {
      const idx = ((r * 256) * png.width + col * 256) * 4;
      assert.equal(png.data[idx + 3], 0, `cell ${r},${col} top-left alpha`);
    }
  }
});

test('the sixteen unlocked troop portraits and eighteen silk frames have independent, bounded cuts',async()=>{
  await loadPaintedFixture();
  const d=canvasRecorder(),cuts=new Set<string>();let last='';
  d.ctx.drawImage=(image,...coords:number[])=>{
    const {src,width,height}=image as HTMLImageElement;
    const [x,y,w,h]=coords;
    assert.ok(x!>=0&&y!>=0&&w!>0&&h!>0&&x!+w!<=width&&y!+h!<=height,src);
    last=src+':'+coords.slice(0,4).join(',');cuts.add(last);
  };
  for(const skin of SKINS.slice(1))for(const unit of TROOPS){
    marchingSoldier(d.ctx,100,100,unit,'P',1,0,0,1,0,skin.id);
    assert.ok(last.startsWith(ART_SOURCES.legions));
  }
  assert.equal(cuts.size,16);
  for(const banner of BANNERS){
    const draw=(time:number,reduced=false)=>{
      assert.ok(drawRankBannerArt(d.ctx,0,0,60,45,banner.id,time,reduced));
      assert.ok(last.startsWith(ART_SOURCES.flags));return last;
    };
    const first=draw(0),second=draw(215),third=draw(430);
    assert.equal(new Set([first,second,third]).size,3);
    assert.equal(draw(645),second);assert.equal(draw(430,true),first);
  }
  assert.equal(cuts.size,34);assert.equal(d.depth(),0);
});
