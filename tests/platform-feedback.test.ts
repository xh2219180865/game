import test from 'node:test';import assert from 'node:assert/strict';
import {BattleFeedback,feedbackPort,type FeedbackEvent} from '../src/platform/feedback.ts';
import type {BattleEvent} from '../src/core/types.ts';
test('committed feedback maps player events, deduplicates and separates restored contexts',()=>{
 const played:FeedbackEvent[]=[],f=new BattleFeedback({playFeedback:e=>played.push(e)});
 const events:BattleEvent[]=[{id:1,atMs:0,type:'capture',faction:'E1'},{id:2,atMs:0,type:'capture',faction:'P'},{id:3,atMs:0,type:'card',faction:'P'},{id:4,atMs:0,type:'upgrade',faction:'P'},{id:5,atMs:0,type:'result',faction:'P'},{id:6,atMs:0,type:'result',faction:'E1'},{id:7,atMs:0,type:'dispatch',reason:'march',faction:'P'}];
 f.consume(events,'a',0);assert.deepEqual(played,['capture','tactic','upgrade','victory','defeat','tactic']);f.consume(events,'a',0);assert.equal(played.length,6);
 f.consume([events[1]!],'a',1);assert.equal(played.length,7);
});
test('haptic intensity, throttle, disabled setting and native failure are safe',()=>{
 let now=1000,enabled=true;const vibrations:string[]=[];
 const f=feedbackPort({now:()=>now,enabled:()=>enabled,vibrate:t=>vibrations.push(t)});
 f.playFeedback('capture');f.playFeedback('tactic');assert.deepEqual(vibrations,['medium']);now+=500;f.playFeedback('upgrade');f.playFeedback('victory');assert.deepEqual(vibrations,['medium','light','medium']);enabled=false;now+=1000;f.playFeedback('defeat');assert.equal(vibrations.length,3);
 assert.doesNotThrow(()=>feedbackPort({now:()=>0,enabled:()=>true,vibrate(){throw Error('unsupported');}}).playFeedback('capture'));
});

test('a defensive combo on an enemy arrival takes precedence over same-batch ordinary feedback',()=>{
 const calls:string[]=[],f=new BattleFeedback(feedbackPort({enabled:()=>true,now:()=>0,vibrate:type=>calls.push(type)}));
 const events:BattleEvent[]=[{type:'capture',id:1,atMs:0,faction:'P'},{type:'arrival',id:2,atMs:0,faction:'E1',combo:'fortress'}];
 f.consume(events,'defence',0);f.consume(events,'defence',0);
 assert.deepEqual(calls,['heavy']);
});

test('a capture following a player cast can pulse after 90 ms without stacking vibrations',()=>{
  let now=0;
  const calls:string[]=[];
  const f=feedbackPort({enabled:()=>true,now:()=>now,vibrate:t=>calls.push(t)});
  f.playFeedback('tactic');now=89;f.playFeedback('capture');
  assert.deepEqual(calls,['light']);
  now=90;f.playFeedback('capture');now=209;f.playFeedback('capture');
  assert.deepEqual(calls,['light','medium']);
});
