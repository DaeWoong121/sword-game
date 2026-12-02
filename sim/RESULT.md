# Balance sim result (v2: gacha weapons, round R7)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100. Policy: header of `sim/simulate.mjs` (task-4 brief policy; tickets from a purse of 55% of income — the brief's rule verbatim never saves for an enhance and stalls every seed; after 10 singles the player saves for a 10-pull, which gives 11 weapons).

Criteria (3 clicks/s unless noted):
- ending median 82–98 → 95.4 ✓ · p10 ≥ 60 → 62.7 ✓ · p90 ≤ 135 (R7) → 128.5 ✓ · unfinished 0 ✓
- hold-out seeds 201..400: median 95.2, p10 63.5, p90 135.2 (≤ 140 ✓), unfinished 0
- 2 clicks/s median ≤ 125 → 108.3 ✓, unfinished 0 ✓ · 5 clicks/s median ≥ 60 → 66.8 ✓
- destroys avg 2–6 → 2.46 ✓, p90 ≤ 9 → 5 ✓
- pulls median 40–80 → 58 ✓ (2.1 ten-pulls per run)
- R7: first epic+ median ≤ 35 min → 19.8 min ✓ (hold-out 23.4) · legend before the ending ≥ 50% of seeds → 64% ✓ (hold-out 56%)
- first enhance ≤ 60 s → 6.1 s ✓ · second pull ≤ 120 s → 98.1 s ✓
- bare-hands median ≤ 1 min / max ≤ 5 min → 0 s / 0 s ✓
- first ≥1억 hit at median 35.7 min (mid-run) ✓ · ≥1조 before the ending in 200/200 seeds ✓

Pull rarity with pity (200k single pulls): common 57.7%, uncommon 24.8%, rare 11.1%, epic 5.2%, legend 1.26%.

```

> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 95.4, p10 62.7, p90 128.5  (min 27.4, max 175.9)
unfinished seeds (>300 min): 0
destroys: avg 2.46, p90 5, max 13, 0-destroy seeds 10; by zone 0.00 / 0.51 / 0.64 / 0.68 / 0.64
destroyed-at level median 14, range 7..24
pulls per run: median 58, p10 37, p90 82 (by 30 min 14, by 60 min 31); sold median 42; 10-pulls avg 2.13; rebuild swaps avg 2.50
gold split (avg share of kill gold): tickets 43%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.7, p10 0.4, p90 1.0
R7: first epic+ median 19.8 min (target <= 35); seeds with a legend before the ending 64% (target >= 50%)
first epic+: median 19.8 min (100% of seeds); first legend: median 58.6 min (64% of seeds)
equipped rarity at the end: 일반 6, 고급 20, 희귀 57, 영웅 75, 전설 42
median ending by end rarity: 일반 132.3 (n=6), 고급 107.8 (n=20), 희귀 95.5 (n=57), 영웅 94.4 (n=75), 전설 81.9 (n=42)
median ending by destroys: 0-2 90.3 (n=131), 3-5 101.6 (n=58), 6+ 128.3 (n=11)
first enhance: median 6.1 s, p90 8.5 s; second pull: median 98.1 s, p90 108.9 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 93

stage reach time, median min:
  stage 10     1.2  (+1.2, n=200)
  stage 20     2.1  (+0.9, n=200)
  stage 30    21.6  (+19.5, n=200)
  stage 40    53.0  (+31.4, n=200)
  stage 50    76.5  (+23.5, n=200)
  ending      95.4  (+18.9, n=200)
  longest 10-stage gap: 31.4 min
avg boss timeouts per run: 0.0
max hit median 2.1조; first ≥1억 at median 35.7 min (n=200); ≥1조 at median 92.1 min (200/200 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +1%p; stage moves avg 16.1

(sim took 22.2 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 108.3, p10 64.0, p90 151.4  (min 35.8, max 242.8)
unfinished seeds (>300 min): 0
destroys: avg 2.46, p90 5, max 12, 0-destroy seeds 4; by zone 0.00 / 0.61 / 0.59 / 0.67 / 0.59
destroyed-at level median 13, range 7..23
pulls per run: median 61, p10 40, p90 97 (by 30 min 12, by 60 min 29); sold median 44; 10-pulls avg 2.43; rebuild swaps avg 2.51
gold split (avg share of kill gold): tickets 39%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.7, p10 0.4, p90 1.1
R7: first epic+ median 24.4 min (target <= 35); seeds with a legend before the ending 62% (target >= 50%)
first epic+: median 24.4 min (100% of seeds); first legend: median 58.1 min (62% of seeds)
equipped rarity at the end: 일반 2, 고급 9, 희귀 28, 영웅 35, 전설 26
median ending by end rarity: 일반 137.6 (n=2), 고급 116.3 (n=9), 희귀 114.9 (n=28), 영웅 104.6 (n=35), 전설 93.2 (n=26)
median ending by destroys: 0-2 105.2 (n=60), 3-5 108.3 (n=36), 6+ 148.7 (n=4)
first enhance: median 7.6 s, p90 10.1 s; second pull: median 153.6 s, p90 167.1 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 92

stage reach time, median min:
  stage 10     1.5  (+1.5, n=100)
  stage 20     3.1  (+1.6, n=100)
  stage 30    39.0  (+36.0, n=100)
  stage 40    65.3  (+26.2, n=100)
  stage 50    89.2  (+24.0, n=100)
  ending     108.3  (+19.0, n=100)
  longest 10-stage gap: 36.0 min
avg boss timeouts per run: 0.0
max hit median 2.4조; first ≥1억 at median 48.5 min (n=100); ≥1조 at median 101.8 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +100%, luck median +1%p; stage moves avg 14.3

(sim took 12.3 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 66.8, p10 38.3, p90 94.1  (min 25.1, max 137.5)
unfinished seeds (>300 min): 0
destroys: avg 2.28, p90 4, max 8, 0-destroy seeds 5; by zone 0.00 / 0.45 / 0.56 / 0.63 / 0.64
destroyed-at level median 15, range 7..23
pulls per run: median 52, p10 32, p90 79 (by 30 min 16, by 60 min 39); sold median 37; 10-pulls avg 1.79; rebuild swaps avg 2.28
gold split (avg share of kill gold): tickets 38%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.5, p10 0.4, p90 0.8
R7: first epic+ median 12.1 min (target <= 35); seeds with a legend before the ending 56% (target >= 50%)
first epic+: median 12.1 min (99% of seeds); first legend: median 27.5 min (56% of seeds)
equipped rarity at the end: 일반 3, 고급 6, 희귀 36, 영웅 39, 전설 16
median ending by end rarity: 일반 81.5 (n=3), 고급 71.2 (n=6), 희귀 73.4 (n=36), 영웅 63.2 (n=39), 전설 60.2 (n=16)
median ending by destroys: 0-2 62.2 (n=67), 3-5 71.0 (n=30), 6+ 77.5 (n=3)
first enhance: median 3.1 s, p90 4.1 s; second pull: median 48.3 s, p90 54.5 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 90

stage reach time, median min:
  stage 10     0.6  (+0.6, n=100)
  stage 20     1.1  (+0.5, n=100)
  stage 30    13.8  (+12.7, n=100)
  stage 40    32.7  (+18.9, n=100)
  stage 50    51.1  (+18.4, n=100)
  ending      66.8  (+15.7, n=100)
  longest 10-stage gap: 18.9 min
avg boss timeouts per run: 0.0
max hit median 2조; first ≥1억 at median 19.1 min (n=100); ≥1조 at median 62.3 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +1%p; stage moves avg 16.0

(sim took 8.5 s)
```
