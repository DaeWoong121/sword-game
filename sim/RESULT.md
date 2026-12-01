# Balance sim result

Final output of `npm run sim` (seeds 1..200, deterministic). Runs: `smart` at 3 (realistic, ruling R8), 2 and 5 clicks/s, and `spec` (brief policy verbatim) at 3 clicks/s. `SIM_CPS=n` / `SIM_POLICY=smart|spec` restrict the runs.
Both policies use the game's own `recommendedStage()` rule (highest reached stage where a normal monster dies in ≤ 5 clicks): after a destroy, or when the current stage needs > 8 hits, drop to it, and climb back as the sword recovers. The smart boss check uses the run's click rate; a maxed (+25) sword keeps retrying bosses.

Criteria (R8 round):
- smart @3/s: median 82–98 → 88.4 ✓ · p10 ≥ 60 → 75.0 ✓ · p90 ≤ 130 → 116.0 ✓ · unfinished 0 ✓
- smart @2/s: median ≤ 125 → 102.1 ✓ · unfinished 0 ✓
- smart @5/s: median ≥ 60 → 66.9 ✓
- spec @3/s: median ≤ 115 → 107.3 ✓ · p90 ≤ 160 → 135.3 ✓ · unfinished 0 ✓
- destroys avg 2–6, p90 ≤ 9: 2.77/5, 2.67/6, 2.50/5, 2.40/5 ✓
- @3/s: first ≥1억 hit at median 42.5 min (mid-run); every seed (n=200) hits ≥1조 before its ending ✓
- first enhance @3/s: median 42.1 s (≤ ~60 s) ✓

```
> node sim/simulate.mjs

# Sword Forge balance sim

## policy: smart @ 3 clicks/s (only fights winnable bosses — realistic player) — 200 seeds, cap 300 min

ending time (min): median 88.4, p10 75.0, p90 116.0  (min 68.3, max 180.6)
unfinished seeds (>300 min): 0
avg destroys: 2.77  (p10 1, p90 5, 0-destroy seeds: 6, max 18)
median ending by destroys: 0-1 → 81.1 (n=70), 2-3 → 88.9 (n=87), 4-6 → 108.4 (n=28), 7+ → 119.6 (n=15)
destroyed-at level median 14, range 7..23
first enhance at: median 42.1 s, p90 44.1 s
best enhance: median +23, max +24
avg enhance attempts: 83

stage reach time, median min (all seeds that reached it):
  stage 10     1.6  (+1.6, n=200)
  stage 20    15.3  (+13.7, n=200)
  stage 30    35.5  (+20.2, n=200)
  stage 40    57.4  (+22.0, n=200)
  stage 50    76.8  (+19.4, n=200)
  ending      88.4  (+11.6, n=200)
  longest 10-stage gap: 22.0 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.29 / 0.83 / 0.79 / 0.86
avg boss timeouts per run: 0.2 (~0 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        2.9  (n=200)
  + 6 강철 검     16.6  (n=200)
  + 8 은빛 검     21.3  (n=200)
  +11 불꽃의 검    39.2  (n=200)
  +14 서리의 검    57.0  (n=200)
  +16 번개의 검    64.8  (n=200)
  +18 용살검      74.0  (n=200)
  +20 천공의 검    80.7  (n=200)
  +22 전설의 검    84.3  (n=200)
  minutes between tiers: 2.9, 13.7, 4.6, 17.9, 17.8, 7.8, 9.2, 6.7, 3.6  (median 7.8, max 17.9)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 38% / 60% / 67% / 72% / 76% / 80%
max hit: median 1.6조; biggest hit first ≥1억 at median 42.5 min (n=200), ≥1조 at 87.9 min (n=200)
avg stage-select moves per run: 45.0
final autoLv median 43; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 2.9 / 3.2 / 5.9 / 4.7 / 5.6

(sim took 18.1 s)

## policy: smart @ 2 clicks/s (only fights winnable bosses — realistic player) — 200 seeds, cap 300 min

ending time (min): median 102.1, p10 85.2, p90 127.0  (min 75.3, max 161.8)
unfinished seeds (>300 min): 0
avg destroys: 2.67  (p10 1, p90 6, 0-destroy seeds: 14, max 15)
median ending by destroys: 0-1 → 93.9 (n=79), 2-3 → 105.1 (n=78), 4-6 → 106.9 (n=24), 7+ → 134.7 (n=19)
destroyed-at level median 15, range 7..23
first enhance at: median 52.6 s, p90 55.1 s
best enhance: median +23, max +24
avg enhance attempts: 81

stage reach time, median min (all seeds that reached it):
  stage 10     2.0  (+2.0, n=200)
  stage 20    17.7  (+15.7, n=200)
  stage 30    42.5  (+24.8, n=200)
  stage 40    66.4  (+23.9, n=200)
  stage 50    88.6  (+22.2, n=200)
  ending     102.1  (+13.5, n=200)
  longest 10-stage gap: 24.8 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.32 / 0.79 / 0.81 / 0.77
avg boss timeouts per run: 0.0 (~0 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        3.7  (n=200)
  + 6 강철 검     19.2  (n=200)
  + 8 은빛 검     24.4  (n=200)
  +11 불꽃의 검    44.3  (n=200)
  +14 서리의 검    65.5  (n=200)
  +16 번개의 검    74.4  (n=200)
  +18 용살검      83.0  (n=200)
  +20 천공의 검    91.3  (n=200)
  +22 전설의 검    96.0  (n=200)
  minutes between tiers: 3.7, 15.5, 5.2, 20.0, 21.2, 8.9, 8.6, 8.3, 4.7  (median 8.6, max 21.2)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 42% / 63% / 68% / 74% / 78% / 83%
max hit: median 1.9조; biggest hit first ≥1억 at median 49.1 min (n=200), ≥1조 at 100.0 min (n=200)
avg stage-select moves per run: 30.5
final autoLv median 43; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 2.9 / 3.2 / 3.2 / 4.7 / 4.0

(sim took 17.6 s)

## policy: smart @ 5 clicks/s (only fights winnable bosses — realistic player) — 200 seeds, cap 300 min

ending time (min): median 66.9, p10 54.5, p90 92.7  (min 44.6, max 130.0)
unfinished seeds (>300 min): 0
avg destroys: 2.50  (p10 1, p90 5, 0-destroy seeds: 10, max 14)
median ending by destroys: 0-1 → 60.3 (n=88), 2-3 → 70.0 (n=76), 4-6 → 86.5 (n=20), 7+ → 97.1 (n=16)
destroyed-at level median 15, range 7..22
first enhance at: median 21.1 s, p90 22.1 s
best enhance: median +23, max +23
avg enhance attempts: 77

stage reach time, median min (all seeds that reached it):
  stage 10     0.8  (+0.8, n=200)
  stage 20     7.5  (+6.7, n=200)
  stage 30    21.6  (+14.1, n=200)
  stage 40    39.4  (+17.8, n=200)
  stage 50    56.6  (+17.2, n=200)
  ending      66.9  (+10.4, n=200)
  longest 10-stage gap: 17.8 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.33 / 0.63 / 0.74 / 0.81
avg boss timeouts per run: 0.0 (~0 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        1.5  (n=200)
  + 6 강철 검      8.4  (n=200)
  + 8 은빛 검     11.7  (n=200)
  +11 불꽃의 검    24.1  (n=200)
  +14 서리의 검    38.6  (n=200)
  +16 번개의 검    46.3  (n=200)
  +18 용살검      53.4  (n=200)
  +20 천공의 검    58.9  (n=200)
  +22 전설의 검    63.2  (n=200)
  minutes between tiers: 1.5, 7.0, 3.2, 12.4, 14.5, 7.7, 7.1, 5.5, 4.3  (median 7.0, max 14.5)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 40% / 51% / 57% / 63% / 65% / 66%
max hit: median 1.4조; biggest hit first ≥1억 at median 26.5 min (n=200), ≥1조 at 66.3 min (n=200)
avg stage-select moves per run: 57.3
final autoLv median 43; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 2.9 / 5.9 / 5.9 / 4.7 / 5.6

(sim took 14.4 s)

## policy: spec @ 3 clicks/s (brief policy verbatim) — 200 seeds, cap 300 min

ending time (min): median 107.3, p10 87.7, p90 135.3  (min 76.7, max 189.8)
unfinished seeds (>300 min): 0
avg destroys: 2.40  (p10 1, p90 5, 0-destroy seeds: 15, max 13)
median ending by destroys: 0-1 → 94.6 (n=80), 2-3 → 110.3 (n=85), 4-6 → 125.9 (n=25), 7+ → 165.2 (n=10)
destroyed-at level median 14, range 7..23
first enhance at: median 42.1 s, p90 44.1 s
best enhance: median +23, max +24
avg enhance attempts: 74

stage reach time, median min (all seeds that reached it):
  stage 10     1.6  (+1.6, n=200)
  stage 20    16.8  (+15.2, n=200)
  stage 30    42.4  (+25.6, n=200)
  stage 40    66.2  (+23.8, n=200)
  stage 50    90.9  (+24.7, n=200)
  ending     107.3  (+16.4, n=200)
  longest 10-stage gap: 25.6 min
avg destroys by zone (stages 1-10, 11-20, ...): 0.00 / 0.39 / 0.68 / 0.69 / 0.66
avg boss timeouts per run: 40.4 (~20 min spent in lost boss fights)

sword tier first reached, median min:
  + 0 녹슨 검      0.0  (n=200)
  + 3 철검        3.4  (n=200)
  + 6 강철 검     18.6  (n=200)
  + 8 은빛 검     24.3  (n=200)
  +11 불꽃의 검    46.9  (n=200)
  +14 서리의 검    65.3  (n=200)
  +16 번개의 검    74.3  (n=200)
  +18 용살검      87.5  (n=200)
  +20 천공의 검    96.0  (n=200)
  +22 전설의 검   101.0  (n=200)
  minutes between tiers: 3.4, 15.2, 5.6, 22.6, 18.4, 9.0, 13.2, 8.5, 5.0  (median 9.0, max 22.6)

auto damage share by 15-min window (0-15, 15-30, ..., 75+): 36% / 57% / 64% / 69% / 73% / 79%
max hit: median 1.6조; biggest hit first ≥1억 at median 50.7 min (n=200), ≥1조 at 105.9 min (n=200)
avg stage-select moves per run: 37.5
final autoLv median 43; perm atk median +50%, luck median +0%p
normal monster hits-to-kill on first arrival (no crit), median by zone 1-10/11-20/...: 2.9 / 3.2 / 5.6 / 4.7 / 5.6

(sim took 18.5 s)
```
