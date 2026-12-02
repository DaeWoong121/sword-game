# Balance sim result (v2: gacha weapons)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100. Policy: see the header of `sim/simulate.mjs` (task-4 brief policy; tickets bought from a purse of 55% of income because the brief's rule verbatim never saves for an enhance — `SIM_TICKETS=literal` → 20/20 seeds unfinished, 112 pulls, 0 destroys).

Criteria (3 clicks/s unless noted):
- ending median 82–98 → 89.9 ✓ · p10 ≥ 60 → 61.2 ✓ · p90 ≤ 130 → 126.8 ✓ · unfinished 0 ✓
- 2 clicks/s median ≤ 125 → 109.3 ✓, unfinished 0 ✓ · 5 clicks/s median ≥ 60 → 64.4 ✓
- destroys avg 2–6 → 2.40 ✓, p90 ≤ 9 → 4 ✓ (2 cps 2.70/6, 5 cps 2.22/4)
- pulls median 40–80 → 58 ✓ (2 cps 63, 5 cps 50)
- first enhance ≤ 60 s → 6.5 s ✓ · second pull ≤ 120 s → 97.7 s (p90 108.5) ✓
- bare-hands median ≤ 1 min → 0 s, max ≤ 5 min → 0 s ✓ (no seed ever lost its last weapon; a bare player pays at most BARE_TICKET_PRICE = 40 G ≈ 10 s of stage-1 kills, see tests)
- first ≥1억 hit at median 36.3 min (mid-run) ✓ · ≥1조 before the ending in 200/200 seeds ✓

Checks: hold-out seeds 201..400 @3 cps: median 92.6, p10 63.7, p90 132.0 (just over 130: the p10/p90 window is tight for gacha luck), unfinished 0. Ticket share sensitivity @3 cps (200 seeds): 35% → median 81.8 / 33 pulls, 75% → median 119.5 / 104 pulls, unfinished 0 in both.
Pull rarity with pity (200k single pulls): common 61.6%, uncommon 24.5%, rare 11.4%, epic 2.15%, legend 0.39%.

Before tuning (Task 3 numbers, this sim, 3 cps): median 16.2 min, p10 10.0, p90 24.1, 54 pulls, first epic 8.7 min, second pull 155 s (boss tickets were re-farmable: 18.8 per run).

```

> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 89.9, p10 61.2, p90 126.8  (min 45.3, max 200.2)
unfinished seeds (>300 min): 0
destroys: avg 2.40, p90 4, max 10, 0-destroy seeds 8; by zone 0.00 / 0.51 / 0.55 / 0.69 / 0.65
destroyed-at level median 14, range 7..24
pulls per run: median 58, p10 39, p90 83 (by 30 min 16, by 60 min 34); sold median 40; rebuild swaps avg 2.30
gold split (avg share of kill gold): tickets 40%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.7, p10 0.4, p90 1.0
first epic+: median 76.4 min (87% of seeds); first legend: median 80.0 min (22% of seeds)
equipped rarity at the end: 일반 11, 고급 25, 희귀 118, 영웅 34, 전설 12
median ending by end rarity: 일반 94.6 (n=11), 고급 110.4 (n=25), 희귀 89.8 (n=118), 영웅 89.0 (n=34), 전설 86.2 (n=12)
median ending by destroys: 0-2 88.2 (n=127), 3-5 95.0 (n=60), 6+ 105.8 (n=13)
first enhance: median 6.5 s, p90 8.5 s; second pull: median 97.7 s, p90 108.5 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 89

stage reach time, median min:
  stage 10     1.2  (+1.2, n=200)
  stage 20     2.1  (+0.9, n=200)
  stage 30    25.7  (+23.6, n=200)
  stage 40    52.8  (+27.1, n=200)
  stage 50    76.5  (+23.6, n=200)
  ending      89.9  (+13.4, n=200)
  longest 10-stage gap: 27.1 min
avg boss timeouts per run: 0.0
max hit median 1.8조; first ≥1억 at median 36.3 min (n=200); ≥1조 at median 87.0 min (200/200 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +1%p; stage moves avg 15.5

(sim took 20.8 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 109.3, p10 81.6, p90 143.8  (min 50.2, max 165.0)
unfinished seeds (>300 min): 0
destroys: avg 2.70, p90 6, max 9, 0-destroy seeds 4; by zone 0.00 / 0.54 / 0.69 / 0.66 / 0.81
destroyed-at level median 14, range 7..23
pulls per run: median 63, p10 46, p90 88 (by 30 min 14, by 60 min 30); sold median 47; rebuild swaps avg 2.60
gold split (avg share of kill gold): tickets 42%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.7, p10 0.4, p90 1.1
first epic+: median 85.4 min (92% of seeds); first legend: median 92.2 min (13% of seeds)
equipped rarity at the end: 일반 6, 고급 11, 희귀 65, 영웅 16, 전설 2
median ending by end rarity: 일반 145.8 (n=6), 고급 97.9 (n=11), 희귀 109.3 (n=65), 영웅 100.0 (n=16), 전설 94.1 (n=2)
median ending by destroys: 0-2 97.9 (n=61), 3-5 111.4 (n=28), 6+ 126.3 (n=11)
first enhance: median 7.6 s, p90 10.1 s; second pull: median 153.1 s, p90 167.1 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 96

stage reach time, median min:
  stage 10     1.5  (+1.5, n=100)
  stage 20     3.1  (+1.6, n=100)
  stage 30    28.4  (+25.3, n=100)
  stage 40    65.1  (+36.7, n=100)
  stage 50    87.4  (+22.3, n=100)
  ending     109.3  (+21.9, n=100)
  longest 10-stage gap: 36.7 min
avg boss timeouts per run: 0.0
max hit median 2.3조; first ≥1억 at median 44.7 min (n=100); ≥1조 at median 101.9 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +1%p; stage moves avg 16.6

(sim took 12.0 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 64.4, p10 46.5, p90 84.7  (min 26.5, max 115.5)
unfinished seeds (>300 min): 0
destroys: avg 2.22, p90 4, max 12, 0-destroy seeds 7; by zone 0.00 / 0.41 / 0.64 / 0.62 / 0.55
destroyed-at level median 14, range 7..23
pulls per run: median 50, p10 37, p90 67 (by 30 min 22, by 60 min 43); sold median 33; rebuild swaps avg 2.06
gold split (avg share of kill gold): tickets 39%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.5, p10 0.4, p90 0.7
first epic+: median 57.4 min (70% of seeds); first legend: median 59.2 min (14% of seeds)
equipped rarity at the end: 일반 4, 고급 15, 희귀 64, 영웅 14, 전설 3
median ending by end rarity: 일반 88.3 (n=4), 고급 68.5 (n=15), 희귀 64.2 (n=64), 영웅 58.6 (n=14), 전설 63.0 (n=3)
median ending by destroys: 0-2 62.9 (n=71), 3-5 67.9 (n=25), 6+ 92.6 (n=4)
first enhance: median 3.1 s, p90 4.1 s; second pull: median 48.5 s, p90 54.3 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 83

stage reach time, median min:
  stage 10     0.6  (+0.6, n=100)
  stage 20     1.1  (+0.5, n=100)
  stage 30    12.9  (+11.8, n=100)
  stage 40    34.9  (+22.0, n=100)
  stage 50    52.3  (+17.5, n=100)
  ending      64.4  (+12.1, n=100)
  longest 10-stage gap: 22.0 min
avg boss timeouts per run: 0.0
max hit median 1.5조; first ≥1억 at median 20.7 min (n=100); ≥1조 at median 63.7 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +0%p; stage moves avg 15.1

(sim took 8.2 s)
```
