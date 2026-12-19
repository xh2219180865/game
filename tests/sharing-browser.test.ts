import {fairInvitation} from '../src/core/campaign.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {createContext,runInContext} from 'node:vm';
import {buildSync} from 'esbuild';
import {GameSession} from '../src/app/session.ts';
import {encodeCampaign,parseCampaign} from '../src/core/campaign.ts';
import type {SharingPort} from '../src/platform/sharing.ts';

const bundle=buildSync({
  entryPoints:[fileURLToPath(new URL('../src/platform/browser-sharing.ts',import.meta.url))],
  bundle:true,format:'iife',globalName:'BrowserSharing',write:false,
}).outputFiles[0]!.text;

// An isolated browser adapter keeps both clipboard paths and the dialog inside this test.
function browser(deny:boolean){
  const writes:string[]=[],commands:string[]=[];
  let keydown:((event:{key:string;preventDefault():void;stopPropagation():void})=>void)|undefined;
  class Element {
    style={};value='';selected=false;readOnly=false;removed=false;textContent='';
    onsubmit?:(event:{preventDefault():void})=>void;
    setAttribute(){} append(){} remove(){this.removed=true;}
    focus(){document.activeElement=this;}
    select(){this.selected=true;}
  }
  const previous=new Element(),elements=new Map<string,Element>();
  const document={
    activeElement:previous,body:new Element(),
    createElement(tag:string){const el=new Element();elements.set(tag,el);return el;},
    execCommand(command:string){commands.push(command);return false;},
    addEventListener(_:string,callback:typeof keydown){keydown=callback;},
    removeEventListener(_:string,callback:typeof keydown){assert.equal(callback,keydown);keydown=undefined;},
  };
  const navigator={clipboard:{async writeText(text:string){writes.push(text);if(deny)throw Error('permission denied');}}};
  const vm=createContext({document,navigator});runInContext(bundle,vm);
  return {
    port:vm.BrowserSharing.browserSharing() as SharingPort,writes,commands,
    input:()=>elements.get('textarea'),error:()=>elements.get('div')?.textContent,
    submit:()=>elements.get('form')!.onsubmit!({preventDefault(){}}),
    escape:()=>keydown!({key:'Escape',preventDefault(){},stopPropagation(){}}),
    closed:()=>!keydown&&document.activeElement===previous,
  };
}

const campaign={engagementVersion:1,tuningVersion:1,topology:{version:3,template:'pass',seed:105},durationMs:180000,difficulty:'normal',aiVersion:2,
  passives:{farming:0,logistics:0,fortification:0},score:{atMs:160500,camps:6,troops:88,rank:1,won:true}} as const;
const payload={title:'同图挑战',code:encodeCampaign(campaign)};
const expected=`${payload.title}\n战役令：${payload.code}`;

test('browser share copies a complete scored campaign without opening the manual fallback',async()=>{
  const h=browser(false);
  assert.equal(await h.port.share(payload),'copied');
  assert.deepEqual(h.writes,[expected]);assert.equal(h.input(),undefined);assert.deepEqual(h.commands,[]);
});

test('invalid browser input keeps the dialog, text and focus for correction or Escape',async()=>{
  const h=browser(false);
  const validate=(text:string)=>!!parseCampaign(text);
  const request=h.port.requestCode(validate),field=h.input()!;
  for(const text of ['','  ','战役令：MD1.broken',expected+'!']){
    field.value=text;h.submit();
    assert.equal(h.closed(),false);assert.equal(h.input(),field);assert.equal(field.value,text);
    assert.match(h.error()!,/未识别战役令/);
  }
  field.value=expected;h.submit();assert.equal(await request,expected);assert.ok(h.closed());
  const cancelled=h.port.requestCode(validate);h.submit();h.escape();assert.equal(await cancelled,null);
});

test('clipboard denial exposes selectable text that a second browser can paste into a challenge',async()=>{
  const sender=browser(true),sharing=sender.port.share(payload);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(sender.writes,[expected]);assert.deepEqual(sender.commands,['copy']);
  const selection=sender.input()!;
  assert.ok(selection.readOnly&&selection.selected&&!selection.removed);assert.equal(selection.value,expected);
  sender.submit();assert.equal(await sharing,'manual');assert.ok(sender.closed());

  const friend=browser(true),cancelled=friend.port.requestCode();
  friend.escape();assert.equal(await cancelled,null);assert.ok(friend.closed());
  const pasted=friend.port.requestCode(),input=friend.input()!;
  assert.equal(input.readOnly,false);input.value=selection.value;friend.submit();
  const text=await pasted;
  assert.equal(text,expected);assert.deepEqual(parseCampaign(text),campaign);assert.ok(friend.closed());
  const data=new Map<string,string>();
  const s=new GameSession({storage:{async read(key){return data.get(key)??null;},async write(key,value){data.set(key,value);},async remove(key){data.delete(key);}},
    now:()=>1796263200000,random:()=>.3,notify(){},events(){}});
  await s.load();assert.ok(s.importCampaign(text));
  assert.equal(s.page,'home');assert.equal(s.challengeInvitation,payload.code);assert.equal(s.challenge,null);
  assert.equal(await s.acceptChallenge(payload.code),false);assert.equal(s.match,null);
  assert.equal(s.canContinueChallenge,false);assert.equal(await s.continueChallenge(),false);
  s.profile!.tutorialFirstWins=['L01'];assert.equal(s.canContinueChallenge,true);
  assert.ok(await s.continueChallenge());assert.equal(s.deferredChallenge,null);
  assert.equal(s.page,'prepare');assert.deepEqual(s.challenge,fairInvitation(campaign));
  assert.deepEqual(s.formalPreview.topology,campaign.topology);
  assert.equal(s.importCampaign(text+'!'),false);assert.deepEqual(s.challenge,fairInvitation(campaign));
});
