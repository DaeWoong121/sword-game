# Balance sim result (v2 + gold shop, fixed ticket price, lower gacha odds)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100.
Policy: header of `sim/simulate.mjs` (v2 purse policy, gold-shop rule, and the new gacha pace: the player buys
tickets at most once per `SIM_GACHA_GAP` = 60 s and every opening blocks clicks for its reveal).

## What changed (ticket fix)
- The ticket price followed the furthest stage and jumped x14-x54 the moment a zone was reached
  (6,516 G at stage 10 -> 354,250 G at stage 11). It is now one fixed price, `TICKET_PRICE` 6,500 G
  (merchant discount, 10-pack 10% off and the bare-hands 40 G cap unchanged).
- Gacha rates: common 62.097%, uncommon 25%, rare 8.6%, epic 3%, unique 1%, legend 0.3%, mythic 0.003%
  (were 52.25 / 25 / 12 / 6 / 3.3 / 1.2 / 0.25%). Pity 50 -> unique+ and the 10-pull rare+ stay.
- With a fixed price the purse no longer limits pulls late on (a ticket costs seconds of income), so the sim
  paces gacha visits (60 s). Pulls per run are ~900 and the mythic share depends on that pace:
  gap 30 s -> 1,718 pulls, mythic 7%; gap 120 s -> 472 pulls, mythic 0% (100 seeds each, 3 clicks/s).
- Retune: `GOLD_ZONE[0]` 8 -> 13 (first bought ticket at ~4 min), `BOSS_GATE[0]` 4.5 -> 4 (the stage 10 boss
  is met with a common/uncommon weapon now), `BOSS_SCALE[4]` 2.6 -> 2.1 (stage 50 boss was a second wall).

## Criteria (3 clicks/s unless noted)
- ending median 82-98 -> 89.9 ✓ · p10 >= 60 -> 71.5 ✓ · p90 <= 135 -> 108.8 ✓ · unfinished 0 ✓
- hold-out seeds 201..400: median 88.1, p10 64.1, p90 108.4, unfinished 0, mythic 8% ✓
- 2 clicks/s median <= 125 -> 99.4 ✓ · 5 clicks/s median 60.3 (both 0 unfinished)
- zone medians 8-25 -> 8.0 / 17.5 / 21.3 / 21.6 / 17.3 ✓; longest zone p90 <= 35 -> 29.4 ✓
- destroys avg 2-6 -> 2.91 ✓, p90 5
- first enhance <= 60 s -> 2.0 s ✓; first bought ticket median 3.8 min (p10 2.7, p90 4.4)
- gold shop purchases median 68 ✓
- first epic+ <= 25 min -> 9.4 ✓ · legend+ >= 30% -> 100% ✓ · mythic 3-10% -> 4% ✓ (hold-out 8%)
- pulls per run (no target): median 891, p10 705, p90 1105
- +0 sell arbitrage and bare-hand ticket tests pass

```

> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 89.9, p10 71.5, p90 108.8  (min 50.4, max 140.7)
unfinished seeds (>300 min): 0
destroys: avg 2.91, p90 5, max 30, 0-destroy seeds 4; by zone 0.00 / 0.18 / 0.98 / 0.95 / 0.79
destroyed-at level median 14, range 7..23
pulls per run: median 891, p10 705, p90 1105 (by 30 min 247, by 60 min 579); sold median 875; 10-pulls avg 80.99; rebuild swaps avg 4.59
gold split (avg share of kill gold): tickets 0%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s): median 0.0, p10 0.0, p90 0.0
R8: first epic+ median 9.4 min (<= 25); first unique+ median 11.6 min (<= 40); legend+ in 100% of runs (>= 30%); mythic in 4% of runs (3-10%)
first legend+ median 19.3 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 0, 언커먼 3, 레어 25, 에픽 34, 유니크 48, 레전드 88, 미스틱 2
median ending by end rarity: 커먼 - (n=0), 언커먼 97.2 (n=3), 레어 94.6 (n=25), 에픽 89.9 (n=34), 유니크 90.4 (n=48), 레전드 86.7 (n=88), 미스틱 78.5 (n=2)
median ending by destroys: 0-2 85.7 (n=113), 3-5 90.8 (n=67), 6+ 97.8 (n=20)
first enhance: median 2.0 s, p90 2.0 s; second pull: median 230.0 s, p90 263.6 s
first bought ticket: median 3.8 min, p10 2.7, p90 4.4 (n=200)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +23, max +24; avg enhance attempts 97

stage reach time, median min:
  stage 10     2.7  (+2.7, n=200)
  stage 20    23.5  (+20.8, n=200)
  stage 30    43.7  (+20.2, n=200)
  stage 40    66.2  (+22.5, n=200)
  stage 50    86.4  (+20.2, n=200)
  ending      89.9  (+3.5, n=200)
  longest 10-stage gap: 22.5 min
zone times per seed (boss to boss, min): Z1 (1-10) med 8.0 p90 15.2 | Z2 (11-20) med 17.5 p90 28.7 | Z3 (21-30) med 21.3 p90 29.4 | Z4 (31-40) med 21.6 p90 29.1 | Z5 (41-50) med 17.3 p90 26.6
  longest zone: median 21.6, p90 29.4 min; per seed, the longest zone median 27.3 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 5.3/12.4, 20: 0.5/14.0, 30: 2.9/14.1, 40: 1.0/13.3, 50: 0.4/8.2
milestone gaps per seed (min): →10 med 2.7 p90 2.9 | →20 med 20.9 p90 27.6 | →30 med 17.9 p90 33.2 | →40 med 22.2 p90 30.1 | →50 med 20.1 p90 31.1 | ending med 0.4 p90 8.2
gold shop purchases per run: median 68, p10 66, p90 68; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.2조; first ≥1억 at median 34.7 min (n=200); ≥1조 at median 89.1 min (181/200 finished seeds before the ending)
final autoLv median 43; perm atk median +125%, luck median +1%p; stage moves avg 481.9

(sim took 42.3 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 99.4, p10 72.7, p90 124.4  (min 58.4, max 170.9)
unfinished seeds (>300 min): 0
destroys: avg 2.36, p90 4, max 10, 0-destroy seeds 6; by zone 0.00 / 0.20 / 0.87 / 0.61 / 0.68
destroyed-at level median 14, range 7..22
pulls per run: median 967, p10 704, p90 1266 (by 30 min 206, by 60 min 538); sold median 952; 10-pulls avg 88.23; rebuild swaps avg 4.46
gold split (avg share of kill gold): tickets 0%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s): median 0.0, p10 0.0, p90 0.0
R8: first epic+ median 14.2 min (<= 25); first unique+ median 14.9 min (<= 40); legend+ in 100% of runs (>= 30%); mythic in 5% of runs (3-10%)
first legend+ median 23.3 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.1
equipped rarity at the end: 커먼 0, 언커먼 2, 레어 9, 에픽 19, 유니크 24, 레전드 46, 미스틱 0
median ending by end rarity: 커먼 - (n=0), 언커먼 126.4 (n=2), 레어 111.3 (n=9), 에픽 97.5 (n=19), 유니크 99.9 (n=24), 레전드 97.8 (n=46), 미스틱 - (n=0)
median ending by destroys: 0-2 95.0 (n=65), 3-5 111.3 (n=31), 6+ 122.4 (n=4)
first enhance: median 2.1 s, p90 2.1 s; second pull: median 287.1 s, p90 328.6 s
first bought ticket: median 4.8 min, p10 3.5, p90 5.5 (n=100)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +23, max +24; avg enhance attempts 89

stage reach time, median min:
  stage 10     3.3  (+3.3, n=100)
  stage 20    28.9  (+25.6, n=100)
  stage 30    49.9  (+21.0, n=100)
  stage 40    74.9  (+24.9, n=100)
  stage 50    96.8  (+21.9, n=100)
  ending      99.4  (+2.6, n=100)
  longest 10-stage gap: 25.6 min
zone times per seed (boss to boss, min): Z1 (1-10) med 11.8 p90 18.5 | Z2 (11-20) med 20.9 p90 29.5 | Z3 (21-30) med 24.0 p90 33.6 | Z4 (31-40) med 21.0 p90 27.4 | Z5 (41-50) med 18.8 p90 30.7
  longest zone: median 24.0, p90 33.6 min; per seed, the longest zone median 28.5 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 8.9/15.1, 20: 1.1/15.1, 30: 9.5/15.1, 40: 7.0/10.9, 50: 0.4/11.4
milestone gaps per seed (min): →10 med 3.3 p90 3.6 | →20 med 25.8 p90 32.5 | →30 med 18.7 p90 35.1 | →40 med 23.4 p90 33.0 | →50 med 21.2 p90 33.5 | ending med 0.4 p90 11.4
gold shop purchases per run: median 68, p10 66, p90 68; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.2조; first ≥1억 at median 41.7 min (n=100); ≥1조 at median 98.1 min (97/100 finished seeds before the ending)
final autoLv median 43; perm atk median +125%, luck median +1%p; stage moves avg 462.8

(sim took 23.1 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 60.3, p10 49.0, p90 79.0  (min 37.7, max 94.0)
unfinished seeds (>300 min): 0
destroys: avg 2.75, p90 5, max 13, 0-destroy seeds 6; by zone 0.00 / 0.14 / 0.80 / 0.99 / 0.82
destroyed-at level median 15, range 7..22
pulls per run: median 637, p10 517, p90 846 (by 30 min 302, by 60 min 616); sold median 620; 10-pulls avg 59.14; rebuild swaps avg 4.21
gold split (avg share of kill gold): tickets 0%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s): median 0.0, p10 0.0, p90 0.0
R8: first epic+ median 4.2 min (<= 25); first unique+ median 6.7 min (<= 40); legend+ in 99% of runs (>= 30%); mythic in 3% of runs (3-10%)
first legend+ median 10.7 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 0, 언커먼 1, 레어 13, 에픽 15, 유니크 39, 레전드 32, 미스틱 0
median ending by end rarity: 커먼 - (n=0), 언커먼 59.2 (n=1), 레어 64.4 (n=13), 에픽 66.5 (n=15), 유니크 62.4 (n=39), 레전드 56.8 (n=32), 미스틱 - (n=0)
median ending by destroys: 0-2 57.5 (n=56), 3-5 67.7 (n=36), 6+ 64.4 (n=8)
first enhance: median 1.8 s, p90 1.8 s; second pull: median 117.0 s, p90 133.2 s
first bought ticket: median 1.9 min, p10 1.2, p90 2.2 (n=100)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +23, max +24; avg enhance attempts 94

stage reach time, median min:
  stage 10     1.3  (+1.3, n=100)
  stage 20    13.6  (+12.2, n=100)
  stage 30    27.1  (+13.6, n=100)
  stage 40    43.5  (+16.4, n=100)
  stage 50    58.6  (+15.1, n=100)
  ending      60.3  (+1.8, n=100)
  longest 10-stage gap: 16.4 min
zone times per seed (boss to boss, min): Z1 (1-10) med 2.9 p90 5.0 | Z2 (11-20) med 10.9 p90 20.7 | Z3 (21-30) med 15.2 p90 22.2 | Z4 (31-40) med 14.3 p90 23.1 | Z5 (41-50) med 15.9 p90 24.6
  longest zone: median 15.9, p90 24.6 min; per seed, the longest zone median 20.8 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 1.5/3.6, 20: 0.3/0.6, 30: 0.4/10.6, 40: 0.4/8.3, 50: 0.4/8.8
milestone gaps per seed (min): →10 med 1.3 p90 1.4 | →20 med 12.3 p90 15.4 | →30 med 12.6 p90 22.1 | →40 med 14.3 p90 23.1 | →50 med 15.1 p90 24.5 | ending med 0.4 p90 8.8
gold shop purchases per run: median 68, p10 66, p90 68; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.2조; first ≥1억 at median 20.1 min (n=100); ≥1조 at median 60.5 min (86/100 finished seeds before the ending)
final autoLv median 43; perm atk median +150%, luck median +1%p; stage moves avg 488.9

(sim took 11.7 s)
```
