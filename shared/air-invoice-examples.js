/* 同一企业的两笔独立出票，供合开后局部退票核对。 */
(function(){
 const M=window.AirOrders,B=window.AirBusiness,F=window.AirFunds;
 if(!M||!B||!F||location.pathname.endsWith('finance-invoice.html')&&new URLSearchParams(location.search).get('business')!=='airclose')return;
 window.AirInvoiceExamples=populate;
 if(document.currentScript?.hasAttribute('data-read-only'))return;
 const data=M.load(),db=B.load(),f=F.load();
 if(populate(data,db,f)){F.save(f);M.save(data);B.save(db);}
 function populate(data,db,f){
 if(data.invoiceDemo===2&&db.invoiceDemo===2&&f.invoiceDemo===2)return;
 const today=M.businessDay(),day=new Date(Date.parse(today)+30*86400000).toISOString().slice(0,10);
 const customer='星浦科技有限公司（演示）';
 for(const n of [1,2]){
  const id='HF13-0'+n,sale=n===1?2000:3000,cost=sale*.8;
  let o=data.orders.find(x=>x.id===id);
  if(!o){
   o={...M.blank(),id,customer,customerType:'企业',invoiceTitle:customer,invoiceBasis:'已核对企业客票开票约定（演示）',
    type:'BSP散票',source:'BSP',supplier:'中国国际航空',account:'BSP结算账户',currency:'CNY',
    group:'',externalGroup:'',department:'票务部',sourceOrders:[],state:'已出票',productName:'北京至广州（企业差旅）',
    people:[{...M.person('HF13P'+n,n===1?'方悦':'王恒'),docNo:'E1300000'+n,origin:'PEK'}],
    legs:[M.leg('L1','PEK','CAN',day,'CA1301')],tradeDate:today,terms:'现结',
    sale,cost,service:0,fare:cost,tax:0,received:0,paid:0,priceBasis:'企业报价 '+id,costConfirmed:true,
    supplierConfirmed:true,costBasis:'航司确认单 '+id,roster:{sourceVersion:1,claimed:1,accepted:1,pending:null}};
   M.syncTickets(o);
   Object.assign(o.tickets[0],{state:'已出票',issuedDate:today,ticket:'999131600000'+n,pnr:'HF13C'+n,airlineNo:'CA-'+id,sale,cost});
   M.log(o,'航司已出票（演示）','superadmin');data.orders.push(o);
  }
  // 这两笔示例均有原始到账认款，不能同时作为期初已收。
  if(data.invoiceDemo===1&&o.received===sale&&o.invoiceBasis&&f.claims.some(c=>c.id==='HFRK13-0'+n&&c.state==='已确认')){
   o.received=0;
   const old=db.orders.find(x=>x.id===id);if(old?.received===sale)old.received=0;
  }
  B.ensureOrder(db,o);
  const receipt='HFSK13-0'+n;
  if(!f.receipts.some(x=>x.id===receipt)){
   const base={company:o.company,customer,currency:o.currency,amount:sale,history:[]};
   f.receipts.push({...base,id:receipt,payer:customer,accountId:'AF-CNY-01',date:today,ref:'BANK-'+id,proof:'企业差旅回单（演示）',state:'已到账'});
   f.claims.push({...base,id:'HFRK13-0'+n,receipt,state:'已确认',lines:[{orderId:id,group:'',amount:sale}]});
  }
 }
 data.invoiceDemo=db.invoiceDemo=f.invoiceDemo=2;
 F.syncOrders(f,data.orders.filter(o=>/^HF13-0[12]$/.test(o.id)),db);
 return true;
 }
})();
