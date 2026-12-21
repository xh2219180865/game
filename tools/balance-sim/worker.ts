import { parentPort } from 'node:worker_threads';
import { runSingleBattle, type SimJob, type SimOutcome } from './runner.ts';

if (!parentPort) {
  throw new Error('worker.ts must be run inside a Worker thread');
}

parentPort.on('message', (msg: { batchId: number; jobs: SimJob[] } | { shutdown: true }) => {
  if ('shutdown' in msg) {
    process.exit(0);
  }
  const results: SimOutcome[] = new Array(msg.jobs.length);
  for (let i = 0; i < msg.jobs.length; i++) {
    results[i] = runSingleBattle(msg.jobs[i]!);
  }
  parentPort!.postMessage({ batchId: msg.batchId, results });
});
