// 点兵破城 • original scores, synthesized offline. No recordings, MIDI or soundfonts.
// node scripts/compose-bgm.mjs [output-directory]  (requires ffmpeg with libmp3lame)
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const out=process.argv[2]??'assets/audio', rate=32000, tau=2*Math.PI;
const {sin,exp,min,max,round}=Math;
const hz=n=>440*2**((n-69)/12);
const rise=x=>.5-.5*Math.cos(Math.PI*min(1,max(0,x)));
mkdirSync(out,{recursive:true});

// A voice has its own attack and release. Wrap its tail into the next downbeat.
function orchestra(bars,bpm,seed){
  const beat=60/bpm, mix=new Float32Array(round(4*bars*beat*rate));
  function rand(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const drift=()=>rand()*2-1;
  function voice(at,seconds,volume,play){
    const start=round(at*beat*rate)+mix.length;
    const n=round(seconds*rate);
    for(let i=0;i<n;i++){
      const t=i/rate;
      mix[(start+i)%mix.length]+=volume*play(t)*rise((n-i)/320);
    }
  }
  // Plucked silk strings: upper partials die away first. Delayed left-hand bend.
  function silk(at,n,v,bend=0,short=false){
    const f=hz(n)*(1+drift()*.0015), length=short ? 0.46 : 3.45;
    const time=at+drift()*.012, decay=short?7.2:1.16;
    const contact=.147+.062*rand();
    for(let k=1;k<=min(13,11000/f);k++){
      const w=tau*f*k*(1+.000055*k*k);
      const amp=sin(Math.PI*k*contact)/k**1.05;
      const damp=decay*(1+.29*(k-1));
      let phase=rand()*.3;
      voice(time,length,v*amp,t=>{
        const press=bend?rise((t-.14)/.18)*(1-rise((t-.42)/.27)):0;
        phase+=w/rate*(1+.007*exp(-60*t)+bend*.05946*press);
        return sin(phase)*exp(-damp*t)*rise(t/.003);
      });
    }
    voice(time,.042,v*.14,t=>drift()*exp(-108*t)*rise(t/.002));
  }
  // Xiao-like breath and finger scoops, with vibrato only after the attack.
  function flute(at,n,beats,v,scoop=0){
    let phase=0,air=0,soft=0;
    const f=hz(n), len=beats*beat, vib=4.7+.7*rand(), start=rand()*tau;
    voice(at,len+.13,v,t=>{
      air+=.52*(drift()-air);soft+=.15*(air-soft);
      const breath=rise(t/.064)*rise((len+.13-t)/.17);
      const wobble=rise((t-.10)/.32)*sin(tau*vib*t+start);
      phase+=tau*f/rate*(1-.057*scoop*exp(-t*28)+.004*wobble+.002*soft);
      return breath*(.87+.07*sin(8*t+start)+.04*wobble)*
        (sin(phase)+.23*sin(2*phase)+.105*sin(3*phase)+.04*sin(4*phase)
        +(air-soft)*(.21+.95*exp(-24*t))*(1+.45*sin(phase)));
    });
  }
  // Bowed section and distant horn. Detuned players have independent bow pressure.
  function strings(at,n,beats,v,style='bow'){
    const short=style==='short', horn=style==='horn', len=beats*beat;
    const attack=short ? 0.026 : horn ? 0.11 : min(.48,len*.35);
    const release=short ? 0.1 : horn ? 0.24 : 0.48;
    for(const cents of [-6,0,5]){
      let p=rand()*tau;
      const speed=tau*hz(n+cents/100)/rate, start=rand()*tau;
      voice(at+drift()*.013,len+release,v*.52,t=>{
        const env=rise(t/attack)*rise((len+release-t)/release);
        p+=speed*(1+.0018*sin(29*t+start)+.001*sin(9*t+start)-.009*exp(-24*t));
        const force=short?exp(-5*t): 0.83+.16*sin(4*t+start);
        const body=horn?sin(p)+.68*sin(2*p)+.46*sin(3*p)+.25*sin(4*p)+.14*sin(5*p)
          :sin(p)+.41*sin(2*p)+.23*sin(3*p)+.18*sin(4*p)+.115*sin(5*p)+.075*sin(6*p)+.061*sin(7*p)+.05*sin(9*p);
        return body*env*force;
      });
    }
  }
  function drum(at,v,f=69){
    const base=tau*f*(1+drift()*.019);
    let skin=0, stick=0;
    voice(at+drift()*.008,1.05,v,t=>{
      const p=base*(t+.006*(1-exp(-62*t)));
      skin+=.27*(drift()-skin);
      stick+=.68*(drift()-stick);
      return rise(t/.0015)*(.72*sin(p)*exp(-4.4*t)+.53*sin(1.54*p)*exp(-6*t)
        +.32*sin(2.18*p)*exp(-9*t)+.21*sin(3.04*p)*exp(-12*t)
        +(.72*skin+.18*sin(4.83*p)+.13*sin(5.7*p))*exp(-19*t)
        +(.49*stick+.26*sin(8.7*p))*exp(-52*t));
    });
  }
  function rim(at,v){
    const w=tau*(775+drift()*32);
    voice(at+drift()*.015,.21,v,t=>rise(t/.001)*
      ((sin(w*t)+.6*sin(1.75*w*t))*exp(-34*t)+(.6*sin(3.14*w*t)+drift())*exp(-73*t)));
  }
  function bronze(at,f,v){
    for(const k of [1,1.51,1.99,2.71,3.9,4.17,5.42,6.84,7.23,8.8,10.6]){
      const p=rand()*tau;
      voice(at,3.8,v/k**.72,t=>rise(t/.024)*exp(-(.8+.24*k)*t)*
        sin(tau*f*k*(t-.006*(1-exp(-6*t)))+p));
    }
  }
  // Beat offset, MIDI pitch, note length, optional approach in semitones.
  function phrase(bar,notes,level){
    for(const [offset,n,len,bend] of notes)flute(bar*4+offset,n,len,level*(.96+.08*rand()),bend);
  }
  return {mix,strings,silk,drum,rim,bronze,phrase};
}

function camp(){
  const {mix,strings,silk,drum,bronze,phrase}=orchestra(16,80,0xdec122);
  // 暮旗入营 • four questions and answers over a slowly shifting D pedal.
  const chords=[
    [38,45,53,57],[36,43,52,55],[34,41,50,53],[33,40,50,55],
    [38,45,53,57],[41,48,57,60],[36,43,50,55],[38,45,53,57],
    [34,41,50,57],[36,43,52,55],[38,45,53,57],[41,48,55,60],
    [31,38,46,53],[34,41,50,57],[33,40,48,55],[33,45,50,57],
  ];
  for(const [bar,[root,fifth,third,top]] of chords.entries()){
    const b=4*bar, swell=bar>=8&&bar<14?1.18:1;
    strings(b,root,3.78,.102*swell);
    strings(b+.13,third,3.59,.060*swell);
    if(bar>=4)strings(b+.25,top,3.34,.041*swell);
    silk(b,root+12,.31);silk(b+.52,fifth+12,.20);
    if(bar%4!==3){
      silk(b+1.5,third+12,.129);silk(b+2.04,top+12,.16);
      silk(b+3.48,fifth+12,.14);
    }else{
      silk(b+1.06,top+12,.19);silk(b+1.53,third+12,.16);silk(b+2,fifth+12,.20);
    }
    if(bar%4===0){drum(b,.235,65);bronze(b,293.66,.061);}
    if(bar>=8&&bar<14){drum(b+2,.135,93);drum(b+3.51,.082,101);}
  }
  const call=[[.18,62,.52],[.84,69,.93,1],[1.96,72,.48],[2.52,67,1.06,2],[3.73,65,.24],[4.08,62,1.92,1]];
  for(const [at,pitches] of [[7.79,[55,60,62,65]],[23.77,[60,65,67,69,72]],[31.71,[57,62,65,69,72,74]],[47.71,[72,69,67,65,62]]]){
    pitches.forEach((pitch,i)=>silk(at+i*.051,pitch,.139+.013*i));
  }
  phrase(0,call,.183);
  phrase(2,[[.48,65,.43],[1,67,1.31,1],[2.53,69,.44],[3,72,.7],[4,69,1.78,2],[6.5,67,.36],[7,65,.62]],.165);
  phrase(5,[[0,69,1.3,2],[1.52,72,.39],[2,74,1.7,1],[4,72,.86],[5,67,1.21],[6.5,65,.41],[7,62,2.72]],.184);
  phrase(8,[[0,74,1.28,2],[1.5,77,.42],[2,74,.85],[3,72,.69],[4,67,.50],[4.65,69,1.64,2],[6.5,72,1.25]],.168);
  phrase(10,[[0,74,2.15,1],[2.52,69,.40],[3,67,.89],[4,65,.95],[5.5,67,.38],[6,69,1.47,1]],.165);
  phrase(12,[[.5,67,1.25,2],[2,62,.48],[2.5,65,1.28],[4,69,1.3,2],[5.5,67,.36],[6,65,.84],[7,62,2.04]],.19);
  for(const [at,n,v,bend] of [[0,62,.28],[.055,69,.28],[.11,74,.32],[6.48,72,.25],[7,69,.29,2],
    [14.22,62,.27],[14.48,65,.25],[15,67,.26],[15.48,69,.29],[16,74,.38,2],[17.53,72,.26],
    [18.48,69,.28],[19,67,.28],[19.52,65,.26],[30.5,69,.24],[31,72,.21],[31.48,74,.28],
    [39.2,69,.22],[39.47,72,.26],[46.5,72,.18],[47,69,.26,2],[47.53,65,.2],
    [57.5,62,.21],[58,65,.26,2],[59,69,.29],[59.51,72,.18],[60,69,.34,2],[62.48,57,.19],[63,60,.21]]){
    silk(at,n,v,bend);
  }
  return mix;
}

function battle(){
  const {mix,strings,silk,drum,rim,bronze,phrase}=orchestra(24,120,0xb4771e);
  // 列阵破关 • march, answer in the high register, return in unison.
  const roots=[38,38,36,33,34,36,38,33, 38,41,36,38,34,31,33,33, 38,36,34,33,31,34,33,33];
  const thirds={31:46,33:48,34:50,36:52,38:53,41:57};
  for(const [bar,root] of roots.entries()){
    const b=4*bar, open=bar>=8&&bar<12, push=bar>=16, turn=bar%8===7;
    strings(b,root,3.72,.14);
    strings(b+.08,thirds[root],3.5,push ? 0.092 : 0.072);
    if(push)strings(b+.12,root+19,3.5,.053);
    const pulse=bar%2?[0,.5,1,1.75,2.5,3,3.5]:[0,.5,1,1.5,2,2.75,3.5];
    for(const offset of pulse){
      if((turn&&offset>2)||(open&&offset%1!==0))continue;
      const strong=offset===0||offset===1.5||offset===3;
      strings(b+offset,root+(strong?0:7),.36,strong ? 0.34 : 0.18,'short');
      silk(b+offset,offset===2?thirds[root]+12:root+(strong?12:19),strong ? 0.31 : 0.18,0,true);
    }
    drum(b,open ? 0.38 : 0.64,67);
    if(!open&&!turn){
      rim(b+.49,.072);rim(b+2.5,.092);
      if(bar%2===1){rim(b+3.24,.048);rim(b+3.51,.08);}
      if(push||bar%4===0)drum(b+1.36,.21,125);
    }
    if(!open)drum(b+.75,.21,118);
    drum(b+1.5,open ? 0.23 : 0.46,92);
    if(!turn){
      if(bar%2===1)drum(b+1.93,.17,129);
      drum(b+2,.39,69);
      if(!open)drum(b+2.5,.19,110);
      drum(b+3,.49,82);
      if(bar%2===0)drum(b+3.5,.26,106);
      if(push&&bar%2){drum(b+3.46,.19,94);drum(b+3.75,.27,114);}
    }else{
      for(let j=0;j<7;j++)drum(b+2+j*.25,.16+j*.058,j%2?109:83);
    }
    if(bar%8===0)bronze(b,146.83,.23);
    if(bar%4===3)bronze(b+3.5,293.66,.077);
  }
  // Short pipa replies in the rests between horn calls.
  for(const [end,pitches] of [[8,[74,72,69,67,65,62]],[16,[64,67,69,72,69]],
    [24,[65,67,69,74]],[32,[57,62,65,67,69,72]],[48,[74,72,69,67,65,62]],
    [56,[67,65,62,60]],[64,[57,62,65,67,69,72]],[72,[74,72,69,67,65,62]],
    [80,[69,72,74,77]],[88,[74,72,69,65]],[96,[64,67,69,72,69,67,65]]]){
    pitches.forEach((n,i)=>silk(end-(pitches.length-i)*.25,n,i%2 ? 0.17 : 0.25,0,true));
  }
  for(const b of [0,16,48,64,80]){
    for(const offset of [0,.125,.25,.375,.5,1.5,1.625,1.75,1.875]){
      silk(b+offset,b===80?67:b===16?65:62,offset===0 ? 0.26 : 0.116,0,true);
    }
  }
  for(const [start,call] of [
    [0,[[0,50,.67],[.91,57,.94],[2,60,.43],[2.59,55,1],[3.76,53,.23],[4.1,50,2.35]]],
    [8,[[0,48,.7],[1,55,1.35],[2.58,60,1.28],[4.1,57,2.62]]],
    [16,[[0,53,1.35],[1.5,57,.38],[2,62,1.68],[4,60,1.7],[6,55,1.36],
         [8,57,2.8],[11,53,.68],[12,52,.73],[13,50,1.37]]],
    [48,[[0,50,.78],[1,53,1.22],[2.5,57,1.25],[4,55,2.7],[8,52,1.14],[9.5,55,.45],[10,57,3.1]]],
    [64,[[0,50,.67],[.91,57,.94],[2,60,.43],[2.59,55,1],[3.76,53,.23],[4.1,50,2.35],
         [8,53,1.39],[9.5,57,.33],[10,62,1.69],[12,60,.62],[13,57,2.12]]],
    [80,[[0,55,1.3],[1.5,53,.35],[2,50,1.42],[4,53,1.25],[5.5,57,1.7],[8,52,.73],[9,55,.56],[10,57,3.25]]],
  ]){
    for(const [off,n,d] of call)strings(start+off,n,d,.17,'horn');
  }
  phrase(8,[[0,74,1.15,2],[1.47,72,.42],[2,69,1.53],[4,65,.73],[5,67,.65],[6,69,1.55,1]],.183);
  phrase(10,[[0,72,1.29],[1.5,69,.36],[2,67,.74],[3,65,.67],[4,62,2.54,2]],.18);
  phrase(14,[[.45,64,.35],[1,67,.43],[1.5,69,1.35,2],[3,72,1.4],[4.5,69,1.18]],.143);
  phrase(16,[[0,62,.67],[.91,69,.94],[2,72,.43],[2.59,67,1],[3.76,65,.23],[4.1,62,2.35]],.121);
  phrase(20,[[0,67,1.3],[1.5,65,.35],[2,62,1.42],[4,65,1.25],[5.5,69,1.7],[8,64,.73],[9,67,.56],[10,69,3.25]],.13);
  return mix;
}

// Damped parallel combs and two all-pass diffusors. Pre-roll with the last
// four seconds of the actual loop so the first beat already has a room tail.
function room(dry,wet){
  const lead=4*rate, echo=new Float32Array(lead+dry.length);
  for(const delay of [1097,1249,1361,1493,1627,1777,1931,2099]){
    const line=new Float32Array(delay);
    let lp=0;
    for(let i=0;i<echo.length;i++){
      const j=i%delay;
      lp+=.63*(line[j]-lp);
      line[j]=dry[(i+dry.length-lead)%dry.length]+.78*lp;
      echo[i]+=lp*.17;
    }
  }
  for(const delay of [421,163]){
    const line=new Float32Array(delay);
    for(let i=0;i<echo.length;i++){
      const j=i%delay,x=echo[i]+.62*line[j];
      echo[i]=line[j]-.62*x;
      line[j]=x;
    }
  }
  for(let i=0;i<dry.length;i++)dry[i]+=wet*echo[i+lead];
}

function render(id,title,mix,wet,drive,preBeatMs){
  room(mix,wet);
  // Cut in the room tail before the downbeat, keeping all drum transients.
  // Give the encoder a 3 ms guard and a 6 ms taper at each edge.
  const pcm=new Float32Array(mix.length), lead=round(preBeatMs*rate/1000);
  for(let i=0;i<mix.length;i++){
    const sample=mix[(i+mix.length-lead)%mix.length];
    pcm[i]=Math.fround(.79*Math.tanh(drive*sample))*rise((min(i,pcm.length-1-i)-96)/192);
  }
  const path=join(out,'bgm_'+id+'.mp3');
  execFileSync('ffmpeg',['-v','error','-y','-f','f32le','-ar',String(rate),'-ac','1','-i','pipe:0',
    '-metadata','title='+title,'-metadata','album=点兵破城','-c:a','libmp3lame','-b:a','64k','-write_xing','1',path],
    {input:Buffer.from(pcm.buffer)});
  const data=readFileSync(path);
  console.log(path,pcm.length/rate,'s',data.length,'bytes',createHash('sha256').update(data).digest('hex'));
}

render('camp','暮旗入营',camp(),.37,.98,40);
render('battle','列阵破关',battle(),.26,.74,50);
