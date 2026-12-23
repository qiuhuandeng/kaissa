/* 订单、出票、财务与查询共用的单票资料。金额均按原币，分摊余分放在末行。 */
(function(){
'use strict';
const D=window.AirDemand={}, M=window.AirOrders, B=window.AirBusiness;
B.useDemandPolicy();
const round=n=>Math.round((Number(n)+Number.EPSILON)*100)/100;
const sum=(a,k)=>round(a.reduce((n,r)=>n+Number(r[k]||0),0));
const day=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
const group=o=>o?.customerType==='内部'?o.group||o.passNo||'—':o?.internalGroup||'—';
// 航服团号用于查票和查款。内部团号仍由委托来源提供，只有它能决定内部接收公司。
const airGroup=o=>o?.airGroup||'';
function assignGroup(o){
 if(o.type!=='团队票'||!o.onDemand||!o.id)return;
 const inside=o.customerType==='内部',tour=inside&&M.teamSource.groups.find(x=>x.id===o.group);
 if(inside){
  o.airGroup=o.group?'HF-'+o.group:'';
  o.productName=tour?.name||o.productName;
  o.departOn=o.legs[0]?.date;
  o.returnOn=o.legs.at(-1)?.date;
  delete o.clientCategory;
  o.externalGroup='';
 }else{
  o.airGroup='HF-T-'+o.id.replace(/^HF/,'');
  o.clientCategory||='商散';
  o.productName=o.productName?.trim()||o.requestLegs.map(l=>l.from+'—'+l.to).join(' / ')+'机票';
  o.departOn=o.departOn||o.requestLegs[0]?.date;
  o.returnOn=o.returnOn||o.requestLegs.at(-1)?.date;
 }
}
const kinds=o=>[...new Set(o.tickets.map(t=>t.ticketKind).filter(Boolean))].join(' / ')||M.orderType(o);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>v==null||v===''?'—':Number(v).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const money=(o,v)=>esc(o.currency)+' '+fmt(v);
const uid=p=>p+Date.now()+Math.floor(Math.random()*100);
const orders=()=>M.load().orders.filter(o=>o.type!=='包机票'&&!o.charterVersion);
const dbKey='air-order-documents-1';
const docs=()=>JSON.parse(sessionStorage.getItem(dbKey)||'null')||{daily:[],bills:[]};
const store=db=>sessionStorage.setItem(dbKey,JSON.stringify(db));
const allocations=(n,i,count)=>round(Math.round(Number(n||0)*100*(i+1)/count)/100-Math.round(Number(n||0)*100*i/count)/100);
const fareKeys=['fare','tax','other','agency','cost','sale','service'];
function fareTotal(lines){
 const result={};
 for(const key of ['count',...fareKeys]){
  result[key]=round(lines.reduce((n,r)=>n+Number(r.count||0)*(key==='count'?1:round(r[key]||0)),0));
 }
 result.income=round(result.sale+result.service);
 result.margin=round(result.income-result.cost);
 return result;
}
// 整单转分行时，按分拆出单价。末人补足尾差，切换录入方式不会改变原金额。
function splitFare(o,n){
 const groups=o.counts&&Object.values(o.counts).reduce((count,v)=>count+Number(v),0)===n?[['成人',o.counts.adult],['儿童',o.counts.child],['婴儿',o.counts.infant]]:[['成人',n]];
 const lines=[];
 let pos=0;
 for(const [type,qty] of groups){
  for(let i=0;i<Number(qty)&&pos<n;i++,pos++){
   const row={type,count:1};
   for(const k of fareKeys){
    const cents=Math.round(Number(o[k]||0)*100),unit=Math.floor(cents/n);
    row[k]=(pos===n-1?cents-unit*(n-1):unit)/100;
   }
   const last=lines.at(-1);
   if(last&&last.type===type&&fareKeys.every(k=>last[k]===row[k]))last.count++;
   else lines.push(row);
  }
 }
 return lines;
}
function fareNames(o,lines,i){
 const start=lines.slice(0,i).reduce((v,r)=>v+Number(r.count||0),0);
 const n=Number(lines[i].count||0),names=o.people.slice(start,start+n).map(p=>p.name);
 return names.join('、')+(n>names.length?' 待补 '+(n-names.length)+' 人':'');
}
function fareInfo(o){
 if(!o.fareLines?.length)return '';
 return section('分行报价 · '+o.currency,table(['旅客类型','对应名单','人数','票面价 / 人','税费 / 人','其他 / 人','代理费 / 人','成本 / 人','报价 / 人','服务费 / 人','应收合计','成本合计','毛利'],
  o.fareLines.map((r,i)=>{
   const a=fareTotal([r]);
   return [esc(r.type),esc(fareNames(o,o.fareLines,i)),a.count,...fareKeys.map(k=>fmt(r[k])),fmt(a.income),fmt(a.cost),fmt(a.margin)];
  })));
}
// 同一人多张票按张分，同一票号多段只算一张。每项须与剩余订单金额相符才沿用分行金额。
function ticketPrices(o,list){
 if(!o.fareLines?.length||fareTotal(o.fareLines).count!==o.people.length)return null;
 const prices=new Map();
 let start=0;
 for(const r of o.fareLines){
  for(const p of o.people.slice(start,start+Number(r.count))){
   const own=list.filter(t=>t.personId===p.id);
   own.forEach((t,i)=>{
    const split=k=>allocations(r[k],i,own.length);
    prices.set(t,{fare:split('fare'),tax:split('tax'),cost:split('cost'),service:split('service'),agency:split('agency'),sale:round(split('sale')+split('service')),passengerType:r.type});
   });
  }
  start+=Number(r.count);
 }
 return prices.size===list.length?prices:null;
}
function tickets(o,b=B.load()){
 const rows=new Map();
 for(const t of o.tickets||[]){
  const key=t.ticket||B.pair(t), leg=o.legs.find(l=>l.id===t.legId)||{};
  if(!rows.has(key))rows.set(key,{...t,flight:leg.flight,keys:[],method:t.method||(o.source==='BSP'?'BSP':o.source==='航司平台'?'航司平台':'其他'),
   region:t.region||M.geo([leg]),airline:t.airline||leg.carrier||o.carrier||o.supplier,
   issuedDate:t.issuedDate||(t.ticket?o.tradeDate:'')||'',ticketKind:t.ticketKind||M.orderType(o)});
  rows.get(key).keys.push(B.pair(t));
 }
 // 已按票提过的金额沿用结算明细，剩下的金额才在未提客票之间暂分。
 const used=b.settlements.filter(s=>s.state!=='已作废'&&!s.parent).flatMap(s=>s.lines.filter(l=>l.orderId===o.id).flatMap(l=>l.ticketRows||[]));
 const totals={sale:round(Number(o.sale||0)+Number(o.service||0)),cost:o.cost,fare:o.fare,tax:o.tax};
 const list=[...rows.values()],open=[];
 for(const t of list){
  const refund=b.changes.find(c=>c.effective&&c.orderId===o.id&&c.type==='退票'&&c.scope.some(k=>t.keys.includes(k)));
  Object.assign(t,{order:o.id,group:group(o),refundDate:refund?.refundDate||''});
  const saved=used.filter(r=>r.ticket&&r.ticket===t.ticket||r.keys.some(k=>t.keys.includes(k)));
  if(saved.length){for(const key of Object.keys(totals))t[key]=sum(saved,key);}
  else open.push(t);
 }
 const prices=ticketPrices(o,list);
 if(prices)for(const t of list){
  t.passengerType=prices.get(t).passengerType;
  t.service=prices.get(t).service;
  t.agency=prices.get(t).agency;
 }
 for(const [key,total] of Object.entries(totals)){
  const reductions=(o.reductions||[]).filter(x=>x.state==='已确认'&&x.refunds);
  const losses=key==='sale'?sum(reductions,'charge'):key==='cost'?sum(reductions,'loss'):0;
  const rest=round(Number(total||0)-losses-sum(used.filter(t=>!t.item),key));
  const priced=prices&&sum(open.map(t=>prices.get(t)),key)===rest;
  open.forEach((t,i)=>{t[key]=priced?prices.get(t)[key]:allocations(rest,i,open.length);});
 }
 return list;
}
const issued=(o,b)=>tickets(o,b).filter(t=>t.ticket&&t.state==='已出票');
// 预先送审的行按旅客及航段补看票号，历史结算金额取当批存档。
function batchTickets(o,l,b){
 const live=issued(o,b);
 if(!l.ticketRows){
  const keys=b.changes.filter(c=>l.changeIds?.includes(c.id)).flatMap(c=>c.scope||[]);
  return keys.length?live.filter(t=>t.keys.some(k=>keys.includes(k))):live;
 }
 return l.ticketRows.map(r=>{
  const t=live.find(v=>v.ticket===r.ticket||r.keys.some(k=>v.keys.includes(k)));
  return t?{...r,ticket:t.ticket,region:t.region,method:t.method,airline:t.airline,airlineNo:t.airlineNo,issuedDate:t.issuedDate,refundDate:t.refundDate}:r;
 });
}
const batches=(o,b=B.load())=>b.settlements.filter(s=>s.state!=='已作废'&&s.lines.some(l=>l.orderId===o.id));
const locked=o=>batches(o).some(s=>s.versions.length||s.state==='审核中');
const table=(h,rows)=>'<div class="ad-scroll"><table class="ad-table"><thead><tr>'+h.map(t=>'<th>'+esc(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<div class="ad-none">暂无记录</div>')+'</div>';
const section=(t,v)=>'<section class="ad-section"><div class="drawer-section-head"><h3 class="drawer-section-title">'+esc(t)+'</h3></div>'+v+'</section>';
const btn=(s,a,primary=false)=>'<button type="button" class="btn btn-'+(primary?'primary':'secondary')+'" data-ad="'+esc(a)+'">'+esc(s)+'</button>';
const input=(k,v='',type='text',attrs='')=>'<input name="'+k+'" type="'+type+'" value="'+esc(v)+'" '+(type==='number'?'step="0.01" ':'')+attrs+'>';
const field=(t,k,v,type,attrs)=>'<label>'+esc(t)+input(k,v,type,attrs)+'</label>';
const grid=v=>'<div class="ad-grid">'+v+'</div>';
const select=(k,values,v)=>'<select name="'+k+'">'+values.map(a=>'<option '+(a===v?'selected':'')+'>'+esc(a)+'</option>').join('')+'</select>';
const heading=o=>'<div class="ad-strip"><b>'+esc(o.id)+'</b>内部团号 '+esc(group(o))+(airGroup(o)?'　航服团号 '+esc(airGroup(o)):'')+'　'+esc(o.customer)+'　'+esc(o.currency)+'</div>';
const ticketHeaders=['票号','出票方式','出票日期','退票日期','国内 / 国际','航空公司','航空公司订单号','票种','采购成本','票面价','税费','关联订单','内部团号'];
const ticketCells=t=>[t.item||t.ticket,t.method,t.issuedDate,t.refundDate,t.region,t.airline,t.method==='航司平台'?t.airlineNo:'',t.ticketKind,fmt(t.cost),fmt(t.fare),fmt(t.tax),t.order,t.group].map(x=>esc(x||'—'));
const ticketTable=(o,rows=issued(o),edit=false)=>rows.some(t=>!t.item)?section('客票明细',
 table(['票号','乘客 / 旅客类型','收入','采购成本','毛利',...(o.fareLines?['代理费','服务费']:[]),...ticketHeaders.slice(1,8),...ticketHeaders.slice(9)],rows.filter(t=>!t.item).map(t=>{
  const cells=ticketCells(t),name=o.people.find(p=>p.id===t.personId)?.name;
  return [cells[0]+(edit?'<button type="button" class="ac-action" data-ao="correct-ticket" data-id="'+esc(t.ticket)+'">更正</button>':''),esc([name,t.passengerType].filter(Boolean).join(' · ')||'—'),fmt(t.sale),fmt(t.cost),fmt(round(t.sale-t.cost)),...(o.fareLines?[fmt(t.agency),fmt(t.service)]:[]),...cells.slice(1,8),...cells.slice(9)];
 }))):'';
function progress(o,received){
 const business=B.load(),records=batches(o,business),inv=window.AirClose.load().invoices.filter(i=>i.order===o.id);
 const drafting=docs().drafts?.[o.id]&&D.pending(o,business).length;
 const waiting=records.some(s=>s.state==='已结算'&&!s.parent&&!s.revision&&B.secondSettlementScope(business,s).changes.length);
 return '<div class="ad-stage">'+['客户实收 '+money(o,received??o.received??0),'采购 '+(o.purchase?'已登记':o.paid?'已付':'未登记'),'已付 '+money(o,o.paid||0),'已出票 '+issued(o).length+' 张','结算 '+(waiting?'待二次结算':drafting?'暂存待提交':records[0]?.state||'未提'),'发票 '+(inv[0]?.state||'未申请')].map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>';
}
function advanceInfo(o){
 const F=window.AirFunds,db=F.load(),a=F.advanceAccounts(db).find(a=>a.id===F.advanceKey(o));
 if(!a)return '';
 const rows=a.receipts.filter(t=>t.receipt.sourceOrderId===o.id);
 if(!rows.length&&!a.available)return '';
 const link='<a class="ao-link" href="../finance/air-funds.html?tab=客户预收&amp;advance='+encodeURIComponent(a.id)+'">查看客户预收</a>';
 return section('客户预收','<div class="ad-strip">客户可用余额 '+money(o,a.available)+link+'</div>'+
  (rows.length?table(['本单登记的到账单','到账日期','到账金额','已转实收','已退余额','退款处理中','可用余额'],
   rows.map(t=>[esc(t.receipt.id),esc(t.receipt.date),...['incoming','applied','refunded','refundPending','available'].map(k=>fmt(t[k]))])):''));
}
function purchaseInfo(o){
 if(o.purchase?.parts&&D.purchaseSummary)return D.purchaseSummary(o,true);
 const p=o.purchase;
 return p?section('采购与付款',table(['采购公司','航班','采购日期','付款方式','采购成本','已付款','尚应付'],[[esc(p.supplier),esc(p.flight),esc(p.date),esc(p.method),fmt(o.cost),fmt(o.paid),fmt(round(o.cost-o.paid))]])+planTable(p)):'';
}
const planTable=p=>table(['付款类型','计划日期','计划付款','实付日期','已付金额','回单'],p.plan.filter(r=>r.amount>0).map(r=>[r.type,esc(r.date),fmt(r.amount),esc(r.paidAt||'—'),fmt(r.paid||0),esc(r.ref||'—')]));
const invoiceInfo=o=>{
 const rows=window.AirClose.load().invoices.filter(i=>i.order===o.id);
 return rows.length?section('款票记录',table(['单据','方向','内容','金额','进度'],rows.map(i=>[esc(i.id),i.side,esc(i.item),fmt(i.amount),i.state]))):'';
};
function saveOrder(o){
 const data=M.load(),i=data.orders.findIndex(x=>x.id===o.id);
 if(i<0)throw Error('原订单不存在');
 data.orders[i]=o;M.save(data);
}
function drawer(c,title,body,footer,handlers){
 if(c?.open)c.open(title,'<div class="ad-form">'+body+'<div class="ad-alert" role="alert"></div></div>',footer);
 else{
  document.getElementById('ad-modal')?.remove();
  const modal=document.createElement('div');modal.id='ad-modal';modal.className='modal-overlay drawer-overlay show';
  modal.innerHTML='<div class="modal drawer-modal" role="dialog" aria-modal="true"><div class="modal-header"><h2 class="modal-title">'+esc(title)+'</h2><button class="modal-close" data-ad="close">×</button></div><div class="modal-body ad-form">'+body+'<div class="ad-alert" role="alert"></div></div><div class="modal-footer">'+btn('关闭','close')+footer+'</div></div>';
  document.body.append(modal);
  modal.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();modal.remove();}});
  modal.querySelector('.modal-close').focus();
 }
 const root=c?.open?c.root.querySelector('#ao-layer'):document.querySelector('#ad-modal');
 root.querySelector('.drawer-modal').classList.add('ad-wide');
 const error=m=>{const msg=root.querySelector('.ad-alert');msg.textContent=m;msg.scrollIntoView({block:'nearest'});};
 const done=msg=>{if(c?.open)c.close(true);else root.remove();c?.refresh?.();if(msg)c?.toast?.(msg);};
 const val=k=>root.querySelector('[name="'+k+'"]')?.value.trim()||'';
 const x={root,done,error,val,num:k=>round(val(k))};
 for(const el of root.querySelectorAll('[data-ad]'))el.onclick=async()=>{try{if(el.dataset.ad==='close')return done();await handlers[el.dataset.ad]?.(x);}catch(e){error(e.message);}};
 return x;
}
function purchase(o,c,finance=false,draft,index){
 const suppliers=window.AirFunds.load().sources.filter(s=>s.company===o.company&&s.approved&&!['包机协议','BSP'].includes(s.type)).map(s=>s.supplier);
 const ps=draft||structuredClone(D.purchases(o));
 const pos=ps[index] && (!finance||sum(ps[index].plan,'paid')<ps[index].cost)?index:(finance?Math.max(0,ps.findIndex(v=>sum(v.plan,'paid')<v.cost)):0);
 const p=ps[pos],paid=sum(p.plan,'paid'),cost=Number(p.cost||0),lock=locked(o);
 const plan=['一定','二定','三定','票款'].map((type,i)=>p.plan?.length===4?p.plan[i]:{type,amount:i===3?cost:0,paid:i===3?paid:0,date:day()});
 const fixed=lock&&o.purchase||finance?'readonly':'';
 const choices=[...new Set([o.supplier,...suppliers,p.supplier].filter(Boolean))];
 const suggested=p.supplier||choices.find(s=>!ps.some(v=>v.supplier===s))||o.supplier;
 if(!p.supplier)p.supplier=suggested;
 if(!draft&&o.reductions?.length&&!o.purchase?.parts&&cost>=paid&&sum(plan,'amount')!==cost){
  let left=round(cost-paid);
  plan.forEach((r,i)=>{
   const amount=i===3?left:Math.min(left,round(r.amount-(r.paid||0)));
   r.amount=round((r.paid||0)+amount);left=round(left-amount);
  });
  p.beforeIssue=Math.min(cost,p.beforeIssue??cost);
 }
 const body=heading(o)+D.purchaseTabs(o,ps,pos,finance,!fixed)+section(ps.length>1?'采购 '+(pos+1):'按单采购',grid((paid||fixed?field('采购公司 / 供应商','supplier',p.supplier||o.supplier,'text','readonly'):'<label>采购公司 / 供应商'+select('supplier',choices,suggested)+'</label>')+field('采购航班','flight',p.flight||o.legs.map(l=>l.flight).join(' / '),'text',fixed)+field('采购日期','date',p.date||day(),'date',fixed)+
  (fixed?field('付款方式','method',p.method||'银行汇款','text',fixed):'<label>付款方式'+select('method',['银行汇款','航司平台预付','BSP 结算'],p.method)+'</label>')+
  field('采购成本','cost',cost,'number',lock?'readonly':fixed)+field('出票前应付','limit',p.beforeIssue??cost,'number',fixed)+
  field('采购数量','qty',p.qty||o.requestedCount||o.people.length||1,'number',fixed)+(fixed?field('单位','unit',p.unit||'人','text',fixed):'<label>单位'+select('unit',['人','张','段','组'],p.unit)+'</label>'))+D.purchaseScope(o,p,ps,pos,fixed))+
 section('计划付款节点',table(['付款类型','计划日期','计划金额','已付金额',...(finance?['本次实付']:['实付日期'])],plan.map((r,i)=>[r.type,input('date'+i,r.date,'date',fixed),input('amount'+i,r.amount,'number',fixed),fmt(r.paid||0),finance?input('pay'+i,round(r.amount-(r.paid||0)),'number'):esc(r.paidAt||'—')]))+
 '<div class="ac-balance" data-purchase-total></div>')+
 (finance?grid(field('付款日期','paidAt',day(),'date')+field('付款回单号','ref',uid('HK'))):'');
 const payLink=o.purchase&&Number(o.paid||0)<Number(o.cost)&&!draft?.edited?'<a class="btn btn-secondary" href="../finance/air-funds.html?tab=付款办理&amp;payOrder='+encodeURIComponent(o.id)+'&amp;part='+pos+'">办理付款</a>':'';
 const returnLink=finance?'<a class="btn btn-secondary" href="../tour/air-order-detail.html?id='+encodeURIComponent(o.id)+'">查看机票订单</a>':'';
 const footer=finance?returnLink+btn('确认实付','save',true):payLink+(fixed?'':btn('保存采购计划','save',true));
 const read=()=>{
  const {num,val,root}=ctx;
  const keys=[...root.querySelectorAll('[name=included]:checked')].map(x=>x.value);
  if(!finance&&!fixed)ps.forEach((v,i)=>{if(i!==pos&&v.keys)v.keys=v.keys.filter(k=>!keys.includes(k));});
  return {supplier:val('supplier'),flight:val('flight'),date:val('date'),method:val('method'),qty:num('qty'),unit:val('unit'),keys,
   cost:num('cost'),beforeIssue:num('limit'),plan:plan.map((r,i)=>({...r,date:val('date'+i),amount:num('amount'+i)}))};
 };
 const ctx=drawer(c,finance?'确认采购付款':'采购与付款',body,footer,{save({num,val,done}){
  const current=orders().find(x=>x.id===o.id);
  if(!current||current.paid!==o.paid||JSON.stringify(current.purchase)!==JSON.stringify(o.purchase))throw Error('原付款资料已变更，请重新打开本单');
  const next=structuredClone(current),cost=num('cost');
  if(!finance&&locked(o)&&(o.purchase||cost!==Number(o.cost)))throw Error('已提结算，成本调整请走二次结算');
  if(cost<paid)throw Error('采购成本不能低于已付金额 '+fmt(paid));
  ps[pos]=read();
  for(const [i,part] of ps.entries()){
   const amounts=part.plan;
   if(part.cost<sum(amounts,'paid'))throw Error('采购 '+(i+1)+' 成本不能低于已付金额');
   if(amounts.some(r=>r.amount<(r.paid||0))||sum(amounts,'amount')!==part.cost)throw Error('采购 '+(i+1)+' 各节点不能低于已付，计划合计须等于采购成本');
   if(part.beforeIssue>part.cost||part.beforeIssue<0||part.cost>0&&!part.beforeIssue)throw Error('采购 '+(i+1)+' 请核对出票前应付金额');
  }
  const rows=ps[pos].plan;
  if(finance){
   rows.forEach((r,i)=>{
    const n=num('pay'+i);if(n<0||round((r.paid||0)+n)>r.amount)throw Error('本次实付超过节点余额');
    if(n){r.paid=round((r.paid||0)+n);r.paidAt=val('paidAt');r.ref=val('ref');(r.receipts??=[]).push({date:r.paidAt,amount:n,ref:r.ref});}
   });
   next.paid=sum(rows,'paid');if(next.paid<=paid)throw Error('没有新增实付');
  }
  next.purchase=D.packagePurchase(ps);
  Object.assign(next,{onDemand:true,supplier:ps[0].supplier,cost:sum(ps,'cost'),paid:sum(next.purchase.plan,'paid'),
   costBasis:ps.map(x=>[x.supplier,x.date,x.flight].join(' ')).join('、'),costConfirmed:true});
  saveOrder(next);done(finance?'已登记实付':'已保存采购计划');
  if(finance&&c.fromOrder)drawer(c,'付款结果',heading(next)+purchaseInfo(next),returnLink,{});
 }});
 D.bindPurchase(ctx,ps,pos,read,i=>purchase(o,c,finance,ps,i),finance);
}
const dailyHeaders=['订单号','内部团号','应收金额','客户','票号','出票日期','航空公司','国内/国际','姓名','航班号','订座编号','起止地','票面价','税费','代理费','代理费率'];
const dailyRows=()=>docs().daily.concat(['周舟','宋佳','顾宁'].map((name,i)=>['HF-D1223','—',1350,'华远科技有限公司','999122300000'+(i+1),day(),'中国国际航空','国内',name,'CA1501','KT23BJ','PEK-SHA',1100,100,15,'0%']),[['HF-D1222','—',4500,'华远科技有限公司','9991222000003',day(),'中国国际航空','国内','李梅','CA1501'],['HF20261017002','—',1550,'华远科技有限公司','9991222000004',day(),'中国国际航空','国内','王强','CA1501']]).map(r=>dailyHeaders.map((_,i)=>r[i]??''));
async function excel(){await window.caesarLoadLibrary('JSZip');return window.caesarLoadLibrary('AirOrdersExcel');}
function daily(c,demo=dailyRows().slice(-5),filename='演示资料 · 5 行'){
 const rows=a=>table(dailyHeaders,a.map((r,i)=>r.map((v,j)=>input('r'+i+'c'+j,v))));
 const body=section('BSP 出票日报','<div class="ad-strip"><input type="file" accept=".xlsx,.csv">'+btn('下载模板','template')+'</div><div class="ad-filename">'+esc(filename)+'</div>')+section('逐票核对','<div id="ad-preview">'+rows(demo)+'</div>');
 const ctx=drawer(c,'导入 BSP 日报',body,btn('确认导入','save',true),{
  async template(){(await excel()).download('BSP出票日报.xlsx',[],[],[dailyHeaders]);},
  save({root,val}){
   const d=docs(),list=[...root.querySelectorAll('#ad-preview tbody tr')].map((_,i)=>dailyHeaders.map((_,j)=>val('r'+i+'c'+j)));
   let count=0;
   list.forEach(r=>{r[4]=r[4].replace(/[\s-]/g,'');if(!/^\d{13}$/.test(r[4])||d.daily.some(v=>v[4]===r[4]))return;d.daily.push(r);count++;});
   store(d);drawer(c,'日报导入结果',section('本批结果','已导入 '+count+' 行，重复或票号待核 '+(list.length-count)+' 行'),btn('返回核对','back'),{back:()=>daily(c,list,filename)});
  }
 });
 ctx.root.querySelector('[type=file]').onchange=async e=>{
  try{
   const file=e.target.files[0],grid=await (await excel()).readGrid(file),header=grid.shift();
   if(!header.includes('票号')||!grid.length)throw Error('未识别票号或明细，保留原资料');
   ctx.root.querySelector('#ad-preview').innerHTML=rows(grid.map(r=>dailyHeaders.map(k=>r[header.indexOf(k)]||'')));
   ctx.root.querySelector('.ad-filename').textContent=filename=file.name+' · '+grid.length+' 行';
  }catch(err){ctx.error(err.message);}
 };
}
function orderAction(a,o,c){return ({daily:()=>daily(c),purchase:()=>purchase(o,c),settle:()=>D.settle(o,c),invoice:()=>D.invoice(o,c)})[a]();}
Object.assign(D,{fareKeys,fareTotal,splitFare,fareNames,fareInfo,airGroup,assignGroup,day,round,sum,group,kinds,orders,docs,store,issued,tickets,batchTickets,batches,locked,esc,fmt,money,uid,table,section,btn,input,field,grid,select,heading,ticketHeaders,ticketCells,ticketTable,progress,advanceInfo,purchaseInfo,invoiceInfo,saveOrder,drawer,purchase,dailyRows,excel,orderAction});
})();

/* 每张票只进一个原结算批次。后续增减由原二次结算单承接。 */
(function(D){
'use strict';
const {sum,round,day,uid,group,batches,issued,table,section,heading,btn,drawer,field,grid,input,esc,fmt,ticketCells,ticketHeaders}=D;
const B=window.AirBusiness;
function pending(o,b){
 const lines=batches(o,b).filter(s=>!s.parent).flatMap(s=>s.lines.filter(l=>l.orderId===o.id));
 if(o.cancellation){
  const x=o.cancellation;
  return lines.length||x.state!=='已确认'?[]:[{item:'取消罚金',keys:['loss:'+o.id],sale:x.sale,cost:x.cost,fare:0,tax:0,order:o.id,group:group(o)}];
 }
 const all=D.tickets(o,b);
 for(const [i,x] of (o.reductions||[]).entries()){
  if(x.state==='已确认'&&x.refunds&&(x.charge||x.loss))
   all.push({item:'减人定损 · '+x.names.join('、'),keys:['reduction:'+i],sale:x.charge,cost:x.loss,fare:0,tax:0,order:o.id,group:group(o)});
 }
 const rows=all.filter(t=>!lines.some(l=>!l.ticketRows||l.ticketRows.some(r=>r.ticket&&r.ticket===t.ticket||r.keys.some(k=>t.keys.includes(k)))));
 // 首批可随原票提交已生效的补收。结算后的增减走原二次结算。
 if(!lines.length)for(const x of b.changes.filter(x=>x.orderId===o.id&&x.effective&&x.type==='其他费用调整'&&!x.repricing&&x.saleDelta>=0&&x.costDelta>=0)){
  rows.push({item:x.feeItem||x.type,extraId:x.id,keys:['item:'+x.id],sale:Number(x.saleDelta),cost:Number(x.costDelta),fare:0,tax:0,order:o.id,group:group(o)});
 }
 return rows;
}
function settlementKey(o,rows){
 return JSON.stringify([o.id,o.customer,o.currency,o.supplier,...rows.map(t=>[t.keys,t.ticket,t.method,t.region,t.sale,t.cost,t.fare,t.tax])]);
}
function settlementRecords(s){
 if(!s?.submittedByOrder)return '';
 const m=s.submittedByOrder;
 const pairs=[['业务客户',m.client],['业务归属',m.relationship],['来源任务号',m.taskNo],['不含税成本',m.baseCost],['前返金额',m.rebate],['本批应付',m.netCost],['分项依据',m.costNote],['航服团号',m.airGroup],['产品名称',m.productName],['出团 / 回团',m.trip],['供应商',m.supplier],
   ['成本支出方式',m.method],['成本确认人',m.owner],['成本部门',m.department],['联系人',m.contact],['联系电话',m.phone],
   ['电子邮箱',m.email],['结算附件',m.attachment],['结算备注',m.memo]];
 return (D.correctionLog?.(s)||'')+(D.batchReview?.(s)||'')+section('结算资料','<dl class="ad-cert">'+pairs.filter(([,v])=>v).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>');
}
function settle(o,c){
 const b=B.load(),existing=batches(o,b),rows=pending(o,b);
 const confirmed=existing.find(s=>s.state==='已结算'&&!s.parent&&!s.revision&&B.secondSettlementScope(b,s).changes.length);
 const actions={};
 const history=existing.length?section('结算记录',table(['结算单','批次','审批状态','收入','成本','另列应付','内部推送'],existing.map(s=>{
  const v=B.total(s.lines);
  const fix=!s.parent&&s.lines.some(l=>l.orderId===o.id&&l.ticketRows?.some(r=>r.ticket));
   if(fix)actions['correct'+s.id]=()=>D.correction(o,c,null,s.id);
   return [esc(s.id)+(fix?btn('更正','correct'+s.id):''),s.parent?'二次结算':'原结算',s===confirmed?'待二次结算':s.state,fmt(v.sale),fmt(v.cost),fmt(s.payableDelta),esc(s.delivery?.state||'—')];
 }))):'';
 const priceFields=['sale','cost','fare','tax'];
 const key=settlementKey(o,rows);
 const saved=D.docs().drafts?.[o.id];
 const draft=saved?.key===key?saved:null;
 const meta=draft?.meta||{};
 const bank=window.AirFunds.load();
 window.AirFunds.syncOrders(bank,[o],b);
 const paidText='实收 '+fmt(window.AirFunds.received(bank,o))+'　实付 '+fmt(o.paid||0);
 const ps=D.purchases(o);
 const body=heading(o)+(D.losses?.(o)||'')+(D.adjustments?.(o,b)||'')+history+(D.correctionLog?.(o)||'')+(rows.length?section('本次结算 · '+o.currency,
  '<div class="ad-strip">'+(draft?'已暂存 · 待提交　':saved?'原暂存范围已变化，已按最新客票重新列示。　':'')+
    '未提收入 '+fmt(sum(rows,'sale'))+'　未提成本 '+fmt(sum(rows,'cost'))+'　'+paidText+'</div>'+
  (o.cancellation?'':(ps.length>1?D.purchaseSummary(o):'<div class="ac-head">'+esc(o.supplier||'供应商待补')+'　'+esc(o.purchase?.method||o.source||'')+'　已出票 '+rows.filter(t=>t.ticket).length+' 项　未出票 '+rows.filter(t=>!t.ticket&&!t.item).length+' 项</div>'))+
  D.settlementRows(o,rows,draft)+
 '<div class="ad-strip" data-total></div>')+
 D.reviewFields(o,meta)+section('成本确认',grid(
   field('结算期间','period',draft?.period||day().slice(0,7),'month')+
   field('成本确认人','owner',meta.owner||o.operator||'孙丽')+field('成本部门','department',meta.department||'航服票务部')+
   field('成本依据','basis',draft?.basis||o.cancellation?.basis||o.costBasis||o.priceBasis||'采购确认件')+
   field('结算附件','attachment','','file')+field('备注','memo',meta.memo||''))+
   '<div data-file-name class="ad-file-name">'+esc(meta.attachment||'')+'</div>')+
 section('联系人',grid(field('姓名','contact',meta.contact??(o.contact||o.personalName||o.operator))+
  field('联系电话','phone',meta.phone??o.contactPhone??'','tel')+field('电子邮箱','email',meta.email??o.contactEmail??'','email'))):'');
 const ctx=drawer(c,'订单结算',body,(confirmed?btn('提交二次结算','adjust',true):'')+
  (rows.length?btn('暂存','draft')+btn('提交财务审核','submit',true):''),{
  ...actions,
  draft({val,done}){
    checkLatest();
    const d=D.docs();
    (d.drafts??={})[o.id]={key,meta:metadata(),period:val('period'),basis:val('basis'),rows:readRows()};
    D.store(d);done('本批结算资料已暂存');
  },
  adjust({done}){
   const s=B.startSecondSettlement(b,confirmed,'superadmin');B.submitSettlement(b,s,'superadmin');B.save(b);done('二次结算已提交执行项目审批');
  },
  submit({val,done}){
   checkLatest();
   const selected=chosen();if(!selected.length)throw Error('请选择本次结算范围');
   for(const k of priceFields){
    const left=round(sum(rows,k)-sum(selected,k));
    if(selected.some(t=>t[k]<0)||left<0||selected.length===rows.length&&left!==0)throw Error('本批收入、成本、票面价或税费超出未提金额，末批须与订单余额相符');
   }
   const scope=B.scopeOf(o),f=window.AirFunds.load();window.AirFunds.syncOrders(f,[o],b);
   const current=B.copy(o),old=b.orders.findIndex(x=>x.id===o.id);
   if(old<0)b.orders.push(current);else b.orders[old]=current;
   const cost=sum(selected,'cost'),sale=sum(selected,'sale'),paid=Number(o.paid||0);
   if(Number(o.cost)<paid)throw Error('本单采购成本不能低于已付金额');
   const previous=existing.filter(s=>!s.parent).flatMap(s=>s.lines.filter(l=>l.orderId===o.id));
   const line={orderId:o.id,sourceGroup:o.group||'',group:scope.group,sale,cost,
    paid:Math.max(0,Math.min(cost,round(paid-sum(previous,'paid')))),
    received:Math.max(0,Math.min(sale,round(window.AirFunds.received(f,o)-sum(previous,'received')))),
    confirmed:true,basis:val('basis'),...(o.cancellation?{cancellation:o.cancellation}:{}),changeIds:selected.map(t=>t.extraId).filter(Boolean),ticketRows:selected};
   const s={id:uid('HFJS'),company:o.company,currency:o.currency,customer:o.customer,customerId:o.customerId||'',
    group:scope.group,unit:scope.unit,internal:scope.internal,scopeKey:scope.key,receiver:scope.receiver,kind:'原结算',parent:'',
    submittedByOrder:metadata(),ticketBatch:true,state:'草稿',policy:'ticketBatch',period:val('period'),note:'按单分批结算',lines:[line],versions:[],history:[],closed:false,pushed:false};
   B.submitSettlement(b,s,'superadmin');b.settlements.unshift(s);
   if(!B.save(b)){b.settlements.shift();throw Error('结算未保存，请核对浏览器存储空间');}
   const d=D.docs();if(d.drafts){delete d.drafts[o.id];D.store(d);}
   done('已提交财务审核 · '+s.id);
  }
 });
 function checkLatest(){
   const live=D.orders().find(x=>x.id===o.id)||o;
   const now=B.load();
   if(settlementKey(live,pending(live,now))!==key||live.paid!==o.paid||JSON.stringify(now.settlements)!==JSON.stringify(b.settlements))
     throw Error('客票或结算资料已变化，请重新打开订单结算');
 }
 function metadata(){
   const fields=['owner','department','contact','phone','email','memo','client','relationship','taskNo','baseCost','rebate','netCost','costNote'];
   return {...Object.fromEntries(fields.map(k=>[k,ctx.val(k)])),
    attachment:ctx.root.querySelector('[name=attachment]').files[0]?.name||meta.attachment||'',
    airGroup:o.airGroup,productName:o.productName,trip:[o.departOn,o.returnOn].filter(Boolean).join(' / '),
    supplier:o.supplier,method:o.purchase?.method||o.source};
 }
 function readRows(){return rows.map((t,i)=>({
   selected:ctx.root.querySelector('[name=take'+i+']').checked,part:ctx.val('part'+i),
   ...Object.fromEntries(priceFields.map(k=>[k,ctx.num(k+i)]))
 }));}
 function chosen(){return readRows().flatMap(({selected,part,...prices},i)=>{
   if(!selected)return [];
   const p=ps.length===1?ps[0]:ps.find((v,n)=>part?.startsWith('采购 '+(n+1)+' ·'));
   return [{...rows[i],...prices,supplier:p?.supplier||'待核对',payMethod:p?.method,part}];
 });}
 function total(){const selected=chosen();ctx.root.querySelector('[data-total]').textContent='本次 '+selected.length+' 项　收入 '+fmt(sum(selected,'sale'))+'　采购成本 '+fmt(sum(selected,'cost'))+'　毛利 '+fmt(sum(selected,'sale')-sum(selected,'cost'));}
 if(rows.length){
   ctx.root.querySelector('[name=attachment]').onchange=()=>{ctx.root.querySelector('[data-file-name]').textContent=metadata().attachment;};
   ctx.root.querySelectorAll('.ad-table input').forEach(n=>n.oninput=total);total();
 }
}
function internal(root){
 const I=window.AirInternalCost;
 let q=new URLSearchParams(location.search).get('id')||'';
 function render(){
  const b=B.load(),d=I.load(),sources=b.settlements.filter(s=>I.eligible(s)&&s.sentVersion).map(s=>I.source(b,s.id)).filter(s=>[s.id,s.group,s.customer,...s.lines.map(l=>l.orderId)].join(' ').includes(q));
  root.innerHTML='<form class="ad-filter">'+input('q',q,'text','placeholder="团号 / 结算单 / 订单 / 接收公司"')+btn('搜索','search',true)+btn('重置','reset')+'</form><div class="ad-panel">'+table(['内部团号','接收公司','结算单','机票订单','币种','累计推送','已计团成本','本次差额','状态','操作'],sources.map((s,i)=>{
   const v=I.view(d,s);return [esc(s.group),esc(s.customer),esc(s.id),s.lines.map(l=>esc(l.orderId)).join('<br>'),s.currency,fmt(s.amount),fmt(v.amount),fmt(v.delta),v.state,btn(v.state==='已接收'?'查看':'确认金额',i)];
  }))+'</div>';
  root.querySelector('form').onsubmit=e=>{e.preventDefault();q=root.querySelector('[name=q]').value;render();};
  root.querySelectorAll('[data-ad]').forEach(n=>n.onclick=()=>{
   const k=n.dataset.ad;if(k==='search'||k==='reset'){q=k==='reset'?'':root.querySelector('[name=q]').value;render();return;}
   const s=sources[k],v=I.view(d,s);
   drawer({refresh:render},'团期机票成本','<div class="ad-strip">'+esc(s.group)+'　'+esc(s.customer)+'　'+s.currency+'　待计入 '+fmt(v.delta)+'</div>'+table(['结算单','业务','期间','供票收入'],s.parts.map(p=>[esc(p.id),p.kind,p.period,fmt(p.amount)])),v.state==='已接收'?'':btn('确认计入团成本','accept',true),{accept({done}){
    const latest=I.load();I.decide(latest,B.load(),s.id,s.stamp,'接收','计调已确认本次供票金额','superadmin');I.save(latest);done();
   }});
  });
 }
 render();
}
function purchaseList(c){
 const rows=D.orders().filter(o=>o.purchase&&!o.cancellation);
 const fields=field('查找订单','paySearch','','search','placeholder="航服团号 / 内部团号 / 订单 / 供应商 / 航班"');
 const ctx=drawer(c,'订单采购付款',fields+table(['机票订单 / 航服团号','内部团号','供应商','航班','币种','采购成本','已付','尚应付','操作'],
  rows.map((o,i)=>[esc(o.id)+(o.airGroup?'<br>'+esc(o.airGroup):''),esc(group(o)),esc(D.purchases(o).map(p=>p.supplier).join(' / ')),esc(o.purchase.flight),o.currency,fmt(o.cost),fmt(o.paid),fmt(o.cost-o.paid),btn(o.paid<o.cost?'付款':'查看',i)]))+
  '<div class="ad-none" data-pay-empty hidden>没有符合条件的采购记录</div>','',
  Object.fromEntries(rows.map((o,i)=>[i,()=>o.paid<o.cost?D.purchase(o,c,true):drawer(c,'采购付款记录',heading(o)+D.purchaseInfo(o),'',{})])));
 const input=ctx.root.querySelector('[name=paySearch]');
 input.oninput=()=>{
   const q=input.value.trim().toUpperCase();
   const trs=[...ctx.root.querySelectorAll('tbody tr')];
   trs.forEach((tr,i)=>{const o=rows[i];tr.hidden=![o.id,o.airGroup,o.externalGroup,group(o),...D.purchases(o).map(p=>p.supplier),o.purchase.flight].join(' ').toUpperCase().includes(q);});
   ctx.root.querySelector('[data-pay-empty]')?.toggleAttribute('hidden',!trs.length||trs.some(r=>!r.hidden));
 };
}
Object.assign(D,{pending,settle,settlementRecords,internal,purchaseList});
})(window.AirDemand);

/* 按订单提交分类销项，沿用财务发票申请、红冲和开具流程。 */
(function(D){
'use strict';
const {round,day,uid,group,orders,table,section,heading,btn,drawer,field,grid,input,esc,fmt}=D;
function invoiceRows(o,db){
 const A=window.AirClose,B=window.AirBusiness,F=window.AirFunds;
 A.refreshOrders(db,[o],{...B.load(),orders:[]},F.load(),B,F,o.id);
 const s=db.sources.find(x=>x.side==='销项'&&x.order===o.id);
 const tickets=D.tickets(o),service=Number(o.service||0),sale=round(s.amount-service);
 const domestic=tickets.filter(t=>t.region==='国内').length;
 const domesticIncome=D.sum(tickets.filter(t=>t.region==='国内'),'sale'),gross=D.sum(tickets,'sale');
 const net=tickets.every(t=>t.service!=null&&t.sale>=t.service)&&gross===round(s.amount)&&D.sum(tickets,'service')===service;
 const amount=net?round(domesticIncome-D.sum(tickets.filter(t=>t.region==='国内'),'service')):gross?round(sale*domesticIncome/gross):tickets.length?round(sale*domestic/tickets.length):sale;
 const rows=[['国内机票','不征税',amount],['国际机票','不征税',round(sale-amount)],['服务费','6%',service]];
 const remain=A.invoiceBalance(db,s.id).available;
 return {s,remain,rows:rows.map(([item,tax,value])=>{
  const used=db.invoices.filter(i=>i.item===item&&!['已退回','已撤回'].includes(i.state)).reduce((n,i)=>n+i.items.filter(x=>x.source===s.id).reduce((a,x)=>a+x.amount*(i.kind==='红字'?-1:1),0),0);
  return {item,tax,value,available:Math.max(0,round(value-used))};
 })};
}
function invoice(o,c){
 const A=window.AirClose,d=A.load(),{s,remain,rows}=invoiceRows(o,d);
 let rest=remain;
 const parts=rows.map((r,i)=>{
  const v=Math.min(rest,r.available);rest=round(rest-v);
  return [r.item,r.tax,fmt(r.value),fmt(r.available),input('part'+i,v,'number')];
 });
 const body=heading(o)+section('应收明细',table(['订单','内部团号','收入','成本','机票类型','已收','剩余可开'],[[esc(o.id),esc(group(o)),fmt(s.amount),fmt(o.cost),[...new Set(D.tickets(o).map(t=>t.region))].join(' / '),fmt(s.received),fmt(remain)]]))+
 section('开票项目',table(['项目','税率','应收金额','项目可开','申请金额'],parts))+
 section('购方资料',grid(field('发票抬头','buyer',s.title)+field('税号 / 个人依据','tax',o.customerType==='散客'?'个人':'企业税号（演示）')+'<label>开票方式'+D.select('mode',['正常开票','借开'],s.amount>s.received?'借开':'正常开票')+'</label>'));
 drawer(c,'开票申请',body,remain?btn('提交开票申请','submit',true):'',{submit({num,val,done}){
  const db=A.load(),{s,remain,rows}=invoiceRows(o,db),amounts=rows.map((r,i)=>num('part'+i)),total=round(amounts.reduce((n,a)=>n+a,0));
  if(total<=0||total>remain||amounts.some((n,i)=>n<0||n>rows[i].available))throw Error('请按订单及各项目剩余可开金额核对申请');
  if(val('mode')!=='借开'&&round(s.amount-remain+total)>s.received)throw Error('尚未收齐，请选择借开');
  if(s.internal)throw Error('内部供票开票政策待财务确认');
  s.policy='演示约定可申请';s.policyBasis=val('mode');s.byTicket=true;
  let count=0;
  rows.forEach((r,i)=>{
   if(!amounts[i])return;
   const inv=A.requestInvoice(db,{title:val('buyer'),taxNo:val('tax'),item:r.item,basis:val('mode')+' · '+r.item+' · '+r.tax,items:[{source:s.id,amount:amounts[i]}]},'superadmin');
   Object.assign(inv,{order:o.id,group:group(o),taxRate:r.tax,borrow:val('mode')==='借开',applied:day()});count++;
  });
  A.save(db);done('已生成 '+count+' 条开票申请');
 }});
}
function invoiceList(c,id){
 const db=window.AirClose.load(),rows=orders().filter(o=>!['草稿','待确认','已取消'].includes(o.state)&&(!id||o.id===id));
 const body=table(['订单号','内部团号','客户','机票类型','币种','应收 / 收入','成本','已收','剩余可开','操作'],rows.map((o,i)=>{
  const {s,remain}=invoiceRows(o,db);
  return [esc(o.id),esc(group(o)),esc(o.customer),esc([...new Set(D.tickets(o).map(t=>t.region))].join(' / ')),o.currency,fmt(s.amount),fmt(o.cost),fmt(s.received),fmt(remain),s.internal?'内部供票':remain?btn('申请',i):'已申请'];
 }));
 drawer(c,'全部应收',body,'',Object.fromEntries(rows.map((o,i)=>[i,()=>invoice(o,c)])));
}
function receive(c){
 const rows=orders().filter(o=>Number(o.paid)>0);
 const initial=window.AirClose.load();
 const balance=o=>{
  const id='COST-'+o.id;
  const v=initial.sources.some(s=>s.id===id)?window.AirClose.invoiceBalance(initial,id):{issued:0,pending:0};
  return Math.max(0,round(o.paid-v.issued-v.pending));
 };
 function draw(list,filename=''){
  const db=window.AirClose.load();
  const body=section('交票批次','<div class="ad-strip"><label>导入明细 '+input('batch','','file','accept=".xlsx,.csv"')+'</label>'+btn('下载模板','template')+esc(filename)+'</div>')+
   section('付款与交票',table(['订单 / 供应商','内部团号','付款金额','已收回票金额','未收回票金额','待审核','交票状态','本次交票','发票号码','电子件'],list.map(({o,amount,no},i)=>{
    const sid='COST-'+o.id,v=db.sources.some(s=>s.id===sid)?window.AirClose.invoiceBalance(db,sid):{issued:0,pending:0},due=round(o.paid-v.issued);
    return [esc(o.id)+'<br>'+esc(o.supplier),esc(group(o)),fmt(o.paid),fmt(v.issued),fmt(due),fmt(v.pending||0),!due?'全部已交':v.issued?'部分交':'未交',input('amt'+i,amount??0,'number'),input('no'+i,no||uid('FP')),input('file'+i,'','file','accept=".pdf,.jpg,.png,.ofd"')];
   })))+grid(field('收票日期','date',day(),'date'));
  const ctx=drawer(c,'登记进项票',body,btn('提交财务审核','save',true),{
   async template(){(await D.excel()).download('航服交票.xlsx',[],[],[['订单号','交票金额','发票号码']]);},
   save({root,num,val,done}){
    const A=window.AirClose,db=A.load();let count=0;
    list.forEach(({o},i)=>{
     if(!num('amt'+i))return;
     const sid='COST-'+o.id,no=val('no'+i),file=root.querySelector('[name=file'+i+']').files[0]?.name||'演示电子件.pdf';
     if(db.invoices.some(x=>x.no===no&&x.partner===o.supplier&&['待财务审核','已完成'].includes(x.state)))throw Error('该供应商发票号码重复');
     let s=db.sources.find(x=>x.id===sid);
     if(!s){s={id:sid,company:o.company,partner:o.supplier,order:o.id,group:group(o),side:'进项',currency:o.currency,issues:[],date:day(),policy:'按付款登记',received:0};db.sources.push(s);}
     s.amount=s.paid=o.paid;
     const inv=A.receiveInvoice(db,{no,invoiceType:'税务发票',date:val('date'),items:[{source:sid,amount:num('amt'+i)}],basis:file},'superadmin');
     Object.assign(inv,{state:'待财务审核',applied:val('date'),attachment:file,group:s.group,order:o.id});count++;
    });
    if(!count)throw Error('未选择本次交票金额');
    A.save(db);done('已提交 '+count+' 条收票记录');
   }
  });
  ctx.root.querySelector('[name=batch]').onchange=async e=>{
   try{
    const file=e.target.files[0],data=await (await D.excel()).readGrid(file),h=data.shift();
    const list=data.map(r=>({o:rows.find(o=>o.id===r[h.indexOf('订单号')]),amount:r[h.indexOf('交票金额')],no:r[h.indexOf('发票号码')]}));
    if(!list.length||list.some(x=>!x.o))throw Error('有未匹配的付款订单，已保留原资料');
    draw(list,file.name);
   }catch(err){ctx.error(err.message);}
  };
 }
 const first=rows.find(o=>balance(o)>0);
 draw(rows.map(o=>({o,amount:o===first?balance(o):0})));
}
function reviewInput(id,c){
 const A=window.AirClose,db=A.load(),i=db.invoices.find(i=>i.id===id);
 if(i?.state!=='待财务审核')return;
 function decision({done},state){
  i.state=state;A.log(i,'superadmin','财务审核 · '+state);A.save(db);done('财务审核 · '+state);
 }
 drawer(c,'进项票审核',table(['订单','内部团号','供应商','发票号码','电子件','交票金额'],[[i.order,i.group,i.partner,i.no,i.attachment,fmt(i.amount)].map(esc)]),btn('退回补正','reject')+btn('确认收票','approve',true),{reject:x=>decision(x,'待补正'),approve:x=>decision(x,'已完成')});
}
Object.assign(D,{invoice,invoiceList,receive,reviewInput});
})(window.AirDemand);

/* IATA 账单只对照已送审版本。出、退票按各自的业务日期分期。 */
(function(D){
'use strict';
const {round,day,uid,group,table,section,btn,drawer,field,grid,input,esc,fmt,docs,store}=D;
function ledger(){
 const b=AirBusiness.load(),rows=[];
 for(const s of b.settlements.filter(x=>x.versions.length||x.state==='审核中')){
  const lines=s.versions.at(-1)?.lines||s.lines;
  for(const l of lines){
   const o=b.orders.find(x=>x.id===l.orderId);if(!o)continue;
   const tickets=D.issued(o,b),base={order:o.id,group:group(o),currency:o.currency,settlement:s.id,period:s.period};
   if(!s.parent)for(const t of D.batchTickets(o,l,b)){
    if(t.method==='BSP'&&t.ticket)rows.push({...base,...t,kind:'出票',date:t.issuedDate});
   }
   for(const id of l.changeIds||[]){
    const c=b.changes.find(x=>x.id===id&&x.type==='退票'&&x.effective);
    if(!c)continue;
    const refunded=tickets.filter(t=>t.keys.some(k=>c.scope.includes(k)));
    refunded.forEach((t,i)=>{
     if(t.method==='BSP')rows.push({...base,...t,kind:'退票',date:c.refundDate||t.refundDate,cost:round(c.costDelta*(i+1)/refunded.length)-round(c.costDelta*i/refunded.length)});
    });
   }
  }
 }
 return rows;
}
function compare(actual,expected){
 const key=t=>t.kind+'|'+t.ticket,rows=[],seen=new Set();
 for(const a of actual){
  const t=expected.find(t=>key(a)===key(t)),reason=[];
  if(seen.has(key(a)))reason.push('账单重复');seen.add(key(a));
  if(!t)reason.push('未匹配已提结算');
  else{
   if(a.issuedDate!==t.issuedDate)reason.push('出票日期');
   if(a.airline!==t.airline)reason.push('航空公司');
   if(a.cost===''||round(a.cost)!==round(t.cost))reason.push('采购成本');
  }
  if(reason.length)rows.push({a,t,reason:reason.join('、')});
 }
 for(const t of expected)if(!seen.has(key(t)))rows.push({t,reason:'账单缺票'});
 return rows;
}
function statement(root){
 let q='',period='';
 const draw=()=>{
  const db=docs(),rows=db.bills.flatMap(batch=>batch.diffs.map((r,i)=>({...r,batch,i}))).filter(r=>!r.matchedLater&&(!period||r.batch.period===period)&&[r.batch.id,r.a?.ticket,r.t?.ticket,r.t?.order,r.t?.group,r.reason,r.t?.settlement].join(' ').includes(q));
  const pair=(r,k)=>[r.a?.[k],r.t?.[k]].map(v=>esc(v??'—')).join('<br>');
  root.innerHTML='<form class="ad-filter">'+input('q',q,'text','placeholder="票号 / 订单号 / 团号 / 结算单 / 差异"')+input('period',period,'month')+btn('搜索','search',true)+btn('重置','reset')+'<span class="ad-right">'+btn('导入记录','history')+' '+btn('导入 IATA 大账单','import',true)+'</span></form><div class="ad-panel">'+
   table(['账期 / 批次','业务 / 票号','出票日期','航司','成本 · 账单 / 结算','订单 / 内部团号','差异','处理结果','操作'],rows.map(({a,t,batch,i,reason,note},j)=>[
    esc(batch.period)+'<br>'+esc(batch.name)+' · '+esc(batch.currency),esc((a||t).kind)+'<br>'+esc((a||t).ticket),pair({a,t},'issuedDate'),pair({a,t},'airline'),fmt(a?.cost)+' / '+fmt(t?.cost),esc(t?.order||'—')+'<br>'+esc(t?.group||'—'),esc(reason),esc(note||'待处理'),btn(note?'查看':'处理',j)
   ]))+'</div>';
  root.querySelector('form').onsubmit=e=>{e.preventDefault();q=root.querySelector('[name=q]').value;period=root.querySelector('[name=period]').value;draw();};
  root.querySelectorAll('[data-ad]').forEach(el=>el.onclick=()=>{
   const k=el.dataset.ad;
   if(k==='search')return root.querySelector('form').requestSubmit();
   if(k==='reset'){q=period='';draw();return;}
   if(k==='import')return upload();
   if(k==='history')return drawer(null,'导入记录',table(['账期','批号','文件','账单行数','差异数'],db.bills.map(b=>[b.period,b.id,b.name,b.actual.length,b.diffs.length].map(esc))),'',{});
   const r=rows[k];drawer({refresh:draw},'账单差异',section(r.reason,table(['来源','票号','出票日期','航司','成本','结算单'],[r.a,r.t].map((v,i)=>[i?'结算':'账单',v?.ticket,v?.issuedDate,v?.airline,fmt(v?.cost),v?.settlement].map(x=>esc(x||'—')))))+grid(field('人工处理结果','note',r.note||'已复核，保留原账单差异','text',r.note?'readonly':'')),r.note?'':btn('登记处理结果','save',true),{save({val,done}){r.batch.diffs[r.i].note=val('note');store(db);done();}});
  });
 };
 function upload(){
  let name='演示资料',list=[{kind:'出票',ticket:'9991222000001',issuedDate:'2026-12-21',airline:'中国国际航空',cost:1380},{kind:'退票',ticket:'9991222000098',issuedDate:'2026-11-22',airline:'中国国际航空',cost:-620}];
  const preview=()=>table(['出退类型','票号','出票日期','航空公司','成本金额'],list.map((t,i)=>[D.select('kind'+i,['出票','退票'],t.kind),input('ticket'+i,t.ticket),input('issuedDate'+i,t.issuedDate,'date'),input('airline'+i,t.airline),input('cost'+i,t.cost,'number')]));
  const ctx=drawer({refresh:draw},'导入 IATA 大账单',grid(field('账期','period',period||'2026-12','month')+field('账期批次','batch','第一期')+'<label>币种'+D.select('currency',['CNY','USD','EUR'],'CNY')+'</label>'+field('IATA PDF 文件','pdf','','file','accept=".pdf"'))+section('账单核对','<div class="ad-strip" data-file>'+name+'</div><div id="ad-lines">'+preview()+'</div>'),btn('按票号比对','save',true),{save({val,done}){
   const db=docs();period=val('period');q='';
   const actual=list.map((r,i)=>Object.fromEntries(['kind','ticket','issuedDate','airline','cost'].map(k=>[k,val(k+i)])));
   const currency=val('currency'),past=db.bills.filter(b=>b.period===period&&b.currency===currency).flatMap(b=>b.actual);
   const expected=ledger().filter(t=>t.currency===currency&&(t.date||t.period).startsWith(period));
   // 同一账期分批到单，后批补齐的票不再计为缺票。原批次和人工记录保留。
   const batches=db.bills.filter(b=>b.period===period&&b.currency===currency);
   const missing=batches.flatMap(b=>b.diffs.filter(r=>r.reason==='账单缺票'));
   const same=(a,t)=>a.ticket===t.ticket&&a.kind===t.kind;
   for(const r of missing)if(actual.some(x=>same(x,r.t)))r.matchedLater=true;
   const diffs=compare(actual,expected).filter(r=>r.a||!past.some(x=>same(x,r.t))&&!missing.some(m=>same(m.t,r.t)));
   for(const a of actual)if(past.some(x=>x.ticket===a.ticket&&x.kind===a.kind))diffs.push({a,reason:'跨批次重复'});
   db.bills.unshift({id:uid('IATA'),period,currency,name:val('batch')+' · '+name,actual,diffs});store(db);done();
   drawer(null,'比对结果','<div class="ad-strip">'+esc(period)+'　本批 '+actual.length+' 行　差异 '+diffs.length+' 项</div>',btn('查看差异','close',true),{});
  }});
  ctx.root.querySelector('[name=pdf]').onchange=async e=>{
   try{
    const file=e.target.files[0],raw=await AirReconSources.readPDF(file);
    const grid=AirReconciliation.csvParse(raw.text).slice(1);
    const parsed=grid.filter(r=>['出票','退票'].includes(r[1])&&/^\d{13}$/.test(r[0])).map(r=>({ticket:r[0],kind:r[1],issuedDate:r[1]==='退票'?r[12]:r[2],cost:r[3],airline:r[5]}));
    if(!parsed.length)throw Error('未识别客票明细，已保留原资料');
    list=parsed;name=file.name;ctx.root.querySelector('[data-file]').textContent=name+' · 已识别 '+list.length+' 行 · 待核 '+(grid.length-list.length)+' 行 '+raw.warnings.join(' ');
    ctx.root.querySelector('#ad-lines').innerHTML=preview();
   }catch(err){ctx.error(err.message);}
  };
 }
 draw();
}
Object.assign(D,{ledger,compare,statement});
})(window.AirDemand);
