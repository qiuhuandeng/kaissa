(function(){
 'use strict';const R=window.CaesarCruiseSalesRules,M=window.CaesarCruiseRooms,e=R.escape,money=n=>'¥'+Number(n||0).toLocaleString('zh-CN');
 let mode='另收',planName='',expiry='',deposit=null,depositDate='',balanceDate='',supplyContext=null;
 function initRow(row){row.rooms=[{people:[{kind:'adult',age:35,basis:'position'},{kind:'adult',age:35,basis:'position'}]}];sync(row);return row;}
 function sync(row){if(!row.rooms)initRow(row);const size=Math.max(1,Math.trunc(Number(row.cabinCount)||1));while(row.rooms.length<size)row.rooms.push({people:[{kind:'adult',age:35,basis:'position'},{kind:'adult',age:35,basis:'position'}]});row.rooms.length=size;const people=row.rooms.flatMap(r=>r.people);row.adultOccupancy=people.filter(p=>p.kind==='adult').length;row.childNoBerth=people.filter(p=>p.kind==='child'&&p.basis==='childNoBerth').length;row.childOccupancy=people.length-row.adultOccupancy-row.childNoBerth;row.thirdFourth=0;row.portTax=people.length;row.cabinCount=size;}
 function context(name){if(name!==planName){planName=name;mode=R.plan(name).feeMode;}return R.plan(name);}
 function quoteRow(row,rates){sync(row);return row.rooms.map((room,i)=>Object.assign({title:row.spec+' · 第'+(i+1)+'间',meta:room.people.length+'人／1间'},R.quoteRoom(room,rates,mode)));}
 function importedRooms(){
  const state=M?.read(), voyage=supplyContext?.v?.id;
  return state&&voyage?{rooms:M.salesRooms(state,voyage),occupied:M.roomOccupants(state,voyage)}:{rooms:[],occupied:new Map()};
 }
 function picker(row,room,index,allRooms,available){
  if(!available.rooms.length)return '';
  const cabin=M.cabinCode(row.spec), selected=room.roomNo||'';
  const candidates=available.rooms.filter(option=>M.cabinCode(option.cabin)===cabin&&option.capacity>=room.people.length&&
   !available.occupied.has(option.no)&&!allRooms.some(other=>other!==room&&other.roomNo===option.no));
  const unavailable=selected&&!candidates.some(option=>option.no===selected)?'<option selected value="'+e(selected)+'">'+e(selected)+' · 请重选</option>':'';
  return '<label class="cruise-room-picker">船方房号<select class="form-control" data-cruise-room-picker data-cruise-row="'+e(row.id)+'" data-room="'+index+'">'+
   '<option value="">交计调安排</option>'+unavailable+candidates.map(option=>'<option value="'+e(option.no)+'"'+(option.no===selected?' selected':'')+'>'+e(option.no+(option.deck?' · '+option.deck+'层':'')+' · 最多'+option.capacity+'人')+'</option>').join('')+'</select>'+
   (!candidates.length&&!selected?'<span class="text-muted">当前舱型暂无合适房号</span>':'')+'</label>';
 }
 const roomPages=new WeakMap();
 function roomHtml(row,rates,allRows=[row]){
 const pageSize=10,pages=Math.ceil(row.rooms.length/pageSize),page=Math.min(roomPages.get(row)||0,pages-1),offset=page*pageSize;
 const pagesHtml=pages<=1?'':'<label>舱房明细　<select class="form-control" style="width:165px;display:inline-block" data-room-page="'+e(row.id)+'">'+Array.from({length:pages},(_,i)=>'<option value="'+i+'" '+(page===i?'selected':'')+'>第 '+(1+i*pageSize)+'–'+Math.min(row.rooms.length,(i+1)*pageSize)+' 间</option>').join('')+'</select>　共 '+row.rooms.length+' 间</label>';
 const available=importedRooms(),allRooms=allRows.flatMap(r=>r.rooms||[]);
 return '<tr class="cruise-room-expansion"><td colspan="5">'+pagesHtml+row.rooms.slice(offset,offset+pageSize).map((room,j)=>{const i=offset+j;return '<details class="cruise-room-details" open><summary>第'+(i+1)+'间 · '+room.people.length+'人 · '+money(R.quoteRoom(room,rates,mode).total)+'</summary>'+picker(row,room,i,allRooms,available)+'<div class="table-wrap"><table class="cruise-room-table"><thead><tr><th>同舱顺序</th><th>游客类型</th><th>'+ (rates.pricingVersion===2?'年龄（月）':'年龄（岁）') +'</th><th>船票计价</th><th>船票金额</th><th>操作</th></tr></thead><tbody>'+room.people.map((p,j)=>{
 const attrs=' data-cruise-row="'+e(row.id)+'" data-room="'+i+'" data-person="'+j+'"';
 const line=R.quoteRoom({people:room.people},rates,mode).lines[j];
 const modern=rates.pricingVersion===2;
 const ageField=modern?'ageMonths':'age',age=modern?(p.ageMonths??Number(p.age)*12):p.age;
 const tier=modern?(j<2?'成人价':('第'+(j+1)+'人'+(p.kind==='child'&&age>=Number(rates.childMinMonths??0)&&age<=Number(rates.childMaxMonths??40)?'儿童价':'成人价'))):'第'+(j+1)+'人价';
 const ageInput='<input class="form-control" aria-label="儿童年龄（'+(modern?'月':'岁')+'）" type="number" min="0" max="'+(modern?215:17)+'" value="'+age+'" data-cruise-person="'+ageField+'"'+attrs+'>';
 const cost=line.amount;
 return '<tr><td>第'+(j+1)+'人</td><td><select class="form-control" data-cruise-person="kind"'+attrs+'><option value="adult"'+(p.kind==='adult'?' selected':'')+'>成人</option><option value="child"'+(p.kind==='child'?' selected':'')+'>儿童</option></select></td><td>'+(p.kind==='child'?ageInput:'—')+'</td><td>'+(p.kind==='child'&&!modern?'<select class="form-control" data-cruise-person="basis"'+attrs+'><option value="position"'+(p.basis==='position'?' selected':'')+'>第'+(j+1)+'人价</option><option value="child"'+(p.basis==='child'?' selected':'')+'>儿童价</option><option value="childNoBerth"'+(p.basis==='childNoBerth'?' selected':'')+(rates.childNoBerth==null?' disabled':'')+'>儿童不占床价'+(rates.childNoBerth==null?'（未配置）':'')+'</option></select>':tier)+'</td><td>'+money(cost)+'</td><td><button class="table-link" type="button" data-cruise-remove-person'+attrs+(room.people.length===1?' disabled':'')+'>移除</button></td></tr>';
 }).join('')+'</tbody></table></div><div class="cruise-room-actions"><span class="text-muted">最多'+rates.maximum+'人，儿童计入入住人数</span><div><button class="table-link" type="button" data-cruise-add-person="adult" data-cruise-row="'+e(row.id)+'" data-room="'+i+'"'+(room.people.length>=rates.maximum?' disabled':'')+'>＋成人</button> <button class="table-link" type="button" data-cruise-add-person="child" data-cruise-row="'+e(row.id)+'" data-room="'+i+'"'+(room.people.length>=rates.maximum?' disabled':'')+'>＋儿童</button></div></div></details>'}).join('')+'</td></tr>';}
 function supply(c,rows=[]){
  if(supplyContext?.v?.id!==c.v?.id)for(const row of rows)for(const room of row.rooms||[])delete room.roomNo;
  supplyContext=c;
 }
 function deckPlan(){return window.CaesarCruiseResources?.shipById(supplyContext?.v?.ship)?.deckPlan;}
 async function openDeckPlan(){
  const plan=deckPlan();if(!plan)return;
  let dialog=document.getElementById('cruiseBookingDeck');
  if(!dialog){
   dialog=document.createElement('dialog');dialog.id='cruiseBookingDeck';dialog.className='cruise-booking-deck';dialog.setAttribute('aria-labelledby','cruiseDeckTitle');
   dialog.innerHTML='<header><h3 id="cruiseDeckTitle">甲板图</h3><form method="dialog"><button type="submit" class="btn btn-secondary">关闭</button></form></header><section data-deck-preview></section>';
   dialog.addEventListener('close',()=>{if(dialog.previewUrl)URL.revokeObjectURL(dialog.previewUrl);dialog.previewUrl='';});
   document.body.append(dialog);
  }
  const preview=dialog.querySelector('[data-deck-preview]'), request=Symbol();
  dialog.deckRequest=request;preview.textContent='正在读取甲板图';dialog.showModal();
  try{
   const file=await window.CaesarCruisePurchase.openAttachment(plan.id);
   if(!dialog.open||dialog.deckRequest!==request)return;
   if(!file)throw Error('无附件');
   const pdf=/\.pdf$/i.test(plan.name), url=URL.createObjectURL(pdf&&file.type!=='application/pdf'?new Blob([file],{type:'application/pdf'}):file);
   dialog.previewUrl=url;
   const media=document.createElement(pdf?'iframe':'img'), link=document.createElement('a');
   media.src=url;if(pdf)media.title='甲板图';else media.alt='甲板图';
   link.href=url;link.download=plan.name;link.textContent='下载 '+plan.name;
   preview.replaceChildren(media,link);
  }catch{if(dialog.deckRequest===request)preview.textContent='甲板图暂时无法读取';}
 }
 function header(name){
  const p=context(name), first=supplyContext&&window.CaesarCruiseSalesSupply.rates(supplyContext,supplyContext.stocks[0]?.code);
  if(first?.feeMode)mode=first.feeMode;
  const ready=importedRooms().rooms.length>0,plan=deckPlan();
  const status=ready?'<p class="cruise-booking-note">可按舱型选择房号，也可交计调安排。'+(plan?' <button type="button" class="table-link" data-cruise-deck>查看甲板图</button>':'')+'</p>':
   '<p class="cruise-booking-note">航次尚未导入房号，订单提交后由计调安排。</p>';
  return '<div class="cruise-booking-plan"><div><strong>'+e(p.name)+'</strong><p class="cruise-booking-note">'+e(p.shore)+' · '+e(p.attachment)+'</p>'+(first?'':'<p class="cruise-booking-note">当前为参考报价，售价待确认后方可保舱。</p>')+status+'</div></div>';
 }
 function change(event,rows){const t=event.target;
  if(t.hasAttribute('data-room-page')){
   const row=rows.find(r=>String(r.id)===t.dataset.roomPage);if(row)roomPages.set(row,+t.value);return true;
  }
  if(t.matches('[data-cruise-room-picker]')){const row=rows.find(r=>r.id===t.dataset.cruiseRow);const room=row.rooms[t.dataset.room];room.roomNo=t.value;return true;}
  if(t.matches('[data-cruise-person]')){const row=rows.find(r=>r.id===t.dataset.cruiseRow),p=row.rooms[t.dataset.room].people[t.dataset.person];p[t.dataset.cruisePerson]=/^age/.test(t.dataset.cruisePerson)?Number(t.value):t.value;if(t.dataset.cruisePerson==='kind'){p.basis='position';p.age=p.kind==='child'?8:35;p.ageMonths=p.kind==='child'?36:420;}sync(row);return true;}return false;}
 function click(event,rows){if(event.target.closest('[data-cruise-deck]')){void openDeckPlan();return false;}const t=event.target.closest('[data-cruise-add-person],[data-cruise-remove-person]');if(!t)return false;const row=rows.find(r=>r.id===t.dataset.cruiseRow),room=row.rooms[t.dataset.room];if(t.hasAttribute('data-cruise-remove-person')){if(room.people.length>1)room.people.splice(Number(t.dataset.person),1);}else room.people.push({kind:t.dataset.cruiseAddPerson,age:t.dataset.cruiseAddPerson==='child'?8:35,ageMonths:t.dataset.cruiseAddPerson==='child'?36:420,basis:'position'});sync(row);return true;}
 function dates(payable,process,travelDate){
  let box=document.getElementById('cruiseBookingDates');if(!box){document.getElementById('paymentPlan').closest('.form-grid').insertAdjacentHTML('beforeend','<div class="form-group-full cruise-booking-dates" id="cruiseBookingDates"></div>');box=document.getElementById('cruiseBookingDates');box.addEventListener('change',function(ev){const t=ev.target;if(t.id==='cruiseDeposit')deposit=Math.min(box._payable,Math.max(0,Number(t.value)));if(t.id==='cruiseLockExpiry')expiry=t.value;if(t.id==='cruiseDepositDate')depositDate=t.value;if(t.id==='cruiseBalanceDate')balanceDate=t.value;dates(box._payable,document.getElementById('orderProcessMode').value,box._travelDate);});}
  box._payable=payable;box._travelDate=travelDate;box.hidden=false;const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString();if(!expiry)expiry=iso(new Date(Date.now()+(supplyContext?.s.rules.minutes||30)*60000)).slice(0,16);if(!depositDate)depositDate=iso(new Date()).slice(0,10);if(!balanceDate){const parsed=new Date(travelDate),d=Number.isNaN(parsed.getTime())?new Date():parsed;d.setDate(d.getDate()-7);balanceDate=iso(d).slice(0,10);}
  const one=document.getElementById('paymentPlan').value==='一次性收全款',amount=one?payable:Math.min(payable,deposit==null?Math.round(payable*0.3):deposit);
  box.innerHTML='<div class="form-group-full cruise-booking-note">订金金额与到期日为本单演示约定，可按实际约定调整。</div><label>临时保舱到期<input id="cruiseLockExpiry" class="form-control" type="datetime-local" value="'+expiry+'"'+(['reserve','hold'].includes(process)?'':' disabled')+'></label><div class="cruise-booking-note">'+(['reserve','hold'].includes(process)?'本次临时保舱 '+(supplyContext?.s.rules.minutes||30)+'分钟，到期按原锁舱记录释放。':process==='draft'?'保存草稿不占用舱位或报名名额。':'提交待确认后即占用航次舱位和本产品报名名额。')+'</div><label>'+(one?'应收全款':'本次订金')+'<input id="cruiseDeposit" class="form-control" type="number" min="0" value="'+amount+'"'+(one?' readonly':'')+'></label><label>订金／全款到期<input id="cruiseDepositDate" class="form-control" type="date" value="'+depositDate+'"></label><div>待收尾款<strong id="cruiseBalance">'+money(payable-amount)+'</strong></div><label>尾款到期<input id="cruiseBalanceDate" class="form-control" type="date" value="'+balanceDate+'"'+(one?' disabled':'')+'></label>';
 }
 function issues(rows,ratesFor,process){if(process==='draft')return [];const issues=M&&supplyContext?.v?M.checkBookingRooms(M.read(),supplyContext.v.id,rows):[];if(process==='pending')return issues;rows.forEach(row=>{if(row.rooms.some(r=>r.people.some(p=>p.basis==='childNoBerth'&&ratesFor(row).pricingVersion!==2&&ratesFor(row).childNoBerth==null)))issues.push(row.spec+'未配置儿童不占床价');if(row.rooms.some(r=>r.people.length>ratesFor(row).maximum))issues.push(row.spec+'超过最大入住人数');});if(['hold','reserve'].includes(process)&&new Date(expiry)<=new Date())issues.push('保舱期限已过，请重新核对或提交待确认');return issues;}
 function internalSettlement(ownership,rateRows){
  const inventory=window.CaesarCruiseInventory;
  const state=inventory.read(),voyage=supplyContext?.v?.id,asOf=inventory.stamp().slice(0,10);
  return {asOf,store:ownership.store,channel:ownership.channel,fares:rateRows.map(({spec,rates})=>{
   const stock=state.stocks.find(item=>item.voyage===voyage&&item.code===M.cabinCode(spec));
   const match=inventory.settlementPolicy(stock,ownership,asOf);
   return {spec,rule:match.rule,party:match.party,conflict:match.conflict,childMinMonths:rates?.childMinMonths,
    childMaxMonths:rates?.childMaxMonths,singleSettlement:rates?.singleSettlement??null};
  })};
 }
 function snapshot(rows,guestName='',quotedRates,ownership){
  const rooms=R.clone(rows.map(r=>({spec:r.spec,rooms:r.rooms})));
  const firstAdult=rooms.flatMap(r=>r.rooms.flatMap(room=>room.people)).find(guest=>guest.kind==='adult');
  if(firstAdult&&guestName.trim())firstAdult.name=guestName.trim();
  const fares=supplyContext?rows.map(r=>({spec:r.spec,rates:quotedRates?quotedRates(r):window.CaesarCruiseSalesSupply.rates(supplyContext,r.spec)})):[];
  const supply=supplyContext?{voyage:supplyContext.v?.id,product:supplyContext.product,channel:supplyContext.channel,priceChannel:supplyContext.priceChannel,fares}:null;
  return {supply,...(ownership?{internalSettlement:internalSettlement(ownership,fares)}:{}),plan:R.plan(planName),rooms,services:[],lockExpiry:expiry,deposit:document.getElementById('cruiseDeposit')?.value,depositDate,balanceDate};
 }
 window.CaesarCruiseBooking={supply,initRow,sync,context,quoteRow,roomHtml,header,change,click,dates,issues,snapshot};
})();
