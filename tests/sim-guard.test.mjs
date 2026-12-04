// The speedrun must play exactly as before the game modes: the deterministic sim seeds
// (same policy as sim/RESULT.md) give the very same runs. Recorded before the modes landed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSeed } from '../sim/simulate.mjs';

const RECORDED = [ // seed: ending time (s), destroys, pulls, best enhance, stage 50 reached (s)
  [1, 7159.6, 3, 82, 25, 7134.8],
  [2, 4526.9, 2, 93, 27, 4499.8],
  [3, 4604.6, 4, 82, 25, 4578.3],
];
test('speedrun sim seeds 1-3 (3 clicks/s) are unchanged', () => {
  for (const [seed, end, destroys, pulls, best, reach50] of RECORDED) {
    const r = runSeed(seed, 3);
    assert.equal(r.done, true);
    assert.equal(Math.round(r.endT * 10) / 10, end, `seed ${seed} ending`);
    assert.equal(r.destroys, destroys); assert.equal(r.pulls, pulls); assert.equal(r.bestLv, best);
    assert.equal(Math.round(r.reach[50] * 10) / 10, reach50);
  }
});
