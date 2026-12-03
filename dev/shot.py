# Screenshot the art preview: python3 dev/shot.py [view ...]
# (writes dev/sprites.png, dev/scene.png, dev/weapons.png, dev/gacha.png, dev/new.png; codex -> assets/weapons.png)
# Loads the page from file:// with ES modules served via Playwright request routing (no server).
import os, sys, mimetypes
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = 'http://preview.local/'


def serve(route):
    path = os.path.join(ROOT, route.request.url[len(BASE):].split('?')[0])
    if not os.path.isfile(path):
        return route.fulfill(status=404, body='not found')
    ctype = 'text/javascript' if path.endswith(('.js', '.mjs')) else (mimetypes.guess_type(path)[0] or 'text/plain')
    with open(path, 'rb') as f:
        route.fulfill(status=200, body=f.read(), headers={'content-type': ctype + '; charset=utf-8'})


with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg = b.new_page(viewport={'width': 1990, 'height': 800})
    pg.route(BASE + '**', serve)
    errs = []
    pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)))
    for view in sys.argv[1:] or ['sprites', 'scene', 'weapons', 'gacha', 'new', 'codex']:
        pg.goto(f'{BASE}dev/preview.html?view={view}')
        pg.wait_for_function('window.__done === true', timeout=60000)
        if view == 'codex':  # the landing page image: just the canvas
            pg.locator('canvas').first.screenshot(path=os.path.join(ROOT, 'assets', 'weapons.png'))
        else:
            pg.screenshot(path=os.path.join(ROOT, 'dev', f'{view}.png'), full_page=True)
    print('errors:', errs)
    b.close()
