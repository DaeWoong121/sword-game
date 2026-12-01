# Balance sim result

Final output of `npm run sim` (seeds 1..200, deterministic). Two policies: `spec` = brief policy verbatim; `smart` = same but only fights bosses it expects to beat (treated as the realistic player).

```
# Sword Forge balance sim

## policy: spec (brief policy verbatim) — 200 seeds, cap 300 min

ending time (min): median 99.7, p10 80.8, p90 122.5  (min 74.1, max 154.6)
unfinished seeds (>300 min): 0
avg destroys: 2.33  (p10 1, p90 4, 0-destroy seeds: 8, max 15)
destroyed-at level median 16, range 7..22
best enhance: median +22, max +24
avg enhance attempts: 103

stage reach time, median min (all seeds that reached it):
  stage 10     1.1  (+1.1, n=200)
  stage 20     9.4  (+8.4, n=200)
  stage 30    30.4  (+21.0, n=200)
  stage 40    55.8  (+25.4, n=200)
  stage 50    80.9  (+25.1, n=200)
  ending      99.7  (+18.7, n=200)
  longest 10-stage gap: 25.4 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.10 / 0.38 / 0.67 / 1.19
avg boss timeouts per run: 42.8 (~21 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        2.8  (n=200)
  + 6 강철 검     11.6  (n=200)
  + 8 은빛 검     18.0  (n=200)
  +11 불꽃의 검    35.5  (n=200)
  +14 서리의 검    55.6  (n=200)
  +16 번개의 검    61.2  (n=200)
  +18 용살검      74.8  (n=200)
  +20 천공의 검    84.8  (n=200)
  +22 전설의 검    92.7  (n=159)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 23% / 37% / 44% / 49% / 53% / 58%
max hit: median 2만
final autoLv median 41; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 4.2 / 4.5 / 3.5 / 3.1 / 3.3

(sim took 7.1 s)

## policy: smart (only fights winnable bosses — realistic player) — 200 seeds, cap 300 min

ending time (min): median 87.7, p10 71.5, p90 112.6  (min 56.5, max 153.4)
unfinished seeds (>300 min): 0
avg destroys: 2.46  (p10 1, p90 4, 0-destroy seeds: 8, max 18)
destroyed-at level median 16, range 7..22
best enhance: median +22, max +24
avg enhance attempts: 106

stage reach time, median min (all seeds that reached it):
  stage 10     1.1  (+1.1, n=200)
  stage 20     8.4  (+7.4, n=200)
  stage 30    27.4  (+19.0, n=200)
  stage 40    50.0  (+22.5, n=200)
  stage 50    72.3  (+22.3, n=200)
  ending      87.7  (+15.5, n=200)
  longest 10-stage gap: 22.5 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.04 / 0.47 / 0.61 / 1.32
avg boss timeouts per run: 22.9 (~11 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        2.3  (n=200)
  + 6 강철 검     10.0  (n=200)
  + 8 은빛 검     15.9  (n=200)
  +11 불꽃의 검    30.8  (n=200)
  +14 서리의 검    49.9  (n=200)
  +16 번개의 검    54.0  (n=200)
  +18 용살검      65.5  (n=200)
  +20 천공의 검    75.2  (n=200)
  +22 전설의 검    82.7  (n=158)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 26% / 39% / 46% / 51% / 55% / 58%
max hit: median 2만
final autoLv median 41; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 4.2 / 4.5 / 3.5 / 3.1 / 3.3

(sim took 6.3 s)
```

Criteria (retune round):
- smart: median 82~98 → 87.7 ✓ · p10 ≥ 60 → 71.5 ✓ · p90 ≤ 130 → 112.6 ✓ · longest 10-stage gap ≤ 25 → 22.5 ✓
- spec: median ≤ 105 → 99.7 ✓ · p90 ≤ 150 → 122.5 ✓ · unfinished 0 ✓
- destroys avg 2~6, p90 ≤ 9: spec 2.33 / p90 4 ✓ · smart 2.46 / p90 4 ✓
- normal monsters on zone arrival take 3.1~4.5 hits (2~5) ✓

History: provisional numbers gave median 9.2 min; first tune (spec only) 89.0 min.
