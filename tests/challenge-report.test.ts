import test from 'node:test';
import assert from 'node:assert/strict';
import type {ChallengeScore} from '../src/core/campaign.ts';
import {compareChallenge} from '../src/render/challenge-report.ts';

const champion:ChallengeScore={rank:1,won:true,camps:5,troops:70,atMs:150000};

test('a higher rank or sole victory takes precedence over city and troop totals',()=>{
  const second={...champion,rank:2,won:false,camps:2};
  const fourth={...champion,rank:4,won:false,troops:120,atMs:90000};
  assert.deepEqual(compareChallenge(second,fourth),{outcome:'win',text:'胜出！领先对方 2 名'});
  assert.deepEqual(compareChallenge(fourth,second),{outcome:'loss',text:'落后对方 2 名'});
  const jointFirst={...champion,won:false,camps:6};
  assert.deepEqual(compareChallenge(champion,jointFirst),{outcome:'win',text:'胜出！我方独胜，对方并列第一'});
  assert.deepEqual(compareChallenge(jointFirst,champion),{outcome:'loss',text:'惜败，我方并列第一，对方独胜'});
});

test('same-rank comparisons show the decisive city or troop difference even if the rival was faster',()=>{
  assert.deepEqual(compareChallenge({...champion,camps:7,troops:10,atMs:180000},champion),{outcome:'win',text:'胜出！比对方多占 2 城'});
  assert.deepEqual(compareChallenge({...champion,camps:4,troops:90,atMs:90000},champion),{outcome:'loss',text:'惜败，仅差 1 城'});
  const stronger={...champion,troops:98,atMs:180000};
  assert.deepEqual(compareChallenge(stronger,champion),{outcome:'win',text:'同城数，多出 28 兵胜出'});
  assert.deepEqual(compareChallenge(champion,stronger),{outcome:'loss',text:'同城数，少了 28 兵'});
});

test('time breaks ties only for two sole winners, preserving sub-second differences',()=>{
  const fast={...champion,atMs:118000};
  assert.deepEqual(compareChallenge(fast,champion),{outcome:'win',text:'胜出！快了 00:32 夺冠'});
  assert.deepEqual(compareChallenge(champion,fast),{outcome:'loss',text:'对方快了 00:32 夺冠'});
  assert.equal(compareChallenge({...champion,atMs:149999},champion).text,'胜出！快了 1 毫秒夺冠');
  assert.equal(compareChallenge({...champion,atMs:149000},champion).text,'胜出！快了 00:01 夺冠');
  const tie={outcome:'tie',text:'平局，双方战绩相当'};
  assert.deepEqual(compareChallenge(champion,champion),tie);
  const eliminated={rank:4,won:false,camps:0,troops:0,atMs:50000};
  assert.deepEqual(compareChallenge(eliminated,{...eliminated,atMs:83000}),tie);
});
