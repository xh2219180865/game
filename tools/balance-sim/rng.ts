import { seededRandom } from '../../src/core/topology.ts';

export type Rng = () => number;

export function createRng(seed: number): Rng {
  return seededRandom(seed >>> 0);
}

export function deriveSeed(base: number, ...salts: number[]): number {
  let h = (base ^ 0x9e3779b9) >>> 0;
  for (const s of salts) {
    h = Math.imul(h ^ (s >>> 0), 0x85ebca6b) >>> 0;
    h = ((h ^ (h >>> 13)) * 0xc2b2ae35) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
  }
  return h >>> 0;
}

export function pickOne<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}

export function sampleWithoutReplacement<T>(rng: Rng, items: readonly T[], count: number): T[] {
  const pool = [...items];
  const out: T[] = [];
  const k = Math.min(count, pool.length);
  for (let i = 0; i < k; i++) {
    const idx = Math.floor(rng() * pool.length);
    out.push(pool.splice(idx, 1)[0]!);
  }
  return out;
}
