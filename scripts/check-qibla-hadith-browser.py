"""Qibla marker geometry, freshness, citations and offline Hadith reading regression."""
import os, socket, subprocess, json, gzip
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
repo=Path(__file__).resolve().parents[1]
with socket.socket() as s:s.bind(('127.0.0.1',0));port=s.getsockname()[1]
server=subprocess.Popen(['node','server.mjs'],cwd=repo,env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,text=True)
try:
 assert 'Akhlaq is running' in server.stdout.readline()
 with sync_playwright() as p:
  opts={'args':['--no-sandbox','--disable-dev-shm-usage']}
  if os.getenv('CHROMIUM_PATH'):opts['executable_path']=os.environ['CHROMIUM_PATH']
  browser=p.chromium.launch(**opts);page=browser.new_page(viewport={'width':390,'height':844},service_workers='block');errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.add_init_script('''window.copied='';window.buzz=0;window.AkhlaqNative={compass:()=>{},qiblaAligned:()=>buzz++,copyText:t=>copied=t};
  localStorage.setItem('akhlaq.settings.v1',JSON.stringify({latitude:53.4808,longitude:-2.2426,zone:'Europe/London',locationReady:true,locatedAt:Date.now(),locationAccuracy:10,method:'MoonsightingCommittee',madhab:'hanafi'}));''')
  base=f'http://127.0.0.1:{port}/'
  page.goto(base+'#learn/hadith/5351');card=page.locator('#hadith-5351')
  expect(card.locator('.hadith-translation')).to_be_visible()
  expect(card.locator('.hadith-sources')).not_to_have_attribute('open','')
  expect(card.get_by_role('link',name='Publisher source ↗',exact=True)).to_be_hidden()
  card.get_by_role('button',name='Copy text & source').click()
  assert 'https://hadeethenc.com/en/browse/hadith/5351' in page.evaluate('copied')
  assert 'https://sunnah.com/bukhari:6114' in page.evaluate('copied')
  card.locator('.hadith-sources > summary').click()
  expect(card.get_by_role('link',name='Publisher source ↗',exact=True)).to_be_visible()
  page.get_by_text('Reading options',exact=True).click();page.locator('#hadith-size').select_option('extra');page.locator('#hadith-arabic').check()
  expect(card.locator('.hadith-arabic p')).to_be_visible();page.reload()
  expect(page.locator('#hadith-size')).to_have_value('extra');expect(page.locator('#hadith-resume')).to_have_attribute('href','#learn/hadith/5351')
  expect(page.locator('#hadith-5351 .hadith-arabic p')).to_be_visible()
  # Body-only text search must find an entry outside the twelve everyday selections.
  index=json.loads(gzip.decompress((repo/'data/hadith-index.json.gz').read_bytes()))
  extra=next(h for h in index['hadiths'] if not h['featured'])
  rows=json.loads(gzip.decompress((repo/('data/hadith/'+extra['chunk']+'.json.gz')).read_bytes()))['hadiths']
  text=next(h for h in rows if h['id']==extra['id'])['translations']['en']['hadith_text']
  phrase=' '.join(text.split()[-8:])
  page.locator('#hadith-back').click()
  page.locator('#learn-query').fill(phrase);page.locator('#learn-query').press('Enter')
  expect(page.locator('#hadith-'+extra['id'])).to_be_visible();expect(page.locator('#learn-query')).not_to_be_focused()
  page.goto(base+'#learn/hadith/missing');expect(page.locator('#hadith-route-status')).to_contain_text('not in the offline collection')
  page.goto(base+'#qibla')
  # Match the actual settings key through the app's manual coordinate form if needed.
  if page.locator('#compass').is_disabled():
   page.goto(base+'#settings');page.locator('#manual-location > summary').click()
   page.locator('[name=latitude]').fill('53.4808');page.locator('[name=longitude]').fill('-2.2426');page.locator('[name=zone]').fill('Europe/London')
   page.get_by_role('button',name='Save location & settings',exact=True).click();page.goto(base+'#qibla')
  page.locator('#compass').click()
  # Qibla bearing/declination come from engine, identical input as app settings.
  heading=page.evaluate('''()=>{const b=document.querySelector('#bearing').textContent;const m=document.querySelector('#magnetic').textContent;return parseFloat(m);}''')
  def sample(h,**kwargs):page.evaluate('d=>dispatchEvent(new CustomEvent("akhlaq-heading",{detail:d}))',{'magneticHeading':h,'beta':0,'gamma':0,'accuracyStatus':3,'headingAccuracy':3,'screenRotation':0,**kwargs})
  for _ in range(14):sample(heading);page.wait_for_timeout(80)
  expect(page.locator('#compass-turn')).to_have_text('Facing Qibla');assert page.evaluate('buzz')==1
  expect(page.locator('.qibla-marker')).to_be_visible();expect(page.locator('.qibla-marker strong')).to_have_text('QIBLA')
  out=repo/'android/app/build/qibla-hadith-review';out.mkdir(parents=True,exist_ok=True)
  page.screenshot(path=str(out/'qibla-aligned.png'),full_page=True)
  for angle in [0,45,90,135,180,225,270,315]:
   sample((heading-angle)%360)
   page.wait_for_timeout(80)
   assert page.locator('.qibla-marker').evaluate('e=>{const a=e.getBoundingClientRect(),b=document.querySelector("#compass-dial").getBoundingClientRect();return a.left>=b.left-40&&a.right<=b.right+40&&a.width>=60;}')
  sample(heading,magneticAccuracy=0);expect(page.locator('#needle')).to_be_hidden();expect(page.locator('#compass-turn')).to_have_text('Calibrate compass')
  sample(heading,sampleTime=1000);expect(page.locator('#needle')).to_be_visible()
  page.wait_for_timeout(900);sample(heading,sampleTime=1000);page.wait_for_timeout(700)
  expect(page.locator('#needle')).to_be_hidden();expect(page.locator('#compass-quality')).to_have_text('Readings paused')
  page.locator('#compass').click();page.locator('#compass').click();sample((heading-60)%360)
  page.screenshot(path=str(out/'qibla-turn.png'),full_page=True)
  page.goto(base+'#learn/hadith/5351');page.get_by_text('Reading options',exact=True).click();page.locator('#hadith-size').select_option('standard')
  page.screenshot(path=str(out/'hadith-reader.png'),full_page=True)
  assert not errors,errors
  browser.close();print('Passed marker visibility, alignment buzz, stale/replayed readings, magnetometer calibration, hidden citations, copying with source, full-text search, reading preferences, resume and missing routes.')
finally:server.terminate();server.wait(timeout=10)
