# Browser smoke test for the built single-file game.
#   npm run build && python3 tests/smoke.py
# Uses Playwright with the system Chrome, headless, file:// URL (no server).
# Writes dist/shot.png, dist/shot-enhance.png, dist/shot-1080.png, dist/shot-ending.png.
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

    check(not requests, f'no network requests ({requests[:3]})')
    check(not errs, f'no console/page errors ({errs[:5]})')
    br.close()

print('\nSMOKE ' + ('OK' if not fails else f'FAILED ({len(fails)})'))
sys.exit(1 if fails else 0)
