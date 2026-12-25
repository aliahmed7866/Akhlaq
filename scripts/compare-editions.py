"""Compare official CSV editions with the offline corpus. Never change the built app."""
import csv, gzip, hashlib, io, json, re, urllib.request
from pathlib import Path

out = Path('edition-review')
out.mkdir(exist_ok=True)
def read(name):
    return json.loads(gzip.decompress(Path('data',name+'.json.gz').read_bytes()))

def download(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Akhlaq/3.0 (+https://github.com/aliahmed7866/Akhlaq) publisher edition comparison', 'Accept': 'text/csv, application/octet-stream, */*'}), timeout=65) as response:
        data = response.read(128 * 1024 * 1024)
    rows = csv.reader(io.StringIO(data.decode('utf-8-sig'),newline=''))
    notice = next(rows)[0]
    return notice, next(rows), rows, hashlib.sha256(data).hexdigest()

def quran(key):
    release = {'english_rwwad':'1.0.22','urdu_junagarhi':'1.1.3'}[key]
    notice, fields, rows, digest = download(f'https://quranenc.com/downloads/csv/{key}_v{release}-csv.1.csv')
    assert fields == ['id','sura','aya','translation','footnotes'] and key in notice
    version = re.search(r'\((v[\d.]+-csv\.\d+)\)', notice)[1]
    q = read('quran')
    urdu = read('urdu')['verses'] if key=='urdu_junagarhi' else None
    changes = {}
    for ch in q['chapters']:
        for i, verse in enumerate(ch['ayahs'],1):
            row = next(rows)
            assert len(row)==5 and row[:3]==list(map(str,[verse[0],ch['id'],i])) and row[3]
            before = urdu[verse[0]-1] if urdu else verse[2:]
            if row[3:] != before:
                changes[str(verse[0])] = row[3:]
    assert next(rows,None) is None and verse[0]==6236
    print(key, version, len(changes),'changed rows',digest)
    return dict(version=version,notice=notice,sha256=digest,changes=changes)

def hadith(lang):
    notice,fields,rows,digest=download('https://hadeethenc.com/en/browse/download/'+lang+'/csv')
    all_rows = {r[0]: dict(zip(fields,r,strict=True)) for r in rows}
    changes=[]
    catalog=read('hadith-index')
    for c in catalog['chunks']:
        for entry in read('hadith/'+c)['hadiths']:
            source=all_rows.get(entry['id'])
            if entry['translations'][lang] != source:
                changes.append(entry['id'])
    print(lang, digest, len(changes),'changed or missing records')
    return dict(notice=notice,sha256=digest,changes=changes)

for key in ['english_rwwad','urdu_junagarhi','en','ur']:
    try:
        info = hadith(key) if len(key)==2 else quran(key)
        (out/(key+'.json')).write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
    except Exception as e:
        (out/(key+'.unavailable')).write_text(type(e).__name__+' '+str(e)[:120]+'\n')
        print('::warning::Could not compare',key,type(e).__name__,str(e)[:120])
