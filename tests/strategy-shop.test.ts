import assert from 'node:assert/strict';
import test from 'node:test';
import {GameSession} from '../src/app/session.ts';
import {envelopeFor,SLOT_KEYS} from '../src/app/storage.ts';
import {validateProfile} from '../src/app/validation.ts';
import {DAILY_BUFF_IDS,MAX_DAILY_BUFF_STACKS,activeDailyBuffs,localDayKey} from '../src/core/daily-buffs.ts';
import {SHOP_PRICES,freshProfile,purchaseStrategy,shopOffer,type RewardId} from '../src/core/progress.ts';
import {SELECTABLE_ACTIVE_IDS} from '../src/core/tactics.ts';

const before=new Date(2026,11,20,23,59,59).getTime(),midnight=before+1000;

function stocked(generation:string,id:RewardId='march'){
  const p=freshProfile(before,generation);
  p.nextMatchSequence=2;
  p.shop={matchId:generation+'-1',offers:[...new Set<RewardId>([id,'march','guard','speed'])].slice(0,3)};
  return p;
}
test('no purchase before settlement, off the list or after buying, including a reload',()=>{
  const p=freshProfile(before,'shop');p.coins=100;
  assert.equal(purchaseStrategy(p,'march',before),false);
  const next=stocked('shop');next.coins=100;
  assert.equal(purchaseStrategy(next,'barrage',before),false);
  assert.ok(purchaseStrategy(next,'march',before));
  assert.equal(purchaseStrategy(next,'guard',before),false);
  assert.equal(next.coins,90);
  for(const change of [{offers:['march','march','guard']},{offers:['guard','bad','march']},{offers:[]},
    {matchId:'shop-2'},{purchased:'barrage'},{matchId:'wrong-1'}]){
    assert.throws(()=>validateProfile({...next,shop:{...next.shop,...change}}),/商店/);
  }
});

test('all shop items cost the listed price and add exactly one use or one layer',()=>{
  for(const id of SELECTABLE_ACTIVE_IDS){
    const p=stocked('charges',id),start=p.strategies[id].charges;
    p.coins=10;
    assert.deepEqual(shopOffer(p,id,before),{price:10,owned:start,affordable:true,full:false});
    assert.ok(purchaseStrategy(p,id,before));assert.equal(p.coins,0);
    assert.equal(p.strategies[id].charges,start+1);
    assert.equal(purchaseStrategy(p,id,before),false);validateProfile(p);
  }
  for(const id of DAILY_BUFF_IDS){
    const p=stocked('daily',id);p.coins=30;
    assert.equal(shopOffer(p,id,before)!.price,30);
    assert.ok(purchaseStrategy(p,id,before));assert.equal(p.coins,0);
    assert.deepEqual(activeDailyBuffs(p.dailyBuffs,before),{[id]:1});
    assert.deepEqual(activeDailyBuffs(p.dailyBuffs,midnight),{});validateProfile(p);
  }
});

test('invalid items, bad times, insufficient funds and full inventory never change the profile',()=>{
  const p=stocked('shop');p.coins=SHOP_PRICES.charges-1;
  const rejects=(id:RewardId,now=before)=>{
    const old=structuredClone(p);assert.equal(purchaseStrategy(p,id,now),false);assert.deepEqual(p,old);
  };
  rejects('march');rejects('guard');
  p.coins=100;
  for(const id of ['invalid','day','__proto__',null,{}])rejects(id as RewardId);
  rejects('march',NaN);rejects('prod',before-1);
  p.strategies.march.charges=Number.MAX_SAFE_INTEGER;rejects('march');
  p.dailyBuffs={dayKey:localDayKey(before),stacks:{guard:MAX_DAILY_BUFF_STACKS,prod:1}};
  rejects('guard');
  assert.ok(purchaseStrategy(p,'guard',midnight));
  assert.deepEqual(p.dailyBuffs.stacks,{guard:1});assert.equal(p.coins,70);
});

function fixture(){
  const p=stocked('shop');p.coins=100;
  const slots=new Map<string,string>([[SLOT_KEYS[1],JSON.stringify(envelopeFor(p,1,before))]]);
  const clock={now:before,fail:false,writes:0};
  const make=()=>new GameSession({
    storage:{
      async read(k){return slots.get(k)??null;},
      async write(k,v){if(clock.fail)throw Error('full');clock.writes++;slots.set(k,v);},
      async remove(k){slots.delete(k);},
    },now:()=>clock.now,random:()=>.3,notify(){},events(){},
  });
  return {make,clock};
}

test('a double tap charges once and purchases persist into the next battlefield alongside all other cards',async()=>{
  const {make,clock}=fixture(),s=make();await s.load();
  assert.equal(await s.buyStrategy('march'),false);assert.equal(clock.writes,0);
  s.page='shop';
  assert.deepEqual(await Promise.all([s.buyStrategy('march'),s.buyStrategy('march')]),[true,false]);
  assert.equal(await s.buyStrategy('guard'),false);
  assert.equal(clock.writes,1);
  const next=make();await next.load();
  assert.equal(next.profile!.coins,90);assert.equal(next.profile!.strategies.march.charges,1);
  next.page='shop';assert.equal(await next.buyStrategy('speed'),false);
  next.page='home';assert.deepEqual(next.strategyLoadout,['march','feint']);
  assert.ok(await next.startFormal());
  assert.equal(purchaseStrategy(next.profile!,'march',before),false);
  await next.pause();assert.equal(await next.buyStrategy('march'),false);
  await next.restart();await next.forfeit();
  assert.deepEqual(next.profile!.shop,s.profile!.shop);
  assert.equal(next.profile!.coins,90);
});

test('a rejected write leaves both the coins and the cards untouched on reload',async()=>{
  const {make,clock}=fixture(),s=make();await s.load();
  const snapshot=structuredClone(s.profile);s.page='shop';clock.fail=true;
  assert.equal(await s.buyStrategy('guard'),false);assert.equal(s.page,'recovery');
  assert.deepEqual(s.profile,snapshot);clock.fail=false;
  await s.load();assert.deepEqual(s.profile,snapshot);
  s.page='shop';assert.ok(await s.buyStrategy('guard'));assert.equal(s.dailyBuffs.guard,1);assert.equal(s.profile!.coins,70);
});

test('a daily offer cannot roll over during purchase and a new order starts fresh after midnight',async()=>{
  const {make,clock}=fixture(),s=make();await s.load();s.page='shop';
  const pending=s.buyStrategy('speed');clock.now=midnight;
  assert.equal(await pending,false);assert.equal(clock.writes,0);assert.equal(s.profile!.coins,100);
  assert.deepEqual(s.dailyBuffs,{});assert.ok(await s.buyStrategy('speed'));
  assert.deepEqual(s.dailyBuffs,{speed:1});assert.equal(s.profile!.coins,70);
});
