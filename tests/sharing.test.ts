import test from 'node:test';
import assert from 'node:assert/strict';
import {wechatSharing,type WechatSharingApi} from '../src/platform/wechat-sharing.ts';
import {launchCampaign,shareText} from '../src/platform/sharing.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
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
test('WeChat retries invalid input with the same draft and lets the user cancel or repair it',async()=>{
  let prompt!:Parameters<NonNullable<WechatSharingApi['showModal']>>[0];
  const p=wechatSharing({showModal:o=>{prompt=o;}});
  const code=encodeCampaign({engagementVersion:1,tuningVersion:1,topology:{version:2,template:'pass',seed:0},durationMs:180000,aiVersion:1,difficulty:'normal',passives:{farming:0,fortification:0,logistics:0}});
  const request=p.requestCode(value=>!!parseCampaign(value));
  assert.equal(prompt.title,'输入战役令');
  for(const content of ['','MD1.broken',code+'!']){
    prompt.success({confirm:true,content});await Promise.resolve();
    assert.match(prompt.title,/无效/);assert.equal(prompt.content,content);
  }
  prompt.success({confirm:true,content:code});assert.equal(await request,code);
  const cancelled=p.requestCode(value=>!!parseCampaign(value));
  prompt.success({confirm:true,content:'invalid'});await Promise.resolve();
  prompt.success({confirm:false});assert.equal(await cancelled,null);
  const unsupported=p.requestCode(value=>!!parseCampaign(value));
  prompt.success({confirm:true});await assert.rejects(unsupported,/不支持输入战役令/);
});
test('untrusted launch shapes are ignored and clipboard text includes the full code',()=>{
  for(const q of [null,undefined,[],3,'campaign=x',{}, {campaign:{bad:true}}])assert.equal(launchCampaign(q),null);assert.equal(launchCampaign({campaign:'code'}),'code');assert.equal(shareText({title:'a'}),'a');
});
test('launch query accepts raw or escaped scores exactly once and rejects malformed input',async()=>{
  const campaign={engagementVersion:1,tuningVersion:1,topology:{version:2,template:'pass',seed:0},durationMs:180000,aiVersion:1,difficulty:'normal',
    passives:{farming:1,fortification:0,logistics:0},score:{won:true,camps:3,troops:4,atMs:100000,rank:1}} as const;
  const code=encodeCampaign(campaign),escaped=code.replaceAll('.','%2E');
  for(const value of [code,escaped])assert.deepEqual(parseCampaign(launchCampaign({campaign:value})),campaign);
  assert.equal(parseCampaign(launchCampaign({campaign:encodeURIComponent(escaped)})),null);
  for(const value of ['','%ZZ','%EF','a'.repeat(1025),'%61'.repeat(1025)])assert.equal(launchCampaign({campaign:value}),null);
  assert.equal(launchCampaign(Object.create({campaign:code})),null);
  let copied='';
  const port=wechatSharing({shareAppMessage(){throw Error('unsupported');},setClipboardData(o){copied=o.data;o.success();}});
  assert.equal(await port.share({title:'同图挑战',code}),'copied');
  assert.deepEqual(parseCampaign(copied),campaign);
});

test('menu forwarding evaluates current campaign at invocation, optional malformed capabilities are safe',async()=>{
 let listener:(()=>{title:string;query:string})|undefined,title='战前',code='one';const menus:unknown[]=[];
 const p=wechatSharing({onShareAppMessage:cb=>{listener=cb;},showShareMenu:o=>menus.push(o)},()=>({title,code}));
 assert.deepEqual(listener!(),{title:'战前',query:'campaign=one'});title='战报';code='two&x';assert.deepEqual(listener!(),{title:'战报',query:'campaign=two%26x'});assert.equal(menus.length,1);
 await assert.rejects(()=>p.share({title:'missing'}));
 assert.doesNotThrow(()=>wechatSharing({onShareAppMessage:3,showShareMenu:3} as unknown as WechatSharingApi,()=>({title:'x'})));
});
