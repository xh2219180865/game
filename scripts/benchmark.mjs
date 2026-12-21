import {battlefield,TEMPLATE_MAPS} from '../src/core/topology.ts';
const fields=[2,3,4].flatMap(n=>[11,22,33].map(seed=>battlefield(n,seed)));
import { performance } from 'node:perf_hooks';
import { createBattle } from '../src/core/battle.ts';
import { advanceSimulation } from '../src/core/ai.ts';

function run(topology){
  const id=TEMPLATE_MAPS[topology.template];
  const b=createBattle(id,{topology,id:`bench-${id}`}),samples=[];let frame=0;
  while(b.status==='running'&&b.gameMs<600000){
    const start=performance.now();advanceSimulation(b,Math.round(++frame*1000/30));samples.push(performance.now()-start);
  }
  samples.sort((a,z)=>a-z);return {topology,sides:b.factions.length,gameMs:b.gameMs,frames:frame,p95Ms:samples[Math.floor(samples.length*.95)],p99Ms:samples[Math.floor(samples.length*.99)],maxMs:samples.at(-1),result:b.result?.independentWinner??b.status};
}
for(const id of fields)run(id);
global.gc?.();const before=process.memoryUsage().heapUsed,start=performance.now(),runs=[];
for(let i=0;i<20;i++){const result=run(fields[i%fields.length]);global.gc?.();runs.push({...result,retainedHeapBytes:process.memoryUsage().heapUsed});}
global.gc?.();console.log(JSON.stringify({runtime:process.version,platform:process.platform,architecture:process.arch,scope:'Node rule simulation at 30 game frames/s; not device rendering FPS',wallMs:performance.now()-start,beforeHeapBytes:before,afterHeapBytes:process.memoryUsage().heapUsed,runs},null,2));
