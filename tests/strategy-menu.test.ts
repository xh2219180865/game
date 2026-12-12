import {ALL_ACTIVE_IDS,SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';
import {canvasRecorder} from './canvas-recorder.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {GameSession} from '../src/app/session.ts';
import {GameView,type Region} from '../src/render/game.ts';
import {CARD_IDS,CARDS,ALL_PASSIVE_IDS} from '../src/core/progress.ts';
import type {CardId} from '../src/core/types.ts';

const NOW=Date.parse('2026-09-19T12:00:00+08:00');
const SIZES=[[280,508],[320,568],[375,812],[430,932]] as const;
type ViewState={scroll:number;maxScroll:number;detailScroll:number;detailMaxScroll:number;librarySelection:CardId|null;cardRulesOpen:boolean};
function drawing(){const d=canvasRecorder();return {...d,marks:d.texts};}
async function harness(width:number,height:number){
  let writes=0,frame=0;const data=new Map<string,string>(),d=drawing();
  const s=new GameSession({storage:{async read(k){return data.get(k)??null;},async write(k,v){writes++;data.set(k,v);},async remove(k){writes++;data.delete(k);}},now:()=>NOW,random:()=>.3,notify:()=>{},events:()=>{}});
  const v=new GameView(d.ctx,s);v.viewport={width,height,top:60,bottom:28};await s.load();
  s.profile!.unlockedActiveManeuvers=[...SELECTABLE_ACTIVE_IDS];
  s.profile!.unlockedCardIds=[...CARD_IDS];s.profile!.activeInventory={mobilize:7,march:8,supply:9,feint:10};s.profile!.passiveLevels={farming:4,logistics:5,fortification:6};s.page='library';s.returnPage='home';
  const draw=()=>{d.marks.length=0;v.draw(++frame*200);assert.equal(d.depth(),0);};
  const find=(id:string)=>{const r=v.regions.find(r=>r.id===id);assert.ok(r,`missing ${id} at ${width}×${height}`);return r;};
  const tap=(id:string)=>{const r=find(id);v.down(1,r.x+r.w/2,r.y+r.h/2);v.up(1,r.x+r.w/2,r.y+r.h/2);};
  const snapshot=()=>({profile:JSON.stringify(s.profile),data:[...data],writes});
  const seek=(id:string)=>{v.wheel(-10000);draw();for(let i=0;i<120;i++){if(v.regions.some(r=>r.id===id))return find(id);v.wheel(12);draw();}assert.fail(`unreachable ${id}`);};
  draw();return {s,v,state:v as unknown as ViewState,d,draw,find,tap,seek,snapshot};
}
const DISPLAY_IDS=[...SELECTABLE_ACTIVE_IDS,...ALL_PASSIVE_IDS];
function open(h:Awaited<ReturnType<typeof harness>>,id:CardId){h.seek(`library-${id}`);h.tap(`library-${id}`);h.draw();}
const rect=({id,x,y,w,h}:Region)=>({id,x,y,w,h});
function overlap(a:Region,b:Region){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}

for(const [width,height]of SIZES)test(`compact strategy menu ${width}: eight active orders occupy three shelves and six passive scrolls remain reachable`,async()=>{
  const h=await harness(width,height);h.s.profile!.unlockedCardIds=['mobilize'];h.s.profile!.activeInventory.mobilize=0;h.draw();
  const before=h.snapshot(),cards=DISPLAY_IDS.map(id=>{const r=h.seek(`library-${id}`);return {...r,y:r.y+h.state.scroll};}),active=cards.slice(0,8),passive=cards.slice(8);
  assert.equal(new Set(active.map(r=>r.y)).size,3);assert.equal(new Set(passive.map(r=>r.y)).size,2);assert.ok(passive[0]!.y>active[0]!.y+active[0]!.h);
  for(const [i,r]of cards.entries()){
    assert.ok(r.w>=44&&r.h>=44&&r.h<=150);assert.ok(r.x>=0&&r.x+r.w<=width&&r.y>=60,`${r.id} fits the shelf`);
    for(const other of cards.slice(i+1))assert.ok(!overlap(r,other));
  }
  assert.ok(!h.d.marks.some(m=>/持有|累计|已解锁 \d/.test(m.text)));assert.equal(cards[0]!.label,`查看${CARDS.mobilize.name}，已解锁`);
  for(const r of active)assert.ok(r.label.endsWith('已解锁'));for(const r of passive)assert.ok(r.label.endsWith('未解锁'));
  for(const mark of h.d.marks.filter(m=>m.visible))assert.ok(mark.left>=0&&mark.right<=width,`${mark.text} fits horizontally`);
  h.v.wheel(10000);h.draw();assert.equal(h.state.scroll,h.state.maxScroll,'the last shelf is reachable on short screens');assert.deepEqual(h.snapshot(),before);
});



for(const [width,height]of SIZES)test(`strategy pending reward ${width}: catalogue remains read-only and the home reward action remains reachable`,async()=>{
  const h=await harness(width,height),p=h.s.profile!;p.unlockedCardIds=['mobilize'];
  p.choice={choiceId:'strategy-menu-pending',matchId:'memory-only',kind:'mixed',grantQuantity:1,candidateIds:['mobilize'],unlockSnapshot:['mobilize'],poolVersion:'first-seven-v1',weekId:p.weekId,state:'pending',selected:null};h.draw();const before=h.snapshot();
  assert.ok(!h.v.regions.some(r=>r.id==='library-claim'));
  for(const id of DISPLAY_IDS){open(h,id);const offset=h.state.scroll;h.tap('card-sheet-close');h.draw();assert.equal(h.state.scroll,offset);}
  open(h,'fortification');h.v.wheel(10000);h.draw();assert.match(h.d.marks.filter(m=>m.visible).map(m=>m.text).join(''),/解锁条件.*通关/);
  h.tap('card-sheet-close');h.draw();h.tap('back');h.draw();assert.equal(h.s.page,'home');assert.equal(h.find('home-result').label,'待领战赏');h.tap('home-result');h.draw();assert.equal(h.s.page,'choice');assert.deepEqual(h.snapshot(),before);
});



test('strategy explanation: surface taps never penetrate, old exits cannot close a new card, and cancelled presses remain inert',async()=>{
  const h=await harness(320,568),before=h.snapshot(),oldCard=h.seek('library-supply');open(h,'mobilize');
  const surface=h.find('card-surface');h.v.down(2,surface.x+8,surface.y+60);h.v.up(2,surface.x+8,surface.y+60);h.draw();assert.equal(h.state.librarySelection,'mobilize');
  oldCard.run();h.draw();assert.equal(h.state.librarySelection,'mobilize');const oldDone=h.find('card-sheet-close');h.tap('card-sheet-close');h.draw();open(h,'march');oldDone.run();h.draw();assert.equal(h.state.librarySelection,'march');
  const done=h.find('card-sheet-close'),x=done.x+done.w/2,y=done.y+done.h/2;h.v.down(3,x,y);h.v.cancel();h.v.up(3,x,y);h.draw();assert.equal(h.state.librarySelection,'march');
  h.v.down(4,x,y);h.v.move(4,x,y-70);h.v.up(4,x,y-70);h.draw();assert.equal(h.state.librarySelection,'march','a scroll starting at done must not dismiss');
  h.tap('card-sheet-close');h.draw();const card=h.seek('library-feint');h.v.down(5,card.x+card.w/2,card.y+card.h/2);h.v.cancel();h.v.up(5,card.x+card.w/2,card.y+card.h/2);h.draw();assert.equal(h.state.librarySelection,null);assert.deepEqual(h.snapshot(),before);
});

for(const [width,height]of [[280,508],[390,844]] as const)test(`fortification ${width}: show actual next capacity, stop at the cap and leave other saved choices usable`,async()=>{
  const h=await harness(width,height),p=h.s.profile!;
  const visible=()=>h.d.marks.filter(m=>m.visible).map(m=>m.text).join('');
  for(const level of [11,13,14,25]){
    p.passiveLevels.fortification=level;open(h,'fortification');
    const surface=h.find('card-surface'),text=visible();
    assert.match(text,/本周上限 14 层/);
    assert.ok(text.includes(`本周 ${level} 层`));
    if(level<14)assert.ok(text.includes(level===11?'下一层 · 三级城容量 185 → 186':'下一层 · 三级城容量 186 → 187'));
    else{assert.match(text,/已满层.*退出奖池/);assert.doesNotMatch(text,/下一层/);}
    const title=h.d.marks.findLastIndex(m=>m.text===CARDS.fortification.name);
    for(const m of h.d.marks.slice(title+2)){
      assert.ok(m.visible&&m.left>=surface.x+12&&m.right<=surface.x+surface.w-12&&m.y+m.size/2<surface.y+surface.h,m.text);
    }
    h.tap('card-sheet-close');h.draw();
  }
  p.choice={choiceId:'old-pending',matchId:'old',kind:'mixed',grantQuantity:1,candidateIds:['farming','fortification','logistics'],unlockSnapshot:[...CARD_IDS],poolVersion:'first-seven-v1',weekId:p.weekId,state:'pending',selected:null};
  p.settings.reducedMotion=true;h.s.page='choice';h.draw();const before=h.snapshot();
  assert.match(visible(),/扩军已满层/);
  assert.ok(!h.v.regions.some(r=>r.id==='claim'||r.id==='refresh-choice'));
  h.tap('choice-fortification');h.draw();assert.equal(h.v.selectedChoice,null);
  h.tap('choice-farming');h.draw();assert.equal(h.find('claim').label,'领赏 · 屯田 ×1');
  h.tap('choice-fortification');h.draw();assert.equal(h.v.selectedChoice,'farming');
  assert.deepEqual(h.snapshot(),before);
});

test('locked recall keeps its targeting requirements, cooldown and unlock routes within a narrow card',async()=>{
  const h=await harness(280,508);
  h.s.profile!.unlockedActiveManeuvers=[...ALL_ACTIVE_IDS];
  open(h,'recall');
  const surface=h.find('card-surface'),title=h.d.marks.findLastIndex(m=>m.text===CARDS.recall.name);
  const body=h.d.marks.slice(title+2);
  for(const m of body)assert.ok(m.visible&&m.left>=surface.x+12&&m.right<=surface.x+surface.w-12,m.text);
  const text=body.map(m=>m.text).join('');
  assert.match(text,/每队限一次/);
  assert.match(text,/冷却 24 秒/);
  assert.match(text,/120 军功.*完成 3 场正式局/);
});

for(const [width,height]of SIZES)test(`library compact card ${width}: all fourteen readable in five lines, scroll cannot clip the title, and closing restores the grid`,async()=>{
  const h=await harness(width,height);h.s.profile!.unlockedCardIds=['mobilize'];h.draw();const before=h.snapshot();
  assert.equal(DISPLAY_IDS.length,14);assert.ok(!h.v.regions.some(r=>r.id.startsWith('library-focus-')||r.id==='library-detail'));
  for(const id of DISPLAY_IDS){
    h.seek(`library-${id}`);const grid=h.v.regions.filter(r=>r.id.startsWith('library-')).map(rect);
    h.tap(`library-${id}`);h.draw();const surface=h.find('card-surface'),close=h.find('card-sheet-close');assert.ok(surface.h<height-88&&surface.y>=60&&surface.y+surface.h<=height-28);
    const title=h.d.marks.findLastIndex(t=>t.text===CARDS[id].name),body=h.d.marks.slice(title+2);
    assert.ok(body.length>=3&&body.length<=5,`${id}: ${body.length} lines`);
    for(const line of body)assert.ok(line.visible&&line.left>=surface.x+12&&line.right<=surface.x+surface.w-12,line.text);
    const text=body.map(t=>t.text).join('');
    const merit=({stratagem:90,bulwark:180,spoils:330} as Record<string,number>)[id];
    assert.ok(text.includes(merit?`${merit} 军功`:CARDS[id].kind==='active'?'冷却':'通关'),text);
    assert.doesNotMatch(text,/不增伤害|不伤现有守军|不补兵|不免费补兵|不减伤/);
    const scene=h.d.marks.slice(0,title).filter(m=>m.visible&&m.y>surface.y&&m.y<surface.y+surface.h).map(m=>m.text);
    if(id==='recall'||id==='ambush'){
      assert.ok(scene.includes(id==='recall'?'原路回援':'敌军减速'));
      assert.match(text,/前往战前布阵/);assert.doesNotMatch(text,/开战即可用/);
      assert.doesNotMatch(scene.join(''),/领取前|首张扩军|20 \/ 5[02]/);
      assert.match(text,id==='recall'?/1\.3 倍速.*出发城.*上限 64/:/折兵 25%.*8 兵.*10 秒.*减速 45%/);
    }
    if(id==='fortification')assert.ok(scene.includes('20 / 50')&&scene.includes('20 / 55'));
    if(id==='supply')assert.match(text,/10 兵/);
    if(id==='mobilize')assert.match(text,/额外征兵至多 18 兵.*每秒额外征 3 兵/);
    if(id==='march')assert.match(text,/首段.*1.6 倍.*突击敌城.*含战鼓 ≤35%/);
    if(id==='barrage')assert.match(text,/相邻己城.*驻军.*未受压制/);
    if(id==='rampart'||id==='bulwark')assert.match(text,/不防箭雨和火攻灼烧/);
    if(id==='stratagem')assert.match(text,/每张策略冷却最多减 5 秒/);
    assert.ok(!h.v.regions.some(r=>r.id==='card-rules'||r.id==='card-sheet-done'));
    const geometry=rect(close);h.v.wheel(10000);h.draw();assert.deepEqual(rect(h.find('card-sheet-close')),geometry);h.v.wheel(-10000);h.draw();assert.deepEqual(rect(h.find('card-sheet-close')),geometry);
    h.tap('card-sheet-close');h.draw();assert.deepEqual(h.v.regions.filter(r=>r.id.startsWith('library-')).map(rect),grid);assert.deepEqual(h.snapshot(),before);
  }
});
