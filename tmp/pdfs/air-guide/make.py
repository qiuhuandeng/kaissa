from pathlib import Path
import json,re,math
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import landscape,A4
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
for nm,face in [('M','msyh.ttc'),('B','msyhbd.ttc'),('R','arial.ttf'),('D','arialbd.ttf')]:
    fm.registerFont(TTFont(nm,'C:/Windows/Fonts/'+face,subfontIndex=0))
W,H=landscape(A4)
dst=(Path('../../../output/pdf')/'航服业务操作手册.pdf').resolve()
dst.parent.mkdir(parents=True,exist_ok=True)
c=canvas.Canvas(str(dst),pagesize=(W,H),pageCompression=1,lang='zh-CN')
c.setTitle('航服业务操作手册｜从购票需求到财务凭证')
c.setAuthor('凯撒旅游 · 航服中心')
c.setSubject('业务部门图文指南 · 按岗位查找页面、数据来源、操作步骤及交接事项')
c.setViewerPreference('DisplayDocTitle','true')
C=HexColor
navy='#112C49'; ink='#193450'; muted='#506882';light='#D9E3EE';white='#FFFFFF';aqua='#008375';blue='#2157BA';orange='#D95B2B';hint='#F1F6FA'
palette=['',blue,'#067E79','#94501A','#5147AC','#16658C']
topics=['','需求、名单与机位','接单、出票与核对','变更与业务结算','三类对账','财务收付与凭证']
data=[]
for st in Path('guide.txt').read_text(encoding='utf8').splitlines():
    if not st.strip(): continue
    cols=st.split('|')
    if len(cols)!=10:raise ValueError((len(cols),cols))
    data.append(cols)
num={v[1]:i+4 for i,v in enumerate(data)}
total=len(data)+3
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
                lines.append(st[:-1]);st=st[-1]+tok
            else:lines.append(st);st=tok.lstrip()
        else:st+=tok
    return lines+[st] if st else lines
def para(x,y,t,w,s=11.4,ld=17,co=ink,f='M',mx=4):
    lines=wrap(t,w,s,f)
    while len(lines)>mx and s>10.25:
        s-=.15;lines=wrap(t,w,s,f)
    if len(lines)>mx or s<10.4:print('OVER',page,len(lines),s,t)
    for i,j in enumerate(lines):tx(x,y+ld*i,j,s,co,f)
    return len(lines)
def jump(p,x,y,w,h):
    if isinstance(p,str):p=num[p]
    c.linkRect('',f'P{p}',(x,H-y-h,x+w,H-y),relative=0,thickness=0)
def plane(x,y,size,rot=0,col=blue):
    c.saveState();c.translate(x,H-y);c.rotate(rot);c.scale(size/100,size/100)
    pts=[(51,0),(48,3),(39,5),(14,5),(-10,39),(-19,39),(-10,5),(-33,4),(-44,15),(-49,15),(-45,0),(-49,-15),(-44,-15),(-33,-4),(-10,-5),(-19,-39),(-10,-39),(14,-5),(39,-5),(48,-3)]
    p=c.beginPath();p.moveTo(*pts[0])
    for a in pts[1:]:p.lineTo(*a)
    p.close();c.setFillColor(C(col));c.drawPath(p,stroke=0,fill=1);c.restoreState()
def start(n,title,sec=0):
    global page
    page=n;c.bookmarkPage('P'+str(n));c.addOutlineEntry(title,'P'+str(n),level=1 if sec and (n>4 and int(data[n-5][0])==sec) else 0,closed=False)
def foot(ac=blue):
    line(36,556,W-36,556)
    tx(36,575,'凯撒旅游   /   航服中心      ·      业务操作手册',9,muted)
    tx(W/2,575,'返回目录',9.5,ac,'B','center');jump(3,W/2-44,558,88,29)
    tx(W-36,575,f'{page:02d}    /    {total:02d}',10,ink,'D','right');c.showPage()
def band(ch,route,ac):
    box(36,20,4,12,ac,1)
    tx(48,30,ch,10.5,ac,'B')
    if tw(route,10.3)>510:print('route long',page)
    tx(W-36,30,route,10.3,muted,'M','right')
    line(36,41,W-36,41)
def note(t,co):
    a,b=t.split('~')
    box(36,511,W-72,33,hint,4);tx(48,532,a,10.6,co,'B')
    xx=48+tw(a,10.6,'B')+14
    if tw(b,10.7)>W-50-xx:print('note long',page,b)
    tx(xx,532,b,10.7,ink)
def tip(x,y,d=1,co=blue):
    line(x-3*d,y-3,x,y,co,1);line(x-3*d,y+3,x,y,co,1)
def cover():
    start(1,'航服业务操作手册')
    box(0,0,W,H,navy)
    for rad in [126,175,230,295,365]:
        c.setStrokeColor(C('#214364'));c.setLineWidth(.65);c.circle(766,H-153,rad,stroke=1,fill=0)
    plane(66,53,28,23,'#76E0D0')
    tx(95,59,'凯撒旅游   /   航服中心',14,white,'B')
    tx(57,151,'航服业务操作手册',41,white,'B')
    tx(59,198,'从购票需求到财务凭证',21,'#9DEADD')
    tx(60,251,'销售与客服   ·   计调与团控   ·   机位采购   ·   票务   ·   结算   ·   财务',12,'#DAE8F7')
    c.saveState();c.setDash(4,5);c.setStrokeColor(C('#79DDCE'));c.setLineWidth(1.6)
    p=c.beginPath();p.moveTo(58,H-380);p.curveTo(239,H-285,485,H-465,730,H-151);c.drawPath(p);c.restoreState()
    for x,y in [(58,380),(730,151)]:
        disk(x,y,8,'#396681');disk(x,y,4.4,'#99EBD9')
    plane(667,220,104,45,white)
    box(0,425,W,H-425,'#F3F7FC')
    tx(59,466,'从这里开始',13,blue,'B')
    for x,y,title,ref in [(59,508,'看全流程',2),(240,508,'按任务查目录',3),(444,508,'查客户账单来源','bill'),(655,508,'选对账类型','routes')]:
        dest=num[ref] if type(ref)==str else ref
        tx(x,y,title,14,navy,'B');tx(x+tw(title,14,'B')+10,y-1,f'{dest:02d}',11,blue,'D');tip(x+tw(title,14,'B')+32,y-5)
        jump(dest,x,477,150,44)
    line(59,532,W-55,532)
    tx(59,561,'原型图文版    /    2026 年 12 月',10,muted)
    tx(W-55,561,'截图使用页面自带示例，金额与单号仅用于说明操作。',10,muted,'M','right')
    c.showPage()
def flow():
    start(2,'业务全流程与岗位交接')
    band('使用指南    /    流程图','点击流程框可进入对应的操作页',blue)
    tx(36,74,'一笔机票业务怎样办完',22,navy,'B')
    def node(x,y,w,h,a,b,d,col=blue,fill='#F1F6FE'):
        box(x,y,w,h,fill,5)
        tx(x+w/2,y+20,a,12.6,col,'B','center')
        tx(x+w/2,y+37,b,10.4,ink,'M','center')
        if max(tw(a,12.6,'B'),tw(b,10.4))>w-7:print('FLOW overflow',a,b)
        jump(d,x,y,w,h)
    def down(x,y,v):
        line(x,y,x,v,'#89A0B8',1.1);line(x-3,v-4,x,v,'#89A0B8',1);line(x+3,v-4,x,v,'#89A0B8',1)
    L=36;ww=W-72;mid=W/2;w=(ww-32)/3
    for i,(a,b,d) in enumerate([('客户购票需求','销售或票务查原单、选客户','choose'),('内部团队需求','计调确认名单，票务接收','teamhand'),('提前采购机位','采购分配额度，团期认领','stock')]):
        xx=L+(w+16)*i;node(xx,92,w,48,a,b,d)
        line(xx+w/2,140,xx+w/2,152,'#89A0B8',1)
    line(L+w/2,152,W-L-w/2,152,'#89A0B8',1);down(mid,152,165)
    box(36,166,ww,40,navy,5);tx(mid,191,'机票订单     /     核对委托方、旅客、日期与航段',13.4,white,'B','center');jump('neworder',36,166,ww,40)
    down(mid,206,221)
    w4=(ww-48)/4
    for j,(a,b,d) in enumerate([('确认接单','确认供应、报价、收款条件','confirm'),('核对出票前款项','查实收分配或月结条件','precheck'),('出票及交付','按人、按航段保存结果','issueentry'),('出票核对','核日报、补票号、查确认单','check')]):
        x=L+j*(w4+16);node(x,222,w4,48,a,b,d,aqua,'#E9F7F5')
        if j<3:line(x+w4+3,246,x+w4+12,246,aqua,1);tip(x+w4+12,246,1,aqua)
    down(mid,270,285)
    box(36,286,ww,28,'#FFF4E9',4);tx(mid,304,'有变更时先办退改、废票或费用调整。结算后才收到有效差额的，回原业务办二次结算。',11,'#8D4A19','B','center');jump('change',36,286,ww,28)
    down(mid,314,329);box(36,330,ww,34,navy,4);tx(mid,352,'业务结算     /     核收入、成本、毛利和结算版本，按交易对象分流',12.2,white,'B','center');jump('settle',36,330,ww,34)
    line(mid,364,mid,375,'#89A0B8',1);line(L+w/2,375,W-L-w/2,375,'#89A0B8',1)
    for j,(a,b,d) in enumerate([('客户对账','外部月结客户确认应收金额','bill'),('内部对账','集团内核对已推与已接成本','internal'),('采购对账','对照供应方资料核实采购款','bsp')]):
        x=L+(w+16)*j;down(x+w/2,375,386);node(x,387,w,48,a,b,d,palette[4],'#F2F1FC')
    down(mid,435,449)
    for j,(a,b,d) in enumerate([('财务收付与银行对账','认款、分配、付款，逐笔核银行流水','collect'),('发票与财务凭证','核开票与收票余额，检查入账依据','invoice')]):
        x=L+(ww/2+10)*j;node(x,450,ww/2-10,48,a,b,d,palette[5],hint)
    tip(mid+5,474,1,palette[5]);line(mid-5,474,mid+5,474,palette[5],1)
    note('办理顺序~票前应收先交财务核款。客户和内部按委托关系选择，外购票还要核采购款，不要求每单做完三类对账。',blue)
    foot()
def index():
    start(3,'操作目录')
    band('使用指南    /    操作目录','点击条目直达操作页    ·    每页底部可返回目录',blue)
    tx(36,76,'按手头的任务查找',22,navy,'B')
    tx(W-36,74,'橙框标出截图中的关键入口或核对字段',10.4,muted,'M','right')
    cw=(W-72-34)/3
    for i,hd in enumerate(['销售、计调、采购与票务','出票、售后与结算经办','对账经办、出纳与会计']):
        x=36+i*(cw+17);box(x,96,cw,30,navy,4);tx(x+11,116,hd,11.8,white,'B')
        for k,r in enumerate(data[i*17:i*17+17]):
            j=i*17+k+4;yy=128+k*24.15;ac=palette[int(r[0])]
            tx(x+8,yy+16.5,f'{j:02d}',10.3,ac,'D')
            if tw(r[2],10.8)>cw-38:print('index width',j)
            tx(x+33,yy+16.5,r[2],10.8,ink)
            line(x,yy+23.9,x+cw,yy+23.9,light,.55);jump(j,x,yy,cw,24)
    foot()
def routepage(n,r):
    start(n,r[2],4);ac=palette[4];band('04    /    三类对账','航服    /    结算与对账',ac)
    tx(36,76,'结算之后，这笔业务要跟谁对账？',22,navy,'B')
    tx(36,104,'先看谁委托买票，再看票从哪里采购。应收是对方应付给我们的款，采购应付是我们应付给供应方的款。',11.6,ink)
    ls=[36,155,374,615,806]
    for i,v in enumerate(['工作入口','出现的依据','经办人核对什么','完成后交给谁']):
        box(ls[i],128,ls[i+1]-ls[i]+.2,32,navy);tx(ls[i]+10,149,v,11,white,'B')
    for i,(t,d,q,z,m) in enumerate([
        ('客户对账','bill','外部客户按月结算，订单已有有效的业务结算记录。','客户经办核对委托团、散客单及退补。按客户认可的版本登记确认。','向客户申请收款，交财务核实到账和分配。'),
        ('内部对账','internal','集团内部委托，航服已经向履约推送成本。','航服与接收公司按通行号核对版本和金额，查清尚未接收或退回的原因。','双方确认差额处理结果。财务按公司关系核账。'),
        ('采购对账','bsp','发生外部采购，收到正式账单、平台流水或供应商对账资料。','采购对账经办核对交易、退款、费用和余额。按采购渠道选择页签。','核定付款依据，交财务扣除已付、在途和抵用款。')]):
        y=160+i*73;box(36,y,W-72,73,white if i==1 else hint)
        tx(46,y+30,t,12.7,ac,'B');tx(46,y+51,'查看第 '+str(num[d])+' 页',10,muted);jump(d,36,y,119,73)
        for j,s in enumerate((q,z,m)):para(ls[1+j]+10,y+21,s,ls[j+2]-ls[j+1]-20,11,16,mx=3)
    tx(36,410,'用两笔常见业务判断',14.5,navy,'B')
    for i,(a,b) in enumerate([('企业月结，票从代理商采购','向企业出客户账单。供应商按账期结账时，采购经办另核代理账单。两边金额可以不同。'),('内部团期，票从航司平台采购','航服把成本推送给履约，双方做内部对账。采购经办另核平台流水，不再向团员发客户账单。')]):
        x=36+i*394;box(x,425,3,68,ac)
        tx(x+13,439,a,11.8,ac,'B');para(x+13,463,b,355,11,16,mx=3)
    note('还有一种情况~外部现结或分次收款按订单收款，不等月结出账。供应商已按单随结的确认单，也不要重复纳入账期对账。',ac);foot(ac)
# CSS coordinates are measured from each captured viewport. Clip the partial row at the edge of a scroll area.
crops={'teamhand':(86,341),'bill':(0,325),'billlines':(0,334),'billview':(0,298),'issueentry':(0,344),'delivery':(0,304),'supplyreview':(0,345),'settledetail':(0,303),'stocknew':(0,333),'bspdetail':(0,321),'claimseat':(0,304),'short':(81,330),'platformitems':(54,322),'change':(0,402),'pay':(0,397),'banktwo':(0,309),'daily':(0,260),'supplierfile':(0,298),'invoice':(0,290)}
extra={'team':[(1035,194,44,26)],'confirm':[(466,151,170,64)],'delivery':[(39,104,110,25)],'supplyreview':[(41,204,412,51)],'external':[],'prices':[(378,214,336,62)],'bspnew':[(32,79,892,54)],'return':[(31,292,235,33)],'internal':[],'platformitems':[(633,123,92,38)]}
def shot(key):
    cfg=json.loads(Path(key+'.json').read_text(encoding='utf8'))
    w=cfg['w'];h=cfg['h'];top,bot=crops.get(key,(0,h))
    scale=min((W-76)/w,226/(bot-top))
    ww=w*scale;hh=(bot-top)*scale;xx=(W-ww)/2;yy=136+(226-hh)/2
    box(xx-1,yy-1,ww+2,hh+2,white,2,light,.8)
    c.saveState();cl=c.beginPath();cl.rect(xx,H-yy-hh,ww,hh);c.clipPath(cl,stroke=0)
    c.drawImage(key+'.png',xx,H-yy-(h-top)*scale,ww,h*scale,mask='auto')
    marks=[z[:4] for z in cfg['targets'] if z[2]<w*.53 and z[4] not in ['退票','改签','新增散客票','新增团队票','退回','平台计算期末','本次结果','部分已付','已分配实收','票前应到','待接收','本团采购','供票详情','票价与结算','待出账','HFZD09-T01','对账状态']]
    if key in ['teamnew','daily','prices','claimseat','precheck','choose','billlines','internal','platformitems','banktwo','invoicepool','return','team','confirm','settledetail']:marks=[]
    bespoke={'advance':[(694,259,139,64)],'platformcash':[(495,254,138,66)],'teamnew':[(40,226,108,37),(395,226,145,37),(750,226,125,37)],'choose':[(912,65,160,80)],'claimseat':[(430,16,52,46),(985,94,89,36)],'precheck':[(378,218,140,66),(735,218,152,66)],'daily':[(446,182,390,48)],'billlines':[(162,119,119,53),(407,153,131,31)],'internal':[(1013,147,56,28)],'invoicepool':[(763,125,136,44)],'banktwo':[(95,146,118,129)],'settledetail':[(23,245,350,48)],'bspdetail':[(17,243,112,24)],'stocknew':[(28,93,96,28)],'issueform':[(31,291,110,24)],'alloc':[(91,164,59,39)]}
    for x,y,a,b in bespoke.get(key,marks)+extra.get(key,[]):
        if y+b>bot+1 or y<top:continue
        box(xx+x*scale-1.6,yy+(y-top)*scale-1.2,a*scale+3.2,b*scale+2.4,'',2.5,orange,1.08)
    c.restoreState()
def task(n,r):
    sec,key,title,path,role,src,s1,s2,s3,nt=r
    if key=='routes':return routepage(n,r)
    sec=int(sec);ac=palette[sec]
    start(n,title,sec);band(f'{sec:02d}    /    '+topics[sec],path,ac)
    tx(36,74,title,21.5,navy,'B')
    if tw(title,21.5,'B')+tw(role,11)+94>W-72:print('wide',n)
    tx(W-36,73,'经办    '+role,11,ac,'B','right')
    tx(36,101,'资料来源',11.2,ac,'B');para(99,101,src,W-136,11.3,16,ink,'M',2)
    shot(key)
    line(36,377,W-36,377)
    cw=(W-72-34)/3
    for i,s in enumerate([s1,s2,s3]):
        title,body=s.split('~')
        x=36+i*(cw+17)
        tx(x,402,'0'+str(i+1),13,ac,'D');tx(x+25,402,title,12.9,navy,'B')
        para(x,427,body,cw-6,11.45,17.2,ink,'M',5)
        if i<2:line(x+cw+7,391,x+cw+7,493,light)
    note(nt,ac);foot(ac)
assert len(data)==51,len(data)
cover();flow();index()
for n,r in enumerate(data,4):task(n,r)
c.save();print(dst,dst.stat().st_size);print(num)
