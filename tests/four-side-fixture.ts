import assert from 'node:assert/strict';
import type {GameSession} from '../src/app/session.ts';

/** These gesture fixtures target named camps on the seeded four-side battlefield. */
export async function loadFourSideProfile(s:GameSession){
  await s.load();
  const profile=s.profile!;
  profile.careerWins=3;profile.wonBefore=true;
  assert.equal(s.preview.template,'radial');
}
