from pypdf import PdfReader
from pathlib import Path
import json,re
def clean(t):return re.sub(r'\s+','',t)
def readrows(name):return [l.split('|') for l in Path(name+'.txt').read_text(encoding='utf8').splitlines() if l]
main=readrows('story');branch=readrows('other')
keys=['cover','map']+[r[1] for r in main]+['finish','guide','routes']+[r[1] for r in branch]
num={k:i+1 for i,k in enumerate(keys)}
p=PdfReader('checked.pdf',strict=True)
assert len(p.pages)==59
dst={i.indirect_reference.idnum:j for j,i in enumerate(p.pages,1)}
links={};textmap={};imageset=[]
for n,pg in enumerate(p.pages,1):
    refs=pg.get('/Annots',[])
    links[n]=[dst[a.get_object()['/Dest'][0].idnum] for a in refs]
    assert len(links[n])>=3
    if n>=3:assert set([2,27,28]).issubset(links[n]),(n,links[n])
    if n in range(3,26):assert n+1==links[n][0]
    textmap[n]=clean(pg.extract_text())
    assert '\ufffd' not in textmap[n] and '\0' not in textmap[n]
    if '/XObject' in pg['/Resources']:imageset.append(n)
for row in main+branch:
    k=row[1];ix=num[k];t=textmap[ix]
    for j in (2,3,4,5,6,7,9):
        assert clean(row[j]) in t,(ix,j,row[j])
    assert links[ix][0]==num[row[8]]
    if len(row)>10:assert links[ix][1]==num[row[10]]
    g=json.loads(Path(k+'.json').read_text(encoding='utf8'))
    assert g['z'][1][0]==row[4].split(' / ')[0],(ix,k,g['z'],row[4])
    assert ix in imageset
assert links[1]==[2,27,28]
assert len(imageset)==54
bookmarks=[]
def bytopic(obj):
    for el in obj:
        if isinstance(el,list):bytopic(el)
        else:bookmarks.append(p.get_destination_page_number(el)+1)
bytopic(p.outline)
assert set(bookmarks)==set(range(1,60))
print('VERIFIED',len(p.pages),'pages',len(imageset),'menu screenshots',sum(len(a) for a in links.values()),'destinations',len(bookmarks),'bookmarks')
print('File size',Path('checked.pdf').stat().st_size)
