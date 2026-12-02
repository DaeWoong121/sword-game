# Balance sim result (v2 + gold shop, ticket price rises with each purchase)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100.
Policy: header of `sim/simulate.mjs` (v2 purse policy: 55% of income set aside for tickets, gold-shop rule,
openings block clicks for their reveal). The fixed-price "one gacha visit per 60 s" limiter is removed: the
escalating price is what paces the pulls now.

## What changed (escalating ticket price)
- Ticket price: `ticketPrice(n) = round(6500 x 1.25^n)`, n = `state.ticketsBought` (tickets bought so far; the free
  first ticket and boss tickets do not count, the bare-hands 40 G ticket does). No stage term. Merchant discount on top;
  a 10-pack costs 0.9 x the sum of the next 10 single prices and advances the counter by 10.
- Rates: mythic 0.003% -> 0.035% (common 62.097% -> 62.065%); epic 3% / unique 1% / legend 0.3% unchanged.
- Retune (tickets now take ~44% of kill gold and a run has ~95 pulls, not ~900):
  `GATE_RARITY` [1, 2, 2.95, 4.5, 6.1] -> [1, 1.9, 2.6, 3.9, 5.0], `GOLD_ZONE` [13, 8.5, 12.5, 10.5, 6.3] ->
  [13, 10.5, 12.2, 9.4, 5.7], `BOSS_GATE[1]` 9.5 -> 9.35, `BOSS_SCALE[2]` 1.7 -> 1.5.

## Criteria (3 clicks/s unless noted)
- ending median 82-98 -> 88.0 ✓ · p10 >= 60 -> 63.9 ✓ · p90 <= 135 -> 113.3 ✓ · unfinished 0 ✓
- hold-out seeds 201..400: median 86.9, p10 61.0, p90 113.6, unfinished 0, legend+ 50%, mythic 7% ✓
- 2 clicks/s median <= 125 -> 101.6 ✓ · 5 clicks/s median >= 60 -> 61.5 ✓ (both 0 unfinished)
- zone medians 8-25 -> 8.7 / 14.1 / 18.5 / 23.1 / 19.2 ✓; longest zone p90 <= 35 -> 34.0 ✓
- pulls per run 80-200 -> median 95 (p10 93, p90 98); tickets bought median 82 ✓
- next single's price in minutes of income (sampled every 10 s): median 1.2, p90 2.4; 80% of play time in 0.5-5 min ✓
- destroys avg 2-6 -> 2.56 ✓ · first enhance <= 60 s -> 2.0 s ✓ · first bought ticket <= 5 min -> 3.8 ✓
- first epic+ <= 15 min -> 11.8 ✓ · legend+ 30-70% -> 41% ✓ · mythic 3-8% -> 4% ✓ · gold shop purchases median 68 ✓

```

> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 88.0, p10 63.9, p90 113.3  (min 40.9, max 162.2)
unfinished seeds (>300 min): 0
destroys: avg 2.56, p90 5, max 25, 0-destroy seeds 10; by zone 0.00 / 0.23 / 0.83 / 0.91 / 0.59
destroyed-at level median 14, range 7..23
pulls per run: median 95, p10 93, p90 98 (by 30 min 35, by 60 min 75); sold median 80; 10-pulls avg 4.00; rebuild swaps avg 2.75
gold split (avg share of kill gold): tickets 44%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.6, p10 0.1, p90 1.5
next single's price in minutes of kill income, sampled every 10 s: median 1.2, p10 0.1, p90 2.4; share of play time in 0.5-5 min 80% (below 0.5: 20%)
  by 10 min of play, median/p90: 0-10: 1.15/1.72, 10-20: 0.85/1.41, 20-30: 1.11/2.03, 30-40: 1.02/2.22, 40-50: 1.09/1.99, 50-60: 1.35/2.29, 60-70: 1.52/2.50, 70-80: 1.66/2.61, 80-90: 1.76/2.95, 90-100: 1.95/3.36, 100-110: 2.19/3.54, 110-120: 2.34/3.89
tickets bought per run: median 82, p10 80, p90 85; next single's price at the end median 5748.2억 G
R8: first epic+ median 11.8 min (<= 15); first unique+ median 24.6 min (<= 40); legend+ in 41% of runs (30-70%); mythic in 4% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 17, 언커먼 54, 레어 39, 에픽 28, 유니크 43, 레전드 19, 미스틱 0
median ending by end rarity: 커먼 106.1 (n=17), 언커먼 95.5 (n=54), 레어 85.3 (n=39), 에픽 84.5 (n=28), 유니크 84.1 (n=43), 레전드 70.5 (n=19), 미스틱 - (n=0)
median ending by destroys: 0-2 89.1 (n=121), 3-5 86.6 (n=67), 6+ 91.2 (n=12)
first enhance: median 2.0 s, p90 2.0 s; second pull: median 230.0 s, p90 263.6 s
first bought ticket: median 3.8 min, p10 2.7, p90 4.4 (n=200)
bare-hands time: median 0.0 s, p90 0.0 s, max 6.9 s
best enhance: median +23, max +24; avg enhance attempts 81

stage reach time, median min:
  stage 10     2.7  (+2.7, n=200)
  stage 20    20.1  (+17.4, n=200)
  stage 30    41.9  (+21.8, n=200)
  stage 40    63.5  (+21.7, n=200)
  stage 50    82.6  (+19.1, n=200)
  ending      88.0  (+5.4, n=200)
  longest 10-stage gap: 21.8 min
zone times per seed (boss to boss, min): Z1 (1-10) med 8.7 p90 15.5 | Z2 (11-20) med 14.1 p90 25.8 | Z3 (21-30) med 18.5 p90 25.5 | Z4 (31-40) med 23.1 p90 34.0 | Z5 (41-50) med 19.2 p90 31.6
  longest zone: median 23.1, p90 34.0 min; per seed, the longest zone median 26.1 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 5.9/12.9, 20: 1.1/13.6, 30: 0.5/10.7, 40: 0.5/14.4, 50: 0.5/11.0
milestone gaps per seed (min): →10 med 2.7 p90 2.9 | →20 med 17.4 p90 32.0 | →30 med 19.1 p90 33.8 | →40 med 21.5 p90 27.6 | →50 med 21.2 p90 34.0 | ending med 0.5 p90 11.0
gold shop purchases per run: median 68, p10 66, p90 68; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.1조; first ≥1억 at median 33.5 min (n=200); ≥1조 at median 89.1 min (136/200 finished seeds before the ending)
final autoLv median 43; perm atk median +125%, luck median +1%p; stage moves avg 505.3

(sim took 38.1 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 101.6, p10 74.2, p90 141.3  (min 61.1, max 173.1)
unfinished seeds (>300 min): 0
destroys: avg 2.84, p90 5, max 19, 0-destroy seeds 3; by zone 0.00 / 0.26 / 1.08 / 0.89 / 0.61
destroyed-at level median 13, range 7..23
pulls per run: median 95, p10 93, p90 97 (by 30 min 29, by 60 min 69); sold median 80; 10-pulls avg 4.00; rebuild swaps avg 2.84
gold split (avg share of kill gold): tickets 44%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.7, p10 0.2, p90 1.6
next single's price in minutes of kill income, sampled every 10 s: median 1.4, p10 0.1, p90 2.6; share of play time in 0.5-5 min 83% (below 0.5: 17%)
  by 10 min of play, median/p90: 0-10: 1.52/2.26, 10-20: 0.95/1.56, 20-30: 1.07/1.76, 30-40: 1.58/2.49, 40-50: 0.93/2.27, 50-60: 1.32/2.11, 60-70: 1.40/2.52, 70-80: 1.60/2.54, 80-90: 1.60/2.74, 90-100: 1.62/2.71, 100-110: 2.15/3.33, 110-120: 2.58/4.04
tickets bought per run: median 82, p10 80, p90 84; next single's price at the end median 5748.2억 G
R8: first epic+ median 17.9 min (<= 15); first unique+ median 39.2 min (<= 40); legend+ in 55% of runs (30-70%); mythic in 6% of runs (3-8%)
first legend+ median 97.6 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 14, 언커먼 17, 레어 13, 에픽 20, 유니크 24, 레전드 11, 미스틱 1
median ending by end rarity: 커먼 116.1 (n=14), 언커먼 101.7 (n=17), 레어 116.9 (n=13), 에픽 102.8 (n=20), 유니크 96.5 (n=24), 레전드 80.6 (n=11), 미스틱 83.3 (n=1)
median ending by destroys: 0-2 94.6 (n=55), 3-5 108.1 (n=36), 6+ 118.8 (n=9)
first enhance: median 2.1 s, p90 2.1 s; second pull: median 287.1 s, p90 328.6 s
first bought ticket: median 4.8 min, p10 3.5, p90 5.5 (n=100)
bare-hands time: median 0.0 s, p90 0.0 s, max 1.5 s
best enhance: median +23, max +24; avg enhance attempts 86

stage reach time, median min:
  stage 10     3.3  (+3.3, n=100)
  stage 20    27.2  (+23.9, n=100)
  stage 30    52.2  (+25.0, n=100)
  stage 40    72.6  (+20.3, n=100)
  stage 50    94.5  (+21.9, n=100)
  ending     101.6  (+7.1, n=100)
  longest 10-stage gap: 25.0 min
zone times per seed (boss to boss, min): Z1 (1-10) med 14.7 p90 18.2 | Z2 (11-20) med 24.5 p90 27.5 | Z3 (21-30) med 20.0 p90 38.2 | Z4 (31-40) med 23.4 p90 39.6 | Z5 (41-50) med 19.2 p90 31.9
  longest zone: median 24.5, p90 39.6 min; per seed, the longest zone median 27.4 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 11.8/15.1, 20: 10.6/14.5, 30: 7.8/16.2, 40: 5.0/16.9, 50: 5.1/13.4
milestone gaps per seed (min): →10 med 3.3 p90 3.6 | →20 med 23.9 p90 36.6 | →30 med 24.4 p90 34.6 | →40 med 22.4 p90 39.0 | →50 med 23.0 p90 36.4 | ending med 5.1 p90 13.4
gold shop purchases per run: median 68, p10 66, p90 68; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.2조; first ≥1억 at median 43.9 min (n=100); ≥1조 at median 101.4 min (75/100 finished seeds before the ending)
final autoLv median 43; perm atk median +125%, luck median +1%p; stage moves avg 507.7

(sim took 24.4 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 61.5, p10 46.9, p90 79.0  (min 36.5, max 112.2)
unfinished seeds (>300 min): 0
destroys: avg 2.51, p90 4, max 12, 0-destroy seeds 2; by zone 0.00 / 0.26 / 0.86 / 0.75 / 0.64
destroyed-at level median 14, range 7..23
pulls per run: median 95, p10 93, p90 97 (by 30 min 58, by 60 min 95); sold median 79; 10-pulls avg 3.99; rebuild swaps avg 2.77
gold split (avg share of kill gold): tickets 44%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.4, p10 0.1, p90 1.1
next single's price in minutes of kill income, sampled every 10 s: median 0.9, p10 0.1, p90 1.9; share of play time in 0.5-5 min 72% (below 0.5: 28%)
  by 10 min of play, median/p90: 0-10: 0.56/0.85, 10-20: 0.81/1.47, 20-30: 0.79/1.57, 30-40: 0.98/1.67, 40-50: 1.14/1.96, 50-60: 1.37/2.10, 60-70: 1.51/2.55, 70-80: 1.83/2.81, 80-90: 2.23/3.12, 90-100: 2.39/6.66, 100-110: 3.68/4.22, 110-120: 4.38/6.10
tickets bought per run: median 82, p10 80, p90 84; next single's price at the end median 5748.2억 G
R8: first epic+ median 4.9 min (<= 15); first unique+ median 15.6 min (<= 40); legend+ in 44% of runs (30-70%); mythic in 6% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 9, 언커먼 18, 레어 18, 에픽 21, 유니크 24, 레전드 9, 미스틱 1
median ending by end rarity: 커먼 71.9 (n=9), 언커먼 63.5 (n=18), 레어 61.5 (n=18), 에픽 61.7 (n=21), 유니크 56.2 (n=24), 레전드 52.8 (n=9), 미스틱 36.5 (n=1)
median ending by destroys: 0-2 58.6 (n=59), 3-5 64.8 (n=36), 6+ 72.0 (n=5)
first enhance: median 1.8 s, p90 1.8 s; second pull: median 117.0 s, p90 133.2 s
first bought ticket: median 1.9 min, p10 1.2, p90 2.2 (n=100)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +23, max +24; avg enhance attempts 80

stage reach time, median min:
  stage 10     1.3  (+1.3, n=100)
  stage 20    11.2  (+9.9, n=100)
  stage 30    26.5  (+15.3, n=100)
  stage 40    40.8  (+14.4, n=100)
  stage 50    59.8  (+19.0, n=100)
  ending      61.5  (+1.7, n=100)
  longest 10-stage gap: 19.0 min
zone times per seed (boss to boss, min): Z1 (1-10) med 2.9 p90 4.8 | Z2 (11-20) med 9.2 p90 18.7 | Z3 (21-30) med 14.7 p90 18.0 | Z4 (31-40) med 16.9 p90 22.6 | Z5 (41-50) med 14.0 p90 23.5
  longest zone: median 16.9, p90 23.5 min; per seed, the longest zone median 20.1 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 1.5/3.5, 20: 0.4/9.4, 30: 0.4/6.6, 40: 0.4/10.8, 50: 0.4/7.4
milestone gaps per seed (min): →10 med 1.3 p90 1.4 | →20 med 9.8 p90 19.9 | →30 med 14.9 p90 24.8 | →40 med 13.8 p90 21.6 | →50 med 16.4 p90 26.0 | ending med 0.4 p90 7.4
gold shop purchases per run: median 68, p10 66, p90 69; levels at the end median 황금 손길 44, 행운의 주머니 14, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1조; first ≥1억 at median 19.6 min (n=100); ≥1조 at median 61.6 min (52/100 finished seeds before the ending)
final autoLv median 43; perm atk median +125%, luck median +0%p; stage moves avg 501.3

(sim took 12.7 s)
```
