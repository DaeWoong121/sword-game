// The speedrun must play exactly as the recorded sim (sim/RESULT.md): the deterministic sim
// seeds give the very same runs, so mode code can never leak into the speedrun.
// Recorded with the game modes in place; the values first changed with the no-auto-equip
// rule (a destroyed weapon leaves the hands empty), before that they were
// 7159.6/3/82/25/7134.8, 4526.9/2/93/27/4499.8, 4604.6/4/82/25/4578.3 (the modes alone kept them).
import test from 'node:test';
import assert from 'node:assert/strict';
import { runSeed } from '../sim/simulate.mjs';

const RECORDED = [ // seed: ending time (s), destroys, pulls, best enhance, stage 50 reached (s)
  [1, 5715.7, 1, 95, 28, 5216.3],
  [2, 4714.2, 7, 93, 26, 4687.8],
  [3, 3732.8, 7, 93, 26, 3312.3],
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
