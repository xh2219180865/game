import test from 'node:test';
import assert from 'node:assert/strict';
import type {ChallengeScore} from '../src/core/campaign.ts';
import {compareChallenge} from '../src/render/challenge-report.ts';

const champion:ChallengeScore={rank:1,won:true,camps:5,troops:70,atMs:150000};

test('a higher rank or sole victory takes precedence over city and troop totals',()=>{
  const second={...champion,rank:2,won:false,camps:2};
  const fourth={...champion,rank:4,won:false,troops:120,atMs:90000};
  assert.deepEqual(compareChallenge(second,fourth),{outcome:'win',text:'好友同图对照：已超越好友（对方 5 城 / 120 兵）'});
  assert.deepEqual(compareChallenge(fourth,second),{outcome:'loss',text:'好友同图对照：好友最佳第 2 名（2 城 / 70 兵），暂落后对方'});
  const jointFirst={...champion,won:false,camps:6};
  assert.deepEqual(compareChallenge(champion,jointFirst),{outcome:'win',text:'好友同图对照：已超越好友（对方 6 城 / 70 兵）'});
  assert.deepEqual(compareChallenge(jointFirst,champion),{outcome:'loss',text:'好友同图对照：好友为独胜（5 城 / 70 兵），下次独胜即可超越'});
});

test('same-rank comparisons show the decisive city or troop difference even if the rival was faster',()=>{
  assert.deepEqual(compareChallenge({...champion,camps:7,troops:10,atMs:180000},champion),{outcome:'win',text:'好友同图对照：已超越好友（对方 5 城 / 70 兵）'});
  assert.deepEqual(compareChallenge({...champion,camps:4,troops:90,atMs:90000},champion),{outcome:'loss',text:'好友同图对照：好友最佳 5 城 / 70 兵（还差 1 城超越）'});
  const stronger={...champion,troops:98,atMs:180000};
  assert.deepEqual(compareChallenge(stronger,champion),{outcome:'win',text:'好友同图对照：已超越好友（对方 5 城 / 70 兵）'});
  assert.deepEqual(compareChallenge(champion,stronger),{outcome:'loss',text:'好友同图对照：好友最佳 5 城 / 98 兵（还差 28 兵超越）'});
});

test('time breaks ties only for two sole winners, preserving sub-second differences',()=>{
  const fast={...champion,atMs:118000};
  assert.deepEqual(compareChallenge(fast,champion),{outcome:'win',text:'好友同图对照：已超越好友（对方 5 城 / 70 兵）'});
  assert.deepEqual(compareChallenge(champion,fast),{outcome:'loss',text:'好友同图对照：好友最佳 5 城 / 70 兵（同城同兵，慢对方 32 秒）'});
  assert.equal(compareChallenge({...champion,atMs:149999},champion).text,'好友同图对照：已超越好友（对方 5 城 / 70 兵）');
  assert.equal(compareChallenge({...champion,atMs:149000},champion).text,'好友同图对照：已超越好友（对方 5 城 / 70 兵）');
  const tie={outcome:'tie',text:'好友同图对照：双方战绩相同（5 城 / 70 兵）'};
  assert.deepEqual(compareChallenge(champion,champion),tie);
  const eliminated={rank:4,won:false,camps:0,troops:0,atMs:50000};
  assert.deepEqual(compareChallenge(eliminated,{...eliminated,atMs:83000}),{outcome:'tie',text:'好友同图对照：双方战绩相同（0 城 / 0 兵）'});
});
