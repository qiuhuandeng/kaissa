/* 航服订单内的定损、退款安排和客票更正。调用原订单、退改和结算抽屉。 */
(function(D,B){
'use strict';
if(!D||!B)return;
const {esc:E,fmt:F,field,grid,select,table,section,btn,round,sum,day,heading,drawer}=D;
const choice=(label,k,items,v)=>'<label>'+label+select(k,items,v)+'</label>';
const note=s=>'<div class="ad-strip">'+s+'</div>';
function purchases(o){
 if(o.purchase?.parts?.length)return o.purchase.parts;
 const p=o.purchase||{};
 return [{...p,supplier:p.supplier||o.supplier||'待确认',flight:p.flight||o.legs.map(l=>l.flight).join(' / '),cost:o.cost,qty:p.qty||o.requestedCount||o.people.length,
   plan:p.plan||[{type:'票款',paid:o.paid||0}]}];
}
function lossForm(o,previous,partial){
 const old=previous?.refunds||[],parts=purchases(o);
 const rows=parts.map((p,i)=>{
  const previousPaid=sum((o.reductions||[]).filter(x=>x!==previous&&x.state==='已确认').map(x=>x.refunds?.[i]||{}),'allocated');
  const paid=Math.max(0,round(sum(p.plan,'paid')-previousPaid)),ticket=sum(p.plan.filter(n=>n.type==='票款'),'paid');
  const r=old[i]||{};
  return [E(p.supplier)+'<small>'+E(p.flight)+'</small>',F(Math.max(0,paid-ticket)),F(Math.min(paid,ticket)),
   D.input('allocated'+i,r.allocated??(partial?round(paid/Math.max(o.people.length,1)):paid),'number','min="0" max="'+paid+'" '+(partial?'':'readonly')),
   D.input('retained'+i,r.retained??(parts.length===1?previous?.loss??previous?.cost??0:0),'number','min="0"'),
   '<strong data-owner-return>'+F(0)+'</strong>'];
 });
 return '<div class="ad-form ac-loss">'+grid(choice('取消类型','lossReason',['客户取消','航班取消','团组变更','其他'],previous?.category)+
  (partial?'':field('涉及人数','cancelQty',o.people.length||o.requestedCount,'number','readonly')))+
  section('供应商扣退 · '+o.currency,table(['供应商 / 航班','已付定金','已付票款','本次涉及已付','扣款 / 罚金','应退回'],rows)+
  '<div class="ac-balance" data-loss-total></div>')+'</div>';
}
function bindLoss(root,partial,balance=0){
 const area=root.querySelector('.ac-loss');if(!area)return;
 root.querySelector('.drawer-modal').classList.add('ad-wide');
 const reason=root.querySelector('[data-field=cancelReason]');
 if(reason)area.querySelector('select').onchange=e=>{
  if(['客户取消出行','客户取消','航班取消','团组变更','其他'].includes(reason.value))reason.value=e.target.value;
 };
 const cost=root.querySelector('[data-field="'+(partial?'loss':'cancelCost')+'"]');
 const customer=root.querySelector('[data-field=cancelSale]');
 if(customer){
  const label=customer.closest('label');
  const out=document.createElement('span');out.className='ac-sub';label.append(out);
  const update=()=>{out.textContent=balance>=+customer.value?'客户应退 '+F(round(balance-customer.value)):'客户待补 '+F(round(customer.value-balance));};
  customer.oninput=update;update();
 }
 const rows=[...area.querySelectorAll('tbody tr')];
 function calc(source){
  let back=0,keep=0;
  rows.forEach(row=>{
   const [paid,deduct]=row.querySelectorAll('input');
   if(source===cost&&rows.length===1)deduct.value=cost.value;
   if(+paid.value>Number(paid.max))paid.value=paid.max;
   if(+deduct.value<0)deduct.value=0;
   const amount=Math.max(0,round(+paid.value-Number(deduct.value)));
   row.querySelector('strong').textContent=F(amount);back+=amount;keep+=Number(deduct.value);
  });
  if(cost&&source!==cost)cost.value=round(keep);
  area.querySelector('[data-loss-total]').textContent='扣款合计 '+F(keep)+'　供应商应退回 '+F(back);
 }
 if(cost){cost.readOnly=rows.length>1;cost.oninput=()=>calc(cost);}
 area.oninput=()=>calc();calc();
}
function lossValues(o,root){
 const box=root.querySelector('.ac-loss');if(!box)return {};
 const parts=purchases(o);
 const refunds=[...box.querySelectorAll('tbody tr')].map((row,i)=>{
  const [a,b]=row.querySelectorAll('input'),allocated=Math.max(0,Math.min(+a.value,Number(a.max))),retained=Math.max(0,+b.value);
  return {supplier:parts[i].supplier,flight:parts[i].flight,allocated,retained,due:Math.max(0,round(allocated-retained))};
 });
 return {category:box.querySelector('select').value,refunds};
}
function losses(o){
 const cases=[...(o.reductions||[]),o.cancellation].filter(x=>x?.refunds);
 return cases.map(x=>section((x.names?'减人 · '+x.names.join('、'):'取消订单')+' · '+x.category+' · '+x.state,
  table(['供应商','涉及已付','扣款 / 罚金','应退回','退回情况'],x.refunds.map(r=>[E(r.supplier),F(r.allocated),...(
   x.state==='已确认'?[F(r.retained),F(r.due),r.received?'已退回 · '+E(r.ref):r.due?'待退回':'无需退回']:['待定损','—','—'])]))+
  (x.state==='已确认'?note('客户承担 '+F(x.charge??x.sale)+'　供应商损失 '+F(x.loss??x.cost)+
    (x.refunds.some(r=>r.due&&!r.received)?'<a href="../finance/air-funds.html?lossOrder='+encodeURIComponent(o.id)+'">登记供应商退回</a>':'')+
    '<a href="../finance/air-funds.html?tab=客户退款&amp;order='+encodeURIComponent(o.id)+'">查看客户退款</a>'):'')
 )).join('');
}
function receiveLoss(id,c){
 const o=D.orders().find(v=>v.id===id);if(!o)return;
 const rows=[...(o.reductions||[]),o.cancellation].filter(x=>x?.state==='已确认').flatMap(x=>x.refunds||[]).filter(r=>r.due&&!r.received);
 drawer(c,'供应商退回',heading(o)+table(['本次','供应商','航班','退回金额'],rows.map((r,i)=>[D.input('back'+i,'','checkbox','checked'),E(r.supplier),E(r.flight),F(r.due)]))+
  (rows.length?grid(field('到账日期','date',day(),'date')+field('回单号','ref',D.uid('TH'))):losses(o)),rows.length?btn('确认到账','save',true):'',{
   save({root,val,done}){rows.forEach((r,i)=>{if(root.querySelector('[name=back'+i+']').checked)Object.assign(r,{received:val('date')||day(),ref:val('ref')});});D.saveOrder(o);done();}
  });
}
Object.assign(D,{purchases,lossForm,bindLoss,lossValues,losses,receiveLoss});

const sides=['customer','supplier'];
const refundLabel=s=>s==='customer'?'退给客户':'供应商退回';
function refundState(c,side){
 const x=c[side]||{},total=Math.abs(x.amount??c[side==='customer'?'saleDelta':'costDelta']??0);
 const actual=Math.abs(x.settled??(x.state==='成功'?total:0));
 const mode=c[side+'When']||'立即办理',date=mode==='立即办理'?'':c[side+'Due'];
 const left=Math.max(0,round(total-actual));
 const status=!c.effective?'待退票确认':!total?'无需退款':!left?'已退清':actual?'部分完成':date&&date>day()?'未到期':'到期待办';
 return {left,status,mode,date,text:[mode,date,status].filter(Boolean).join(' · ')};
}
function refundForm(c,o){
 const end=o.returnOn||o.legs.map(l=>l.date).filter(Boolean).sort().at(-1)||day();
 return section('退款安排',sides.map(side=>'<div class="ad-grid ac-refund" data-when="'+side+'" data-end="'+E(end)+'">'+
   choice(refundLabel(side),side+'When',['立即办理','行程结束后','指定日期'],c[side+'When'])+
   field('预计日期',side+'Due',c[side+'Due']||end,'date')+field('约定依据',side+'Basis',c[side+'Basis']||'')+'</div>').join('')+
   '<details class="ac-panel"><summary>供应商退款单及退票明细</summary>'+grid(field('退款单号','refundDoc',c.refundDoc)+field('退款总额','refundGross',c.refundGross,'number')+
    field('退票费','refundFee',c.refundFee,'number')+field('退税','refundTax',c.refundTax,'number')+field('代理费','refundAgent',c.refundAgent,'number'))+'</details>');
}
function refundInfo(c){
 if(c.type!=='退票'||!c.customerWhen)return '';
 return section('退款安排',table(['方向','办理安排','剩余金额','约定依据'],sides.map(side=>{
  const v=refundState(c,side);return [refundLabel(side),E(v.text),F(v.left),E(c[side+'Basis']||'—')];
 }))+ (c.refundDoc||c.refundGross||c.refundFee||c.refundTax||c.refundAgent?note('退款单号 '+E(c.refundDoc||'—')+'　退款总额 '+F(c.refundGross)+'　退票费 '+F(c.refundFee)+'　退税 '+F(c.refundTax)+'　代理费 '+F(c.refundAgent)):''));
}
function bindChange(form){
 for(const row of form.querySelectorAll('[data-when]')){
  const sel=row.querySelector('select'),date=row.querySelector('[type=date]');
  const sync=()=>{
   row.querySelectorAll('label:not(:first-child)').forEach(l=>l.hidden=sel.value==='立即办理');
   if(sel.value==='行程结束后'&&!date.value)date.value=row.dataset.end;
  };
  sel.onchange=()=>{if(sel.value==='行程结束后')date.value=row.dataset.end;sync();};sync();
 }
 const cause=form.elements.flightReason;
 if(cause){
  const notice=form.elements.flightNotice.closest('label');
  notice.hidden=cause.value!=='航班取消';
  cause.onchange=()=>{
   notice.hidden=cause.value!=='航班取消';
   if(!notice.hidden){form.elements.reason.value='航班取消';form.elements.rule.value='航司取消通知';}
  };
  const pick=form.querySelector('[data-flight-select]');
  if(pick)pick.onclick=()=>{
   const leg=form.querySelector('#ab-scope-leg');
   if(!leg.value&&leg.options.length>2){
    leg.focus();leg.options[0].text='请先选择取消的航班';return;
   }
   if(!leg.value&&leg.options.length===2)leg.selectedIndex=1;
   const all=[...form.querySelectorAll('[data-scope-row] [name=scope]:not(:disabled)')];
   all.forEach(x=>x.checked=x.closest('tr').dataset.leg===leg.value);
   leg.dispatchEvent(new Event('change',{bubbles:true}));
   all.find(x=>x.checked)?.dispatchEvent(new Event('change',{bubbles:true}));
   cause.value='航班取消';cause.dispatchEvent(new Event('change',{bubbles:true}));
  };
 }
}
function eventForm(c){
 return '<div class="ac-panel ad-form">'+grid(choice('办理原因','flightReason',['旅客申请','航班取消','航班调整','其他'],c.flightReason)+
  field('航司通知 / 依据','flightNotice',c.flightNotice||''))+'</div>';
}
Object.assign(D,{refundState,refundForm,refundInfo,bindChange,eventForm});


function correctionLog(o){
 const rows=o.corrections||[];
 return rows.length?section('更正记录',table(['日期 / 经办','更正内容','原值','更正后','原结算单 / 结果','依据'],rows.map(x=>[
  E(x.date)+'<small>'+E(x.owner)+'</small>',E(x.type),E(x.from),E(x.to),E(x.batch||'未提结算')+'<small>'+E(x.result)+'</small>',E(x.reason)]))):'';
}
function correction(o,c,number,fromBatch){
 const db=B.load(),all=D.issued(o,db);
 const batch=fromBatch&&db.settlements.find(x=>x.id===fromBatch);
 const rows=all.filter(t=>!batch||batch.lines.some(l=>l.orderId===o.id&&l.ticketRows?.some(r=>t.keys.some(k=>r.keys.includes(k)))));
 if(!rows.length)throw Error('该批次无已出票记录');
 const pick=rows.find(t=>t.ticket===number)||rows[0];
 const label=t=>[t.ticket,o.people.find(p=>p.id===t.personId)?.name,t.flight].join(' · ');
 const s=batch||D.batches(o,db).find(x=>!x.parent&&x.lines.some(l=>l.orderId===o.id&&l.ticketRows?.some(r=>pick.keys.some(k=>r.keys.includes(k)))));
 const locked=!!s?.versions.length,review=s?.state==='审核中';
 const action=locked?'登记更正申请':review?'撤回并重新送审':s?'更正并重新送审':'确认更正';
 const current=rows.length>1&&batch?choice('原客票','original',rows.map(label),label(pick)):field('原客票','original',label(pick),'text','readonly');
 const ctx=drawer(c,'更正客票资料',heading(o)+section('原票与提报记录',grid(current+field('原结算单','batch',s?s.id+' · '+s.state:'未提结算','text','readonly'))+
   (s?note(locked?'原结算已确认，保留已审版本，资料更正单独登记。':review?'原批在审，更正后整批重新送财务审核。':'原批将连同本次更正重新送审。'):'') )+
   section('更正内容',grid((batch?choice('更正项目','item',['票号','结算关联客票'],'票号'):'')+field('正确票号','number',pick.ticket)+
    field('更正依据','reason','出票回执核对')+field('经办人','owner',o.operator||'孙丽'))+'<div data-conflict role="status"></div>')+correctionLog(o),
   btn(action,'save',true),{save({val,done}){
    const t=selected(),next=clean(),other=findOther(),type=val('item')||'票号';
    if(!/^\d{13}$/.test(next)||next===t.ticket)throw Error('请填写更正后的 13 位票号');
    if(locked&&o.corrections?.some(x=>x.from===t.ticket&&x.to===next&&x.batch===s.id))throw Error('该更正已登记');
    if(other&&type==='票号')throw Error('该票号已有对应旅客，请核对关联订单');
    if(type==='结算关联客票'&&!other)throw Error('请填写已出票的关联票号');
    if(JSON.stringify(B.load().settlements)!==JSON.stringify(db.settlements))throw Error('结算进度已变化，请重新打开');
    const change={from:t.ticket,to:next,type,reason:val('reason'),owner:val('owner'),date:day(),batch:s?.id,related:other?.id,
     result:locked?'待复核 · 已审版本保留':s?'已重新送审':'已更正'};
    const updated=structuredClone(o);
    const line=s?.lines.find(l=>l.orderId===o.id);
    const stored=line?.ticketRows?.find(r=>r.keys.some(k=>t.keys.includes(k)));
    if(type==='结算关联客票'&&other.id!==o.id){
     change.result='跨单归属待复核 · '+other.id;
    }else if(!locked){
     if(db.changes.some(x=>x.orderId===o.id&&x.scope?.some(k=>t.keys.includes(k))&&(x.effective||B.dealing(x))))throw Error('此票已有退改，请先核实原票及处理结果');
     if(type==='票号'){
      updated.tickets.filter(r=>r.ticket===t.ticket).forEach(r=>r.ticket=next);
      if(stored)stored.ticket=next;
     }else{
      const dest=all.find(v=>v.ticket===next);
      if(!dest||D.batches(o,db).some(b=>b.lines.some(l=>l.ticketRows?.some(r=>r.ticket===next))))throw Error('目标票已提结算或不属于本单');
      Object.assign(stored,dest,{sale:stored.sale,cost:stored.cost,tax:stored.tax,fare:stored.fare});
     }
    }
    (updated.corrections??=[]).unshift(change);
    const order=db.orders.find(x=>x.id===o.id);
    if(order){order.corrections=updated.corrections;if(!locked&&type==='票号')order.tickets=structuredClone(updated.tickets);}
    if(s){
     (s.corrections??=[]).unshift(change);
     if(!locked&&change.result==='已重新送审'){
      if(review)B.cancel(s,'superadmin',true);
      B.submitSettlement(db,s,'superadmin');
     }
    }
    if(s||order)B.save(db);
    D.saveOrder(updated);done(change.result);
   }});
 const selected=()=>rows.find(t=>label(t)===ctx.val('original'))||pick;
 const clean=()=>ctx.val('number').replace(/[\s-]/g,'');
 const findOther=()=>D.orders().find(x=>x.tickets.some(t=>t.ticket===clean()));
 const sync=()=>{
   const t=selected(),target=t.ticket===clean()?null:findOther();
   const submit=ctx.root.querySelector('[data-ad=save]');
   const ref=ctx.val('item')==='结算关联客票';
   const conflict=target&&(!ref||target.id!==o.id);
   submit.textContent=conflict&&ref?'登记跨单复核':action;
   submit.disabled=t.ticket===clean()||!!target&&!ref;
   ctx.root.querySelector('[data-conflict]').innerHTML=target?note('已关联 '+E(target.id)+'　内部团号 '+E(D.group(target))+'　'+E(target.customer)+(target.id!==o.id?'　跨单仅登记复核，不转移款项。':'')):'';
 };
 ctx.root.querySelector('[name=original]').onchange=()=>{ctx.root.querySelector('[name=number]').value=selected().ticket;sync();};
 ctx.root.querySelector('[name=number]').oninput=sync;
 const item=ctx.root.querySelector('[name=item]');if(item)item.onchange=sync;
 sync();
}
Object.assign(D,{correction,correctionLog});


function adjustments(o,b){
 const xs=b.changes.filter(c=>c.orderId===o.id&&c.type==='其他费用调整'&&!c.repricing&&!['已取消','已驳回'].includes(c.state));
 return xs.length?section('其他收支',table(['项目 / 日期','范围','数量','客户增减','采购增减','办理进度','来源单据'],xs.map(x=>[
   E(x.itemName||x.feeItem)+'<small>'+E(x.itemDate||'')+'</small>',E(x.itemBatch||x.scopeMode),E((x.itemQty||1)+(x.itemUnit||'次')),F(x.saleDelta),F(x.costDelta),
   E(x.effective?B.settlementImpact(b,x).label||'已生效':x.state),'<a href="../tour/air-changes.html?id='+encodeURIComponent(x.id)+'">'+E(x.id)+'</a>'
 ]))):'';
}
function purchaseSummary(o,expand=false){
 if(!o.purchase)return '';
 const ps=purchases(o);
 return section('采购明细 · '+o.currency,table(['批次 / 供应商','航班 / 数量','成本支付类型','采购成本','已付','尚应付'],ps.map((p,i)=>{
  const paid=sum(p.plan,'paid');
  return [E((i+1)+' · '+p.supplier)+'<small>'+E(p.date)+'</small>',E(p.flight)+'<small>'+E((p.qty||o.people.length)+(p.unit||'人'))+'</small>',E(p.method),F(p.cost),F(paid),F(round(p.cost-paid))];
 }))+(!expand?'':ps.map((p,i)=>'<details class="ac-panel"><summary>'+E('采购 '+(i+1)+' · '+p.supplier+' · 付款节点')+'</summary>'+
   table(['类型','计划日期','计划金额','实付金额','回单'],p.plan.filter(r=>r.amount).map(r=>[E(r.type),E(r.date),F(r.amount),F(r.paid||0),E(r.ref||'—')]))+'</details>').join('')));
}
function packagePurchase(ps){
 const first=ps[0];
 if(ps.length===1)return first;
 return {parts:ps,supplier:first.supplier,flight:[...new Set(ps.map(p=>p.flight))].join(' / '),date:first.date,
  method:[...new Set(ps.map(p=>p.method))].join(' / '),beforeIssue:sum(ps,'beforeIssue'),
  plan:ps.flatMap(p=>p.plan.map(r=>({...r,supplier:p.supplier})))};
}
function groupOrders(o){
 const id=D.group(o);if(id==='—')return '';
 const list=D.orders().filter(v=>v.company===o.company&&v.id!==o.id&&D.group(v)===id);
 return list.length?'<details class="ac-panel"><summary>同团其他订单 · '+list.length+'</summary>'+
  table(['关联订单','内部团号','客户','采购供应商','采购成本','已付款'],list.map(v=>['<a href="../tour/air-order-detail.html?id='+encodeURIComponent(v.id)+'">'+E(v.id)+'</a>',E(id),E(v.customer),E(purchases(v).map(p=>p.supplier).join(' / ')),D.money(v,v.cost),D.money(v,v.paid||0)]))+'</details>':'';
}
function purchaseScope(o,p,parts,pos,fixed){
 const keys=p.keys||[],people=(o.tickets||[]).map(t=>{
  const key=B.pair(t),l=o.legs.find(v=>v.id===t.legId),name=o.people.find(v=>v.id===t.personId)?.name;
  const other=parts.findIndex((v,i)=>i!==pos&&v.keys?.includes(key));
  return '<label><input type="checkbox" name="included" value="'+E(key)+'" '+(keys.includes(key)?'checked ':'')+(fixed?'disabled':'')+'>'+E([name,l?.flight,t.ticket].filter(Boolean).join(' · '))+(other>=0?' <small>采购 '+(other+1)+'</small>':'')+'</label>';
 });
 return people.length?'<details class="ac-panel"><summary>关联旅客与航段 · <span data-selected-qty>'+(keys.length?keys.length+' 个已选':'按数量登记')+'</span></summary><div class="ac-people">'+people.join('')+'</div></details>':'';
}
function purchaseTabs(o,ps,pos,finance,edit){
 const buttons=ps.length>1?ps.map((p,i)=>'<button type="button" class="btn '+(pos===i?'btn-primary':'btn-secondary')+'" data-part="'+i+'">'+E('采购 '+(i+1)+' · '+(p.supplier||o.supplier||'待选')+(finance?'　待付 '+F(p.cost-sum(p.plan,'paid')):''))+'</button>').join(''):'';
 return groupOrders(o)+'<div class="ac-tools">'+buttons+
   (edit?'<button type="button" class="btn btn-secondary" data-part="add">＋ 增加采购明细</button>':'')+
   (edit&&ps.length>1&&!sum(ps[pos].plan,'paid')?'<button class="ac-action" type="button" data-part="remove">删除本笔</button>':'')+'</div>';
}
function bindPurchase(ctx,ps,pos,read,show,finance){
 const form=ctx.root.querySelector('.ad-form'),el=k=>form.querySelector('[name="'+k+'"]');
 const cost=el('cost'),limit=el('limit');
 const amount=i=>Number(el('amount'+i).value);
 const totals=()=>{
  const total=round(sum(ps.filter((_,i)=>i!==pos),'cost')+Number(cost.value));
  form.querySelector('[data-purchase-total]').textContent='合计 '+ps.length+' 笔　采购成本 '+F(total)+'　已付 '+F(ps.reduce((n,p)=>n+sum(p.plan,'paid'),0));
 };
 if(finance){
  const save=ctx.root.querySelector('[data-ad=save]');
  const amountNow=()=>{
   const total=[0,1,2,3].reduce((n,i)=>n+Number(el('pay'+i).value),0);
   save.disabled=total<=0;save.textContent=total>0?'确认实付 '+F(total):'暂无实付';
  };
  [0,1,2,3].forEach(i=>el('pay'+i).oninput=amountNow);amountNow();
 }else{
  const supplier=el('supplier');
  supplier.onchange=()=>{
   const tab=form.querySelector('[data-part="'+pos+'"]');
   if(tab)tab.textContent='采购 '+(pos+1)+' · '+supplier.value;
  };
  let lastCost=+cost.value;
  const balance=()=>{
   el('amount3').value=round(Number(cost.value)-amount(0)-amount(1)-amount(2));
   if(+limit.value===lastCost||+limit.value>+cost.value)limit.value=cost.value;
   lastCost=+cost.value;totals();
  };
  [cost,...[0,1,2].map(i=>el('amount'+i))].forEach(x=>x.oninput=balance);
  form.querySelectorAll('[name=included]').forEach(box=>box.onchange=()=>{
   const n=form.querySelectorAll('[name=included]:checked').length;
   form.querySelector('[data-selected-qty]').textContent=n?n+' 个已选':'按数量登记';
  });
 }
 totals();
 form.addEventListener('input',()=>{
  if(!finance)ps.edited=true;
  const pay=ctx.root.querySelector('a[href*="payOrder"]');
  if(pay)pay.hidden=true;
 });
 form.querySelectorAll('[data-part]').forEach(button=>button.onclick=()=>{
  const action=button.dataset.part;
  if(action==='add'||action==='remove')ps.edited=true;
  if(!finance)ps[pos]=read();
  if(action==='add'){
   const p=ps[pos],open=Math.max(0,p.plan[3].amount-(p.plan[3].paid||0));
   const qty=Math.max(1,Math.floor(p.qty/2)),share=round(open*qty/Math.max(2,p.qty));
   p.qty=Math.max(1,p.qty-qty);p.cost=round(p.cost-share);
   p.beforeIssue=Math.min(p.beforeIssue,p.cost);p.plan[3].amount=round(p.plan[3].amount-share);
   ps.push({supplier:'',qty,flight:p.flight,date:p.date,method:p.method,unit:p.unit,cost:share,beforeIssue:share,
     plan:p.plan.map((r,i)=>({date:r.date,type:r.type,amount:i===3?share:0,paid:0}))});
   return show(ps.length-1);
  }
  if(action==='remove'){
   const p=ps.splice(pos,1)[0],to=ps[0];
   to.cost=round(to.cost+p.cost);to.plan[3].amount=round(to.plan[3].amount+p.cost);
   to.beforeIssue=round(to.beforeIssue+p.beforeIssue);to.qty+=p.qty;
   return show(0);
  }
  show(+action);
 });
}
Object.assign(D,{adjustments,groupOrders,purchaseSummary,packagePurchase,purchaseTabs,purchaseScope,bindPurchase});


function partFor(o,t){
 const ps=purchases(o);
 const linked=ps.filter(p=>t.keys?.some(k=>p.keys?.includes(k)));
 const matches=linked.length?linked:ps.filter(p=>p.flight&&t.flight&&p.flight.includes(t.flight));
 return ps.length===1?ps[0]:matches.length===1?matches[0]:null;
}
function settlementRows(o,rows,draft){
 const hasTicket=rows.some(t=>t.ticket),ps=purchases(o);
 const price=(i,t,k)=>D.input(k+i,draft?.rows[i]?.[k]??t[k],'number',t.item?'readonly':'min="0"');
 function group(items,extra){
  if(!items.length)return '';
  const header=extra?['选择','收支项目 / 来源','收入','成本']:['选择','票号 / 乘客','收入','采购成本','票面价','税费'];
  if(!extra&&ps.length>1)header.push('采购归属');
  return table(header,items.map(t=>{
   const i=rows.indexOf(t),checked=draft?draft.rows[i].selected:!hasTicket||t.ticket||t.item;
   const pick=D.input('take'+i,i,'checkbox',(checked?'checked ':'')+'aria-label="选择第 '+(i+1)+' 项"');
   if(extra)return [pick,E(t.item)+'<small>'+E(t.extraId||o.cancellation?.category||'原单定损')+'</small><span hidden>'+price(i,t,'fare')+price(i,t,'tax')+'</span>',price(i,t,'sale'),price(i,t,'cost')];
   const name=o.people.find(p=>p.id===t.personId)?.name;
   const details='<details class="ac-row"><summary>'+E(t.ticket||'未出票')+' · '+E(name||'名单待补')+'</summary>'+
    E([t.flight,t.passengerType,t.ticketKind,t.airline,t.method,t.region,t.issuedDate&&'出票 '+t.issuedDate,t.refundDate&&'退票 '+t.refundDate,t.airlineNo&&'航司订单号 '+t.airlineNo].filter(Boolean).join(' · '))+
    (t.daily?'<small>日报代理费 '+F(t.daily.agency)+'　费率 '+E(t.daily.rate)+'</small>':'')+'</details>';
   const cells=[pick,details,...['sale','cost','fare','tax'].map(k=>price(i,t,k))];
   if(ps.length>1){
    const options=['待核对',...ps.map((p,i)=>'采购 '+(i+1)+' · '+p.supplier)];
    cells.push(select('part'+i,options,draft?.rows[i].part||options[ps.indexOf(partFor(o,t))+1]));
   }
   return cells;
  }));
 }
 return group(rows.filter(t=>!t.item),false)+group(rows.filter(t=>t.item),true);
}
function reviewFields(o,meta){
 return '<details class="ac-panel"><summary>成本分项与业务归属 · '+E(o.customer)+'</summary>'+
 grid(field('业务客户','client',meta.client||o.customer)+field('结算客商','customer',o.customer,'text','readonly')+
  choice('业务归属','relationship',['内部','外部'],meta.relationship||(o.customerType==='内部'?'内部':'外部'))+
  field('来源任务号','taskNo',meta.taskNo||o.taskNo||'')+
  field('不含税成本','baseCost',meta.baseCost??'','number')+field('前返金额','rebate',meta.rebate??'','number')+
  field('本批应付','netCost',meta.netCost??'','number')+field('分项依据','costNote',meta.costNote||''))+'</details>';
}
function batchReview(s){
 const groups=s.lines.flatMap(l=>l.ticketRows||[]);
 if(!groups.length)return '';
 const items=groups.filter(t=>t.item);
 const fees=items.length?section('其他收支及定损',table(['项目','原单 / 调整单','收入','成本'],items.map(t=>[E(t.item),E(t.extraId||t.order),F(t.sale),F(t.cost)]))):'';
 const rows=groups.filter(t=>!t.item&&t.supplier);
 return fees+(rows.length?section('采购及出票来源',table(['票号 / 航班','供应商','成本支付类型','录入方式','代理费','费率'],rows.map(t=>[E(t.ticket||t.flight||'待补'),E(t.supplier),E(t.payMethod||'—'),t.daily?'BSP 日报':'手工录入',F(t.daily?.agency??t.agency),E(t.daily?.rate??'—')]))):'');
}
Object.assign(D,{partFor,settlementRows,reviewFields,batchReview});

})(window.AirDemand,window.AirBusiness);
