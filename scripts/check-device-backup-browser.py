"""Full-backup UI, existing-day summary and failed-file regression checks."""
import os, json, socket, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
repo=Path(__file__).resolve().parents[1]
with socket.socket() as s: s.bind(('127.0.0.1',0)); port=s.getsockname()[1]
server=subprocess.Popen(['node','server.mjs'],cwd=repo,env={**os.environ,'PORT':str(port)},stdout=subprocess.PIPE,text=True)
try:
 assert 'Akhlaq is running' in server.stdout.readline()
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
  page=browser.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(f'http://127.0.0.1:{port}/#settings');page.locator('#device-backup-settings summary').click()
  fixture={'app':'akhlaq','version':2,'records':{'akhlaq.appearance.v1':{'theme':'light'},'akhlaq.practice.v1.2026-12-01':{'reflection':'Backup check'},'akhlaq.reader.v1':{'bookmarks':[1]}}}
  page.locator('#device-backup-file').set_input_files({'name':'full.json','mimeType':'application/json','buffer':json.dumps(fixture).encode()})
  expect(page.locator('#device-backup-status')).to_contain_text('3 saved records')
  expect(page.locator('#restore-device-backup')).to_be_disabled()
  page.locator('#device-backup-confirm').check();page.locator('#restore-device-backup').click()
  expect(page.locator('#device-backup-status')).to_contain_text('3 records restored')
  assert page.evaluate("JSON.parse(localStorage.getItem('akhlaq.practice.v1.2026-12-01')).reflection")=='Backup check'
  page.locator('#device-backup-reload').click();expect(page.locator('html')).to_have_attribute('data-theme','light')
  page.locator('#device-backup-settings summary').click()
  with page.expect_download() as download:page.locator('#export-device-backup').click()
  value=json.loads(Path(download.value.path()).read_text());assert value['records']['akhlaq.reader.v1']['bookmarks']==[1]
  page.locator('#device-backup-file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'{bad'})
  expect(page.locator('#device-backup-status')).to_contain_text('not valid JSON');expect(page.locator('#restore-device-backup')).to_be_disabled()
  page.locator('#backup-settings summary').click()
  practice={'version':1,'entries':{'2026-12-01':{'reflection':'Should not replace'},'2026-12-02':{'reflection':'New day'}}}
  page.locator('#backup-file').set_input_files({'name':'practice.json','mimeType':'application/json','buffer':json.dumps(practice).encode()})
  page.locator('#import-backup').click();expect(page.locator('#backup-status')).to_have_text('1 day restored. 1 existing day kept unchanged.')
  assert page.evaluate("JSON.parse(localStorage.getItem('akhlaq.practice.v1.2026-12-01')).reflection")=='Backup check'
  for width in [320,390,800]:
   page.set_viewport_size({'width':width,'height':640});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
  assert not errors,errors
  browser.close();print('PASS full backup round-trip, consent, reload, bookmark preservation, malformed-file rejection, practice merge summary and three widths.')
finally:server.terminate();server.wait(timeout=10)
