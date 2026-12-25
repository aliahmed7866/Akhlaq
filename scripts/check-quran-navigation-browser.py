"""Exercise surah search and direct verse navigation in the actual reader."""
import os
from pathlib import Path
import socket
import subprocess
from playwright.sync_api import sync_playwright, expect

repo = Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
server = subprocess.Popen(['node', 'server.mjs'], cwd=repo,
                          env={**os.environ, 'PORT': str(port)}, stdout=subprocess.PIPE, text=True)
try:
    assert 'Akhlaq is running' in server.stdout.readline()
    with sync_playwright() as p:
        launch = {'args': ['--no-sandbox', '--disable-dev-shm-usage']}
        if os.getenv('CHROMIUM_PATH'):
            launch['executable_path'] = os.environ['CHROMIUM_PATH']
        browser = p.chromium.launch(**launch)
        page = browser.new_page(viewport={'width': 360, 'height': 800})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{port}/#quran/1:1')
        expect(page.locator('.ayah')).to_have_count(7)
        page.locator('#reader-find').click()
        page.locator('#quran-query').fill('Fatiha')
        page.locator('#quran-search button').click()
        expect(page.locator('#quran-results button').first).to_contain_text('Surah 1')
        page.locator('#quran-query').fill('٢')
        page.locator('#quran-search button').click()
        expect(page.locator('#quran-results button')).to_have_count(1)
        page.locator('#quran-results button').click()
        expect(page.locator('#quran-chapter')).to_have_value('2')
        expect(page.locator('#quran-search-return')).to_be_visible()
        page.locator('#quran-jump-verse').fill('۲۵۵')
        page.locator('#quran-jump button').click()
        expect(page.locator('.ayah[aria-current]')).to_have_attribute('data-verse', '255')
        expect(page.locator('.ayah[aria-current]')).to_be_focused()
        expect(page.locator('#quran-page-label')).to_have_text('241–255 of 286')
        page.locator('#quran-jump-verse').fill('287')
        page.locator('#quran-jump button').click()
        expect(page.locator('#quran-jump-status')).to_have_text('Enter a verse from 1 to 286.')
        expect(page.locator('#quran-jump-verse')).to_have_attribute('aria-invalid', 'true')
        expect(page.locator('.ayah[aria-current]')).to_have_attribute('data-verse', '255')
        page.locator('#quran-jump-verse').fill('286')
        page.locator('#quran-jump button').click()
        expect(page.locator('#quran-next')).to_have_text('Next surah')
        page.locator('#quran-next').click()
        expect(page.locator('#quran-chapter')).to_have_value('3')
        expect(page.locator('#quran-previous')).to_have_text('Previous surah')
        page.locator('#quran-previous').click()
        expect(page.locator('#quran-page-label')).to_have_text('286–286 of 286')
        page.locator('#reader-find').click()
        page.locator('#quran-query').fill('Allah')
        page.locator('#quran-search button').click()
        expect(page.locator('#quran-search-pages')).to_be_visible()
        page.locator('#quran-chapter').select_option('114')
        expect(page.locator('#quran-search-pages')).to_be_hidden()
        expect(page.locator('#quran-search-return')).to_be_visible()
        page.locator('#quran-search-return').click()
        expect(page.locator('#quran-results button')).to_have_count(15)
        # Compare each opening against the bundled edition. Two have a
        # distinct initial shadda, and surah 9 has no opening basmala.
        reference=page.evaluate("""async()=> (await (await fetch('/quran.json')).json()).chapters.map(c=>c.ayahs[0][1])""")
        assert len(reference)==114
        for number,first in enumerate(reference,1):
            page.goto(f'http://127.0.0.1:{port}/#quran/{number}:1')
            expect(page.locator('.ayah-reference').first).to_have_text(f'{number}:1')
            rendered=page.locator('.ayah-arabic').first.text_content()
            assert rendered==first,number
            assert page.locator('#quran-basmala:visible').count()==0
            assert page.locator('#quran-tools [lang=ar]:visible').first.text_content()==first,number
        assert errors == [], errors

        # Android status polling must not erase a jump destination while listening.
        native_page = browser.new_page(viewport={'width': 360, 'height': 800})
        native_page.on('pageerror', lambda error: errors.append(str(error)))
        native_page.add_init_script('''
          window.nativeState = {ready: true};
          window.AkhlaqNative = {
            version: () => 'navigation-test',
            status: () => JSON.stringify(nativeState),
            alerts: () => {},
            command: value => {
              const command = JSON.parse(value);
              if (command.action === 'play') nativeState = {ready:true, ...command, playing:command.start};
              dispatchEvent(new CustomEvent('akhlaq-native-state', {detail:nativeState}));
            },
          };
        ''')
        native_page.goto(f'http://127.0.0.1:{port}/#quran/2:15')
        native_page.locator('#quran-play').click()
        destination = native_page.locator('#quran-jump-verse')
        destination.fill('255')
        native_page.wait_for_timeout(1200)  # More than two native status polls.
        expect(destination).to_have_value('255')
        expect(destination).to_be_focused()
        native_page.evaluate("nativeState.verse=16;dispatchEvent(new CustomEvent('akhlaq-native-state',{detail:nativeState}))")
        expect(native_page.locator('.ayah[aria-current]')).to_have_attribute('data-verse', '16')
        expect(destination).to_have_value('255')
        expect(destination).to_be_focused()
        destination.fill('287')
        native_page.locator('#quran-jump button').click()
        native_page.wait_for_timeout(1200)
        expect(destination).to_have_value('287')
        expect(destination).to_have_attribute('aria-invalid', 'true')
        expect(native_page.locator('#quran-jump-status')).to_contain_text('Enter a verse from 1 to 286.')
        destination.fill('16')
        native_page.locator('#quran-jump button').click()
        expect(native_page.locator('#quran-jump-status')).to_be_empty()
        expect(destination).not_to_have_attribute('aria-invalid', 'true')
        destination.fill('255')
        native_page.locator('#quran-next').click()
        expect(destination).to_have_value('31')
        assert errors == [], errors
        browser.close()
        print('All 114 Quran openings, search, navigation and native playback editing checks passed')
finally:
    server.terminate()
    server.wait(timeout=10)
