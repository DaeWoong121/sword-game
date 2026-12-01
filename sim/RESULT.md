# Balance sim result

Final output of `npm run sim` (seeds 1..200, deterministic). Two policies: `spec` = brief policy verbatim; `smart` = same but only fights bosses it expects to beat (the realistic player). Both use stage select: after a destroy, or when the current stage needs > 8 hits, drop to the highest reached stage where normals die in ≤ 5 hits, and climb back as the sword recovers.

```
# Sword Forge balance sim

## policy: spec (brief policy verbatim) — 200 seeds, cap 300 min

ending time (min): median 100.9, p10 83.7, p90 133.0  (min 71.1, max 228.6)
unfinished seeds (>300 min): 0
avg destroys: 2.52  (p10 1, p90 4, 0-destroy seeds: 14, max 21)
median ending by destroys: 0-1 → 89.8 (n=74), 2-3 → 103.3 (n=85), 4-6 → 121.5 (n=32), 7+ → 176.4 (n=9)
destroyed-at level median 15, range 7..23
best enhance: median +24, max +24
avg enhance attempts: 81

stage reach time, median min (all seeds that reached it):
  stage 10     1.1  (+1.1, n=200)
  stage 20    11.2  (+10.1, n=200)
  stage 30    33.5  (+22.3, n=200)
  stage 40    56.6  (+23.2, n=200)
  stage 50    80.9  (+24.2, n=200)
  ending     100.9  (+20.0, n=200)
  longest 10-stage gap: 24.2 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.01 / 0.43 / 0.60 / 0.79 / 0.70
avg boss timeouts per run: 45.6 (~23 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        2.3  (n=200)
  + 6 강철 검     12.6  (n=200)
  + 8 은빛 검     17.1  (n=200)
  +11 불꽃의 검    38.2  (n=200)
  +14 서리의 검    55.6  (n=200)
  +16 번개의 검    63.2  (n=200)
  +18 용살검      73.2  (n=200)
  +20 천공의 검    84.9  (n=200)
  +22 전설의 검    91.9  (n=200)
  minutes between tiers: 2.3, 10.3, 4.5, 21.1, 17.5, 7.6, 10.0, 11.7, 7.0  (median 10.0, max 21.1)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 27% / 39% / 45% / 50% / 54% / 60%
max hit: median 2.4조; biggest hit first ≥1억 at median 42.8 min (n=200), ≥1조 at 95.9 min (n=200)
avg stage-select moves per run: 28.0
final autoLv median 45; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 4.3 / 3.2 / 3.2 / 4.7 / 3.2

(sim took 17.4 s)

## policy: smart (only fights winnable bosses — realistic player) — 200 seeds, cap 300 min

ending time (min): median 84.1, p10 71.0, p90 104.4  (min 60.4, max 139.9)
unfinished seeds (>300 min): 0
avg destroys: 2.52  (p10 1, p90 5, 0-destroy seeds: 15, max 18)
median ending by destroys: 0-1 → 75.7 (n=78), 2-3 → 88.0 (n=86), 4-6 → 99.9 (n=23), 7+ → 105.2 (n=13)
destroyed-at level median 15, range 7..23
best enhance: median +24, max +24
avg enhance attempts: 83

stage reach time, median min (all seeds that reached it):
  stage 10     1.1  (+1.1, n=200)
  stage 20     9.7  (+8.6, n=200)
  stage 30    27.6  (+17.9, n=200)
  stage 40    47.3  (+19.7, n=200)
  stage 50    68.8  (+21.5, n=200)
  ending      84.1  (+15.3, n=200)
  longest 10-stage gap: 21.5 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.42 / 0.56 / 0.77 / 0.76
avg boss timeouts per run: 0.0 (~0 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        1.8  (n=200)
  + 6 강철 검     10.6  (n=200)
  + 8 은빛 검     14.1  (n=200)
  +11 불꽃의 검    31.3  (n=200)
  +14 서리의 검    45.7  (n=200)
  +16 번개의 검    53.9  (n=200)
  +18 용살검      61.5  (n=200)
  +20 천공의 검    70.5  (n=200)
  +22 전설의 검    75.1  (n=200)
  minutes between tiers: 1.8, 8.8, 3.5, 17.2, 14.4, 8.3, 7.6, 9.0, 4.6  (median 8.3, max 17.2)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 33% / 41% / 48% / 53% / 58% / 61%
max hit: median 3조; biggest hit first ≥1억 at median 35.3 min (n=200), ≥1조 at 77.5 min (n=200)
avg stage-select moves per run: 27.9
final autoLv median 45; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 4.3 / 3.2 / 3.2 / 4.7 / 3.1

(sim took 15.5 s)
```

Criteria (stage-select round):
- smart: median 82~98 → 84.1 ✓ · p10 ≥ 60 → 71.0 ✓ · p90 ≤ 130 → 104.4 ✓ · longest 10-stage gap ≤ 25 → 21.5 ✓ · unfinished 0 ✓
- spec: median ≤ 105 → 100.9 ✓ · p90 ≤ 150 → 133.0 ✓ · unfinished 0 ✓
- destroys avg 2~6, p90 ≤ 9: spec 2.52 / p90 4 ✓ · smart 2.52 / p90 5 ✓
- damage: biggest hit ≥1억 at 35.3 / 42.8 min, ≥1조 at 77.5 / 95.9 min (smart / spec), before the ending in every seed ✓
- sword tiers: median gap 8.3 (smart) / 10.0 (spec) min (soft ≤ 12 ✓), longest 17.2 / 21.1
- normal hits-to-kill on zone arrival 3.1~4.7 (2~5) ✓

History: provisional numbers gave median 9.2 min; first tune (spec only) 89.0; second (no stage select) spec 99.7 / smart 87.7 with max hit 2만.
