/* 集团供应商预付的航服来源，复用列表、原款详情及冲抵抽屉。 */
window.AirSupplierAdvance=function(){
 'use strict';
 const A=AirPayables,F=AirFunds,$=k=>document.getElementById(k);
 const db=F.load(),params=new URLSearchParams(location.search);
 if(!db.payableExamples&&(params.get('air')==='1'||params.get('prepayNo')==='PP-HF10-01')){
  A.examples(db);F.save(db);
 }
 const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=x=>'¥'+Number(x).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const cells=vals=>'<tr>'+vals.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>';
 const pay=(t,param)=>'<a class="table-action-primary" href="air-funds.html?tab=付款办理&'+esc(param)+'">'+esc(t)+'</a>';
 const get=row=>db.vendorAdvances?.find(a=>a.id===row.dataset.airAdvance);
 for(const a of db.vendorAdvances||[]){
  const tr=$('prepaymentRows').insertRow();tr.dataset.airAdvance=a.id;
  for(let i=0;i<8;i++)tr.insertCell();
 }
 function render(row){
  const a=get(row);if(!a)return false;
  const v=A.balance(db,a),groups=v.groups.map(g=>g.s.group).join('、'),r=F.get(db,'requests',a.request);
  Object.assign(row.dataset,{prepayNo:a.id,prepayType:'航服票代预付',supplier:a.supplier,paymentNo:r.id,remittanceNo:a.ref,company:a.company,attachments:a.ref,voucher:'-',transferAmount:'¥0',returnAmount:money(v.returned),
   prepayDate:r.executions[0].date,localAmount:money(a.amount),originalAmount:money(a.amount),rate:'1',balance:money(v.available),
   offset:money(v.applied),balanceStatus:v.remaining?'有余额':'已结清',currentAction:v.held?'待确认 '+money(v.held):'待分摊 '+money(v.unassigned),
   status:v.state,business:'机票采购',businessNo:groups,contractNo:a.agreement,basis:a.ref,source:'航服付款回单',owner:'超级管理员',
   settlement:'抵用确认后冲减对应团应付，转团不增加实付。'});
  const pair=(x,y)=>'<div class="table-cell-main"><strong>'+esc(x)+'</strong><span>'+esc(y)+'</span></div>';
  const d=row.dataset;
  const fields=[pair(a.id,a.supplier+' / '+a.ref),esc(d.prepayType),pair(d.business,groups),pair(d.localAmount,a.agreement),
   pair(d.offset,'余额 '+money(v.remaining)),pair(d.status,d.currentAction),'未生成',
   '<div class="table-action">'+(v.remaining?'<button class="table-action-primary" data-open-work="air">办理</button>':'')+
   '<button class="table-action-primary" data-open-detail>详情</button></div>'];
  fields.forEach((x,i)=>row.cells[i].innerHTML=x);row.cells[7].className='sticky-action';return true;
 }
 function detail(row,describe){
  const a=get(row);if(!a)return;
  const v=A.balance(db,a);
  $('sourceRows').innerHTML='<tr><td>原付款回单</td><td>'+esc(a.ref)+'</td><td>'+money(a.amount)+'</td><td>已付款</td><td>'+
   pay('查看付款','request='+encodeURIComponent(a.request))+'</td></tr>';
  describe($('businessGrid'),v.groups.map(g=>({label:g.s.group,full:true,value:pay(g.s.id,'keyword='+encodeURIComponent(g.s.id))+
   '　分摊 '+money(g.assigned)+'　已抵用 '+money(g.used)+'　待确认 '+money(g.pending)+'　可用 '+money(g.free)})));
  $('offsetRows').innerHTML=a.uses.map(u=>cells([u.group,u.source,money(u.amount),u.after==null?'—':money(u.after),u.state])).join('');
  describe($('balanceHandleGrid'),[['未分摊',v.unassigned],['已抵用',v.applied],['待确认',v.held],['已退回',v.returned],['余额',v.remaining]].map(([label,n])=>({label,value:money(n)})));
  $('balanceRows').innerHTML=[...a.entries,...a.uses,...a.returns].map(x=>cells([x.date,x.state||x.kind||'退回到账',money(x.amount),x.group||'未分摊',x.ref||x.id])).join('');
  $('fileRows').innerHTML=cells(['付款回单',a.ref,a.request,'已核对'])+a.returns.map(x=>cells(['退回回单',x.ref,a.id,'已到账'])).join('');
  $('ncRows').innerHTML='<tr><td colspan="5">暂无凭证记录</td></tr>';
  $('logTimeline').innerHTML=a.history.map(x=>'<div class="timeline-item"><div class="timeline-title">'+esc(x.kind+' · '+x.at+' · '+x.by)+'</div><div class="timeline-desc">'+esc(x.basis)+'</div></div>').join('');
 }
 function work(row){
  const a=get(row),v=A.balance(db,a),area=$('airAdvanceFields');
  const sel=(k,label,choices)=>'<div class="form-group"><label class="form-label" for="'+k+'">'+label+'</label><select class="form-control" id="'+k+'">'+choices.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(label)+'</option>').join('')+'</select></div>';
  const input=(k,label,value,read=false)=>'<div class="form-group"><label class="form-label" for="'+k+'">'+label+'</label><input id="'+k+'" class="form-control" value="'+esc(value)+'" '+(read?'readonly':'')+'></div>';
  const line=x=>'<div class="form-row">'+x+'</div>';
  const origin=params.get('prepayNo')===a.id?params.get('airSource'):'';
  const groups=v.groups,free=groups.filter(g=>g.free>0),room=groups.filter(g=>g.room>0),uses=a.uses.filter(x=>x.state==='待确认');
  const choices=[...(uses.length?['确认抵用','退回修改']:[]),...(groups.some(g=>g.applicable)?['冲抵']:[]),
   ...(room.length&&v.unassigned?['分摊']:[]),...(free.some(g=>room.some(t=>g.s.group!==t.s.group))?['转团']:[]),...(v.available?['退回']:[])];
  $('workCandidateRows').innerHTML=groups.map(g=>cells([g.s.group+' / '+g.s.id,a.supplier,money(g.applicable),'—','已分摊 '+money(g.assigned)+'，可用 '+money(g.free)])).join('');
  $('prepaymentWorkTitle').textContent='办理航服预付';
  $('workSectionTitle').textContent='本次处理';
  $('workRemark').value='原协议 '+a.agreement+' · 回单 '+a.ref+'（演示）';
  area.innerHTML=line(sel('airAdvanceKind','处理方式',choices.map(x=>[x,x==='退回'?'登记退回到账':x]))+input('airUnassigned','未分摊金额',money(v.unassigned),true))+'<div id="airAdvanceScope"></div><div id="airAdvanceAmount"></div><div id="airAdvanceError" role="alert"></div>';
  const kind=()=>$('airAdvanceKind').value;
  function amount(){
   const k=kind(),from=groups.find(g=>g.s.id===$('airAdvanceFrom')?.value);
   const to=groups.find(g=>g.s.id===$('airAdvanceTo')?.value),u=uses.find(x=>x.id===$('airAdvanceUse')?.value);
   const n=u?u.amount:k==='冲抵'?to?.applicable:k==='转团'?Math.min(from?.free,to?.room):k==='分摊'?Math.min(v.unassigned,to?.room):from?.free||v.unassigned;
   $('airAdvanceAmount').innerHTML=line(input('airAdvanceValue',k==='退回'?'实际退回金额':'本次金额',n||0,!!u)+(k==='退回'?input('airAdvanceRef','银行到账流水','BANK-ADV-'+Date.now()):input('airAdvanceCap','本次上限',money(n||0),true)));
  }
  function scope(){
   const k=kind(),g=kind()==='转团'?free.filter(g=>room.some(t=>t.s.group!==g.s.group)):free;
   const source=k==='退回'||k==='转团',target=['冲抵','分摊','转团'].includes(k);
   $('airAdvanceScope').innerHTML=line((source?sel('airAdvanceFrom',k==='退回'?'退回来源':'转出团号',
    [...(k==='退回'&&v.unassigned?[['','未分摊余额']]:[]),...g.map(x=>[x.s.id,x.s.group+' · '+money(x.free)])]):'')+
    (target?sel('airAdvanceTo',k==='转团'?'转入团号':'团号 / 应付依据',[]):'')+
    (['确认抵用','退回修改'].includes(k)?sel('airAdvanceUse','待确认抵用',uses.map(x=>[x.id,x.group+' · '+x.source+' · '+money(x.amount)])):''));
   function options(){
    if(target){
     const from=groups.find(t=>t.s.id===$('airAdvanceFrom')?.value);
     $('airAdvanceTo').replaceChildren(...(k==='冲抵'?groups.filter(x=>x.applicable):room.filter(t=>t.s.group!==from?.s.group)).map(t=>new Option(t.s.group+' / '+t.s.id,t.s.id)));
     const to=$('airAdvanceTo');
     if(k!=='转团'&&[...to.options].some(o=>o.value===origin))to.value=origin;
     to.onchange=amount;
    }
    amount();
   }
   if(source)$('airAdvanceFrom').onchange=options;
   if($('airAdvanceUse')){
    const u=uses.find(x=>x.source===origin);
    if(u)$('airAdvanceUse').value=u.id;
    $('airAdvanceUse').onchange=amount;
   }
   options();$('workSubmitButton').textContent=k==='冲抵'?'提交确认':k==='退回'?'确认到账':k==='退回修改'?'退回修改':k==='确认抵用'?k:'确认'+k;
  }
  const target=groups.find(x=>x.s.id===origin);
  if(target){
   const preferred=target.pending?'确认抵用':target.applicable?'冲抵':target.room&&v.unassigned?'分摊':'';
   if(choices.includes(preferred))$('airAdvanceKind').value=preferred;
  }
  $('airAdvanceKind').onchange=scope;scope();
 }
 function submit(row){
  const a=get(row),val=k=>$('airAdvance'+k)?.value;
  try{
   const fresh=F.load();
   A.advance(fresh,a.id,{kind:val('Kind'),use:val('Use'),amount:val('Value'),from:val('From'),to:val('To'),ref:val('Ref'),basis:$('workRemark').value});
   if(!F.save(fresh))throw Error('未能保存，原记录已保留');
   Object.assign(db,fresh);render(row);return true;
  }catch(e){$('airAdvanceError').textContent=e.message;return false;}
 }
 return {render,detail,work,submit};
};
