"""Exercise the built bilingual index, topic counts, reading routes and history."""
import os, socket, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    port=sock.getsockname()[1]
server=subprocess.Popen(['node','server.mjs'],cwd=repo,env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,text=True)
try:
    assert 'Akhlaq is running' in server.stdout.readline()
    with sync_playwright() as pw:
        options=dict(args=['--no-sandbox','--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage'])
        if os.getenv('CHROMIUM_PATH'): options['executable_path']=os.environ['CHROMIUM_PATH']
        browser=pw.chromium.launch(**options)
        page=browser.new_page(viewport=dict(width=390,height=840), service_workers='block')
        requests=[]; errors=[]
        page.on('request',lambda r:requests.append(r.url))
        page.on('pageerror',lambda e:errors.append(str(e)))
        sel=page.locator
        url=f'http://127.0.0.1:{port}/'
        page.goto(url+'#home')
        expect(sel('#daily-hadith-reference')).to_contain_text('HadeethEnc')
        assert not any('/hadith-index.json' in q for q in requests)
        page.goto(url+'#learn')
        expect(sel('#topic-cards button')).to_have_count(23)
        sel('#browse-topics').click()
        for w in (320,360,390,768):
            page.set_viewport_size(dict(width=w,height=840))
            for scale in (100,150,200):
                page.evaluate("s=>document.documentElement.style.fontSize=s+'%'",scale)
                assert page.evaluate("""()=>document.documentElement.scrollWidth<=innerWidth+1 &&
                [...document.querySelectorAll('#topic-cards button span+span')].every(n=>{
                  const r=document.createRange();r.selectNodeContents(n);
                  const rect=n.getBoundingClientRect();
                  return r.getClientRects().length===1 && rect.right<=innerWidth && rect.width>0 && +n.textContent>0
                })"""),(w,scale)
        page.evaluate("document.documentElement.style.fontSize=''")
        page.set_viewport_size(dict(width=390,height=840))
        for idx in range(23):
            button=sel('#topic-cards button').nth(idx)
            topic=button.get_attribute('data-topic')
            count=button.locator('span+span').inner_text()
            button.click()
            expect(sel('#hadith-topic')).to_have_value(topic)
            expect(sel('#learn-count')).to_have_text(count+' of 1,018 hadiths')
            expect(sel('#hadith-list .hadith-tag').first).to_have_text(topic)
            sel('#browse-topics').click()
        sel('#learn-reset').click()
        sel('#learn-filters-label').click()
        sel('#learn-scope').select_option('numbered')
        sel('#hadith-order').select_option('book')
        sel('#apply-filters').click()
        expect(sel('#learn-count')).to_have_text('48 of 1,018 hadiths')
        expect(sel('[data-open-hadith]').first).to_have_attribute('data-open-hadith','4560')
        sel('[data-open-hadith]').first.click()
        expect(sel('.reader-topics button')).to_have_count(2)
        sel('#hadith-read-next').click()
        expect(sel('#hadith-reader-position')).to_have_text('2 of 48')
        page.go_back()
        expect(sel('#hadith-browse')).to_be_visible()
        expect(sel('[data-open-hadith]').first).to_be_focused()
        sel('#learn-reset').click()
        sel('#hadith-jump').select_option('50')
        expect(sel('[data-open-hadith]')).to_have_count(18)
        sel('#learn-query').fill('بخاری ۷۵۰')
        expect(sel('[data-open-hadith]')).to_have_count(1)
        sel('[data-open-hadith]').click()
        expect(sel('#hadith-10883 .edition-note')).to_contain_text('Bukhari 750')
        sel('#hadith-language').select_option('ur')
        expect(sel('.hadith-translation')).to_have_attribute('dir','rtl')
        sel('.hadith-arabic summary').click()
        expect(sel('.hadith-arabic')).to_contain_text('two editions differ')
        sel('.reader-topics button').first.click()
        expect(sel('#hadith-topic')).to_have_value('Prayer & mosques')
        expect(sel('#learn-query')).to_have_value('')
        expect(sel('#hadith-browse')).to_be_visible()
        assert not errors, errors
        browser.close()
        print('Passed deferred loading, all 23 topic counts, 12 reflow layouts, 48 numbered references, last page, Urdu digits, source differences and reading history.')
finally:
    server.terminate()
    server.wait(timeout=10)
