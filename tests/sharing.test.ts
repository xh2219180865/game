import test from 'node:test';
import assert from 'node:assert/strict';
import {wechatSharing,type WechatSharingApi} from '../src/platform/wechat-sharing.ts';
import {launchCampaign,shareText} from '../src/platform/sharing.ts';
test('wechat share opens chooser once with escaped query; it never claims delivery',async()=>{
  const calls:unknown[]=[];const p=wechatSharing({shareAppMessage:o=>calls.push(o)});assert.equal(await p.share({title:'战报',code:'a&b=1'}),'opened');assert.deepEqual(calls,[{title:'战报',query:'campaign=a%26b%3D1'}]);
  await p.share({title:'旧战报'});assert.deepEqual(calls[1],{title:'旧战报',query:''});
});
test('wechat missing share falls back to explicit clipboard, and copy failures propagate',async()=>{
  let copied='';const p=wechatSharing({setClipboardData:o=>{copied=o.data;o.success();}});assert.equal(await p.share({title:'同图挑战',code:'MD1.demo'}),'copied');assert.equal(copied,'同图挑战\n战役令：MD1.demo');
  await assert.rejects(()=>wechatSharing({setClipboardData:o=>o.fail(Error('denied'))}).copy('x'));await assert.rejects(()=>wechatSharing({}).copy('x'));
  await assert.rejects(()=>wechatSharing({shareAppMessage:()=>{throw Error('unsupported');}}).share({title:'x'}));
});
test('wechat input cancel, failure and unsupported versions are safe',async()=>{
  let options:Parameters<NonNullable<WechatSharingApi['showModal']>>[0]|undefined;const p=wechatSharing({showModal:o=>{options=o;}});
  const input=p.requestCode();assert.equal(options!.editable,true);options!.success({confirm:true,content:'code'});assert.equal(await input,'code');
  const cancelled=p.requestCode();options!.success({confirm:false});assert.equal(await cancelled,null);
  const failed=p.requestCode();options!.fail(Error('fail'));await assert.rejects(()=>failed);await assert.rejects(()=>wechatSharing({}).requestCode());
});
test('untrusted launch shapes are ignored and clipboard text includes the full code',()=>{
  for(const q of [null,undefined,[],3,'campaign=x',{}, {campaign:{bad:true}}])assert.equal(launchCampaign(q),null);assert.equal(launchCampaign({campaign:'code'}),'code');assert.equal(shareText({title:'a'}),'a');
});
