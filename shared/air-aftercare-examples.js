/* 与原团分开的退改示例。进入订单、退改或结算时共用同一组原票和原款。 */
(function(){
 const M=window.AirOrders,B=window.AirBusiness,F=window.AirFunds;
 if(!M||!B||!F)return;
 window.AirAftercareExamples=populate;
 if(document.currentScript?.hasAttribute('data-read-only'))return;
 const data=M.load(),db=B.load(),f=F.load();
 if(populate(data,db,f)){F.save(f);M.save(data);B.save(db);}
 function populate(data,db,f){
 if(data.aftercareDemo&&db.aftercareDemo&&f.aftercareDemo)return;
 const today=M.businessDay(),role='superadmin';
 const day=new Date(Date.parse(today)+30*86400000).toISOString().slice(0,10);
 function make(id,n,sale,cost,issued=true){
   const team=n>1,inside=id==='HF12-T30',group=inside?'EU-HF12-030':'';
   const existing=data.orders.find(o=>o.id===id);
   if(existing){B.ensureOrder(db,existing);return existing;}
   const people=Array.from({length:n},(_,i)=>({...M.person('HF12P'+(i+1),['周佳','陈欣','李梅','赵阳','林娜'][i]||'团员'+(i+1)),
     docNo:'E12'+String(i+1).padStart(6,'0'),origin:'PEK',sourceOrder:inside?'KS-HF12-030':''}));
   const o={...M.blank(),id,customer:inside?'北京凯撒国际旅行社':team?'海风同业旅行社（演示）':'周佳',supplier:'中国国际航空',
     type:team?'团队票':'BSP散票',source:'BSP',account:'BSP结算账户',customerType:inside?'内部':team?'同行':'散客',currency:'CNY',
     group,externalGroup:team&&!inside?'WT-HF12-03':'',department:inside?'欧洲产品部':'票务部',
     sourceOrder:inside?'KS-HF12-030':'',sourceOrders:inside?['KS-HF12-030']:[],
     state:issued?'已出票':'待出票',productName:inside?'巴黎团队供票（结后变更演示）':team?'同行三人往返（演示）':'北京至巴黎（当日出票演示）',
     people,legs:[M.leg('L1','PEK','CDG',day,'CA937')],tradeDate:today,terms:team?'账期':'现结',
     sale,cost,service:0,fare:cost,tax:0,received:inside?sale:0,paid:issued?cost:0,priceBasis:'供票报价 '+id,
     costConfirmed:true,supplierConfirmed:true,costBasis:'航司确认单 '+id,roster:{sourceVersion:1,claimed:1,accepted:1,pending:null}};
   if(!issued)o.legs.push(M.leg('L2','CDG','PEK',new Date(Date.parse(day)+7*86400000).toISOString().slice(0,10),'CA938'));
   M.syncTickets(o);
   if(issued)o.tickets.forEach((t,i)=>Object.assign(t,{state:'已出票',issuedDate:today,ticket:'9991216'+String((inside?100:200)+i).padStart(6,'0'),pnr:'HF12CA',airlineNo:'CA-'+id,
     sale:sale/n,cost:inside?(i===29?2666.57:2666.67):cost}));
   M.log(o,issued?'航司已出票（演示）':'出票前分团名单已确认（演示）',role);
   data.orders.push(o);B.ensureOrder(db,o);return o;
 }
 const team=make('HF12-T30',30,81000,80000);
 if(!db.aftercareDemo&&!B.originals(db,team).length){
   const s=B.createSettlement(db,[team.id],role);
   s.id='HFJS12-T30';
   B.submitSettlement(db,s,role);
   for(let i=0;i<2;i++)B.review(db,'settlement',s.id,'通过','原供票及名单已核（演示）',role);
   if(!s.sentVersion)B.dispatch(db,s,{group:s.group,receiver:s.receiver,currency:s.currency,amount:81000,result:'已送达',note:'原供票已送达（演示）'},role);
   db.settlements.push(db.settlements.shift());
 }
 const single=make('HF12-V01',1,1800,1600);
 make('HF12-P03',3,9000,8400,false);
 if(!f.receipts.some(x=>x.id==='HFSK12-01')){
   const base={company:single.company,customer:single.customer,currency:single.currency,amount:1800,history:[]};
   f.receipts.push({...base,id:'HFSK12-01',payer:single.customer,accountId:'AF-CNY-01',date:today,ref:'BANK-HF12-V01',proof:'原票预收回单（演示）',state:'已到账'});
   f.claims.push({...base,id:'HFRK12-01',receipt:'HFSK12-01',state:'已确认',lines:[{orderId:single.id,group:'',amount:1800}]});
 }
 data.aftercareDemo=db.aftercareDemo=f.aftercareDemo=1;
 F.syncOrders(f,[single,team],db);
 return true;
 }
})();
