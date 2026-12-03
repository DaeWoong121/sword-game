# Balance sim result (content2: 42 weapons, 도감, +30, protect-heavy destroy curve)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100.
Policy: header of `sim/simulate.mjs` (v2 purse policy, gold shop, openings block clicks). content2 additions:
the 파괴 방지권 toggle is on at +10 and up and off below (tickets are saved for +10+); shards buy the protect
ticket first (up to the 5-ticket holding cap); the 도감 needs no action (its attack bonus is in clickDamage/autoDps).

## What changed
- 42 weapons (6 per rarity), weapon uniform within rarity; rates unchanged.
- MAX_LV 25 -> 30 on a stretched ladder: `lvPow(lv) = lv - 0.014 x max(0, lv-10)^2`; `swordAtk = 1000 x 2.2^lvPow`,
  `enhanceCost = 100 (p+1)^2 2^p / (1 + 0.06 x max(0, lv-7))` (p = lvPow). +30 ~ the old +24.4 in attack.
- Odds: destroy 5% at +5 -> 30% at +30 (linear); drift (success - down) falls 7%p/level to 12% from ~+15.
  Safe/luck keep the 50%-of-base destroy floor.
- Protect tickets: shop 5 x 1.05^n shards (was 12 x 1.2^n), holds 5 (was 3); boss first clear +2; 도감 +1 per
  weapon at +10/+20/+30 and set rewards. shardsOnDestroy = floor(3.2 x (lv-4)^1.5) from +5.
- Retune: `GATE_POW` (old BOSS_GATE in power levels) unchanged; `GATE_RARITY[4]` 5.0 -> 8.5,
  `BOSS_SCALE` [1,1,1.5,2,2.1] -> [1,1,1.5,1.6,1.9], `GOLD_ZONE` [13,10.5,12.2,9.4,5.7] -> [13,9.2,7.5,6.2,7.2].

## Criteria (3 clicks/s unless noted)
- ending median 82-98 -> 87.5 ✓ · p10 >= 60 -> 61.4 ✓ · p90 <= 135 -> 112.2 ✓ · unfinished 0 ✓
- 2 clicks/s median <= 125 -> 101.3 ✓ · 5 clicks/s median >= 60 -> 60.7 ✓ (both 0 unfinished)
- zone medians 8-25 -> 8.5 / 15.1 / 20.4 / 18.5 / 19.3 ✓ · longest-zone p90 <= 35 -> 31.9 ✓
- destroys avg 2-6 -> 3.46 ✓ · protect tickets used median 15-40 -> 21 (p10 7, p90 38) ✓
- 도감 found at the ending: median 21/42 (p10 19, p90 23) — inside 20-35, at its low end; codex attack +34% median
- best enhance median >= +25 -> +26 (p90 +28) ✓; +30 reached in 3/200 runs ✓
- first enhance <= 60 s -> 2.0 s ✓ · first bought ticket <= 5 min -> 3.9 ✓
- legend+ 30-70% -> 42% ✓ · mythic 3-10% -> 4% ✓ · gold shop purchases median 65 ✓
- next single ticket price in minutes of income: median 1.1 (p90 2.4) ✓
- hold-out seeds 201..400 (3 clicks/s): median 86.6, p10 61.9, p90 114.2, unfinished 0, destroys 3.16,
  protect used median 20, best +27, +30 in 3 runs; longest-zone p90 36.6 (Z4) — just over 35 on the hold-out only.

```
> sword-forge@0.1.0 sim
> node sim/simulate.mjs

# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 87.5, p10 61.4, p90 112.2  (min 41.4, max 155.3)
unfinished seeds (>300 min): 0
destroys: avg 3.46, p90 7, max 19, 0-destroy seeds 25; by zone 0.00 / 0.57 / 1.04 / 0.57 / 1.28
destroyed-at level median 14, range 5..28
pulls per run: median 93, p10 82, p90 95 (by 30 min 46, by 60 min 71); sold median 78; 10-pulls avg 3.90; rebuild swaps avg 2.36
gold split (avg share of kill gold): tickets 29%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.4, p10 0.1, p90 1.2
next single's price in minutes of kill income, sampled every 10 s: median 1.1, p10 0.1, p90 2.4; share of play time in 0.5-5 min 73% (below 0.5: 24%)
  by 10 min of play, median/p90: 0-10: 1.12/1.69, 10-20: 0.86/1.36, 20-30: 1.05/1.85, 30-40: 1.22/2.40, 40-50: 1.11/2.25, 50-60: 1.16/2.40, 60-70: 1.21/3.21, 70-80: 1.22/3.79, 80-90: 1.27/4.76, 90-100: 1.41/8.54, 100-110: 1.55/31.38, 110-120: 2.06/29.73
tickets bought per run: median 80, p10 70, p90 82; next single's price at the end median 3678.8억 G
R8: first epic+ median 14.3 min (<= 15); first unique+ median 29.4 min (<= 40); legend+ in 42% of runs (30-70%); mythic in 4% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 21, 언커먼 16, 레어 47, 에픽 41, 유니크 56, 레전드 18, 미스틱 1
median ending by end rarity: 커먼 90.1 (n=21), 언커먼 90.7 (n=16), 레어 89.7 (n=47), 에픽 94.2 (n=41), 유니크 81.0 (n=56), 레전드 66.6 (n=18), 미스틱 81.4 (n=1)
median ending by destroys: 0-2 81.2 (n=76), 3-5 90.1 (n=88), 6+ 95.4 (n=36)
first enhance: median 2.0 s, p90 2.0 s; second pull: median 231.6 s, p90 260.8 s
first bought ticket: median 3.9 min, p10 2.7, p90 4.3 (n=200)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +26, p10 +25, p90 +28, max +30; runs reaching +25 199, +30 3; avg enhance attempts 225
protect tickets used: median 21, p10 7, p90 38, avg 22.4; earned avg: shop 10.4, boss 10.0, codex milestones 5.2, codex sets 2.2; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 23; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 90%, 레어 18%, 에픽 0%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     2.7  (+2.7, n=200)
  stage 20    22.2  (+19.5, n=200)
  stage 30    43.2  (+21.0, n=200)
  stage 40    62.6  (+19.4, n=200)
  stage 50    82.4  (+19.8, n=200)
  ending      87.5  (+5.1, n=200)
  longest 10-stage gap: 21.0 min
zone times per seed (boss to boss, min): Z1 (1-10) med 8.5 p90 14.9 | Z2 (11-20) med 15.1 p90 27.7 | Z3 (21-30) med 20.4 p90 31.7 | Z4 (31-40) med 18.5 p90 31.2 | Z5 (41-50) med 19.3 p90 31.9
  longest zone: median 20.4, p90 31.9 min; per seed, the longest zone median 27.5 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 5.8/12.0, 20: 0.5/12.2, 30: 0.5/11.0, 40: 0.5/10.3, 50: 0.9/9.4
milestone gaps per seed (min): →10 med 2.7 p90 2.9 | →20 med 19.3 p90 34.5 | →30 med 18.8 p90 31.3 | →40 med 20.2 p90 32.5 | →50 med 19.3 p90 33.9 | ending med 0.9 p90 9.4
gold shop purchases per run: median 65, p10 64, p90 67; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.5조; first ≥1억 at median 33.4 min (n=200); ≥1조 at median 82.3 min (200/200 finished seeds before the ending)
final autoLv median 42; perm atk median +250%, luck median +3%p; stage moves avg 563.5

(sim took 78.8 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 101.3, p10 72.0, p90 135.1  (min 55.4, max 195.8)
unfinished seeds (>300 min): 0
destroys: avg 3.59, p90 7, max 15, 0-destroy seeds 14; by zone 0.00 / 0.60 / 1.08 / 0.52 / 1.39
destroyed-at level median 14, range 5..29
pulls per run: median 93, p10 93, p90 97 (by 30 min 29, by 60 min 58); sold median 78; 10-pulls avg 3.95; rebuild swaps avg 2.44
gold split (avg share of kill gold): tickets 31%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.5, p10 0.1, p90 1.4
next single's price in minutes of kill income, sampled every 10 s: median 1.3, p10 0.1, p90 2.6; share of play time in 0.5-5 min 76% (below 0.5: 21%)
  by 10 min of play, median/p90: 0-10: 1.48/2.24, 10-20: 0.92/1.51, 20-30: 1.08/1.68, 30-40: 1.50/2.51, 40-50: 1.20/2.75, 50-60: 1.27/2.32, 60-70: 1.31/2.55, 70-80: 1.24/3.08, 80-90: 1.41/5.68, 90-100: 1.48/4.74, 100-110: 1.46/4.52, 110-120: 1.49/4.82
tickets bought per run: median 80, p10 80, p90 84; next single's price at the end median 3678.8억 G
R8: first epic+ median 18.0 min (<= 15); first unique+ median 38.8 min (<= 40); legend+ in 52% of runs (30-70%); mythic in 6% of runs (3-8%)
first legend+ median 112.9 min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 10, 언커먼 9, 레어 20, 에픽 24, 유니크 25, 레전드 12, 미스틱 0
median ending by end rarity: 커먼 128.5 (n=10), 언커먼 90.0 (n=9), 레어 103.8 (n=20), 에픽 109.6 (n=24), 유니크 94.4 (n=25), 레전드 81.8 (n=12), 미스틱 - (n=0)
median ending by destroys: 0-2 92.1 (n=40), 3-5 101.3 (n=37), 6+ 111.2 (n=23)
first enhance: median 2.1 s, p90 2.1 s; second pull: median 290.6 s, p90 326.1 s
first bought ticket: median 4.8 min, p10 3.5, p90 5.4 (n=100)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +27, p10 +25, p90 +29, max +30; runs reaching +25 98, +30 1; avg enhance attempts 229
protect tickets used: median 25, p10 7, p90 41, avg 23.3; earned avg: shop 10.7, boss 10.0, codex milestones 5.5, codex sets 2.4; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 23; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 94%, 레어 21%, 에픽 0%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     3.4  (+3.4, n=100)
  stage 20    27.0  (+23.7, n=100)
  stage 30    51.8  (+24.7, n=100)
  stage 40    73.4  (+21.6, n=100)
  stage 50    95.0  (+21.6, n=100)
  ending     101.3  (+6.3, n=100)
  longest 10-stage gap: 24.7 min
zone times per seed (boss to boss, min): Z1 (1-10) med 13.8 p90 17.7 | Z2 (11-20) med 23.0 p90 32.7 | Z3 (21-30) med 22.7 p90 34.9 | Z4 (31-40) med 21.3 p90 36.7 | Z5 (41-50) med 19.5 p90 33.3
  longest zone: median 23.0, p90 36.7 min; per seed, the longest zone median 31.2 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 10.9/14.5, 20: 5.1/14.9, 30: 1.2/14.9, 40: 2.5/14.0, 50: 1.4/9.4
milestone gaps per seed (min): →10 med 3.4 p90 3.7 | →20 med 24.5 p90 38.5 | →30 med 24.9 p90 33.4 | →40 med 20.9 p90 35.5 | →50 med 20.7 p90 38.4 | ending med 1.4 p90 9.4
gold shop purchases per run: median 65, p10 64, p90 68; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.6조; first ≥1억 at median 43.8 min (n=100); ≥1조 at median 94.7 min (100/100 finished seeds before the ending)
final autoLv median 42; perm atk median +250%, luck median +3%p; stage moves avg 567.7

(sim took 47.6 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 60.7, p10 41.6, p90 80.0  (min 30.2, max 88.8)
unfinished seeds (>300 min): 0
destroys: avg 2.73, p90 6, max 12, 0-destroy seeds 19; by zone 0.00 / 0.50 / 0.79 / 0.38 / 1.06
destroyed-at level median 14, range 5..27
pulls per run: median 93, p10 82, p90 95 (by 30 min 53, by 60 min 93); sold median 78; 10-pulls avg 3.89; rebuild swaps avg 2.48
gold split (avg share of kill gold): tickets 30%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.3, p10 0.1, p90 0.9
next single's price in minutes of kill income, sampled every 10 s: median 0.8, p10 0.1, p90 1.8; share of play time in 0.5-5 min 67% (below 0.5: 31%)
  by 10 min of play, median/p90: 0-10: 0.55/0.83, 10-20: 0.75/1.27, 20-30: 0.95/1.72, 30-40: 0.84/1.85, 40-50: 0.95/1.78, 50-60: 0.99/3.19, 60-70: 1.02/3.56, 70-80: 1.64/27.24, 80-90: 1.50/7.00
tickets bought per run: median 80, p10 70, p90 82; next single's price at the end median 3678.8억 G
R8: first epic+ median 5.3 min (<= 15); first unique+ median 19.3 min (<= 40); legend+ in 47% of runs (30-70%); mythic in 5% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.1
equipped rarity at the end: 커먼 7, 언커먼 14, 레어 17, 에픽 21, 유니크 28, 레전드 12, 미스틱 1
median ending by end rarity: 커먼 64.8 (n=7), 언커먼 64.0 (n=14), 레어 58.0 (n=17), 에픽 64.0 (n=21), 유니크 58.7 (n=28), 레전드 51.2 (n=12), 미스틱 39.2 (n=1)
median ending by destroys: 0-2 55.2 (n=54), 3-5 65.3 (n=34), 6+ 67.3 (n=12)
first enhance: median 1.8 s, p90 1.8 s; second pull: median 117.2 s, p90 132.4 s
first bought ticket: median 2.0 min, p10 1.3, p90 2.2 (n=100)
bare-hands time: median 0.0 s, p90 0.0 s, max 0.0 s
best enhance: median +27, p10 +25, p90 +28, max +29; runs reaching +25 98, +30 0; avg enhance attempts 191
protect tickets used: median 17, p10 7, p90 38, avg 19.8; earned avg: shop 8.1, boss 10.0, codex milestones 4.7, codex sets 2.3; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 23; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 89%, 레어 18%, 에픽 1%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     1.4  (+1.4, n=100)
  stage 20    12.8  (+11.4, n=100)
  stage 30    28.1  (+15.3, n=100)
  stage 40    43.0  (+14.9, n=100)
  stage 50    59.2  (+16.3, n=100)
  ending      60.7  (+1.5, n=100)
  longest 10-stage gap: 16.3 min
zone times per seed (boss to boss, min): Z1 (1-10) med 2.9 p90 4.8 | Z2 (11-20) med 10.5 p90 21.4 | Z3 (21-30) med 15.9 p90 20.9 | Z4 (31-40) med 14.0 p90 24.7 | Z5 (41-50) med 13.8 p90 24.8
  longest zone: median 15.9, p90 24.8 min; per seed, the longest zone median 20.4 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 1.5/3.4, 20: 0.4/7.0, 30: 0.4/7.5, 40: 0.4/7.4, 50: 0.4/3.9
milestone gaps per seed (min): →10 med 1.4 p90 1.5 | →20 med 11.3 p90 16.1 | →30 med 12.5 p90 22.2 | →40 med 14.0 p90 23.2 | →50 med 15.4 p90 29.3 | ending med 0.4 p90 3.9
gold shop purchases per run: median 65, p10 64, p90 67; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10
avg boss timeouts per run: 0.0
max hit median 1.4조; first ≥1억 at median 17.9 min (n=100); ≥1조 at median 59.1 min (100/100 finished seeds before the ending)
final autoLv median 42; perm atk median +200%, luck median +2%p; stage moves avg 544.5

(sim took 23.6 s)
```
