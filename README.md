# 검 강화 대장간 (Sword Forge)

뽑고, 강화하고, 부서지면 다시 뽑는 도트 무기 강화 웹게임이에요. 맨손에 공짜 뽑기권 한 장으로 시작해서 약 90분이면 엔딩까지 볼 수 있어요.

**▶ 플레이: https://daewoong121.github.io/sword-game/**

![게임 화면](assets/shot-play.png)

## 특징
- 무기 뽑기: 7등급(커먼·언커먼·레어·에픽·유니크·레전드·미스틱) 무기 28종, 모든 무기에 특성이 있어요
- 10연차는 무기 11개에 레어 이상 확정, 50회 뽑으면 유니크 이상 확정(천장)
- 확률 강화: 장착한 무기를 강화해요. 성공·하락·파괴 확률이 누르기 전에 보여요
- 파괴되면 무기가 사라지고 파편을 받아요. 파편으로 파괴 방지권·영구 능력치를 사요
- 안 쓰는 무기는 판매해서 골드로 바꿔요 (강화한 무기일수록 비싸요)
- 보스 도전 버튼(원할 때만), 자동 진행 토글, 몬스터 5종 + 보스 5종 (모두 코드로 찍은 도트)
- 브라우저 자동 저장, 설치·서버 없음 (HTML 파일 하나)

![무기 뽑기](assets/shot-reveal.png)

## 개발
```bash
npm test        # 규칙 테스트 (node:test)
npm run sim     # 밸런스 시뮬레이션 (엔딩 시간, 파괴 횟수)
npm run build   # src/ → dist/index.html, play.html
python3 tests/smoke.py   # 브라우저 스모크 테스트 (Playwright + Chrome)
```

- `src/` 게임 규칙(logic/balance/save), 도트 그림(sprites/render), 화면(main)
- `index.html` 소개 페이지, `play.html` 게임 (빌드 결과)
