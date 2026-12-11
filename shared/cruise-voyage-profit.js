/* 原业务毛利页的航次视角：只读，完整组成直接展示与导出。 */
(function(root){
  'use strict';
  const host=document.querySelector('[data-cruise-profit]');if(!host)return;
  const M=root.CruiseCloseout,Projects=root.CruiseSettlementProjects,E=root.CaesarCruisePurchase.esc,F=root.CaesarCruisePurchase.money;
  const defaults={dimension:'voyage',project:'',word:new URLSearchParams(location.search).get('voyage')||'',company:'',status:'',start:'2026-10-01',end:'2027-03-31'},money=v=>v==null?'待确认':F(v);
  let applied={...defaults},draft={...defaults},result=[],projectGroups=[],projectTotals=[],contractTotals=[];
  const table=(heads,rows,summary=false)=>'<div class="cc-scroll"><table class="cc-table'+(summary?' cc-summary':heads===sourceHeads?' cc-sources':heads===groupHeads?' cc-groups':heads===projectGroupHeads?' cc-project-groups':' cc-gaps')+'"><thead><tr>'+heads.map(t=>'<th>'+E(t)+'</th>').join('')+'</tr></thead><tbody>'+(rows.length?rows.map(r=>'<tr>'+r.map(v=>'<td>'+E(v)+'</td>').join('')+'</tr>').join(''):'<tr><td colspan="'+heads.length+'">当前条件无记录</td></tr>')+'</tbody></table></div>';
  const section=(title,body)=>'<section class="cc-section"><h3>'+title+'</h3>'+body+'</section>';
  const summaryHeads=['航次／出发日期','承担公司／币种','核对结果','结算收入','各团成本','航次毛利','采购约定','船方核对费用','待核费用','待生效结后成本'];
  const sourceHeads=['航次／采购单','船方依据／费用范围','采购约定','船方费用','采购差额','各团分配／未分配','已含未售损失','保底补差及口径','确认情况'];
  const groupHeads=['航次／团期','承担公司／币种','结算收入','预估成本','原确认／待确认成本','本团状态','结后调整记录','待生效调整'];
  const projectHeads=['项目','承担公司／币种','团数','已结算团数','计入合计团数','已结收入','已结成本','已结毛利'];
  const projectGroupHeads=['项目','团期／航次','结算单号','承担公司／币种','本团应收','结算收入','确认成本','本团状态'];
  const contractHeads=['采购合同','承担公司／币种','航次数','团数','已结算团数','已核对船方费用','各团分摊','已确认成本','分摊差额','核对结果'];
  const contractGroupHeads=['采购合同','团期／航次','承担公司／币种','本合同分摊','本合同已确认成本','本团状态'];
  const localMoney=value=>value==null?'待确认':value.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const projectLabel=p=>p.code+' · '+p.name;
  function summaryRows(){return result.map(v=>[v.voyage+' / '+v.date,v.company+' / '+v.currency,v.status,money(v.income),money(v.cost),money(v.profit),money(v.estimate),money(v.sourceCost),money(v.pending),money(v.pendingAdjustment)]);}
  function sourceRows(){return result.flatMap(v=>v.sources.map(({c,r,f})=>[v.voyage+' / '+c.id,r.reference+'；'+r.reason,money(c.estimate),money(f.amount),money(f.difference),money(f.allocated)+' / '+money(f.unassigned),r.lossMode==='已含船费'?money(r.loss):'另计 '+money(r.loss),money(r.guaranteeAmount)+' / '+r.guaranteeMode,r.status]));}
  function groupRows(){return result.flatMap(v=>v.groups.map(g=>[v.voyage+' / '+g.id,g.company+' / '+g.currency,money(g.income),money(g.estimate),money(g.cost),g.costConfirmed?g.settlement:'成本待确认',g.adjustmentNo||'—',money(g.pendingAdjustment)]));}
  function projectRows(){return projectTotals.map(row=>[projectLabel(row.project),row.company+' / '+row.currency,row.groups.length,row.settled,row.counted,localMoney(row.income),localMoney(row.cost),localMoney(row.profit)]);}
  function projectDetailRows(){return projectGroups.map(row=>[projectLabel(row.project),row.id+' / '+(row.voyage||'待关联航次'),row.settlementNo||'—',row.company+' / '+row.currency,localMoney(row.receivable),localMoney(row.income),row.costConfirmed?localMoney(row.cost):'待确认',row.conflict?'来源待核对':row.settlement]);}
  const contractCompany=row=>row.company+' / '+(row.currency||'待核对');
  function contractRows(){return contractTotals.map(row=>[row.contract+' · '+row.title,contractCompany(row),row.voyages,row.groups.length,row.settled,money(row.sources>row.unchecked?row.checkedCost:null),money(row.sources?row.allocated:null),money(row.groups.some(team=>team.confirmedShares)?row.confirmed:null),money(row.sources?row.unassigned:null),row.status]);}
  function contractDetailRows(){return contractTotals.flatMap(row=>row.groups.map(team=>[row.contract,team.id+' / '+team.voyage,contractCompany(row),money(team.shares?team.allocated:null),money(team.confirmedShares?team.confirmed:null),team.settlement]));}
  function dateMatch(date){return date>=applied.start&&date<=applied.end;}
  function wordMatch(...values){return !applied.word||values.join(' ').toLowerCase().includes(applied.word.toLowerCase());}
  function render(){
    if(applied.dimension==='contract'){
      contractTotals=M.contractReport(dateMatch).filter(row=>(!applied.company||row.company===applied.company)&&(!applied.status||row.status===applied.status)&&wordMatch(row.contract,row.title,...row.groups.flatMap(team=>[team.id,team.label,team.voyage])));
      host.querySelector('[data-cc-results]').innerHTML=section('采购合同汇总 · 金额单位：元',table(contractHeads,contractRows(),true))+section('合同内各团费用',table(contractGroupHeads,contractDetailRows()))+'<details class="cc-note"><summary>数据口径</summary><p>按航次出发日期查询。同一合同按承担公司和原币汇总，只计入归属本合同的费用。同一团仍单独结算。预付款冲抵在付款记录中反映，团成本取已确认的采购费用。</p></details>';
      return;
    }
    const values=M.report();
    if(applied.dimension==='project'){
      projectGroups=Projects.groups(values).filter(row=>dateMatch(row.date)&&(!applied.company||row.company===applied.company)&&(!applied.project||row.project.code===applied.project)&&(!applied.status||applied.status===(row.settlement==='已结算'?'已结算':'未结算'))&&wordMatch(row.project.code,row.project.name,row.id,row.label,row.voyage));
      projectTotals=Projects.summarize(projectGroups);
      host.querySelector('[data-cc-results]').innerHTML=section('项目汇总',table(projectHeads,projectRows(),true))+section('项目内各团结算',table(projectGroupHeads,projectDetailRows()))+'<details class="cc-note"><summary>数据口径</summary><p>按团期出发日期筛选。各团按已确认的报表项目归集，承担公司和币种分列。合计只纳入收入和成本已核齐的已结算团。单团结算记录及未结状态可在明细核对。返点见渠道结算的邮轮订单明细，批零开价待财务确认。</p></details>';
      return;
    }
    result=values.filter(v=>dateMatch(v.date)&&(!applied.company||v.company===applied.company)&&(!applied.status||v.status===applied.status)&&wordMatch(v.voyage,...v.sources.map(x=>x.c.id),...v.groups.map(g=>g.id)));
    host.querySelector('[data-cc-results]').innerHTML=section('航次经营核对 · 金额单位：元',table(summaryHeads,summaryRows(),true))+section('共同采购费用（每笔采购只列一次）',table(sourceHeads,sourceRows()))+section('各销售团组成',table(groupHeads,groupRows()))+section('未核齐事项',table(['航次','待核内容'],result.flatMap(v=>v.gaps.map(g=>[v.voyage,g]))))+'<details class="cc-note"><summary>数据口径</summary><p>原型核对记录。按出发日期查询；同一航次分别按承担公司、原币列示。结算收入沿用原团期收入依据，实收及预付款不作收入或成本。已含船费的未售损失、保底补差仅列其中金额；另计费用只加一次。采购范围或本团成本未核齐时不出全航次毛利。</p><p>结算后待确认费用单列，不改原结算，不计入当前毛利。正式收入政策、分配规则、税务及会计期间待财务确认；本视图不是会计损益表。</p></details>';
  }
  const option=(value,label,selected)=>'<option value="'+E(value)+'"'+(selected===value?' selected':'')+'>'+E(label)+'</option>';
  function shell(){
    const values=M.report(),companies=[...new Set([...values,...Projects.groups(values),...M.contractReport()].map(v=>v.company).filter(Boolean))];
    host.innerHTML='<form class="cc-filter"><select name="dimension" aria-label="汇总维度">'+option('voyage','按航次汇总',draft.dimension)+option('project','按项目汇总',draft.dimension)+option('contract','按采购合同汇总',draft.dimension)+'</select>'+
      '<input type="search" name="word" aria-label="航次／采购／团期" value="'+E(draft.word)+'">'+
      '<select name="project" aria-label="报表项目">'+option('','全部项目',draft.project)+Projects.choices().map(p=>option(p.code,projectLabel(p),draft.project)).join('')+'</select>'+
      '<select name="company" aria-label="承担公司">'+option('','全部公司',draft.company)+companies.map(v=>option(v,v,draft.company)).join('')+'</select><select name="status"></select>'+
      '<input name="start" type="date" aria-label="出发开始日" value="'+E(draft.start)+'"><span>至</span><input name="end" type="date" aria-label="出发结束日" value="'+E(draft.end)+'"><button class="btn btn-secondary" type="submit">查询</button><button class="btn btn-secondary" type="button" data-cc-reset>重置</button><button class="btn btn-secondary" type="button" data-cc-export>导出</button></form><p class="cc-query-state" data-status role="status">已查询</p><div class="cc-results" data-cc-results></div>';
    syncDimension();render();
  }
  function syncDimension(){
    const project=draft.dimension==='project',status=host.querySelector('[name=status]'),filter=host.querySelector('[name=project]'),word=host.querySelector('[name=word]');
    filter.hidden=!project;
    status.setAttribute('aria-label',project?'结算状态':'核对结果');
    word.placeholder=project?'项目／航次／团期':draft.dimension==='contract'?'采购合同／航次／团期':'航次／采购／团期';
    status.innerHTML=option('',project?'全部结算状态':'全部结果',draft.status)+(project?['已结算','未结算']:['待核齐','已核齐']).map(v=>option(v,v,draft.status)).join('');
  }
  function readDraft(){draft=Object.fromEntries(new FormData(host.querySelector('form')));}
  host.addEventListener('input',e=>{readDraft();if(e.target.name==='dimension'){draft.status='';syncDimension();}host.querySelector('[role=status]').textContent='条件已修改，尚未查询';});host.addEventListener('change',readDraft);
  host.addEventListener('submit',e=>{e.preventDefault();readDraft();if(!draft.start||!draft.end||draft.start>draft.end){host.querySelector('[role=status]').textContent='请核对日期范围，上次结果保留';return;}applied={...draft};render();host.querySelector('[role=status]').textContent='已查询';});
  function csvValue(value){const cell=String(value??'');return '"'+(/^[=+\-@\t\r]/.test(cell)?"'"+cell:cell).replaceAll('"','""')+'"';}
  host.addEventListener('click',e=>{
    if(e.target.closest('[data-cc-reset]')){applied={...defaults,dimension:applied.dimension};draft={...applied};shell();}
    if(!e.target.closest('[data-cc-export]'))return;
    const isProject=applied.dimension==='project',isContract=applied.dimension==='contract',title=isProject?'邮轮项目结算汇总':isContract?'邮轮采购合同汇总':'航次经营核对';
    const rows=[[title+'（原型）','金额单位：元'],['出发日期',applied.start,applied.end],['查询条件',applied.word,applied.company,applied.status,applied.project],[]];
    if(isProject)rows.push(projectHeads,...projectRows(),[],projectGroupHeads,...projectDetailRows(),[],['返点见渠道结算的邮轮订单明细，批零开价待财务确认']);
    else if(isContract)rows.push(contractHeads,...contractRows(),[],contractGroupHeads,...contractDetailRows());
    else rows.push(summaryHeads,...summaryRows(),[],sourceHeads,...sourceRows(),[],groupHeads,...groupRows(),[],['航次','未核齐事项'],...result.flatMap(v=>v.gaps.map(g=>[v.voyage,g])));
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(csvValue).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=title+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  shell();root.CaesarReportNavigation.bind(host,{capture:()=>({applied,draft}),restore:s=>{applied={...defaults,...s.applied};draft={...defaults,...s.draft};shell();},activate:()=>{applied={...defaults};draft={...defaults};shell();}});
  function revealActiveTab(){const tab=document.querySelector('[data-report-tab=voyages][aria-selected=true]');if(!tab)return;const bar=tab.parentElement,b=bar.getBoundingClientRect(),t=tab.getBoundingClientRect();if(t.right>b.right)bar.scrollLeft+=t.right-b.right+20;else if(t.left<b.left)bar.scrollLeft-=b.left-t.left+20;}
  root.addEventListener('caesar:report-view-changed',e=>{if(e.detail.key==='voyages')requestAnimationFrame(revealActiveTab);});
  // Shared navigation changes the available width after the report initializes.
  const sizeObserver=new ResizeObserver(revealActiveTab);requestAnimationFrame(()=>{const bar=document.querySelector('.report-section-switch');if(bar)sizeObserver.observe(bar);});
})(window);
