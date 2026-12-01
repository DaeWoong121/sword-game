# 검 강화 대장간 (Sword Forge)

녹슨 검 한 자루로 시작해서 전설의 검을 만드는 도트 강화 웹게임이에요. 약 90분이면 엔딩까지 볼 수 있어요.

**▶ 플레이: https://daewoong121.github.io/sword-game/**

![게임 화면](assets/shot-play.png)

## 특징
- 확률 강화: 성공·하락·파괴 확률이 누르기 전에 보여요
- 검 10단계 진화, 몬스터 5종 + 보스 5종 (모두 코드로 찍은 도트)
- 파괴되면 파편 지급 → 파괴 방지권·영구 능력치 구매
- 브라우저 자동 저장, 설치·서버 없음 (HTML 파일 하나)

## 개발
```bash
npm test        # 규칙 테스트 (node:test)
npm run sim     # 밸런스 시뮬레이션 (엔딩 시간, 파괴 횟수)
npm run build   # src/ → dist/index.html, play.html
python3 tests/smoke.py   # 브라우저 스모크 테스트 (Playwright + Chrome)
```

- `src/` 게임 규칙(logic/balance/save), 도트 그림(sprites/render), 화면(main)
- `index.html` 소개 페이지, `play.html` 게임 (빌드 결과)
