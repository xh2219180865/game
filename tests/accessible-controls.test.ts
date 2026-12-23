import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';

function harness(){
  const source=readFileSync(new URL('../src/platform/browser.ts',import.meta.url),'utf8');
  const start=source.indexOf('const controls='),end=source.indexOf('let last=',start);assert.ok(start>=0&&end>start);
  const code=transformSync(source.slice(start,end),{loader:'ts',target:'es2022'}).code;
  const outside={};
  type Button={style:{cssText:string};textContent:string;dataset:{action?:string};attributes:Record<string,string>;setAttribute:(key:string,value:string)=>void;hasAttribute:(key:string)=>boolean;removeAttribute:(key:string)=>void;onclick:null|(()=>void);focus:()=>void};
  const controls={
    children:[] as Button[],
    contains(node:unknown){return this.children.includes(node as Button);},
    removeChild(button:Button){
      if(document.activeElement===button)document.activeElement=outside;
      this.children.splice(this.children.indexOf(button),1);
    },
    insertBefore(button:Button,before:Button|null){
      if(this.contains(button))this.removeChild(button);
      this.children.splice(before?this.children.indexOf(before):this.children.length,0,button);
    },
  };
  const document={
    activeElement:outside as unknown,
    querySelector:()=>controls,
    createElement(){const button:Button={style:{cssText:''},textContent:'',dataset:{},attributes:{},setAttribute(k,v){button.attributes[k]=v;},
      hasAttribute(k){return k in button.attributes;},removeAttribute(k){delete button.attributes[k];},onclick:null,focus(){document.activeElement=button;}};return button;},
  };
  const view={viewport:{top:16},regions:[] as {x?:number;y?:number;w?:number;h?:number;pressed?:boolean;id:string;label:string;toggle?:{name:string;enabled:boolean};run:()=>void}[],modal:null as object|null,haptic:undefined as undefined|((event:string)=>void)};
  const audio={unlock(){},click(){}};
  const sync=new Function('document','view','audio','session',code+'\nreturn accessibleControls;')(document,view,audio,{profile:{settings:{sound:false}}}) as ()=>void;
  const set=(...ids:string[])=>{view.regions=ids.map(id=>({id,label:id,run(){}}));sync();};
  const button=(id:string)=>{const b=controls.children.find(b=>b.dataset.action===id);assert.ok(b);return b;};
  const focused=()=>((document.activeElement as Button).dataset?.action);
  return {view,document,controls,sync,set,button,focused,outside};
}

test('leaving aim mode keeps pause and equipped controls mounted while target actions change',()=>{
  const h=harness();h.set('pause','card-march');
  const pause=h.button('pause'),march=h.button('card-march');march.focus();
  h.set('pause','cancel-card','card-march');
  assert.equal(h.button('pause'),pause);assert.equal(h.button('card-march'),march);
  h.set('pause','card-march');
  assert.equal(h.button('pause'),pause);assert.equal(h.focused(),'card-march');
});
test('moving cards keep the same focused DOM button, safe-area offset and selection semantics',()=>{
  const h=harness();
  const card={id:'card-march',label:'急行',x:64,y:440,w:96,h:84,pressed:false,run(){}};
  h.view.regions=[card];h.sync();
  const button=h.button(card.id);button.focus();
  assert.equal(button.style.cssText,'left:64px;top:424px;width:96px;height:84px');
  card.y-=8;h.sync();assert.equal(h.button(card.id),button);
  assert.equal(button.style.cssText,'left:64px;top:416px;width:96px;height:84px');
  card.pressed=true;h.sync();
  assert.equal(h.focused(),card.id);assert.equal(h.button(card.id).attributes['aria-pressed'],'true');
});
test('U04 U18: changing a focused card label retains keyboard focus on the same action',()=>{
  const h=harness();h.set('pause','card-supply');h.button('card-supply').focus();h.view.regions[1]!.label='驰援 × 1';h.sync();
  assert.equal(h.focused(),'card-supply');assert.equal(h.button('card-supply').textContent,'驰援 × 1');
});
test('a sound switch keeps its name and focus while the state and preview availability change',()=>{
  const h=harness();
  for(const enabled of [true,false]){
    h.view.regions=[{id:'setting-sound',label:enabled?'声音：已开启':'声音：已关闭',toggle:{name:'声音',enabled},run(){}}];
    if(enabled)h.view.regions.push({id:'test-sound',label:'试听',run(){}});
    h.sync();
    const sound=h.button('setting-sound');
    assert.deepEqual(sound.attributes,{role:'switch','aria-label':'声音','aria-checked':String(enabled)});
    if(enabled){sound.focus();assert.deepEqual(h.button('test-sound').attributes,{});}
    assert.equal(h.focused(),'setting-sound');
  }
});
test('U04 U18: a keyboard-opened confirmation focuses cancel and closing restores the invoking control',()=>{
  const h=harness();h.set('back','reset');h.button('reset').focus();h.view.modal={};h.set('modal-cancel','modal-confirm');assert.equal(h.focused(),'modal-cancel');
  h.button('modal-confirm').focus();h.view.modal={};h.sync();assert.equal(h.focused(),'modal-cancel','a different confirmation must not inherit destructive focus');
  h.view.modal=null;h.set('back','reset');assert.equal(h.focused(),'reset');
});
test('U04 U18: refreshing one confirmation retains explicit keyboard selection without moving outside focus',()=>{
  const h=harness();h.set('reset');h.button('reset').focus();h.view.modal={};h.set('modal-cancel','modal-confirm');h.button('modal-confirm').focus();h.view.regions[0]!.label='取消此操作';h.sync();assert.equal(h.focused(),'modal-confirm');
  h.document.activeElement=h.outside;h.view.regions[0]!.label='取消';h.sync();assert.equal(h.document.activeElement,h.outside);
});
test('U04: keyboard navigation falls back to an available action and only invokes its current handler',()=>{
  const h=harness();let old=0,current=0;h.set('primary');h.view.regions[0]!.run=()=>old++;h.button('primary').focus();h.set('back','start');assert.equal(h.focused(),'back');
  const b=h.button('start');h.view.regions[1]!.run=()=>current++;h.sync();b.onclick!();assert.equal(old,0);assert.equal(current,1);
});
for(const kind of ['page','confirmation'] as const)test(`U04: a detached ${kind} button cannot invoke a later action that reuses its ID`,()=>{
  const h=harness();let calls=0;
  const taps:string[]=[];h.view.haptic=event=>taps.push(event);
  const id=kind==='confirmation'?'modal-confirm':'primary';
  if(kind==='confirmation')h.view.modal={};
  h.set(id);const stale=h.button(id);
  if(kind==='confirmation')h.view.modal=null;
  h.set('back');
  if(kind==='confirmation')h.view.modal={};
  h.set(id);h.view.regions[0]!.run=()=>calls++;
  stale.onclick!();assert.equal(calls,0,'discard the old DOM event instead of redirecting it to the new action');
  assert.deepEqual(taps,[]);
  h.button(id).onclick!();assert.equal(calls,1,'the current control still works');
  assert.deepEqual(taps,['tap']);
});
