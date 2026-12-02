# Balance sim result (v2: 7 rarities, 28 weapons with traits — Task 5b-1)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100. Policy: header of `sim/simulate.mjs` (Task 4 purse policy; weapons now chosen by trait-aware farming DPS, best boss weapon swapped in for boss fights).

Tuning in 5b-1: rarity mults compressed to ~1.35x per step (1 / 1.35 / 1.85 / 2.5 / 3.4 / 4.6 / 6.3) — a first try at 1.4x (mythic 8) let an early legend/mythic decide the run (p10 53 min); GATE_RARITY [1, 2, 2.95, 4.5, 6.1]; rates 52.25 / 25 / 12 / 6 / 3.3 / 1.2 / 0.25 %.

Criteria (3 clicks/s unless noted):
- ending median 82–98 → 94.7 ✓ · p10 ≥ 60 → 63.6 ✓ · p90 ≤ 135 → 134.9 ✓ (tight) · unfinished 0 ✓
- hold-out seeds 201..400: median 94.5, p10 62.2, p90 130.7, unfinished 0 ✓
- 2 clicks/s median ≤ 125 → 108.7 ✓ · 5 clicks/s median ≥ 60 → 65.9 ✓ (both 0 unfinished)
- destroys avg 2–6 → 2.21 ✓, p90 ≤ 9 → 4 ✓
- pulls median 40–80 → 61 ✓
- first enhance ≤ 60 s → 5.7 s ✓ · second pull ≤ 120 s → 87.3 s ✓
- R8: first epic+ median ≤ 15 min → 11.1 ✓ (hold-out 13.3) · first unique+ ≤ 40 min → 35.9 ✓ (hold-out 35.1) · legend+ in ≥ 50% of runs → 65% ✓ (hold-out 62%) · mythic in 10–20% of runs → 19% ✓ (hold-out 17%)
- (not targets: at 2 clicks/s first epic+ 15.8 / unique+ 46.5 min, mythic 21%; at 5 clicks/s legend+ 44%, mythic 10% — shorter runs pull less)
- +0 sell arbitrage: gacha test 'pulling +0 weapons to sell never pays' passes

Pull rarity with pity (200k single pulls): common 51.9%, uncommon 24.9%, rare 11.9%, epic 6.0%, unique 3.6%, legend 1.36%, mythic 0.29%.

```

> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 94.7, p10 63.6, p90 134.9  (min 27.2, max 221.9)
unfinished seeds (>300 min): 0
destroys: avg 2.21, p90 4, max 8, 0-destroy seeds 9; by zone 0.00 / 0.30 / 0.66 / 0.63 / 0.63
destroyed-at level median 14, range 7..24
pulls per run: median 61, p10 40, p90 96 (by 30 min 12, by 60 min 33); sold median 44; 10-pulls avg 2.32; rebuild swaps avg 2.33
gold split (avg share of kill gold): tickets 43%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.6, p10 0.4, p90 1.0
R8: first epic+ median 11.1 min (<= 15); first unique+ median 35.9 min (<= 40); legend+ in 65% of runs (>= 50%); mythic in 19% of runs (10-20%)
first legend+ median 90.3 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 7.2
equipped rarity at the end: 커먼 9, 언커먼 12, 레어 26, 에픽 48, 유니크 64, 레전드 32, 미스틱 9
median ending by end rarity: 커먼 101.7 (n=9), 언커먼 97.6 (n=12), 레어 108.4 (n=26), 에픽 96.1 (n=48), 유니크 95.1 (n=64), 레전드 91.4 (n=32), 미스틱 88.7 (n=9)
median ending by destroys: 0-2 89.2 (n=133), 3-5 108.0 (n=60), 6+ 129.0 (n=7)
first enhance: median 5.7 s, p90 6.5 s; second pull: median 87.3 s, p90 96.5 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 86

stage reach time, median min:
  stage 10     1.1  (+1.1, n=200)
  stage 20     1.9  (+0.8, n=200)
  stage 30    23.7  (+21.8, n=200)
  stage 40    54.6  (+30.9, n=200)
  stage 50    75.0  (+20.4, n=200)
  ending      94.7  (+19.7, n=200)
  longest 10-stage gap: 30.9 min
avg boss timeouts per run: 0.0
max hit median 2.4조; first ≥1억 at median 38.6 min (n=200); ≥1조 at median 90.2 min (200/200 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +1%p; stage moves avg 22.6

(sim took 62.1 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 108.7, p10 69.6, p90 145.8  (min 32.1, max 176.0)
unfinished seeds (>300 min): 0
destroys: avg 2.15, p90 4, max 16, 0-destroy seeds 9; by zone 0.00 / 0.37 / 0.61 / 0.64 / 0.53
destroyed-at level median 14, range 7..23
pulls per run: median 61, p10 40, p90 95 (by 30 min 12, by 60 min 30); sold median 46; 10-pulls avg 2.44; rebuild swaps avg 2.22
gold split (avg share of kill gold): tickets 41%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.7, p10 0.4, p90 1.1
R8: first epic+ median 15.8 min (<= 15); first unique+ median 46.5 min (<= 40); legend+ in 67% of runs (>= 50%); mythic in 21% of runs (10-20%)
first legend+ median 88.2 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 5.6
equipped rarity at the end: 커먼 2, 언커먼 6, 레어 6, 에픽 32, 유니크 31, 레전드 15, 미스틱 8
median ending by end rarity: 커먼 118.0 (n=2), 언커먼 110.5 (n=6), 레어 153.3 (n=6), 에픽 106.3 (n=32), 유니크 122.7 (n=31), 레전드 98.9 (n=15), 미스틱 106.1 (n=8)
median ending by destroys: 0-2 106.1 (n=70), 3-5 118.0 (n=27), 6+ 135.4 (n=3)
first enhance: median 6.6 s, p90 8.1 s; second pull: median 109.1 s, p90 152.1 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 84

stage reach time, median min:
  stage 10     1.3  (+1.3, n=100)
  stage 20     2.3  (+1.0, n=100)
  stage 30    38.2  (+35.8, n=100)
  stage 40    69.1  (+30.9, n=100)
  stage 50    91.1  (+22.0, n=100)
  ending     108.7  (+17.6, n=100)
  longest 10-stage gap: 35.8 min
avg boss timeouts per run: 0.0
max hit median 2.4조; first ≥1억 at median 46.6 min (n=100); ≥1조 at median 104.5 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +100%, luck median +0%p; stage moves avg 19.4

(sim took 39.3 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 65.9, p10 45.2, p90 89.5  (min 24.3, max 119.4)
unfinished seeds (>300 min): 0
destroys: avg 1.89, p90 3, max 7, 0-destroy seeds 6; by zone 0.00 / 0.30 / 0.65 / 0.51 / 0.43
destroyed-at level median 13, range 7..23
pulls per run: median 52, p10 33, p90 75 (by 30 min 16, by 60 min 40); sold median 37; 10-pulls avg 1.78; rebuild swaps avg 2.15
gold split (avg share of kill gold): tickets 40%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.5, p10 0.3, p90 0.7
R8: first epic+ median 7.9 min (<= 15); first unique+ median 23.8 min (<= 40); legend+ in 44% of runs (>= 50%); mythic in 10% of runs (10-20%)
first legend+ median - min; epic+ in 100%, unique+ in 96% of runs; boss-weapon swaps avg 7.3
equipped rarity at the end: 커먼 4, 언커먼 8, 레어 11, 에픽 29, 유니크 33, 레전드 10, 미스틱 5
median ending by end rarity: 커먼 73.6 (n=4), 언커먼 77.4 (n=8), 레어 67.8 (n=11), 에픽 64.3 (n=29), 유니크 64.0 (n=33), 레전드 58.7 (n=10), 미스틱 60.5 (n=5)
median ending by destroys: 0-2 64.0 (n=77), 3-5 72.4 (n=21), 6+ 106.4 (n=2)
first enhance: median 2.7 s, p90 3.3 s; second pull: median 43.7 s, p90 48.1 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 77

stage reach time, median min:
  stage 10     0.5  (+0.5, n=100)
  stage 20     1.0  (+0.5, n=100)
  stage 30    13.8  (+12.8, n=100)
  stage 40    33.7  (+19.9, n=100)
  stage 50    52.2  (+18.5, n=100)
  ending      65.9  (+13.7, n=100)
  longest 10-stage gap: 19.9 min
avg boss timeouts per run: 0.0
max hit median 2조; first ≥1억 at median 23.9 min (n=100); ≥1조 at median 62.9 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +100%, luck median +0%p; stage moves avg 21.4

(sim took 24.8 s)
```
