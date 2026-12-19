/* 从机位认领、来源名单和机票订单归集全团。票、款、调整和结算金额沿用原单。 */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-orders-model'),require('./air-business-model'),require('./air-funds-model'),require('./air-source-demand-model'),require('./air-customers-model'),require('./air-inventory-model'),require('./air-settlement-ledger'));
  else root.AirTeams=factory(root.AirOrders,root.AirBusiness,root.AirFunds,root.AirSourceDemand,root.AirCustomers,root.AirInventory,root.AirSettlementLedger);
})(globalThis,function(M,B,F,D,A,I,L){
 'use strict';
 const copy=M.copy,day=M.businessDay,add=I.addDays,stamp=()=>new Date().toLocaleString('zh-CN',{hour12:false});
 const id=prefix=>prefix+Date.now().toString().slice(-9)+Math.random().toString(36).slice(-4).toUpperCase();
 const valid=o=>!['已取消','已作废'].includes(o.state);
 const internal=o=>o.customerType==='内部';
 const no=o=>(internal(o)?o.group:o.externalGroup||o.group)?.trim();
 const key=o=>JSON.stringify([o.company,o.currency,internal(o)?'内部':o.customerId||o.customer||'客户待核-'+o.id,no(o)||'待核-'+o.id]);
 const sourceOf=(o,p)=>p.sourceOrder||o.sourceOrder||p.batch||'';
 const personKey=(o,p)=>JSON.stringify(internal(o)?[sourceOf(o,p),p.id]:[p.docType,p.docNo?.trim().toUpperCase()||p.id]);
 const legKey=l=>[l.date,l.flight,l.from,l.to,l.carrier].join('/');
 const first=dates=>dates.filter(Boolean).sort()[0];
 const check=(ok,text)=>{if(!ok)throw Error(text);};
 const orderSources=o=>[...new Set([o.sourceOrder,...(o.sourceOrders||[]),...o.people.map(p=>p.sourceOrder)].filter(Boolean))];
 const accepted=v=>({sourceVersion:v,currentVersion:v,claimed:v,accepted:v,pending:null});
 function examplePerson(n,prefix){
   const names=['周悦','吴明','余婷','陈佳','李晴','刘博','孙欣','赵桐','徐阳','杨涵'],family=['ZHOU','WU','YU','CHEN','LI','LIU','SUN','ZHAO','XU','YANG'];
   const i=n%10,j=Math.floor(n/10);
   return {...M.person(prefix+'-T'+(n+1),names[i]+(['','宇','宁','然'][j]??String(j))),english:family[i]+'/'+['YUE','MING','TING','JIA','QING','BO','XIN','TONG','YANG','HAN'][i]+(['','YU','NING','RAN'][j]||''),docNo:'E'+String(72100001+n),phone:'',expiry:add(day(),1500)};
 }
 function examples(data,clients){
   if(data.teamExampleVersion)return;
   data.teamExampleVersion=1;
   const requests=data.teamRequests||=[],date=add(day(),20);
   const g=M.teamSource.availableGroups()[0];
   if(g&&!requests.some(x=>x.group===g.id)&&!data.orders.some(o=>o.group===g.id)){
     const seat=M.seats.find(s=>s.id===g.seat);
     for(const s of M.teamSource.sales.filter(s=>s.group===g.id)){
       D.queue(data,{orderNo:s.id,group:g.id,productName:g.name,department:g.department,start:seat.date,end:seat.back,people:s.people,productType:'参团游',currency:'CNY'},'销售确认名单（演示）');
     }
     const demo=requests.find(r=>r.group===g.id);
     if(demo)demo.deadline=[add(day(),5),seat.date].sort()[0];
   }
   if(data.orders.some(o=>o.id==='HF-TM-030'))return;
   const o=M.blank(),source='KS-TM-030';
   Object.assign(o,{id:'HF-TM-030',type:'团队票',customerType:'内部',customer:'北京凯撒国际旅行社',department:'欧洲一部',productName:'巴黎深度游 · 上海联运',group:'EU'+date.replaceAll('-','')+'030',
     sourceOrder:source,sourceOrders:[source],source:'航司平台',account:'国航平台 P01',seatRequest:'30 席主段与 2 席联运（演示）',roster:accepted(2),
     fare:81000,tax:9000,cost:90000,sale:96000,terms:'账期',received:60000,paid:40000,priceBasis:'团队供票确认件（演示）',quoteUntil:date,
     supplierConfirmed:true,credit:{valid:true,until:date,used:0,limit:200000},state:'出票中',issueBy:add(day(),2)+'T18:00',
     people:Array.from({length:30},(_,i)=>({...examplePerson(i,source),sourceOrder:source,origin:i<28?'PEK':'SHA'}))});
   o.legs=[{...M.additionalLeg('L0'),from:'SHA',to:'PEK',flight:'CA1502',date:add(date,-1),people:o.people.slice(28).map(p=>p.id),carrier:o.carrier,supplier:o.supplier},M.leg('L1','PEK','CDG',date,'CA937')];
   M.syncTickets(o);
   o.tickets.forEach((t,i)=>{
     if(i!==1)Object.assign(t,{state:'已出票',ticket:String(9999100000000+i),pnr:'TM0030',airlineNo:'CA-TM-030'});
   });
   M.log(o,'主段已出 30 人，上海联运已出 1 人','ticket',{basis:'团队供票演示'});
   data.orders.push(o);
   requests.push({company:o.company,group:o.group,customerType:o.customerType,customer:o.customer,department:o.department,currency:o.currency,operator:o.operator,productName:o.productName,start:add(date,-1),end:date,
     sources:[{orderNo:source,people:copy(o.people),state:'已接收',version:2,basis:'联运名单（演示）',log:[{time:stamp(),action:'接收名单',version:2}]}]});
 }
 // 新外团名单只属于当前机票订单。历史团队已接收的名单仍可按原来源办理。
 function previewOrder(o,rows){
   check(o.type==='团队票'&&o.customerType!=='内部'&&!o.teamIntake&&['草稿','待确认'].includes(o.state),'请在可编辑的外部团队订单中导入');
   return importRows({legs:o.legs,sources:[{people:o.people}]},rows);
 }
 function appendOrder(o,rows,file,batchId='',exclude=false){
   const checked=previewOrder(o,rows);
   const batches=o.rosterBatches||=[];
   let batch=batches.find(b=>b.id===batchId);
   if(batchId)check(batch?.pending.length,'该批次已处理，请刷新名单');
   if(!batch){
     batch={id:id('MD'),file,accepted:0,excluded:0,pending:[]};
     batches.push(batch);
   }
   batch.pending=[];
   const added=[];
   for(const p of checked){
     if(p.reason){
       if(exclude&&p.reason==='证件重复')batch.excluded++;
       else batch.pending.push(p);
       continue;
     }
     const person={...p,id:batch.id+'-T'+(++batch.accepted),sourceName:file,batch:batch.id,
       origin:p.origin||o.legs[0]?.from||'',meal:p.meal||'普通餐',cabin:'经济舱'};
     added.push(person.id);
     o.people.push(person);
   }
   // 只扩充原来全员乘坐的主段，保留联运及手选范围。
   for(const l of o.legs)if(!l.additional&&l.peopleMode!=='selected'&&l.people.length)l.people.push(...added);
   return {batch,added:added.length};
 }
 function gaps(r,p){
   const f=I.flights.find(x=>x.id===r.route);
   return M.docGaps(p,r.legs?r:{legs:[{date:r.end||r.start,from:f?.from,to:f?.to}]});
 }
 function importRows(r,rows){
   check(!internal(r),'内部名单从销售单提交');
   const seen=new Set(r.sources.flatMap(s=>s.people.map(p=>p.docNo?.trim().toUpperCase()).filter(Boolean)));
   return rows.map((p,i)=>{
     const doc=p.docNo?.trim().toUpperCase();
     const reason=Object.values(p).some(v=>String(v).includes('[公式请转为值]'))?'公式请转为值':!p.name?.trim()?'姓名待补':!p.docType?.trim()?'证件类型待补':!doc?'证件号码待补':
       seen.has(doc)?'证件重复':gaps(r,{...p,docNo:doc})[0]||'';
     if(!reason)seen.add(doc);
     return {...p,sourceRow:p.sourceRow||i+1,docNo:doc||'',reason};
   });
 }
 function importList(r,rows,file,{receiver=r.operator,pending=''}={}){
   const previous=r.pendingImports?.find(x=>x.id===pending);
   if(pending)check(previous,'待修正名单已处理，请重新核对');
   const checked=importRows(r,rows),no=id('MD'),v=r.sources.length+1;
   const people=checked.filter(p=>!p.reason).map((p,i)=>({...p,id:no+'-T'+(i+1),batch:no,cabin:'经济舱',origin:p.origin||'PEK',meal:p.meal||'普通餐'}));
   const skipped=checked.filter(p=>p.reason),importId=pending||no;
   const direct=!!r.operator&&receiver===r.operator;
   if(people.length){
     const s={orderNo:no,people,version:v,state:'待票务接收',basis:file,receiver,importId,
       log:[{time:stamp(),action:'登记客户名单',basis:file,version:v,who:r.operator,peopleIds:people.map(p=>p.id)}]};
     if(direct)handoff(s,'接收名单',file,{who:receiver,batch:importId});
     r.sources.push(s);
   }
   r.pendingImports=(r.pendingImports||[]).filter(x=>x.id!==pending);
   if(skipped.length)r.pendingImports.push({id:importId,file,receiver,rows:copy(skipped)});
   return {accepted:people.length,skipped,no,importId,direct};
 }
 function skipDuplicates(r,pending){
   const batch=r.pendingImports?.find(x=>x.id===pending);
   check(batch,'请核对当前批次');
   const keep=importRows(r,batch.rows).filter(p=>p.reason!=='证件重复');
   check(keep.length<batch.rows.length,'该批次没有重复行');
   batch.rows=keep;
   if(!keep.length)r.pendingImports=r.pendingImports.filter(x=>x!==batch);
 }
 function reviseList(r,orderNo,rows){
   const s=r.sources.find(s=>s.orderNo===orderNo);
   check(s?.state==='已退回'&&!internal(r),'请核对已退回的客户名单');
   const verified=importRows({...r,sources:r.sources.filter(x=>x!==s)},rows);
   check(verified.length===s.people.length&&!verified.some(p=>p.reason),'请单独修正本批的异常资料');
   check(!D.sameRoster(s,{...s,people:verified}),'原名单没有变化，请核对退回原因');
   s.previous=copy(s.people);s.people=verified;
   handoff(s,'重新提交','修正退回资料',{who:r.operator});
 }
 function handoff(source,action,basis,{who,receiver,batch}={}){
   const states={'确认名单':['待计调核对','待票务接收'],'接收名单':['待票务接收','已接收'],'重新提交':['已退回','待计调核对']};
   const next=states[action];
   check(action==='退回'?['待计调核对','待票务接收'].includes(source.state):next&&source.state===next[0],'该版名单已经处理');
   if(action==='重新提交')source.version++;
   if(action==='确认名单'&&receiver)source.receiver=receiver;
   source.state=action==='退回'?'已退回':action==='重新提交'&&source.people.some(p=>p.batch)?'待票务接收':next[1];
   source.log.push({action,basis,time:stamp(),version:source.version,who:who||source.receiver||'本团经办',
     receiver:source.receiver,batch,peopleIds:source.people.map(p=>p.id)});
 }
 function separate(g,s){
   if(s.start&&s.start!==g.start||s.end&&s.end!==g.end)return '行程日期有差异';
   if(s.previous?.length)return '名单变更';
   if(s.log.some(x=>x.action==='退回'))return '曾退回';
   const docs=s.people.map(p=>p.docNo?.toUpperCase()).filter(Boolean);
   if(new Set(docs).size<docs.length||g.sources.some(x=>x!==s&&x.people.some(p=>p.docNo&&docs.includes(p.docNo.toUpperCase()))))return '证件重复';
   return s.people.some(p=>!p.name||gaps(g,p).length)?'证件资料待核':'';
 }
 // 一批只能处理同一团、同一阶段和同一接收人的来源。先逐笔核实版本，再一次保存。
 function handoffBatch(g,selected,action,options={}){
   check(selected.length&&new Set(selected.map(x=>x.orderNo)).size===selected.length,'请选择本次来源名单，不能重复选择');
   const sources=selected.map(ref=>{
     const s=g.sources.find(x=>x.orderNo===ref.orderNo);
     check(s&&ref.version===s.version&&ref.state===s.state&&ref.receiver===s.receiver,'来源版本或接收人已变化，请重新核对');
     check(selected.length===1||(!separate(g,s)&&s.state===selected[0].state&&(s.receiver||g.operator)===(selected[0].receiver||g.operator)&&
       ['确认名单','接收名单'].includes(action)),'请将不同阶段、接收人或异常名单分开核对');
     return s;
   });
   const batch=id('JJ'),copies=copy(sources);
   for(const s of copies)handoff(s,action,options.basis,{...options,batch});
   copies.forEach((s,i)=>Object.assign(sources[i],s));
   return batch;
 }
 function pendingList(r){return !!r.pendingImports?.length||!r.sources.length||r.sources.some(s=>s.state!=='已接收');}
 // 一张认领记录只计算引用了它的有效订单。未提交草稿不占位，往返按旅客只计一席。
 function usage(orders,a){
   const used=new Set(),issued=new Set();
   for(const o of orders.filter(x=>x.teamIntake?.allocation===a.id&&valid(x)&&x.state!=='草稿')){
     for(const p of o.people){
       const ts=o.tickets.filter(t=>t.personId===p.id&&o.legs.some(l=>l.id===t.legId&&!l.additional));
       if(!ts.length)continue;
       used.add(personKey(o,p));if(ts.every(t=>t.state==='已出票'))issued.add(personKey(o,p));
     }
   }
   return {occupied:used.size,issued:issued.size};
 }
 function syncSeats(orders,records){
   let changed=false;
   for(const r of records)for(const a of r.allocations.filter(a=>a.claim)){
     if(!orders.some(o=>o.teamIntake?.allocation===a.id))continue;
     const used=usage(orders,a);
     if(used.occupied!==a.occupied||used.issued!==a.issued){Object.assign(a,used);changed=true;}
   }
   return changed;
 }
 function checkSeats(o,orders,records){
   if(!o.teamIntake&&(!no(o)||!o.customer))return;
   const quota=M.teamSource.quota(o,orders);
   if(quota&&o.seat===quota.id&&!o.teamIntake?.allocation&&o.people.length>quota.available)throw Error('本团可用机位不足，请核对已占用席位');
   if(o.requestedSale&&!o.people.length)throw Error('这笔销售订单的旅客已全部建单，请查看原单');
   const a=o.teamIntake?.allocation;
   const other=orders.filter(x=>x.id!==o.id&&x.type==='团队票'&&valid(x)&&(internal(o)?internal(x)&&x.company===o.company&&x.group===o.group:key(x)===key(o)));
   for(const p of o.people){
     const own=o.legs.filter(l=>M.legHasPerson(l,p.id));
     if(o.teamIntake)check(own.length,p.name+'尚未分配行程');
     const conflict=other.find(x=>x.people.some(y=>personKey(x,y)===personKey(o,p)&&x.legs.some(l=>M.legHasPerson(l,y.id)&&own.some(b=>M.teamSource.sameFlight(b,l)))));
     if(conflict)throw Error(p.name+'相同行程已在其他机票订单中 · '+conflict.id+'（'+conflict.state+'）');
   }
   if(!a)return;
   const r=records.find(x=>x.id===o.teamIntake.record),row=r?.allocations.find(x=>x.id===a);
   check(o.legs.some(l=>!l.additional&&M.seatForLeg(o,l))&&r?.supplier===o.supplier,'原机位航班或供应商不符，请核对认领批次');
   check(row&&row.name===o.group&&r.status==='执行中'&&!I.ended(r)&&row.qty>=usage(orders.filter(x=>x.id!==o.id),row).occupied+o.people.length,'本团认领数量或可用机位已变化，请重新核对');
 }
 function list(data,inventory=[],db={orders:[],changes:[],settlements:[]},funds,close={}){
   const all=new Map();
   function entry(obj){
     const k=key(obj);
     if(!all.has(k))all.set(k,{key:k,no:no(obj),internal:internal(obj),customer:obj.customer,customerId:obj.customerId,customerType:obj.customerType,currency:obj.currency,
       company:obj.company,department:obj.department,operator:obj.operator,productName:obj.productName,orders:[],claims:[],requests:[],history:[],people:new Map()});
     return all.get(k);
   }
   for(const r of data.teamRequests||[]){
     if(r.sources?.length||r.pendingImports?.some(b=>b.rows.length)||data.teamHistory?.some(x=>x.from===key(r)))entry(r).requests.push(r);
   }
   for(const r of inventory){
     for(const a of r.allocations.filter(a=>a.claim&&a.qty)){
       const g=entry({company:r.company,currency:r.currency,group:a.name,department:a.claim.department,customer:'北京凯撒国际旅行社',customerType:'内部',operator:'孙丽',productName:I.products.find(x=>x.id===a.product)?.name});
       g.claims.push({r,a});
     }
   }
   const orders=data.orders.filter(o=>o.type==='团队票'&&o.company===M.company);
   // 财务原有历史团只读引用，避免为查询复制机票订单或生成收款。
   for(const o of db.orders)if(o.type==='团队票'&&o.company===M.company&&(o.group||o.externalGroup)&&!orders.some(x=>x.id===o.id))orders.push({...o,archive:true,legs:o.legs.map(l=>({people:[],...l}))});
   if(funds)F.syncOrders(funds,orders,db);
   for(const o of orders)entry(o).orders.push(o);
   for(const item of data.teamHistory||[]){
     if(!all.has(item.from)&&item.orderId&&all.has(item.to)){
       const current=all.get(item.to);
       entry({...current,customerType:current.customerType,group:current.internal?item.oldNo:'',externalGroup:current.internal?'':item.oldNo});
     }
     for(const k of new Set([item.from,item.to]))all.get(k)?.history.push(item);
   }
   for(const g of all.values())summarize(g,data,db,funds,close);
   return [...all.values()].sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999')||String(a.no).localeCompare(String(b.no)));
 }
 function summarize(g,data,db,funds,close){
   const requests=g.requests,orders=g.orders.filter(valid),sources=requests.flatMap(x=>x.sources);
   const dates=orders.flatMap(o=>o.legs.map(l=>l.date)),req=requests[0],seat=g.claims[0]?.r;
   g.sources=sources;g.pendingImports=requests.flatMap(x=>x.pendingImports||[]);g.route=req?.route||seat?.out||M.seats.find(s=>s.id===M.teamSource.groups.find(x=>x.id===g.no)?.seat)?.flight;g.start=req?.start||seat?.date||first(dates);g.end=req?.end||seat?.returnDate||dates.sort().at(-1);
   g.claimed=g.claims.reduce((n,x)=>n+x.a.qty,0);
   g.occupied=g.claims.reduce((n,x)=>n+x.a.occupied,0);
   g.room=g.claims.reduce((n,{r,a})=>n+(r.status==='执行中'&&!I.ended(r)?Math.max(0,a.qty-a.occupied):0),0);
   g.quota=g.internal&&!g.claims.length?M.teamSource.quota({...g,group:g.no},orders):null;
   g.operator||=orders[0]?.operator||'待分配';
   g.productName||=M.teamSource.groups.find(x=>x.id===g.no)?.name||orders[0]?.productName||'团队供票';
   g.settlements=db.settlements.filter(s=>s.state!=='已作废'&&s.lines.some(l=>g.orders.some(o=>o.id===l.orderId)));
   g.changes=db.changes.filter(c=>g.orders.some(o=>o.id===c.orderId));
   g.unsubmitted=orders.some(o=>o.state==='已出票'&&!g.settlements.some(s=>s.lines.some(l=>l.orderId===o.id)));
   g.repairs=orders.filter(o=>['草稿','待确认'].includes(o.state)).flatMap(o=>(o.rosterBatches||[]).filter(b=>b.pending.length).map(b=>({o,b})));
   g.newRoster=!!g.repairs.length||!!g.pendingImports.length||sources.some(s=>s.state!=='已接收')||orders.some(o=>D.active(o)||o.roster&&(o.roster.pending||o.roster.accepted!==o.roster.sourceVersion));
   function person(o,p){
     const k=personKey(o,p);
     if(!g.people.has(k))g.people.set(k,{key:k,p,source:sourceOf(o,p),legs:[],orders:[]});
     return g.people.get(k);
   }
   for(const s of sources)for(const p of s.people)person({...req,sourceOrder:s.orderNo},p);
   for(const o of orders){
     const pending=D.active(o);
     if(pending?.created&&!o.people.length)for(const p of pending.source.people.filter(p=>pending.request.peopleIds.includes(p.id)))person(o,p);
     for(const original of o.people){
       const p=B.currentPerson(db,o,original),row=person(o,p);row.p=p;row.orders.push(o.id);
       for(const l of o.legs.filter(l=>M.legHasPerson(l,p.id))){
         const old=o.tickets.find(t=>t.personId===p.id&&t.legId===l.id);
         const t=old?B.currentTicket(db,o,old):{state:'未出票'};
         const leg={...l,date:t.changedDate||l.date,flight:t.changedFlight||l.flight,from:t.changedFrom||l.from,to:t.changedTo||l.to,carrier:l.carrier||o.carrier||o.supplier};
         const draft=o.state==='草稿',index=row.legs.findIndex(x=>M.teamSource.sameFlight(x.leg,leg)&&(x.draft||draft));
         if(index!==-1){
           if(draft)continue;
           row.legs.splice(index,1);
         }
         row.legs.push({leg,t,old,draft,order:o.id,retired:['已退票','已废票','已作废'].includes(t.state),issued:t.state==='已出票'&&!!t.ticket});
       }
     }
     for(const x of B.additionRecords(db,o).filter(x=>x.state==='成功')){
       const row=person(o,x.person);row.orders.push(o.id);row.legs.push({leg:{...x.leg,carrier:x.leg.carrier||o.carrier},t:x,order:o.id,issued:!!x.ticket});
     }
   }
   g.roster=[...g.people.values()];
   // 仅按已明确的本团往返计划补段，单程委托不推断回程。
   const plan=g.quota;
   if(plan&&sources.length){
     const legs=[M.leg('L1',plan.from,plan.to,plan.date,plan.flight),M.leg('L2',plan.to,plan.from,plan.back,plan.backFlight)];
     const scope={company:g.company,group:g.no,legs};
     for(const s of sources){
       for(const item of M.teamSource.coverage(scope,{id:s.orderNo,people:s.people},orders)){
         const x=g.people.get(personKey({customerType:'内部',sourceOrder:s.orderNo},item.p));
         if(x&&item.booked.length&&item.remaining.length)x.toArrange=item.remaining;
       }
     }
   }
   for(const x of g.roster){
     const active=x.legs.filter(y=>!y.retired);
     x.complete=!x.toArrange&&active.length>0&&active.every(y=>y.issued);
     x.missing=active.filter(y=>!y.issued&&!y.draft);
     x.legs.sort((a,b)=>a.leg.date.localeCompare(b.leg.date));
   }
   g.unassigned=g.roster.filter(x=>!x.legs.length||x.toArrange).length;
   g.planned=g.roster.reduce((n,x)=>n+x.legs.filter(y=>y.draft).length,0);
   g.issued=g.roster.filter(x=>x.complete).length;g.missing=g.roster.reduce((s,x)=>s+x.missing.length,0);
   g.waiting=g.roster.some(p=>p.legs.some(x=>x.t.state==='结果待查'));
   const remaining=g.roster.filter(p=>!p.orders.length||p.legs.some(y=>!y.retired));
   if(!g.roster.length&&!g.orders.length&&!g.claims.length&&g.history.length)g.status='已转出';
   else if(!g.no||!g.internal&&!g.customer)g.status='待核归属';
   else if(!orders.length&&g.orders.length&&!requests.length)g.status='已取消';
   else if(g.newRoster)g.status='待核名单';
   else if(!orders.length)g.status='待建单';
   else if(orders.every(o=>o.state==='草稿'))g.status='草稿';
   else if(!remaining.length&&g.roster.length)g.status=g.roster.every(p=>p.legs.every(l=>l.t.state==='已废票'))?'已废票':'已退票';
   else if(g.issued&&g.issued===remaining.length)g.status='全程已出';
   else if(g.issued||g.roster.some(p=>p.legs.some(x=>x.issued)))g.status='出票中';
   else g.status=orders.some(o=>o.state==='草稿'||o.state==='待确认')?'待确认':'待出票';
   const datesDue=g.claims.flatMap(({r})=>[...(g.newRoster||!g.roster.length?[['交名单',r.rosterDue]]:[]),['出票',r.issueDue]]);
   const due=[...datesDue,...requests.filter(pendingList).map(x=>['交名单',x.deadline]),...orders.map(o=>['出票',o.issueBy])].filter(x=>x[1]).sort((a,b)=>a[1].localeCompare(b[1]));
   if(!['全程已出','已取消','已退票','已废票'].includes(g.status)&&due.length)[g.dueType,g.deadline]=due[0];
   g.deadlineConflict=!!(g.start&&g.deadline&&g.deadline.slice(0,10)>g.start);
   g.drafts=g.orders.filter(o=>o.state==='草稿');
   g.lines=g.orders.filter(o=>o.state!=='草稿').map(o=>{
     const line=B.lineFrom(db,o.archive?o:M.withDailyCosts(data,o));
     const f=funds?.orders.find(x=>x.id===o.id);
     if(f&&L)Object.assign(line,L.payment({db,funds},o));
     else if(f)line.received=F.received(funds,f);
     const sourceIds=(close.sources||[]).filter(s=>s.order===o.id||s.orderId===o.id).map(s=>s.id);
     return {...line,o,invoices:(close.invoices||[]).filter(i=>i.items.some(x=>sourceIds.includes(x.source))),vouchers:(close.vouchers||[]).filter(v=>v.preparation&&v.orderIds?.includes(o.id))};
   });
   g.total=g.lines.length?B.total(g.lines):{sale:null,cost:null,received:null,paid:null,profit:null};
   g.receivable=g.total.sale==null||g.total.received==null?null:B.round(g.total.sale-g.total.received);
   g.payable=g.total.cost==null||g.total.paid==null?null:B.round(g.total.cost-g.total.paid);
 }

 function claimLists(g){
   const {a,r}=g.claims[0];
   const base={group:g.no,department:g.department,currency:g.currency,productName:g.productName,start:r.date,end:r.returnDate,productType:'参团游'};
   const sales=M.teamSource.sales.filter(s=>s.group===g.no);
   if(sales.length)return sales.map(s=>({...base,orderNo:s.id,people:copy(s.people)}));
   // 已认领机位的原型演示来源。真实交接由销售单提交，认领本身不产生任何旅客。
   const orderNo='KS-'+a.name;
   return [{...base,orderNo,demo:true,people:Array.from({length:a.qty},(_,i)=>({...examplePerson(i,orderNo),origin:I.flights.find(f=>f.id===r.out)?.from||'PEK'}))}];
 }
 function receiveClaim(data,g){
   check(g.internal&&!g.sources.length&&!g.orders.length&&g.claims.length,'请核对本团机位认领及已提交名单');
   for(const s of claimLists(g))D.queue(data,s,s.demo?'团期销售名单（演示）':'引用团期销售名单');
 }
 // 从机票订单按团建新单时，沿用本团已经交接并且证件资料一致的来源名单。
 function receivedRoster(o,data){
   if(!internal(o)||!o.group||!o.people.length||o.teamIntake||o.roster?.pending)return null;
   const request=(data.teamRequests||[]).find(r=>r.company===o.company&&r.customer===o.customer&&r.group===o.group&&r.currency===o.currency);
   if(!request)return null;
   const versions=[];
   for(const p of o.people){
     const source=request.sources.find(s=>s.orderNo===sourceOf(o,p));
     if(!source||source.state!=='已接收')return null;
     const from=source.people.find(y=>y.id===p.id);
     if(!from||Object.keys(M.identityFields).some(k=>(from[k]||'')!==(p[k]||'')))return null;
     versions.push(source.version);
   }
   return accepted(Math.max(...versions));
 }
 function available(g){
   return g.roster.filter(x=>(!x.orders.length||x.toArrange)&&g.sources.some(s=>s.orderNo===x.source&&s.state==='已接收'));
 }
 function draft(g,selected,allocation,clients){
   const rows=available(g).filter(x=>selected.includes(x.key));
   check(g.no&&rows.length&&rows.length===selected.length,'请选择已接收且尚未建单的旅客');
   const binding=g.claims.find(x=>x.a.id===allocation);
   const reserved=g.quota&&allocation===g.quota.id?g.quota:null;
   if(reserved)check(reserved.available>=rows.length,'本团已分配机位不足');
   else if(allocation)check(binding&&binding.r.status==='执行中'&&!I.ended(binding.r)&&binding.a.qty-binding.a.occupied>=rows.length,'本批可用认领数量不足');
   const request=g.requests[0],r=binding?.r,a=binding?.a;
   const group=M.teamSource.groups.find(x=>x.id===g.no),plan=M.seats.find(x=>x.id===group?.seat);
   const out=I.flights.find(x=>x.id===(r?.out||reserved?.flight||request?.route||plan?.flight||'CA931'));
   check(out,'请核对出发航班');
   const flight=out.id,backFlight=r?.back||reserved?.backFlight||request?.returnFlight||plan?.backFlight;
   const date=r?.date||reserved?.date||g.start,back=r?.returnDate||reserved?.back||g.end;
   const n=rows.length,sources=[...new Set(rows.map(x=>x.source))];
   const supplier=r?.supplier||out.airline,cost=(r?.price||3000)*n;
   const o=Object.assign(M.blank(),{company:g.company,currency:g.currency,type:'团队票',teamSourceMode:g.internal?'按团期':'外部委托',group:g.internal?g.no:'',externalGroup:g.internal?'':g.no,
     customerType:g.customerType,customer:g.customer,operator:g.operator,department:g.department||'',productName:g.productName,
     source:'航司平台',supplier,carrier:out.airline,account:supplier==='中国国际航空'?'国航平台 P01':'',terms:'账期',sourceOrder:g.internal&&sources.length===1?sources[0]:'',sourceOrders:g.internal?sources:[],
     people:rows.map(x=>({cabin:'经济舱',meal:'普通餐',origin:out.from,...copy(x.p),...(g.internal?{sourceOrder:x.source}:{})})),
     legs:[M.leg('L1',out.from,out.to,date,flight)],seat:r?.id||reserved?.id||'',seatRequest:r||reserved?'':flight+' · '+date+' · '+n+'人',
     roster:accepted(Math.max(...g.sources.filter(s=>sources.includes(s.orderNo)).map(s=>s.version))),
     priceBasis:'团队委托报价（演示）',quoteUntil:date,issueBy:r?.issueDue||date+'T12:00',fare:cost*0.9,tax:cost*0.1,cost,sale:cost+200*n,
     credit:{valid:true,until:date,limit:200000,used:0}});
   if(backFlight&&back)o.legs.push(M.leg('L2',out.to,out.from,back,backFlight));
   for(const l of o.legs){
     const ids=rows.filter(x=>!x.toArrange||x.toArrange.some(m=>M.teamSource.sameFlight(l,m))).map(x=>x.p.id);
     if(ids.length<rows.length){l.peopleMode='selected';l.people=ids;}
   }
   o.legs=o.legs.filter(l=>l.peopleMode!=='selected'||l.people.length);
   if(!g.internal){
     const c=clients.find(x=>x.id===g.customerId);
     check(c,'请先核对客户条款');A.bind(o,c);o.credit=copy(o.clientTerms);
   }
   o.teamIntake={company:g.company,currency:g.currency,customer:g.customer,customerId:o.customerId,group:o.group,externalGroup:o.externalGroup,
     ids:o.people.map(p=>p.id),sources,versions:g.sources.filter(s=>sources.includes(s.orderNo)).map(s=>({
       orderNo:s.orderNo,version:s.version,peopleIds:rows.filter(x=>x.source===s.orderNo).map(x=>x.p.id)
     })),record:r?.id,allocation:a?.id,count:a?.qty,
     seat:r?{id:r.id,from:out.from,to:out.to,date,flight,back,backFlight,supplier}:reserved?copy(reserved):null};
   M.syncTickets(o);return o;
 }
 // 同一行程中的多家承运人各取自己的航段，名单上的始发地仍按旅客全程确定。
 function files(g,versions={},config){
   const parts=new Map();
   for(const row of g.roster){
     const itinerary=row.legs.filter(x=>!x.retired);
     const origin=row.p.origin||itinerary[0]?.leg.from;
     for(const carrier of new Set(itinerary.map(x=>x.leg.carrier))){
       const path=JSON.stringify([carrier,origin,itinerary.map(x=>legKey(x.leg))]);
       const subset=itinerary.filter(x=>x.leg.carrier===carrier);
       if(!parts.has(path)){
         const legs=subset.map(({leg},i)=>({...leg,id:'L'+(i+1),people:[],peopleMode:'all'}));
         parts.set(path,{...M.blank(),carrier,legs,route:itinerary.map(x=>x.leg.flight).join(' / ')});
       }
       const o=parts.get(path),p={...row.p,origin};
       o.people.push(p);
       subset.forEach((x,i)=>o.tickets.push({...x.t,personId:p.id,legId:o.legs[i].id}));
     }
   }
   return [...parts.values()].flatMap(o=>{
     const v=versions[o.carrier]||config?.templates.find(x=>x.carrier===o.carrier&&x.state!=='停用')?.version||'2026.1';
     return M.templateGroups(o,o.carrier,v,config).map(file=>({...file,route:o.route,origin:o.people[0].origin}));
   });
 }
 function move(data,g,inventory,newNo,reason,orderId=''){
   newNo=newNo.trim();
   const dest={...g,group:g.internal?newNo:'',externalGroup:g.internal?'':newNo};
   const to=key(dest),transfer=!!orderId;
   check(g.no&&newNo&&newNo!==g.no&&reason.trim(),'请核对新团号和变更依据');
   check(!g.orders.some(o=>o.archive),'历史结算请从原单办理变更');
   const affected=g.orders.filter(o=>!transfer||o.id===orderId);
   check(affected.every(o=>!D.active(o)),'请先办完在途需求');
   const requests=data.teamRequests||=[];
   check(!g.orders.some(o=>o.id&&!data.orders.some(x=>x.id===o.id&&key(x)===g.key)),'团号或订单已变化，请刷新后再办理');
   let target=requests.find(r=>key(r)===to);
   const sales=affected.flatMap(orderSources);
   if(transfer){
     const o=affected[0];
     check(o&&['草稿','待确认'].includes(o.state)&&!o.received&&!o.paid&&o.tickets.every(t=>t.state==='未出票')&&!g.settlements.length,'已出票或已有收付、结算的订单须从原单办理变更');
     check(!g.orders.some(x=>x!==o&&orderSources(x).some(s=>sales.includes(s))),'该销售单已拆单，请先在来源核对转团范围');
     check(!target||target.customer===g.customer,'结算客户不符');
     const overlaps=p=>p.docNo&&o.people.some(y=>y.docNo?.trim().toUpperCase()===p.docNo.trim().toUpperCase());
     check(!data.orders.some(x=>key(x)===to&&valid(x)&&x.people.some(overlaps)),'转入团已有同一旅客');
     check(!target?.sources.some(s=>s.people.some(overlaps)),'转入团已有同一旅客');
     if(o.teamIntake||g.internal){
       const source=g.requests[0];
       check(source&&o.teamIntake,'请从来源单核实本次转团');
       const batches=source.sources.filter(s=>o.teamIntake.sources.includes(s.orderNo));
       check(batches.length&&batches.every(s=>s.people.every(p=>o.people.some(x=>x.id===p.id))),'同批名单尚有其他旅客，请核对整批转团');
       if(!target){target={...copy(source),group:dest.group,externalGroup:dest.externalGroup,sources:[],pendingImports:[]};requests.push(target);}
       if(g.internal)for(const s of batches)s.group=newNo;
       target.sources.push(...batches);
       source.sources=source.sources.filter(s=>!batches.includes(s));
       const claim=g.claims.find(x=>x.a.id===o.teamIntake.allocation);
       Object.assign(o.teamIntake,{record:'',allocation:'',seat:null});
       if(claim)Object.assign(claim.a,usage(data.orders,claim.a));
     }
     o.seat='';o.seatRequest='转团重新确认机位 '+newNo;o.supplierConfirmed=false;o.state='草稿';
   }else{
     check(!target&&!data.orders.some(o=>key(o)===to)&&(!g.internal||!inventory.some(r=>r.allocations.some(a=>a.claim&&a.name===newNo))),'目标团号已存在，请核对是否转团');
     for(const r of g.requests){r.group=dest.group;r.externalGroup=dest.externalGroup;for(const s of r.sources)if(g.internal)s.group=newNo;}
     for(const {a} of g.claims)a.name=newNo;
   }
   const item={from:g.key,to,oldNo:g.no,newNo,reason,orderId,time:stamp(),action:transfer?'转团':'改号'};
   for(const o of affected){
     o.group=dest.group;o.externalGroup=dest.externalGroup;
     if(o.teamIntake)Object.assign(o.teamIntake,{group:o.group,externalGroup:o.externalGroup});
     (o.previousGroups||=[]).push(g.no);
     M.log(o,item.action+' '+g.no+' → '+newNo,'superadmin',{basis:reason});
   }
   (data.teamHistory||=[]).push(item);return item;
 }
 return {key,no,orderSources,examples,examplePerson,previewOrder,appendOrder,importRows,importList,skipDuplicates,reviseList,handoff,handoffBatch,separate,pendingList,usage,syncSeats,checkSeats,list,claimLists,receiveClaim,receivedRoster,available,draft,files,move};
});

