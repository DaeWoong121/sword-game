# Balance sim result (v2 + 골드 강화 상점 and a smoothed stage curve)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100.
Policy: header of `sim/simulate.mjs` (v2 purse policy, plus the gold-shop rule: buy the cheapest gold-shop
level whose cost is <= 60 s of the player's recent kill income and fits in the gold not set aside for tickets;
상인의 인맥 only after the first bought ticket).

## What changed (gold-shop task)
- The v2 curve had walls: stages 1-20 in 2 min, then ~20 min stuck on the 20, 30, 40 and 50 bosses
  (time at the boss stage: 21 / 23 / 19 / 18 min median; longest zone p90 47 min).
- Normal hp now climbs linearly inside a zone (ZONE_HITS x previous wall -> ZONE_END x next wall,
  `ZONE_CURVE` 1), so each stage asks for about the same extra gold; boss hp per zone `BOSS_SCALE`.
  Gates `BOSS_GATE` [4.5, 9.5, 14.5, 19, 23.5].
- Gold: x1.42 per stage on average, only x1.05 inside a zone (a lucky weapon that farms deeper earns little
  extra: keeps the run-time spread down), `GOLD_ZONE` per-zone scale [8, 8.5, 12.5, 10.5, 6.3].
- Tickets: flat 500 G to stage 6, x1.9/stage to stage 10, then 250 kills x 1.1^(stage-11) (income grows faster
  than monster gold because of the gold shop and auto).
- Destroy odds 11% at +7 rising to a 14.5% cap (was 9% -> 12%): fewer attempts per run now, destroys stay 2-6.
- Gold shop: 황금 손길 300 G x1.6/lv (+15%/lv), 행운의 주머니 1,500 G x4/lv (+2%p/lv, cap 30%, x10 gold),
  상인의 인맥 2,000 G x5/lv (-4%/lv, cap -40%).

## Criteria (3 clicks/s unless noted)
- ending median 82–98 → 93.5 ✓ · p10 ≥ 60 → 66.4 ✓ · p90 ≤ 135 → 121.0 ✓ · unfinished 0 ✓
- hold-out seeds 201..400: median 90.6, p10 61.4, p90 117.4, unfinished 0 ✓
- 2 clicks/s median ≤ 125 → 105.6 ✓ · 5 clicks/s median ≥ 60 → 66.8 ✓ (both 0 unfinished)
- zone times (boss to boss, per seed) median 12–25 (zone 1 ~5–10): 8.4 / 16.7 / 21.5 / 22.2 / 19.8 ✓;
  longest zone p90 ≤ 35 → 34.2 ✓ (hold-out 30.4); time at the boss stage median 3.2 / 0.5 / 7.5 / 1.0 / 1.9 min
- gold shop purchases median ≥ 15 → 68 ✓ (end levels: 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10)
- destroys avg 2–6 → 2.21 ✓, p90 ≤ 9 → 4 ✓
- pulls median 40–80 → 60 ✓
- first enhance ≤ 60 s → 1.7 s ✓ · second pull ≤ 120 s → 29.7 s ✓
- first epic+ ≤ 15 min → 2.4 ✓ · legend+ ≥ 50% → 59% ✓ · mythic 10–20% → 13% ✓
- +0 sell arbitrage: gacha test 'pulling +0 weapons to sell never pays' and the gold-shop test at the max
  merchant discount pass; bare-hand ticket tests pass
- without the gold shop (SIM_GS_SEC=0, 100 seeds) 96 of 100 runs do not finish in 300 min: the shop is part of the curve

## Zone times before / after (3 clicks/s, seeds 1..200, per-seed medians, p90 in brackets)

| zone (stages) | v2 before | now | time at its boss stage before → now |
|---|---|---|---|
| Z1 (1-10) | 1.5 (1.6) | 8.4 (24.0) | 0.4 → 3.2 |
| Z2 (11-20) | 21.2 (37.1) | 16.7 (31.1) | 20.7 → 0.5 |
| Z3 (21-30) | 23.6 (47.3) | 21.5 (32.9) | 22.6 → 7.5 |
| Z4 (31-40) | 19.7 (37.9) | 22.2 (28.8) | 18.8 → 1.0 |
| Z5 (41-50) | 19.2 (35.9) | 19.8 (34.2) | 18.2 → 1.9 |

```

> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 93.5, p10 66.4, p90 121.0  (min 31.1, max 173.5)
unfinished seeds (>300 min): 0
destroys: avg 2.21, p90 4, max 18, 0-destroy seeds 11; by zone 0.00 / 0.17 / 0.78 / 0.69 / 0.57
destroyed-at level median 14, range 7..23
pulls per run: median 60, p10 36, p90 82 (by 30 min 14, by 60 min 37); sold median 44; 10-pulls avg 1.93; rebuild swaps avg 2.25
gold split (avg share of kill gold): tickets 17%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.6, p10 0.2, p90 1.1
R8: first epic+ median 2.4 min (<= 15); first unique+ median 22.6 min (<= 40); legend+ in 59% of runs (>= 50%); mythic in 13% of runs (10-20%)
first legend+ median 68.8 min; epic+ in 100%, unique+ in 99% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 4, 언커먼 13, 레어 51, 에픽 53, 유니크 47, 레전드 28, 미스틱 4
median ending by end rarity: 커먼 93.8 (n=4), 언커먼 100.5 (n=13), 레어 106.6 (n=51), 에픽 94.2 (n=53), 유니크 88.2 (n=47), 레전드 84.3 (n=28), 미스틱 84.3 (n=4)
median ending by destroys: 0-2 89.6 (n=142), 3-5 102.5 (n=47), 6+ 109.0 (n=11)
first enhance: median 1.7 s, p90 2.1 s; second pull: median 29.7 s, p90 32.1 s
bare-hands time: median 0.0 s, p90 0.0 s, max 3.9 s
best enhance: median +23, max +25; avg enhance attempts 74

stage reach time, median min:
  stage 10     4.5  (+4.5, n=200)
  stage 20    23.1  (+18.6, n=200)
  stage 30    48.9  (+25.8, n=200)
  stage 40    70.3  (+21.4, n=200)
  stage 50    90.9  (+20.5, n=200)
  ending      93.5  (+2.6, n=200)
  longest 10-stage gap: 25.8 min
zone times per seed (boss to boss, min): Z1 (1-10) med 8.4 p90 24.0 | Z2 (11-20) med 16.7 p90 31.1 | Z3 (21-30) med 21.5 p90 32.9 | Z4 (31-40) med 22.2 p90 28.8 | Z5 (41-50) med 19.8 p90 34.2
  longest zone: median 22.2, p90 34.2 min; per seed, the longest zone median 28.4 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 3.2/11.2, 20: 0.5/14.9, 30: 7.5/13.5, 40: 1.0/12.2, 50: 1.9/13.6
milestone gaps per seed (min): →10 med 4.5 p90 13.2 | →20 med 17.8 p90 27.2 | →30 med 21.6 p90 35.2 | →40 med 22.3 p90 31.4 | →50 med 19.8 p90 30.4 | ending med 1.9 p90 13.6
gold shop purchases per run: median 68, p10 64, p90 69; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.6조; first ≥1억 at median 38.4 min (n=200); ≥1조 at median 92.7 min (198/200 finished seeds before the ending)
final autoLv median 44; perm atk median +125%, luck median +0%p; stage moves avg 391.4

(sim took 43.0 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 105.6, p10 80.8, p90 153.8  (min 62.8, max 215.1)
unfinished seeds (>300 min): 0
destroys: avg 2.06, p90 3, max 11, 0-destroy seeds 2; by zone 0.00 / 0.11 / 0.76 / 0.59 / 0.60
destroyed-at level median 15, range 7..23
pulls per run: median 61, p10 40, p90 102 (by 30 min 14, by 60 min 35); sold median 45; 10-pulls avg 2.21; rebuild swaps avg 2.12
gold split (avg share of kill gold): tickets 17%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.7, p10 0.3, p90 1.2
R8: first epic+ median 3.0 min (<= 15); first unique+ median 27.6 min (<= 40); legend+ in 62% of runs (>= 50%); mythic in 16% of runs (10-20%)
first legend+ median 80.2 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 4, 언커먼 9, 레어 21, 에픽 32, 유니크 22, 레전드 11, 미스틱 1
median ending by end rarity: 커먼 105.6 (n=4), 언커먼 127.4 (n=9), 레어 110.4 (n=21), 에픽 105.4 (n=32), 유니크 105.1 (n=22), 레전드 100.4 (n=11), 미스틱 84.4 (n=1)
median ending by destroys: 0-2 106.3 (n=71), 3-5 105.1 (n=27), 6+ 99.3 (n=2)
first enhance: median 2.1 s, p90 2.6 s; second pull: median 37.1 s, p90 40.4 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +24, max +25; avg enhance attempts 72

stage reach time, median min:
  stage 10     5.7  (+5.7, n=100)
  stage 20    36.4  (+30.7, n=100)
  stage 30    59.4  (+23.0, n=100)
  stage 40    83.7  (+24.3, n=100)
  stage 50   103.0  (+19.4, n=100)
  ending     105.6  (+2.5, n=100)
  longest 10-stage gap: 30.7 min
zone times per seed (boss to boss, min): Z1 (1-10) med 20.5 p90 31.5 | Z2 (11-20) med 21.9 p90 31.8 | Z3 (21-30) med 25.9 p90 37.5 | Z4 (31-40) med 23.5 p90 35.3 | Z5 (41-50) med 23.4 p90 38.7
  longest zone: median 25.9, p90 38.7 min; per seed, the longest zone median 31.5 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 12.4/17.3, 20: 3.2/14.5, 30: 9.4/14.7, 40: 8.7/13.2, 50: 7.1/16.3
milestone gaps per seed (min): →10 med 5.7 p90 15.9 | →20 med 28.6 p90 34.9 | →30 med 23.3 p90 36.4 | →40 med 23.7 p90 36.4 | →50 med 22.4 p90 35.4 | ending med 7.1 p90 16.3
gold shop purchases per run: median 68, p10 64, p90 69; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.8조; first ≥1억 at median 48.3 min (n=100); ≥1조 at median 104.6 min (100/100 finished seeds before the ending)
final autoLv median 45; perm atk median +125%, luck median +0%p; stage moves avg 387.6

(sim took 27.7 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 66.8, p10 43.9, p90 87.9  (min 28.3, max 149.6)
unfinished seeds (>300 min): 0
destroys: avg 2.07, p90 3, max 14, 0-destroy seeds 4; by zone 0.00 / 0.13 / 0.61 / 0.78 / 0.55
destroyed-at level median 15, range 7..23
pulls per run: median 59, p10 34, p90 82 (by 30 min 32, by 60 min 56); sold median 45; 10-pulls avg 1.86; rebuild swaps avg 1.94
gold split (avg share of kill gold): tickets 14%, sales 0%; boss tickets avg 11.0
single ticket price in minutes of kill income (last 60 s): median 0.5, p10 0.1, p90 0.8
R8: first epic+ median 1.2 min (<= 15); first unique+ median 16.3 min (<= 40); legend+ in 48% of runs (>= 50%); mythic in 12% of runs (10-20%)
first legend+ median - min; epic+ in 100%, unique+ in 99% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 1, 언커먼 11, 레어 25, 에픽 20, 유니크 28, 레전드 11, 미스틱 4
median ending by end rarity: 커먼 85.0 (n=1), 언커먼 83.2 (n=11), 레어 80.5 (n=25), 에픽 59.9 (n=20), 유니크 60.0 (n=28), 레전드 50.7 (n=11), 미스틱 75.2 (n=4)
median ending by destroys: 0-2 65.8 (n=77), 3-5 75.2 (n=20), 6+ 68.6 (n=3)
first enhance: median 0.9 s, p90 1.1 s; second pull: median 14.9 s, p90 16.4 s
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +23, max +25; avg enhance attempts 72

stage reach time, median min:
  stage 10     2.3  (+2.3, n=100)
  stage 20    13.9  (+11.6, n=100)
  stage 30    31.9  (+18.1, n=100)
  stage 40    47.4  (+15.4, n=100)
  stage 50    63.7  (+16.4, n=100)
  ending      66.8  (+3.1, n=100)
  longest 10-stage gap: 18.1 min
zone times per seed (boss to boss, min): Z1 (1-10) med 2.9 p90 7.6 | Z2 (11-20) med 11.3 p90 24.0 | Z3 (21-30) med 18.7 p90 23.9 | Z4 (31-40) med 17.8 p90 24.2 | Z5 (41-50) med 14.9 p90 27.3
  longest zone: median 18.7, p90 27.3 min; per seed, the longest zone median 22.2 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 0.6/0.7, 20: 0.4/0.5, 30: 0.4/11.0, 40: 0.4/9.5, 50: 1.5/12.8
milestone gaps per seed (min): →10 med 2.3 p90 7.1 | →20 med 11.5 p90 22.1 | →30 med 17.6 p90 21.9 | →40 med 17.8 p90 23.9 | →50 med 14.1 p90 26.8 | ending med 1.5 p90 12.8
gold shop purchases per run: median 68, p10 64, p90 69; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.6조; first ≥1억 at median 20.6 min (n=100); ≥1조 at median 65.6 min (99/100 finished seeds before the ending)
final autoLv median 43; perm atk median +125%, luck median +1%p; stage moves avg 425.1

(sim took 13.7 s)
```
