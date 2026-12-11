(function(){
  'use strict';
  const model=window.CaesarCruiseScheduleAddons;
  const escape=window.CaesarCruiseSalesRules.escape;
  const $=id=>document.getElementById(id);
  let scheduleId='';
  const fields=[
    ['cruiseAddonName','附加费名称','text',''],
    ['cruiseAddonSale','外卖价（元）','number',''],
    ['cruiseAddonSettlement','结算价（元）','number',''],
    ['cruiseAddonCapacity','名额上限（选填）','number','不限'],
    ['cruiseAddonNote','价格说明／备注','textarea','']
  ];

  function mount(){
    $('addonPriceTitle').textContent='团期附加费';
    $('openAddAddon').textContent='新增附加费';
    const row=$('addonPriceRows').closest('table').tHead.rows[0];
    row.innerHTML=['附加费名称','外卖价','结算价','名额／已选','价格说明／备注','操作'].map(text=>'<th>'+text+'</th>').join('');
    const original=$('addonName').closest('.form-grid');
    Array.from(original.children).filter(child=>!child.querySelector('#addonPriceError')).forEach(child=>child.hidden=true);
    original.insertAdjacentHTML('afterbegin',fields.map(([id,name,type,placeholder])=>{
      const input=type==='textarea'?'<textarea class="form-control" id="'+id+'" rows="2"></textarea>':
        '<input class="form-control" id="'+id+'" type="'+type+'" placeholder="'+placeholder+'" '+(type==='number'?'min="0" step="'+(id.endsWith('Capacity')?'1':'0.01')+'"':'')+'>';
      return '<div class="form-group"><label class="form-label" for="'+id+'">'+name+'</label>'+input+'</div>';
    }).join(''));
    const add=$('openAddAddon'),actions=document.createElement('div');
    actions.className='btn-group';
    add.before(actions);
    actions.innerHTML='<button id="exportCruiseAddons" class="btn btn-secondary btn-sm" type="button" disabled>导出附加服务</button>';
    actions.append(add);
    $('exportCruiseAddons').onclick=()=>exportRows();
    $('addonPriceRows').addEventListener('click',event=>{
      const button=event.target.closest('[data-export-cruise-addon]');
      if(button)exportRows(button.dataset.exportCruiseAddon);
    });
    window.addEventListener('storage',event=>{
      if(scheduleId&&event.key==='caesarOrderFinanceEvents')render(scheduleId);
    });
    window.addEventListener('pageshow',event=>{
      if(scheduleId&&event.persisted)render(scheduleId);
    });
  }

  function open(item={}){
    const values=[item.name,item.salePrice,item.settlementPrice,item.capacity,item.note];
    fields.forEach(([id],index)=>$(id).value=values[index]??'');
  }

  function save(scheduleId,id){
    const [name,salePrice,settlementPrice,capacity,note]=fields.map(([id])=>$(id).value);
    return model.withAddonLock(()=>model.saveAddon(scheduleId,{id,name,salePrice,settlementPrice,capacity,note}));
  }

  function exportRows(addonId){
    const records=model.participants(scheduleId,addonId);
    if(!records.length)return window.caesarUI.toast('当前暂无已选附加服务');
    const rows=[['团期编号','订单号','游客编号','游客姓名','项目编号','附加服务','外卖价（元）','结算价（元）','价格说明','调整备注'],
      ...records.map(row=>[row.scheduleId,row.orderNo,row.personId,row.personName,row.addonId,row.name,row.salePrice,row.settlementPrice,row.note,row.adjustmentNote])];
    const url=URL.createObjectURL(new Blob([window.CaesarCruiseRoster.csv(rows)],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;link.download=scheduleId+'-'+(addonId?addonId+'-':'')+'附加服务名单.csv';
    link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  function money(value){return value===0?'免费':'¥'+Number(value).toLocaleString('zh-CN');}
  function render(id){
    scheduleId=id;
    const rows=model.rules(id),participants=model.participants(id),counts=new Map();
    for(const line of participants)counts.set(line.addonId,(counts.get(line.addonId)||0)+1);
    $('exportCruiseAddons').disabled=!participants.length;
    $('addonPriceRows').innerHTML=rows.map((item,index)=>{
      const used=counts.get(item.id)||0;
      const exportButton=used?'<button class="table-link" type="button" data-export-cruise-addon="'+escape(item.id)+'">导出客人</button>':'';
      return '<tr><td><strong>'+escape(item.name)+'</strong></td><td>'+money(item.salePrice)+'</td><td>'+money(item.settlementPrice)+'</td><td>'+escape(item.capacity??'不限')+'／'+used+'</td><td>'+escape(item.note||'—')+'</td><td><button class="table-link" type="button" data-edit-addon="'+index+'">编辑</button>'+exportButton+'</td></tr>';
    }).join('')||'<tr><td colspan="6" class="text-muted">暂无附加费</td></tr>';
  }
  window.CaesarCruiseAddonEditor={mount,open,save,render};
})();
