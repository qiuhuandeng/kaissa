(function () {
  'use strict';
  const M=window.CaesarCruisePurchase,R=window.CaesarCruiseResources,E=M.esc,F=M.money;
  const kind=document.body.dataset.cruisePurchase,root=document.getElementById('cruisePurchasePage');
  if(!root||!M||!R)return;
  const names={contracts:'采购合同',orders:'航次管理'};
  const steps=['采购信息','舱位与条款','附件与提交'];
  const costModes=[{value:'detail',label:'舱型明细'},{value:'package',label:'总价打包'}];
  const signingCompanies=['福建凯撒','上海凯撒','北京凯撒','广州凯撒'];
  let tab='',filters={q:'',signingCompany:'',company:'',ship:'',type:'',status:''},draft,step=0,mode='',activeId='',layer,lastFocus;
  let attachmentRead=Promise.resolve();
  const ship=id=>R.ships.find(x=>x.id===id)||R.ships[0];
  const companyName=brand=>R.companyName(brand);
  const companyOptions=()=>[...new Set(R.ships.map(item=>item.company))].map(value=>({value,label:companyName(value)}));
  const port=id=>R.portName(id);
  const opt=(values,value)=>values.map(x=>{const v=typeof x==='string'?x:x.value,t=typeof x==='string'?x:x.label;return `<option value="${E(v)}"${v===value?' selected':''}>${E(t)}</option>`;}).join('');
  const button=(action,text,id='',cls='crp-link')=>`<button type="button" class="${cls}" data-cp="${action}" data-id="${E(id)}">${E(text)}</button>`;
  const link=(url,text,cls='crp-link')=>`<a class="${cls}" href="${E(url)}">${E(text)}</a>`;
  const sourceLink=(k,id,text)=>link(M.pages[k]+'?id='+encodeURIComponent(id),text||id);
  const approveLink=r=>link('../approval/approvals.html?view=todo&approvalNo='+encodeURIComponent(r.approvalNo),'审批');
  const confirmable=r=>['待入库','异常待处理','已退回'].includes(r.status);
  const statusText=s=>({'待入库':'待确认','部分入库':'部分确认','已入库':'已确认'})[s]||s;
  const badge=s=>`<span class="crp-badge ${['已签订','已入库'].includes(s)?'done':['异常待处理','已退回'].includes(s)?'warn':''}">${E(statusText(s))}</span>`;
  const section=(title,html)=>`<section class="crp-section"><h3>${E(title)}</h3>${html}</section>`;
  const kv=rows=>'<dl class="crp-kv">'+rows.map(([k,v,wide])=>`<div${wide?' class="wide"':''}><dt>${E(k)}</dt><dd>${v==null?'—':v}</dd></div>`).join('')+'</dl>';
  const notice=(t,warn=false)=>`<div class="crp-notice${warn?' warn':''}">${E(t)}</div>`;
  const field=(label,path,value,type='text',choices=null,wide=false,required=false)=>`<label class="crp-field${wide?' wide':''}"><span>${E(label)}${required?'<span aria-hidden="true"> *</span>':''}</span>${choices?`<select data-field="${E(path)}">${opt(choices,value)}</select>`:type==='textarea'?`<textarea data-field="${E(path)}">${E(value)}</textarea>`:`<input data-field="${E(path)}" type="${type}" value="${E(value)}"${type==='number'?' min="0" step="any"':''}${required?' aria-required="true"':''}>`}</label>`;
  const cellInput=(path,value,type='number',label=path)=>`<input aria-label="${E(label)}" data-field="${E(path)}" type="${type}" value="${E(value)}"${type==='number'?' min="0" step="any"':''}>`;
  const table=(heads,rows,widths=[],min=700)=>`<div class="crp-scroll"><table class="crp-table" style="min-width:${min}px"><colgroup>${heads.map((h,i)=>`<col${widths[i]?' style="width:'+widths[i]+'px"':''}>`).join('')}</colgroup><thead><tr>${heads.map(h=>`<th>${E(h)}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join(''):`<tr><td class="crp-empty" colspan="${heads.length}">暂无记录</td></tr>`}</tbody></table></div>`;
  function toast(t){document.querySelector('.crp-toast')?.remove();const n=document.createElement('div');n.className='crp-toast';n.role='status';n.textContent=t;document.body.append(n);setTimeout(()=>n.remove(),4000);}
  function showError(e){let n=layer.querySelector('.crp-error');if(!n){n=document.createElement('div');n.className='crp-error';n.role='alert';layer.querySelector('.crp-body').prepend(n);}n.textContent=e.message||e;n.scrollIntoView({block:'nearest'});}
  function filtered(s){
    return s[kind].filter(r=>{
      const c=M.contractFor(s,r,kind);
      const keywords=[r.id,c.id,c.title,c.signingCompany,companyName(c.company),ship(c.ship).name,r.supplierRef].join(' ').toLowerCase();
      return (!filters.q||keywords.includes(filters.q.toLowerCase()))
        &&(!filters.signingCompany||c.signingCompany===filters.signingCompany)
        &&(!filters.company||c.company===filters.company)
        &&(!filters.ship||c.ship===filters.ship)
        &&(!filters.type||c.type===filters.type)
        &&(!filters.status||r.status===filters.status);
    });
  }
  function isContractRevision(c){return Boolean(c.effective)||['待签订','已签订'].includes(c.status);}
  function actions(r){let a=button('detail','详情',r.id);
    if(kind==='contracts'&&M.canEditContract(r))a=button('edit',isContractRevision(r)?'修改':'编辑',r.id)+a;
    if(kind==='orders'&&['草稿','已退回'].includes(r.status))a=button('edit','编辑',r.id)+a;
    if(r.status==='待签订'&&kind==='contracts')a=button('sign','登记签订',r.id)+a;
    if(['待审批','待审核'].includes(r.status))a=approveLink(r)+a;
    if(kind==='orders'&&r.status==='待执行')a=button('change','变更',r.id)+a;
    if(kind==='receipts'&&['待入库','异常待处理','已退回'].includes(r.status))a=button('receive','核对入库',r.id)+a;
    return '<div>'+a+'</div>';
  }
  function render(){
    const s=M.read(),all=filtered(s),rows=all.filter(r=>!tab||r.status===tab);
    const selectFilter=(key,label,values)=>`<select aria-label="${label}" data-filter="${key}"><option value="">全部${label}</option>${opt(values,filters[key])}</select>`;
    const companyFilter=kind==='contracts'?selectFilter('signingCompany','签约主体',[...new Set(s.contracts.map(c=>c.signingCompany))].filter(Boolean)):'';
    const contractList=kind==='contracts';
    const purchaseColumn=contractList?'采购合同':kind==='orders'?'采购订单／合同':'入库单／采购来源';
    const amountColumn=contractList?'合同金额':kind==='orders'?'采购金额':'入库结果';
    root.innerHTML=`
      <section class="crp-filter" aria-label="筛选">
        <div class="crp-conditions"><input type="search" aria-label="关键词" data-filter="q" placeholder="${contractList?'合同编号／名称／船只':'单据编号／合同／船只'}" value="${E(filters.q)}">${companyFilter}${selectFilter('company','船公司',companyOptions())}${selectFilter('ship','船只',R.ships.map(s=>({value:s.id,label:s.name})))}${selectFilter('type','采购类型',M.types)}${selectFilter('status','状态',M.states[kind].map(value=>({value,label:statusText(value)})))}${button('search','搜索','','crp-btn primary')}${button('reset','重置','','crp-btn')}</div>
        <div class="crp-toolbar">${kind==='orders'?link(M.pages.orders,'返回航次列表','crp-btn'):''}${kind!=='receipts'?button('create',kind==='orders'?'新建采购订单':'新建采购合同','','crp-btn primary'):''}${button('export','导出','','crp-btn')}</div>
      </section>
      <section class="crp-result">
        <div class="crp-tabs" role="tablist" aria-label="${names[kind]}状态">${['',...M.states[kind]].map(t=>`<button role="tab" aria-selected="${tab===t}" class="${tab===t?'active':''}" data-tab="${t}">${statusText(t)||'全部'}<small>${all.filter(r=>!t||r.status===t).length}</small></button>`).join('')}</div>
        <div class="crp-scroll"><table class="crp-table crp-main-table" style="min-width:1080px">
          <colgroup><col style="width:245px"><col style="width:175px"><col><col style="width:128px"><col style="width:136px">${!tab?'<col style="width:100px">':''}<col style="width:180px"></colgroup>
          <thead><tr><th>${purchaseColumn}</th><th>船公司／船只</th><th>${contractList?'采购类型／范围':'采购类型／航次'}</th><th>${kind==='receipts'?'待收／本次确认':'采购舱位'}</th><th>${amountColumn}</th>${!tab?'<th>状态</th>':''}<th class="crp-actions">操作</th></tr></thead>
          <tbody>${rows.map(r=>listRow(s,r)).join('')||`<tr><td class="crp-empty" colspan="${tab?6:7}">暂无匹配记录</td></tr>`}</tbody>
        </table></div><div class="crp-count">共 ${rows.length} 条</div>
      </section>`;
  }
  function listRow(s,r){
    const c=M.contractFor(s,r,kind),contractList=kind==='contracts';
    const qty=contractList?M.costSummary(c).cabins:M.sum(r.lines,'quantity');
    const sub=contractList?c.signingCompany+' · '+c.title:kind==='orders'?c.id:r.sourceId;
    const qtyText=kind==='receipts'?qty+' / '+M.sum(r.lines,r.status==='已入库'?'accepted':'received')+' 间':qty+' 间';
    const qtyNote=contractList?(c.costMode==='package'?'总价打包':'按舱型明细'):r.lines.map(l=>l.code+' '+l.quantity).join(' · ');
    let amount=contractList?F(M.contractTotal(c)):F(M.total(r.lines));
    if(kind==='orders'&&c.costMode==='package')amount='按合同总价';
    if(kind==='receipts'){
      amount='—';
      if(r.status==='已入库')amount=E(r.voyageNo||'已关联原航次')+'<span class="crp-sub">已生成航次供给</span>';
      if(r.status==='异常待处理')amount='<span class="crp-sub">舱型或数量待核对</span>';
    }
    return `<tr data-row="${E(r.id)}">
      <td><strong>${E(r.id)}</strong><span class="crp-sub">${E(sub)}</span></td>
      <td>${E(companyName(c.company))}<span class="crp-sub">${E(ship(c.ship).name)}</span></td>
      <td>${E(c.type)}<span class="crp-sub">${E(contractList?scopeLabel(c.scope):r.voyage.date)}</span></td>
      <td>${qtyText}<span class="crp-sub">${E(qtyNote)}</span></td><td>${amount}</td>
      ${!tab?'<td>'+badge(r.status)+'</td>':''}<td class="crp-actions">${actions(r)}</td>
    </tr>`;
  }
  function open(title){lastFocus=document.activeElement;layer?.remove();layer=document.createElement('div');layer.className='crp-layer';layer.innerHTML=`<aside class="crp-drawer" role="dialog" aria-modal="true" aria-labelledby="cpDrawerTitle"><header class="crp-head"><h2 id="cpDrawerTitle">${E(title)}</h2>${button('close','×','','crp-close')}</header><div class="crp-step-host"></div><div class="crp-body"></div><footer class="crp-foot"></footer></aside>`;document.body.append(layer);root.inert=true;document.body.style.overflow='hidden';layer.querySelector('[data-cp=close]').setAttribute('aria-label','关闭');layer.querySelector('[data-cp=close]').focus();layer.addEventListener('click',onClick);layer.addEventListener('change',onChange);layer.addEventListener('input',event=>{if(event.target.type==='number'&&event.target.dataset.field){sync();updateCostSummary();}});}
  function close(){layer?.remove();layer=null;root.inert=false;document.body.style.overflow='';lastFocus?.focus();mode='';}
  function setBody(html,footer){layer.querySelector('.crp-body').innerHTML=html;layer.querySelector('.crp-foot').innerHTML=footer||button('close','关闭','','crp-btn');}
  function sync(){if(!layer||!draft)return;layer.querySelectorAll('[data-field]').forEach(el=>{const path=el.dataset.field.split('.');let x=draft;path.slice(0,-1).forEach(k=>x=x[k]);x[path.at(-1)]=el.type==='number'?Number(el.value):el.value;});}
  function cabinSelect(c,line,index){
    const cabins=ship(c.ship).cabins.map(x=>({value:x.code,label:x.category+' '+x.code}));
    return `<select aria-label="采购舱型" data-field="lines.${index}.code">${opt(cabins,line.code)}</select>`;
  }
  function contractCabinTable(c,editable){
    const heads=['舱型','间数','计价类型','计价人数','船票单价','港务税','燃油税','自定义备注',...(editable?['操作']:[])];
    const rows=c.lines.map((line,i)=>{
      const path='lines.'+i+'.',byPerson=line.basis==='按人';
      const number=(name,label,optional=false)=>editable?cellInput(path+name,line[name],'number',label):optional&&!line[name]?'—':F(line[name]);
      return [
        editable?cabinSelect(c,line,i):E(line.category+' '+line.code),
        editable?cellInput(path+'quantity',line.quantity,'number','间数'):line.quantity,
        editable?`<select aria-label="计价类型" data-field="${path}basis">${opt(['按间','按人'],line.basis)}</select>`:E(line.basis),
        byPerson?(editable?cellInput(path+'people',line.people,'number','计价人数'):line.people):'—',
        number('price','船票单价'),number('tax','港务税',true),number('fuel','燃油税',true),
        editable?cellInput(path+'note',line.note,'text','自定义备注'):E(line.note||'—'),
        ...(editable?[button('remove-line','删除',i,'crp-link danger')]:[])
      ];
    });
    return table(heads,rows,[124,76,92,88,110,94,94,144,60],editable?882:820)
      +(editable?'<div class="crp-inline">'+button('add-line','添加舱型','','crp-btn')+'</div>':'');
  }
  function contractCost(c,editable){
    const cost=M.costSummary(c),isPackage=c.costMode==='package';
    const modeLabel=costModes.find(mode=>mode.value===c.costMode)?.label||'舱型明细';
    const modeField=editable?'<div class="crp-grid">'+field('成本维护方式','costMode',c.costMode,'select',costModes)+'</div>':'';
    const packageFields=editable?'<div class="crp-grid crp-section-fields">'
      +field('总间数','totalCabins',c.totalCabins,'number',null,false,true)
      +field('船票成本总价','ticketTotal',c.ticketTotal,'number',null,false,true)
      +field('港务税合计（选填）','taxTotal',c.taxTotal,'number')+field('燃油税合计（选填）','fuelTotal',c.fuelTotal,'number')
      +field('自定义备注（选填）','costNote',c.costNote,'textarea',null,true)+'</div>':kv([
        ['维护方式',modeLabel],['自定义备注',E(c.costNote||'—'),true]
      ]);
    const detailLabel=editable?'<p class="crp-note">单价按计价类型填写。港务税、燃油税选填。第二人、第三人及儿童差价在订单增减项登记。</p>':'';
    const detail=isPackage?'':contractCabinTable(c,editable);
    const summary=kv([
      ['总间数',`<span data-crp-cost="cabins">${cost.cabins}</span> 间`],
      ['船票成本总价',`<span data-crp-cost="ticket">${F(cost.ticket)}</span>`],
      ['港务税合计',`<span data-crp-cost="tax">${F(cost.tax)}</span>`],
      ['燃油税合计',`<span data-crp-cost="fuel">${F(cost.fuel)}</span>`],
      ...(cost.other?[['历史其他费用',`<span data-crp-cost="other">${F(cost.other)}</span>`]]:[])
    ]);
    return modeField+(isPackage?packageFields:detailLabel+detail)
      +`<div class="crp-cost-summary">${summary}<div class="crp-total">合同金额<strong data-crp-cost="total" data-crp-total>${F(cost.total)}</strong></div></div>`;
  }
  function orderCabinTable(c,lines,editable=true){
    const isPackage=c.costMode==='package';
    const hasPersonCost=lines.some(line=>line.basis==='按人');
    const heads=['舱型','采购间数',...(isPackage?[]:[
      '计价类型',...(hasPersonCost?['计价人数']:[]),'船票单价','港务税','燃油费'
    ]),...(editable&&isPackage?['操作']:[])];
    const rows=lines.map((line,i)=>[
      editable&&isPackage?cabinSelect(c,line,i):E(line.category+' '+line.code),
      editable?cellInput('lines.'+i+'.quantity',line.quantity,'number','采购间数'):line.quantity,
      ...(isPackage?[]:[
        E(line.basis||'按间'),
        ...(hasPersonCost?[line.basis==='按人'?(editable?cellInput('lines.'+i+'.people',line.people,'number','计价人数'):line.people):'—']:[]),
        F(line.price),F(line.tax),F(line.fuel)
      ]),
      ...(editable&&isPackage?[button('remove-line','删除',i,'crp-link danger')]:[])
    ]);
    return table(heads,rows,[],isPackage?410:620)+(isPackage
      ?(editable?'<div class="crp-inline">'+button('add-line','添加舱型','','crp-btn')+'</div>':'')+'<p class="crp-note">合同按总价采购，本航次登记船方确认的舱型及间数。</p>'
      :`<div class="crp-total">本航次采购金额<strong data-crp-total>${F(M.total(lines))}</strong></div>`);
  }
  function voyageFields(v,prefix){return field('出发日期',prefix+'.date',v.date,'date')+field('返航日期',prefix+'.back',v.back,'date')+field('出发港',prefix+'.port',v.port,'select',R.ports.map(p=>({value:p.id,label:p.name})))+field('到达港',prefix+'.endPort',v.endPort,'select',R.ports.map(p=>({value:p.id,label:p.name})));}
  function voyageTable(c){return table(['出发日期','返航日期','出发港','到达港','操作'],c.voyages.map((v,i)=>[cellInput('voyages.'+i+'.date',v.date,'date'),cellInput('voyages.'+i+'.back',v.back,'date'),`<select data-field="voyages.${i}.port" aria-label="出发港">${R.portOptions(v.port)}</select>`,`<select data-field="voyages.${i}.endPort" aria-label="到达港">${R.portOptions(v.endPort)}</select>`,button('remove-voyage','删除',i,'crp-link danger')]),[155,155,220,220,70],820);}
  function attachments(c,editable){
    const files=c.attachments.map((file,i)=>`<div class="crp-file">
      <span>${M.attachmentHtml(file,'crp-link')}</span>
      ${editable?button('remove-file','移除',i):''}
    </div>`).join('');
    return (files||'<p class="crp-note">暂无附件</p>')+(editable?'<label class="crp-btn crp-upload">选择合同／补充协议<input class="crp-file-input" type="file" data-upload multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"></label>':'');
  }
  function scopeLabel(scope){
    const labels=['单航次','多航次打包','整季整年框架'];
    return labels[M.scopes.indexOf(scope)]||scope;
  }
  function voyageSummary(c){
    if(c.scope===M.scopes[2])return [c.start+' 至 '+c.end,c.maxVoyages?'最多 '+c.maxVoyages+' 航次':''].filter(Boolean).join('／');
    if(c.scope===M.scopes[0])return c.voyages[0]?c.voyages[0].date+' 至 '+c.voyages[0].back:'—';
    return c.voyages.length+' 个航次';
  }
  function planTable(c,editable){
    const heads=['付款节点说明','截止日期','计划金额',...(editable?['操作']:[])];
    return table(heads,c.payments.map((p,i)=>[
      editable?cellInput('payments.'+i+'.name',p.name,'text','付款节点说明'):E(p.name),
      editable?cellInput('payments.'+i+'.due',p.due,'date','截止日期'):E(p.due),
      editable?cellInput('payments.'+i+'.amount',p.amount,'number','计划金额'):F(p.amount),
      ...(editable?[button('remove-payment','删除',i,'crp-link danger')]:[])
    ]),[240,160,170,70],editable?640:570);
  }
  function paymentSection(c,editable,showActions){
    const extra=c.reminderRecipients||[];
    const people=[c.creator,...extra].filter(Boolean);
    const reminders=editable?`<div class="crp-grid crp-section-fields">
      ${field('提前提醒天数','reminderDays',c.reminderDays,'number')}
      <div class="crp-field"><span>默认接收人（合同创建人）</span><div class="crp-static-field">${E(c.creator)}</div></div>
      <div class="crp-field wide"><span>额外提醒负责人</span><div class="crp-reminder-people">
        ${extra.map((name,i)=>`<div class="crp-reminder-person"><input type="text" aria-label="额外提醒负责人 ${i+1}" placeholder="填写姓名" list="crp-reminder-names" data-field="reminderRecipients.${i}" value="${E(name)}">${button('remove-reminder','移除',i)}</div>`).join('')}
        ${button('add-reminder','添加负责人','','crp-btn')}
      </div></div>
      <datalist id="crp-reminder-names"><option value="陈敏"><option value="林娜"><option value="王珊"></datalist>
      ${field('最终结算条件','settlement',c.settlement,'textarea',null,true)}
    </div>`:kv([
      ['站内提醒','截止日前 '+E(c.reminderDays)+' 天'],['接收人',E(people.join('、')||'—')],['最终结算条件',E(c.settlement||'—'),true]
    ]);
    const tableHtml=showActions&&c.status==='已签订'&&window.CruiseCloseoutUI
      ?window.CruiseCloseoutUI.paymentHtml(c):planTable(c,editable);
    return section('付款计划与结算',tableHtml
      +(editable?'<div class="crp-inline">'+button('add-payment','添加付款节点','','crp-btn')+'</div>':'')
      +'<p class="crp-note">每笔付款办理时选择币种。</p>'+reminders);
  }
  function policySection(c,editable){
    const penalties=table(['距出发日（天）','罚金比例（%）',...(editable?['操作']:[])],c.penalties.map((p,i)=>[
      editable?cellInput('penalties.'+i+'.days',p.days,'number','距出发日（天）'):E(p.days),
      editable?cellInput('penalties.'+i+'.rate',p.rate,'number','罚金比例（%）'):E(p.rate),
      ...(editable?[button('remove-penalty','删除',i,'crp-link danger')]:[])
    ]),[210,210,70],editable?490:420);
    const editPolicy='<div class="crp-inline">'+button('add-penalty','添加节点','','crp-btn')+'</div><div class="crp-grid">'
      +field('船方名单截止日','roster',c.roster,'date')
      +field('调仓规则（升仓／降仓）','upgrade',c.upgrade,'textarea',null,true)+'</div>';
    return section('船方退改与名单约定',
      '<p class="crp-note">这里记录邮轮公司对我方的规则及船方名单截止日。对客取消阶梯、收客与资料截止日由销售产品单独维护。</p>'
      +penalties+(editable?editPolicy:kv([['船方名单截止日',E(c.roster||'—')],['调仓规则（升仓／降仓）',E(c.upgrade||'—'),true]])));
  }
  function contractSummary(c,includeAttachments=true,showActions=false){
    const summary=section('合同摘要',kv([
      ['采购名称',E(c.title),true],['签约主体',E(c.signingCompany)],['采购类型',E(c.type)],
      ['船公司／船只',E(companyName(c.company)+' / '+ship(c.ship).name)],['签约供应商',E(c.supplier)],
      ['采购范围',E(scopeLabel(c.scope))],['航次约定',E(voyageSummary(c))],['业务负责人',E(c.approver)]
    ]));
    const voyages=c.scope===M.scopes[2]?'' : section('航次范围',table(['出发日期','返航日期','出发港','到达港'],c.voyages.map(v=>[E(v.date),E(v.back),E(port(v.port)),E(port(v.endPort))]),[],650));
    return summary+section('合同成本',contractCost(c,false))+voyages+paymentSection(c,false,showActions)+policySection(c,false)
      +(includeAttachments?section('合同附件',attachments(c,false)):'');
  }
  function purchaseInfo(c){
    const company=section('合同与船只','<div class="crp-grid">'
      +field('采购名称','title',c.title)+field('采购类型','type',c.type,'select',M.types)
      +field('船公司','company',c.company,'select',companyOptions())
      +field('船只','ship',c.ship,'select',R.ships.filter(s=>s.company===c.company).map(s=>({value:s.id,label:s.name})))
      +field('签约供应商','supplier',c.supplier)
      +field('签约主体','signingCompany',c.signingCompany,'select',[...new Set([...signingCompanies,c.signingCompany])].filter(Boolean))+'</div>');
    const framework=c.scope===M.scopes[2];
    let scope='<div class="crp-grid">'+field('采购范围','scope',c.scope,'select',M.scopes.map(value=>({value,label:scopeLabel(value)})))
      +(framework?field('最多采购航次（选填）','maxVoyages',c.maxVoyages,'number')+field('协议开始日','start',c.start,'date')+field('协议截止日','end',c.end,'date'):'')+'</div>';
    if(framework)scope+='<p class="crp-note">协议签订后，按实际航次建立采购订单。</p>';
    else if(c.scope===M.scopes[0])scope+='<div class="crp-grid crp-voyage-fields">'+voyageFields(c.voyages[0],'voyages.0')+'</div>';
    else scope+='<div class="crp-inline">'+button('add-voyage','添加航次','','crp-btn')
      +'<label class="crp-batch-count"><span>批量航次数</span><input type="number" id="cpBatchCount" value="10" min="1" max="52"></label>'
      +button('batch-voyages','按周批量设置','','crp-btn')+'</div>'+voyageTable(c);
    return company+section('采购范围与航次',scope);
  }
  function purchaseTerms(c){
    return section('合同成本',contractCost(c,true))+paymentSection(c,true,false)+policySection(c,true);
  }
  function submission(c){
    return section('合同附件与补充协议',attachments(c,true))
      +section('提交核对','<div class="crp-grid">'+field('业务负责人','approver',c.approver)+'</div>'
        +kv([['采购名称',E(c.title),true],['签约主体',E(c.signingCompany)],['采购类型',E(c.type)],['采购范围',E(scopeLabel(c.scope))],['航次约定',E(voyageSummary(c))],['合同金额',F(M.contractTotal(c))]]))
      +'<details class="crp-review"><summary>查看完整合同内容</summary><div>'+contractSummary(c,false)+'</div></details>'
      +'<p class="crp-note">提交后由业务负责人确认。'+(isContractRevision(c)?'本次修改保留原合同与审批记录。':'通过后登记双方签订。')+'</p>';
  }
  function wizard(resetScroll=false){
    const scroller=layer.querySelector('.crp-body'),previousScroll=scroller.scrollTop;
    layer.querySelector('.crp-step-host').innerHTML='<nav class="crp-steps" aria-label="采购合同步骤">'+steps.map((s,i)=>`<button data-step="${i}" class="${i===step?'active':''}" aria-current="${i===step?'step':'false'}"><b>${i+1}</b>${s}</button>`).join('')+'</nav>';
    const last=step===steps.length-1;
    setBody([purchaseInfo,purchaseTerms,submission][step](draft),button('close','取消','','crp-btn')+button('save',isContractRevision(draft)?'保存修改稿':'保存草稿','','crp-btn')+'<span class="crp-spacer"></span>'+(step>0?button('prev','上一步','','crp-btn'):'')+button(last?'submit':'next',last?(isContractRevision(draft)?'提交重新审批':'提交审批'):'下一步','','crp-btn primary'));
    scroller.scrollTop=resetScroll?0:previousScroll;
  }
  function newContract(id){
    mode='contract';activeId=id||'';step=0;
    attachmentRead=Promise.resolve();
    draft=id?M.clone(M.read().contracts.find(c=>c.id===id)):M.freshContract();
    if(!id){
      draft.signingCompany=window.caesarCompanyContext?.().company||draft.signingCompany;
      draft.creator=window.caesarCurrentUser?.()||draft.creator;
    }
    open(id?(isContractRevision(draft)?'修改采购合同':'编辑采购合同')+' · '+id:'新建采购合同');
    wizard();
  }
  function eligibleContracts(s){
    return s.contracts.map(M.activeContract).filter(c=>c.status==='已签订'&&!c.archivedAgency&&M.requiresOrder(c));
  }
  function newOrder(id,contractId){
    const s=M.read(),contracts=eligibleContracts(s);
    if(!id&&!contracts.length){toast('暂无可拆采购订单的已签订合同');return;}
    mode='order';activeId=id||'';
    const c=contracts.find(c=>c.id===contractId)||contracts[0];
    draft=id?M.clone(s.orders.find(o=>o.id===id)):{
      id:'',contractId:c.id,voyage:M.orderVoyage(c),lines:M.orderLines(c),
      supplierRef:'船方订舱确认（示例）',salesOrder:'',history:[],changes:[]
    };
    open(id?'编辑采购订单 · '+id:'新建采购订单');
    orderForm();
  }
  function orderForm(){
    const s=M.read(),c=M.contractFor(s,draft,'orders');
    const choices=eligibleContracts(s);
    if(!choices.some(row=>row.id===c.id))choices.push(c);
    const contractField=field('已签订合同','contractId',draft.contractId,'select',choices.map(row=>({value:row.id,label:row.id+' · '+row.title})));
    const fields='<div class="crp-grid">'+contractField+field('船方确认号','supplierRef',draft.supplierRef)+'</div>';
    const fixedVoyages=c.costMode==='package'&&c.scope!==M.scopes[2]&&c.voyages.some(v=>v.date===draft.voyage.date);
    const voyageInputs=fixedVoyages?field('合同约定航次','voyage.date',draft.voyage.date,'select',c.voyages.map(v=>({value:v.date,label:v.date+' 至 '+v.back})))
      :voyageFields(draft.voyage,'voyage');
    setBody(section('选择采购合同',fields)+notice(c.signingCompany+' · '+c.company+' / '+ship(c.ship).name)
      +section('本次采购航次','<div class="crp-grid">'+voyageInputs+'</div>')
      +section('采购明细',orderCabinTable(c,draft.lines)),
      button('close','取消','','crp-btn')+button('save','保存草稿','','crp-btn')+'<span class="crp-spacer"></span>'+button('submit','提交审批','','crp-btn primary'));
  }
  function history(r){return '<ul class="crp-history">'+(r.history||[]).map(h=>`<li><time>${E(h.at)}</time><span>${E(h.text)}</span></li>`).join('')+'</ul>';}
  function relatedReceipts(s,k,id){const rows=s.receipts.filter(r=>r.sourceKind===k&&r.sourceId===id);return table(['确认记录','出发日期','本次确认','状态','操作'],rows.map(r=>[button('receipt-detail',r.id,r.id),E(r.voyage.date),r.status==='已入库'?M.sum(r.lines,'accepted')+' 间':'—',badge(r.status),confirmable(r)?button('receive','确认舱位',r.id):r.status==='待审核'?approveLink(r):'—']),[],650);}
  function receiptDetail(r,c){const use=M.receiptUse(M.read(),r),voyage=r.voyageNo||('HC-'+c.ship.toUpperCase()+'-'+r.voyage.date.replaceAll('-',''));return section('舱位核对',table(['采购舱型','待确认间数','船方舱型','船方间数','已确认'],r.lines.map(l=>[E(l.category+' '+l.code),l.quantity,E(l.receivedCode),l.received,l.accepted||0]),[],650))+kv([['船方确认依据',E(r.supplierRef)],['差异处理',E(r.resolution||'—')],['舱位用途',E(use.label)],['归属订单',use.dedicated?E(use.salesOrder||'待关联，舱位暂不对外销售'):'关联产品共享本航次舱位']])+(r.status==='已入库'?section('确认结果',kv([['航次编号',E(voyage)],['舱位数量',M.sum(r.lines,'accepted')+' 间'],['办理结果',use.dedicated?'已保留给原订单，不增加公共可售量':'船方确认已登记；关联产品共享本航次舱位'],['航次库存',link('inventory.html?id='+encodeURIComponent(voyage),'查看航次库存')],['采购来源',sourceLink(r.sourceKind,r.sourceId)],...(r.id==='RK-YL-003'?[['历史采购',link('../tour/resource-procurement-inventory.html?kind=cruise&contractNo='+encodeURIComponent(r.legacyNo),'查看原采购记录')]]:[])])):'');}
  function detail(id){const s=M.read(),r=s[kind].find(x=>x.id===id);if(!r){toast('未找到该单据');return;}mode='detail';activeId=id;draft=M.clone(r);const c=M.contractFor(s,r,kind);open((kind==='orders'?'采购订单':'采购合同')+'详情 · '+id);
    let html=section('当前进度',kv([['状态',badge(r.status)],['采购合同',kind==='contracts'?E(c.id):sourceLink('contracts',c.id)],['船公司／船只',E(companyName(c.company)+' / '+ship(c.ship).name)],['签约主体',E(c.signingCompany)]]));
    if(kind==='contracts'){
      const effective=M.activeContract(c);
      if(c.effective){
        const termsLabel=effective.status==='已签订'?'当前生效条款':'已审批条款';
        html+=notice('合同修改状态：'+statusText(c.status)+'。以下展示'+termsLabel+'。');
        html+='<details class="crp-review"><summary>查看本次修改</summary><div>'+contractSummary(c)+'</div></details>';
      }
      html+=contractSummary(effective,true,true);
      const voyages=window.CaesarCruiseInventory?.read().voyages.filter(v=>v.contractId===c.id)||[];
      if(voyages.length){
        html+=section('已关联航次',table(['航次','船只','出发日期','返航日期'],voyages.map(v=>[
          sourceLink('orders',v.id),E(ship(v.ship).name),E(v.date),E(v.back)
        ]),[],600));
      }
      if(effective.status==='已签订'){
        const orders=s.orders.filter(o=>o.contractId===c.id);
        const receipts=s.receipts.filter(r=>r.sourceKind==='contracts'&&r.sourceId===c.id);
        let execution='';
        if(!effective.archivedAgency&&M.requiresOrder(effective))execution=link(M.pages.orders+'?create=1&contractId='+encodeURIComponent(c.id),'拆采购订单','crp-btn primary');
        if(orders.length)execution+=table(['采购订单','出发日期','采购间数','状态'],orders.map(o=>[sourceLink('orders',o.id),E(o.voyage.date),M.sum(o.lines,'quantity')+' 间',badge(o.status)]),[],650);
        if(receipts.length||!execution)execution+=relatedReceipts(s,'contracts',c.id);
        html+=section('采购执行',execution);
      }
    }
    if(kind==='orders'){const accepted=s.receipts.filter(r=>r.sourceKind==='orders'&&r.sourceId===id&&r.status==='已入库').reduce((n,r)=>n+M.sum(r.lines,'accepted'),0);html+=section('航次与执行',kv([['出发／返航',E(r.voyage.date+' / '+r.voyage.back)],['港口',E(port(r.voyage.port)+' → '+port(r.voyage.endPort))],['采购／已确认',M.sum(r.lines,'quantity')+' / '+accepted+' 间'],['待确认',Math.max(0,M.sum(r.lines,'quantity')-accepted)+' 间'],['船方确认号',E(r.supplierRef)],['销售订单',E(r.salesOrder||'—')]]))+section('采购明细',orderCabinTable(c,r.lines,false))+section('舱位确认',relatedReceipts(s,'orders',id))+section('变更记录',(r.changes||[]).map(change=>`<p class="crp-note">${E(change.at+' · '+change.reason)}</p>`+table(['舱型','变更前间数／金额','变更后间数／金额'],[...new Set([...change.before,...change.after].map(l=>l.code))].map(code=>{const b=change.before.find(l=>l.code===code),a=change.after.find(l=>l.code===code);return [E(code),b?b.quantity+' / '+F(M.total([b])):'—',a?a.quantity+' / '+F(M.total([a])):'—'];}),[],650)).join('')||'<p class="crp-note">暂无变更记录</p>');}
    html+=(window.CruiseCloseoutUI?.purchaseHtml(s,kind,r)||'');html+=section('处理记录',history(r));setBody(html,button('close','关闭','','crp-btn')+(r.approvalNo?link('../approval/approvals.html?view=overview&approvalNo='+encodeURIComponent(r.approvalNo),'查看审批','crp-btn'):'')+(r.status==='草稿'&&!s.approvals.some(a=>a.kind===kind&&a.sourceId===r.id)?'<span class="crp-spacer"></span>'+button('delete','删除草稿',id,'crp-btn danger'):''));
    window.CruiseCloseoutUI?.bindPurchase({show:(title,body,footer)=>{mode='closeout';open(title);setBody(body,footer);},back:()=>{const u=new URL(location.href);u.searchParams.delete('closeout');window.history.replaceState(null,'',u);detail(id);}},kind,id);}
  function showReceipt(id){
    const s=M.read(),r=s.receipts.find(row=>row.id===id);
    if(!r){toast('未找到舱位确认记录');return;}
    const c=M.contractFor(s,r,'receipts');
    open('舱位确认详情 · '+id);
    const back=r.sourceKind===kind?button('detail','返回来源',r.sourceId,'crp-btn'):sourceLink(r.sourceKind,r.sourceId,'返回来源');
    setBody(section('航次与来源',kv([['状态',badge(r.status)],['出发／返航',E(r.voyage.date+' / '+r.voyage.back)],['采购来源',sourceLink(r.sourceKind,r.sourceId)]]))+receiptDetail(r,c)+section('处理记录',history(r)),back+'<span class="crp-spacer"></span>'+(confirmable(r)?button('receive','确认舱位',id,'crp-btn primary'):r.approvalNo?approveLink(r):''));
  }
  function signForm(id){
    const c=M.read().contracts.find(row=>row.id===id);
    mode='sign';activeId=id;draft={reference:'SIGNED-'+id,date:new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})};
    open('登记合同签订 · '+id);
    setBody(notice(M.requiresOrder(c)?'签订后按实际航次维护采购订单和舱位。':'签订后，约定航次的舱位进入待确认。')
      +'<div class="crp-grid">'+field('签订合同号','reference',draft.reference)+field('签订日期','date',draft.date,'date')+'</div>',
      button('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+button('confirm-sign','确认签订','','crp-btn primary'));
  }
  function changeForm(id){
    mode='change';activeId=id;draft=M.clone(M.read().orders.find(x=>x.id===id));
    draft.reason='船方确认舱位数量调整';
    open('采购订单变更 · '+id);
    changeOrderFields();
  }
  function changeOrderFields(){
    const s=M.read(),c=M.contractFor(s,draft,'orders');
    setBody(notice('采购订单变更通过审批后生效，已有确认结果保留。')
      +orderCabinTable(c,draft.lines)+'<div class="crp-grid">'+field('变更原因','reason',draft.reason,'textarea',null,true)+'</div>',
      button('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+button('submit-change','提交变更审批','','crp-btn primary'));
  }
  function receiveForm(id){mode='receive';activeId=id;draft=M.clone(M.read().receipts.find(x=>x.id===id));open('确认舱位 · '+id);renderReceive();}
  function renderReceive(){const s=M.read(),c=M.contractFor(s,draft,'receipts');setBody(notice(c.company+' / '+ship(c.ship).name+' · '+draft.voyage.date+'出发；审核通过后才生成航次与舱位库存。')+(draft.status==='异常待处理'?notice('存在舱型或数量差异。舱型须与采购约定一致；少到舱位可先收已确认部分，剩余保留待确认。',true):'')+table(['采购舱型','待收间数','船方确认舱型','船方确认间数'],draft.lines.map((l,i)=>[E(l.category+' '+l.code),l.quantity,`<select data-field="lines.${i}.receivedCode" aria-label="船方舱型">${opt(ship(c.ship).cabins.map(x=>({value:x.code,label:x.category+' '+x.code})),l.receivedCode)}</select>`,cellInput('lines.'+i+'.received',l.received)]),[160,120,240,180],700)+'<div class="crp-grid" style="margin-top:20px">'+field('船方确认依据','supplierRef',draft.supplierRef)+field('差异处理','resolution',draft.resolution,'select',[{value:'',label:'数量与舱型一致'},{value:'船方分批交付，余量继续待入库',label:'先登记已确认部分，余量待确认'},{value:'船方已更正确认资料',label:'船方已更正确认资料'}])+'</div>',button('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+button('submit-receipt','提交舱位审核','','crp-btn primary'));}
  function defaultVoyage(c){
    const date=c.start||'2026-11-26';
    return {date,back:addDays(date,7),port:ship(c.ship).home,endPort:ship(c.ship).home};
  }
  function addDays(date,n){
    const d=new Date((date||'2026-11-26')+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+n);
    return d.toISOString().slice(0,10);
  }
  function refreshForm(){
    if(mode==='contract')wizard();
    if(mode==='order')orderForm();
    if(mode==='change')changeOrderFields();
  }
  function formContract(){return mode==='contract'?draft:M.contractFor(M.read(),draft,'orders');}
  function addCabin(){
    const c=formContract(),available=ship(c.ship).cabins.find(row=>!draft.lines.some(line=>line.code===row.code));
    if(!available){toast('该船可采购舱型已全部添加');return false;}
    draft.lines.push({code:available.code,category:available.category,quantity:1,price:mode==='contract'?20000:0,tax:0,fuel:0,other:0,basis:'按间',people:2,note:''});
    return true;
  }
  function mutateRows(action,index){
    sync();
    const removals={
      'remove-line':['lines',1],'remove-voyage':['voyages',1],'remove-payment':['payments',0],
      'remove-penalty':['penalties',0],'remove-file':['attachments',0],'remove-reminder':['reminderRecipients',0]
    };
    if(removals[action]){
      const [key,min]=removals[action];
      if(draft[key].length<=min){toast('至少保留一条明细');return;}
      draft[key].splice(Number(index),1);
    }
    if(action==='add-line'&&!addCabin())return;
    if(action==='add-payment')draft.payments.push({name:'分期尾款',amount:0,due:draft.payments.at(-1)?.due||draft.roster||draft.start});
    if(action==='add-penalty')draft.penalties.push({days:7,rate:100});
    if(action==='add-reminder')draft.reminderRecipients.push('');
    if(action==='add-voyage'){
      const v=draft.voyages.at(-1)||defaultVoyage(draft);
      draft.voyages.push({...v,date:addDays(v.date,7),back:addDays(v.back,7)});
    }
    refreshForm();
    if(action==='add-reminder')layer.querySelector('[data-field="reminderRecipients.'+(draft.reminderRecipients.length-1)+'"]')?.focus();
  }
  function finish(message){close();render();toast(message);}
  function confirmation(title,message,action,id){mode='confirm';open(title);layer.classList.add('crp-confirm');setBody('<p>'+E(message)+'</p>',button('close','取消','','crp-btn')+'<span class="crp-spacer"></span>'+button(action,'确认',id,'crp-btn primary'));}
  function exportRows(){
    const s=M.read(),rows=filtered(s).filter(r=>!tab||r.status===tab);
    const data=rows.map(r=>{
      const c=M.contractFor(s,r,kind);
      return [r.id,c.id,c.signingCompany,companyName(c.company),ship(c.ship).name,c.type,statusText(r.status),
        kind==='contracts'?M.costSummary(c).cabins:M.sum(r.lines,'quantity'),
        kind==='contracts'?M.contractTotal(c):c.costMode==='package'?'按合同总价':M.total(r.lines)];
    });
    const csv=[['单据编号','采购合同','签约主体','船公司','船只','采购类型','状态','采购间数','采购金额'],...data]
      .map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\r\n');
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));
    a.href=url;a.download=names[kind]+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    toast('已导出当前筛选的 '+rows.length+' 条记录');
  }
  async function onClick(event){const t=event.target.closest('[data-cp],[data-tab],[data-step]');if(!t)return;
    if(t.hasAttribute('data-tab')){tab=t.dataset.tab;render();return;}if(t.hasAttribute('data-step')){sync();step=Number(t.dataset.step);wizard(true);return;}
    const a=t.dataset.cp,id=t.dataset.id;try{
      if(a==='search'){root.querySelectorAll('[data-filter]').forEach(x=>filters[x.dataset.filter]=x.value.trim());render();}
      else if(a==='reset'){filters={q:'',signingCompany:'',company:'',ship:'',type:'',status:''};tab='';render();}
      else if(a==='export')exportRows();
      else if(a==='create'){kind==='contracts'?newContract():newOrder();}
      else if(a==='edit'){kind==='contracts'?newContract(id):newOrder(id);}
      else if(a==='detail'){
        const tools=window.caesarPageAssets;
        if(tools?.has('cruiseDetail')&&!await tools.load('cruiseDetail'))return;
        if(root.isConnected)detail(id);
      }
      else if(a==='close')close();
      else if(a==='next'||a==='prev'){sync();step+=a==='next'?1:-1;wizard(true);}
      else if(a==='save'||a==='submit'){
        const current=draft;
        if(mode==='contract')await attachmentRead;
        if(!layer||draft!==current)return;
        sync();
        const revision=kind==='contracts'&&isContractRevision(draft);
        const r=M.edit(kind,draft,a==='submit');
        finish((a==='submit'?(revision?'已提交重新审批':'已提交审批'):(revision?'修改稿已保存':'草稿已保存'))+' · '+r.id);
      }
      else if(a==='sign')signForm(id);
      else if(a==='confirm-sign'){sync();M.sign(activeId,draft.reference,draft.date);finish('已登记签订，采购执行事项已生成');}
      else if(a==='change')changeForm(id);
      else if(a==='submit-change'){sync();M.changeOrder(activeId,draft.lines,draft.reason);finish('变更已提交审批，原记录已保留');}
      else if(a==='receipt-detail')showReceipt(id);
       else if(a==='receive')receiveForm(id);
      else if(a==='submit-receipt'){sync();const r=M.receive(activeId,draft.lines,draft.supplierRef,draft.resolution);if(r.status==='异常待处理'){draft=r;renderReceive();render();toast('差异已保存，请核对船方舱型与数量');}else{render();showReceipt(r.id);toast('已提交舱位审核');}}
      else if(a==='delete')confirmation('删除采购草稿','仅删除本条未提交草稿，已审批记录不受影响。','confirm-delete',id);
      else if(a==='confirm-delete'){M.remove(kind,id);finish('草稿已删除');}
      else if(a==='batch-voyages'){sync();const count=Math.min(52,Math.max(1,Number(layer.querySelector('#cpBatchCount').value)||10)),v=draft.voyages[0]||defaultVoyage(draft);draft.voyages=Array.from({length:count},(_,i)=>({...v,date:addDays(v.date,7*i),back:addDays(v.back,7*i)}));wizard();}
      else mutateRows(a,id);
    }catch(e){layer?showError(e):toast(e.message);}
  }
  function uploadFiles(input){
    const current=draft;
    const files=Array.from(input.files);
    if(!files.length)return;
    const upload=Promise.allSettled(files.map(file=>M.storeAttachment(file)));
    attachmentRead=Promise.all([attachmentRead,upload]).then(([,results])=>{
      if(mode!=='contract'||draft!==current)return;
      const saved=results.filter(result=>result.status==='fulfilled').map(result=>result.value);
      const failed=files.filter((file,i)=>results[i].status==='rejected');
      sync();draft.attachments.push(...saved);wizard();
      if(saved.length)toast('已添加 '+saved.length+' 个附件');
      if(failed.length)showError('附件保存失败：'+failed.map(file=>file.name).join('、'));
    });
  }
  function updateShipDetails(){
    const selected=ship(draft.ship),used=new Set();
    draft.supplier=selected.supplier;
    draft.lines=draft.lines.flatMap(line=>{
      const cabin=selected.cabins.find(c=>c.code===line.code&&!used.has(c.code))||selected.cabins.find(c=>!used.has(c.code));
      if(!cabin)return [];
      used.add(cabin.code);
      return [{...line,code:cabin.code,category:cabin.category}];
    });
  }
  function updateCostSummary(){
    const total=layer.querySelector('[data-crp-total]');
    if(!total)return;
    if(mode==='contract'){
      const cost=M.costSummary(draft);
      layer.querySelectorAll('[data-crp-cost]').forEach(el=>{
        const key=el.dataset.crpCost;
        el.textContent=key==='cabins'?cost[key]:F(cost[key]);
      });
    }else total.textContent=F(M.total(draft.lines||[]));
  }
  function onChange(event){
    const el=event.target;
    if(el.matches('[data-upload]')){uploadFiles(el);return;}
    const path=el.dataset.field;
    if(!path)return;
    const priorCostMode=draft.costMode;
    sync();
    if(path==='company'||path==='ship'){
      if(path==='company')draft.ship=R.ships.find(s=>s.company===draft.company).id;
      updateShipDetails();wizard();return;
    }
    if(path==='scope'){
      if(draft.scope!==M.scopes[2]&&!draft.voyages.length)draft.voyages=[defaultVoyage(draft)];
      if(draft.scope===M.scopes[0])draft.voyages=draft.voyages.slice(0,1);
      wizard();return;
    }
    if(path==='costMode'){
      if(draft.costMode==='package'&&priorCostMode!=='package'&&!draft.totalCabins){
        const cost=M.costSummary({...draft,costMode:priorCostMode});
        Object.assign(draft,{totalCabins:cost.cabins,ticketTotal:cost.ticket,taxTotal:cost.tax,fuelTotal:cost.fuel,otherTotal:cost.other});
      }
      if(draft.costMode==='detail'&&!draft.lines.length)addCabin();
      wizard();return;
    }
    if(path==='contractId'){
      const c=formContract();
      draft.voyage=M.orderVoyage(c);draft.lines=M.orderLines(c);draft.salesOrder='';orderForm();return;
    }
    if(mode==='order'&&path==='voyage.date'&&el.tagName==='SELECT'){
      draft.voyage=M.clone(formContract().voyages.find(v=>v.date===draft.voyage.date));
      return;
    }
    if(/^lines\.\d+\.code$/.test(path)){
      const c=formContract(),line=draft.lines[Number(path.split('.')[1])];
      line.category=ship(c.ship).cabins.find(cabin=>cabin.code===line.code)?.category||line.category;
    }
    if(/^lines\.\d+\.basis$/.test(path)){
      const line=draft.lines[Number(path.split('.')[1])];
      if(line.basis==='按人'&&!line.people)line.people=line.quantity*2;
      wizard();return;
    }
    updateCostSummary();
  }
  root.addEventListener('click',onClick);root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-filter]'))root.querySelector('[data-cp=search]').click();});
  document.addEventListener('keydown',e=>{if(!layer)return;if(e.key==='Escape'){close();return;}if(e.key==='Tab'){const nodes=Array.from(layer.querySelectorAll('a[href],button,input,select,textarea')).filter(n=>n.offsetParent!==null&&!n.disabled);if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0]?.focus();}}});
  render();const params=new URLSearchParams(location.search);if(params.get('receipt'))showReceipt(params.get('receipt'));else if(params.get('id'))detail(params.get('id'));else if(params.get('create')){kind==='contracts'?newContract():kind==='orders'?newOrder('',params.get('contractId')):null;}
})();
