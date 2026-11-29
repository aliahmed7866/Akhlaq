"""Check focused Hadith reading, return paths, setup clarity and compact mobile screens."""
import os,socket,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
repo=Path(__file__).resolve().parents[1]
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
server=subprocess.Popen(['node','server.mjs'],cwd=repo,env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,text=True)
try:
 assert 'Akhlaq is running' in server.stdout.readline()
 with sync_playwright() as p:
  options={'args':['--no-sandbox','--disable-dev-shm-usage']}
  if os.getenv('CHROMIUM_PATH'):options['executable_path']=os.environ['CHROMIUM_PATH']
  browser=p.chromium.launch(**options);context=browser.new_context(viewport={'width':390,'height':844},service_workers='block')
  page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)));base=f'http://127.0.0.1:{port}/'
  output=repo/'android/app/build/streamlined-review';output.mkdir(parents=True,exist_ok=True)
  page.goto(base+'#learn');expect(page.locator('[data-open-hadith]')).to_have_count(20)
  assert page.locator('#learn-query').bounding_box()['y']<400
  # Opening a result while search is debounced must not return to browsing later.
  pending=page.locator('[data-open-hadith]').first.get_attribute('data-open-hadith')
  page.evaluate("""() => {const q=document.querySelector('#learn-query');q.value='mercy';q.dispatchEvent(new Event('input'));document.querySelector('[data-open-hadith]').click();}""")
  expect(page.locator('#hadith-'+pending+' .hadith-translation')).to_be_visible();page.wait_for_timeout(200)
  expect(page.locator('#hadith-browse')).to_be_hidden();page.locator('#hadith-back').click();expect(page.locator('#hadith-browse')).to_be_visible()
  page.locator('#learn-query').fill('mercy');page.locator('#learn-query').press('Enter')
  expect(page.locator('#learn-query')).not_to_be_focused()
  before=page.locator('[data-open-hadith]').evaluate_all('(es)=>es.map(e=>e.dataset.openHadith)');assert len(before)>1
  first=before[0];page.locator('[data-open-hadith]').first.click()
  expect(page.locator('#hadith-list > article')).to_have_count(1)
  expect(page.locator('#hadith-browse')).to_be_hidden()
  expect(page.locator('#hadith-'+first+' .hadith-translation')).to_be_visible()
  expect(page.locator('.hadith-sources')).not_to_have_attribute('open','')
  expect(page.locator('#hadith-read-previous')).to_be_disabled()
  page.locator('#hadith-read-next').click();expect(page.locator('#hadith-'+before[1]+' .hadith-translation')).to_be_visible()
  page.locator('#hadith-read-previous').click();expect(page.locator('#hadith-'+first+' .hadith-translation')).to_be_visible()
  page.locator('#hadith-back').click();expect(page.locator('#hadith-browse')).to_be_visible();expect(page.locator('#learn-query')).to_have_value('mercy')
  assert page.locator('[data-open-hadith]').evaluate_all('(es)=>es.map(e=>e.dataset.openHadith)')==before
  expect(page.locator('[data-open-hadith="'+first+'"]').first).to_be_focused()
  page.locator('#learn-reset').click();page.locator('#hadith-next').click();expect(page.locator('#hadith-page')).to_have_text('Page 2 of 51')
  second=page.locator('[data-open-hadith]').first.get_attribute('data-open-hadith');page.locator('[data-open-hadith]').first.click()
  expect(page.locator('#hadith-'+second+' .hadith-translation')).to_be_visible();page.go_back()
  expect(page.locator('#hadith-page')).to_have_text('Page 2 of 51')
  expect(page.locator('[data-open-hadith="'+second+'"]')).to_be_focused()
  page.goto(base+'#learn/hadith/5351');page.locator('#hadith-language').select_option('ur');expect(page.locator('.hadith-translation')).to_have_attribute('dir','rtl')
  page.reload();expect(page.locator('.hadith-translation')).to_have_attribute('lang','ur');page.locator('#hadith-language').select_option('en')
  page.screenshot(path=str(output/'hadith-reading.png'))
  page.goto(base+'#learn');page.screenshot(path=str(output/'hadith-browse.png'))
  page.goto(base+'#qibla');expect(page.locator('#qibla-setup')).to_be_visible();expect(page.locator('#compass-stage')).to_be_hidden()
  page.get_by_role('link',name='Enter location manually',exact=True).click()
  expect(page.locator('#manual-location')).to_have_attribute('open','')
  page.locator('[name=latitude]').fill('53.4808');page.locator('[name=longitude]').fill('-2.2426');page.locator('[name=zone]').fill('Europe/London')
  page.get_by_role('button',name='Save location & settings',exact=True).click()
  expect(page.locator('#qibla')).to_be_visible();expect(page.locator('#qibla-setup')).to_be_hidden();expect(page.locator('#compass')).to_be_enabled()
  page.goto(base+'#home');page.screenshot(path=str(output/'today.png'))
  page.locator('#open-explore').click();expect(page.locator('#explore-query')).not_to_be_focused();expect(page.locator('#close-explore')).to_be_focused()
  page.screenshot(path=str(output/'explore.png'));page.locator('#close-explore').click()
  # Both browsing and reading need to reflow, including large text and long titles.
  failures=[]
  for width,height in [(320,640),(390,844),(844,390)]:
   page.set_viewport_size({'width':width,'height':height})
   for theme in ['dark','light']:
    for scale in [100,200]:
     page.evaluate('([t,s])=>{document.documentElement.dataset.theme=t;document.documentElement.style.fontSize=16*s/100+"px"}',[theme,scale])
     for route in ['learn','learn/hadith/5351','learn/hadith/'+second,'qibla']:
      page.goto(base+'#'+route)
      if route.startswith('learn/hadith'):expect(page.locator('.hadith-translation')).to_be_visible()
      else:expect(page.locator('#'+route)).to_be_visible()
      if page.evaluate('document.documentElement.scrollWidth>innerWidth+1'):failures.append((width,theme,scale,route))
  assert not failures,failures
  assert not errors,errors
  browser.close();print('Passed focused reader, filtered next/previous, search/page restoration, browser Back, language persistence, first-location setup, Explore focus and 48 mobile/landscape reader layouts.')
finally:server.terminate();server.wait(timeout=10)
