/* 邮轮名单按人登记服务，订单应收保留费用及经办记录。 */
(function (root) {
  'use strict';
  const orders = () => root.CruiseOrderMainflow;
  const schedules = () => root.CaesarCruiseScheduleAddons;
  const round = n => Math.round(n * 100) / 100;
  const now = () => new Date().toLocaleString('sv-SE', {timeZone:'Asia/Shanghai'});
  const closed = /草稿|已取消|已作废|已退团|已关闭|已退订|已退款|已终止/;

  function source(order) {
    const supply=order.cruiseBookingDetails?.supply;
    return {id:order.sourceNo||order.salesSnapshot?.scheduleNo||'',voyage:supply?.voyage,product:supply?.product};
  }

  function schedule(order) {
    const s=source(order);
    return schedules()?.schedule(s.id,s.voyage,s.product);
  }

  function slots(order) {
    const rooms=(order.cruiseBookingDetails?.rooms||[]).flatMap(row=>row.rooms||[]);
    const accepted=root.CaesarCruiseRooms?.read();
    const received=new Map((accepted?.people||[]).map(person=>[person.id,person]));
    let index=0;
    const booked=rooms.flatMap((room,roomIndex)=>(room.people||[]).map((guest,personIndex)=>{
      const person=received.get('P-'+order.orderNo+'-'+roomIndex+'-'+personIndex);
      const sharedFields=['name','passport','passportFile','visaType','visaFile','visa','preferences','preferenceText'];
      const source=person?{...guest,...Object.fromEntries(sharedFields.filter(key=>key in person).map(key=>[key,person[key]]))}:guest;
      return {...source,id:order.orderNo+'-T'+(++index),roomIndex,personIndex,name:source.name||'',kind:source.kind||'adult'};
    }));
    if(booked.length)return booked;
    return (orders().flow(order).people||[]).map((guest,i)=>({
      ...guest,id:order.orderNo+'-T'+(i+1),name:guest.name==='姓名待补'?'':guest.name,
      kind:guest.adult===false?'child':'adult'
    }));
  }

  function state(order) {
    const s=source(order);
    return order.cruiseRosterServices||{
      scheduleId:schedules()?.scope(s.id,s.voyage,s.product)||s.id, lines:[], history:[], submittedAt:''
    };
  }

  function options(order) {
    const s=source(order),saved=state(order);
    return schedules()?.rules(saved.scheduleId,s.voyage,s.product)||[];
  }

  function openOrder(number) {
    const order=orders().get(number);
    if(!orders().isCruise(order)||closed.test(order.orderStatus))throw Error('当前订单不可维护邮轮名单或附加费');
    return order;
  }

  const key=line=>line.personId+'|'+line.addonId;

  function linesFor(order,guests,selected) {
    const saved=state(order),available=options(order),names=new Set(guests.filter(p=>p.name?.trim()).map(p=>p.id));
    const previous=new Map(saved.lines.map(line=>[key(line),line]));
    const existingRules=new Map(available.map(rule=>[rule.id,rule]));
    const result=[],seen=new Set();
    for(const request of selected){
      const id=key(request);
      if(seen.has(id))continue;
      seen.add(id);
      if(!names.has(request.personId))throw Error('请先填写参加附加服务游客的姓名');
      if(previous.has(id)){result.push({...previous.get(id)});continue;}
      const rule=existingRules.get(request.addonId);
      if(!rule)throw Error('所选附加费已变更，请刷新后核对');
      if(![rule.salePrice,rule.settlementPrice].every(price=>Number.isFinite(price)&&price>=0))throw Error('所选附加费尚未确定价格');
      result.push({personId:request.personId,addonId:rule.id,name:rule.name,
        salePrice:rule.salePrice,settlementPrice:rule.settlementPrice,note:rule.note||''});
    }
    for(const rule of available){
      if(rule.capacity==null)continue;
      const count=result.filter(line=>line.addonId===rule.id).length;
      const previousCount=saved.lines.filter(line=>line.addonId===rule.id).length;
      if(count<=previousCount)continue;
      const current=schedules().used(saved.scheduleId,rule.id,order.orderNo);
      if(current+count>rule.capacity)throw Error(rule.name+'当前仅余 '+Math.max(0,rule.capacity-current)+' 个名额');
    }
    return result;
  }

  function totals(order,lines=state(order).lines) {
    const single=(order.salesSnapshot?.priceGroups||[]).flatMap(group=>group.lines||[])
      .filter(line=>line.label==='单房差'||line.label==='单人附加费');
    return {
      sale:round(lines.reduce((total,line)=>total+Number(line.salePrice),0)),
      settlement:round(lines.reduce((total,line)=>total+Number(line.settlementPrice),0)),
      singleSale:round(single.reduce((total,line)=>total+Number(line.amount),0)),
      singleSettlement:round(single.reduce((total,line)=>total+Number(line.settlementPrice||0)*Number(line.quantity||1),0)),
      missingSingleSettlement:single.some(line=>line.settlementPrice==null)
    };
  }

  function settlement(order) {
    const details=order.cruiseBookingDetails,snapshot=details?.internalSettlement;
    const extras=totals(order),rooms=details?.rooms||[];
    const source=new Map((snapshot?.fares||[]).map(row=>[row.spec,row]));
    const addonsByPerson=new Map();
    for(const line of state(order).lines){
      addonsByPerson.set(line.personId,(addonsByPerson.get(line.personId)||0)+Number(line.settlementPrice));
    }
    const rebateGroups=new Map();
    const lines=[],missing=new Set();
    if(!rooms.length||!snapshot)missing.add('船票结算价');
    let fare=0,single=snapshot?0:extras.singleSettlement,personIndex=0;
    for(const item of rooms){
      if(!snapshot)break;
      const matched=source.get(item.spec),rule=matched?.rule,rates=rule?.rates;
      const policy=rule?.rebate;
      let rebate;
      if(policy?.rate>0&&root.CaesarCruiseInventory.settlementRebateBases[policy.basis]){
        const ruleKey=rule.id||item.spec;
        rebate=rebateGroups.get(ruleKey)||{...policy,eligible:0,request:rule.request||''};
        rebateGroups.set(ruleKey,rebate);
      }
      (item.rooms||[]).forEach((room,index)=>{
        const title=item.spec+' 第'+(index+1)+'间';
        const label=rule?root.CaesarCruiseInventory.ruleLabel(rule)+(matched.conflict?'（专价待核，按默认价）':''):'结算价待确认';
        for(const [i,guest] of (room.people||[]).entries()){
          const key=root.CaesarCruiseSalesRules.farePositionKey(guest,i,matched||{});
          const amount=rates?.[key]??null;
          const personId=order.orderNo+'-T'+(++personIndex);
          if(amount==null)missing.add('船票结算价');else fare+=amount;
          if(rebate)rebate.eligible+=(amount||0)+(rebate.basis==='all'?(addonsByPerson.get(personId)||0):0);
          lines.push({label:title+' · 第'+(i+1)+'人船票',amount,basis:label,request:rule?.request||''});
        }
        if(room.people?.length===1){
          const amount=rates?.singleSettlement??matched?.singleSettlement??null;
          if(amount==null)missing.add('单房差结算价');else single+=amount;
          if(rebate&&rebate.basis!=='fare')rebate.eligible+=amount||0;
          lines.push({label:title+' · 单房差',amount,basis:rates?label:'原单房差结算价',request:rates?rule.request:''});
        }
      });
    }
    if(!snapshot&&extras.missingSingleSettlement)missing.add('单房差结算价');
    const party=source.values().next().value?.party||order.businessOwnership?.store||order.store||'';
    const rebateDetails=[...rebateGroups.values()].map(row=>({...row,eligible:round(row.eligible),amount:missing.size?null:round(row.eligible*row.rate/100)}));
    const gross=missing.size?null:round(fare+single+extras.settlement);
    const rebate=missing.size?null:round(rebateDetails.reduce((sum,row)=>sum+row.amount,0));
    return {party,asOf:snapshot?.asOf||'',lines,fare:missing.has('船票结算价')?null:round(fare),
      single:missing.has('单房差结算价')?null:round(single),addons:extras.settlement,
      gross,rebate,rebateDetails,total:missing.size?null:round(gross-rebate),missing:[...missing],conflict:[...source.values()].some(row=>row.conflict)};
  }

  function updateOrder(order,lines,operator,reason) {
    const saved=state(order),M=orders(),current=totals(order),next=totals(order,lines);
    const delta=round(next.sale-current.sale),at=now();
    if(delta){
      const previous=M.financial(order),gross=round(M.num(order.amountValue??order.amount)+delta);
      const payable=round(previous.amount+delta),pending=round(Math.max(0,payable-previous.received));
      if(gross<0||payable<0)throw Error('调整后的订单应收金额不能为负数');
      Object.assign(order,{amount:M.money(gross),amountValue:gross,customerPayable:M.money(payable),
        pending:M.money(pending),paymentStatus:pending===0?'已收齐':previous.received?'部分收款':'未收款'});
      if(order.salesSnapshot)Object.assign(order.salesSnapshot,{total:gross,totalText:M.money(gross),customerPayable:payable});
    }
    order.cruiseRosterServices={...saved, lines, submittedAt:saved.submittedAt||(operator==='销售'?at:''),
      history:[...saved.history,{at,operator,reason,amount:delta}]};
  }

  function applyPeople(order,guests){
    const byId=new Map(guests.map(p=>[p.id,p]));
    const roomList=(order.cruiseBookingDetails?.rooms||[]).flatMap(row=>row.rooms||[]);
    const accepted=root.CaesarCruiseRooms?.read();
    let i=0;
    roomList.forEach((room,roomIndex)=>room.people.forEach((guest,personIndex)=>{
      const saved=byId.get(order.orderNo+'-T'+(++i));
      if(!saved)return;
      const {id,roomIndex:unusedRoom,personIndex:unusedSeat,...fields}=saved;
      Object.assign(guest,fields);
      const manifest=accepted?.people.find(p=>p.id==='P-'+order.orderNo+'-'+roomIndex+'-'+personIndex);
      if(manifest)Object.assign(manifest,fields);
    }));
    if(accepted?.groups.some(group=>group.order===order.orderNo))root.CaesarCruiseRooms.write(accepted);
    if(!roomList.length){
      order.cruiseOrderFlow=orders().flow(order);
      order.cruiseOrderFlow.people=guests.map(guest=>({...guest,adult:guest.kind!=='child',identity:guest.passport||guest.identity,ready:!!(guest.name&&guest.passport&&guest.birth&&guest.expiry)}));
    }
  }

  function submitRoster(number,passengers,selected){
    if(plannerPage())throw Error('名单附加服务请在销售订单的上名单入口登记');
    const order=openOrder(number),saved=state(order),existing=slots(order);
    const cutoff=schedule(order)?.documentsDeadline||'';
    const edits=new Map(passengers.map(person=>[person.id,person]));
    const guests=existing.map(person=>{
      const input=edits.get(person.id);
      if(!input)return person;
      if(cutoff&&now().slice(0,10)>cutoff&&input.visaType!=='自备签'&&
          (input.visaFile?.id!==person.visaFile?.id||('passportFile' in input&&input.passportFile?.id!==person.passportFile?.id)||(input.passport||'')!==(person.passport||''))){
        throw Error('资料截止日已过，仅自备签游客可继续提交证件资料');
      }
      return {...person,...input,name:String(input.name||'').trim()};
    });
    if(!guests.some(p=>p.name))throw Error('请至少填写一位出行人姓名');
    if(saved.lines.some(line=>!guests.some(guest=>guest.id===line.personId&&guest.name)))throw Error('请保留已登记附加服务游客的姓名');
    const lines=linesFor(order,guests,[...saved.lines,...selected]);
    const reason=!saved.submittedAt?'上名单并登记附加服务':lines.length>saved.lines.length?'补勾附加服务':'补充游客资料';
    updateOrder(order,lines,'销售',reason);
    applyPeople(order,guests);
    return orders().write(order);
  }

  function plannerPage(){
    return /\/tour\/schedule-orders-detail\.html$/.test(root.location?.pathname||'');
  }

  function modifyReceivables(number,selected,oneOff,reason){
    if(!plannerPage())throw Error('请在履约中心的订单应收办理附加费调整');
    const order=openOrder(number),saved=state(order),guests=slots(order);
    const note=String(reason||'').trim();
    if(!note)throw Error('请填写调整原因');
    const lines=linesFor(order,guests,selected);
    for(const selectedLine of selected){
      const price=selectedLine.salePrice,settlement=selectedLine.settlementPrice;
      const line=lines.find(item=>key(item)===key(selectedLine));
      if(!line||price==null||settlement==null)continue;
      if(![price,settlement].every(n=>String(n).trim()&&Number.isFinite(Number(n))&&Number(n)>=0)){
        throw Error('请同时填写有效的外卖价和结算价');
      }
      if(Number(price)!==line.salePrice||Number(settlement)!==line.settlementPrice){
        Object.assign(line,{salePrice:Number(price),settlementPrice:Number(settlement),adjustmentNote:note});
      }
    }
    if(oneOff?.name||oneOff?.salePrice||oneOff?.settlementPrice){
      const name=String(oneOff.name||'').trim();
      if(!name||!guests.some(guest=>guest.id===oneOff.personId&&guest.name?.trim()))throw Error('请选择实名游客并填写临时附加费名称');
      const values=[oneOff.salePrice,oneOff.settlementPrice];
      if(!values.every(n=>String(n).trim()&&Number.isFinite(Number(n))&&Number(n)>=0))throw Error('临时附加费须同时填写外卖价和结算价');
      lines.push({personId:oneOff.personId,addonId:'临时-'+Date.now()+'-'+saved.history.length,name,
        salePrice:Number(values[0]),settlementPrice:Number(values[1]),adjustmentNote:note});
    }
    updateOrder(order,lines,'计调',note);
    return orders().write(order);
  }

  root.CruiseOrderServices={slots,schedule,state,options,totals,settlement,submitRoster,plannerPage,modifyReceivables};
})(typeof window==='undefined'?globalThis:window);
