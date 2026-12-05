# Browser smoke test for the built single-file game.
#   npm run build && python3 tests/smoke.py
# Uses Playwright with the system Chrome, headless, file:// URL (no server).
# Writes dist/shot-start.png, shot.png, shot-gacha.png, shot-inventory.png, shot-enhance.png,
# shot-destroy.png, shot-1080.png, shot-ending.png, shot-720.png, shot-shop.png, shot-jackpot.png,
# shot-1080-shop.png, shot-720-shop.png, shot-ranking*.png, shot-ending-rank.png, shot-landing-hall*.png,
# shot-codex.png, shot-enhance30.png, shot-gacha-new.png, shot-mode-select.png, shot-rebirth*.png
# (+ a few readability shots). The ranking server is mocked with page.route.
import os, sys, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
PAGE = os.path.join(DIST, 'index.html')
URL = 'file://' + PAGE + '?test'

fails = []
def check(cond, msg):
    print(('PASS ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

if not os.path.isfile(PAGE):
    print('FAIL dist/index.html missing (run npm run build)')
    sys.exit(1)

def S(pg, expr):
    return pg.evaluate('() => window.__game.state.' + expr)

def G(pg, js):
    return pg.evaluate('() => { const g = window.__game, s = g.state; ' + js + ' }')

def monster_point(pg):
    # MONSTER_POS (360,168) in the 480x270 internal view, mapped to the canvas box
    b = pg.locator('canvas#view').bounding_box()
    return b['x'] + b['width'] * 360 / 480, b['y'] + b['height'] * 160 / 270

def canvas_click(pg):
    b = pg.locator('canvas#view').bounding_box()
    pg.mouse.click(b['x'] + b['width'] * 0.3, b['y'] + b['height'] * 0.5)

def wait_gacha_closed(pg, ms=8000):
    pg.wait_for_function('() => !window.__game.fx.gachaShown()', timeout=ms)

def parse_kr(t):
    # inverse of formatNum (floor to 0.1 of the unit): '6,500' -> 6500, '4.6만' -> 46000
    t = t.strip().replace(',', '')
    for u, v in (('해', 1e20), ('경', 1e16), ('조', 1e12), ('억', 1e8), ('만', 1e4)):
        if t.endswith(u): return float(t[:-1]) * v
    return float(t)

# ---- online ranking mock (Supabase REST). Nothing leaves the machine: every request to
# the Supabase host is answered here, and the test checks no other host is contacted.
SUPA = 'https://ezzrzmfpdhyjqtrdpapo.supabase.co'
SUPA_KEY = 'sb_publishable_rW82Db1Zht-zAQZ7i2nsNw_fukUWnO1'
CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Expose-Headers': 'Content-Range'}
RARS = ['common', 'uncommon', 'rare', 'epic', 'unique', 'legend', 'mythic']
CLEAR = [('genesis_blade', 'mythic', 30), ('dawn_holy', 'legend', 27), ('dragon_slayer', 'unique', 24), None, ('fist', None, 0),
         ('aegis_blade', 'epic', 22), ('clover_saber', 'rare', 21)]
def fake_rows(n=12):
    rows = []
    for i in range(n):
        r = {'nickname': f'대장장이{i + 1}', 'clear_seconds': 1500 + i * 400, 'destroys': i * 3, 'best_level': 30 - i % 7,
             'best_rarity': RARS[6 - i % 7], 'pulls': 40 + i * 9, 'created_at': '2026-12-03T00:00:00Z'}
        c = CLEAR[i % len(CLEAR)]
        if c is not None:  # row 3 (and every 7th after it) is a legacy row from before the clear_* columns
            r.update({'clear_weapon': c[0], 'clear_rarity': c[1], 'clear_level': c[2]})
        rows.append(r)
    rows[1]['nickname'] = '<img src=x onerror="window.__xss=1">'
    return rows
mock = {'get': 'rows', 'post': 201, 'rows': fake_rows(20), 'me_down': False}
posts = []
RB_ROWS = [{'nickname': f'환생자{i + 1}', 'best_stage': 140 - i * 6, 'rebirths': 3 + i, 'codex': 40 - i, 'created_at': '2026-12-04T00:00:00Z'} for i in range(8)]
RB_ROWS[2]['nickname'] = '<img src=x onerror="window.__xss2=1">'
rbmock = {'get': 'rows', 'rows': list(RB_ROWS)}
rbposts = []
rbrpc = []
RB_MISSING = json.dumps({'code': 'PGRST205', 'message': "Could not find the table 'public.rebirth_rankings' in the schema cache"})
def rb_route(route):
    req = route.request
    if rbmock['get'] == 'missing':
        if req.method == 'POST': rbposts.append(req.post_data_json)
        return route.fulfill(status=404, headers=CORS, content_type='application/json', body=RB_MISSING)
    if req.method == 'POST':
        rbposts.append(req.post_data_json)
        rbmock['rows'] = rbmock['rows'] + [dict(req.post_data_json, created_at='2026-12-04T01:00:00Z')]
        return route.fulfill(status=201, headers=CORS, body='')
    rows = sorted(rbmock['rows'], key=lambda r: (-r['best_stage'], r['rebirths']))
    return route.fulfill(status=200, headers=CORS, content_type='application/json', body=json.dumps(rows))
# ---- shared accounts mock (public.account_* RPCs, token = login session) ----
USERS = {'강화왕': 'secret1', '환생왕': 'right12', '시드': 'seedpw1'}
tokens = {'tok-seed': '시드'}  # token -> nickname (a deleted entry = an expired token)
acct = []  # (function, body) of every account_* call
def rpc_fail(route, err):
    return route.fulfill(status=400, headers=CORS, content_type='application/json', body=json.dumps({'code': 'P0001', 'message': err, 'details': None, 'hint': None}))
def acct_route(route, fn):
    b = route.request.post_data_json
    acct.append((fn, b))
    if fn == 'account_login':
        nick, pw = b['p_nickname'], b['p_password']
        if nick not in USERS: return rpc_fail(route, 'NO_ACCOUNT')
        if USERS[nick] != pw: return rpc_fail(route, 'WRONG_PASSWORD')
        tok = f'tok-{nick}-{len(acct)}'
        tokens[tok] = nick
        return route.fulfill(status=200, headers=CORS, content_type='application/json', body=json.dumps(tok))
    if fn == 'account_me':
        if mock['me_down']: return route.abort('internetdisconnected')
        if b['p_token'] not in tokens: return rpc_fail(route, 'BAD_TOKEN')
        return route.fulfill(status=200, headers=CORS, content_type='application/json', body=json.dumps(tokens[b['p_token']]))
    if fn == 'account_logout':
        tokens.pop(b['p_token'], None)
        return route.fulfill(status=204, headers=CORS, body='')
    return route.fulfill(status=404, headers=CORS, content_type='application/json', body=json.dumps({'code': 'PGRST202'}))
def fn_missing(route, name):
    return route.fulfill(status=404, headers=CORS, content_type='application/json', body=json.dumps({'code': 'PGRST202', 'message': f'Could not find the function public.{name}'}))
def rb_rpc_route(route):
    # public.submit_rebirth_rank (token version): nickname from the token, upsert by nickname, replaced only by a better record
    req = route.request
    b = req.post_data_json
    rbrpc.append({'body': b, 'headers': req.headers})
    if rbmock['get'] == 'missing':
        return fn_missing(route, 'submit_rebirth_rank')
    nick = tokens.get(b.get('p_token'))
    if not nick: return rpc_fail(route, 'BAD_TOKEN')
    rec = {'nickname': nick, 'best_stage': b['p_best_stage'], 'rebirths': b['p_rebirths'], 'codex': b['p_codex'], 'created_at': '2026-12-04T01:00:00Z'}
    old = [r for r in rbmock['rows'] if r['nickname'] == rec['nickname']]
    if not old:
        rbmock['rows'] = rbmock['rows'] + [rec]
    elif rec['best_stage'] > old[0]['best_stage'] or (rec['best_stage'] == old[0]['best_stage'] and rec['rebirths'] < old[0]['rebirths']):
        rbmock['rows'] = [rec if r['nickname'] == rec['nickname'] else r for r in rbmock['rows']]
    return route.fulfill(status=204, headers=CORS, body='')
def sp_rpc_route(route):
    # public.submit_speedrun_rank (token version): nickname from the token, then a plain insert
    req = route.request
    b = req.post_data_json
    posts.append({'body': b, 'headers': req.headers})
    if mock.get('fn_missing'):
        return fn_missing(route, 'submit_speedrun_rank')
    nick = tokens.get(b.get('p_token'))
    if not nick: return rpc_fail(route, 'BAD_TOKEN')
    if mock['post'] != 201:
        return route.fulfill(status=mock['post'], headers=CORS, content_type='application/json',
            body=json.dumps({'code': '23514', 'message': 'new row for relation "rankings" violates check constraint', 'details': None, 'hint': None}))
    rec = {k[2:]: v for k, v in b.items() if k != 'p_token'}
    rec['nickname'] = nick
    mock['rows'] = sorted(mock['rows'] + [dict(rec, created_at='2026-12-03T01:00:00Z')], key=lambda r: r['clear_seconds'])
    return route.fulfill(status=204, headers=CORS, body='')
def supa_route(route):
    req = route.request
    if req.method == 'OPTIONS':
        return route.fulfill(status=204, headers=CORS)
    if '/rest/v1/rpc/account_' in req.url:
        return acct_route(route, req.url.split('/rpc/')[1].split('?')[0])
    if '/rest/v1/rpc/submit_rebirth_rank' in req.url:
        return rb_rpc_route(route)
    if '/rest/v1/rpc/submit_speedrun_rank' in req.url:
        return sp_rpc_route(route)
    if '/rest/v1/rebirth_rankings' in req.url:
        return rb_route(route)
    if req.method == 'POST':
        posts.append({'body': req.post_data_json, 'headers': req.headers})
        if mock['post'] != 201:
            return route.fulfill(status=mock['post'], headers=CORS, content_type='application/json',
                body=json.dumps({'code': '23514', 'message': 'new row for relation "rankings" violates check constraint', 'details': None, 'hint': None}))
        mock['rows'] = sorted(mock['rows'] + [dict(req.post_data_json, created_at='2026-12-03T01:00:00Z')], key=lambda r: r['clear_seconds'])
        return route.fulfill(status=201, headers=CORS, body='')
    if mock['get'] == 'abort':
        return route.abort('internetdisconnected')
    if 'clear_seconds=lt.' in req.url:
        sec = int(req.url.split('clear_seconds=lt.')[1].split('&')[0])
        n = sum(1 for r in mock['rows'] if r['clear_seconds'] < sec)
        return route.fulfill(status=200, headers=dict(CORS, **{'Content-Range': f'0-0/{n}'}), content_type='application/json', body='[]')
    if mock['get'] == 'legacy':  # the table before the content2 SQL: no clear_* columns
        if 'clear_weapon' in req.url:
            return route.fulfill(status=400, headers=CORS, content_type='application/json',
                body=json.dumps({'code': '42703', 'message': 'column rankings.clear_weapon does not exist'}))
        rows = [{k: v for k, v in r.items() if not k.startswith('clear_') or k == 'clear_seconds'} for r in mock['rows']]
        return route.fulfill(status=200, headers=CORS, content_type='application/json', body=json.dumps(rows[:10]))
    rows = [] if mock['get'] == 'empty' else mock['rows']
    lim = int(req.url.split('limit=')[1].split('&')[0]) if 'limit=' in req.url else len(rows)
    return route.fulfill(status=200, headers=CORS, content_type='application/json', body=json.dumps(rows[:lim]))

def login(pg, nick, pw):
    # the login screen (src/login-ui.js): nickname, password, then the form's submit button
    pg.wait_for_selector('.lg-box', timeout=10000)
    ins = pg.locator('.lg-input')
    ins.nth(0).fill(nick); ins.nth(1).fill(pw)
    pg.click('.lg-btn')

def no_scroll(pg, w, h):
    d = pg.evaluate('() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight })')
    return d['sw'] <= w and d['sh'] <= h, d

with sync_playwright() as p:
    br = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True)
    ctx = br.new_context(viewport={'width': 1280, 'height': 800})
    ctx.route(SUPA + '/**', supa_route)
    pg = ctx.new_page()
    errs, requests = [], []
    # the browser logs the mocked ranking failures (offline, HTTP 400) as resource errors: expected
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' and not m.text.startswith('Failed to load resource') else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('request', lambda r: requests.append(r.url) if not r.url.startswith(('file:', 'data:', 'blob:')) else None)

    pg.goto(URL)

    # ---- login gate: the login screen comes before everything (no game, no mode select)
    pg.wait_for_selector('.lg-box', timeout=10000)
    check(pg.is_visible('.lg-wrap') and pg.inner_text('.lg-title') == '검 강화 대장간' and not pg.is_visible('#modeSelect')
          and pg.evaluate('() => !window.__game'), 'first visit: login screen, game not started')
    check(pg.is_hidden('#authBar'), 'login screen: no 로그아웃 bar yet')
    login(pg, '강화왕', 'nope123')
    pg.wait_for_function("() => /비밀번호가 달라요/.test(document.querySelector('.lg-err').textContent)", timeout=5000)
    check(pg.is_visible('.lg-box') and pg.evaluate('() => !window.__game'), 'wrong password: still on the login screen')
    pg.locator('.lg-input').nth(1).fill('secret1')
    pg.click('.lg-btn')
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg.wait_for_timeout(600)
    check(pg.locator('.lg-wrap').count() == 0 and pg.is_visible('#authBar') and pg.inner_text('#authBar') == '강화왕 · 로그아웃',
          f'logged in: top-right nickname + 로그아웃 ({pg.inner_text("#authBar")!r})')
    check(json.loads(pg.evaluate("() => localStorage.getItem('game.session')"))['nickname'] == '강화왕', 'session stored')

    # ---- first visit: the mode-select screen; nothing runs behind it
    check(pg.is_visible('#modeSelect') and pg.evaluate('window.__game.mode') is None, 'first visit: mode select shown, no mode yet')
    ms = pg.inner_text('#modeSelect')
    check('환생모드' in ms and '스피드런 모드' in ms and ms.count('새로 시작') == 2, f'mode select: both modes, both new ({ms[:60]!r})')
    check(S(pg, 'playTime') == 0, 'no play time while choosing a mode')
    check(not pg.is_visible('#modeClose'), 'first visit: no close button (a mode must be picked)')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'mode select: no scroll at 1280x800 ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-mode-select.png'))
    pg.click('#modeSpeedrun')
    pg.wait_for_timeout(200)
    check(not pg.is_visible('#modeSelect') and pg.evaluate('window.__game.mode') == 'speedrun', 'picked the speedrun mode')
    check(pg.evaluate("() => localStorage.getItem('swordforge.mode')") == 'speedrun', 'last mode remembered')
    check(pg.is_hidden('#tab_rebirth') and pg.is_hidden('#rbBar'), 'speedrun: no 환생 tab, no rebirth header row')
    check(pg.inner_text('h1 small') == 'SWORD · FORGE', 'speedrun: title unchanged')
    pg.evaluate('() => window.__game.reset()')
    pg.wait_for_timeout(400)

    # ---- start: bare hands, one free ticket, onboarding
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'no scroll at 1280x800 ({d})')
    hb = pg.evaluate('''() => { const t = document.querySelector('#top').getBoundingClientRect(), r = document.querySelector('#rankBtn').getBoundingClientRect(),
        s = document.querySelector('#settingsBtn').getBoundingClientRect(), h = document.querySelector('h1').getBoundingClientRect();
        return { top: t.right, set: s.right, rank: r.left, h1: h.right, rankTop: r.top, setTop: s.top }; }''')
    check(hb['set'] <= hb['top'] - 6 and hb['rank'] >= hb['h1'] and hb['rankTop'] == hb['setTop'], f'1280x800: 랭킹/소리/설정 fit in the header row ({hb})')
    cw = pg.evaluate("() => document.querySelector('#view').getBoundingClientRect().width")
    check(cw >= 960, f'canvas at 2x or more ({cw}px)')
    check(S(pg, 'inv.length') == 0 and S(pg, 'equip') is None and S(pg, 'tickets') == 1, 'start: no weapon, 1 ticket')
    check(pg.is_visible('#onboard') and '무료 뽑기권으로 첫 무기를 뽑아보세요!' in pg.inner_text('#onboard'), 'onboarding hint visible at start')
    check(pg.is_visible('#gacha') and pg.evaluate("() => document.querySelector('#pull1').classList.contains('glow')"), 'start: 뽑기 tab open, 1회 뽑기 glows')
    rates = pg.inner_text('#rateTable')
    names = ['커먼', '언커먼', '레어', '에픽', '유니크', '레전드', '미스틱']
    check(all(n in rates for n in names), f'probability table lists all 7 rarities ({rates!r})')
    check('10장 → 11개' in pg.inner_text('#pull10'), '10연차 button says 10장 → 11개')
    pg.screenshot(path=os.path.join(DIST, 'shot-start.png'))
    pg.click('#tab_enhance')
    check('맨손이에요' in pg.inner_text('#bareNote') and pg.is_disabled('#enhanceBtn'), 'bare hands: enhance tab explains, button off')
    pg.click('#tab_gacha')

    # ---- first pull -> equipped
    pg.click('#pull1')
    pg.wait_for_timeout(100)
    check(S(pg, 'tickets') == 0 and S(pg, 'inv.length') == 1, 'first pull uses the ticket and adds a weapon')
    check(S(pg, 'equip') == S(pg, 'inv[0].uid'), 'first weapon is equipped')
    check(pg.evaluate('() => window.__game.fx.gachaShown()'), 'gacha opening shown')
    wait_gacha_closed(pg)
    pg.wait_for_timeout(200)
    check(pg.is_visible('#enhance') and not pg.is_visible('#onboard'), 'after the first pull: enhance tab, no onboarding')

    # ---- hunting and enhancing with the weapon
    x, y = monster_point(pg)
    for _ in range(30):
        pg.mouse.click(x, y)
        pg.wait_for_timeout(25)
    gold = S(pg, 'gold')
    check(gold > 0, f'30 monster clicks give gold ({gold})')

    # ---- anti-autoclicker: at most 18 attack clicks per second; script clicks never attack
    pg.evaluate('() => { const s = window.__game.state; s.autoLv = 0; s.monster = { hp: 1e300, maxHp: 1e300, isBoss: false, timer: 0 }; }')
    pg.wait_for_timeout(4100)  # past the hint throttle of the clicks above
    c0 = pg.evaluate('window.__game.attackClicks'); hp0 = S(pg, 'monster.hp')
    t0 = pg.evaluate('performance.now()')
    for _ in range(40):
        pg.mouse.click(x, y)
    dt = pg.evaluate('performance.now()') - t0
    hits = pg.evaluate('window.__game.attackClicks') - c0
    check(dt < 1000 and 1 <= hits <= 18, f'40 rapid clicks in {dt:.0f} ms: {hits} hits (<= 18)')
    tx = pg.evaluate("() => window.__game.fx.textsSnapshot().map(t => t.text)")
    check(any('클릭이 너무 빨라요' in t for t in tx), 'too-fast clicks: hint shown')
    pg.wait_for_timeout(1100)
    c1 = pg.evaluate('window.__game.attackClicks'); hp1 = S(pg, 'monster.hp')
    pg.evaluate('''([x, y]) => { const v = document.querySelector('#view');
        for (let i = 0; i < 5; i++) v.dispatchEvent(new PointerEvent('pointerdown', { clientX: x, clientY: y, button: 0, bubbles: true })); }''', [x, y])
    check(pg.evaluate('window.__game.attackClicks') == c1 and S(pg, 'monster.hp') == hp1, 'script-dispatched clicks do not attack')
    # ---- Space attacks like a click (same budget); holding it is one attack
    pg.wait_for_timeout(1100)
    pg.evaluate('() => document.activeElement && document.activeElement.blur()')
    c2 = pg.evaluate('window.__game.attackClicks')
    sy0 = pg.evaluate('scrollY')
    pg.keyboard.press('Space')
    check(pg.evaluate('window.__game.attackClicks') == c2 + 1 and pg.evaluate('scrollY') == sy0, 'Space attacks once (no page scroll)')
    pg.wait_for_timeout(150)
    pg.keyboard.down('Space'); pg.keyboard.down('Space'); pg.keyboard.down('Space'); pg.keyboard.up('Space')  # 2 repeats
    check(pg.evaluate('window.__game.attackClicks') == c2 + 2, f'held Space (key repeat) attacks once ({pg.evaluate("window.__game.attackClicks") - c2 - 1})')
    pg.wait_for_timeout(1100)
    c3 = pg.evaluate('window.__game.attackClicks')
    for _ in range(12): pg.mouse.click(x, y)
    for _ in range(12): pg.keyboard.press('Space')
    check(pg.evaluate('window.__game.attackClicks') - c3 == 18, f'clicks + Space share 18 per second ({pg.evaluate("window.__game.attackClicks") - c3})')
    pg.focus('#enhanceBtn')
    e0 = S(pg, 'stats.enhances')
    pg.wait_for_timeout(1100)
    pg.keyboard.press('Space')
    check(S(pg, 'stats.enhances') == e0, 'Space attacks instead of pressing the focused button')
    pg.evaluate('() => { const s = window.__game.state; s.monster = null; }')

    pg.evaluate('() => { window.__game.state.gold = 1e9; window.__game.state.protect = 99; }')
    n0 = S(pg, 'stats.enhances')
    for _ in range(10):
        pg.click('#enhanceBtn')
        pg.wait_for_timeout(40)
    check(S(pg, 'stats.enhances') == n0 + 10, f'10 clicks = 10 attempts ({S(pg, "stats.enhances") - n0})')
    check('%' in pg.inner_text('#oddsSuccess'), 'success odds shown')
    check('%' in pg.inner_text('#eqTraits'), f'enhance tab shows the weapon trait ({pg.inner_text("#eqTraits")!r})')

    pg.evaluate('() => { window.__game.state.protect = 0; }')
    pg.click('#autoBtn')
    check(S(pg, 'autoLv') == 1, 'auto attack purchase')
    pg.evaluate('() => { window.__game.state.shards = 100; }')
    pg.click('#tab_shop')
    pg.click('[data-shop="protect"]')
    check(S(pg, 'protect') == 1, 'shop: protect ticket bought')
    pg.click('#tab_enhance')
    pg.evaluate('() => { const s = window.__game.state; s.inv[0].lv = 9; s.stage = 4; s.maxStage = 6; s.monster = null; }')
    for _ in range(12):
        pg.mouse.click(x, y); pg.wait_for_timeout(60)
    pg.screenshot(path=os.path.join(DIST, 'shot.png'))

    # ---- buy 10 tickets with gold, 10-pull -> 11 more weapons
    pg.evaluate('() => { window.__game.state.gold = 1e12; }')
    pg.click('#tab_gacha')
    pg.wait_for_timeout(100)
    note0 = pg.inner_text('#priceNote')
    p0 = pg.inner_text('#nextPrice')
    check(pg.is_visible('#priceNote') and '살 때마다 가격이 올라요' in note0 and p0 == pg.inner_text('#buy1Cost'),
          f'price line under the buy buttons shows the next single price ({note0!r}, buy1 {pg.inner_text("#buy1Cost")})')
    check(S(pg, 'ticketsBought') == 0, 'free ticket does not count as bought')
    pg.click('#buy10')
    check(S(pg, 'tickets') == 10, f'10 tickets bought ({S(pg, "tickets")})')
    pg.wait_for_timeout(100)
    p1 = pg.inner_text('#nextPrice')
    check(S(pg, 'ticketsBought') == 10 and parse_kr(p1) > parse_kr(p0), f'buying raises the next price ({p0} -> {p1})')
    g0 = S(pg, 'gold'); t0 = S(pg, 'tickets')
    pg.click('#buy1')
    paid = g0 - S(pg, 'gold'); shown = parse_kr(p1)
    check(S(pg, 'tickets') == t0 + 1 and shown <= paid < shown * 1.1 + 1, f'single charged the shown price ({p1} vs {paid})')
    pg.wait_for_timeout(100)
    check(parse_kr(pg.inner_text('#nextPrice')) > shown, f'next price rises again ({pg.inner_text("#nextPrice")})')
    pg.evaluate('() => { window.__game.state.tickets = 10; }')
    inv0 = S(pg, 'inv.length')
    pg.click('#pull10')
    pg.wait_for_timeout(1700)
    check(S(pg, 'inv.length') == inv0 + 11 and S(pg, 'tickets') == 0, f'10연차 gives 11 weapons ({inv0} -> {S(pg, "inv.length")})')
    pg.screenshot(path=os.path.join(DIST, 'shot-gacha.png'))
    check(pg.is_disabled('#pull1') and pg.is_disabled('#buy1') and pg.is_disabled('#buy10'), 'pull/buy buttons off during the opening')
    canvas_click(pg)  # skip
    pg.wait_for_timeout(100)
    check(not pg.evaluate('() => window.__game.fx.gachaActive()'), 'canvas click skips the animation')
    canvas_click(pg)  # close the result
    pg.wait_for_timeout(100)
    check(not pg.evaluate('() => window.__game.fx.gachaShown()'), 'second canvas click closes the result')

    # ---- mashing 1회 뽑기 spends exactly one ticket
    pg.evaluate('() => { window.__game.state.tickets = 10; }')
    pg.wait_for_timeout(50)
    for _ in range(10):
        pg.click('#pull1', force=True, no_wait_after=True)
    check(S(pg, 'tickets') == 9, f'10 fast clicks on 1회 뽑기 spend 1 ticket ({S(pg, "tickets")} left)')
    wait_gacha_closed(pg)
    # full inventory: 10-pull refused with a hint
    free = 20 - S(pg, 'inv.length')
    check(pg.is_disabled('#pull10') and '11칸' in pg.inner_text('#pull10'), f'not enough room for 10연차 is explained (free {free}: {pg.inner_text("#pull10")!r})')

    # ---- inventory: sell, confirm, equipped, traits, sort, batch sell
    pg.evaluate('''() => { const s = window.__game.state;
        s.inv = s.inv.filter((it) => it.uid === s.equip);
        for (const [id, lv] of [['rusty_sword', 0], ['old_dagger', 2], ['wind_knife', 4], ['iron_sword', 5], ['frost_sword', 0], ['silver_sword', 12], ['midas_blade', 3]])
          s.inv.push({ uid: s.nextUid++, id, lv }); }''')
    pg.click('#tab_inv')
    pg.wait_for_timeout(100)
    check(pg.locator('#invGrid .cell[data-uid]').count() == 8, 'inventory grid shows every weapon')
    uid = G(pg, "return s.inv.find((it) => it.id === 'rusty_sword' && it.uid !== s.equip).uid;")
    pg.click(f'.cell[data-uid="{uid}"]')
    det = pg.inner_text('#detTraits')
    check('골드 획득 +15%' in det, f'trait text in inventory detail ({det!r})')
    g0 = S(pg, 'gold')
    pg.click('#sellBtn')
    check(S(pg, 'gold') > g0 and not G(pg, f'return s.inv.some((it) => it.uid === {uid});'), 'selling a spare weapon gives gold')
    uid = G(pg, "return s.inv.find((it) => it.id === 'frost_sword' && it.uid !== s.equip).uid;")
    pg.click(f'.cell[data-uid="{uid}"]')
    pg.click('#sellBtn')
    check(G(pg, f'return s.inv.some((it) => it.uid === {uid});') and '정말' in pg.inner_text('#sellBtn'), 'epic sale asks first (정말 팔까요?)')
    pg.click('#sellBtn')
    check(not G(pg, f'return s.inv.some((it) => it.uid === {uid});'), 'second click sells the epic')
    eq = S(pg, 'equip')
    pg.click(f'.cell[data-uid="{eq}"]')
    check(pg.is_disabled('#sellBtn') and '장착 중' in pg.inner_text('#equipBtn'), 'equipped weapon cannot be sold')
    pg.click('#sortSeg button[data-sort="lv"]')
    first = pg.evaluate("() => +document.querySelector('#invGrid .cell[data-uid]').dataset.uid")
    check(first == G(pg, 'return s.inv.reduce((b, it) => it.lv > b.lv ? it : b).uid;'), 'sort 강화순 puts the highest level first')
    pg.click('#sortSeg button[data-sort="rarity"]')
    first = pg.evaluate("() => +document.querySelector('#invGrid .cell[data-uid]').dataset.uid")
    check(first == G(pg, "return s.inv.find((it) => it.id === 'midas_blade').uid;"), 'sort 등급순 puts the rarest first')
    uid = G(pg, "return s.inv.find((it) => it.id === 'midas_blade').uid;")
    pg.click(f'.cell[data-uid="{uid}"]')
    pg.click('#equipBtn')
    check(S(pg, 'equip') == uid, 'equip from inventory')
    added = pg.evaluate('''() => { const s = window.__game.state, out = [];
        for (const [id, lv] of [['rusty_sword', 0], ['wood_club', 1], ['hunter_axe', 3], ['copper_pick', 4], ['old_dagger', 5]]) {
          const it = { uid: s.nextUid++, id, lv }; s.inv.push(it); out.push(it.uid); }
        return out; }''')
    pg.wait_for_timeout(100)
    n_inv = S(pg, 'inv.length')
    pg.click('#batchSell')
    check(S(pg, 'inv.length') == n_inv and '정말' in pg.inner_text('#batchSell'), 'batch sell asks first')
    g0 = S(pg, 'gold')
    pg.click('#batchSell')
    left = G(pg, "return s.inv.map((it) => it.uid);")
    expect = G(pg, "return s.inv.filter((it) => it.uid === s.equip || it.lv > 4 || !['rusty_sword','old_dagger','wood_club','copper_pick','iron_sword','steel_sword','hunter_axe','wind_knife'].includes(it.id)).length;")
    check(S(pg, 'gold') > g0 and not any(u in left for u in added[:4]) and added[4] in left and S(pg, 'equip') == uid and len(left) == expect,
          f'batch sell sold only unequipped common/uncommon +0~4 ({len(left)} left)')
    pg.screenshot(path=os.path.join(DIST, 'shot-inventory.png'))
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'no scroll at 1280x800 on the inventory tab ({d})')

    # ---- 도감 tab: progress, sets, found / unknown cards, NEW marks
    tabs_fit = pg.evaluate("() => [...document.querySelectorAll('#tabs .tab')].every((t) => t.scrollWidth <= t.clientWidth + 1) && document.querySelector('#tabs').scrollWidth <= document.querySelector('#tabs').clientWidth")
    check(tabs_fit and pg.locator('#tabs .tab:visible').count() == 5, '1280x800: 5 tabs fit (강화/뽑기/보관함/도감/상점)')
    pg.evaluate('''() => { const s = window.__game.state;
        for (const id of ['kitchen_knife', 'stone_hammer', 'bronze_mace', 'twin_daggers', 'clover_saber', 'aegis_blade', 'blood_katana', 'titan_maul'])
          if (!s.codex[id]) s.codex[id] = { found: true, best: 0 };
        s.codex.titan_maul.best = 27; s.codex.blood_katana.best = 12; }''')
    found0 = G(pg, 'return Object.keys(s.codex).length;')
    pg.click('#tab_codex'); pg.click('#tab_inv')  # earlier pulls' NEW marks are seen
    pg.evaluate("() => window.__game.forcePull(['genesis_blade'])")
    pg.wait_for_timeout(500)
    canvas_click(pg); pg.wait_for_timeout(150); canvas_click(pg); wait_gacha_closed(pg)
    pg.wait_for_timeout(150)
    bn = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner' || t.slot === 'bannerSub').map(t => t.text)")
    check('도감 등록!' in bn and '공격력 +1%' in bn, f'codex discovery banner after the reveal ({bn})')
    check(pg.inner_text('#badge_codex') == '+1' and pg.is_visible('#badge_codex'), f'도감 tab badge counts the new entry ({pg.inner_text("#badge_codex")!r})')
    pg.click('#tab_codex')
    pg.wait_for_timeout(150)
    nfound = G(pg, 'return Object.keys(s.codex).length;')
    check(pg.inner_text('#cxFound') == str(nfound) and nfound == found0 + 1 and pg.inner_text('#cxTotal') == '42', f'codex header: found {pg.inner_text("#cxFound")}/42')
    check(pg.locator('#cxList .cxGrp').count() == 7 and pg.locator('#cxList .cx').count() == 42, 'codex lists 42 weapons in 7 rarity groups')
    check(pg.locator('#cxList .cx.off').count() == 42 - nfound and pg.locator('#cxList .cx.off .nm').first.inner_text() == '???', 'undiscovered weapons: silhouette + ???')
    tm = pg.locator('#cxList .cx[data-cx="titan_maul"]')
    check('+27' in tm.inner_text() and '거인의 철퇴' in tm.inner_text() and '공격 +40%' in tm.inner_text() and tm.locator('.pip.on').count() == 2,
          f'found card: name, trait, best +lv, 2 of 3 milestone pips ({tm.inner_text()!r})')
    check(pg.locator('#cxList .cx[data-cx="genesis_blade"] .nw').count() == 1, 'just-found weapon marked NEW in the codex')
    atk = pg.inner_text('#cxAtk')
    check(atk.startswith('+') and atk.endswith('%'), f'codex attack bonus shown ({atk})')
    check('세트 완성' in pg.inner_text('#cxNote') and pg.locator('#cxSets .cxSet').count() == 7, f'set progress shown ({pg.inner_text("#cxNote")!r})')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'no page scroll at 1280x800 on the codex tab ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-codex.png'))
    pg.click('#tab_enhance')
    check(not pg.is_visible('#badge_codex'), 'leaving the codex clears its badge')

    # ---- persistence across reload (inventory kept)
    snap = G(pg, 'return JSON.stringify({ inv: s.inv, equip: s.equip, n: s.stats.enhances, auto: s.autoLv });')
    pg.reload()
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    snap2 = G(pg, 'return JSON.stringify({ inv: s.inv, equip: s.equip, n: s.stats.enhances, auto: s.autoLv });')
    check(snap == snap2, f'inventory survives reload')

    # ---- hidden tab: loop stops, no catch-up on return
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

    # ---- stage select
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 5; s.stage = 3; s.monster = null; }')
    pg.wait_for_timeout(100)
    pg.click('#stageNext')
    check(S(pg, 'stage') == 4, 'stage ▶')
    pg.click('#stagePrev'); pg.click('#stagePrev')
    check(S(pg, 'stage') == 2, 'stage ◀')
    check(not pg.is_visible('#saveWarn'), 'no save warning when storage works')

    # ---- 추천 button
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 30; s.stage = 30; s.inv.find((it) => it.uid === s.equip).lv = 25; s.monster = null; }')
    pg.wait_for_timeout(100)
    check(pg.is_disabled('#stageRec'), '추천 disabled when already on the recommended stage')
    pg.evaluate('() => { const s = window.__game.state; s.inv.find((it) => it.uid === s.equip).lv = 6; }')
    pg.wait_for_timeout(100)
    check('너무 강해요' in pg.inner_text('#stageSub'), f'too-strong hint shown ({pg.inner_text("#stageSub")})')
    pg.click('#stageRec')
    st = S(pg, 'stage')
    check(1 <= st < 30, f'추천 moves down to a farmable stage ({st})')

    # ---- auto-advance OFF keeps the stage
    pg.evaluate('() => { const s = window.__game.state; s.inv.find((it) => it.uid === s.equip).lv = 0; s.autoLv = 0; }')
    pg.click('#advBtn')
    check(S(pg, 'autoAdvance') is False and 'OFF' in pg.inner_text('#advBtn'), 'auto-advance toggles OFF')
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 5; s.stage = 5; s.kills = 9; s.monster = null; }')
    pg.wait_for_timeout(150)
    pg.evaluate('() => { window.__game.state.monster.hp = 1; }')
    xx, yy = monster_point(pg)
    pg.mouse.click(xx, yy)
    pg.wait_for_timeout(150)
    check(S(pg, 'stage') == 5 and S(pg, 'kills') == 10, f'auto-advance OFF: stays on the stage ({S(pg, "stage")}, {S(pg, "kills")} kills)')
    pg.click('#advBtn')
    check(S(pg, 'autoAdvance') is True, 'auto-advance back ON')

    # ---- boss: no auto spawn, 보스 도전 button, first-clear ticket banner
    # (perm.atk: the stage-10 normals must not read as 너무 강해요 for the label check)
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 10; s.stage = 10; s.kills = 10; s.monster = null; s.tickets = 0; window.__atk0 = s.perm.atk; s.perm.atk = 100; }')
    pg.wait_for_timeout(600)
    check(S(pg, 'monster.isBoss') is False, 'boss stage after 10 kills: no boss spawns by itself')
    check(not pg.is_disabled('#bossBtn') and pg.evaluate("() => document.querySelector('#bossBtn').classList.contains('ready')")
          and '보스 도전 가능' in pg.inner_text('#stageSub'), '보스 도전 lights up when ready')
    pg.evaluate('() => { window.__game.state.perm.atk = window.__atk0; }')
    pg.click('#bossBtn')
    pg.wait_for_timeout(100)
    check(S(pg, 'monster.isBoss') is True and pg.is_visible('#retreatBtn') and pg.is_disabled('#stagePrev'), '보스 도전 starts the fight')
    pg.wait_for_timeout(1700)
    pg.evaluate('() => { const s = window.__game.state; s.monster.hp = 1; }')
    pg.mouse.click(xx, yy)
    pg.wait_for_timeout(400)
    b1 = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner' || t.slot === 'bannerSub').map(t => t.text)")
    pg.wait_for_timeout(1000)
    b2 = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner').map(t => t.text)")
    check(b1 == ['보스 격파!', '뽑기권 +1 · 방지권 +2'] and b2 == ['스테이지 11'], f'banner order boss kill (+ticket, +protect) -> stage ({b1} then {b2})')
    check(S(pg, 'tickets') == 1, 'first clear gives a ticket')

    # boss kill advances even with auto-advance OFF (R6)
    pg.click('#advBtn')
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 20; s.stage = 20; s.kills = 10; s.monster = null; }')
    pg.wait_for_timeout(150)
    pg.click('#bossBtn')
    pg.wait_for_timeout(100)
    pg.evaluate('() => { window.__game.state.monster.hp = 1; }')
    pg.mouse.click(xx, yy)
    pg.wait_for_timeout(150)
    check(S(pg, 'stage') == 21, f'boss kill advances with auto-advance OFF ({S(pg, "stage")})')
    pg.click('#advBtn')
    pg.wait_for_timeout(1300)  # let the 보스 격파 / 스테이지 banners pass

    # boss timeout banner + hint
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 30; s.stage = 30; s.kills = 10; s.monster = null; }')
    pg.wait_for_timeout(150)
    pg.click('#bossBtn')
    pg.wait_for_timeout(100)
    pg.evaluate('() => { window.__game.state.monster.timer = 0.05; }')
    pg.wait_for_timeout(300)
    subs = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'banner' || t.slot === 'bannerSub').map(t => t.text)")
    check('시간 초과!' in subs and '무기를 강화하고 다시 도전하세요' in subs, f'timeout banner with hint ({subs})')
    check('다시 도전' in pg.inner_text('#enhMsg'), 'timeout hint in message')
    check(S(pg, 'monster') is None or S(pg, 'monster.isBoss') is False, 'boss gone after timeout')

    # retreat
    pg.click('#bossBtn')
    pg.wait_for_timeout(100)
    pg.click('#retreatBtn')
    pg.wait_for_timeout(100)
    check(not pg.is_visible('#retreatBtn') and pg.is_visible('#bossBtn'), 'retreat ends the boss fight')

    # ---- destroy: message, next weapon equipped, 추천 hint
    def force_destroy(lv=20):
        for _ in range(300):
            pg.evaluate(f'() => {{ const s = window.__game.state; const it = s.inv.find((x) => x.uid === s.equip); if (it) it.lv = {lv}; s.protect = 0; s.gold = 1e30; }}')
            d0 = S(pg, 'stats.destroys')
            pg.click('#enhanceBtn')
            if S(pg, 'stats.destroys') > d0:
                return True
        return False
    pg.evaluate('() => { const s = window.__game.state; s.maxStage = 35; s.stage = 35; s.kills = 0; s.monster = null; }')
    n_inv = S(pg, 'inv.length')
    check(force_destroy(), 'forced a destroy')
    pg.wait_for_timeout(500)
    msg = pg.inner_text('#enhMsg')
    check('파괴됐어요' in msg and '파편 +' in msg and '보관함에서 무기를 장착하세요' in msg and '추천 스테이지' in msg, f'destroy message: shards, equip from the 보관함, 추천 ({msg!r})')
    check(S(pg, 'inv.length') == n_inv - 1 and S(pg, 'equip') is None, 'destroyed weapon removed, nothing auto-equipped')
    check(pg.inner_text('#badge_inv') == '장착' and pg.evaluate("() => document.querySelector('#tab_inv').classList.contains('glow')"), '보관함 tab badge + glow: equip a weapon')
    check('보관함에서 무기를 장착하세요' in pg.inner_text('#bareNote') and '보관함' in pg.inner_text('#goGacha'), f'enhance tab points to the 보관함 ({pg.inner_text("#bareNote")!r})')
    check(pg.evaluate("() => document.querySelector('#stageRec').classList.contains('hint')") and not pg.is_disabled('#stageRec'),
          '추천 button highlighted after destroy')
    pg.screenshot(path=os.path.join(DIST, 'shot-destroy.png'))
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'no scroll at 1280x800 with destroy hint ({d})')
    pg.click('#goGacha')
    check(pg.is_visible('#inv'), '보관함 ▶ opens the inventory')
    pg.locator('#invGrid .cell[data-uid]').first.click()
    pg.click('#equipBtn')
    check(S(pg, 'equip') is not None, 'equipped again from the 보관함')
    pg.reload()
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    check(not pg.is_visible('#modeSelect') and pg.evaluate('window.__game.mode') == 'speedrun', 'reload: the remembered mode, no mode select')
    pg.click('#tab_enhance')
    # last weapon destroyed -> bare hands hint
    pg.evaluate('() => { const s = window.__game.state; s.inv = s.inv.filter((it) => it.uid === s.equip); }')
    check(force_destroy(), 'forced a destroy of the last weapon')
    msg = pg.inner_text('#enhMsg')
    check('맨손이에요 — 뽑기권을 사서 무기를 뽑으세요' in msg and '추천 스테이지' in msg and S(pg, 'equip') is None, f'bare hands after the last destroy ({msg!r})')
    check(pg.evaluate("() => document.querySelector('#tab_gacha').classList.contains('glow')"), '뽑기 tab glows when bare-handed')
    pg.click('#stageRec')
    check(S(pg, 'stage') < 35, f'추천 after destroy ({S(pg, "stage")})')

    # ---- legend / mythic reveals (test hook) without errors
    e0 = len(errs)
    pg.evaluate("() => window.__game.forcePull(['dawn_holy'])")
    pg.wait_for_timeout(2300)
    check(S(pg, 'equip') is not None, 'forced legend pull equips it')
    canvas_click(pg); wait_gacha_closed(pg)
    pg.evaluate("() => window.__game.forcePull(['void_reaper'])")
    pg.wait_for_timeout(1200)
    canvas_click(pg); canvas_click(pg); wait_gacha_closed(pg)
    pg.evaluate("() => { const s = window.__game.state; s.inv = s.inv.filter((it) => it.uid === s.equip); }")
    pg.click('#soundBtn')  # sound on: the reveal sounds run too
    pg.evaluate("() => window.__game.forcePull(['rusty_sword','iron_sword','eternity_lance','old_dagger','midas_blade','wood_club','frost_sword','copper_pick','wind_knife','crystal_scythe','golddragon_fang'])")
    pg.wait_for_timeout(3000)
    pg.screenshot(path=os.path.join(DIST, 'shot-mythic.png'))
    wait_gacha_closed(pg, 12000)
    pg.click('#soundBtn')
    check(len(errs) == e0, f'legend/mythic reveals: no page errors ({errs[e0:e0 + 3]})')

    # ---- forced success at high level -> screenshot
    pg.evaluate('''() => { const s = window.__game.state; const it = s.inv.find((x) => x.id === 'golddragon_fang'); s.equip = it.uid;
        s.stage = 9; s.maxStage = 12; s.bestLv = 15; s.gold = 1e15; s.protect = 3; s.monster = null; }''')
    ok = False
    for _ in range(40):
        pg.evaluate('() => { const s = window.__game.state; s.inv.find((x) => x.uid === s.equip).lv = 15; s.protect = 3; }')
        pg.click('#enhanceBtn')
        if G(pg, 'return s.inv.find((x) => x.uid === s.equip).lv;') > 15:
            ok = True; break
        pg.wait_for_timeout(1300)
    check(ok, 'got a +16 success for the screenshot')
    pg.wait_for_timeout(180)
    pg.screenshot(path=os.path.join(DIST, 'shot-enhance.png'))

    # ---- +30: maximal aura, protect tickets shown as a count, milestone reward banner
    pg.evaluate('''() => { const s = window.__game.state; s.protect = 12; s.gold = 1e30; s.bestLv = 29;
        const it = s.inv.find((x) => x.uid === s.equip); it.lv = 29; s.codex[it.id] = { found: true, best: 25 }; }''')
    ok = False
    for _ in range(60):
        pg.evaluate('() => { const s = window.__game.state; s.inv.find((x) => x.uid === s.equip).lv = 29; s.protect = Math.max(s.protect, 12); }')
        pg.click('#enhanceBtn')
        if G(pg, 'return s.inv.find((x) => x.uid === s.equip).lv;') == 30:
            ok = True; break
        pg.wait_for_timeout(1300)
    check(ok, 'reached +30')
    pg.wait_for_timeout(250)
    pt = pg.inner_text('#protectIcons')
    check(f"×{S(pg, 'protect')}" in pt and pg.locator('#protectIcons svg').count() == 1, f'protect tickets: one icon and the count ({pt!r})')
    tx = pg.evaluate("() => window.__game.fx.textsSnapshot().map(t => t.text)")
    check(any('+30 달성 보상' in t for t in tx) and S(pg, 'codex.golddragon_fang.best') == 30, f'+30 codex milestone celebrated ({[t for t in tx if "달성" in t]})')
    check('최대 강화' in pg.inner_text('#enhanceBtn'), '+30 is the max: button says 최대 강화')
    pg.wait_for_timeout(1500)
    pg.screenshot(path=os.path.join(DIST, 'shot-enhance30.png'))
    pg.evaluate('() => { const s = window.__game.state; s.inv.find((x) => x.uid === s.equip).lv = 16; s.protect = 3; }')

    # ---- protect toggle: visible, unchecking persists after reload
    check(pg.is_visible('#useProtect') and '파괴 방지권 사용' in pg.inner_text('#useProtectLbl'), 'protect toggle visible')
    check(pg.is_checked('#useProtect'), 'protect toggle default checked')
    pg.click('#useProtect')
    pg.wait_for_timeout(100)
    check(G(pg, 'return s.useProtect;') is False, 'unchecking sets useProtect false')
    check(pg.is_visible('#protectWarn') and '방지권을 쓰지 않아요' in pg.inner_text('#protectWarn'), 'warning shown when unchecked with odds destroy>0 and tickets')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'enhance panel with warning: no scroll ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-protect-off.png'))
    pg.evaluate('() => window.__game.save()')
    pg.reload()
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg.wait_for_timeout(300)
    check(not pg.is_checked('#useProtect'), 'unchecked toggle persists after reload')
    pg.click('#useProtect')
    pg.wait_for_timeout(100)

    # ---- gold shop (상점 탭): visible, buying spends gold and raises the level
    pg.click('#tab_shop')
    pg.wait_for_timeout(150)
    check(pg.is_visible('#goldShopList') and pg.locator('#goldShopList .item').count() == 4 and '골드 강화' in pg.inner_text('#shop'),
          'gold shop visible on the 상점 tab')
    pg.evaluate('() => { const s = window.__game.state; s.gold = 0; s.goldShop = { hand: 0, pouch: 0, merchant: 0, charm: 0 }; }')
    pg.wait_for_timeout(120)
    check(pg.is_disabled('#gshop_hand') and pg.is_disabled('#gshop_pouch'), 'gold shop buttons disabled without gold')
    pg.evaluate('() => { window.__game.state.gold = 1e7; }')
    pg.wait_for_timeout(120)
    g0 = S(pg, 'gold')
    pg.click('#gshop_hand')
    pg.wait_for_timeout(120)
    check(S(pg, 'goldShop.hand') == 1 and S(pg, 'gold') < g0, f'buying 부자의 손길 spends gold and raises the level ({S(pg, "goldShop.hand")}, {g0} -> {S(pg, "gold")})')
    check('Lv 1' in pg.inner_text('#gshoplv_hand') and '→' in pg.inner_text('#gshopeff_hand'),
          f'gold shop row shows level and effect now -> next ({pg.inner_text("#gshoplv_hand")} / {pg.inner_text("#gshopeff_hand")})')
    pg.click('#gshop_pouch'); pg.click('#gshop_merchant')
    pg.wait_for_timeout(120)
    check(S(pg, 'goldShop.pouch') == 1 and S(pg, 'goldShop.merchant') == 1, 'buying 행운의 주머니 / 상인의 인맥 works')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'no scroll at 1280x800 on the shop tab ({d})')
    # 미스틱 부적: dear; each level +0.005%p mythic; at 13/13 the button says 최대 and the rate table shows 0.1%
    check('0.035%' in pg.inner_text('#gshopeff_charm') and '0.04%' in pg.inner_text('#gshopeff_charm') and pg.is_disabled('#gshop_charm'),
          f'미스틱 부적 row: now -> next, too dear ({pg.inner_text("#gshopeff_charm")!r})')
    pg.evaluate('() => { window.__game.state.gold = 1e30; }')
    pg.wait_for_timeout(120)
    pg.click('#gshop_charm')
    pg.wait_for_timeout(120)
    check(S(pg, 'goldShop.charm') == 1, '미스틱 부적 bought')
    pg.evaluate('() => { const s = window.__game.state; s.goldShop.charm = 12; }')
    pg.wait_for_timeout(120)
    pg.click('#gshop_charm')
    pg.wait_for_timeout(150)
    crow = pg.locator('#gshop_charm').locator('xpath=..').inner_text()
    check(S(pg, 'goldShop.charm') == 13 and '최대' in pg.inner_text('#gshop_charm') and pg.is_disabled('#gshop_charm') and '13/13' in crow and '0.1%' in crow,
          f'미스틱 부적 at 13/13: 최대, not sold ({crow!r})')
    rt = pg.inner_text('#rateTable')
    check('0.1%' in rt and '0.035%' not in rt and '62.000%' not in rt and '62%' in rt, f'rate table follows the 미스틱 부적 ({rt!r})')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'no scroll at 1280x800 on the shop tab with 4 gold items ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-shop.png'))
    pg.evaluate('() => { const s = window.__game.state; s.goldShop.charm = 0; s.gold = 1e7; }')
    pg.wait_for_timeout(120)
    # jackpot: forced through the real kill logic -> "대박!" float text
    r = pg.evaluate('() => window.__game.forceJackpot()')
    pg.wait_for_timeout(120)
    jt = pg.evaluate("() => window.__game.fx.textsSnapshot().filter(t => t.slot === 'jackpot').map(t => t.text)")
    check(bool(r) and r['jackpot'] is True and any(t.startswith('대박! +') for t in jt), f'jackpot float text appears ({r}, {jt})')
    pg.wait_for_timeout(250)
    pg.screenshot(path=os.path.join(DIST, 'shot-jackpot.png'))
    pg.click('#tab_enhance')

    # ---- online ranking modal (mocked server)
    check(all('/rpc/account_' in u for u in requests), f'no ranking request before the ranking is opened, only the login ({requests[:4]})')
    pg.click('#rankBtn')
    pg.wait_for_selector('#rankRows tr', timeout=5000)
    nrows = pg.locator('#rankRows tr').count()
    check(nrows == 20, f'ranking modal lists the server rows ({nrows})')
    first = pg.locator('#rankRows tr').first.inner_text()
    check('대장장이1' in first and '0:25:00' in first and '+30' in first and '미스틱' in first and '창세의 검' in first, f'ranking row: name, h:mm:ss, +N, rarity, clear weapon ({first!r})')
    hdr = pg.inner_text('#rankTable thead')
    check(all(h in hdr for h in ['순위', '닉네임', '클리어 시간', '파괴', '최고 강화', '최고 뽑기', '클리어 무기', '뽑기']), f'ranking columns ({hdr!r})')
    cws = [pg.locator('#rankRows tr').nth(i).locator('td.cw').inner_text() for i in range(5)]
    check(cws == ['+30 창세의 검', '+27 여명의 성검', '+24 용살검', '—', '맨손'], f'clear weapon cells: +lv name / legacy — / 맨손 ({cws})')
    cwc = pg.locator('#rankRows tr').nth(1).locator('td.cw span').last.evaluate('e => getComputedStyle(e).color')
    check(cwc == 'rgb(255, 138, 28)', f'clear weapon in its rarity colour (레전드 {cwc})')
    ov = pg.evaluate("() => { const b = document.querySelector('#rankBody'); return b.scrollWidth <= b.clientWidth; }")
    check(ov, '1280x800: ranking table fits without a horizontal scroll')
    second = pg.locator('#rankRows tr').nth(1).locator('td.nick')
    check(second.inner_text() == '<img src=x onerror="window.__xss=1">' and pg.locator('#rankRows img').count() == 0
          and not pg.evaluate('() => window.__xss'), 'ranking: nickname shown as text, never as HTML')
    rar = pg.locator('#rankRows tr').nth(2).locator('td.rar span')
    col = rar.evaluate('e => getComputedStyle(e).color')
    check(rar.inner_text() == '유니크' and col == 'rgb(255, 216, 74)', f'rarity name in its colour (유니크 {col})')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'1280x800: no scroll with the ranking open ({d})')
    bb = pg.locator('.rankCard').bounding_box()
    check(bb['y'] >= 0 and bb['y'] + bb['height'] <= 800, f'1280x800: ranking card fits ({bb})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ranking.png'))
    pg.keyboard.press('Escape')
    check(not pg.is_visible('#rankModal'), 'Escape closes the ranking')
    mock['get'] = 'abort'
    pg.click('#rankBtn')
    pg.wait_for_function("() => document.querySelector('#rankState').classList.contains('bad')", timeout=5000)
    check('오프라인' in pg.inner_text('#rankState') and pg.locator('#rankRows tr').count() == 0, f'ranking offline: error shown ({pg.inner_text("#rankState")!r})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ranking-error.png'))
    mock['get'] = 'empty'
    pg.click('#rankRetry')
    pg.wait_for_function("() => /아직 등록된 기록이 없어요/.test(document.querySelector('#rankState').textContent)", timeout=5000)
    check(True, 'ranking empty: empty message after 새로고침')
    mock['get'] = 'rows'
    pg.click('#rankModal', position={'x': 5, 'y': 5})
    check(not pg.is_visible('#rankModal'), 'clicking outside closes the ranking')

    # ---- 1920x1080 layout
    pg.set_viewport_size({'width': 1920, 'height': 1080})
    pg.wait_for_timeout(300)
    d = pg.evaluate('''() => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
        cw: document.querySelector('#view').getBoundingClientRect().width })''')
    check(d['sw'] <= 1920 and d['sh'] <= 1080 and d['cw'] >= 1440, f'1920x1080 layout ({d})')
    pg.click('#tab_inv')
    ok, d = no_scroll(pg, 1920, 1080)
    check(ok, f'1920x1080 inventory tab fits ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-1080.png'))
    pg.click('#tab_shop')
    ok, d = no_scroll(pg, 1920, 1080)
    check(ok, f'1920x1080 shop tab fits ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-1080-shop.png'))
    pg.click('#rankBtn')
    pg.wait_for_selector('#rankRows tr', timeout=5000)
    ok, d = no_scroll(pg, 1920, 1080)
    check(ok, f'1920x1080: ranking open, no scroll ({d})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ranking-1080.png'))
    pg.click('#rankClose')
    pg.click('#tab_enhance')
    pg.set_viewport_size({'width': 1280, 'height': 800})
    pg.wait_for_timeout(200)

    # ---- ending
    pg.evaluate('''() => { const s = window.__game.state; s.maxStage = 50; s.stage = 50; s.kills = 10;
        s.monster = { hp: 1, maxHp: 1e30, isBoss: true, timer: 30 }; }''')
    pg.wait_for_timeout(100)
    x, y = monster_point(pg)
    pg.mouse.click(x, y)
    pg.wait_for_timeout(1700)
    check(S(pg, 'cleared') is True and pg.is_visible('#ending'), 'ending overlay after final boss')
    cwt, brt = pg.inner_text('#endWeapon'), pg.inner_text('#endRarity')
    exp = G(pg, "const w = s.clearWeapon; return w && w.id !== 'fist' ? '+' + w.lv : '맨손';")
    check(cwt.startswith(exp) and '(' in cwt and brt == '미스틱', f'ending: shows the clear weapon and best pulled rarity ({cwt!r}, {brt!r})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ending.png'))

    # ---- ending: ranking submit (mocked server)
    check(S(pg, 'playTime') < 600 and not pg.is_disabled('#rankSubmit') and '10분' not in pg.inner_text('#rankMsg'),
          f'under 10 min: can still submit ({pg.inner_text("#rankMsg")!r})')
    pg.evaluate('() => { const s = window.__game.state; s.playTime = 3723.4; s.stats.destroys = 7; s.stats.pulls = 64; s.bestLv = 19; s.stats.bestRarity = 5; window.__game.showEnding(); }')
    check(not pg.is_disabled('#rankSubmit') and '1:02:03' in pg.inner_text('#rankMsg'), f'10 min+: form enabled ({pg.inner_text("#rankMsg")!r})')
    check('강화왕' in pg.inner_text('#rankForm') and pg.locator('#rankName, #rankPass, #rankRem').count() == 0
          and '비밀번호' not in pg.inner_text('#rankForm'), 'ending: registers under the account nickname, no password / nickname fields')
    # the token function is not on the server yet: "update needed", no password / insert fallback
    mock['fn_missing'] = True
    n0 = len(posts)
    pg.click('#rankSubmit')
    pg.wait_for_function("() => document.querySelector('#rankMsg').classList.contains('bad')", timeout=5000)
    check(pg.inner_text('#rankMsg') == '랭킹 서버 업데이트가 필요해요' and len(posts) == n0 + 1 and not pg.is_disabled('#rankSubmit') and S(pg, 'rankSubmitted') is False,
          f'function missing: update-needed message, retry allowed ({pg.inner_text("#rankMsg")!r})')
    mock['fn_missing'] = False
    mock['post'] = 400
    pg.click('#rankSubmit')
    pg.wait_for_function("() => /허용 범위/.test(document.querySelector('#rankMsg').textContent)", timeout=5000)
    check(not pg.is_disabled('#rankSubmit') and S(pg, 'rankSubmitted') is False,
          f'server 400: error shown, retry allowed ({pg.inner_text("#rankMsg")!r})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ending-error.png'))
    mock['post'] = 201
    # the token expired: back to the login screen, the save stays, and after logging in the run can still be sent
    old_tok = json.loads(pg.evaluate("() => localStorage.getItem('game.session')"))['token']
    tokens.pop(old_tok)
    pg.click('#rankSubmit')
    pg.wait_for_selector('.lg-box', timeout=10000)
    sv = json.loads(pg.evaluate("() => localStorage.getItem('swordforge.v2')"))
    check(pg.evaluate("() => localStorage.getItem('game.session')") is None and sv.get('cleared') is True and sv.get('playTime') == 3723.4 and not sv.get('rankSubmitted'),
          'BAD_TOKEN on submit: session cleared, login screen, game save intact')
    login(pg, '강화왕', 'secret1')
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg.wait_for_timeout(300)
    check(pg.is_visible('#ending') and S(pg, 'cleared') is True and S(pg, 'playTime') == 3723.4, 'after logging in again: the ending with the same run')
    new_tok = json.loads(pg.evaluate("() => localStorage.getItem('game.session')"))['token']
    pg.click('#rankSubmit')
    pg.wait_for_function("() => /지금 \\d+위|TOP 20 밖|확인하세요\\)/.test(document.querySelector('#rankMsg').textContent)", timeout=5000)
    msg = pg.inner_text('#rankMsg')
    check(msg == '등록됐어요! 지금 7위', f'submit: shows the position ({msg!r})')
    body, hd = dict(posts[-1]['body']), posts[-1]['headers']
    check(body.pop('p_token') == new_tok and 'p_nickname' not in body and 'p_password' not in body, 'submit: the login token goes in the RPC body, no nickname / password')
    body = {k[2:]: v for k, v in body.items()}
    # stats.bestRarity was set to legend, but a mythic from the forced pulls is still held
    cw = G(pg, 'return s.clearWeapon;')
    check(body == {'clear_seconds': 3723, 'destroys': 7, 'best_level': 19, 'best_rarity': 'mythic', 'pulls': 64,
                   'clear_weapon': 'golddragon_fang', 'clear_rarity': 'mythic', 'clear_level': cw['lv']} and cw['id'] == 'golddragon_fang',
          f'submit: record sent ({body})')
    check(hd.get('apikey') == SUPA_KEY and 'authorization' not in hd and hd.get('content-type', '').startswith('application/json'), f'submit: apikey header only ({hd})')
    check(S(pg, 'rankSubmitted') is True and pg.is_disabled('#rankSubmit'), 'submit: no second submit for this run')
    check('"rankSubmitted":true' in pg.evaluate("() => localStorage.getItem('swordforge.v2')"), 'submit: saved')
    check(pg.evaluate("() => localStorage.getItem('swordforge.rankcred')") is None, 'no password stored by the game')
    pg.screenshot(path=os.path.join(DIST, 'shot-ending-rank.png'))
    pg.click('#endRank')
    pg.wait_for_selector('#rankRows tr.me', timeout=5000)
    me = pg.locator('#rankRows tr.me').inner_text()
    check('강화왕' in me and me.startswith('7'), f'ranking from the ending highlights my row ({me!r})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ranking-me.png'))
    pg.click('#rankClose')
    check(pg.is_visible('#ending'), 'closing the ranking returns to the ending')
    pg.click('#restartBtn')
    pg.wait_for_timeout(200)
    check(not pg.is_visible('#ending') and S(pg, 'stage') == 1 and S(pg, 'gold') == 0 and S(pg, 'inv.length') == 0
          and S(pg, 'tickets') == 1 and S(pg, 'cleared') is False and S(pg, 'rankSubmitted') is False, '처음부터 다시 resets the game (bare hands, 1 ticket)')

    # ---- 빛 효과 줄이기: toggle in 설정, off by default, persists across reload
    pg.click('#settingsBtn')
    check(pg.is_visible('#lowFxChk') and '빛 효과 줄이기' in pg.inner_text('#settingsMenu'), '설정 shows the 빛 효과 줄이기 toggle')
    check(not pg.is_checked('#lowFxChk') and not pg.evaluate("() => document.body.classList.contains('lowfx')"), '빛 효과 줄이기 is off by default')
    pg.check('#lowFxChk')
    check(pg.evaluate("() => localStorage.getItem('swordforge.lowfx')") == '1' and pg.evaluate("() => document.body.classList.contains('lowfx')"), 'toggling on saves and applies')
    pg.reload()
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg.click('#settingsBtn')
    check(pg.is_checked('#lowFxChk'), '빛 효과 줄이기 persists after reload')
    pg.click('#settingsBtn')
    e1 = len(errs)
    pg.evaluate("() => window.__game.forcePull(['void_reaper'])")
    pg.wait_for_timeout(2600)
    pg.click('#settingsBtn')
    pg.screenshot(path=os.path.join(DIST, 'shot-lowfx.png'))
    pg.click('#settingsBtn')
    canvas_click(pg); canvas_click(pg); wait_gacha_closed(pg, 12000)
    check(len(errs) == e1, f'low-fx mythic reveal: no page errors ({errs[e1:e1 + 3]})')
    pg.click('#settingsBtn')
    pg.uncheck('#lowFxChk')
    check(pg.evaluate("() => localStorage.getItem('swordforge.lowfx')") == '0', 'toggling off saves 0 (overrides reduced-motion default)')
    pg.click('#settingsBtn')

    # settings reset needs two clicks
    pg.evaluate('() => { window.__game.state.gold = 777; }')
    pg.click('#settingsBtn')
    pg.click('#resetBtn')
    check(S(pg, 'gold') == 777, 'first reset click only asks')
    pg.click('#resetBtn')
    check(S(pg, 'gold') == 0, 'second reset click resets')

    # ---- v1 save -> new game
    pg.evaluate('''() => { const v1 = JSON.stringify({ gold: 999999, shards: 50, lv: 14, bestLv: 14, stage: 22, maxStage: 22, version: 1 });
        localStorage.setItem('swordforge.v1', v1); localStorage.setItem('swordforge.v2', v1); }''')
    pg.goto('about:blank')
    pg.goto(URL)
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg.wait_for_timeout(200)
    check(S(pg, 'gold') == 0 and S(pg, 'stage') == 1 and S(pg, 'inv.length') == 0 and S(pg, 'tickets') == 1, 'v1 save loads as a new game')

    # ---- narrow layout: 720x700 stacks, no horizontal overflow
    pg.set_viewport_size({'width': 720, 'height': 700})
    pg.evaluate("() => { const s = window.__game.state; s.gold = 1e6; s.inv.push({ uid: s.nextUid++, id: 'flame_sword', lv: 3 }); s.equip = s.inv[0].uid; window.__game.setTab('enhance'); }")
    pg.wait_for_timeout(300)
    nd = pg.evaluate('''() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth,
        sb: document.querySelector('#settingsBtn').getBoundingClientRect().right,
        cw: document.querySelector('#view').getBoundingClientRect().width })''')
    check(nd['sw'] <= nd['iw'], f'720x700: no horizontal overflow ({nd})')
    check(nd['sb'] <= nd['iw'], f'720x700: settings button inside the viewport ({nd["sb"]})')
    check(nd['cw'] >= 480, f'720x700: canvas at least 1x ({nd["cw"]})')
    pg.screenshot(path=os.path.join(DIST, 'shot-720.png'), full_page=True)
    g0 = S(pg, 'stats.enhances')
    pg.evaluate('() => window.scrollTo(0, document.documentElement.scrollHeight)')
    pg.click('#enhanceBtn')
    check(S(pg, 'stats.enhances') == g0 + 1, '720x700: enhance button reachable by scrolling')
    pg.click('#tab_inv')
    nd = pg.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
    check(nd, '720x700: inventory tab no horizontal overflow')
    pg.click('#tab_shop')
    nd = pg.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
    check(nd, '720x700: shop tab no horizontal overflow')
    pg.screenshot(path=os.path.join(DIST, 'shot-720-shop.png'), full_page=True)
    pg.evaluate('() => window.scrollTo(0, 0)')
    pg.click('#rankBtn')
    pg.wait_for_selector('#rankRows tr', timeout=5000)
    rb = pg.evaluate('''() => { const r = document.querySelector('.rankCard').getBoundingClientRect();
        return { l: r.left, r: r.right, t: r.top, b: r.bottom, iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth }; }''')
    check(rb['l'] >= 0 and rb['r'] <= rb['iw'] and rb['t'] >= 0 and rb['b'] <= rb['ih'] and rb['sw'] <= rb['iw'], f'720x700: ranking card inside the viewport ({rb})')
    pg.screenshot(path=os.path.join(DIST, 'shot-ranking-720.png'))
    pg.click('#rankClose')
    pg.set_viewport_size({'width': 1280, 'height': 800})
    pg.wait_for_timeout(200)
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'back to 1280x800: no scroll ({d})')

    # ---- logout: back to the login screen, the game save stays; logging in again returns to the game
    mem = {'stage': S(pg, 'stage'), 'inv': S(pg, 'inv.length'), 'gold': S(pg, 'gold')}
    tok_now = json.loads(pg.evaluate("() => localStorage.getItem('game.session')"))['token']
    pg.click('#authLogout')
    pg.wait_for_selector('.lg-box', timeout=10000)
    check(pg.is_visible('.lg-wrap') and pg.evaluate('() => !window.__game') and pg.evaluate("() => localStorage.getItem('game.session')") is None
          and ('account_logout', {'p_token': tok_now}) in acct and tok_now not in tokens, 'logout: login screen, session gone, server told')
    sv_after = pg.evaluate("() => localStorage.getItem('swordforge.v2')")
    sa = json.loads(sv_after or 'null') or {}
    check(sa and sa['stage'] == mem['stage'] and len(sa['inv']) == mem['inv'] and sa['gold'] >= mem['gold'], f'logout: the game is saved and kept ({mem}, {str(sa)[:80]})')
    login(pg, '강화왕', 'secret1')
    pg.wait_for_function('window.__game && window.__game.state', timeout=10000)
    check(pg.is_visible('#authBar') and S(pg, 'gold') >= sa['gold'] and S(pg, 'stage') == mem['stage'], 'logging in again: the game continues from the same save')
    ok, d = no_scroll(pg, 1280, 800)
    check(ok, f'with the 로그아웃 bar: no scroll at 1280x800 ({d})')

    others = [u for u in requests if not u.startswith(SUPA + '/rest/v1/rankings')]
    others = [u for u in others if not u.startswith(SUPA + '/rest/v1/rebirth_rankings')]
    others = [u for u in others if not u.startswith((SUPA + '/rest/v1/rpc/submit_', SUPA + '/rest/v1/rpc/account_'))]
    check(requests and not others, f'network: only the ranking API ({len(requests)} requests, others {others[:3]})')
    check(not errs, f'no console/page errors ({errs[:5]})')

    # ---- storage that throws: a persistent notice, and the game still runs
    ctx2 = br.new_context(viewport={'width': 1280, 'height': 800})
    ctx2.add_init_script('''Object.defineProperty(window, 'localStorage', { configurable: true,
        get() { throw new DOMException('denied', 'SecurityError'); } });''')
    ctx2.route(SUPA + '/**', supa_route)
    pg2 = ctx2.new_page()
    errs2 = []
    pg2.on('pageerror', lambda e: errs2.append('pageerror: ' + str(e)))
    pg2.on('console', lambda m: errs2.append('console: ' + m.text) if m.type == 'error' else None)
    pg2.goto(URL)
    login(pg2, '강화왕', 'secret1')  # localStorage is blocked: the session falls back to sessionStorage
    pg2.wait_for_function('window.__game && window.__game.state', timeout=10000)
    pg2.wait_for_timeout(300)
    check(pg2.is_visible('#modeSelect'), 'storage blocked: mode select (no remembered mode)')
    pg2.click('#modeSpeedrun')
    pg2.wait_for_timeout(200)
    check(pg2.is_visible('#saveWarn') and '저장되지 않아요' in pg2.inner_text('#saveWarn'), 'storage blocked: save notice visible')
    x2, y2 = monster_point(pg2)
    for _ in range(10):
        pg2.mouse.click(x2, y2); pg2.wait_for_timeout(20)
    pg2.evaluate('() => window.__game.save()')
    check(S(pg2, 'stats') is not None and pg2.is_visible('#saveWarn'), 'storage blocked: game runs, notice stays')
    pg2.screenshot(path=os.path.join(DIST, 'shot-nosave.png'))
    check(not errs2, f'storage blocked: no page errors ({errs2[:5]})')
    ctx2.close()

    # ---- landing page: 명예의 전당 (mocked TOP 10, then offline)
    LAND = 'file://' + os.path.join(ROOT, 'index.html')
    for mode in ('rows', 'legacy', 'abort'):
        ctx3 = br.new_context(viewport={'width': 1280, 'height': 800})
        ctx3.route(lambda u: not u.startswith(('file:', 'data:', SUPA)), lambda r: r.abort())  # web fonts etc.
        mock['get'] = mode; mock['rows'] = fake_rows(14)
        ctx3.route(SUPA + '/**', supa_route)
        pg3 = ctx3.new_page()
        errs3 = []
        pg3.on('pageerror', lambda e: errs3.append(str(e)))
        pg3.goto(LAND)
        pg3.locator('#hall').scroll_into_view_if_needed()
        if mode == 'rows':
            pg3.wait_for_selector('#hallRows tr', timeout=5000)
            n = pg3.locator('#hallRows tr').count()
            t = pg3.locator('#hallRows tr').first.inner_text()
            check(n == 10 and '대장장이1' in t and '0:25:00' in t and pg3.is_hidden('#hallState'), f'landing: 명예의 전당 TOP 10 ({n}, {t!r})')
            hh = pg3.inner_text('#hallTable thead')
            cws = [pg3.locator('#hallRows tr').nth(i).locator('td.cw').inner_text() for i in range(5)]
            check('최고 뽑기' in hh and '클리어 무기' in hh and cws == ['+30 창세의 검', '+27 여명의 성검', '+24 용살검', '—', '맨손'],
                  f'landing: 최고 뽑기 / 클리어 무기 columns ({hh!r}, {cws})')
            check(pg3.locator('#hallRows img').count() == 0 and '<img' in pg3.locator('#hallRows tr').nth(1).inner_text(), 'landing: names as text')
            href = pg3.get_attribute('.hallMore', 'href')
            check(href == 'play.html#ranking' and '게임에서 전체 랭킹 보기' in pg3.inner_text('.hallMore'), f'landing: link to the in-game ranking ({href})')
            sw = pg3.evaluate('() => document.documentElement.scrollWidth <= innerWidth')
            check(sw, 'landing: no horizontal overflow')
            pg3.locator('#hall').screenshot(path=os.path.join(DIST, 'shot-landing-hall.png'))
        elif mode == 'legacy':
            pg3.wait_for_selector('#hallRows tr', timeout=5000)
            cws = set(pg3.locator('#hallRows td.cw').all_inner_texts())
            check(pg3.locator('#hallRows tr').count() == 10 and cws == {'—'}, f'landing: table without the clear_* columns still loads, weapon shown as — ({cws})')
        else:
            pg3.wait_for_function("() => /랭킹을 불러오지 못했어요/.test(document.querySelector('#hallState').textContent)", timeout=5000)
            check(pg3.is_hidden('#hallTable'), 'landing offline: message instead of the table')
            pg3.locator('#hall').screenshot(path=os.path.join(DIST, 'shot-landing-hall-offline.png'))
        check(not errs3, f'landing ({mode}): no page errors ({errs3[:3]})')
        ctx3.close()

    # ---- play.html#ranking opens the ranking at once
    ctx4 = br.new_context(viewport={'width': 1280, 'height': 800})
    ctx4.add_init_script("localStorage.setItem('game.session', JSON.stringify({ token: 'tok-seed', nickname: '시드' }))")  # a stored, still valid login
    mock['get'] = 'rows'
    ctx4.route(SUPA + '/**', supa_route)
    pg4 = ctx4.new_page()
    pg4.goto('file://' + PAGE + '#ranking')
    pg4.wait_for_selector('#rankRows tr', timeout=5000)
    check(pg4.is_visible('#rankModal'), 'play.html#ranking opens the ranking')
    check('on' in pg4.get_attribute('#rankTabSpeed', 'class'), 'play.html#ranking: the speedrun tab')
    ctx4.close()

    # ---- stored login + token check that cannot reach the server: the session is kept, game starts
    ctx6 = br.new_context(viewport={'width': 1280, 'height': 800})
    ctx6.add_init_script("if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('game.session', JSON.stringify({ token: 'tok-offline', nickname: '오프' })); }")
    mock['me_down'] = True
    ctx6.route(SUPA + '/**', supa_route)
    pg6 = ctx6.new_page()
    pg6.goto(URL)
    pg6.wait_for_function('window.__game && window.__game.state', timeout=10000)
    check(pg6.locator('.lg-wrap').count() == 0 and pg6.evaluate("() => !!localStorage.getItem('game.session')"),
          'token check unreachable: stored session kept, game starts')
    mock['me_down'] = False
    pg6.reload()  # the mock does not know tok-offline -> BAD_TOKEN: cleared, login form
    pg6.wait_for_selector('.lg-input', timeout=10000)
    check(pg6.evaluate("() => localStorage.getItem('game.session')") is None, 'BAD_TOKEN: stored session cleared, login form shown')
    ctx6.close()

    # ---- 환생모드: pick it, jump to stage 50, 마왕, 환생 confirm, shop, ranking
    ctx5 = br.new_context(viewport={'width': 1280, 'height': 800})
    ctx5.route(SUPA + '/**', supa_route)
    pg5 = ctx5.new_page()
    errs5 = []
    pg5.on('pageerror', lambda e: errs5.append('pageerror: ' + str(e)))
    pg5.on('console', lambda m: errs5.append('console: ' + m.text) if m.type == 'error' and not m.text.startswith('Failed to load resource') else None)
    pg5.goto(URL)
    login(pg5, '환생왕', 'right12')
    pg5.wait_for_function('window.__game && window.__game.state', timeout=10000)
    # a speedrun save that the rebirth mode must never touch
    marker = pg5.evaluate('''() => { const s = window.__game.state; const o = JSON.parse(JSON.stringify(s)); o.gold = 4242; o.stage = 7; o.maxStage = 7;
        const raw = JSON.stringify(o); localStorage.setItem('swordforge.v2', raw); return raw; }''')
    pg5.click('#modeRebirth')
    pg5.wait_for_timeout(300)
    check(pg5.evaluate('window.__game.mode') == 'rebirth' and S(pg5, 'mode') == 'rebirth' and S(pg5, 'rb.count') == 0, 'picked 환생모드: a new rebirth game')
    check(pg5.is_visible('#tab_rebirth') and pg5.is_visible('#rbBar') and '환생석' in pg5.inner_text('#rbBar'), 'rebirth: 환생 tab and the header row')
    check('환생모드' in pg5.inner_text('h1 small'), 'rebirth: title says 환생모드')
    pg5.click('#tab_rebirth')
    check(pg5.is_disabled('#rebirthBtn') and '50' in pg5.inner_text('#rebirthBtn'), f'환생 off before stage 50 ({pg5.inner_text("#rebirthBtn")!r})')
    pg5.evaluate('''() => { const g = window.__game, s = g.state; s.inv = [{ uid: 1, id: 'genesis_blade', lv: 30 }]; s.equip = 1; s.nextUid = 2;
        s.codex.genesis_blade = { found: true, best: 30 }; s.gold = 5e9; g.jumpStage(50); }''')
    pg5.wait_for_timeout(200)
    pg5.click('#bossBtn')
    pg5.wait_for_timeout(200)
    ev = pg5.evaluate('window.__game.killMonster()')
    check(ev and 'demon' in ev and 'ending' not in ev, f'stage 50 boss in 환생모드: 마왕 격파, no ending ({ev})')
    pg5.wait_for_timeout(1300)
    tx = pg5.evaluate("() => window.__game.fx.textsSnapshot().map(t => t.text)")
    check(any('마왕 격파' in t for t in tx), f'마왕 격파! banner ({tx[:4]})')
    check(S(pg5, 'stage') == 51 and not S(pg5, 'cleared') and not pg5.is_visible('#ending'), 'goes on to stage 51, no ending screen')
    check(pg5.inner_text('#stageLabel') == '스테이지 51', f'endless stage label ({pg5.inner_text("#stageLabel")})')
    pg5.evaluate('() => window.__game.jumpStage(63)')
    pg5.wait_for_timeout(1200)
    check(S(pg5, 'monster') is not None and S(pg5, 'monster.maxHp') > 0, 'endless stage 63 spawns a monster')
    pg5.click('#tab_rebirth')
    pg5.wait_for_timeout(200)
    check(not pg5.is_disabled('#rebirthBtn') and '환생석 +' in pg5.inner_text('#rebirthBtn'), f'환생 ready ({pg5.inner_text("#rebirthBtn")!r})')
    ok5, d5 = no_scroll(pg5, 1280, 800)
    check(ok5, f'rebirth tab: no scroll at 1280x800 ({d5})')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth.png'))
    pg5.click('#rebirthBtn')
    pg5.wait_for_timeout(200)
    cf = pg5.inner_text('#rbConfirm')
    check(pg5.is_visible('#rbConfirm') and '초기화' in cf and '유지' in cf and '도감' in cf and '골드 강화' in cf and '새 삶 시작' in cf, f'confirm: stones, reset and keep lists ({cf[:80]!r})')
    shown_gain = int(pg5.inner_text('#rbcGain').replace(',', ''))
    check(shown_gain > 0 and '마왕 격파 +5' in cf and '첫 격파 +20' in cf, f'confirm: stones to gain with the 마왕 bonuses ({shown_gain})')
    ok5, d5 = no_scroll(pg5, 1280, 800)
    check(ok5, f'confirm: no scroll at 1280x800 ({d5})')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-confirm.png'))
    pg5.click('#rbcGo')
    check(S(pg5, 'rb.count') == 0 and '한 번 더' in pg5.inner_text('#rbcGo'), 'first click only asks')
    pg5.click('#rbcGo')  # at once: a double click is not a confirmation (300 ms rule)
    check(S(pg5, 'rb.count') == 0 and pg5.is_visible('#rbConfirm'), 'double click does not confirm the 환생')
    pg5.wait_for_timeout(350)
    pg5.click('#rbcGo')
    pg5.wait_for_timeout(300)
    check(S(pg5, 'rb.count') == 1 and S(pg5, 'rb.stones') == shown_gain and S(pg5, 'stage') == 1 and S(pg5, 'inv.length') == 0
          and S(pg5, 'gold') == 0 and S(pg5, 'rb.bestStage') == 63 and not pg5.is_visible('#rbConfirm'), 'second click: 환생 — run reset, stones paid')
    check(S(pg5, 'codex.genesis_blade.best') == 30, '환생 keeps the 도감')
    st0 = S(pg5, 'rb.stones')
    pg5.click('#tab_rebirth')
    pg5.click('#rbshop_train')
    check(S(pg5, 'rb.shop.train') == 1 and S(pg5, 'rb.stones') < st0 and 'Lv 1' in pg5.inner_text('#rbShopList'), f'환생 상점: 단련 bought ({st0} -> {S(pg5, "rb.stones")})')
    # 장인의 손 at its full effect: '최대 효과', not sold
    pg5.evaluate('() => { window.__game.state.rb.shop.craft = 183; window.__game.state.rb.stones += 1e6; }')
    pg5.wait_for_timeout(150)
    crow = pg5.locator('#rbshop_craft').locator('xpath=..').inner_text()
    check('최대 효과' in crow and '36.5%p' in crow and pg5.is_disabled('#rbshop_craft'), f'장인의 손: 최대 효과 ({crow!r})')
    pg5.evaluate('() => { const s = window.__game.state; s.rb.shop.craft = 0; s.rb.stones -= 1e6; }')
    # new items: 급소 간파 / 치명 일격 / 보관함 확장 (+80 cap shows 최대)
    pg5.evaluate('() => { window.__game.state.rb.stones += 1e6; }')
    pg5.wait_for_timeout(120)
    for bid in ['crit', 'critdmg', 'vault']:
        pg5.click('#rbshop_' + bid)
    pg5.wait_for_timeout(150)
    rows = pg5.inner_text('#rbShopList')
    check(S(pg5, 'rb.shop.crit') == 1 and S(pg5, 'rb.shop.critdmg') == 1 and S(pg5, 'rb.shop.vault') == 1
          and '치명 확률 +0.1%p' in rows and '치명 피해 +2%' in rows and '보관함 +1칸' in rows, f'환생 상점: crit / crit damage / vault bought ({rows[-200:]!r})')
    pg5.evaluate('() => { window.__game.state.rb.shop.vault = 79; }')
    pg5.wait_for_timeout(120)
    pg5.click('#rbshop_vault')
    pg5.wait_for_timeout(150)
    vrow = pg5.locator('#rbshop_vault').locator('xpath=..').inner_text()
    check(S(pg5, 'rb.shop.vault') == 80 and pg5.is_disabled('#rbshop_vault') and '최대' in vrow and '+80칸' in vrow, f'보관함 확장 at +80: 최대 ({vrow!r})')
    ok5, d5 = no_scroll(pg5, 1280, 800)
    check(ok5, f'rebirth tab with the new items: no scroll at 1280x800 ({d5})')
    pg5.locator('#rbShopList').scroll_into_view_if_needed()
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-shop.png'))
    # 100-slot 보관함: the grid scrolls inside its panel, the count says /100
    pg5.evaluate('''() => { const g = window.__game, s = g.state; for (let i = 0; i < 60; i++) s.inv.push({ uid: s.nextUid++, id: 'rusty_sword', lv: 0 }); g.setTab('inv'); }''')
    pg5.wait_for_timeout(300)
    gi = pg5.evaluate('''() => { const e = document.querySelector('#invGrid'); return { sh: e.scrollHeight, ch: e.clientHeight,
        cells: e.querySelectorAll('.cell').length, cls: e.className }; }''')
    check(gi['cells'] == 100 and gi['sh'] > gi['ch'] + 50 and 'scroll' in gi['cls'] and '/100' in pg5.inner_text('#invCount'), f'100-slot grid scrolls ({gi})')
    ok5, d5 = no_scroll(pg5, 1280, 800)
    check(ok5, f'100-slot 보관함: no page scroll at 1280x800 ({d5})')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-inv100.png'))
    pg5.evaluate('''() => { const s = window.__game.state; s.inv = s.inv.filter((it) => it.id !== 'rusty_sword' || it.lv !== 0); s.rb.shop.crit = 0; s.rb.shop.critdmg = 0; s.rb.shop.vault = 0; }''')
    # past +30 in 환생모드: +42 ★, odds 19/25/56 (success falls 0.5%p per level past +30), an attempt is allowed
    pg5.evaluate('''() => { const g = window.__game, s = g.state; s.inv.push({ uid: s.nextUid, id: 'genesis_blade', lv: 42 }); s.equip = s.nextUid++;
        s.protect = 3; s.gold = 1e20; g.setTab('enhance'); }''')
    pg5.wait_for_timeout(400)
    nm = pg5.inner_text('#swordName')
    check('+42 ★' in nm and '창세의 검' in nm, f'+42 shows a star ({nm!r})')
    check(pg5.inner_text('#oddsSuccess') == '19.0%' and pg5.inner_text('#oddsDown') == '25.0%' and pg5.inner_text('#oddsDestroy') == '56.0%',
          f'odds at +42: 19/25/56 ({pg5.inner_text("#oddsSuccess")}, {pg5.inner_text("#oddsDestroy")})')
    check(not pg5.is_disabled('#enhanceBtn') and '강화하기' in pg5.inner_text('#enhanceBtn'), 'enhance past +30 allowed')
    ok5, d5 = no_scroll(pg5, 1280, 800)
    check(ok5, f'+42: no scroll at 1280x800 ({d5})')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-42.png'))
    n42 = S(pg5, 'stats.enhances')
    pg5.click('#enhanceBtn')
    check(S(pg5, 'stats.enhances') == n42 + 1, 'an attempt at +42 runs')
    pg5.evaluate('() => { const s = window.__game.state; s.inv = s.inv.filter((it) => it.id !== "genesis_blade"); s.equip = null; s.protect = 0; s.gold = 0; }')
    pg5.click('#tab_rebirth')
    # ranking: submit the best record (as the logged-in nickname), then the 환생 tab of the modal
    check('환생왕' in pg5.inner_text('.rbRankBox') and pg5.locator('#rbRankName, #rbRankPass, #rbRankRem').count() == 0, 'rebirth: registers under the account nickname, no password field')
    rbmock['get'] = 'missing'
    pg5.click('#rbRankSubmit')
    pg5.wait_for_function("() => /서버 업데이트/.test(document.querySelector('#rbRankMsg').textContent)", timeout=5000)
    check(pg5.inner_text('#rbRankMsg') == '랭킹 서버 업데이트가 필요해요' and not pg5.is_disabled('#rbRankSubmit') and not rbposts, 'rebirth: function missing -> update-needed message, no insert')
    rbmock['get'] = 'rows'
    pg5.click('#rbRankSubmit')
    pg5.wait_for_function("() => /등록됐어요/.test(document.querySelector('#rbRankMsg').textContent)", timeout=5000)
    last = (rbrpc[-1]['body'] if rbrpc else {})
    tok5 = json.loads(pg5.evaluate("() => localStorage.getItem('game.session')"))['token']
    check(last.get('p_token') == tok5 and 'p_nickname' not in last and 'p_password' not in last and last.get('p_best_stage') == 63
          and last.get('p_rebirths') == 1 and last.get('p_codex', 0) >= 1 and not rbposts, f'rebirth record sent through the token RPC ({last})')
    check(any(r['nickname'] == '환생왕' for r in rbmock['rows']), 'rebirth: stored under the account nickname')
    check(pg5.is_disabled('#rbRankSubmit'), 'same record cannot be sent twice')
    pg5.click('#rbRankOpen')
    pg5.wait_for_selector('#rbRankRows tr', timeout=5000)
    rows = pg5.locator('#rbRankRows tr')
    check('on' in pg5.get_attribute('#rankTabRebirth', 'class') and pg5.is_hidden('#rankTable') and rows.count() == 9,
          f'ranking modal: 환생 tab, rows ({rows.count()})')
    check('140' in rows.first.inner_text() and '환생자1' in rows.first.inner_text(), f'best stage first ({rows.first.inner_text()!r})')
    check(pg5.locator('#rbRankRows img').count() == 0 and pg5.evaluate('window.__xss2') is None, 'rebirth ranking: names as text')
    check(pg5.locator('#rbRankRows tr.me').count() == 1, 'my rebirth record highlighted')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-ranking.png'))
    pg5.click('#rankTabSpeed')
    pg5.wait_for_selector('#rankRows tr', timeout=5000)
    check(pg5.is_visible('#rankTable') and pg5.is_hidden('#rbRankTable') and '클리어 시간' in pg5.inner_text('#rankSub'), 'ranking modal: 스피드런 tab')
    rbmock['get'] = 'missing'
    pg5.click('#rankTabRebirth')
    pg5.wait_for_function("() => /환생 랭킹 준비 중/.test(document.querySelector('#rankState').textContent)", timeout=5000)
    check(not pg5.evaluate("() => document.querySelector('#rankState').classList.contains('bad')"), 'missing table: 환생 랭킹 준비 중 (not an error)')
    pg5.click('#rankClose')
    rbmock['get'] = 'rows'
    # narrow: the 환생 tab and the confirm stack
    pg5.set_viewport_size({'width': 720, 'height': 700})
    pg5.evaluate('() => { const g = window.__game; g.jumpStage(55); g.setTab("rebirth"); }')
    pg5.wait_for_timeout(300)
    check(pg5.evaluate('() => document.documentElement.scrollWidth <= innerWidth'), '720: 환생 tab, no horizontal overflow')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-720.png'), full_page=True)
    pg5.evaluate('() => window.scrollTo(0, 0)')
    pg5.evaluate("() => document.querySelector('#rebirthBtn').click()")
    pg5.wait_for_timeout(200)
    rb7 = pg5.evaluate('''() => { const r = document.querySelector('.rbCard').getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, iw: innerWidth, ih: innerHeight }; }''')
    check(pg5.is_visible('#rbConfirm') and rb7['l'] >= 0 and rb7['r'] <= rb7['iw'] and rb7['t'] >= 0 and rb7['b'] <= rb7['ih'], f'720: confirm inside the viewport ({rb7})')
    pg5.screenshot(path=os.path.join(DIST, 'shot-rebirth-confirm-720.png'))
    pg5.click('#rbcCancel')
    pg5.set_viewport_size({'width': 1280, 'height': 800})
    # isolation: the speedrun save is untouched; switching modes loads it
    check(pg5.evaluate("() => localStorage.getItem('swordforge.v2')") == marker, 'speedrun save untouched by the rebirth mode')
    pg5.evaluate('() => window.__game.save()')
    check('"mode":"rebirth"' in (pg5.evaluate("() => localStorage.getItem('swordforge.rebirth.v1')") or ''), 'rebirth save under its own key')
    pg5.click('#settingsBtn')
    pg5.click('#modeBtn')
    check(pg5.is_visible('#modeSelect') and pg5.is_visible('#modeClose') and '환생 1회' in pg5.inner_text('#msRbState')
          and '스테이지 7' in pg5.inner_text('#msSpState'), f'모드 변경: both saves listed ({pg5.inner_text("#msRbState")!r}, {pg5.inner_text("#msSpState")!r})')
    pg5.click('#modeSpeedrun')
    pg5.wait_for_timeout(300)
    check(S(pg5, 'mode') == 'speedrun' and S(pg5, 'gold') == 4242 and S(pg5, 'stage') == 7 and pg5.is_hidden('#tab_rebirth') and pg5.is_hidden('#rbBar'),
          'switched to the speedrun: its own save, speedrun UI')
    pg5.reload()
    pg5.wait_for_function('window.__game && window.__game.state', timeout=10000)
    check(not pg5.is_visible('#modeSelect') and S(pg5, 'mode') == 'speedrun', 'reload keeps the speedrun')
    check(pg5.evaluate("() => JSON.parse(localStorage.getItem('swordforge.rebirth.v1')).rb.count") == 1, 'rebirth save kept while playing the speedrun')
    check(not errs5, f'rebirth flow: no page errors ({errs5[:5]})')
    ctx5.close()
    br.close()

print(f'\n{len(fails)} failed')
print('SMOKE ' + ('OK' if not fails else f'FAILED ({len(fails)})'))
sys.exit(1 if fails else 0)
