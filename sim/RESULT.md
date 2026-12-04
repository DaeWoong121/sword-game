# Balance sim result (content2: 42 weapons, 도감, +30, protect-heavy destroy curve)

Final output of `npm run sim` (deterministic): 3 clicks/s on seeds 1..200, 2 and 5 clicks/s on seeds 1..100;
10 clicks/s (`SIM_CPS=10 SIM_SEEDS=200`) on seeds 1..200; then the 환생모드 sim.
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

## Update 2026-12-04: game modes, no auto-equip, click limit
- The speedrun (스피드런 모드) is the game above. The mode code is neutral there: with the modes in place the sim
  seeds gave the very same runs (tests/sim-guard.test.mjs).
- Rule change asked by the user (both modes): a destroyed weapon is **not** replaced automatically any more, and a
  load never auto-equips; a pull auto-equips only on a fresh start (nothing equipped, empty 보관함). The sim policy
  already re-equipped its best farming weapon as an action after a destroy (one action, 0.3 s), so only the
  random stream moved: the numbers below are the new deterministic output (old ones in the criteria in brackets).
- Anti-autoclicker (both modes): at most 10 attack clicks (mouse + Space together) per second. The 3 clicks/s
  policy is far below that; the 10 clicks/s run below is the new effective maximum.
- 환생모드 has its own sim (sim/rebirth.mjs, section at the end).

## Update 2026-12-04: shop additions (환생 상점 보관함 확장 / 급소 간파 / 치명 일격, 골드 강화 미스틱 부적)
- 골드 강화 (both modes) gets 미스틱 부적: +0.005%p mythic rate per level, taken from the common rate, at most
  13 levels so the mythic rate never exceeds 0.1% (0.035% + 13 x 0.005%p = 0.1%). Cost 1조 x 4^lv (the 13th
  level: ~1678경). The sim's gold-shop rule may buy it like any other level (cheapest level costing <= 60 s of
  income), but in the speedrun it is never affordable that way (0 runs at 2, 3, 5 and 10 clicks/s), so every
  speedrun number below is unchanged. In 환생모드 the deep endless stages pay for a few levels (life-end median 1,
  max 5 of 13).
- 환생 상점 (rebirth only): 급소 간파 crit +0.1%p/level (4 x 1.12^lv; crit chance capped at 100%), 치명 일격 crit
  damage x(1 + 2%/level) on the base x3 (4 x 1.12^lv), 보관함 확장 +1 slot/level up to +80 (100 slots; 3 x 1.07^lv).

## Criteria (3 clicks/s unless noted; [before the no-auto-equip rule])
- ending median 82-98 -> 86.0 [87.5] ✓ · p10 >= 60 -> 59.9 [61.4] (0.1 under, random stream only) · p90 <= 135 -> 114.3 [112.2] ✓ · unfinished 0 ✓
- 2 clicks/s median <= 125 -> 100.5 [101.3] ✓ · 5 clicks/s median >= 60 -> 62.2 [60.7] ✓ (both 0 unfinished)
- 10 clicks/s (the click limit): median 40.9, p10 27.0, p90 56.8, stage 50 at 39.5 min (200 seeds)
- zone medians 8-25 -> 8.5 / 15.1 / 20.7 / 18.5 / 18.3 ✓ · longest-zone p90 <= 35 -> 33.3 [31.9] ✓
- destroys avg 2-6 -> 3.52 [3.46] ✓ · protect tickets used median 15-40 -> 21 (p10 7, p90 39) ✓
- 도감 found at the ending: median 21/42 (p10 19, p90 23) — inside 20-35, at its low end; codex attack +34% median
- best enhance median >= +25 -> +26 (p90 +28) ✓; +30 reached in 3/200 runs ✓
- first enhance <= 60 s -> 2.0 s ✓ · first bought ticket <= 5 min -> 3.9 ✓
- legend+ 30-70% -> 44% [42%] ✓ · mythic 3-10% -> 5% [4%] ✓ · gold shop purchases median 65 ✓
- next single ticket price in minutes of income: median 1.1 (p90 2.4) ✓
- hold-out seeds 201..400 (3 clicks/s, before the no-auto-equip rule): median 86.6, p10 61.9, p90 114.2, unfinished 0, destroys 3.16,
  protect used median 20, best +27, +30 in 3 runs; longest-zone p90 36.6 (Z4) — just over 35 on the hold-out only.

```
# Sword Forge balance sim (v2)

## 3 clicks/s — 200 seeds, cap 300 min

ending time (min): median 86.0, p10 59.9, p90 114.3  (min 41.4, max 165.3)
unfinished seeds (>300 min): 0
destroys: avg 3.52, p90 7, max 16, 0-destroy seeds 25; by zone 0.00 / 0.58 / 1.07 / 0.59 / 1.27
destroyed-at level median 14, range 5..28
pulls per run: median 93, p10 93, p90 96 (by 30 min 46, by 60 min 71); sold median 78; 10-pulls avg 3.92; rebuild swaps avg 2.38
gold split (avg share of kill gold): tickets 30%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.4, p10 0.1, p90 1.2
next single's price in minutes of kill income, sampled every 10 s: median 1.1, p10 0.1, p90 2.4; share of play time in 0.5-5 min 72% (below 0.5: 24%)
  by 10 min of play, median/p90: 0-10: 1.12/1.69, 10-20: 0.86/1.37, 20-30: 1.05/1.86, 30-40: 1.21/2.38, 40-50: 1.09/2.13, 50-60: 1.17/2.28, 60-70: 1.25/3.37, 70-80: 1.18/4.11, 80-90: 1.34/4.69, 90-100: 1.47/5.80, 100-110: 1.92/36.00, 110-120: 1.56/11.68
tickets bought per run: median 80, p10 80, p90 83; next single's price at the end median 3678.8억 G
R8: first epic+ median 13.8 min (<= 15); first unique+ median 30.1 min (<= 40); legend+ in 44% of runs (30-70%); mythic in 5% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 11, 언커먼 23, 레어 44, 에픽 41, 유니크 60, 레전드 17, 미스틱 4
median ending by end rarity: 커먼 91.8 (n=11), 언커먼 96.4 (n=23), 레어 87.4 (n=44), 에픽 86.9 (n=41), 유니크 81.7 (n=60), 레전드 60.0 (n=17), 미스틱 82.1 (n=4)
median ending by destroys: 0-2 83.3 (n=90), 3-5 87.8 (n=68), 6+ 92.7 (n=42)
first enhance: median 2.0 s, p90 2.0 s; second pull: median 231.6 s, p90 260.8 s
first bought ticket: median 3.9 min, p10 2.7, p90 4.3 (n=200)
bare-hands time: median 0.9 s, p90 2.1 s, max 6.3 s
best enhance: median +26, p10 +25, p90 +28, max +30; runs reaching +25 199, +30 2; avg enhance attempts 226
protect tickets used: median 21, p10 7, p90 39, avg 22.6; earned avg: shop 10.3, boss 10.0, codex milestones 5.3, codex sets 2.3; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 23; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 90%, 레어 20%, 에픽 1%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     2.7  (+2.7, n=200)
  stage 20    22.1  (+19.5, n=200)
  stage 30    43.7  (+21.6, n=200)
  stage 40    61.9  (+18.2, n=200)
  stage 50    82.2  (+20.2, n=200)
  ending      86.0  (+3.9, n=200)
  longest 10-stage gap: 21.6 min
zone times per seed (boss to boss, min): Z1 (1-10) med 8.5 p90 14.9 | Z2 (11-20) med 15.1 p90 27.4 | Z3 (21-30) med 20.7 p90 28.9 | Z4 (31-40) med 18.5 p90 33.3 | Z5 (41-50) med 18.3 p90 32.4
  longest zone: median 20.7, p90 33.3 min; per seed, the longest zone median 26.8 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 5.8/12.0, 20: 0.5/12.2, 30: 0.5/11.0, 40: 0.5/11.5, 50: 0.9/7.0
milestone gaps per seed (min): →10 med 2.7 p90 2.9 | →20 med 19.3 p90 34.5 | →30 med 18.6 p90 29.8 | →40 med 19.7 p90 31.3 | →50 med 18.5 p90 37.3 | ending med 0.9 p90 7.0
gold shop purchases per run: median 65, p10 64, p90 68; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10, 미스틱 부적 0 (bought in 0/200 runs)
avg boss timeouts per run: 0.0
max hit median 1.5조; first ≥1억 at median 32.8 min (n=200); ≥1조 at median 82.4 min (200/200 finished seeds before the ending)
final autoLv median 42; perm atk median +250%, luck median +3%p; stage moves avg 561.5

(sim took 78.3 s)

## 2 clicks/s — 100 seeds, cap 300 min

ending time (min): median 100.5, p10 72.0, p90 134.2  (min 57.7, max 177.3)
unfinished seeds (>300 min): 0
destroys: avg 3.26, p90 7, max 11, 0-destroy seeds 14; by zone 0.00 / 0.47 / 1.08 / 0.45 / 1.26
destroyed-at level median 15, range 5..29
pulls per run: median 93, p10 93, p90 97 (by 30 min 29, by 60 min 58); sold median 78; 10-pulls avg 3.94; rebuild swaps avg 2.39
gold split (avg share of kill gold): tickets 30%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.5, p10 0.1, p90 1.4
next single's price in minutes of kill income, sampled every 10 s: median 1.3, p10 0.1, p90 2.6; share of play time in 0.5-5 min 76% (below 0.5: 21%)
  by 10 min of play, median/p90: 0-10: 1.48/2.24, 10-20: 0.93/1.51, 20-30: 1.09/1.68, 30-40: 1.50/2.52, 40-50: 1.23/2.74, 50-60: 1.24/2.29, 60-70: 1.29/2.49, 70-80: 1.22/3.06, 80-90: 1.36/3.96, 90-100: 1.47/3.73, 100-110: 1.50/4.54, 110-120: 1.77/31.57
tickets bought per run: median 80, p10 80, p90 84; next single's price at the end median 3678.8억 G
R8: first epic+ median 18.0 min (<= 15); first unique+ median 40.1 min (<= 40); legend+ in 45% of runs (30-70%); mythic in 4% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 7, 언커먼 11, 레어 27, 에픽 26, 유니크 21, 레전드 8, 미스틱 0
median ending by end rarity: 커먼 100.7 (n=7), 언커먼 103.4 (n=11), 레어 105.2 (n=27), 에픽 104.4 (n=26), 유니크 94.4 (n=21), 레전드 76.8 (n=8), 미스틱 - (n=0)
median ending by destroys: 0-2 96.8 (n=45), 3-5 92.5 (n=35), 6+ 110.0 (n=20)
first enhance: median 2.1 s, p90 2.1 s; second pull: median 290.6 s, p90 326.1 s
first bought ticket: median 4.8 min, p10 3.5, p90 5.4 (n=100)
bare-hands time: median 0.9 s, p90 2.1 s, max 3.3 s
best enhance: median +27, p10 +26, p90 +29, max +30; runs reaching +25 100, +30 2; avg enhance attempts 221
protect tickets used: median 19, p10 8, p90 41, avg 22.4; earned avg: shop 9.7, boss 10.0, codex milestones 5.3, codex sets 2.4; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 23; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 95%, 레어 20%, 에픽 0%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     3.4  (+3.4, n=100)
  stage 20    27.3  (+24.0, n=100)
  stage 30    51.7  (+24.4, n=100)
  stage 40    73.5  (+21.7, n=100)
  stage 50    96.1  (+22.6, n=100)
  ending     100.5  (+4.4, n=100)
  longest 10-stage gap: 24.4 min
zone times per seed (boss to boss, min): Z1 (1-10) med 13.8 p90 17.7 | Z2 (11-20) med 23.0 p90 32.7 | Z3 (21-30) med 21.8 p90 32.7 | Z4 (31-40) med 22.0 p90 36.7 | Z5 (41-50) med 20.2 p90 36.9
  longest zone: median 23.0, p90 36.9 min; per seed, the longest zone median 31.1 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 10.9/14.5, 20: 5.1/14.8, 30: 1.0/13.1, 40: 3.1/13.8, 50: 2.2/11.2
milestone gaps per seed (min): →10 med 3.4 p90 3.7 | →20 med 24.5 p90 38.5 | →30 med 24.0 p90 33.0 | →40 med 21.2 p90 35.5 | →50 med 22.1 p90 37.9 | ending med 2.2 p90 11.2
gold shop purchases per run: median 65, p10 64, p90 68; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10, 미스틱 부적 0 (bought in 0/100 runs)
avg boss timeouts per run: 0.0
max hit median 1.6조; first ≥1억 at median 41.9 min (n=100); ≥1조 at median 95.8 min (100/100 finished seeds before the ending)
final autoLv median 42; perm atk median +250%, luck median +3%p; stage moves avg 571.8

(sim took 48.7 s)

## 5 clicks/s — 100 seeds, cap 300 min

ending time (min): median 62.2, p10 43.3, p90 82.0  (min 30.2, max 91.6)
unfinished seeds (>300 min): 0
destroys: avg 3.05, p90 6, max 12, 0-destroy seeds 19; by zone 0.00 / 0.54 / 0.86 / 0.40 / 1.25
destroyed-at level median 15, range 5..29
pulls per run: median 93, p10 93, p90 95 (by 30 min 53, by 60 min 93); sold median 78; 10-pulls avg 3.92; rebuild swaps avg 2.48
gold split (avg share of kill gold): tickets 30%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.3, p10 0.1, p90 0.9
next single's price in minutes of kill income, sampled every 10 s: median 0.8, p10 0.1, p90 1.8; share of play time in 0.5-5 min 68% (below 0.5: 30%)
  by 10 min of play, median/p90: 0-10: 0.55/0.84, 10-20: 0.75/1.26, 20-30: 0.98/1.74, 30-40: 0.80/1.80, 40-50: 0.99/1.79, 50-60: 1.09/2.81, 60-70: 1.16/4.51, 70-80: 1.19/3.73, 80-90: 1.41/30.07, 90-100: 2.04/7.79
tickets bought per run: median 80, p10 80, p90 82; next single's price at the end median 3678.8억 G
R8: first epic+ median 5.3 min (<= 15); first unique+ median 19.0 min (<= 40); legend+ in 45% of runs (30-70%); mythic in 4% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.1
equipped rarity at the end: 커먼 14, 언커먼 9, 레어 18, 에픽 27, 유니크 22, 레전드 10, 미스틱 0
median ending by end rarity: 커먼 68.6 (n=14), 언커먼 69.0 (n=9), 레어 72.0 (n=18), 에픽 67.7 (n=27), 유니크 53.8 (n=22), 레전드 51.2 (n=10), 미스틱 - (n=0)
median ending by destroys: 0-2 54.0 (n=47), 3-5 67.2 (n=37), 6+ 77.9 (n=16)
first enhance: median 1.8 s, p90 1.8 s; second pull: median 117.2 s, p90 132.4 s
first bought ticket: median 2.0 min, p10 1.3, p90 2.2 (n=100)
bare-hands time: median 0.9 s, p90 1.8 s, max 3.6 s
best enhance: median +27, p10 +25, p90 +28, max +29; runs reaching +25 100, +30 0; avg enhance attempts 211
protect tickets used: median 17, p10 7, p90 41, avg 21.3; earned avg: shop 9.3, boss 10.0, codex milestones 5.1, codex sets 2.3; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 23; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 91%, 레어 17%, 에픽 1%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     1.4  (+1.4, n=100)
  stage 20    12.8  (+11.4, n=100)
  stage 30    28.4  (+15.6, n=100)
  stage 40    43.0  (+14.6, n=100)
  stage 50    61.6  (+18.6, n=100)
  ending      62.2  (+0.6, n=100)
  longest 10-stage gap: 18.6 min
zone times per seed (boss to boss, min): Z1 (1-10) med 2.9 p90 4.8 | Z2 (11-20) med 10.5 p90 21.0 | Z3 (21-30) med 15.8 p90 22.2 | Z4 (31-40) med 15.2 p90 25.3 | Z5 (41-50) med 16.4 p90 27.3
  longest zone: median 16.4, p90 27.3 min; per seed, the longest zone median 21.9 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 1.5/3.4, 20: 0.4/1.3, 30: 0.4/7.6, 40: 0.4/7.1, 50: 0.4/5.8
milestone gaps per seed (min): →10 med 1.4 p90 1.5 | →20 med 11.4 p90 20.3 | →30 med 13.8 p90 22.0 | →40 med 16.0 p90 25.2 | →50 med 16.3 p90 28.1 | ending med 0.4 p90 5.8
gold shop purchases per run: median 65, p10 64, p90 68; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10, 미스틱 부적 0 (bought in 0/100 runs)
avg boss timeouts per run: 0.0
max hit median 1.3조; first ≥1억 at median 18.0 min (n=100); ≥1조 at median 61.6 min (100/100 finished seeds before the ending)
final autoLv median 42; perm atk median +225%, luck median +2%p; stage moves avg 570.1

(sim took 27.4 s)

## 10 clicks/s — 200 seeds, cap 300 min

ending time (min): median 40.9, p10 27.0, p90 56.8  (min 21.0, max 82.8)
unfinished seeds (>300 min): 0
destroys: avg 3.06, p90 6, max 13, 0-destroy seeds 30; by zone 0.00 / 0.53 / 1.10 / 0.52 / 0.92
destroyed-at level median 9, range 5..27
pulls per run: median 93, p10 82, p90 95 (by 30 min 76, by 60 min 93); sold median 78; 10-pulls avg 3.85; rebuild swaps avg 2.46
gold split (avg share of kill gold): tickets 29%, sales 0%; boss tickets avg 11.0
one ticket's price (singles and 10-packs) in minutes of kill income (last 60 s), at purchase: median 0.2, p10 0.1, p90 0.6
next single's price in minutes of kill income, sampled every 10 s: median 0.6, p10 0.1, p90 1.3; share of play time in 0.5-5 min 55% (below 0.5: 43%)
  by 10 min of play, median/p90: 0-10: 0.37/0.69, 10-20: 0.60/1.13, 20-30: 0.59/1.20, 30-40: 0.78/1.96, 40-50: 0.75/2.74, 50-60: 0.99/3.64, 60-70: 1.13/2.37, 70-80: 0.94/2.59, 80-90: 0.78/0.91
tickets bought per run: median 80, p10 70, p90 82; next single's price at the end median 3678.8억 G
R8: first epic+ median 2.6 min (<= 15); first unique+ median 11.7 min (<= 40); legend+ in 46% of runs (30-70%); mythic in 2% of runs (3-8%)
first legend+ median - min; epic+ in 100%, unique+ in 100% of runs; boss-weapon swaps avg 0.0
equipped rarity at the end: 커먼 12, 언커먼 17, 레어 46, 에픽 47, 유니크 57, 레전드 20, 미스틱 1
median ending by end rarity: 커먼 57.1 (n=12), 언커먼 44.9 (n=17), 레어 40.5 (n=46), 에픽 43.5 (n=47), 유니크 35.9 (n=57), 레전드 35.7 (n=20), 미스틱 65.4 (n=1)
median ending by destroys: 0-2 39.3 (n=94), 3-5 41.5 (n=74), 6+ 41.4 (n=32)
first enhance: median 1.7 s, p90 1.7 s; second pull: median 61.4 s, p90 66.0 s
first bought ticket: median 1.1 min, p10 0.7, p90 1.2 (n=200)
bare-hands time: median 0.9 s, p90 1.8 s, max 3.9 s
best enhance: median +26, p10 +25, p90 +28, max +29; runs reaching +25 191, +30 0; avg enhance attempts 198
protect tickets used: median 16, p10 7, p90 36, avg 19.6; earned avg: shop 7.9, boss 10.0, codex milestones 4.6, codex sets 2.1; left at the end median 5
codex found at the end: median 21/42, p10 19, p90 22; codex attack bonus median +34%; sets completed: 커먼 100%, 언커먼 86%, 레어 14%, 에픽 0%, 유니크 0%, 레전드 0%, 미스틱 0%

stage reach time, median min:
  stage 10     0.7  (+0.7, n=200)
  stage 20     7.5  (+6.8, n=200)
  stage 30    18.6  (+11.1, n=200)
  stage 40    27.9  (+9.3, n=200)
  stage 50    39.5  (+11.6, n=200)
  ending      40.9  (+1.4, n=200)
  longest 10-stage gap: 11.6 min
zone times per seed (boss to boss, min): Z1 (1-10) med 1.0 p90 1.1 | Z2 (11-20) med 6.8 p90 13.7 | Z3 (21-30) med 9.4 p90 14.9 | Z4 (31-40) med 10.0 p90 18.7 | Z5 (41-50) med 9.7 p90 18.5
  longest zone: median 10.0, p90 18.7 min; per seed, the longest zone median 14.4 min
  of which at the boss stage (reach 10k -> beat its boss), med/p90: 10: 0.3/0.4, 20: 0.2/0.4, 30: 0.3/5.0, 40: 0.3/5.5, 50: 0.3/3.2
milestone gaps per seed (min): →10 med 0.7 p90 0.8 | →20 med 6.8 p90 13.5 | →30 med 8.4 p90 14.8 | →40 med 9.7 p90 17.9 | →50 med 10.8 p90 18.3 | ending med 0.3 p90 3.2
gold shop purchases per run: median 65, p10 64, p90 67; levels at the end median 황금 손길 42, 행운의 주머니 13, 상인의 인맥 10, 미스틱 부적 0 (bought in 0/200 runs)
avg boss timeouts per run: 0.0
max hit median 1.3조; first ≥1억 at median 10.9 min (n=200); ≥1조 at median 40.5 min (200/200 finished seeds before the ending)
final autoLv median 42; perm atk median +225%, luck median +2%p; stage moves avg 541.8

(sim took 37.1 s)
```

## 환생모드 (rebirth) sim — `node sim/rebirth.mjs` (also run by `npm run sim`)

Each seed plays 8 lives at 3 clicks/s with the speedrun policy inside a life (runSeed). Before each life every
환생석 is spent in the 환생 상점 on the item with the lowest cost / weight (단련 1, 상인의 피 1, 질풍 0.6,
장인의 손 0.5, 유산 0.6, 축복 0.35, 계승 0.6, 급소 간파 0.05, 치명 일격 0.25, 보관함 확장 0.05 (the sim's player
sells down to 14 weapons, so extra slots do not help it); 장인의 손 and 보관함 확장 are skipped once at their cap). 환생 rule: from stage
50 on the player keeps going while the best stage still rises and does the 환생 when it has not risen for
5 minutes (progress below 0.2 stages per minute); a life is capped at 240 min.
Past +30 (환생모드 only, 25% success / 25% down / 50% destroy) the policy enhances only with a 파괴 방지권 in
hand (a player does not risk a +30 weapon unprotected); otherwise its gold goes to auto attack.
30 seeds. Hold-out seeds 31..60 (`SIM_RB_OFFSET=30`): time to 50 84.6 / 50.2 / 39.5 / 30.0 / 21.1 / 18.8 / 18.9 /
14.9 min (life 7 ties life 6 within 0.1 min), max stage life 3 72 -> life 8 90; the other targets pass.

Numbers (uncapped enhance in 환생모드): endless hp x1.10 per stage past 50 (boss 60 x the stage's normal hp),
gold x1.10 per stage; 환생석 = floor(10 x 1.08^(maxStage-50) + 2 (maxStage-50)), +5 when the 마왕 fell this life,
+20 once ever; shop costs round(base x growth^lv) + lv with (base, growth): 단련 (4, 1.13), 상인의 피 (4, 1.13),
질풍 (5, 1.15), 장인의 손 (6, 1.17), 유산 (3, 1.17), 축복 (5, 1.21), 계승 (8, 1.18); effects per level: attack +5%,
gold +5%, auto +3%, success +0.2%p (full effect at 36.5%p = lv 183), start gold 300 lv^2, start tickets +1 per
2 levels, gold shop kept 1-0.97^lv. Past +30 the attack curve continues linearly in power levels (x1.41/level).

```
## 환생모드 — 30 seeds x 8 lives, 3 clicks/s, 환생 after 5 min without a new best stage

| life | time to 50 (min) med [p10-p90] | max stage med [p10-p90] | 환생석 med | life length (min) med | total time (min) med | codex med |
|---|---|---|---|---|---|---|
| 1 | 82.5 [58.8-107.3] | 60 [50-83] | 66 | 96.0 | 96.0 | 22 |
| 2 | 54.8 [29.7-71.8] | 67 [50-83] | 76 | 66.7 | 159.8 | 25 |
| 3 | 38.7 [24.0-60.9] | 75 [53-99] | 123 | 51.7 | 212.3 | 28 |
| 4 | 32.2 [19.2-43.1] | 73 [53-95] | 123 | 42.7 | 259.8 | 30 |
| 5 | 26.8 [16.3-35.7] | 82 [57-100] | 186 | 40.3 | 299.3 | 31 |
| 6 | 23.0 [12.2-31.9] | 87 [59-103] | 251 | 36.7 | 335.8 | 32 |
| 7 | 17.6 [9.1-28.6] | 88 [55-102] | 267 | 31.8 | 367.5 | 33 |
| 8 | 14.2 [8.4-23.9] | 92 [79-103] | 342 | 28.2 | 399.7 | 34 |

환생 상점 levels in the last life (median): 단련 18, 상인의 피 18, 질풍 10, 급소 간파 1, 치명 일격 6, 장인의 손 7, 유산 12, 축복 5, 계승 7, 보관함 확장 2
골드 강화 미스틱 부적 at the end of a life: median 1, p90 3, max 5 (of 13); last life median 2

Targets: life 1 reaches 50 in 60-95 min -> 82.5 ✓ · time to 50 shrinks every life -> ✓ · life 5 reaches 50 in 15-35 min -> 26.8 ✓ · life 8 max stage >= life 3 + 10 -> 92 vs 75 ✓ · total time of 8 lives -> 399.7 min

(rebirth sim took 53.5 s)
```
