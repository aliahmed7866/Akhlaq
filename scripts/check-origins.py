"""Public links and offline source audit. No credentials, no audio retention."""
import gzip, hashlib, json, urllib.request, urllib.parse, re
from pathlib import Path
out=Path('origin-review')
out.mkdir(exist_ok=True)
def fetch(url,limit=9000000,head=False):
    req=urllib.request.Request(url,headers={'User-Agent':'Akhlaq/3.0 (+https://github.com/aliahmed7866/Akhlaq) content verification'},method='HEAD' if head else 'GET')
    with urllib.request.urlopen(req,timeout=30) as resp:
        assert resp.url.startswith('https://')
        return dict(status=resp.status,url=resp.url.split('?')[0],mime=resp.headers.get_content_type()),resp.read(limit)
def short(url):
    meta,content=fetch(url,head=True)
    return meta
def policy():
    result,content=fetch('https://github.com/aliahmed7866/Akhlaq/blob/release/akhlaq-3.0.0/docs/PRIVACY.md')
    result['containsPolicy']=all(x in content for x in [b'Akhlaq privacy policy',b'totastudiosupport@gmail.com',b'Retention and deletion',b'25 December 2026'])
    result['signedIn']=False
    assert result['containsPolicy']
    return result
def reviewer():
    meta,page=fetch('https://github.com/aliahmed7866/Akhlaq/blob/release/akhlaq-3.0.0/docs/SERVICE-DEMO.md')
    info,preview=fetch('https://raw.githubusercontent.com/aliahmed7866/Akhlaq/refs/heads/release/akhlaq-3.0.0/docs/service-preview.webp')
    assert preview==Path('docs/service-preview.webp').read_bytes()
    assert b'service-preview.webp' in page and b'play-services.mp4' in page
    return {**meta,'signedIn':False,'previewType':info['mime'],'bytes':len(preview),'sha256':hashlib.sha256(preview).hexdigest()}
def demo():
    meta,data=fetch('https://raw.githubusercontent.com/aliahmed7866/Akhlaq/refs/heads/release/akhlaq-3.0.0/docs/play-services.mp4')
    assert data==Path('docs/play-services.mp4').read_bytes()
    return {**meta,'signedIn':False,'size':len(data),'sha256':hashlib.sha256(data).hexdigest()}
def tanzil():
    params=dict(quranType='uthmani',outType='txt-2',agree='true',marks='true',sajdah='true',tatweel='true',stanween='true')
    meta,content=fetch('https://tanzil.net/pub/download/index.php?'+urllib.parse.urlencode(params))
    rows=[s for s in content.decode('utf-8-sig').splitlines() if re.match(r'^\d+\|\d+\|',s)]
    local=json.loads(gzip.decompress(Path('data/quran.json.gz').read_bytes()))
    localrows=[f"{surah['id']}|{i}|{verse[1]}" for surah in local['chapters'] for i,verse in enumerate(surah['ayahs'],1)]
    assert len(rows)==len(localrows)==6236, ('numbered lines',len(rows),meta['mime'])
    diff=[row.split('|')[0:2] for row,before in zip(rows,localrows) if row!=before]
    return {**meta,'params':params,'verses':len(rows),'totalDifferences':len(diff),'examples':diff[:4],'sha256':hashlib.sha256(content).hexdigest()}
def adhan():
    meta,html=fetch('https://commons.wikimedia.org/wiki/File:Adhan_wiki.oga')
    url=re.search(rb'https://upload.wikimedia.org/wikipedia/commons/[a-f0-9]/[a-f0-9]{2}/Adhan_wiki.oga',html)
    assert url
    meta,data=fetch(url[0].decode())
    return {**meta,'unchanged':data==Path('public/adhan.oga').read_bytes(),'sha256':hashlib.sha256(data).hexdigest()}
checks={'privacy':policy,'demo-page':reviewer,'service-demo':demo,'arabic':tanzil,'adhan':adhan,
        'en-audio':lambda:short('https://d.quranenc.com/data/audio/english_rwwad/001001.mp3'),
        'ur-audio':lambda:short('https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/001001.mp3'),
        'ar-audio':lambda:short('https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3')}
for name,action in checks.items():
    try:
        result=action()
    except Exception as e:
        result={'unavailable':type(e).__name__+' '+str(e)[:130]}
    print(name,result)
    (out/(name+'.json')).write_text(json.dumps(result,indent=2)+'\n')
