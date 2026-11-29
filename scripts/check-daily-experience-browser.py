"""Check Explore, personalisation, offline loading and repaired startup settings."""
import os
from pathlib import Path
import socket
import subprocess
from playwright.sync_api import sync_playwright, expect

repo = Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
server = subprocess.Popen(['node', 'server.mjs'], cwd=repo, env={**os.environ, 'PORT':str(port)}, stdout=subprocess.PIPE, text=True)
try:
    assert 'Akhlaq is running' in server.stdout.readline()
    with sync_playwright() as p:
        options = {'args':['--no-sandbox', '--disable-dev-shm-usage']}
        if os.getenv('CHROMIUM_PATH'): options['executable_path'] = os.environ['CHROMIUM_PATH']
        browser = p.chromium.launch(**options)
        context = browser.new_context(viewport={'width':390, 'height':844})
        page = context.new_page(); errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        base = f'http://127.0.0.1:{port}/'
        page.goto(base)
        expect(page.locator('#prayers li')).to_have_count(6)
        page.locator('#open-explore').click()
        expect(page.locator('#close-explore')).to_be_focused()
        expect(page.locator('#explore-query')).not_to_be_focused()
        page.locator('#explore-query').fill('text size')
        expect(page.locator('#explore-results a')).to_have_count(1)
        page.locator('#explore-results a').click()
        expect(page.locator('#explore-dialog')).not_to_be_visible()
        expect(page.locator('#reading-comfort')).to_have_attribute('open', '')
        expect(page.locator('#reading-comfort summary')).to_be_focused()
        page.locator('#open-explore').click()
        page.locator('#explore-query').fill('nothing matches 123')
        expect(page.locator('#explore-empty')).to_be_visible()
        page.locator('#clear-explore').click()
        expect(page.locator('#explore-results a')).to_have_count(17)
        page.keyboard.press('Escape')
        expect(page.locator('#open-explore')).to_be_focused()
        page.goto(base+'#settings/today')
        page.locator('[data-home-toggle="hadith"]').uncheck()
        page.locator('[data-home-toggle="calendar"]').uncheck()
        page.goto(base+'#home')
        expect(page.locator('[data-home-card="hadith"]')).to_be_hidden()
        expect(page.locator('[data-home-card="verse"]')).to_be_visible()
        page.reload()
        expect(page.locator('[data-home-card="calendar"]')).to_be_hidden()
        page.goto(base+'#learn')
        expect(page.locator('#learn-query')).to_be_visible()
        page.goto(base+'#home')
        expect(page.locator('[data-home-card="hadith"]')).to_be_hidden()
        # A second window's preference is reflected without restarting this one.
        page.evaluate("localStorage.setItem('akhlaq.home.v1', '{}'); dispatchEvent(new StorageEvent('storage', {key:'akhlaq.home.v1'}))")
        expect(page.locator('[data-home-card="hadith"]')).to_be_visible()
        # Startup recovers invalid settings before date formatters and forms run.
        page.evaluate("localStorage.setItem('akhlaq.settings.v1', JSON.stringify({zone:'Invalid/Place',offsets:null,method:'invalid'}))")
        page.reload()
        expect(page.locator('#prayers li')).to_have_count(6)
        page.goto(base+'#quran')
        expect(page.locator('.ayah')).not_to_have_count(0)
        # Both palettes and enlarged text keep new controls inside the viewport.
        for theme in ['dark','light']:
            for width in [320,390,1024]:
                for scale in [100,200]:
                    page.set_viewport_size({'width':width,'height':844})
                    page.evaluate("([theme,scale])=>{document.documentElement.dataset.theme=theme;document.documentElement.style.fontSize=(16*scale/100)+'px'}",[theme,scale])
                    for route in ['home','settings/today','quran','practice']:
                        page.goto(base+'#'+route)
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), (theme,width,scale,route)
                    page.locator('#open-explore').click()
                    assert page.locator('#explore-dialog').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'), (theme,width,scale,'dialog')
                    page.locator('#close-explore').click()
        page.evaluate("document.documentElement.style.fontSize='16px'")
        page.set_viewport_size({'width':390,'height':844})
        page.goto(base+'#home')
        page.wait_for_function("navigator.serviceWorker.controller !== null")
        await_ready = "caches.keys().then(keys=>keys.some(k=>k.startsWith('akhlaq-shell-')))"
        page.wait_for_function(await_ready)
        context.set_offline(True)
        page.reload()
        expect(page.locator('#prayers li')).to_have_count(6)
        page.locator('#open-explore').click()
        page.locator('#explore-query').fill('tasbeeh')
        page.locator('#explore-results a').click()
        expect(page.locator('#dhikr-add')).to_be_visible()
        assert not errors, errors
        browser.close()
        print('Passed Explore routes, focus, personalisation persistence, corrupt settings recovery, 48 page layouts, 12 dialog layouts and offline startup.')
finally:
    server.terminate(); server.wait(timeout=10)
