from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.opc.constants import RELATIONSHIP_TYPE as RT
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'docs/邮轮操作手册/截图'
OUT = ROOT / 'outputs/邮轮业务操作手册'
OUT.mkdir(parents=True, exist_ok=True)
doc = Document()
sec = doc.sections[0]
# Wide pages keep the real desktop tables legible; both editable and reading copies use this layout.
sec.page_width, sec.page_height = Inches(11), Inches(8.5)
sec.top_margin = sec.bottom_margin = sec.left_margin = sec.right_margin = Inches(1)
sec.header_distance = sec.footer_distance = Inches(.45)
for grid in sec._sectPr.findall(qn('w:docGrid')):
    sec._sectPr.remove(grid)

def font(style, size, bold=False):
    style.font.name = 'Times New Roman'
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = RGBColor.from_string('17202B')
    rf = style.element.get_or_add_rPr().get_or_add_rFonts()
    for key in ['asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme']:
        rf.attrib.pop(qn('w:'+key), None)
    rf.set(qn('w:eastAsia'), 'Songti SC')

for name, size, bold in [('Normal',12,False),('Title',19,True),('Heading 1',15,True),('Heading 2',13,True),('Caption',10,False),('List Number',12,False),('List Bullet',12,False),('Header',9,False),('Footer',9,False)]:
    st = doc.styles[name]; font(st,size,bold)
    st.paragraph_format.space_before = Pt(0)
    st.paragraph_format.space_after = Pt(6)
    st.paragraph_format.line_spacing = Pt(size + 2.5)
    snap=OxmlElement('w:snapToGrid');snap.set(qn('w:val'),'0');st.element.get_or_add_pPr().append(snap)
for name in ['Title','Heading 1','Heading 2']:
    doc.styles[name].paragraph_format.keep_with_next = True
    doc.styles[name].paragraph_format.space_after = Pt(8)
    for border in doc.styles[name].element.xpath('./w:pPr/w:pBdr/w:bottom'):
        border.set(qn('w:val'),'nil')
doc.styles['Caption'].paragraph_format.space_after = Pt(5)
doc.styles['Caption'].font.color.rgb = RGBColor.from_string('546172')
header=sec.header.paragraphs[0];header.style='Header';header.text='凯撒旅游 SaaS　邮轮业务操作手册'
footer=sec.footer.paragraphs[0];footer.style='Footer';footer.alignment=WD_ALIGN_PARAGRAPH.CENTER
field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');footer._p.append(field)

def para(text, target=doc, style=None, boldlead=None):
    p=target.add_paragraph(style=style)
    if boldlead and text.startswith(boldlead):
        p.add_run(boldlead).bold=True;p.add_run(text[len(boldlead):])
    else:p.add_run(text)
    return p

def page(title, intro=None):
    h=doc.add_heading(title,1)
    h.paragraph_format.page_break_before=True
    if intro:para(intro)

def steps(lines,target=doc):
    numbering=doc.part.numbering_part.element
    aid=max([int(e.get(qn('w:abstractNumId'))) for e in numbering.findall(qn('w:abstractNum'))]+[-1])+1
    nid=max([int(e.get(qn('w:numId'))) for e in numbering.findall(qn('w:num'))]+[0])+1
    a=OxmlElement('w:abstractNum');a.set(qn('w:abstractNumId'),str(aid))
    level=OxmlElement('w:lvl');level.set(qn('w:ilvl'),'0')
    for tag,val in [('start','1'),('numFmt','decimal'),('lvlText','%1.'),('lvlJc','left')]:
        x=OxmlElement('w:'+tag);x.set(qn('w:val'),val);level.append(x)
    pp=OxmlElement('w:pPr');ind=OxmlElement('w:ind');ind.set(qn('w:left'),'360');ind.set(qn('w:hanging'),'360');pp.append(ind);level.append(pp);a.append(level);numbering.append(a)
    n=OxmlElement('w:num');n.set(qn('w:numId'),str(nid));ref=OxmlElement('w:abstractNumId');ref.set(qn('w:val'),str(aid));n.append(ref);numbering.append(n)
    for line in lines:
        p=para(line,target)
        pr=p._p.get_or_add_pPr();np=OxmlElement('w:numPr')
        il=OxmlElement('w:ilvl');il.set(qn('w:val'),'0');ni=OxmlElement('w:numId');ni.set(qn('w:val'),str(nid));np.extend([il,ni]);pr.append(np)

def table(head,rows,widths):
    t=doc.add_table(rows=1, cols=len(head));t.autofit=False;t.alignment=WD_TABLE_ALIGNMENT.CENTER
    for col,w in zip(t.columns,widths):col.width=Inches(w)
    for c,h,w in zip(t.rows[0].cells,head,widths):c.width=Inches(w);c.text=h
    for values in rows:
        cells=t.add_row().cells
        for c,v,w in zip(cells,values,widths):c.width=Inches(w);c.text=v
    pr=t._tbl.tblPr
    borders=OxmlElement('w:tblBorders')
    for edge in ['top','left','bottom','right','insideH','insideV']:
        x=OxmlElement('w:'+edge);x.set(qn('w:val'),'single');x.set(qn('w:sz'),'4');x.set(qn('w:color'),'D9D9D9');borders.append(x)
    pr.append(borders)
    for ri,row in enumerate(t.rows):
        no=OxmlElement('w:cantSplit');row._tr.get_or_add_trPr().append(no)
        for cell in row.cells:
            cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.TOP
            cp=cell._tc.get_or_add_tcPr();m=OxmlElement('w:tcMar')
            for k in ['top','left','bottom','right']:
                e=OxmlElement('w:'+k);e.set(qn('w:w'),'95');e.set(qn('w:type'),'dxa');m.append(e)
            cp.append(m)
            if ri==0:
                sh=OxmlElement('w:shd');sh.set(qn('w:fill'),'EEF1F4');cp.append(sh)
            for p in cell.paragraphs:
                p.paragraph_format.space_after=Pt(3);p.paragraph_format.line_spacing=Pt(14)
                for r in p.runs:r.font.size=Pt(11);r.bold=ri==0
    hr=OxmlElement('w:tblHeader');t.rows[0]._tr.get_or_add_trPr().append(hr)
    return t

def picture(name,caption,width=9,target=doc,maxheight=None):
    file=next(ASSETS.glob(name+'*.png'))
    with Image.open(file) as im: w,h=im.size
    if maxheight:width=min(width,maxheight*w/h)
    p=target.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.line_spacing=1.0
    p.paragraph_format.space_after=Pt(3);p.paragraph_format.keep_with_next=True
    r=p.add_run();shape=r.add_picture(str(file),width=Inches(width));shape._inline.docPr.set('descr',caption)
    c=para(caption,target,'Caption');c.alignment=WD_ALIGN_PARAGRAPH.CENTER

def two_col(image,caption,lines,notes,width=4.8):
    t=doc.add_table(rows=1,cols=2);t.autofit=False
    t.columns[0].width=Inches(4);t.columns[1].width=Inches(5)
    left,right=t.rows[0].cells;left.width=Inches(4);right.width=Inches(5)
    for c in [left,right]:
        c.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.TOP
        c.paragraphs[0].paragraph_format.space_after=Pt(0)
        c.paragraphs[0].paragraph_format.line_spacing=Pt(1)
        c.paragraphs[0].add_run().font.size=Pt(1)
    steps(lines,left)
    for x in notes:para(x,left)
    picture(image,caption,width,right,maxheight=5.35)

doc.add_paragraph('邮轮业务操作手册',style='Title')
para('完整目录与“名单与分房”图文样章',style='Heading 2')
para('版本日期：2026年12月7日　适用范围：当前业务原型')
p=para('截图依据：2026年12月7日修订原型。')
link=OxmlElement('w:hyperlink');link.set(qn('r:id'),doc.part.relate_to('https://kaissa.hqmayi.cn',RT.HYPERLINK,is_external=True))
r=OxmlElement('w:r');rp=OxmlElement('w:rPr');col=OxmlElement('w:color');col.set(qn('w:val'),'2459A6');rp.append(col);r.append(rp);txt=OxmlElement('w:t');txt.text='打开原型首页';r.append(txt);link.append(r);p._p.append(link)
para('本册先给出全流程目录，再用上海团的同一组演示客人，走完补资料、分房、名单导出、提交登记、换房和补报。第6章已经实操核对；其余章节为全书编写目录，尚未作为完整操作步骤交付。')
table(['先做什么','主要办理岗位','交给下一环节的结果'],[
('准备供给与销售资料（第1—3章）','资源、采购、产品、团控','船只与舱型、航次舱位、销售团期及价格'),
('接单、确认与收款签约（第4—5章）','销售、团控、财务','已确认订单、客人资料、合同和款项记录'),
('名单分房与出团（第6—7章）','计调、名单人员、团控、领队','船方名单、房号、分组、船票与登船结果'),
('变更售后与业务收尾（第8—9章）','销售、计调、财务','变更结果、退款、成本、付款与团期结算')
],[3.25,2.2,3.55])
para('使用方法：先按目录定位任务，再对照截图和编号步骤操作；每节用“完成标志”判断是否可以交接。岗位说明用于分工，原型中可由同一超级管理员连续办理。')
para('图中文字、姓名、房号和单据均为演示资料。涉及船方提交、签署、银行及财务结果时，以实际办理依据为准；本册不把页面登记解释为外部办理成功。')

page('全书目录一：从基础资料到可售团期','章节按业务发生顺序组织。下表的“验收结果”是各章编写时要实操核对的结果。')
table(['章节与主要任务','现有入口','本章验收结果'],[
('第1章　准备船舶与合作资料\n1.1 船公司、供应商\n1.2 船只、舱型、容量与设施\n1.3 港口与逐港行程模板','资源 → 邮轮资源\n资源 → 供应商','知道选哪条船、哪个舱型，基础资料可被航次及产品引用。'),
('第2章　采购舱位并形成航次可用量\n2.1 采购合同及签订记录\n2.2 公共切舱与按单采购\n2.3 采购订单、审批、入库\n2.4 库存池、调拨、锁定与释放','邮轮中心 → 舱位采购\n邮轮中心 → 航次库存','区分公共可售舱位和指定订单舱位；核对采购、入库与可用量。'),
('第3章　准备产品、团期与销售价格\n3.1 邮轮产品和出发地方案\n3.2 航次与销售团期关联\n3.3 舱型价格及调整\n3.4 销售期限、渠道与停售','产品中心 → 自营产品\n邮轮中心 → 航次库存 → 航次管理\n履约中心 → 团期管理','同一航次下不同销售团期可识别，销售能找到正确产品、出发地、日期和价格。')
],[4.25,2.7,2.05])
para('本书将同时说明公共切舱和按单代理的差异，销售、订单、合同与结算继续使用系统现有的统一入口。')

page('全书目录二：从销售下单到名单分房')
table(['章节与主要任务','现有入口','本章验收结果'],[
('第4章　预订并确认订单\n4.1 选产品、航次与出发地\n4.2 按舱预订、入住人数与客人\n4.3 核对成交金额及付款节点\n4.4 待确认、保舱和确认结果','销售中心 → 产品预订、订单管理\n履约中心 → 团期订单','订单、团期、舱型、间数和客人一致；未确认及已确认的后续动作清楚。'),
('第5章　办理合同与客款\n5.1 准备合同资料及行程\n5.2 审核、签署、结果归档\n5.3 订金、尾款与收款认领\n5.4 财务确认、退回与查询','销售中心 → 合同管理、收款认领\n订单详情及对应财务入口','区分客户付款、销售认领和财务确认；合同资料有来源、签署结果可核对。'),
('第6章　维护名单与分房【本册样章】\n6.1—6.4 本团核资料、分房、核结果\n6.5—6.7 导出、提交登记与回执\n6.8—6.10 房表、换房与补报\n6.11—6.13 跨团管理及交接核对','履约中心 → 团期管理 → 详情 → 报名名单\n邮轮中心 → 分房管理','本团客人同舱一致；跨团房号不冲突；提交版本及变更补报可追溯。')
],[4.25,2.7,2.05])
para('样章从“订单已确认，名单已接收”开始。新订单如何创建、确认及接收，在第4章和第6章的后续补充场景中展开；本册没有将现有示例名单说成刚刚新建的订单。')

page('全书目录三：出团、变更与结算收尾')
table(['章节与主要任务','现有入口','本章验收结果'],[
('第7章　出团准备与执行\n7.1 救生艇、用餐、接送及领队分组\n7.2 签证、交通与出团资料\n7.3 船票、值机、登船结果\n7.4 领队接收资料与异常登记','邮轮中心 → 分房管理下各分组\n团期详情 → 交通资源、出团准备\n履约中心 → 签证办理；领队端','明确分房与分组各自用途；核对本团资料、船方结果与出行人员。'),
('第8章　处理变更、退订与售后\n8.1 换房、客人资料变更及补报\n8.2 改期、转团、退订申请\n8.3 船方结果、扣费及审批\n8.4 退款结果与后续业务核对','订单详情及销售中心 → 售后处理\n审批中心及对应退款执行入口\n团期详情、名单管理','分清申请、批准、船方结果和款项执行；核对舱位、名单、合同及款项的后续处理。'),
('第9章　成本、付款与业务收尾\n9.1 采购费用与团期承担核对\n9.2 供应商对账及付款申请\n9.3 财务付款、回单与核销\n9.4 回团、结算及后补调整\n9.5 经营核对及财务承接','履约中心 → 团期结算、供应商对账、付款申请\n财务相关办理入口\n数据中心','区分费用确认、申请和实际付款；结算依据有来源，报表口径与业务单据一致。')
],[4.25,2.7,2.05])
para('全书还将附：岗位任务索引、常见异常处理、术语解释与一套完整练习。尚未确认的财务政策、合同条款和船方模板，核对后再写入正式操作要求。')

page('第6章　名单与分房：先认清办理范围')
para('主要使用人：本团计调办理本团资料核对、分房和换房；名单人员维护客人资料、导出及登记船方结果；团控维护航次房表并处理多团集中安排。')
table(['对象','本章示例','办理时核对什么'],[
('航次','理想号，2026-11-12 出发\nHC-IDEAL-20261112','同一条船在这个日期的航行；房号占用需要查看该航次所有团队。'),
('销售团期','上海团 CZ20261112002\n2026-11-12 至 2026-11-19','本团报名名单只办理上海团的客人。北京团另有团期号。'),
('同舱组','上海同舱01：刘洋、陈红，BA舱\n上海同舱02：赵明、孙丽，BC舱','同一组客人共同使用一个房号；分房保存后，同组成员一起显示新房号。'),
('起始情况','4人、2间待分房；赵明缺护照号和照片','订单已确认且名单已接收。房表已有9240和10210，9232被北京团占用。')
],[1.25,3.8,3.95])
para('本章主路径：核对本团名单 → 补齐资料 → 本团分房 → 导出名单 → 登记提交与回执 → 换房后补报。跨团集中建议分房作为补充路径单独说明。')
para('房号是客人实际入住的船方舱房编号；舱型是订单预订的房间类别。分房解决“住哪一间”，不能替代采购入库或销售订单的舱位确认。')

page('6.1　进入本团报名名单')
steps(['从“履约中心 → 团期管理”找到上海团 CZ20261112002，打开详情，点击“报名名单”。',
       '先看左上角团期号及人数，再核对客人、订单和舱型。示例为4人2间，已分房0间、待分房2间。',
       '赵明一行显示缺护照号、照片。点击该行“详情”可核对资料；分房直接使用名单后的“分房”。'])
picture('01-','图6-1　本团报名名单；右侧行操作直接办理当前同舱组。',width=9)
para('完成标志：确认处理的是本团4位客人，并知道资料缺口在哪一行。下一步先补齐赵明资料。')

page('6.2　补齐证件资料并保存')
steps(['在赵明的“详情”中点击“维护航次资料”，进入他的客人资料抽屉；先核对姓名、同舱组和所属订单。',
       '按证件填写英文姓名、出生日期、国籍、护照号和有效期。本例护照号填 TEST00006，将“照片资料”改为“已齐”。',
       '点击抽屉底部“保存”，再回到本团报名名单。也可从“航次名单”进入名单管理核对。'])
picture('03-','图6-2　客人资料中的“证件与材料”区域；保存按钮位于抽屉底部。',width=9)
para('完成标志：赵明显示资料已齐，本团资料待补人数为0。“已齐”表示材料记录完成，签证是否获批仍应查看相应办理结果。')

page('6.3　在名单行内给同舱客人分房')
two_col('04-','图6-3　本团分房抽屉。',[
    '在刘洋或陈红任意一行点击“分房”。两人属于同一同舱组，只需办理一次。',
    '核对订单、BA舱和入住2人，再看客人偏好：刘洋需要无障碍，陈红偏好高楼层。',
    '选择船方房号9240。本例为9层、最多4人、无障碍房。',
    '填写分配原因，点击“确认分房”。回到原名单即可看到结果。'
],['完成标志：刘洋和陈红均显示9240，已分房增加1间。','其他团已占用的9232不可选。建议房号仍需结合船方安排和客人需求核对；没有合适房号时保留待分房。'])

page('6.4　完成第二间并按舱房核对')
steps(['在赵明或孙丽一行点击“分房”，为BC舱选择10210，填写原因并确认。',
       '将名单上方“按游客查看”切换为“按舱房查看”，按同舱组逐间核对入住人员和房号。'])
picture('05-','图6-4　按舱房查看时，本团两间房及各自客人直接对应。',width=9)
table(['本团同舱组','本次房号','核对结果'],[
('刘洋、陈红，BA舱','9240','两人同房；保留无障碍安排。'),
('赵明、孙丽，BC舱','10210','两人同房；本团已分房2间，待分房0间。')
],[3.9,1.4,3.7])
para('完成标志：4人仍属于原来的2个同舱组，没有增减客人或间数。下一步由名单人员核对导出内容。')

page('6.5　导出本团船方名单')
steps(['从本团“航次名单”进入名单管理，核对航次和团期；清空多余关键词，回到“客人名单”。',
       '点击“名单导出”，选择约定模板和“当前查询结果”，确认提示为4人；检查房号9240、10210，点击“下载XLSX”。'])
picture('07-','图6-5　导出前核对人数、房号和范围；宽表可横向滚动检查其余字段。',width=8.7)
para('完成标志：下载了4人的名单文件。原型船公司模板需经船方确认；“本航次全部客人”会包含其他团队，办理本团时不要误选。')

page('6.6　登记已经提交船方的名单版本')
steps(['按约定方式向船方提交下载的文件后，在名单管理点击“登记提交”，选择对应名单版本。',
       '填写实际提交日期、接收方、提交方式及回执。本例演示日期为2026-11-05；尚无回执时选“待船方确认”，点击“确认登记”。'])
picture('08-','图6-6　登记提交记录；选择的名单版本应与实际提交文件一致。',width=8.7)
para('完成标志：“提交记录”中出现该版本。此按钮只记录已办理结果，不会发送名单，也不代表船方已经接收。')

page('6.7　登记船方回执并核对结果')
steps(['收到船方反馈后，进入“提交记录 → 详情 → 登记船方结果”。',
       '本例选“船方已接收”，填写演示受理号 DEMO-SH-1105，点击“保存结果”。'])
picture('09-','图6-7　根据真实反馈选择处理结果，待确认和退回不能填成已接收。',width=8.5)
picture('10-','图6-8　回到提交记录，核对4人、资料缺口0人及船方已接收。',width=9,maxheight=1.75)
para('完成标志：处理结果、回执和后续变更状态一致。船方退回时，保留退回依据，修改资料后再导出并登记新版本。')

page('6.8　换房前先核对船方可用房号')
steps(['如果新房号还不在房表中，由团控进入“邮轮中心 → 分房管理 → 房号管理”，选择本航次后点击“房号导入”。',
       '点击“下一步：核对房表”，逐行核对。演示房号10310的舱型待匹配，点击该行“修正”，改为BC并保存返回。',
       '确认舱型、容量和甲板后，点击“确认导入可用记录”，查看导入结果。'])
picture('11-','图6-9　10310修正为BC舱后的核对页，尚需点击确认导入。',width=8.1)
para('演示提示：抽屉默认提供房表资料，未选文件也能核对；真实业务应以船方回传房表为依据。已有新房号时可直接进入下一节。')

page('6.9　回到本团名单办理换房')
two_col('12-','图6-10　从10210调整到10310。',[
    '回到上海团“报名名单”，在赵明或孙丽一行点击“换房”。',
    '核对当前房号10210，选择同舱型的新房号10310。',
    '填写原因“船方调整安排，由10210换至10310”，点击“确认换房”。',
    '回到名单，确认两位客人都显示10310。重新打开抽屉，可查看分房及换房记录。'
],['完成标志：本团仍为4人2间；刘洋、陈红仍住9240，赵明、孙丽改住10310。','关闭抽屉不会保存本次修改。若要取消现有分房，选择“暂不分房”并确认调整，该组会回到待分房。已对船方提交过的名单还要检查是否需要补报。'],width=4.65)

page('6.10　换房后导出并登记新的名单版本')
steps(['进入名单管理的“提交记录”。旧版本提示“需补报2人”，对应赵明、孙丽的房号变化。',
       '回到“客人名单”，按第6.5节重新导出上海团4人的全量名单；核对新房号10310。',
       '向船方提交更新名单后，登记新版本及回执。本例演示船方于2026-11-06接收，受理号 DEMO-SH-1106。'])
picture('13-','图6-11　旧版本留档不变，房号变化产生2人的补报提示。',width=9,maxheight=1.7)
picture('14-','图6-12　新版本已接收且与当前资料一致；旧记录仍保留变更提示。',width=9,maxheight=2.2)
para('完成标志：最新名单版本包含10310，船方结果与当前资料一致。不要为了清除旧记录的提示覆盖留档，也不要把“导出成功”当作“补报成功”。')

page('6.11　需要集中分房时，先限定团队范围')
para('适用场景：团控集中办理多个团队或同一航次的大量待分房同舱组。本团少量分房继续使用名单行内按钮。下图为独立的待分房演示，不代表前面已分好的房间重新待分。')
steps(['进入“邮轮中心 → 分房管理 → 房号管理”，先选择航次，再选择团期；需要全航次办理时选“全部邮轮团期”。',
       '核对查询条件和待分房结果，点击“分房建议”。本例限定上海团，只应出现上海同舱01和02。',
       '逐组核对人员、舱型、建议房号及匹配结果，再点击“确认可用建议”。没有匹配房号的组保留待分房。'])
picture('15-','图6-13　建议范围写明上海团，未混入北京团的待分房同舱组。',width=8.8)
para('完成标志：只办理当前查询范围内的待分房组；其他团的分房结果保持原状。房号是否被占用仍按全航次核对。')

page('6.12　查看全航次房表，避免跨团占房')
steps(['在房号管理点击“更多 → 船方房表”，查看船方房号、舱型、甲板、容量与已分配同舱组。',
       '即使列表筛选的是上海团，房表也应显示同一航次其他团队的占用。本例9232属于北京同舱01，不可再分给上海团。'])
picture('16-','图6-14　船方房表按全航次显示占用；本例上海团已集中分房，北京团9232仍保留。',width=8.4)
para('完成标志：知道该房号是否已被其他同舱组使用。房表中的“未分配”只表示尚未分给客人，不等同于库存已入库或该舱位可以销售。')

page('6.13　交接核对与常见问题')
table(['交接前核对','本例应看到的结果','出现差异时在哪里处理'],[
('人员与同舱关系','上海团4人、2个同舱组','核对订单及名单接收记录；不要为凑人数重复接收订单。'),
('资料完整度','4人资料已齐，赵明护照号和照片已补','客人资料抽屉；按缺失项逐人核对并保存。'),
('最终房号','刘洋、陈红9240；赵明、孙丽10310','本团报名名单后的“分房／换房”；确认同舱成员一致。'),
('房号不能选择','9232仍被北京团占用','在船方房表核对占用、舱型及容量；无合适房号则保留待分房。'),
('船方名单与回执','最新4人名单含10310，登记为船方已接收','名单管理 → 提交记录；退回或后续变更后重新导出、提交和登记。'),
('未保存的修改','直接关闭不会改变原房号','重新打开办理，确认保存后再核对名单。')
],[1.65,3.2,4.15])
para('交给下一环节：由计调及名单人员核对最新名单和房号，再办理救生艇、用餐、接送、领队分组及出团资料。分房完成并不等于船票、值机或登船已经完成。')
para('练习验收：独立完成“补赵明资料 → 两间分房 → 导出4人名单 → 登记接收 → 换到10310 → 新版本补报”。能指出最终房号、最新回执和旧版本记录，才算完成本章练习。')

path=OUT/'邮轮业务操作手册-完整目录与名单分房样章-20261207.docx'
doc.core_properties.title='邮轮业务操作手册：完整目录与名单分房样章'
doc.core_properties.subject='基于当前业务原型的图文操作说明'
doc.core_properties.author='凯撒旅游'
doc.core_properties.keywords='邮轮,操作手册,名单,分房,样章'
doc.save(path)
print(path)
