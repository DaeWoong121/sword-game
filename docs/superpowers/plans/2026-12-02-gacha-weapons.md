# 검 강화 대장간 v2 (뽑기 무기) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 단일 검 강화 게임을 "뽑기로 무기를 얻어 강화하고, 파괴되면 무기가 사라지는" 구조로 바꾸고, 보스 도전 버튼·자동 진행 토글·초반 속도 개선을 넣는다.

**Architecture:** 기존 모듈 구조 유지. 무기·등급·뽑기 수치는 `src/balance.js`, 보관함·장착·뽑기·판매 규칙은 새 파일 `src/gacha.js`(순수 함수), 사냥·강화 규칙은 `src/logic.js`가 장착 무기를 읽도록 수정. 렌더러는 무기 id로 그림을 고르고 뽑기 연출을 추가. 빌드 순서에 gacha.js를 logic.js 뒤에 넣는다.

**Tech Stack:** 바닐라 JS ES modules(빌드 시 인라인), canvas 2D, WebAudio, Node 22 `node:test`, Python Playwright + `/usr/bin/google-chrome`.

**Spec:** `docs/superpowers/specs/2026-12-02-gacha-weapons-design.md` (v1 spec: `/home/claude/docs/superpowers/specs/2026-12-01-sword-forge-game-design.md`)

## Global Constraints

- HTML 파일 하나(dist/index.html = play.html), 외부 요청 없음(소개 페이지 index.html의 Google Fonts는 예외), 도트는 코드로, imageSmoothing 끔
- 자동 저장(try/catch), 오프라인 진행 없음, UI 한국어, 확률은 시도 전 표시
- 파괴 = 장착 무기 소멸 + 파편 지급, 이후 보관함 최강 무기 자동 장착, 비면 맨손
- 시작: 무기 없음 + 뽑기권 1장(한 번만). 뽑기권은 골드로 구매, 보스 처치 시 보너스 뽑기권
- 등급 5개(일반·고급·희귀·영웅·전설), 등급마다 무기 3종 이상, 영웅·전설은 특수 효과 1개
- 10연차 희귀 이상 1개 확정, 천장 50회(영웅 이상 없으면 다음 1회 영웅 확정), 보관함 20칸
- 강화 비용·확률·파편 표는 등급 무관, 최대 +25 공통. 파괴 확률은 어떤 효과 조합으로도 기본값의 절반 밑으로 안 내려감
- 판매가는 등급·강화 단계로 결정(강화 높을수록 가파르게 비쌈), 장착 무기 판매 불가, 영웅 이상 또는 +10 이상 판매는 두 번 클릭 확인
- 보스는 자동 소환 안 함("보스 도전" 버튼). 자동 진행 토글(끄면 그 스테이지에서 계속 파밍)
- 엔딩 = 50스테이지 최종 보스 처치. 3클릭/초 시뮬 중앙값 82~98분, 300분 내 미완료 0, 2클릭/초 중앙값 ≤125분, 파괴 평균 2~6회, 한 판 뽑기 40~80회
- 저장 version 2, v1 저장은 새 게임
- 모든 src 파일의 최상위 이름은 서로 달라야 함(빌드가 검사)

## Review Focus

1. 마지막 무기가 파괴되고 골드 0 → 맨손으로 1스테이지에서 약 2분 안에 뽑기권 구매 가능해야 함 (Task 1 테스트 + Task 4 시뮬)
2. 보관함 빈칸보다 많은 뽑기(10연차에 빈칸 5) → 뽑기권 소모 전에 거절, 상태 불변 (Task 2)
3. 장착 중인 무기 판매 시도 → 거절 (Task 2)
4. v1 형식 저장(version 1, lv 필드) 로드 → 새 게임 v2, 오류 없음 (Task 3)
5. 뽑기 연출 중 뽑기/판매 버튼 연타 → 뽑기권·골드 이중 소모 없음, 연출은 큐로 순서대로 (Task 6 스모크)

---

### Task 1: 무기 데이터 + 장착 무기 기반 강화/전투

**Files:**
- Modify: `src/balance.js`, `src/logic.js`, `sim/simulate.mjs`(컴파일만 되게 최소 수정), 기존 테스트들(state.lv → 장착 무기)
- Test: `tests/weapons.test.mjs`

**Interfaces:**
- Produces (balance.js):
  - `RARITIES: {id:'common'|'uncommon'|'rare'|'epic'|'legend', name:'일반'|'고급'|'희귀'|'영웅'|'전설', mult:number, rate:number, color:string, sellBase:number}[]` (순서대로, rate 합 1, 초기 rate 0.60/0.25/0.11/0.035/0.005, mult 초기 1/3/10/30/100)
  - `WEAPONS: {id:string, name:string, rarity:string, mult:number, effect:null|{type:'crit'|'gold'|'auto'|'safe', value:number}, spriteId:string}[]` — 등급마다 ≥3종, mult는 같은 등급 안에서 0.85~1.15, 영웅·전설만 effect
  - `BARE_ATK:number`, `INV_MAX = 20`, `PITY = 50`
  - `weaponById(id)`
- Produces (logic.js):
  - `newState()` v2: `{gold:0, shards:0, tickets:1, pity:0, inv:[], equip:null, nextUid:1, bestLv:0, protect:0, perm, shopLv, autoLv:0, autoAcc:0, stage:1, maxStage:1, kills:0, monster:null, autoAdvance:true, playTime:0, stats:{enhances,destroys,bosses,pulls:0,legends:0}, cleared:false, version:2}` — `state.lv` 필드 삭제
  - 보관함 항목: `{uid:number, id:string, lv:number}`
  - `equipped(state) => item|null`, `curLv(state) => number`(장착 없으면 0), `weaponPower(item) => number`(= `weaponById(id).mult × RARITY.mult × swordAtk(lv)`), `effectTotal(state, type) => number`(장착 무기 effect 합)
  - `clickDamage(state)`: 장착 있으면 `weaponPower × (1+perm.atk)`, 없으면 `BARE_ATK × (1+perm.atk)`. 치명타 확률 = `CRIT_CHANCE + effectTotal('crit')`, 골드 × `(1+perm.gold+effectTotal('gold'))`, 자동 공격 속도 × `(1+effectTotal('auto'))`
  - `effectiveOdds(state)`: 장착 무기 lv 기준. 파괴 = `max(base.destroy × 0.5, base.destroy − perm.luck − effectTotal('safe'))`, 성공 = `min(1, base.success + perm.luck)`
  - `tryEnhance(state, rng)`: 장착 없으면 `{result:'noweapon'}`. 파괴 시 그 항목을 inv에서 제거, 파편 지급, `autoEquipBest(state)` 호출, 반환 `{result:'destroy', lv:0, lost:{id, lv}, equipped:item|null}`
  - `autoEquipBest(state) => item|null` (weaponPower 최대)
  - `recommendedStage`, `hitsToKill`는 새 clickDamage로 그대로 동작
- 수치는 임시(Task 4에서 조정)

- [ ] **Step 1: 실패하는 테스트** (`tests/weapons.test.mjs`)

```js
test('rarities and weapons', () => { assert.equal(RARITIES.length, 5); for (const r of RARITIES) assert.ok(WEAPONS.filter(w => w.rarity === r.id).length >= 3); assert.ok(Math.abs(RARITIES.reduce((a,r)=>a+r.rate,0)-1) < 1e-9); for (const w of WEAPONS) assert.equal(!!w.effect, ['epic','legend'].includes(w.rarity)); });
test('new game has no weapon and one ticket', () => { const s = newState(); assert.equal(s.inv.length, 0); assert.equal(s.equip, null); assert.equal(s.tickets, 1); assert.equal(s.version, 2); assert.equal('lv' in s, false); });
test('bare hands damage', () => assert.equal(clickDamage(newState()), BARE_ATK));
test('legend +10 is roughly common +16', ...) // weaponPower 비율이 0.3~3 사이
test('enhance without weapon', () => assert.equal(tryEnhance(newState(), () => 0).result, 'noweapon'));
test('destroy removes weapon and auto-equips strongest', ...) // inv 3개, 장착 무기 lv 15 파괴 → inv 2개, equip = 남은 것 중 weaponPower 최대
test('destroy of last weapon → bare hands', ...)
test('safe effect cannot halve destroy below 50%', ...) // perm.luck 0.5 + safe 효과 → destroy === base*0.5
test('effect crit/gold/auto applied', ...)
```

- [ ] **Step 2:** `npm test` → 새 테스트 FAIL
- [ ] **Step 3:** 구현. 기존 테스트에서 `s.lv = X` 쓰는 곳은 `s.inv=[{uid:1,id:<일반 무기 id>,lv:X}]; s.equip=1` 헬퍼로 바꾸고, 규칙 의미는 유지. `SWORDS`/`swordOf`는 제거하거나 렌더러가 Task 5 전까지 쓰도록 남겨도 됨(남기면 Task 5에서 제거). sim은 시작 시 첫 무료 뽑기 대신 임시로 일반 무기 하나를 넣어 돌아가게만
- [ ] **Step 4:** `npm test` PASS
- [ ] **Step 5:** 커밋 `feat: weapons and equipped-weapon combat`

### Task 2: 뽑기 · 뽑기권 · 판매 · 장착

**Files:**
- Create: `src/gacha.js`
- Modify: `src/balance.js`, `src/logic.js`(보스 처치 보상), `build.mjs`(순서: balance, format, rng, logic, gacha, save, sprites, render, audio, main — 실제 현재 순서에 gacha를 logic 뒤에 삽입)
- Test: `tests/gacha.test.mjs`

**Interfaces:**
- Produces (balance.js): `ticketPrice(maxStage) => number`(스테이지 오를수록 증가), `sellPrice(rarityId, lv) => number`(lv에 대해 가파르게 증가, ≥1), `bossTickets(stage) => number`(≥1)
- Produces (gacha.js):
  - `rollRarity(rng, {pityHit:boolean, guaranteeRare:boolean}) => rarityId`
  - `pull(state, n:1|10, rng) => {ok:true, items:item[]} | {ok:false, reason:'tickets'|'full'}` — 뽑기권 n장 필요, `INV_MAX − inv.length ≥ n` 필요(아니면 아무것도 안 바뀜). 10연차는 희귀 이상 1개 확정(10개 중 희귀 이상이 없으면 마지막 1개를 희귀 이상으로 다시 굴림). 천장: `state.pity`는 영웅 미만이 나올 때마다 +1, 영웅 이상이면 0. `pity >= PITY − 1` 상태의 다음 1회는 영웅 이상 확정. 새 항목 lv 0, uid는 `nextUid++`. 장착 무기가 없으면 첫 결과 중 최강을 자동 장착. stats.pulls, stats.legends 갱신
  - `buyTickets(state, n:1|10) => boolean` (가격 `ticketPrice(maxStage) × n`, 10장은 10% 할인)
  - `equip(state, uid) => boolean`
  - `sell(state, uid) => {ok:true, gold} | {ok:false, reason:'equipped'|'missing'}`
  - `needsConfirm(item) => boolean` (영웅 이상 또는 lv ≥ 10)
- logic.js: 보스 처치 시 `state.tickets += bossTickets(stage)`, 이벤트 `{type:'kill', gold, isBoss, tickets}`

- [ ] **Step 1: 실패하는 테스트**

```js
test('first free pull gives a weapon and equips it', () => { const s=newState(); const r=pull(s,1,makeRng(1)); assert.ok(r.ok); assert.equal(s.tickets,0); assert.equal(s.inv.length,1); assert.equal(s.equip, s.inv[0].uid); });
test('no tickets', () => { const s=newState(); s.tickets=0; assert.deepEqual(pull(s,1,makeRng(1)), {ok:false, reason:'tickets'}); });
test('inventory too full for 10-pull changes nothing', () => { const s=newState(); s.tickets=10; s.inv=Array.from({length:15},(_,i)=>({uid:i+1,id:WEAPONS[0].id,lv:0})); s.nextUid=16; const before=JSON.stringify(s); assert.deepEqual(pull(s,10,makeRng(1)), {ok:false, reason:'full'}); assert.equal(JSON.stringify(s), before); });
test('10-pull always has rare or better', () => { for (let seed=1; seed<=300; seed++){ const s=newState(); s.tickets=10; const r=pull(s,10,makeRng(seed)); assert.ok(r.items.some(it=>['rare','epic','legend'].includes(weaponById(it.id).rarity))); } });
// rollRarity 규칙: r < legend.rate → 전설, 그다음 영웅… 마지막 구간이 일반. 따라서 r=0.999는 항상 일반
test('pity guarantees epic+ on the PITY-th pull', () => { const s=newState(); s.tickets=PITY; const got=[]; for(let i=0;i<PITY;i++){ s.inv=[]; got.push(weaponById(pull(s,1,()=>0.999).items[0].id).rarity); } assert.deepEqual(got.slice(0,PITY-1).every(r=>r==='common'), true); assert.ok(['epic','legend'].includes(got[PITY-1])); assert.equal(s.pity, 0); });
test('rates roughly match over 20000 single pulls', ...) // 각 등급 비율이 rate의 ±20% 이내 (천장 효과 감안해 영웅은 넓게)
test('buyTickets spends gold, refuses when poor', ...)
test('sell equipped refused; sell other gives sellPrice', ...)
test('sellPrice grows with lv', () => assert.ok(sellPrice('common',15) > sellPrice('common',10)*4));
test('needsConfirm', ...)
test('boss kill grants tickets', ...)
```

- [ ] **Step 2:** FAIL 확인 → **Step 3:** 구현 → **Step 4:** PASS
- [ ] **Step 5:** 커밋 `feat: gacha, tickets, sell, equip`

### Task 3: 보스 도전 버튼 · 자동 진행 · 저장 v2

**Files:**
- Modify: `src/logic.js`, `src/save.js`
- Test: `tests/farming.test.mjs`, `tests/shop-save.test.mjs`(v2로 갱신)

**Interfaces:**
- logic.js:
  - 보스 스테이지(stage % 10 === 0)에서 10마리 처치해도 보스를 자동 소환하지 않음. 계속 일반 몬스터. `bossReady(state) => boolean` (= 보스 스테이지 && kills ≥ KILLS_PER_STAGE && 보스전 아님 && !cleared)
  - `challengeBoss(state) => boolean` (bossReady일 때만 보스 소환)
  - 일반 스테이지: `state.autoAdvance`가 true면 10마리 후 다음 스테이지(기존), false면 kills만 쌓이고 머무름(kills는 KILLS_PER_STAGE에서 멈춰도 됨)
  - `setAutoAdvance(state, on:boolean)`
  - 보스 실패/포기 시 kills는 KILLS_PER_STAGE 유지(바로 재도전 가능) — v1과 다름
- save.js: version 2. `deserialize`는 v2만 받음(아니면 newState). inv 항목 검증(uid 정수·중복 없음, id가 WEAPONS에 있음, lv 0..MAX_LV 정수), equip이 inv에 없으면 null, tickets·pity·nextUid(≥ 최대 uid+1) 정수 클램프, autoAdvance boolean

- [ ] **Step 1: 실패하는 테스트**

```js
test('boss does not auto-spawn after 10 kills', ...) // stage 10, kills 10 → 계속 클릭해도 monster.isBoss false
test('challengeBoss only when ready', ...)
test('autoAdvance off keeps stage', ...)
test('boss fail keeps kills so retry is immediate', ...)
test('v1 save gives new v2 game', () => { const d=deserialize(JSON.stringify({version:1, lv:12, gold:5})); assert.deepEqual(d, newState()); });
test('v2 roundtrip with inventory', ...)
test('bad inventory entries dropped, equip fixed, nextUid repaired', ...)
```

- [ ] **Step 2:** FAIL → **Step 3:** 구현 → **Step 4:** PASS
- [ ] **Step 5:** 커밋 `feat: boss challenge, auto-advance, save v2`

### Task 4: 밸런스 시뮬레이션 v2 + 초반 속도

**Files:**
- Modify: `sim/simulate.mjs`, `src/balance.js`(수치만; 규칙 변경이 꼭 필요하면 최소로, 테스트 유지, 보고서에 이유)
- Output: `sim/RESULT.md`

**Interfaces:**
- 현실적 플레이어 정책(SIM_SMART, 클릭 속도 SIM_CPS 기본 3):
  - 시작 시 무료 뽑기. 골드가 `ticketPrice`의 10배 이상이고 보관함 여유가 있으면 10장 구매·10연차, 아니면 장착 무기 강화 비용 대비 뽑기권이 싸면(≤ 강화 비용 1.5배) 1장 구매·뽑기
  - 뽑은 무기가 장착 무기보다 weaponPower가 크면 교체
  - 보관함이 15칸 이상 차면 weaponPower 하위부터 판매(장착 제외)
  - 강화·방지권·파편 상점·자동 공격 구매는 v1 정책 유지. 파괴 후에는 recommendedStage로 이동
  - 보스: bossReady이고 `CPS×clickDamage + autoDps`로 30초 안에 잡을 수 있으면 challengeBoss, 아니면 파밍. 자동 진행은 켜 둠
  - 액션 간격 0.3초, 시드 1..200
- 출력(3·2·5 cps): 엔딩 중앙값·p10·p90, 미완료 수, 파괴 평균·p90, 뽑기 횟수 중앙값, 첫 영웅·첫 전설 시점 중앙값(나온 시드 비율 포함), 첫 강화·두 번째 뽑기 시점, 맨손 누적 시간 중앙값·최대, 최고 데미지 1억·1조 도달 시점

- [ ] **Step 1:** 시뮬레이터 갱신, 현재 수치로 실행 결과 기록
- [ ] **Step 2:** 수치 조정 반복. 통과 기준(3cps): 중앙값 82~98, p10 ≥ 60, p90 ≤ 130, 미완료 0 / 2cps 중앙값 ≤ 125, 미완료 0 / 5cps 중앙값 ≥ 60 / 파괴 평균 2~6, p90 ≤ 9 / 뽑기 중앙값 40~80 / 첫 강화 ≤ 60초, 두 번째 뽑기 ≤ 120초 / 맨손 누적 중앙값 ≤ 1분, 최대 ≤ 5분 / 1억은 중반, 1조는 엔딩 전 모든 시드
- [ ] **Step 3:** `npm test` PASS (수치에 묶인 테스트는 규칙을 보도록)
- [ ] **Step 4:** RESULT.md 저장, 커밋 `balance: v2 gacha economy`

### Task 5: 무기 도트 · 강화 오라 · 뽑기 연출

**Files:**
- Modify: `src/sprites.js`, `src/render.js`
- Test: `tests/sprites.test.mjs`

**Interfaces:**
- Consumes: `WEAPONS[].spriteId`, `RARITIES[].color`, `equipped(state)`, `curLv(state)`
- Produces:
  - 모든 `WEAPONS[].spriteId`가 SPRITES에 존재(기존 sword0..9 재활용 + 새 그림, 등급이 높을수록 화려), `'fist'` 맨손 스프라이트
  - 대장간에 장착 무기 그림 + 강화 단계 오라(+5/+10/+15/+20 구간마다 단계적으로 강해짐, 오라 색은 등급 색 기반), 라벨 `"+lv 무기이름"`(맨손이면 "맨손")
  - `fx.gacha(results: {id:string, rarity:string}[], opts:{skip:boolean}) => void` — 캔버스 위 오버레이: 상자 흔들림 → 열림 → 등급 색 빛기둥, 전설은 0.4초 정지 후 금빛 폭발 + 흔들림. 10개면 5×2 격자로 펼치고 희귀 이상만 크게 연출. 1회 연출 ≤ 2초, 10연차 ≤ 4초, skip이면 즉시 결과
  - `fx.gachaActive() => boolean`, `fx.gachaSkip()`
  - 기존 `fx.shatter(spriteId)`는 파괴된 무기 그림 사용
- 개발 확인: `dev/preview` 갱신해서 모든 무기·오라 단계·뽑기 연출 프레임 스크린샷(dev/weapons.png, dev/gacha.png), 직접 보고 다듬기

- [ ] **Step 1:** 실패하는 테스트: 모든 WEAPONS.spriteId 존재, 스프라이트 유효성, 등급별 불투명 픽셀 수 평균이 등급 순으로 증가, fist 존재, fx.gacha/gachaActive/gachaSkip이 2D 컨텍스트 없이 호출 가능, gacha 후 gachaActive true → skip 후 false
- [ ] **Step 2:** FAIL → **Step 3:** 구현 → **Step 4:** PASS, 스크린샷 확인
- [ ] **Step 5:** 커밋 `feat: weapon sprites, enhance aura, gacha fx`

### Task 6: 화면 — 뽑기·보관함·보스 도전·자동 진행 + 스모크

**Files:**
- Modify: `src/main.js`(필요하면 `src/ui-gacha.js`로 분리, 빌드 순서에 추가), `src/index.template.html`, `src/audio.js`, `tests/smoke.py`

**Interfaces:**
- Consumes: Task 1~5 전부
- 화면:
  - 뽑기 패널: 뽑기권 수, [뽑기권 1장 구매 가격] [10장 구매 가격], [1회 뽑기] [10연차], 천장까지 남은 횟수, 확률표(등급별 %). 보관함 부족 시 안내
  - 보관함: 20칸 격자, 칸마다 무기 아이콘(등급 색 테두리)·+lv. 칸 클릭 → 상세(이름, 등급, 공격력, 효과, 판매가) + [장착] [판매]. needsConfirm이면 두 번 클릭("정말 팔까요?")
  - 강화 패널: 장착 무기 기준(이름·등급·+lv·확률·비용). 맨손이면 "무기가 없어요 — 뽑기권을 사서 뽑아보세요"
  - 스테이지 바: [보스 도전] 버튼(bossReady일 때만 활성, 눈에 띄게), [자동 진행 ON/OFF] 토글, 기존 ◀ ▶ 추천, 보스 포기
  - 파괴 시: "<무기이름> +lv 이(가) 파괴됐어요 · 파편 +N · <새 무기> 장착" 또는 맨손 안내
  - 이벤트: 보스 처치 시 "뽑기권 +N" 배너. 뽑기 결과 효과음(등급별, 전설은 팡파레)
  - 연출 중 뽑기 버튼은 결과 큐에 쌓지 말고 비활성(이중 소모 방지), 캔버스 클릭으로 연출 스킵
- 스모크(1280×800, 1920×1080, 720×700 기존 체크 유지 + 추가): 시작 시 무기 없음·뽑기권 1 → 1회 뽑기 → 장착됨 / 골드 주입 후 10장 구매 → 10연차 → 보관함 11개 / 판매(장착 아닌 것) 골드 증가 / 장착 무기 판매 버튼 비활성 / 보스 스테이지 10마리 후 보스 안 나옴 → 보스 도전 클릭 → 보스 / 자동 진행 OFF 상태에서 스테이지 유지 / 뽑기 버튼 연타 10회 → 뽑기권이 정확히 1장씩만 소모 / 리로드 후 보관함 유지 / v1 저장 주입 후 로드 → 새 게임 / 콘솔·페이지 오류 0 / 스크린샷 dist/shot.png, shot-gacha.png(10연차 연출 중), shot-inventory.png

- [ ] **Step 1:** 스모크에 새 체크 추가 → FAIL
- [ ] **Step 2:** 구현, `npm run build`
- [ ] **Step 3:** `npm test`, `python3 tests/smoke.py` PASS
- [ ] **Step 4:** 스크린샷 직접 보고 배치·겹침·한글 확인, 반복
- [ ] **Step 5:** 커밋 `feat: gacha and inventory UI, boss challenge, auto-advance`

### Task 7: 소개 페이지 갱신 + 배포

**Files:**
- Modify: `index.html`, `assets/*`(새 스크린샷·무기 도감 이미지), `README.md`

- [ ] **Step 1:** 소개 페이지를 v2에 맞게: 히어로 문구를 "뽑고, 강화하고, 부서지면 다시 뽑기"로, 검 10단계 도감을 등급별 무기 도감(dev/weapons.png 크롭)으로, 뽑기 섹션 추가(shot-gacha.png, 확률·천장·10연차 설명), 플레이 방법 3단계를 뽑기/강화/보스로, 파괴 섹션은 "무기가 사라져요" + 판매 설명
- [ ] **Step 2:** Playwright로 1280·390 폭 스크린샷, 가로 넘침 없음, 페이지 오류 0, "지금 플레이" → play.html 이동
- [ ] **Step 3:** 커밋 `site: v2 landing page` (push는 컨트롤러가 최종 검토 후 수행)

### Task 5b: 7등급 · 28무기 · 무기별 특성 (사용자 변경 2026-12-02 13:27)

**Files:** Modify `src/balance.js`, `src/logic.js`, `src/gacha.js`, `src/save.js`(필요 시), `src/sprites.js`, `src/render.js`(등급 색·이름), `sim/simulate.mjs`, tests

**Interfaces:**
- `RARITIES` 7개, 순서대로 id `common, uncommon, rare, epic, unique, legend, mythic`, name `커먼, 언커먼, 레어, 에픽, 유니크, 레전드, 미스틱`, 각자 color, mult, rate, sellBase
- `WEAPONS`: 등급마다 4종(총 28), 모두 `traits: {type, value}[]` (커먼~레전드 1개, 미스틱 2개). 한 등급 안의 4종은 서로 다른 type. type ∈ `power|crit|gold|rapid|safe|boss|luck|shard`. 값은 등급이 오를수록 커짐. `effect` 필드는 `traits`로 대체
- `traitTotal(state, type)`(기존 effectTotal 대체), `power`는 weaponPower 배율에 곱함, `boss`는 보스 상대 데미지 배율, `luck`은 성공 확률 가산(파괴 하한 50% 유지), `shard`는 파괴 시 파편 배율
- `TRAIT_LABELS: {[type]: (value)=>string}` 한국어 설명 (예: "치명타 확률 +8%", "보스에게 피해 +30%")
- 10연차(11개) 레어 이상 확정, 천장 50회 → 유니크 이상 확정
- 새 무기 12종 도트(기존 16종 재사용), 미스틱은 가장 화려하게, 등급 색 7개 오라·뽑기 연출에 반영
- 시뮬 목표: 기존 기준 + 첫 에픽 이상 중앙값 ≤15분, 첫 유니크 이상 ≤40분, 레전드 이상 획득 판 ≥50%, 미스틱 획득 판 10~20%

- [ ] 테스트: 7등급·28무기·등급당 서로 다른 trait 4종·미스틱 trait 2개, 각 trait가 실제로 효과를 냄(타입별 1개씩), 천장 유니크, 11연 레어 확정, 모든 spriteId 존재, 저장 왕복
- [ ] 구현 → `npm test`, `npm run sim` 기준 통과 → dev 스크린샷(weapons.png, gacha.png) 확인
- [ ] 커밋 `feat: 7 rarities, 28 weapons with traits`
