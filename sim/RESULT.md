# Balance sim result

Final output of `npm run sim` (spec policy, seeds 1..200, deterministic) after tuning `src/balance.js`.

```
# Sword Forge balance sim (200 seeds, cap 300 min)

ending time (min): median 89.0, p10 69.5, p90 118.9  (min 58.9, max 161.0)
unfinished seeds (>300 min): 0
avg destroys: 3.65  (p10 1, p90 9, 0-destroy seeds: 8, max 16)
destroyed-at level median 17, range 7..23
best enhance: median +24, max +24
avg enhance attempts: 164

stage reach time, median min (all seeds that reached it):
  stage 10     0.9  (+0.9, n=200)
  stage 20     7.6  (+6.7, n=200)
  stage 30    22.3  (+14.7, n=200)
  stage 40    44.7  (+22.4, n=200)
  stage 50    66.0  (+21.3, n=200)
  ending      89.0  (+23.0, n=200)
  longest 10-stage gap: 23.0 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.11 / 0.43 / 0.66 / 2.46
avg boss timeouts per run: 59.3 (~30 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        1.6  (n=200)
  + 6 강철 검      8.3  (n=200)
  + 9 은빛 검     14.2  (n=200)
  +12 불꽃의 검    25.4  (n=200)
  +15 서리의 검    44.2  (n=200)
  +18 번개의 검    53.4  (n=200)
  +20 용살검      66.6  (n=200)
  +22 천공의 검    73.0  (n=200)
  +24 전설의 검    82.3  (n=156)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 36% / 45% / 51% / 55% / 58% / 60%
max hit: median 6.3조
final autoLv median 44; perm atk median +75%, luck median +0%p

(sim took 7.9 s)
```

Pass criteria: median 75~105 → 89.0 ✓ · p90 ≤ 150 → 118.9 ✓ · p10 ≥ 55 → 69.5 ✓ · unfinished 0 ✓ · avg destroys 2~8 → 3.65 ✓ · no 10-stage gap ≥ 30 min (longest 23.0) ✓

Off-spec comparison (`SIM_SMART=1`, only fights bosses it expects to beat): median 76.8, p10 62.6, p90 100.2, avg destroys 3.54.

Before tuning (provisional numbers): median 9.2 min, p10 7.0, p90 13.4, avg destroys 1.78, best +16.
