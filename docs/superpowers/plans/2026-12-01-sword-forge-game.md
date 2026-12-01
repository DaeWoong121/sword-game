# 검 강화 웹게임 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 도트 그래픽의 검 강화 + 사냥 웹게임을 단일 HTML 파일로 만든다. 보통 운 기준 약 90분에 최종 보스 엔딩.

**Architecture:** 게임 규칙은 DOM 없는 순수 JS 모듈(`src/logic.js`, `src/balance.js`)로 두고 node:test로 검증한다. 그림(`src/sprites.js`, `src/render.js`)과 화면/입력(`src/main.js`)은 따로 둔다. `build.mjs`가 전부를 `dist/index.html` 한 파일에 인라인한다. 밸런스는 `sim/simulate.mjs`가 같은 logic 모듈로 플레이를 시뮬레이션해서 검증한다.

**Tech Stack:** 바닐라 JS(ES modules, 빌드 시 인라인), HTML canvas 2D, WebAudio, Node 22 `node:test`, Python Playwright + Chrome(스모크 테스트).

**Spec:** `/home/claude/docs/superpowers/specs/2026-12-01-sword-forge-game-design.md`

## Global Constraints

- 결과물은 HTML 파일 하나. 외부 라이브러리·이미지·폰트·네트워크 요청 없음
- 모든 그림은 코드로 찍은 도트(문자열 픽셀맵 → canvas), `imageSmoothingEnabled = false`
- localStorage 자동 저장, 모든 접근은 try/catch
- 게임을 꺼두거나 탭이 숨겨진 동안에는 진행 없음(오프라인 수익 없음)
- UI 텍스트 한국어
- 엔딩까지 시뮬레이션 중앙값 75~105분
- 강화 확률(성공/하락/파괴)은 시도 전에 화면에 표시
- 파괴 시 +0 리셋 + 파편 지급(높은 강화에서 부서질수록 많이)
- 검 외형 최소 10종, 강화 구간마다 이름과 외형 진화
- 10스테이지마다 보스, 마지막 보스 처치 = 엔딩
- PC 브라우저 기준

## Review Focus

1. 탭을 숨겼다 돌아오면 rAF dt가 수십 초로 튀어도 진행이 몰아서 일어나면 안 됨 → `tick`은 dt를 0.1초로 자르고, `visibilitychange` 숨김 동안 루프 정지 (Task 2, Task 6)
2. 저장 데이터가 깨졌거나 옛 버전이면 새 게임으로 시작하고 멈추지 않아야 함 (Task 3)
3. localStorage 접근이 예외를 던지는 환경(샌드박스 iframe)에서도 게임은 돌아가야 함 (Task 3)
4. 골드 부족 상태에서 강화 버튼 연타나 매크로 → 골드가 음수가 되거나 강화가 진행되면 안 됨 (Task 1)
5. 수가 매우 커질 때(조·경 단위) 표기가 깨지거나 NaN/Infinity가 나오면 안 됨 (Task 2)

---

### Task 1: 프로젝트 골격 + 밸런스 표 + 강화 규칙

**Files:**
- Create: `package.json` (`"type":"module"`, scripts: `test`=`node --test tests/`, `build`=`node build.mjs`, `sim`=`node sim/simulate.mjs`)
- Create: `src/balance.js`, `src/logic.js`, `src/rng.js`
- Test: `tests/enhance.test.mjs`

**Interfaces:**
- Produces:
  - `rng.js`: `makeRng(seed:number) => () => number` (mulberry32, [0,1))
  - `balance.js`: `MAX_LV = 25`; `SWORDS: {minLv:number, name:string, spriteId:string}[]` (≥10개, minLv 오름차순, 첫 항목 minLv 0); `enhanceOdds(lv) => {success, down, destroy}` (합 1, lv 0~2는 down=destroy=0); `enhanceCost(lv) => number`; `swordAtk(lv) => number`; `shardsOnDestroy(lv) => number`
  - `logic.js`: `newState() => State`; `swordOf(lv) => SWORDS 항목`; `tryEnhance(state, rng) => {result:'success'|'down'|'destroy'|'protected'|'nogold'|'max', lv:number}` (state를 직접 수정)
  - `State` 필드: `gold, shards, lv, bestLv, protect, perm:{atk,gold,luck}, autoLv, stage, kills, monster:{hp,maxHp,isBoss,timeLeft}|null, playTime, stats:{enhances,destroys,bosses}, cleared:boolean, version:1`

- [ ] **Step 1: `git init`, package.json 작성, 실패하는 테스트 작성**

```js
test('odds sum to 1 and early levels are safe', () => {
  for (let lv=0; lv<MAX_LV; lv++) { const o=enhanceOdds(lv); assert.ok(Math.abs(o.success+o.down+o.destroy-1)<1e-9); }
  for (const lv of [0,1,2]) assert.equal(enhanceOdds(lv).destroy, 0);
  assert.ok(enhanceOdds(20).destroy > enhanceOdds(10).destroy);
});
test('at least 10 sword appearances', () => assert.ok(SWORDS.length >= 10));
test('success raises lv and spends gold', () => { const s=newState(); s.gold=1e9; const r=tryEnhance(s, ()=>0); assert.equal(r.result,'success'); assert.equal(s.lv,1); assert.equal(s.gold,1e9-enhanceCost(0)); });
test('no gold: nothing changes', () => { const s=newState(); s.gold=0; assert.equal(tryEnhance(s,()=>0).result,'nogold'); assert.equal(s.lv,0); assert.equal(s.gold,0); });
test('spam with little gold never goes negative', () => { const s=newState(); s.gold=enhanceCost(0)*1.5; for(let i=0;i<50;i++) tryEnhance(s,()=>0.99); assert.ok(s.gold>=0); });
test('destroy resets to 0 and gives shards', () => { const s=newState(); s.gold=1e12; s.lv=15; const r=tryEnhance(s,()=>0.9999); assert.equal(r.result,'destroy'); assert.equal(s.lv,0); assert.equal(s.shards, shardsOnDestroy(15)); assert.equal(s.stats.destroys,1); });
test('protect ticket blocks destroy', () => { const s=newState(); s.gold=1e12; s.lv=15; s.protect=1; assert.equal(tryEnhance(s,()=>0.9999).result,'protected'); assert.equal(s.lv,15); assert.equal(s.protect,0); });
test('max level cannot enhance', () => { const s=newState(); s.gold=1e30; s.lv=MAX_LV; assert.equal(tryEnhance(s,()=>0).result,'max'); });
```

- [ ] **Step 2:** `npm test` → FAIL (모듈 없음)
- [ ] **Step 3: 구현.** rng 값 r에 대해 `r < success(+perm.luck 보정)` → success, 다음 구간 down, 나머지 destroy. `perm.luck`는 success에 더하고 destroy에서 뺌(0 아래로 안 감). 수치는 임시값으로 두고 Task 4에서 조정
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** 커밋 `feat: enhance rules and balance tables`

### Task 2: 사냥 · 스테이지 · 보스 · 경제

**Files:**
- Modify: `src/balance.js`, `src/logic.js`
- Test: `tests/combat.test.mjs`

**Interfaces:**
- Consumes: Task 1 전부
- Produces:
  - `balance.js`: `STAGES = 50`; `KILLS_PER_STAGE = 10`; `BOSS_TIME = 30`(초); `monsterHp(stage, isBoss)`, `monsterGold(stage, isBoss)`; `autoCost(autoLv)`; `CLICK_MULT`; `autoRate(autoLv) => 초당 공격 횟수`(autoLv 0이면 0)
  - `logic.js`: `clickDamage(state) => number`; `autoDps(state) => number`; `click(state, rng) => {dmg, crit, killed, gold}`; `tick(state, dt, rng) => event[]` (dt는 내부에서 `Math.min(dt, 0.1)`로 자름, 자동 공격·보스 타이머·playTime 처리); `buyAuto(state) => boolean`; `retreat(state)`(보스 포기 → 이전 스테이지)
  - 이벤트: `{type:'hit',dmg,crit} | {type:'kill',gold,isBoss} | {type:'stage',stage} | {type:'bossFail'} | {type:'ending'}`
  - `format.js`: `formatNum(n) => string` (만/억/조/경/해 단위, 소수 1자리, 1만 미만은 그대로, NaN·Infinity 방지)
- 규칙: 스테이지 n에서 10마리 처치 → n+1. n이 10의 배수면 10마리 뒤 보스 1마리, 30초 안에 못 잡으면 `bossFail` 후 같은 스테이지 일반 몬스터부터 다시. 50스테이지 보스 처치 → `cleared=true`, `ending` 이벤트. 치명타 확률 15%, 배율 3배. 골드는 `perm.gold`만큼 배율

- [ ] **Step 1: 실패하는 테스트**

```js
test('10 kills advance stage', ...)            // stage 1, kills 10 → stage 2
test('boss appears after 10 kills on stage 10', ...)  // monster.isBoss === true
test('boss timeout gives bossFail and no advance', ...) // tick 31초(0.1씩) → bossFail, stage 10 유지
test('killing stage 50 boss sets cleared and emits ending', ...)
test('huge dt is clamped', () => { const s=newState(); s.autoLv=5; const before=s.playTime; tick(s, 60, rng); assert.ok(s.playTime-before <= 0.1+1e-9); });
test('formatNum', () => { assert.equal(formatNum(9999),'9,999'); assert.equal(formatNum(12345),'1.2만'); assert.equal(formatNum(3.4e8),'3.4억'); assert.equal(formatNum(5e12),'5조'); assert.equal(formatNum(2e16),'2경'); assert.equal(formatNum(Infinity),'∞'); });
test('autoDps is 0 without auto upgrades', ...)
```

- [ ] **Step 2:** `npm test` → 새 테스트 FAIL
- [ ] **Step 3: 구현** (`src/format.js` 생성 포함)
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** 커밋 `feat: combat, stages, bosses, economy`

### Task 3: 파편 상점 + 저장/불러오기

**Files:**
- Modify: `src/balance.js`, `src/logic.js`
- Create: `src/save.js`
- Test: `tests/shop-save.test.mjs`

**Interfaces:**
- Produces:
  - `balance.js`: `SHOP: {id:'protect'|'atk'|'gold'|'luck', name, desc, cost(level)=>number, max:number}[]`
  - `logic.js`: `buyShop(state, id) => boolean` (파편 부족·최대치면 false, 상태 불변)
  - `save.js`: `serialize(state) => string`; `deserialize(str) => State` (파싱 실패·version 불일치·필수 필드 누락이면 `newState()`, 누락 필드는 기본값으로 채움); `saveToStorage(state) => boolean`, `loadFromStorage() => State` (localStorage 예외 시 false / `newState()`), 키 `'swordforge.v1'`
- 영구 능력치(perm)와 파편은 파괴돼도 유지

- [ ] **Step 1: 실패하는 테스트**

```js
test('buyShop spends shards and raises perm', ...)
test('buyShop with too few shards changes nothing', ...)
test('roundtrip', () => { const s=newState(); s.gold=123; s.lv=7; assert.deepEqual(deserialize(serialize(s)), s); });
test('corrupt json gives new game', () => assert.deepEqual(deserialize('{oops'), newState()));
test('wrong version gives new game', ...)
test('missing fields filled with defaults', () => { const d=deserialize(JSON.stringify({version:1, gold:5})); assert.equal(d.gold,5); assert.equal(d.lv,0); assert.deepEqual(d.perm, newState().perm); });
test('storage that throws does not crash', () => { globalThis.localStorage={getItem(){throw 1},setItem(){throw 1}}; assert.equal(saveToStorage(newState()),false); assert.deepEqual(loadFromStorage(), newState()); });
```

- [ ] **Step 2:** FAIL 확인 → **Step 3:** 구현 → **Step 4:** PASS 확인
- [ ] **Step 5:** 커밋 `feat: shard shop and save/load`

### Task 4: 밸런스 시뮬레이션 + 수치 조정

**Files:**
- Create: `sim/simulate.mjs`
- Modify: `src/balance.js` (수치만)

**Interfaces:**
- Consumes: logic 전부
- 시뮬레이션 플레이어 정책(합리적인 플레이어):
  - 초당 클릭 5회(실제보다 약간 적게), 시뮬 dt 0.1초
  - 골드가 강화 비용 이상이면 강화. 단, 현재 lv ≥ 12이고 파괴 확률 > 0이면 방지권이 있을 때 또는 파편 상점에서 방지권을 살 수 있을 때 우선 구매
  - 자동 공격은 비용이 현재 강화 비용의 50% 미만이면 구매
  - 파편은 방지권 → atk → luck → gold 순으로 구매
  - 보스 실패 시 다음 시도 전 강화 1회 이상 성공할 때까지 일반 스테이지에서 파밍
  - 각 행동 사이 반응 지연 0.3초
- 출력: 시드 200개의 엔딩 시간 중앙값·10%·90% 분위(분), 평균 파괴 횟수, 최고 강화, 10스테이지마다 도달 시간 중앙값, 엔딩 못 한 시드 수(상한 300분)

- [ ] **Step 1:** 시뮬레이터 작성, `npm run sim` 실행해 현재 수치 결과 기록
- [ ] **Step 2:** `balance.js` 수치 조정 → 재실행 반복. 통과 기준: 중앙값 75~105분, 90% 분위 ≤ 150분, 10% 분위 ≥ 55분, 300분 내 미완료 0개, 평균 파괴 횟수 2~8회(파괴가 실제로 일어나되 지옥이 아님), 스테이지 10 단위 도달 시간이 한 구간에 30분 이상 정체되지 않음
- [ ] **Step 3:** `npm test` 여전히 PASS (테스트가 수치에 묶였으면 테스트는 규칙만 보도록 고침)
- [ ] **Step 4:** 최종 sim 출력을 `sim/RESULT.md`에 저장, 커밋 `balance: tune to ~90min`

### Task 5: 도트 스프라이트 + 렌더러

**Files:**
- Create: `src/sprites.js`, `src/render.js`
- Test: `tests/sprites.test.mjs`

**Interfaces:**
- Consumes: `SWORDS[].spriteId`, 스테이지 번호
- Produces:
  - `sprites.js`: `SPRITES: {[id]: {w, h, rows:string[], pal:{[ch]:string}}}` ('.'=투명). 검 ≥10종(32×32 이상 권장, 등급이 오를수록 크고 화려), 일반 몬스터 5종(구역 1~10, 11~20…마다 하나), 보스 5종(10/20/30/40/50, 50은 최종 보스로 가장 큼), 모루, 대장간 배경 타일
  - `render.js`: `createRenderer(canvas) => {draw(state, fx, t), fx}`; `fx`는 `{flash(power), shake(power), burst(x,y,color,n,speed), floatText(x,y,text,opts), shatter(spriteId)}`. 화면 내부 해상도 고정(예: 480×270)에 정수 배율로 확대
- 연출 규칙(스펙 5.4): 강화 성공 power는 lv에 비례(+15 이상은 화면 전체 번쩍임+대량 파티클), 파괴는 검 스프라이트를 픽셀 조각으로 흩뿌리고 흔들림, 몬스터는 상시 숨쉬기(세로 스케일 ±6%), 피격 시 흰색 번쩍임 0.1초+흔들림, 데미지 숫자는 `formatNum` 사용, 치명타는 크게·노란색

- [ ] **Step 1: 실패하는 테스트**: 모든 스프라이트의 각 행 길이 == w, 행 수 == h, 사용된 문자는 모두 pal에 있거나 '.'; 모든 `SWORDS[].spriteId`가 SPRITES에 있음; 보스 5종·몬스터 5종 존재
- [ ] **Step 2:** FAIL → **Step 3:** 스프라이트와 렌더러 구현 → **Step 4:** PASS
- [ ] **Step 5:** 커밋 `feat: pixel sprites and renderer`

### Task 6: 화면 · 입력 · 루프 · 빌드 + 스모크 테스트

**Files:**
- Create: `src/main.js`, `src/index.template.html`, `build.mjs`, `tests/smoke.py`
- Output: `dist/index.html`

**Interfaces:**
- Consumes: 모든 모듈
- 화면 구성(빌더 결정): 위쪽 canvas 하나에 왼쪽 대장간(검+모루), 오른쪽 사냥터(몬스터). 몬스터를 클릭하면 공격. 아래 HTML 패널: 강화(현재 검 이름·+lv, 비용, 성공/하락/파괴 확률 %, 방지권 수, 강화 버튼), 자동 공격 구매, 파편 상점, 스테이지/보스 타이머, 골드·파편. 사운드 토글(기본 꺼짐, WebAudio로 효과음 생성)
- 루프: rAF, `tick(state, dt)`, 이벤트를 fx로 연결, 5초마다 + `beforeunload`에서 저장. `visibilitychange` 숨김이면 루프 정지, 복귀 시 `last` 시간 재설정
- 엔딩: `ending` 이벤트 시 엔딩 오버레이(플레이 시간, 강화 시도, 파괴 횟수, 최고 강화) + "처음부터 다시" 버튼(저장 삭제 후 `newState()`)
- `build.mjs`: src 모듈들을 의존 순서대로 이어 붙여 `import/export` 구문을 제거하고 템플릿의 `/*APP*/` 자리에 넣어 `dist/index.html` 생성
- `tests/smoke.py`(Playwright, `/usr/bin/google-chrome`): dist/index.html 열기 → 콘솔 에러 0 → 몬스터 30번 클릭 후 골드 > 0 → `window.__game.state.gold = 1e9` 후 강화 버튼 10번 → lv 또는 stats.enhances 변화 → 리로드 후 상태 유지 → 스크린샷 `dist/shot.png`

- [ ] **Step 1:** `tests/smoke.py` 작성, 실행 → FAIL(dist 없음)
- [ ] **Step 2:** main/템플릿/빌드 구현, `npm run build`
- [ ] **Step 3:** `python3 tests/smoke.py` → PASS, `npm test` → PASS
- [ ] **Step 4:** 스크린샷을 직접 열어 도트가 흐리지 않은지, 글자 겹침 없는지 확인
- [ ] **Step 5:** 커밋 `feat: playable single-file game`

### Task 7: 최종 확인 + 게시

- [ ] **Step 1:** `npm test`, `npm run sim`, `python3 tests/smoke.py` 모두 통과 확인
- [ ] **Step 2:** 엔딩 경로 스모크: `window.__game.state`를 stage 50 보스 직전 + 강한 검으로 설정 → 클릭 → 엔딩 오버레이 표시 확인, 스크린샷
- [ ] **Step 3:** `dist/index.html`을 아티팩트로 게시
- [ ] **Step 4:** 커밋 `chore: release`
