# Browser smoke test for the built single-file game.
#   npm run build && python3 tests/smoke.py
# Uses Playwright with the system Chrome, headless, file:// URL (no server).
# Writes dist/shot.png, dist/shot-enhance.png, dist/shot-1080.png, dist/shot-ending.png,
# dist/shot-destroy.png, dist/shot-720.png.
import os, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
PAGE = os.path.join(DIST, 'index.html')
URL = 'file://' + PAGE

fails = []
def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

if not os.path.isfile(PAGE):
    print('FAIL dist/index.html missing (run npm run build)')
    sys.exit(1)

def S(pg, expr):
    return pg.evaluate('() => window.__game.state.' + expr)

def monster_point(pg):
    # MONSTER_POS (360,168) in the 480x270 internal view, mapped to the canvas box
    b = pg.locator('canvas#view').bounding_box()
    return b['x'] + b['width'] * 360 / 480, b['y'] + b['height'] * 160 / 270

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    ctx = br.new_context(viewport={'width': 1280, 'height': 800})
    pg = ctx.new_page()
    errs, requests = [], []
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('request', lambda r: requests.append(r.url) if not r.url.startswith(('file:', 'data:', 'blob:')) else None)

    pg.goto(URL)
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg.evaluate('() => window.__game.reset()')
    pg.wait_for_timeout(300)

    # layout: no scrolling at 1280x800, canvas drawn crisp at integer scale
    dims = pg.evaluate('''() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        cw: document.querySelector('#view').getBoundingClientRect().width })''')
    check(dims['sw'] <= 1280 and dims['sh'] <= 800, f'no scroll at 1280x800 ({dims["sw"]}x{dims["sh"]})')
    check(dims['cw'] >= 960, f'canvas at 2x or more ({dims["cw"]}px)')

    # 30 monster clicks -> gold > 0
    x, y = monster_point(pg)
    for _ in range(30):
        pg.mouse.click(x, y)
        pg.wait_for_timeout(25)
    gold = S(pg, 'gold')
    check(gold > 0, f'30 monster clicks give gold ({gold})')
    pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(DIST, 'shot.png'))

    # enhance 10 times with lots of gold
    pg.evaluate('() => { window.__game.state.gold = 1e9; }')
    before = pg.evaluate('() => ({ lv: window.__game.state.lv, n: window.__game.state.stats.enhances })')
    for _ in range(10):
        pg.click('#enhanceBtn')
        pg.wait_for_timeout(40)
    after = pg.evaluate('() => ({ lv: window.__game.state.lv, n: window.__game.state.stats.enhances })')
    check(after['n'] > before['n'] or after['lv'] != before['lv'], f'enhance button works ({before} -> {after})')
    check(after['n'] == before['n'] + 10, f'10 clicks = 10 attempts ({after["n"] - before["n"]})')

    # odds shown match logic
    shown = pg.inner_text('#oddsSuccess')
    check('%' in shown, f'success odds shown ({shown})')

    # auto attack purchase
    pg.evaluate('() => { window.__game.state.gold = 1e9; }')
    pg.wait_for_timeout(100)
    pg.click('#autoBtn')
    check(S(pg, 'autoLv') == 1, 'auto attack purchase')

    # shop purchase
    pg.evaluate('() => { window.__game.state.shards = 100; }')
    pg.wait_for_timeout(100)
    pg.click('[data-shop="protect"]')
    check(S(pg, 'protect') == 1, 'shop: protect ticket bought')

    # persistence across reload
    snap = pg.evaluate('() => ({ lv: window.__game.state.lv, n: window.__game.state.stats.enhances, auto: window.__game.state.autoLv })')
    pg.reload()
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    snap2 = pg.evaluate('() => ({ lv: window.__game.state.lv, n: window.__game.state.stats.enhances, auto: window.__game.state.autoLv })')
    check(snap == snap2, f'state survives reload ({snap} vs {snap2})')

    # hidden tab: loop stops, no catch-up on return
    pg.wait_for_timeout(300)
    pg.evaluate('''() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange')); }''')
    t0 = S(pg, 'playTime')
    pg.wait_for_timeout(1500)
    t1 = S(pg, 'playTime')
    check(abs(t1 - t0) < 1e-9, f'loop paused while hidden ({t0:.3f} -> {t1:.3f})')
    pg.evaluate('''() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange')); }''')
    pg.wait_for_timeout(500)
    t2 = S(pg, 'playTime')
    check(0 < t2 - t1 < 0.9, f'resumes without catch-up (+{t2 - t1:.3f}s in 0.5s)')

    # stage select
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 5; s.stage = 3; s.monster = null; }')
    pg.wait_for_timeout(100)
    pg.click('#stageNext')
    check(S(pg, 'stage') == 4, 'stage ▶')
    pg.click('#stagePrev'); pg.click('#stagePrev')
    check(S(pg, 'stage') == 2, 'stage ◀')

    check(not pg.is_visible('#saveWarn'), 'no save warning when storage works')

    # 추천 button jumps to the recommended stage
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 30; s.stage = 30; s.lv = 25; s.monster = null; }')
    pg.wait_for_timeout(100)
    check(pg.is_disabled('#stageRec'), '추천 disabled when already on the recommended stage')
    pg.evaluate('() => { const s = window.__game.state; s.lv = 6; }')
    pg.wait_for_timeout(100)
    check('너무 강해요' in pg.inner_text('#stageSub'), f'too-strong hint shown ({pg.inner_text("#stageSub")})')
    pg.click('#stageRec')
    st = S(pg, 'stage')
    check(1 <= st < 30, f'추천 moves down to a farmable stage ({st})')
    check('너무 강해요' not in pg.inner_text('#stageSub'), 'too-strong hint gone after 추천')

    # boss kill banner stays ~1 s before the stage banner
    pg.evaluate('() => { const s = window.__game.state; s.lv = 0; s.autoLv = 0; s.maxStage = 10; s.stage = 10; s.kills = 10; s.monster = null; }')
    pg.wait_for_timeout(1800)
    pg.evaluate('() => { const s = window.__game.state; s.monster.hp = 1; }')
    xx, yy = monster_point(pg)
    pg.mouse.click(xx, yy)
    pg.wait_for_timeout(400)
    b1 = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner').map(t => t.text)")
    pg.wait_for_timeout(1000)
    b2 = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner').map(t => t.text)")
    check(b1 == ['보스 격파!'] and b2 == ['스테이지 11'], f'banner order boss kill -> stage ({b1} then {b2})')

    # boss timeout banner + hint
    pg.evaluate('() => { const s = window.__game.state; s.lv = 0; s.autoLv = 0; s.maxStage = 20; s.stage = 20; s.kills = 10; s.monster = null; }')
    pg.wait_for_timeout(200)
    pg.evaluate('() => { window.__game.state.monster.timer = 0.05; }')
    pg.wait_for_timeout(300)
    subs = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner' || t.slot === 'bannerSub').map(t => t.text)")
    check('시간 초과!' in subs and '검을 강화하고 다시 도전하세요' in subs, f'timeout banner with hint ({subs})')
    check('다시 도전' in pg.inner_text('#enhMsg'), 'timeout hint in message')

    # destroy: message hint + glowing 추천 button -> screenshot
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 35; s.stage = 35; s.kills = 0; s.monster = null; s.gold = 1e30; }')
    destroyed = False
    for _ in range(200):
        pg.evaluate('() => { const s = window.__game.state; s.lv = 20; s.protect = 0; }')
        d0 = S(pg, 'stats.destroys')
        pg.click('#enhanceBtn')
        if S(pg, 'stats.destroys') > d0:
            destroyed = True; break
    check(destroyed, 'forced a destroy')
    pg.wait_for_timeout(500)
    msg = pg.inner_text('#enhMsg')
    check('파괴' in msg and '추천 스테이지' in msg, f'destroy message has the 추천 hint ({msg!r})')
    check(pg.evaluate("() => document.querySelector('#stageRec').classList.contains('hint')") and not pg.is_disabled('#stageRec'),
          '추천 button highlighted after destroy')
    pg.screenshot(path=os.path.join(DIST, 'shot-destroy.png'))
    dims = pg.evaluate('() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight })')
    check(dims['sw'] <= 1280 and dims['sh'] <= 800, f'no scroll at 1280x800 with destroy hint ({dims})')
    pg.click('#stageRec')
    check(S(pg, 'stage') < 35, f'추천 after destroy ({S(pg, "stage")})')

    # boss: retreat button
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 10; s.stage = 10; s.kills = 10; s.monster = null; }')
    pg.wait_for_timeout(200)
    check(S(pg, 'monster.isBoss') is True, 'boss spawns at stage 10')
    check(pg.is_visible('#retreatBtn') and pg.is_disabled('#stagePrev'), 'retreat visible, stage buttons locked in boss fight')
    pg.click('#retreatBtn')
    pg.wait_for_timeout(100)
    check(S(pg, 'kills') == 0 and not pg.is_visible('#retreatBtn'), 'retreat ends boss fight')

    # forced success at high level -> screenshot
    pg.evaluate('() => { const s = window.__game.state; s.stage = 9; s.maxStage = 12; s.lv = 15; s.bestLv = 15; s.gold = 1e15; s.protect = 3; s.monster = null; }')
    pg.wait_for_timeout(200)
    ok = False
    for _ in range(40):
        lv0 = S(pg, 'lv')
        pg.click('#enhanceBtn')
        if S(pg, 'lv') > lv0:
            ok = True; break
        pg.evaluate('() => { const s = window.__game.state; s.lv = 15; s.protect = 3; }')
        pg.wait_for_timeout(1300)
    check(ok, 'got a +16 success for the screenshot')
    pg.wait_for_timeout(180)
    pg.screenshot(path=os.path.join(DIST, 'shot-enhance.png'))

    # readability: fast clicks with auto attack, then rapid enhancing
    pg.evaluate('() => { const s = window.__game.state; s.stage = 12; s.maxStage = 12; s.kills = 0; s.lv = 9; s.autoLv = 12; s.monster = null; }')
    pg.wait_for_timeout(300)
    for _ in range(14):
        pg.mouse.click(x, y)
        pg.wait_for_timeout(180)
    pg.screenshot(path=os.path.join(DIST, 'shot-fastclick.png'))
    pg.evaluate('() => { const s = window.__game.state; s.lv = 12; s.gold = 1e15; s.protect = 3; }')
    pg.wait_for_timeout(100)
    for _ in range(6):
        pg.click('#enhanceBtn')
        pg.wait_for_timeout(90)
    n = pg.evaluate('() => window.__game.state.protect')
    pg.screenshot(path=os.path.join(DIST, 'shot-rapid-enhance.png'))
    check(True, f'readability screenshots taken (protect left {n})')

    # sound toggle (creates AudioContext on a user gesture, no errors)
    pg.click('#soundBtn')
    pg.wait_for_timeout(50)
    check('ON' in pg.inner_text('#soundBtn'), 'sound toggles on')
    pg.click('#enhanceBtn'); pg.mouse.click(x, y)
    pg.wait_for_timeout(200)
    pg.click('#soundBtn')

    # 1920x1080 layout
    pg.set_viewport_size({'width': 1920, 'height': 1080})
    pg.wait_for_timeout(300)
    dims = pg.evaluate('''() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        cw: document.querySelector('#view').getBoundingClientRect().width })''')
    check(dims['sw'] <= 1920 and dims['sh'] <= 1080 and dims['cw'] >= 1440, f'1920x1080 layout ({dims})')
    pg.screenshot(path=os.path.join(DIST, 'shot-1080.png'))
    pg.set_viewport_size({'width': 1280, 'height': 800})
    pg.wait_for_timeout(200)

    # ending: final boss kill -> overlay -> restart
    pg.evaluate('''() => { const s = window.__game.state; s.lv = 25; s.bestLv = 25; s.maxStage = 50; s.stage = 50; s.kills = 10;
        s.monster = { hp: 1, maxHp: 1e30, isBoss: true, timer: 30 }; }''')
    pg.wait_for_timeout(100)
    x, y = monster_point(pg)
    pg.mouse.click(x, y)
    pg.wait_for_timeout(1700)
    check(S(pg, 'cleared') is True and pg.is_visible('#ending'), 'ending overlay after final boss')
    pg.screenshot(path=os.path.join(DIST, 'shot-ending.png'))
    pg.click('#restartBtn')
    pg.wait_for_timeout(200)
    check(not pg.is_visible('#ending') and S(pg, 'stage') == 1 and S(pg, 'gold') == 0 and S(pg, 'cleared') is False,
          '처음부터 다시 resets the game')

    # settings reset needs two clicks
    pg.evaluate('() => { window.__game.state.gold = 777; }')
    pg.click('#settingsBtn')
    pg.click('#resetBtn')
    check(S(pg, 'gold') == 777, 'first reset click only asks')
    pg.click('#resetBtn')
    check(S(pg, 'gold') == 0, 'second reset click resets')

    # narrow layout: 720x700 stacks, no horizontal overflow
    pg.set_viewport_size({'width': 720, 'height': 700})
    pg.evaluate('() => { const s = window.__game.state; s.gold = 12345; }')
    pg.wait_for_timeout(300)
    nd = pg.evaluate('''() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth,
        sb: document.querySelector('#settingsBtn').getBoundingClientRect().right,
        cw: document.querySelector('#view').getBoundingClientRect().width,
        sh: document.documentElement.scrollHeight })''')
    check(nd['sw'] <= nd['iw'], f'720x700: no horizontal overflow ({nd})')
    check(nd['sb'] <= nd['iw'], f'720x700: settings button inside the viewport ({nd["sb"]})')
    check(nd['cw'] >= 480, f'720x700: canvas at least 1x ({nd["cw"]})')
    pg.screenshot(path=os.path.join(DIST, 'shot-720.png'), full_page=True)
    x7, y7 = monster_point(pg)
    g0 = S(pg, 'stats.enhances')
    pg.evaluate('() => window.scrollTo(0, document.documentElement.scrollHeight)')
    pg.click('#enhanceBtn')
    check(S(pg, 'stats.enhances') == g0 + 1, '720x700: enhance button reachable by scrolling')
    pg.set_viewport_size({'width': 1280, 'height': 800})
    pg.wait_for_timeout(200)
    dims = pg.evaluate('() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight })')
    check(dims['sw'] <= 1280 and dims['sh'] <= 800, f'back to 1280x800: no scroll ({dims})')

    check(not requests, f'no network requests ({requests[:3]})')
    check(not errs, f'no console/page errors ({errs[:5]})')

    # storage that throws: a persistent notice, and the game still runs
    ctx2 = br.new_context(viewport={'width': 1280, 'height': 800})
    ctx2.add_init_script('''Object.defineProperty(window, 'localStorage', { configurable: true,
        get() { throw new DOMException('denied', 'SecurityError'); } });''')
    pg2 = ctx2.new_page()
    errs2 = []
    pg2.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e)))
    pg2.on('console', lambda m: errs2.append('console: ' + m.text) if m.type == 'error' else None)
    pg2.goto(URL)
    pg2.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg2.wait_for_timeout(300)
    check(pg2.is_visible('#saveWarn') and '저장되지 않아요' in pg2.inner_text('#saveWarn'), 'storage blocked: save notice visible')
    x2, y2 = monster_point(pg2)
    for _ in range(10):
        pg2.mouse.click(x2, y2); pg2.wait_for_timeout(20)
    pg2.evaluate('() => window.__game.save()')
    check(S(pg2, 'stats') is not None and pg2.is_visible('#saveWarn'), 'storage blocked: game runs, notice stays')
    pg2.screenshot(path=os.path.join(DIST, 'shot-nosave.png'))
    check(not errs2, f'storage blocked: no page errors ({errs2[:5]})')
    ctx2.close()
    br.close()

print('\nSMOKE ' + ('OK' if not fails else f'FAILED ({len(fails)})'))
sys.exit(1 if fails else 0)
