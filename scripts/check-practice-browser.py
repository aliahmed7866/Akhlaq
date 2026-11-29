"""Practice persistence regressions. CHROMIUM_PATH=/usr/bin/chromium python scripts/check-practice-browser.py"""
import os
import json
from pathlib import Path
import socket
import subprocess
from playwright.sync_api import sync_playwright, expect

repo = Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
server = subprocess.Popen(['node', 'server.mjs'], cwd=repo, env={**os.environ, 'PORT': str(port)}, stdout=subprocess.PIPE, text=True)
try:
    assert 'Akhlaq is running' in server.stdout.readline()
    with sync_playwright() as p:
        launch = {'args': ['--no-sandbox', '--no-zygote', '--single-process', '--disable-gpu', '--disable-dev-shm-usage']}
        if os.getenv('CHROMIUM_PATH'):
            launch['executable_path'] = os.environ['CHROMIUM_PATH']
        browser = p.chromium.launch(**launch)
        context = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
        context.add_init_script('''
          window.buzzes = [];
          navigator.vibrate = duration => { buzzes.push(duration); return true; };
          window.originalSetItem = Storage.prototype.setItem;
          window.failPracticeSave = false;
          Storage.prototype.setItem = function(key, value) {
            if (failPracticeSave && key.startsWith('akhlaq.practice.v1.')) throw new DOMException('Full', 'QuotaExceededError');
            return originalSetItem.call(this, key, value);
          };
        ''')
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{port}/#practice')
        reflection = page.locator('textarea[name="reflection"]')
        expect(reflection).to_be_visible()
        today_label = page.locator('#practice-date').inner_text()
        reflection.fill('A quiet moment today')
        expect(page.locator('#save-status')).to_have_text('Saved on this device')
        key = page.evaluate("Object.keys(localStorage).find(k => k.startsWith('akhlaq.practice.v1.'))")
        assert key
        assert page.evaluate('(key) => JSON.parse(localStorage.getItem(key)).reflection', key) == 'A quiet moment today'
        page.reload()
        expect(reflection).to_have_value('A quiet moment today')

        # A save of a reflection must preserve changes made by another tab.
        reflection.fill('Saved without replacing other activity')
        page.evaluate('''key => {
          const entry = JSON.parse(localStorage.getItem(key));
          entry.fajr = true; entry.counters = {subhanallah:{count:12,goal:33}};
          localStorage.setItem(key, JSON.stringify(entry));
        }''', key)
        expect(page.locator('#save-status')).to_have_text('Saved on this device')
        saved = page.evaluate('key => JSON.parse(localStorage.getItem(key))', key)
        assert saved['fajr'] is True and saved['counters']['subhanallah']['count'] == 12
        # Toggling a habit must also preserve another tab's prayer changes despite stale controls.
        page.locator('input[name="kindness"]').check()
        saved = page.evaluate('key => JSON.parse(localStorage.getItem(key))', key)
        assert saved['fajr'] is True and saved['kindness'] is True

        # A draft follows its own date when the user moves back before the timer fires.
        reflection.fill('Today before switching')
        page.locator('#earlier').click()
        yesterday_label = page.locator('#practice-date').inner_text()
        assert yesterday_label != today_label
        reflection.fill('Yesterday reflection')
        expect(page.locator('#save-status')).to_have_text('Saved on this device')
        page.locator('#today').click()
        expect(reflection).to_have_value('Today before switching')

        # Storage failure cannot claim success, erase the draft or leave an unsaved checked habit.
        page.evaluate('failPracticeSave = true')
        reflection.fill('Keep this draft after a failed save')
        expect(page.locator('#save-status')).to_contain_text('Not saved.')
        page.locator('#earlier').click()
        page.locator('#today').click()
        expect(reflection).to_have_value('Keep this draft after a failed save')
        page.locator('input[name="quran"]').click()
        expect(page.locator('input[name="quran"]')).not_to_be_checked()
        expect(page.locator('#save-status')).to_contain_text('Not saved.')
        page.evaluate("location.hash = '#settings'")
        page.locator('#export-backup').evaluate("button => button.closest('details').open = true")
        with page.expect_download() as pending_download:
            page.locator('#export-backup').click()
        exported = json.loads(Path(pending_download.value.path()).read_text())
        assert exported['entries'][key.removeprefix('akhlaq.practice.v1.')]['reflection'] == 'Keep this draft after a failed save'
        page.evaluate("location.hash = '#practice'")
        page.evaluate('failPracticeSave = false')
        page.locator('#practice-form button[type="submit"]').click()
        expect(page.locator('#save-status')).to_have_text('Saved on this device')
        page.reload()
        expect(reflection).to_have_value('Keep this draft after a failed save')

        # Backgrounding flushes a fresh draft immediately.
        reflection.fill('Saved when backgrounded')
        page.evaluate("dispatchEvent(new Event('pagehide'))")
        assert page.evaluate('key => JSON.parse(localStorage.getItem(key)).reflection', key) == 'Saved when backgrounded'

        # Save during a held pointer: status and summary reflow must not move the date target.
        # 340px used to add 32px through status wrapping; 390px matches the main mobile fixture.
        page.locator('#practice details > summary').click()
        for width in [390, 340]:
            page.set_viewport_size({'width': width, 'height': 844})
            page.evaluate('''key => {
              for (const name of Object.keys(localStorage).filter(k => k.startsWith('akhlaq.practice.v1.'))) {
                const entry = JSON.parse(localStorage.getItem(name)); entry.reflection = '';
                localStorage.setItem(name, JSON.stringify(entry));
              }
              dispatchEvent(new StorageEvent('storage', {key}));
            }''', key)
            expect(page.locator('#week-totals')).to_contain_text('0 reflections')
            first_day = page.locator('#week-practice button').first
            first_day.scroll_into_view_if_needed()
            target_day = first_day.get_attribute('data-day')
            # Keep the cursor on the button while creating a pending draft without scrolling.
            point = page.evaluate("""() => {
              const field = document.querySelector('textarea[name="reflection"]');
              field.focus({preventScroll:true}); field.value = 'Save while choosing a day ' + innerWidth;
              field.dispatchEvent(new Event('input', {bubbles:true}));
              const r = document.querySelector('#week-practice button').getBoundingClientRect();
              return {x:r.x+r.width/2, y:r.y+r.height/2, top:r.top};
            }""")
            page.mouse.move(point['x'], point['y'])
            page.mouse.down()
            # Blur persists the text before release, even while feedback is deferred.
            page.wait_for_function('(key) => JSON.parse(localStorage.getItem(key)).reflection === "Save while choosing a day " + innerWidth', arg=key)
            after = first_day.bounding_box()
            assert abs(after['y'] - point['top']) < 1, (width, point, after)
            page.mouse.up()
            expect(first_day).to_have_attribute('aria-current', 'date')
            expect(page.locator('#practice-date')).not_to_have_text(today_label)
            expect(first_day).to_be_focused()
            expect(page.locator('#week-totals')).to_contain_text('1 reflection')
            assert first_day.get_attribute('data-day') == target_day
            page.locator('#today').click()
        page.set_viewport_size({'width': 390, 'height': 844})

        # Practice opens the selected historical count; Today opens today's count.
        page.locator('#earlier').click()
        page.locator('#practice a[href="#dhikr"]').click()
        expect(page.locator('#dhikr-date')).to_have_text(yesterday_label)
        expect(page.locator('#dhikr-count')).to_have_text('0')
        expect(page.locator('#dhikr-reset')).to_be_disabled()
        page.evaluate("location.hash = '#home'")
        expect(page.locator('#salah')).to_be_visible()
        page.locator('[data-page="home"] a[href="#dhikr"]').first.click()
        expect(page.locator('#dhikr-date')).to_have_text(today_label)
        expect(page.locator('#dhikr-count')).to_have_text('12')

        # Haptics are opt-in and fire once when crossing the saved goal, never on failed saves.
        expect(page.locator('#dhikr-haptics')).not_to_be_checked()
        page.locator('#dhikr-haptics').check()
        page.evaluate('''key => {
          const entry = JSON.parse(localStorage.getItem(key));entry.counters.subhanallah.count = 32;
          localStorage.setItem(key, JSON.stringify(entry));
          dispatchEvent(new StorageEvent('storage', {key}));
        }''', key)
        page.evaluate('failPracticeSave = true')
        page.locator('#dhikr-add').click()
        expect(page.locator('#dhikr-count')).to_have_text('32')
        assert page.evaluate('buzzes.length') == 0
        page.evaluate('failPracticeSave = false')
        page.locator('#dhikr-add').click()
        expect(page.locator('#dhikr-progress-text')).to_have_text('Target reached')
        assert page.evaluate('buzzes.length') == 1
        page.locator('#dhikr-add').click()
        assert page.evaluate('buzzes.length') == 1
        page.locator('#dhikr-type').select_option('alhamdulillah')
        page.reload()
        expect(page.locator('#dhikr-type')).to_have_value('alhamdulillah')
        expect(page.locator('#dhikr-haptics')).to_be_checked()
        assert not errors, errors
        browser.close()

        # The Android counter has its own vibration bridge; compass alignment is never called.
        browser = p.chromium.launch(**launch)
        native_page = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
        native_page.on('pageerror', lambda error: errors.append(str(error)))
        native_page.add_init_script('''
          window.nativeBuzzes = 0; window.qiblaCalls = 0; window.browserBuzzes = 0;
          navigator.vibrate = () => { browserBuzzes++; return true; };
          window.AkhlaqNative = {
            status: () => JSON.stringify({ready:false}), command: () => {},
            practiceTargetReached: () => nativeBuzzes++,
            qiblaAligned: () => { qiblaCalls++; throw new Error('Compass must not run for dhikr'); },
          };
        ''')
        native_page.goto(f'http://127.0.0.1:{port}/#dhikr')
        expect(native_page.locator('#dhikr-haptics')).to_be_enabled()
        native_page.locator('#dhikr-haptics').check()
        # A fresh fixture reaches the target using actual interactions.
        for _ in range(33):
            native_page.locator('#dhikr-add').click()
        assert native_page.evaluate('[nativeBuzzes, qiblaCalls, browserBuzzes]') == [1, 0, 0]
        native_page.locator('#dhikr-add').click()
        assert native_page.evaluate('nativeBuzzes') == 1
        assert not errors, errors
        browser.close()

        # Older APKs must not pretend the WebView browser vibration API is a native bridge.
        # Browsers without vibration support likewise disable the optional toggle.
        for native_fixture in [True, False]:
            browser = p.chromium.launch(**launch)
            unsupported = browser.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
            unsupported.on('pageerror', lambda error: errors.append(str(error)))
            if native_fixture:
                unsupported.add_init_script('''
                  navigator.vibrate = () => { throw new Error('Do not use WebView fallback'); };
                  window.AkhlaqNative = { status:()=>JSON.stringify({ready:false}), command:()=>{}, qiblaAligned:()=>{} };
                ''')
            else:
                unsupported.add_init_script('navigator.vibrate = undefined')
            unsupported.goto(f'http://127.0.0.1:{port}/#dhikr')
            expect(unsupported.locator('#dhikr-haptics')).to_be_disabled()
            assert not errors, errors
            browser.close()
        print('Practice browser checks passed: autosave, storage failures, concurrent updates, day navigation and dhikr preferences.')
finally:
    server.terminate()
    server.wait(timeout=10)
