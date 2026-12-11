/* 原预付管理复用合同预付的详情、用途分摊与冲抵抽屉。 */
(function(root){
  'use strict';
  const M=root.CruiseContractPayments, E=root.CaesarCruisePurchase.esc;
  const q=id=>document.getElementById(id);
  const manages=row=>!!row?.dataset.contractPrepay;
  const get=row=>M.prepays().find(p=>p.id===row.dataset.prepayNo);
  const round=n=>Math.round((n+Number.EPSILON)*100)/100;
  const amount=(p,n)=>M.amountText(n,p.currency);
  let form;
  function cells(row,index,main,sub=''){
    row.children[index].innerHTML='<div class="table-cell-main"><strong>'+E(main)+'</strong>'+(sub?'<span>'+E(sub)+'</span>':'')+'</div>';
  }
  function paint(row,p){
    const unused=round(p.uses.reduce((total,item)=>total+item.allocated-item.offset,0));
    const remaining=round(p.balance-unused);
    const proposals=p.uses.map(use=>use.schedule).filter((id,index,all)=>all.indexOf(id)===index);
    Object.assign(row.dataset,{contractPrepay:p.id,prepayNo:p.id,paymentNo:p.paymentNo,remittanceNo:p.bankFlow,payableNo:p.pending?.payable||'-',billNo:'-',settlementNo:'-',supplier:p.supplier,supplierType:'船司',prepayType:'合同预付',
      businessType:'邮轮航次',company:p.entity,business:proposals.length?'已分配用途':'无团号合同预付',businessNo:proposals.join(' / ')||p.contract,
      source:'采购合同节点',contractNo:p.contract,currency:p.currency,originalAmount:amount(p,p.amount),rate:p.currency==='CNY'?'1.0000':'待财务核定',localAmount:p.currency==='CNY'?amount(p,p.amount):'—',
      offset:amount(p,p.offset),balance:amount(p,p.balance),currentAction:p.pending?'冲抵待确认 '+amount(p,p.pending.amount):'未分配 '+amount(p,remaining),currentAmount:amount(p,p.pending?.amount||unused),
      afterBalance:amount(p,p.balance-(p.pending?.amount||0)),balanceStatus:p.balance?'有余额':'余额为零',transferNo:'-',transferTarget:'-',transferAmount:amount(p,0),returnNo:'-',returnAmount:amount(p,0),diff:amount(p,0),
      basis:p.contract,settlement:'按团期确认的船司应付冲抵，团成本保持原金额',nc:'未生成',voucher:'未生成',attachments:'采购合同付款节点、原型实付登记',prepayDate:p.paidAt.slice(0,10),owner:'应付会计',
      status:p.pending?'待确认':!p.balance?'已结清':unused>0?'待冲抵':'待分摊'});
    cells(row,0,p.id,p.supplier+' / '+p.paymentNo);cells(row,1,'合同预付',p.entity);cells(row,2,p.contract,row.dataset.business);
    cells(row,3,amount(p,p.amount),p.currency);
  }
  function mount(){
    const prepays=M.prepays();
    for(const p of prepays){
      const row=document.createElement('tr');
      for(let i=0;i<8;i++)row.insertCell();
      row.lastElementChild.className='sticky-action';
      paint(row,p);q('prepaymentRows').prepend(row);
    }
    const latest=prepays.map(p=>p.paidAt.slice(0,10)).sort().at(-1);
    if(latest>q('dateEnd').value)q('dateEnd').value=latest;
    const drawer=q('prepaymentWorkDrawer');
    drawer.querySelector('[data-work-section="allocate"]').insertAdjacentHTML('beforeend','<div id="contractPrepayAllocation" hidden></div>');
    drawer.querySelector('[data-work-section="offset"]').insertAdjacentHTML('afterbegin','<div class="form-group" id="contractPrepayTarget" hidden><label class="form-label" for="contractPrepayTargetSelect">冲抵团期</label><select id="contractPrepayTargetSelect" class="form-control"></select></div>');
    q('contractPrepayTargetSelect').addEventListener('change',setOffset);
    q('contractPrepayAllocation').addEventListener('input',storeDraft);
    q('contractPrepayAllocation').addEventListener('change',storeDraft);
    q('contractPrepayAllocation').addEventListener('click',event=>{
      if(!form)return;
      if(event.target.closest('[data-add-contract-prepay-use]')){
        const target=form.targets.find(t=>!form.uses.some(use=>use.id===t.id));
        if(target)form.uses.push({id:target.id,item:'船票成本',allocated:'',offset:0});
        renderAllocate();
      }
      if(event.target.closest('[data-suggest-contract-prepay-use]')){
        try{
          form.uses=M.suggestAllocation(form.record.id,form.uses,form.record.version||0);
          renderAllocate();
          q('contractPrepayAllocationFeedback').textContent='已按各团未付应付比例补全分摊金额，请核对后保存。';
        }catch(error){
          q('contractPrepayAllocationFeedback').textContent=error.message;
        }
      }
      const remove=event.target.closest('[data-delete-contract-prepay-use]');
      if(remove){form.uses.splice(+remove.closest('tr').dataset.contractPrepayIndex,1);renderAllocate();}
    });
  }
  const options=(list,selected)=>list.map(item=>'<option value="'+E(item.id)+'"'+(item.id===selected?' selected':'')+'>'+E(item.name)+'</option>').join('');
  function renderAllocate(){
    const host=q('contractPrepayAllocation');
    const add='<button type="button" class="btn btn-secondary" data-add-contract-prepay-use'+(form.uses.length>=form.targets.length?' disabled':'')+'>添加团期</button>';
    const suggest='<button type="button" class="btn btn-secondary" data-suggest-contract-prepay-use'+(form.targets.some(target=>target.confirmed&&target.available>0)?'':' disabled')+'>按未付应付比例填入</button>';
    const rows=form.uses.map((item,i)=>'<tr data-contract-prepay-index="'+i+'"><td><select aria-label="用途团期 '+(i+1)+'" class="form-control" data-field-key="id"'+(item.offset?' disabled':'')+'>'+options(form.targets,item.id)+'</select></td><td><input class="form-control" aria-label="费用项目" data-field-key="item" value="'+E(item.item)+'"></td><td><input aria-label="分摊金额" class="form-control" type="number" min="0" step="0.01" data-field-key="allocated" value="'+E(item.allocated)+'"></td><td><button type="button" class="table-link" data-delete-contract-prepay-use'+(item.offset?' disabled':'')+'>移除</button></td></tr>').join('');
    const contract='../cruise/procurement-contracts.html?id='+encodeURIComponent(form.record.contract);
    host.innerHTML='<div class="cruise-allocation-actions">'+add+' '+suggest+'</div><p class="form-hint" id="contractPrepayAllocationFeedback" role="status"></p><p class="form-hint">用途分摊与付款余额分开记录。冲抵确认后才减少余额。 <a href="'+contract+'">查看采购合同与团期关联</a></p>'+(form.targets.length?
      '<div class="table-wrap cruise-finance-table"><table><thead><tr><th>关联航次／团期</th><th>费用项目</th><th>分摊金额（'+E(form.record.currency)+'）</th><th>操作</th></tr></thead><tbody>'+rows+'</tbody></table></div>':
      '<p class="form-hint">该合同尚无同付款主体、船司及币种的关联团期。</p>');
    q('workSubmitButton').disabled=!form.targets.length;
  }
  function storeDraft(event){
    const field=event.target.dataset.fieldKey,row=event.target.closest('[data-contract-prepay-index]');
    if(field&&row&&form)form.uses[+row.dataset.contractPrepayIndex][field]=event.target.value;
  }
  function setOffset(){
    const p=form.record,target=form.targets.find(item=>item.id===q('contractPrepayTargetSelect').value);
    const use=p.uses.find(item=>item.id===target?.id);
    const available=use?Math.min(round(use.allocated-use.offset),target.available,p.balance):0;
    q('workOffsetTarget').value=target?.payable||'团期船司费用待确认';q('workOffsetAvailable').value=amount(p,available);
    q('workOffsetAmount').value=available>0?available:'';
    q('workSubmitButton').disabled=available<=0;
  }
  function work(row,action){
    const on=manages(row);
    const allocate=q('contractPrepayAllocation');
    allocate.hidden=!on||action!=='allocate';
    q('contractPrepayTarget').hidden=!on||action!=='offset';
    [...q('workConfirmResult').options].find(option=>option.value==='标记差异')?.toggleAttribute('hidden',on);
    if(!on){form=null;return;}
    const record=get(row);
    form={record,targets:M.targets(record),action,uses:record.uses.map(item=>({...item}))};
    document.getElementById('prepaymentWorkDrawer').classList.add('cruise-finance-open');
    if(action==='allocate'){
      allocate.parentElement.querySelectorAll(':scope > .form-row').forEach(element=>element.hidden=true);
      renderAllocate();
    }
    if(action==='offset'){
      const scoped=form.targets.filter(item=>item.confirmed&&item.available>0&&record.uses.some(use=>use.id===item.id&&use.allocated>use.offset));
      q('contractPrepayTargetSelect').innerHTML=options(scoped);
      q('workOffsetTarget').readOnly=true;
      ['workOffsetType','workOffsetBalanceMethod'].forEach(key=>q(key).closest('.form-group').hidden=true);
      q('workCandidateRows').innerHTML=scoped.map(t=>'<tr><td>'+E(t.payable)+'</td><td>'+E(record.supplier)+'</td><td>'+amount(record,t.available)+'</td><td>—</td><td>已确认应付</td></tr>').join('')||'<tr><td colspan="5">尚无已分摊且费用已确认的团期</td></tr>';
      setOffset();
    }
    if(action==='confirm'){
      q('workConfirmAmount').value=amount(record,record.pending?.amount||0);
      q('workConfirmAfterBalance').value=amount(record,record.balance-(record.pending?.amount||0));
    }
  }
  function submit(row,action){
    if(!form||form.action!==action||form.record.id!==row.dataset.prepayNo)throw Error('当前办理已结束，请重新打开');
    let input;
    if(action==='allocate')input=form.uses;
    else if(action==='offset')input={id:q('contractPrepayTargetSelect').value,amount:q('workOffsetAmount').value};
    else if(action==='confirm')input={confirm:q('workConfirmResult').value==='确认冲抵'};
    else throw Error('请选择分摊、冲抵或确认');
    const saved=M.updatePrepay(row.dataset.prepayNo,action,input,form.record.version||0);
    paint(row,saved);form=null;
  }
  function actions(row){
    if(!manages(row))return null;
    const p=get(row);
    const button=(action,label)=>'<button type="button" data-open-work="'+action+'">'+label+'</button>';
    return '<div class="table-action">'+(p.pending?button('confirm','确认'):p.balance?button('allocate','分摊')+(p.uses.length?button('offset','冲抵'):''):'')+'<button type="button" data-open-detail>详情</button></div>';
  }
  function detail(row){
    if(!manages(row))return;
    const p=get(row),available=round(p.uses.reduce((total,item)=>total+item.allocated-item.offset,0));
    const history=p.history.map(entry=>'<tr><td>'+E(entry.at)+'</td><td>'+E(entry.action)+'</td><td>'+amount(p,entry.amount)+'</td><td>'+amount(p,entry.balance)+'</td><td>'+E(entry.text)+'</td></tr>');
    q('cruisePrepayUses').hidden=false;
    q('cruisePrepayUses').innerHTML='<div class="drawer-section-head"><h3 class="drawer-section-title">团期用途</h3></div><p>未分配 '+amount(p,round(p.balance-available))+' · 已分摊未冲抵 '+amount(p,available)+'</p><div class="table-wrap"><table><thead><tr><th>航次／团期</th><th>分摊金额</th><th>已冲抵</th></tr></thead><tbody>'+
      (p.uses.map(use=>'<tr><td>'+E(use.name)+'</td><td>'+amount(p,use.allocated)+'</td><td>'+amount(p,use.offset)+'</td></tr>').join('')||'<tr><td colspan="3">尚未分摊用途</td></tr>')+'</tbody></table></div>';
    q('offsetRows').innerHTML=p.history.filter(entry=>entry.action==='已冲抵').map(entry=>'<tr><td>'+E(entry.text)+'</td><td>船司采购应付</td><td>'+amount(p,-entry.amount)+'</td><td>'+amount(p,entry.balance)+'</td><td>已确认</td></tr>').join('')||'<tr><td colspan="5">暂无已确认冲抵</td></tr>';
    q('balanceRows').innerHTML='<tr><td>'+E(p.paidAt)+'</td><td>实付登记</td><td>'+amount(p,p.amount)+'</td><td>'+amount(p,p.amount)+'</td><td>'+E(p.paymentNo)+'</td></tr>'+history.join('');
    q('fileRows').innerHTML='<tr><td>原付款依据</td><td><a href="finance-payment-management.html?paymentNo='+encodeURIComponent(p.paymentNo)+'">'+E(p.paymentNo)+'</a></td><td>'+E(p.contract)+'</td><td>原型登记</td></tr>';
  }
  root.CruiseContractPrepaymentUI={mount,manages,actions,work,detail,submit};
})(window);
