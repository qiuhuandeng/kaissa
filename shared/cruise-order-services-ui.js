/* 邮轮销售上名单及履约订单应收，复用原订单详情的页签和抽屉。 */
(function (root) {
  'use strict';
  const page=root.CruiseOrderPage, orderModel=root.CruiseOrderMainflow, services=root.CruiseOrderServices;
  if(!services||page?.config.productType!=='邮轮')return;
  const number=page.config.orderNo, planner=services.plannerPage(), money=orderModel.money;
  const byId=id=>document.getElementById(id);
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const section=(title,body)=>'<section class="drawer-section"><div class="drawer-section-head"><h3 class="drawer-section-title">'+escape(title)+'</h3></div>'+body+'</section>';
  const field=(title,key,value,type='text',attributes='')=>'<label class="form-group"><span class="form-label">'+escape(title)+'</span><input class="form-control" type="'+type+'" name="'+key+'" value="'+escape(value)+'" '+attributes+'></label>';
  const select=(title,key,options,selected)=>'<label class="form-group"><span class="form-label">'+escape(title)+'</span><select class="form-control" name="'+key+'">'+options.map(([value,label])=>'<option value="'+escape(value)+'"'+(value===selected?' selected':'')+'>'+escape(label)+'</option>').join('')+'</select></label>';
  const grid=body=>'<div class="form-grid">'+body+'</div>';
  const table=(headers,rows)=>'<div class="table-wrap order-detail-table"><table><thead><tr>'+headers.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const order=()=>orderModel.get(number);
  const available=o=>o&&!/草稿|已取消|已作废|已退订|已退团|已关闭|已退款|已终止/.test(o.orderStatus);
  function guestLabel(p,index){return '第 '+(index+1)+' 位 · '+(p.name||'姓名待补')+(p.kind==='child'?' · 儿童':' · 成人');}
  function attachment(file){return file?root.CaesarCruisePurchase.attachmentHtml(file,'table-link'):'—';}
  function insertSection(id,anchor) {
    let el=byId(id);
    if(!el&&anchor){
      el=document.createElement('section');el.id=id;el.className='order-tab-section';anchor.before(el);
    }
    return el;
  }

  function render(){
    const o=order();if(!o)return;
    if(!planner)document.querySelectorAll('[data-open-drawer="receivableDrawer"]').forEach(action=>{
      action.hidden=true;
      action.classList.add('hidden');
    });
    const guests=services.slots(o),roster=services.state(o),totals=services.totals(o);
    const travelerBody=byId('tab-travelers')?.querySelector('.order-detail-table');
    const rosterBlock=insertSection('cruiseOrderRoster',travelerBody);
    const names=new Map(guests.map((guest,index)=>[guest.id,guest.name||'第 '+(index+1)+' 位']));
    if(rosterBlock&&guests.length){
      const rosterRows=guests.map((guest,i)=>{
        const choices=roster.lines.filter(line=>line.personId===guest.id).map(line=>line.name);
        return [escape(guestLabel(guest,i)),escape(guest.visaType||'—'),attachment(guest.visaFile),
          escape(choices.join('、')||(roster.submittedAt?'无':'待上名单'))];
      });
      rosterBlock.innerHTML='<div class="detail-section-title">订单游客与附加服务</div>'+
        (available(o)&&!planner?'<p><button type="button" class="btn btn-secondary" data-cruise-roster-action="open">'+(roster.submittedAt?'补充游客资料':'上名单')+'</button></p>':'')+
        table(['出行人','签证方式','已交资料','附加服务'],rosterRows);
    }else if(rosterBlock)rosterBlock.replaceChildren();

    const receivables=byId('receivableRows');
    if(!receivables)return;
    receivables.querySelectorAll('[data-cruise-extra-receivable]').forEach(row=>row.remove());
    for(const line of roster.lines){
      const data=[line.name,'附加费',money(line.salePrice),'已登记',o.orderStatus==='已确认'?'已生效':'预计应收',o.orderNo,names.get(line.personId)];
      receivables.insertAdjacentHTML('beforeend','<tr data-cruise-extra-receivable>'+data.map(cell=>'<td>'+escape(cell)+'</td>').join('')+'</tr>');
    }
    const block=insertSection('cruiseOrderServices',receivables.closest('.order-tab-section'));
    if(!block)return;
    const internal=services.settlement(o),format=value=>value==null?'待确认':money(value);
    const summary=(label,value)=>'<div class="description-item"><div class="description-label">'+escape(label)+'</div><div class="description-value">'+escape(value)+'</div></div>';
    const rows=roster.lines.map(line=>[escape(names.get(line.personId)||'—'),escape(line.name),money(line.salePrice),money(line.settlementPrice)]);
    if(totals.singleSale||totals.singleSettlement||totals.missingSingleSettlement){
      rows.unshift(['本单','单房差',money(totals.singleSale),format(internal.single)]);
    }
    block.innerHTML='<div class="detail-section-title">本单结算金额（内部）</div>'+
      grid(summary('结算对象',internal.party||'待确认')+summary('结算合计（公司到手）',format(internal.total))+
        summary('返点前结算',format(internal.gross))+summary('返点扣减',format(internal.rebate))+
        summary('船票结算',format(internal.fare))+summary('单房差结算',format(internal.single))+summary('附加费结算',format(internal.addons)))+
      (internal.missing.length?'<p class="text-muted">待核对 '+escape(internal.missing.join('、'))+'</p>':'')+
      (internal.conflict?'<p class="text-muted">同一订单同时匹配门店和渠道专价，优先使用本单结算对象的默认价。请核对是否需要调整。</p>':'')+
      (internal.lines.length?'<details><summary>船票和单房差结算明细</summary>'+table(['舱房与费用','结算金额','价格依据'],internal.lines.map(line=>[
        escape(line.label),format(line.amount),escape([line.basis,line.request].filter(Boolean).join(' · '))]))+'</details>':'')+
      (internal.rebateDetails.length?'<details><summary>返点扣减明细</summary>'+table(['扣除基数','计入金额','扣除比例','扣减金额','审批单号'],internal.rebateDetails.map(row=>[
        escape(root.CaesarCruiseInventory.settlementRebateBases[row.basis]),format(row.eligible),escape(row.rate+'%'),format(row.amount),escape(row.request||'—')]))+'</details>':'')+
      '<h4>附加费与单房差</h4>'+
      (rows.length?table(['游客','费用','外卖金额','结算金额'],rows):'<p class="text-muted">暂无附加费或单房差记录</p>')+
      (planner&&available(o)&&guests.some(person=>person.name?.trim())?'<p><button type="button" class="btn btn-secondary" data-cruise-roster-action="adjust">调整附加费</button></p>':'')+
      (roster.history.some(row=>row.operator==='计调')?'<details><summary>附加费调整记录</summary>'+
        table(['时间','经办岗位','调整原因','应收变动'],roster.history.filter(row=>row.operator==='计调').map(row=>[escape(row.at),escape(row.operator),escape(row.reason),money(row.amount)]))+'</details>':'');
  }

  function openRoster(){
    const o=order(),guests=services.slots(o),config=services.state(o),schedule=services.schedule(o);
    const options=services.options(o).map(rule=>{
      const occupied=root.CaesarCruiseScheduleAddons.used(config.scheduleId,rule.id);
      return {...rule,remaining:rule.capacity==null?null:Math.max(0,rule.capacity-occupied)};
    }),initial=!config.submittedAt,form=byId('travelerDetailForm');
    const cutoff=schedule?.documentsDeadline||'';
    byId('travelerDrawerTitle').textContent=initial?'上名单':'补充游客资料';
    byId('travelerDrawerSummary').textContent=number+(cutoff?' · 资料截止 '+cutoff:'');
    form.innerHTML=guests.map((guest,index)=>{
      const saved=config.lines.filter(line=>line.personId===guest.id);
      const selected=new Set(saved.map(line=>line.addonId));
      const historical=saved.map(line=>'<p data-cruise-roster-selected>'+escape(line.name)+' · '+(line.salePrice===0?'免费':money(line.salePrice))+'（已选）</p>').join('');
      const choices=options.filter(rule=>!selected.has(rule.id)).map(rule=>
        '<label class="checkbox-row"><input type="checkbox" data-cruise-roster-choice value="'+escape(rule.id)+'"'+(rule.remaining===0?' disabled':'')+'> '+escape(rule.name)+' · '+(rule.salePrice===0?'免费':money(rule.salePrice))+
        (rule.remaining==null?'':' · 剩 '+rule.remaining+' 个名额')+(rule.note?' · '+escape(rule.note):'')+'</label>').join('');
      return '<fieldset data-cruise-guest="'+escape(guest.id)+'" class="order-tab-section"><legend>'+escape(guestLabel(guest,index))+'</legend>'+
        grid(field('出行人姓名','name',guest.name)+field('护照号','passport',guest.passport||'')+
          select('签证方式','visaType',[['','待确认'],['随团代办','随团代办'],['自备签','自备签'],['免签','免签']],guest.visaType||'')+
          field('上传签证资料','visaFile','','file','accept=".pdf,.doc,.docx,image/*"')+
          field('上传护照','passportFile','','file','accept=".pdf,image/*"'))+
        (guest.visaFile?'<p>已交资料 '+attachment(guest.visaFile)+'</p>':'')+
        (guest.passportFile?'<p>已交护照 '+attachment(guest.passportFile)+'</p>':'')+
        section('客人偏好',
          '<div class="checkbox-row">'+(root.CaesarCruiseRooms?.preferences||[]).map(preference=>'<label><input type="checkbox" data-cruise-guest-preference value="'+escape(preference)+'"'+((guest.preferences||[]).includes(preference)?' checked':'')+'> '+escape(preference)+'</label>').join('')+'</div>'+
          field('自定义偏好','preferenceText',guest.preferenceText||''))+
        (historical||choices?section('附加服务',historical+choices):'')+'</fieldset>';
    }).join('');
    const save=byId('saveTravelerDetail');save.textContent=initial?'提交名单':'保存资料';save.dataset.cruiseRosterAction='save-roster';save.hidden=false;
    const error=byId('travelerFormError');error.hidden=true;
    root.caesarUI.openLayer(byId('travelerDrawer'));
  }

  async function saveRoster(button){
    const form=byId('travelerDetailForm'),error=byId('travelerFormError'),o=order();
    button.disabled=true;error.hidden=true;
    try{
      const guests=new Map(services.slots(o).map(person=>[person.id,person]));
      const rows=[...form.querySelectorAll('[data-cruise-guest]')],selected=[];
      const passengers=[];
      for(const row of rows){
        const id=row.dataset.cruiseGuest,previous=guests.get(id);
        const name=row.querySelector('[name=name]').value.trim();
        const passport=row.querySelector('[name=passport]').value.trim();
        const visaType=row.querySelector('[name=visaType]').value;
        const file=row.querySelector('[name=visaFile]').files[0], passportUpload=row.querySelector('[name=passportFile]').files[0];
        if((file||passportUpload)&&!name)throw Error('请先填写提交资料游客的姓名');
        const cutoff=services.schedule(o)?.documentsDeadline;
        if(cutoff&&new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})>cutoff&&visaType!=='自备签'&&(file||passportUpload||passport!==(previous.passport||''))){
          throw Error('资料截止日已过，仅自备签游客可继续提交证件资料');
        }
        const visaFile=file?await root.CaesarCruisePurchase.storeAttachment(file):previous.visaFile;
        const passportFile=passportUpload?await root.CaesarCruisePurchase.storeAttachment(passportUpload):previous.passportFile;
        const preferences=[...row.querySelectorAll('[data-cruise-guest-preference]:checked')].map(option=>option.value);
        const preferenceText=row.querySelector('[name=preferenceText]').value.trim();
        passengers.push({id,name,passport,visaType,visaFile,passportFile,preferences,preferenceText,visa:visaType==='免签'?'免签':file?'已齐':previous.visa||'待补'});
        for(const choice of row.querySelectorAll('[data-cruise-roster-choice]:checked')){
          selected.push({personId:id,addonId:choice.value});
        }
      }
      await root.CaesarCruiseScheduleAddons.withAddonLock(()=>services.submitRoster(number,passengers,selected));
      root.caesarUI.closeLayer(byId('travelerDrawer'));refresh();
      root.caesarUI.toast('名单资料已保存');
    }catch(err){error.hidden=false;error.textContent=err.message;}
    finally{button.disabled=false;}
  }

  function adjustmentDrawer(){
    const o=order(),guests=services.slots(o).filter(guest=>guest.name?.trim());
    const saved=services.state(o),available=services.options(o),map=new Map(saved.lines.map(line=>[line.personId+'|'+line.addonId,line]));
    const rows=guests.flatMap(guest=>{
      const choices=new Map(available.map(rule=>[rule.id,rule]));
      saved.lines.filter(line=>line.personId===guest.id).forEach(line=>{if(!choices.has(line.addonId))choices.set(line.addonId,line);});
      return [...choices].map(([id,rule])=>{
        const live=map.get(guest.id+'|'+id),rate=live||rule;
        const fields=validity=>'<input class="form-control" type="number" min="0" step="0.01" aria-label="'+validity+'" data-service-rate="'+validity+'" value="'+escape(rate[validity])+'">';
        return [escape(guest.name),escape(rate.name),fields('salePrice'),fields('settlementPrice'),
          '<label class="checkbox-row"><input type="checkbox" data-cruise-order-service data-guest="'+escape(guest.id)+'" value="'+escape(id)+'"'+(live?' checked':'')+'>计入</label>'];
      });
    });
    const drawer=byId('receivableDrawer'),body=byId('receivableDrawerFields');
    byId('receivableDrawerTitle').textContent='调整附加费';
    byId('receivableDrawerSummary').textContent=number+' · '+o.productName;
    body.innerHTML=(rows.length?section('按人调整',table(['游客','附加费','外卖价','结算价','计入应收'],rows)):'')+
      section('本单临时附加费',grid(select('参加游客','oneGuest',guests.map(guest=>[guest.id,guest.name]),guests[0]?.id)+
        field('名称','oneName','')+field('外卖价','oneSale','','number','min="0" step="0.01"')+
        field('结算价','oneSettlement','','number','min="0" step="0.01"'))) +
      section('调整依据',field('调整原因','reason',''))+'<p id="cruiseServiceError" class="form-error" role="alert" hidden></p>';
    const old=drawer.querySelector('.modal-footer .btn-primary');
    old.hidden=true;
    drawer.querySelector('#cruiseServiceSave')?.remove();
    old.insertAdjacentHTML('afterend','<button type="button" class="btn btn-primary" id="cruiseServiceSave" data-cruise-roster-action="save-adjust">保存调整</button>');
    root.caesarUI.openLayer(drawer);
  }

  function resetAdjustmentDrawer(){
    const save=byId('cruiseServiceSave');
    if(!save)return;
    save.previousElementSibling.hidden=false;
    save.remove();
    page.render();
    render();
  }

  async function saveAdjustment(button){
    const body=byId('receivableDrawerFields'),error=byId('cruiseServiceError'),value=key=>body.querySelector('[name='+key+']').value;
    button.disabled=true;
    try{
      const rows=[...body.querySelectorAll('[data-cruise-order-service]:checked')].map(choice=>{
        const row=choice.closest('tr');
        return {personId:choice.dataset.guest,addonId:choice.value,
          salePrice:row.querySelector('[data-service-rate=salePrice]').value,
          settlementPrice:row.querySelector('[data-service-rate=settlementPrice]').value};
      });
      const oneOff={personId:value('oneGuest'),name:value('oneName'),salePrice:value('oneSale'),settlementPrice:value('oneSettlement')};
      const reason=value('reason');
      await root.CaesarCruiseScheduleAddons.withAddonLock(()=>services.modifyReceivables(number,rows,oneOff,reason));
      root.caesarUI.closeLayer(byId('receivableDrawer'));
      resetAdjustmentDrawer();refresh();root.caesarUI.toast('附加费已调整');
    }catch(err){error.hidden=false;error.textContent=err.message;}
    finally{button.disabled=false;}
  }

  function refresh(){
    if(root.CruiseOrderUI)root.CruiseOrderUI.update();
    else render();
    root.CaesarCruiseFulfillmentUI?.renderOrder();
  }

  document.addEventListener('click',event=>{
    const t=event.target.closest('[data-cruise-roster-action]');
    if(!t){
      if(event.target.closest('#receivableDrawer [data-close-modal]'))resetAdjustmentDrawer();
      return;
    }
    event.preventDefault();event.stopImmediatePropagation();
    switch(t.dataset.cruiseRosterAction){
      case 'open': if(!planner)openRoster();break;
      case 'save-roster': if(!planner)void saveRoster(t);break;
      case 'adjust': if(planner)adjustmentDrawer();break;
      case 'save-adjust': if(planner)void saveAdjustment(t);break;
    }
  },true);
  if(!planner){
    root.addEventListener('storage',event=>{
      if(event.key===orderModel.KEY)render();
    });
    root.addEventListener('pageshow',event=>{
      if(event.persisted)render();
    });
  }
  root.CruiseOrderServicesUI={render};
  render();
})(window);
