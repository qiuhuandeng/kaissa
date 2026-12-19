from pathlib import Path
import json,re,math
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import landscape,A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
for nm,face in [('M','msyh.ttc'),('B','msyhbd.ttc'),('R','arial.ttf'),('D','arialbd.ttf')]:
    fm.registerFont(TTFont(nm,'C:/Windows/Fonts/'+face,subfontIndex=0))
W,H=1120,838
dst=(Path('../../../output/pdf')/'航服业务操作手册.pdf').resolve()
dst.parent.mkdir(parents=True,exist_ok=True)
c=canvas.Canvas('instructions.pdf',pagesize=(W,H),pageCompression=1,lang='zh-CN')
c.setCreator('凯撒旅游 · 航服中心')
c.setTitle('航服业务操作手册｜从购票需求到财务凭证')
c.setAuthor('凯撒旅游 · 航服中心')
c.setSubject('按一笔现结散客订单的办理顺序，说明岗位交接、操作和例外情形')
c.setViewerPreference('DisplayDocTitle','true')
C=HexColor
navy='#112C49'; ink='#193450'; muted='#506882';light='#D9E3EE';white='#FFFFFF';aqua='#008375';blue='#2157BA';orange='#D95B2B';hint='#F1F6FA'
def tx(x,y,t,s=11,co=ink,f='M',al='left'):
    c.setFont(f,s);c.setFillColor(C(co));getattr(c,{'left':'drawString','center':'drawCentredString','right':'drawRightString'}[al])(x,H-y,t)
def tw(t,s=11,f='M'):return fm.stringWidth(t,f,s)
def line(x,y,u,v,co=light,sw=.7):
    c.setStrokeColor(C(co));c.setLineWidth(sw);c.line(x,H-y,u,H-v)
def box(x,y,w,h,co='',r=0,b='',bw=.7):
    if co:c.setFillColor(C(co))
    if b:c.setStrokeColor(C(b));c.setLineWidth(bw)
    c.roundRect(x,H-y-h,w,h,r,fill=int(bool(co)),stroke=int(bool(b)))
def disk(x,y,r,co):
    c.setFillColor(C(co));c.circle(x,H-y,r,fill=1,stroke=0)
def wrap(t,w,s,f):
    lines=[];st=''
    for tok in re.findall(r'[0-9a-zA-Z][0-9a-zA-Z.,/\-%]*|.',t):
        if st and tw(st+tok,s,f)>w:
            if tok[0] in '，。；、！？」）】％：”》' or st[-1] in '「（【“《':
                tail=re.search(r'[0-9A-Za-z][A-Za-z0-9.,/%]*$',st)
                pos=tail.start() if tail and tail.start()>0 else len(st)-1
                lines.append(st[:pos]);st=st[pos:]+tok
            else:lines.append(st);st=tok.lstrip()
        else:st+=tok
    return lines+[st] if st else lines
def para(x,y,t,w,s=11.4,ld=17,co=ink,f='M',mx=4):
    lines=wrap(t,w,s,f)
    while len(lines)>mx and s>13.70:
        s-=.15;lines=wrap(t,w,s,f)
    if len(lines)>mx or s<13.8:print('OVER',page,len(lines),s,t)
    for i,j in enumerate(lines):tx(x,y+ld*i,j,s,co,f)
    return len(lines)

def readrows(name):
    return [r.split('|') for r in Path(name+'.txt').read_text(encoding='utf8').splitlines() if r.strip()]
main=readrows('story');branch=readrows('other')
keys=['cover','map']+[r[1] for r in main]+['finish','guide','routes']+[r[1] for r in branch]
num={k:i+1 for i,k in enumerate(keys)};total=len(keys)
chapters={'1':'接到委托，确认订单','2':'客户付款，财务核款','3':'出票、交付与日终核对','4':'确认这单业务的收入和成本','5':'核采购账单和应缴金额','6':'财务收尾','A':'企业客户按月结账','B':'团队集中购票','C':'先采购机位，再分给团期','D':'出票或采购渠道不同','E':'行程变化或费用有调整','F':'办理中遇到问题'}
def arr(x,y,co):
    line(x-5,y-5,x,y,co,1.55);line(x-5,y+5,x,y,co,1.55)
def linkrow(x,y,w,d,tt,aco=blue,bg=hint):
    box(x,y,w,44,bg,5);tx(x+12,y+27,tt,14.1,aco,'B')
    tx(x+w-34,y+28,str(num[d]).zfill(2),14.2,aco,'D','right')
    arr(x+w-15,y+22,aco)
    assert tw(tt,14.1,'B')<w-75,(tt,page)
def drawshot(k):
    o=json.loads(Path(k+'.json').read_text(encoding='utf8'));w=o['w'];h=o['h']
    assert len(o['z'])>=2 and all(a[2]+a[4]<=h+1 for a in o['z']),(k,o)
    scale=min(1031/w,468/h);ww=w*scale;hh=h*scale
    x=(W-ww)/2;y=145+(468-hh)/2
    box(x-1.3,y-1.3,ww+2.6,hh+2.6,white,2.5,'#CDDBE8',1.1)
    c.drawImage(k+'.png',x,H-y-hh,ww,hh,mask='auto')
    for _,a,b,u,v in o['z'][1:2]:
        box(x+a*scale+1,y+b*scale+1,u*scale-2,v*scale-2,'',3,'#1763EB',1.9)
    marks=o['targets']
    if k=='bspnew':marks=[[572,109,917,37],[570,218,378,56]]
    if k=='second':marks=[marks[-1],[1180,463,127,32]]
    if k=='alloc':marks=marks[:1]
    if k=='precheck':marks=[[a,b-3,min(u,153),56] for a,b,u,v in marks if u>150]
    for a,b,u,v in marks:
        if u>w*.44 and k!='bspnew':u=122
        if b+v>h-3:v=h-b-3
        box(x+a*scale-2.2,y+b*scale-1.8,u*scale+4.4,v*scale+3.6,'',3,'#E05620',1.6)
def task(r):
    global page
    ch,key,title,role,where,ctx,action,out,d,nx,*other=r
    page=num[key]
    ismain=ch.isnumeric();cs=blue if ismain else aqua
    chap=('正常流程   /   '+ch+'    ' if ismain else '其他情况   /   '+ch+'    ')+chapters[ch]
    if where.startswith(('收款与','付款与','银行对','发票','凭证')):center='财务  /  航服财务'
    elif where.startswith('团期'):center='履约'
    elif where.startswith('待我'):center='审批'
    elif where.startswith(('业务结算','采购对账','内部对账','客户对账')):center='航服  /  结算与对账'
    else:center='航服  /  航服业务'
    path=center+'  /  '+where.replace(' / ','  /  ')
    box(42,21,5,17,cs,1.5);tx(56,35,chap,14,cs,'B')
    tx(W-42,35,path,14,muted,'M','right');line(42,49,W-42,49)
    tx(42,86,title,25.3,navy,'B');tx(W-42,85,'经办    '+role,14.9,cs,'B','right')
    assert tw(title,25.3,'B')+tw(role,14.9,'B')<941
    para(43,116,ctx,1031,15.45,20,ink,'M',2)
    drawshot(key)
    line(42,626,W-42,626)
    for i,(label,text) in enumerate([('怎么操作',action),('办完看什么',out)]):
        x=43+i*531;tx(x,650,label,16,cs,'B')
        para(x,675,text,499,15.3,21.9,ink,'M',4)
    line(558,640,558,744,light)
    if other:
        linkrow(42,740,600,d,('下一步    /    ' if ismain else '接着办    /    ')+nx,cs)
        linkrow(653,740,425,other[0],other[1],aqua,'#EAF7F4')
    else:linkrow(42,740,1036,d,('下一步    /    ' if ismain else '接着办    /    ')+nx,cs)
    line(42,791,W-42,791)
    tx(42,817,'凯撒旅游    /    航服业务操作手册',12,muted)
    for x,st in [(398,'正常流程'),(530,'其他情况'),(661,'对账怎么选')]:tx(x,817,st,12.8,blue,'B')
    tx(W-42,817,f'{page:02d}    /    {total:02d}',13,navy,'D','right');c.showPage()
for r in main+branch:task(r)
c.save()
from pypdf import PdfReader,PdfWriter
from pypdf.generic import NameObject
source=PdfReader('review-copy.pdf')
tasks=PdfReader('instructions.pdf')
from pypdf.annotations import Link
w=PdfWriter()
w.add_metadata(dict(source.metadata))
idx={p.indirect_reference.idnum:i for i,p in enumerate(source.pages)}
task_dict={num[r[1]]-1:q for q,r in enumerate(main+branch)}
for j,p in enumerate(source.pages):
    w.add_page(tasks.pages[task_dict[j]] if j in task_dict else p,excluded_keys=('/Annots',))
for j,p in enumerate(source.pages):
    for t in p.get('/Annots',[]):
        a=t.get_object()
        w.add_annotation(page_number=j,annotation=Link(rect=list(a['/Rect']),target_page_index=idx[a['/Dest'][0].idnum]))
for pp in w.pages:
    for an in pp.get('/Annots',[]):
        dest=an.get_object()['/Dest']
        if isinstance(dest[0],int):
            dest[0]=w.pages[int(dest[0])].indirect_reference
chapter_titles={num[r[1]]-1:r[2] for r in main+branch}
def copy_outline(items,parent=None):
    for it in items:
        if isinstance(it,list):copy_outline(it,prev)
        else:
            to=source.get_destination_page_number(it)
            prev=w.add_outline_item(chapter_titles.get(to,it.title) if parent is not None else it.title,to,parent=parent,is_open=False)
copy_outline(source.outline)
assert len(w.pages)==59
w.write('checked.pdf')
print('done',len(w.pages))
