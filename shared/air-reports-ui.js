(function(){
 'use strict';
 const Q=window.AirReports,file=location.pathname.split('/').pop();
 const pages={
  'order-report-details.html':['订单明细','daily','bsp','platform'],
  'settlement-reports.html':['业务毛利','profit','overview','changes'],
  'balance-reports.html':['往来账龄','balances','overdue'],
  'accounting-reports.html':['核算核对','unsettled','internal'],
  'invoice-reports.html':['票款核对','invoices','allocation'],
  'product-reports.html':['产品分析','seats'],
  'cashflow-reports.html':['收付明细','cash','transfer'],
  'prepayment-reports.html':['预款查询','advances']
 };
 const def=pages[file],q=new URLSearchParams(location.search),host=document.querySelector('.report-navigation-shell')||document.querySelector('main:not(.main-area)');
 if(!Q||!def||!host)return;
 if(q.get('business')!=='air'){
  const a=document.createElement('a');a.href=file+'?business=air';a.textContent='航服查询';a.className='btn btn-secondary az-entry';host.before(a);return;
 }
 document.querySelectorAll('.report-navigation-shell,.report-navigation-content,#finance-cashflow,.finance-report-page').forEach(e=>{e.hidden=true;e.dataset.airHidden='true';});
 const root=document.createElement('main');
 root.id='air-reports-app';root.className='ab-app az-app az-report';host.before(root);
 const types=def.slice(1),states={},role='superadmin';
 let kind=types.includes(q.get('report'))?q.get('report'):types[0],page=1;
 const notes={
  daily:'有效交易按整票去重，退票列负数。导入记录含重复、未应用和更正记录，不计入合计。改签采购增减不明时保留待核。',
  bsp:'对方与系统分别列示原额，缺行保留待核。',
  platform:'按航司订单号核对扣款和退回。缺少交易或未提结算时，按单号回采购对账核实。',
  profit:'测算毛利包含草稿，确认毛利取批准版本。二次结算按所属期间列增减，已计入包机项目的成交不重复计算。作废及来源待核记录不计合计。',
  overview:'一张订单只计一次。收入、成本含已生效变更，收付取已确认金额。多次出票命中任一天即列出整单。',
  changes:'只列生效变更，只合计本次增减。前后金额供核对，不计入合计。',
  balances:'客户含独立票款记录，供应商按订单采购成本计算。采购付款计划见逾期明细。按团汇总时，外部同号委托团按客户区分。',
  overdue:'使用当前未清余额和约定到期日计算天数。截止日当天到期单独列示，截止日不重算历史余额。客户供应商汇总列最长逾期天数。',
  unsettled:'截止日限制所选日期，办理进度按当前单据。缺日期在未限定起止日时保留。结后变更只列尚未提交的增减。',
  internal:'按通行号核对最后推送版本及旅游已接收版本。待推送金额与已接收金额分列，未推送时差额待核。',
  invoices:'未开收已扣在途申请，红冲单独列示。业务退改减少业务金额，信息更正保留业务金额。',
  allocation:'合并开票逐单列分配。只合计已完成蓝字及红字，红字为负数。',
  seats:'切位按占用计算使用率，包机按实际承运计算。已关联项目的机位只计一次。筹备、草稿、待确认和取消不计合计。未承运不推算空位损失。',
  cash:'只列实际到账、扣款和银行退回。退款与退回分方向列示，转团和平台内扣款不重复计现金。',
  transfer:'同一转团单并列转出和转入，按任一团号均可查到整笔。转团不计现金，缺行时差额待核。',
  advances:'按原款列当前可用余额。平台扣款扣除退回余额，期初另列。账户余额不按单笔日期分摊。'
 };
 const directions={overdue:['应收','应付'],balances:['应收','应付'],invoices:['开票','收票'],allocation:['开票','收票'],
  cash:['收款','退款','付款','付款退回'],transfer:['收款转团','付款转团'],advances:['客户预收','供应商预付','平台余额']};
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=x=>Q.num(x)?Number(x).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'待核';
 function query(filter){
  const data=Q.build(kind,AirWork.read());
  return {draft:{...filter},result:Q.query(kind,data,filter,role),companies:AirWork.unique([Q.company,'上海凯撒旅游',...data.map(x=>x.company)]),
   currencies:AirWork.unique(['CNY','USD','EUR',...data.map(x=>x.currency)])};
 }
 function state(){
  return states[kind]||=query({q:'',group:'',company:Q.company,currency:'',from:'',to:'',asOf:AirOrders.businessDay(),
   axis:'出团日',direction:'',margin:'',aging:'已逾期',summary:'明细',dailyView:'有效交易',profitScope:'全部有效',dateState:'全部日期'});
 }
 function capture(){const form=root.querySelector('form');if(form)state().draft=Object.fromEntries(new FormData(form));}
 function fields(s,d){
  const f=s.draft;
  const input=(k,label)=>`<input name="${k}" placeholder="${label}" aria-label="${label}" value="${E(f[k])}">`;
  const date=(k,label)=>`<label>${label} <input type="date" name="${k}" value="${E(f[k])}"></label>`;
  const select=(k,label,options)=>`<select name="${k}" aria-label="${label}">${options.map(x=>{
   const [key,value]=Array.isArray(x)?x:[x,x];return `<option value="${E(key)}" ${key===f[k]?'selected':''}>${E(value)}</option>`;
  }).join('')}</select>`;
  return [
   input('q',d.axes?'单号 / 往来方 / 票号 / 旅客':'单号 / 往来方 / 票号'),input('group','团号'),select('company','公司',s.companies),select('currency','币种',[['','全部币种'],...s.currencies]),
   d.axes&&select('axis','日期口径',d.axes),date('from','起日'),date('to','止日'),['overdue','unsettled'].includes(kind)&&date('asOf','截止日'),
   directions[kind]&&select('direction','收付方向',[['','全部方向'],...directions[kind]]),
   kind==='balances'&&select('summary','汇总方式',['明细','按客户供应商','按团号']),
   kind==='overdue'&&select('summary','汇总方式',['明细','按客户供应商']),
   kind==='overdue'&&select('aging','到期情况',['已逾期','当日到期','未到期','到期日待核','全部计划']),
   kind==='daily'&&select('dailyView','日报内容',['有效交易','导入记录']),
   kind==='profit'&&select('profitScope','结算范围',['全部有效','已确认','待确认','已作废','来源待核']),
   kind==='profit'&&select('margin','毛利情况',[['','全部毛利'],['negative','负毛利']]),
   select('dateState','日期完整性',['全部日期','日期齐全','日期待核'])
  ].filter(Boolean).join('');
 }
 function display(n,v){
  if(kind==='seats'&&n!==16)return E(v??'待核');
  return money(v);
 }
 function totals(d,result){
  if(!d.numeric.length||!result.subtotals.length)return '';
  return '<div class="az-total">'+result.subtotals.map(({key,values:t})=>'<div><strong>'+E(key)+'</strong>'+d.numeric.map(n=>
   '<span>'+E(d.headers[n])+' '+(t[n].count?display(n,t[n].value):'待核')+(t[n].missing?'（待核 '+t[n].missing+' 笔）':'')+'</span>').join('')+'</div>').join('')+'</div>';
 }
 function cell(v,i,d){
  if(d.numeric.includes(i))return '<td class="az-report-number">'+display(i,v)+'</td>';
  const content=E(v??'待核');
  if(content.length<45)return '<td>'+content+'</td>';
  const label=E(d.headers[i]);
  return '<td><div class="az-long" tabindex="0" aria-label="'+label+'，可滚动查看">'+content+'</div></td>';
 }
 function render(){
  const s=state(),result=s.result,d=Q.reportDefinition(kind,result.filter),rows=result.rows.slice((page-1)*10,page*10);
  root.dataset.kind=kind;
  const columns=d.headers.map((h,i)=>d.numeric.includes(i)?128:/(单号|订单|客户|单据|对账单|团号|版本|申请单|依据|结算单)/.test(h)?200:148);
  const tabs=types.length<2?'':`<div class="tab-bar">${types.map(k=>`<button class="tab-item ${k===kind?'active':''}" data-aq="tab" data-kind="${k}">${Q.catalog[k].name}</button>`).join('')}</div>`;
  root.innerHTML=AirList.html(`<header class="list-page-head ab-head"><h1>${def[0]}</h1><div class="ab-actions"><a class="btn btn-secondary" href="${file}">旅游查询</a><button class="btn btn-primary" data-aq="export">导出查询结果</button></div></header>
   <div id="az-report-error" class="ab-error" role="alert" hidden></div>
   <div class="ab-surface">${tabs}
    <form class="filter-card filter-card-compact az-filter">${fields(s,d)}<button class="btn btn-secondary" type="submit">查询</button><button class="btn btn-secondary" type="button" data-aq="reset">重置</button></form>
    <div class="table-wrap az-table-wrap" tabindex="0"><table class="az-table" style="min-width:${columns.reduce((a,n)=>a+n,80)}px">
     <colgroup>${columns.map(w=>`<col width="${w}">`).join('')}<col width="80"></colgroup>
     <thead><tr>${d.headers.map(h=>`<th>${E(h)}</th>`).join('')}<th>币种</th></tr></thead>
     <tbody>${rows.map(r=>'<tr>'+r.cells.map((v,i)=>cell(v,i,d)).join('')+'<td>'+E(r.currency)+'</td></tr>').join('')}</tbody>
    </table>${rows.length?'':'<div class="ab-empty">当前查询条件暂无记录</div>'}</div>
    ${totals(d,result)}
    <div class="az-page-controls"><span>共 ${result.rows.length} 行 · 第 ${page} / ${Math.max(1,Math.ceil(result.rows.length/10))} 页</span><div class="ab-actions"><button class="btn btn-secondary" data-aq="prev" ${page===1?'disabled':''}>上一页</button><button class="btn btn-secondary" data-aq="next" ${page*10>=result.rows.length?'disabled':''}>下一页</button></div></div>
    <div class="az-report-note"><strong>数据口径说明</strong>　${d.name}按${d.basis}筛选。${notes[kind]}
     ${result.missingDates?'有 '+result.missingDates+' 笔日期待核，设定起止日后不计入日期范围。':''}
     本页使用演示数据。查询时刷新，按已查询条件导出全部 ${result.rows.length} 行。</div>
   </div>`);
 }
 function error(err){const e=root.querySelector('#az-report-error');e.textContent=err.message;e.hidden=false;}
 root.addEventListener('submit',e=>{e.preventDefault();try{capture();states[kind]=query(state().draft);page=1;render();}catch(err){error(err);}});
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-aq]');if(!b)return;
  try{
   const action=b.dataset.aq;
   if(action==='tab'){
    capture();kind=b.dataset.kind;page=1;q.set('report',kind);window.history.replaceState(null,'','?'+q);render();
   }
   if(action==='reset'){delete states[kind];page=1;render();}
   if(action==='prev'||action==='next'){capture();page+=action==='next'?1:-1;render();}
   if(action==='export'){
    const url=URL.createObjectURL(new Blob([Q.csv(state().result)],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');
    a.href=url;a.download='航服-'+Q.catalog[kind].name+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }
  }catch(err){error(err);}
 });
 render();
})();
