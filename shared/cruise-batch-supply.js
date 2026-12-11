(function () {
  'use strict';
  var S=window.CaesarCruiseSupply,e=S.escape;
  function $(id){return document.getElementById(id);}
  const M=window.CaesarCruiseInventory,A=window.CaesarCruiseSalesSupply;
  const fields={'成人价':'adult','第三人成人':'thirdAdult','第三人儿童':'thirdChild','第四人成人':'fourthAdult','第四人儿童':'fourthChild',
    '单房差':'single','单房差结算价':'singleSettlement','港务税':'port','服务费':'service'};

  function voyageRows(){
    const state=M.read();
    return state.voyages.filter(v=>['预售','在售'].includes(v.status)).map(v=>{
      const stock=state.stocks.filter(st=>st.voyage===v.id&&A.isOffered(st));
      const free=stock.reduce((total,st)=>total+M.count(state,st).available,0);
      return {...v,depart:v.date,free};
    });
  }
  function voyage(){
    const rows=voyageRows();
    return rows.find(v=>v.id===$('batchTrafficResource').value)||rows[0];
  }
  function options(){
    return voyageRows().map(v=>{
      const ship=window.CaesarCruiseResources.ships.find(row=>row.id===v.ship);
      return {value:v.id,label:(ship?.name||v.ship)+' · '+v.date,depart:v.date,back:v.back,qty:v.free,unit:'间'};
    });
  }
  function cabinRecords(c){
    return c.stocks.map(st=>{
      const rate=A.rates(c,st.code),normalized=rate&&M.normalizePrice(rate),prices={};
      if(normalized&&rate.pricingVersion!==2&&rate.feeMode==='已含')Object.assign(normalized,{port:null,service:null});
      const maximum=rate?.maximum||M.priceCapacity(st,c.s);
      for(const [label,key] of Object.entries(fields)){
        prices[label]=(maximum<3&&key.startsWith('third'))||(maximum<4&&key.startsWith('fourth'))?'不适用':normalized?.[key]??'';
      }
      return {name:A.name(st),code:st.code,shared:M.count(c.s,st),fields:prices,maximum};
    });
  }
  function matrix(){
    return '<div class="cruise-batch-matrix" data-cruise-batch-cabins></div>';
  }
  function sync(){
    const target=document.querySelector('[data-cruise-batch-cabins]');
    if(!target)return;
    const v=voyage();
    $('batchTrafficResource').disabled=false;
    $('batchTrafficQty').value=0;
    $('batchQuotaSource').value='绑定已采购交通';
    $('batchTrafficResource').closest('.form-group').hidden=false;
    $('batchTrafficBindingPill').textContent=v?'已关联':'待关联';
    $('batchTrafficBindingPill').className=v?'tag tag-green':'tag tag-gray';
    $('batchTrafficBindHint').textContent=v?v.id+' · '+v.date+' 至 '+v.back:'';
    if(!v){target.innerHTML='<p class="form-hint">暂无可关联的船方航次</p>';return;}
    const cabins=cabinRecords(A.context({voyage:v.id}));
    const priceValue=n=>n===''?'—':'¥'+Number(n).toLocaleString('zh-CN');
    const priceDetails=c=>Object.entries(c.fields).filter(([label])=>label!=='成人价'&&!(c.maximum<3&&label.startsWith('第三人'))&&!(c.maximum<4&&label.startsWith('第四人')))
      .map(([label,value])=>e(label)+' '+priceValue(value)).join('／');
    target.innerHTML='<div class="table-wrap"><table class="list-table"><thead><tr><th>航次舱型</th><th>航次总间数</th><th>共享余量</th><th>成人价（第一、第二人）</th><th>报价明细</th></tr></thead><tbody>'+
      (cabins.length?cabins.map(c=>'<tr data-batch-matrix-row="'+e(c.name)+'"><td>'+e(c.name)+'</td><td>'+c.shared.total+' 间</td><td>'+c.shared.available+
      ' 间</td><td>'+priceValue(c.fields['成人价'])+'</td><td><details><summary>查看报价</summary>'+priceDetails(c)+'</details></td></tr>').join(''):'<tr><td colspan="5">舱位待维护</td></tr>')+
      '</tbody></table></div>';
    const first=Number(cabins.find(c=>c.fields['成人价']!=='')?.fields['成人价']||0);
    $('batchPriceGroup').value=first?'¥'+first.toLocaleString('zh-CN'):'待定价';
  }
  function invalid(){return !voyage();}
  function productFor(name, origin, id, selectedVoyage){
    if(id&&M.products.some(product=>product.id===id))return id;
    const match=M.products.find(product=>product.name===name);
    if(match)return match.id;
    const linked=M.products.filter(product=>selectedVoyage.products.includes(product.id));
    return (linked.find(product=>product.origin===origin)||linked[0]||M.products[0]).id;
  }
  function data(){const v=voyage();return v?{voyage:S.clone(v),cabins:cabinRecords(A.context({voyage:v.id}))}:null;}
  function saveProduct(name,origin,id,v,registration,flights,schedule){
    const product=productFor(name,origin,id,v), state=M.read(), item=state.voyages.find(row=>row.id===v.id);
    if(!item.products.includes(product))item.products.push(product);
    item.productSchedules={...item.productSchedules,[product]:schedule};
    M.write(state);
    A.savePassengerLimits(v.id,product,{registration,flights});
    return product;
  }
  function preview(rows,getDates){
    const v=voyage();
    rows.forEach(row=>{
      row.dataset.cruiseVoyage=v?.id||'';
      const dates=getDates(row.dataset.batchPreviewDate);
      const labels=[['结束',dates.returnDate],['收客截止',dates.registrationDeadline],['资料截止',dates.documentsDeadline]];
      row.cells[0].insertAdjacentHTML('beforeend',
        labels.map(([label,value])=>'<div class="text-muted">'+label+' '+e(value||'—')+'</div>').join('')
        +'<div class="text-muted cruise-voyage-check">'+(v?'船期 '+e(v.date)+' 至 '+e(v.back):'待关联船方航次')+'</div>');
    });
  }
  function datesValid(rows,getDates){
    return Boolean(voyage())&&rows.every(row=>{
      const dates=getDates(row.dataset.batchPreviewDate);
      return dates.returnDate&&dates.departure<=dates.returnDate;
    });
  }
  function transferCabins(item){
    const v=item.cruiseVoyage||item.cruiseSupply?.voyage?.id;
    const c=A.context({voyage:v,product:item.cruiseProduct});
    return c.stocks.map(st=>({code:st.code,capacity:A.rates(c,st.code)?.maximum||2,available:M.count(c.s,st).available}));
  }
  var legacyLabels={'成人价':'第1人','第三人成人':'第3人','第三人儿童':'儿童价','第四人成人':'第4人','第四人儿童':'儿童价','单房差':'单人附加费'};
  const priceFields=Object.keys(fields);
  function currentSupply(item){
    const relation=window.CaesarCruiseScheduleView.relation(item);
    const voyage=relation?.v||item.cruiseSupply?.voyage;
    if(!voyage)return null;
    var supply=item.cruiseSupply?S.clone(item.cruiseSupply):{voyage,cabins:[]};
    var c=A.context({voyage:voyage.id,product:relation?.p?.id||item.cruiseProduct,schedule:item.code});
    if(c.v){supply.cabins=cabinRecords(c);return supply;}
    supply.cabins.forEach(function(cabin){for(const [label,legacy] of Object.entries(legacyLabels))cabin.fields[label]??=cabin.fields[legacy]??'';});
    supply.cabins.forEach(function(cabin,i){priceFields.filter(function(k){return cabin.fields[k]!=='不适用';}).forEach(function(k,j){var value=item['cruise_'+i+'_'+j];if(value!=null)cabin.fields[k]=String(S.number(String(value).replace(/[^\d.]/g,'')));});});
    return supply;
  }
  function editConfig(item,config){
    const supply=currentSupply(item);
    if(!supply)return config;
    const display=amount=>amount==='不适用'?amount:amount==null||amount===''?'':'¥'+Number(amount).toLocaleString('zh-CN');
    return {...config,matrixTitle:'团期统一外卖价',matrixHeads:['舱房售卖',...priceFields],
      matrixRows:supply.cabins.map(cabin=>[cabin.name,...priceFields.map(label=>display(cabin.fields[label]))])};
  }
  function editedSchedule(item,next){
    const supply=currentSupply(item);
    if(!supply)return Object.assign({},item,next);
    const relation=window.CaesarCruiseScheduleView.relation(item);
    const product=relation?.p?.id||item.cruiseProduct;
    const stored=window.CaesarCruiseScheduleAddons.schedule(item.code,supply.voyage.id,product);
    const publicFares=S.clone(stored?.publicFares||{});
    const result=Object.assign({},item,next,{cruiseSupply:supply,cruiseVoyage:supply.voyage.id,cruiseProduct:product,cruiseFareOverrides:publicFares});
    document.querySelectorAll('#createTypeSpecificGrid [data-create-matrix-row]').forEach(row=>{
      const cabin=supply.cabins.find(cabin=>cabin.name===row.dataset.createMatrixRow);
      if(!cabin)return;
      for(const input of row.querySelectorAll('[data-create-matrix-field]:not([readonly])')){
        const label=input.dataset.createMatrixField,key=fields[label];
        if(!key)continue;
        const value=input.value.replace(/[¥￥,\s]/g,'');
        const amount=value===''&&(key==='port'||key==='service')?null:Number(value);
        if((value!==''&&!/^\d+(\.\d{1,2})?$/.test(value))||(value===''&&amount!==null&&cabin.fields[label]!=='')){
          throw Error(`请核对${cabin.name}的${label}`);
        }
        const prior=cabin.fields[label]===''?null:Number(cabin.fields[label]);
        if((value===''&&prior===null)||amount===prior)continue;
        publicFares[cabin.code]={...publicFares[cabin.code],[key]:amount};
        cabin.fields[label]=amount??'';
      }
    });
    const primary=supply.cabins[0]?.fields['成人价'];
    if(primary!=null&&primary!=='')result.price=result.adultPrice='¥'+Number(primary).toLocaleString('zh-CN');
    return result;
  }
  window.CaesarCruiseBatch={editConfig:editConfig,editedSchedule:editedSchedule,options:options,matrix:matrix,sync:sync,invalid:invalid,data:data,voyage:()=>S.clone(voyage()||null),preview:preview,datesValid:datesValid,saveProduct:saveProduct,transferCabins:transferCabins};
})();
