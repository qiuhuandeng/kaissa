/* Voyage supply prototype. Local session only; product/order/finance sources remain in their existing modules. */
(function(root){
'use strict';
const KEY='caissa.cruise.inventory.v1',clone=x=>JSON.parse(JSON.stringify(x));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const channels=['B2C','B2B','同业'],origins=['北京','上海','广州'],priceChannels=['B2C零售价','B2B同业价','分销商净价','内部员工价'];
const stateLabel = value => ({截止:'已停售',出团:'已开航',完成:'已返航',取消:'已取消'}[value] || value);
const states=['预售','在售','截止','出团','完成','取消'],active=['临时锁定','手动锁定','订单占用','已售','已分房'];
const matters={transfer:'邮轮库存调拨',price:'邮轮价格调整'},pages={voyages:'voyages.html',inventory:'inventory.html',pools:'inventory-pools.html',transfers:'inventory-transfers.html',locks:'inventory-locks.html'};
const products=[{id:'BJ',name:'理想号地中海西线8天·北京',origin:'北京',schedule:'CZ20261112001'},{id:'SH',name:'理想号地中海西线8天·上海',origin:'上海',schedule:'CZ20261112002'},{id:'GZ',name:'理想号地中海西线8天·广州',origin:'广州',schedule:'CZ20261112003'},{id:'JP',name:'日韩邮轮6天',origin:'上海',schedule:'CZ20261126001'}];
const antarcticProducts=[
 {id:'AQ-BJ',name:'南极邮轮探险 · 北京出发',origin:'北京',seatLimit:20},
 {id:'AQ-SH',name:'南极邮轮探险 · 上海出发',origin:'上海',seatLimit:10},
 {id:'AQ-GZ',name:'南极邮轮探险 · 广州出发',origin:'广州'},
 {id:'AQ-EXT',name:'南极邮轮探险 · 巴塔哥尼亚延伸',origin:'北京'}
].map(product=>({...product,route:'antarctic'}));
products.push(...antarcticProducts);
const dispositionWays=['退团','减人数','调其他航线','与船方协调加舱'];
const money=n=>Number(n||0).toLocaleString('zh-CN',{maximumFractionDigits:2});
const stamp=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}),uid=(s,p)=>p+'-'+(++s.serial);
const voyageId=(ship,date)=>'HC-'+ship.toUpperCase()+'-'+date.replaceAll('-','');
const key=(v,c)=>v+'|'+c;
const defaultInventoryCompany='福建凯撒';
const find=(rows,id)=>{const r=rows.find(x=>x.id===id);if(!r)throw Error('未找到对应记录');return r;};
const whole=n=>Number.isInteger(Number(n))&&Number(n)>0;
const log=(s,type,object,text)=>s.logs.unshift({id:uid(s,'JL'),at:stamp(),user:'当前用户',type,object,text});
function price(base=28800){return {first:base,second:base,third:20800,fourth:18800,child:23800,childMin:2,childMax:11,single:8800,port:1800,service:600,fuel:0,feeMode:'另收',currency:'CNY'};}
function stockRow(v,code,total){const q=Math.floor(total/3);return {id:key(v,code),voyage:v,code,total,receipts:[],quotas:{channel:{B2C:total-2*q,B2B:q,同业:q},product:{BJ:total-q,SH:q,GZ:0,JP:0},origin:{北京:total-q,上海:q,广州:0}},prices:Object.fromEntries(priceChannels.map((c,i)=>[c,{...price((code==='BC'?26800:28800)-i*1000),...(code==='BC'?{third:0,fourth:0}:{})}]))};}
function addAntarcticExample(s){
 const ship='antarctic',date='2027-01-20',id=voyageId(ship,date);
 if(s.voyages.some(v=>v.id===id||(v.ship===ship&&v.date===date)))return false;
 const lines=[
  ['IA','内舱',20],['IB','内舱',10],['OA','海景',10],['OB','海景',10],
  ['BA','阳台',10],['BB','阳台',10],['SA','套房',5],['SB','套房',5],['PA','全景舱',5],['PB','全景舱',5]
 ].map(([code,category,quantity])=>({code,category,quantity}));
 s.voyages.push({
  id,ship,date,back:'2027-01-31',days:12,route:'antarctic',status:'在售',contractId:'',
  source:'手动新建',reason:'船方排期及舱位报价（示例）',products:antarcticProducts.map(product=>product.id),lines,
  history:[{at:'2026-12-11 09:00',text:'登记南极线90间舱位及4个产品'}]
 });
 for(const line of lines){
  s.stocks.push({...stockRow(id,line.code,line.quantity),plannedQuantity:line.quantity,confirmedQuantity:0});
 }
 return true;
}
function seed(){
 const s={version:1,serial:200,voyages:[],stocks:[],positions:[],pools:[],transfers:[],priceRequests:[],approvals:[],logs:[],imported:[],rules:{minutes:30,autoRelease:true,tight:20,soldout:true,oversold:true,stopAtZero:true},promotions:[]};
 [['ideal','2026-11-12','west','在售'],['ideal','2026-11-26','west','预售'],['glory','2026-11-19','japan','在售'],['oasis','2026-11-05','oasis-west','截止'],['ideal','2026-10-22','west','出团'],['ideal','2026-10-08','west','完成'],['venice','2026-12-10','west','取消'],['ideal','2027-01-07','west','预售']].forEach(([ship,date,route,status],i)=>{
  const days=route==='japan'?6:8,back=new Date(date+'T12:00:00Z');back.setUTCDate(back.getUTCDate()+days-1);const id=voyageId(ship,date);
  s.voyages.push({id,ship,date,days,back:back.toISOString().slice(0,10),route,status,contractId:i===0?'HT-YL-003':'',source:i===0?'采购入库':'历史航次示例',reason:'船方排期确认（示例）',products:route==='japan'?['JP']:['BJ','SH'],history:[{at:'2026-10-24 09:00',text:'航次资料示例'}]});
  if(i!==0){['BA','BC'].forEach((code,j)=>{const st=stockRow(id,code,j?6:20);s.stocks.push(st);});}
 });
 const v=s.voyages[0].id,ba=stockRow(v,'BA',20),bc=stockRow(v,'BC',6);ba.receipts=['RK-YL-003'];bc.receipts=['RK-YL-003'];s.stocks.unshift(ba,bc);s.imported.push('RK-YL-003');
 function pos(stock,status,quantity,channel,product,origin,order=''){s.positions.push({id:uid(s,'ZY'),stock,status,quantity,channel,product,origin,customer:order?'张建国':'华东同业',order,demand:stock.split('|')[1],reason:'既有占用示例',created:Date.now(),expires:Date.now()+30*60000,history:[]});}
 pos(ba.id,'已售',2,'B2C','BJ','北京','KSCZ20260704002');pos(ba.id,'临时锁定',3,'B2B','SH','上海');pos(bc.id,'已分房',1,'B2C','BJ','北京','KSCZ20260704003');pos(bc.id,'手动锁定',1,'B2B','SH','上海');
 pos(s.stocks.find(x=>x.voyage===s.voyages[1].id).id,'订单占用',4,'B2C','BJ','北京','KSCZ20261024001');
 const tight=s.stocks.find(x=>x.voyage===s.voyages[2].id);pos(tight.id,'已售',17,'B2C','JP','上海','KSCZ20261024002');
 const soldout=s.stocks.find(x=>x.voyage===s.voyages[3].id);pos(soldout.id,'已分房',20,'B2C','BJ','北京','KSCZ20261024003');
 const oversold=s.stocks.find(x=>x.voyage===s.voyages[4].id);pos(oversold.id,'已售',21,'B2C','BJ','北京','KSCZ20261024004');
 pos(ba.id,'已释放',1,'B2C','BJ','北京');pos(ba.id,'已取消',1,'同业','SH','上海');
 s.pools.push({id:'GC-001',name:'理想号11月12日京沪共享',type:'多出发地共享',voyage:v,codes:['BA'],rule:'先到先得',status:'启用',members:[{key:'北京',quota:20,priority:1},{key:'上海',quota:20,priority:2}],history:[{at:'2026-10-23 10:00',text:'北京、上海共同使用20间阳台BA'}]});
 s.promotions=[{id:'CX-001',name:'第2人同行优惠',type:'第2人折扣',value:80,start:'2026-10-24',end:'2026-11-01',voyage:v,code:'BA',status:'启用',coupon:'',history:[]}];
 // Align each independent quota view with its existing occupancy.
 for(const st of s.stocks)for(const d of ['channel','product','origin']){const q=st.quotas[d],occupied=Object.keys(q).map(k=>[k,used(s,st.id,d,k)]);if(occupied.some(([k,n])=>n>q[k])){Object.keys(q).forEach(k=>q[k]=used(s,st.id,d,k));const rest=Math.max(0,st.total-Object.values(q).reduce((a,b)=>a+b,0));q[Object.keys(q)[0]]+=rest;}}
 s.positions.forEach(p=>{p.history.push({at:'2026-10-24 09:00',text:p.status+' '+p.quantity+'间（历史示例）'});if(['临时锁定','手动锁定','已释放'].includes(p.status))log(s,p.status==='已释放'?'库存释放':'库存锁定',p.stock,p.id+' '+p.status+' '+p.quantity+'间');});
 const transfer={id:'DB-001',type:'渠道间调拨',reason:'双十一同业预留调整',lines:[{stock:ba.id,from:'B2C',to:'同业',quantity:1}],history:[]};request(s,'transfer',transfer);s.transfers.push(transfer);
 const pr={id:'TJ-001',rule:'季节价',season:'旺季',reason:'冬季参考票价调整',rows:[{stock:ba.id,channel:priceChannels[0],before:clone(ba.prices[priceChannels[0]]),after:{...clone(ba.prices[priceChannels[0]]),first:29800}}],history:[]};request(s,'price',pr);s.priceRequests.push(pr);
 log(s,'初始化',v,'历史舱位、占用及预警示例');
 addAntarcticExample(s);
 return s;
}
let memory;
function raw(){
 for(const storage of ['localStorage','sessionStorage']){
  try{const s=JSON.parse(root[storage].getItem(KEY));if(s?.version===1)return s;}catch(e){}
 }
 if(!memory)memory=seed();return clone(memory);
}
function write(s){
 memory=clone(s);
 const value=JSON.stringify(s);
 for(const storage of ['localStorage','sessionStorage']){
  try{root[storage].setItem(KEY,value);}catch(e){}
 }
 return s;
}
function importReceipts(s,purchase){let changed=false;if(!purchase)return false;
 for(const r of purchase.receipts.filter(x=>x.status==='已入库'&&!s.imported.includes(x.id))){
  const c=purchase.contracts.find(x=>x.id===r.contractId);if(!c)continue;
  const ship=r.ship||c.ship;
  let v=s.voyages.find(x=>x.ship===ship&&x.date===r.voyage.date);if(!v){v={id:voyageId(ship,r.voyage.date),ship,date:r.voyage.date,back:r.voyage.back,days:Math.round((new Date(r.voyage.back)-new Date(r.voyage.date))/864e5)+1,route:r.voyage.port==='shanghai'?'japan':'west',status:'预售',contractId:c.id,source:'采购入库',reason:r.supplierRef,products:[],history:[]};s.voyages.push(v);}v.history.push({at:stamp(),text:'采购入库 '+r.id});
  const {dedicated}=receiptOwnership(purchase,r,c);
  for(const l of r.lines.filter(l=>l.accepted>0)){
   let stock=s.stocks.find(row=>row.id===key(v.id,l.code));
   if(!stock){stock=stockRow(v.id,l.code,0);stock.priceReady={};s.stocks.push(stock);}
   if(stock.receipts.includes(r.id))continue;
   const quantity=Number(l.accepted);
   if(stock.plannedQuantity==null){
    stock.total+=quantity;
   }else{
    stock.confirmedQuantity=(stock.confirmedQuantity??acceptedQuantity(stock,purchase))+quantity;
   }
   stock.receipts.push(r.id);
   if(!dedicated){
    stock.quotas.channel.B2C+=quantity;
    stock.quotas.product.BJ+=quantity;
    stock.quotas.origin.北京+=quantity;
   }
  }
  s.imported.push(r.id);changed=true;log(s,'采购入库',v.id,r.id+' 已核准舱位入库');
 }
 // Protect both new and already imported order-specific receipts. Re-reading never creates another occupation.
 for(const r of purchase.receipts.filter(r=>r.status==='已入库'&&s.imported.includes(r.id))){
  const c=purchase.contracts.find(c=>c.id===r.contractId);
  if(!c)continue;
  const {dedicated,salesOrder,signingCompany}=receiptOwnership(purchase,r,c);
  if(!dedicated)continue;
  const voyage=s.voyages.find(v=>v.ship===(r.ship||c.ship)&&v.date===r.voyage.date);
  if(!voyage)continue;
  for(const l of r.lines.filter(l=>l.accepted>0)){const stock=key(voyage.id,l.code);if(s.positions.some(p=>p.receipt===r.id&&p.stock===stock))continue;
   s.positions.push({id:uid(s,'ZY'),stock,status:'订单占用',quantity:Number(l.accepted),order:salesOrder,product:'',channel:'',origin:'',receipt:r.id,procurementOrder:r.sourceId,dedicated:true,signingCompany,customer:'按单采购',demand:l.code,reason:salesOrder?'船方已确认指定订单舱位':'待关联原销售订单，暂停转售',history:[{at:stamp(),text:'采购入库 '+r.id+'；'+(salesOrder?'仅供订单 '+salesOrder:'销售订单待关联')}]});changed=true;
  }
 }return changed;
}
function receiptOwnership(purchase,receipt,contract){
 const use=root.CaesarCruisePurchase?.receiptUse?.(purchase,receipt);
 const order=purchase.orders?.find(o=>receipt.sourceKind==='orders'&&o.id===receipt.sourceId);
 return {
  dedicated:use?.dedicated??Boolean(contract?.archivedAgency),
  salesOrder:use?.salesOrder??receipt.salesOrder??order?.salesOrder??'',
  signingCompany:receipt.signingCompany||use?.signingCompany||contract?.signingCompany||defaultInventoryCompany
 };
}
function acceptedQuantity(stock,purchase){
 return (purchase?.receipts||[]).filter(receipt=>stock.receipts.includes(receipt.id))
  .flatMap(receipt=>receipt.lines).reduce((total,line)=>total+(line.code===stock.code?Number(line.accepted||0):0),0);
}
function stockOwnership(stock,purchase=root.CaesarCruisePurchase?.read()){
 const owners=new Map();
 let tracked=0;
 for(const receipt of purchase?.receipts||[]){
  if(!stock.receipts.includes(receipt.id))continue;
  const quantity=receipt.lines.filter(line=>line.code===stock.code).reduce((total,line)=>total+Number(line.accepted||0),0);
  if(!quantity)continue;
  const contract=purchase.contracts.find(row=>row.id===receipt.contractId);
  const {signingCompany}=receiptOwnership(purchase,receipt,contract);
  if(!owners.has(signingCompany))owners.set(signingCompany,{name:signingCompany,total:0,receipts:[]});
  const owner=owners.get(signingCompany);
  owner.total+=quantity;
  owner.receipts.push({id:receipt.id,contractId:receipt.contractId,quantity});
  tracked+=quantity;
 }
 if(stock.plannedQuantity==null&&tracked<stock.total){
  const owner=owners.get(defaultInventoryCompany)||{name:defaultInventoryCompany,total:0,receipts:[]};
  owner.total+=stock.total-tracked;
  owners.set(defaultInventoryCompany,owner);
 }
 return Array.from(owners.values());
}
function expire(s,at=Date.now()){let changed=false;if(!s.rules.autoRelease)return changed;s.positions.filter(p=>p.status==='临时锁定'&&p.expires<=at).forEach(p=>{p.status='已释放';p.history.push({at:stamp(),text:'到期自动释放'});log(s,'到期释放',p.stock,p.id+' 到期释放 '+p.quantity+' 间');changed=true;});return changed;}
function read(){
 const s=raw(),added=addAntarcticExample(s);
 const imported=importReceipts(s,root.CaesarCruisePurchase?.read()),released=expire(s);
 if(added||imported||released)write(s);
 return s;
}
function count(s,st){
 const out={total:st.total,hold:0,booked:0,sold:0,assigned:0,released:0,cancelled:0,pending:0};
 const buckets={'临时锁定':'hold','手动锁定':'hold','订单占用':'booked','已售':'sold','已分房':'assigned','已释放':'released','已取消':'cancelled','待协调':'pending'};
 for(const position of s.positions.filter(p=>p.stock===st.id)){
  const bucket=buckets[position.status];
  if(bucket)out[bucket]+=Number(position.quantity);
 }
 out.used=out.hold+out.booked+out.sold+out.assigned;
 out.available=Math.max(0,out.total-out.used);
 out.over=Math.max(0,out.used+out.pending-out.total);
 return out;
}
function warning(s,st){const n=count(s,st);return n.over&&s.rules.oversold?'超售 '+n.over+' 间':!n.available&&s.rules.soldout?'售罄':n.total&&n.available/n.total*100<s.rules.tight?'余量紧张':'';}
function used(s,stock,dimension,name){return s.positions.filter(p=>p.stock===stock&&active.includes(p.status)&&p[dimension]===name).reduce((n,p)=>n+p.quantity,0);}
function poolDimension(p){return {'多出发地共享':'origin','多产品共享':'product','多渠道共享':'channel'}[p.type];}
function availability(s,st){
 const stock=count(s,st),reason='航次舱型共享余量';
 return {
  physical:stock.available,available:stock.available,capacity:stock.total,occupied:stock.used,
  over:stock.over,pending:stock.pending,limits:[{label:reason,quantity:stock.available}],reason
 };
}
function nextStates(v){return {预售:['在售','取消'],在售:['截止','取消'],截止:['在售','出团','取消'],出团:['完成'],完成:[],取消:[]}[v.status]||[];}
function saveVoyage(data){
 const s=read(),original=data.id?find(s.voyages,data.id):null;
 const {ship,date}=data;
 const duplicate=s.voyages.find(v=>v.ship===ship&&v.date===date&&v.id!==original?.id);
 if(duplicate)throw Error('该船只和出发日已有航次：'+duplicate.id);
 const depart=new Date(date+'T12:00:00Z');
 const back=data.back?new Date(data.back+'T12:00:00Z'):new Date(depart.getTime()+(Number(data.days)-1)*86400000);
 if(!Number.isFinite(back.getTime())||!Number.isFinite(depart.getTime())||back<depart)throw Error('返航日期须在出发日期当天或之后');
 const backDate=back.toISOString().slice(0,10),days=(back-depart)/86400000+1;
 const reposition=original&&(original.ship!==ship||original.date!==date);
 const finished=original&&['出团','完成','取消'].includes(original.status);
 const lines=data.lines?.map(line=>({...clone(line),code:String(line.code||'').trim(),quantity:Number(line.quantity)}));
 if(lines&&(lines.some(line=>!line.code||!whole(line.quantity))||new Set(lines.map(line=>line.code)).size!==lines.length)){
  throw Error('请核对舱型及间数，每种舱型保留一条正整数间数明细');
 }
 if(finished&&(reposition||original.back!==backDate||original.route!==data.route||lines)){
  throw Error('当前航次只可补录采购合同');
 }
 const voyage=original||{id:voyageId(ship,date),status:'预售',source:'手动新建',history:[],products:[]};
 const stockRows=s.stocks.filter(stock=>stock.voyage===voyage.id);
 if(reposition&&stockRows.some(stock=>stock.receipts.length||s.positions.some(p=>p.stock===stock.id))){
  throw Error('已有舱位入库或订单记录，船只和出发日请走原转团流程');
 }
 const contractId=data.contractId??voyage.contractId??'';
 const change=voyage.contractId!==contractId;
 Object.assign(voyage,{ship,date,back:backDate,days,route:data.route,reason:data.reason,contractId});
 if(data.products)voyage.products=[...new Set(data.products)];
 if(lines){
  voyage.lines=lines;
  setPlannedStocks(s,voyage,lines,stockRows);
 }
 if(!original)s.voyages.unshift(voyage);
 const text=change&&contractId?'关联采购合同 '+contractId:change&&original?'解除采购合同关联':original?'修改航次资料':'手动建立航次';
 voyage.history.push({at:stamp(),text});
 log(s,'航次维护',voyage.id,text);
 write(s);
 return voyage;
}
function setPlannedStocks(s,voyage,lines,stocks){
 const purchase=root.CaesarCruisePurchase?.read();
 const quantities=new Map(lines.map(line=>[line.code,line.quantity]));
 for(const stock of stocks){
  const quantity=quantities.get(stock.code);
  const keep=quantity!=null||stock.receipts.length||s.positions.some(p=>p.stock===stock.id)
   ||s.priceRequests.some(request=>request.rows.some(row=>row.stock===stock.id))
   ||s.transfers.some(transfer=>transfer.lines.some(line=>line.stock===stock.id||line.targetStock===stock.id));
  if(!keep){
   s.stocks=s.stocks.filter(row=>row!==stock);
   continue;
  }
  stock.confirmedQuantity??=acceptedQuantity(stock,purchase);
  stock.plannedQuantity=quantity??0;
  stock.total=stock.plannedQuantity;
  quantities.delete(stock.code);
 }
 for(const [code,quantity] of quantities){
  s.stocks.push({...stockRow(voyage.id,code,quantity),plannedQuantity:quantity,confirmedQuantity:0,priceReady:{}});
 }
}
function recordDisposition(stockId,data){
 const s=read(),stock=find(s.stocks,stockId),amount=count(s,stock);
 if(!amount.over&&!amount.pending)throw Error('该舱型暂无待处理超售');
 if(!dispositionWays.includes(data.way))throw Error('请选择处理方式');
 if(data.order&&!s.positions.some(p=>p.stock===stockId&&p.order===data.order))throw Error('该订单未关联此舱型');
 const record={id:uid(s,'CS'),stock:stockId,way:data.way,order:String(data.order||''),note:String(data.note||''),at:stamp()};
 (s.dispositions||=[]).unshift(record);
 log(s,'超售处理',stockId,[record.id,record.way,record.order].filter(Boolean).join(' · '));
 write(s);
 return record;
}
function changeStatus(id,status,reason){const s=read(),v=find(s.voyages,id);if(!nextStates(v).includes(status))throw Error('航次状态已改变，请重新核对');if(status==='在售'&&!s.stocks.some(st=>st.voyage===id&&st.total>0))throw Error('尚无可售舱位，不能开始销售');if(status==='取消'&&s.positions.some(p=>s.stocks.some(st=>st.id===p.stock&&st.voyage===id)&&['订单占用','已售','已分房','待协调'].includes(p.status)))throw Error('存在订单占用，请先在原订单售后完成处理');v.status=status;v.history.push({at:stamp(),text:stateLabel(status)+'：'+reason});log(s,'航次状态',id,stateLabel(status)+'：'+reason);write(s);return v;}
function savePool(data){const s=read(),old=data.id?s.pools.find(x=>x.id===data.id):null,v=find(s.voyages,data.voyage);if(!data.codes.length)throw Error('请保留至少一个舱型');if(data.codes.some(code=>!s.stocks.some(st=>st.id===key(v.id,code))))throw Error('选中舱型尚未入库');if(s.pools.some(p=>p.id!==data.id&&p.status==='启用'&&p.voyage===data.voyage&&p.codes.some(c=>data.codes.includes(c)))&&data.status==='启用')throw Error('该航次舱型已有启用的共享池，请编辑原池');
 const total=s.stocks.filter(st=>st.voyage===v.id&&data.codes.includes(st.code)).reduce((n,st)=>n+st.total,0),dim=poolDimension(data);
 if(!data.members.length||new Set(data.members.map(m=>m.key)).size!==data.members.length)throw Error('参与方不能为空或重复');
 if(data.members.some(m=>!Number.isInteger(+m.quota)||m.quota<0||!whole(m.priority)))throw Error('请核对配额和优先级');
 if(data.rule==='按配额'&&data.members.reduce((n,m)=>n+Number(m.quota),0)>total)throw Error('各参与方配额合计超过共享舱位');
 const occupied=s.positions.filter(p=>s.stocks.some(st=>st.id===p.stock&&st.voyage===v.id&&data.codes.includes(st.code))&&active.includes(p.status));
 if(occupied.some(p=>!data.members.some(m=>m.key===p[dim])))throw Error('已有占用的参与方不能移除');
 if(data.rule==='按配额'&&data.members.some(m=>occupied.filter(p=>p[dim]===m.key).reduce((n,p)=>n+p.quantity,0)>m.quota))throw Error('配额不能低于该参与方已占用量');
 const row={...clone(data),id:old?.id||uid(s,'GC'),history:[...(old?.history||[]),{at:stamp(),text:old?'修改共享范围与规则':'建立共享池'}]};if(old)s.pools[s.pools.indexOf(old)]=row;else s.pools.unshift(row);log(s,'共享池',row.id,row.name+'：'+row.rule);write(s);return row;
}
function reserve(data){const s=read(),st=find(s.stocks,data.stock),v=find(s.voyages,st.voyage),n=Number(data.quantity);if(!['预售','在售'].includes(v.status))throw Error('该航次已停止接受新锁位');if(!whole(n)||n>count(s,st).available)throw Error('锁定间数超过可售舱位');
 const minutes=Number(data.minutes||s.rules.minutes);if(![15,30].includes(minutes)&&data.kind==='临时锁位')throw Error('临时锁位支持15或30分钟');const row={...clone(data),id:uid(s,'SD'),quantity:n,status:data.kind==='临时锁位'?'临时锁定':'手动锁定',created:Date.now(),expires:data.kind==='临时锁位'?Date.now()+minutes*60000:null,order:'',demand:st.code,history:[]};s.positions.unshift(row);log(s,'库存锁定',st.id,row.id+' '+row.status+' '+n+' 间 / '+data.customer);write(s);return row;}
function release(id,reason){const s=read(),p=find(s.positions,id);if(!['临时锁定','手动锁定'].includes(p.status))throw Error('只可释放未成交的锁位，订单占用请走原订单处理');p.status='已释放';p.history.push({at:stamp(),text:reason});log(s,'库存释放',p.stock,p.id+' 释放 '+p.quantity+' 间：'+reason);write(s);return p;}
function saveRules(data){const s=read();if(![15,30].includes(+data.minutes)||data.tight<0||data.tight>100)throw Error('请核对锁位时长和预警比例');s.rules={...s.rules,...clone(data)};log(s,'规则设置','库存规则','调整预警及锁位规则');write(s);return s.rules;}
function checkTransfer(s,t,apply=false){for(const l of t.lines){const st=find(s.stocks,l.stock);if(!['预售','在售','截止'].includes(find(s.voyages,st.voyage).status))throw Error('航次已执行或结束，不能继续调拨');if(!whole(l.quantity))throw Error('调拨数量须为正整数');if(t.type==='舱型替代'){
 const p=find(s.positions,l.position),target=find(s.stocks,l.targetStock);if(!['订单占用','已售'].includes(p.status)||p.stock!==st.id||l.quantity>p.quantity)throw Error('原订单占用已改变，需重新核对');if(st.voyage!==target.voyage||st.id===target.id)throw Error('替代舱型必须在同一航次且不同舱型');if(!t.guestConfirmed||!t.supplierConfirmed)throw Error('请确认客人及船方已同意舱型替代');if(Number(l.quantity)>count(s,target).available)throw Error('替代舱型可售不足');
 if(apply){if(Number(l.quantity)===p.quantity){p.stock=target.id;}else{p.quantity-=Number(l.quantity);s.positions.push({...clone(p),id:uid(s,'ZY'),stock:target.id,quantity:Number(l.quantity)});}log(s,'舱型替代',target.id,p.order+' 原订'+(p.demand||st.code)+'，实际交付'+target.code+' '+l.quantity+'间；补差约定 '+t.difference);}
 }else{const d={渠道间调拨:'channel',产品间调拨:'product',出发地间调拨:'origin'}[t.type],q=st.quotas[d];if(!q||l.from===l.to||!(l.from in q)||!(l.to in q))throw Error('请核对调出和调入方');if(Number(l.quantity)>Number(q[l.from])-used(s,st.id,d,l.from))throw Error('可调额度不足，不能移走已占用舱位');if(apply){q[l.from]-=Number(l.quantity);q[l.to]+=Number(l.quantity);log(s,'库存调拨',st.id,l.from+' → '+l.to+' '+l.quantity+'间');}}
 }}
function request(s,kind,row){row.status='待审批';row.approvalNo=uid(s,'APR-KC');s.approvals.push({id:row.approvalNo,kind,sourceId:row.id,status:'待审批',at:stamp(),review:clone(row)});}
function submitTransfer(data){const s=read(),t={...clone(data),id:uid(s,'DB'),status:'待审批',history:[]};if(!t.lines.length)throw Error('请保留调拨明细');checkTransfer(clone(s),t,true);request(s,'transfer',t);s.transfers.unshift(t);log(s,'调拨申请',t.id,t.type+'待审批');write(s);return t;}
const newFareMoney = ['adult','single','singleSettlement','thirdAdult','thirdChild','fourthAdult','fourthChild','port','service'];
const settlementFields={adult:'成人结算价（第一、第二人）',thirdAdult:'第三人成人',thirdChild:'第三人儿童',fourthAdult:'第四人成人',fourthChild:'第四人儿童',singleSettlement:'单房差结算价'};
const settlementAudience={store:'门店',channel:'渠道'};
const settlementRebateBases={fare:'仅船票',fareSingle:'船票与单房差',all:'船票、单房差及附加费'};
const rebateLabel=rebate=>rebate?.rate?rebate.rate+'% · '+settlementRebateBases[rebate.basis]:'无返点';
const ruleLabel=rule=>rule.target?(settlementAudience[rule.audience]+' · '+rule.target):(settlementAudience[rule.audience]+'默认');
function settlementKeys(capacity){return Object.keys(settlementFields).filter(field=>!(capacity<3&&field.startsWith('third')||capacity<4&&field.startsWith('fourth')));}
function settlementDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const timestamp=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===value;
}
function settlementPolicy(stock,owner,asOf=stamp().slice(0,10)){
 const primary=owner.channel==='门店'?'store':'channel';
 const channel=owner.channel==='分销'?owner.distributor:owner.channel==='OTA'?owner.platformStore:owner.channel;
 const rules=(stock?.settlementRules||[]).filter(rule=>rule.start<=asOf&&(!rule.end||rule.end>=asOf));
 const selected=(scope,target)=>target&&rules.find(rule=>rule.audience===scope&&rule.target===target);
 const storeRule=selected('store',owner.store),channelRule=owner.channel!=='门店'&&selected('channel',channel);
 const conflict=Boolean(storeRule&&channelRule);
 const candidate=conflict?null:primary==='store'?storeRule:channelRule;
 const rule=candidate||rules.find(rule=>rule.audience===primary&&!rule.target)||null;
 return {rule,conflict,party:primary==='store'?owner.store:channel};
}
function checkSettlementRule(st,before,after){
 const current=(st.settlementRules||[]).find(rule=>rule.id===after.id)||null;
 if(JSON.stringify(current)!==JSON.stringify(before))throw Error('申请后原结算价已改变，请退回重新核对');
 const overlap=(st.settlementRules||[]).some(rule=>rule.id!==after.id&&rule.audience===after.audience&&rule.target===after.target&&
   rule.start<=(after.end||'9999-12-31')&&after.start<=(rule.end||'9999-12-31'));
 if(overlap)throw Error('同一适用对象的价格有效期重叠，请改日期或修改原规则');
}
// 以航次和舱型为单位保留历次批准的包船报价。按报价当天选用最近批准且在有效期内的版本。
// 与会员营销、销售订单样例的业务日一致，避免用机器日期给历史航次报价。
const charterDay='2026-10-22';
function charterRate(stock,day=charterDay,s=raw()){
 const st=s.stocks.find(x=>x.id===stock);
 return st?.charterRates?.find(rule=>rule.start<=day&&(!rule.end||day<=rule.end))||null;
}
function charterText(rule){
 if(!rule)return '沿用通用梯度价';
 const period=rule.start?rule.start+(rule.end?' 至 '+rule.end:' 起'):'通用梯度价';
 return [period,...rule.cabins.map(([min,hard,soft],i,list)=>{
  const range=list[i+1]?min+'–'+(list[i+1][0]-1)+' 间':min+' 间起';
  return range+' 硬切 ¥'+money(hard)+' / 软切 ¥'+money(soft);
 })].join(' · ');
}
function submitCharterPrice(stock,data){
 const s=read(),st=find(s.stocks,stock);
 if(!['预售','在售','截止'].includes(find(s.voyages,st.voyage).status))throw Error('该航次不能调价');
 const {start,end='',cabins}=data,reason=String(data.reason||'').trim();
 if(!reason)throw Error('请填写调价原因');
 if(!settlementDate(start)||end&&(!settlementDate(end)||end<start))throw Error('请核对价格有效期');
 if(start>find(s.voyages,st.voyage).date)throw Error('报价生效日期不能晚于开航日');
 if(!Array.isArray(cabins)||cabins[0]?.[0]!==1||cabins.some((row,i)=>row.length!==3||!Number.isSafeInteger(row[0])||i&&row[0]<=cabins[i-1][0]||row.slice(1).some(n=>!Number.isFinite(n)||n<=0||Math.round(n*100)/100!==n)))throw Error('包船阶梯从 1 间起递增，硬切和软切单价均须为正数，最多两位小数');
 if(s.priceRequests.some(r=>r.status==='待审批'&&r.rows.some(l=>l.charter&&l.stock===stock)))throw Error('该舱型已有包船调价待审批');
 const prev=charterRate(stock,start,s);
 if((prev?.request||'')!==(data.previousRequest||''))throw Error('原包船报价已变化，请重新核对');
 const before=prev||data.fallback||null,id=uid(s,'TJ'),after={start,end,cabins:clone(cabins),request:id};
 const row={stock,channel:'包船梯度价',charter:true,before:clone(before),after};
 const r={id,rule:'包船梯度价',reason,rows:[row],history:[]};
 request(s,'price',r);s.priceRequests.unshift(r);
 log(s,'价格申请',stock,id+' 包船梯度价待审批');write(s);return r;
}
function submitSettlementPrice(stock,data,reason){
 const s=read(),st=find(s.stocks,stock);
 if(!['预售','在售','截止'].includes(find(s.voyages,st.voyage).status))throw Error('已开航或结束航次不能调价');
 if(!Object.hasOwn(settlementAudience,data.audience))throw Error('请选择门店或渠道');
 const target=String(data.target||'').trim(),note=String(reason||'').trim();
 if(data.specific&&!target)throw Error('请填写指定门店或渠道名称');
 if(!note)throw Error('请填写调价原因');
 if(!settlementDate(data.start)||data.end&&(!settlementDate(data.end)||data.end<data.start))throw Error('请核对价格生效日期');
 const keys=settlementKeys(priceCapacity(st,s));
 const entries=keys.map(key=>{
  const input=data.rates?.[key],amount=Number(input);
  if(input==null||String(input).trim()===''||!Number.isFinite(amount)||amount<0)throw Error('请填写有效的'+settlementFields[key]+'，可填 0');
  return [key,Math.round(amount*100)/100];
 });
 const before=(st.settlementRules||[]).find(rule=>rule.id===data.id)||null;
 if(data.id&&!before)throw Error('原结算价已不存在');
 const rebateRate=Number(data.rebateRate||0),rebateBasis=String(data.rebateBasis||'');
 if(!Number.isFinite(rebateRate)||rebateRate<0||rebateRate>100)throw Error('返点比例须在 0% 到 100% 之间');
 if(rebateRate>0&&!Object.hasOwn(settlementRebateBases,rebateBasis))throw Error('请核对并选择返点扣除基数');
 const newId=uid(s,'TJ');
 const after={id:before?.id||uid(s,'JSJ'),audience:data.audience,target:data.specific?target:'',start:data.start,end:data.end||'',rates:Object.fromEntries(entries),request:newId,
  rebate:rebateRate>0?{rate:rebateRate,basis:rebateBasis}:null};
 checkSettlementRule(st,before,after);
 const r={id:newId,rule:'门店与渠道结算价',reason:note,rows:[{stock,channel:ruleLabel(after),settlement:true,before,after}],history:[]};
 request(s,'price',r);s.priceRequests.unshift(r);write(s);return r;
}
function normalizePrice(price={}){
 const number=(value,fallback)=>value==null?fallback:Number(value);
 const adult=number(price.adult,number(price.first,0));
 const thirdAdult=number(price.thirdAdult,number(price.third,0));
 const fourthAdult=number(price.fourthAdult,number(price.fourth,0));
 return {pricingVersion:2,adult,thirdAdult,thirdChild:number(price.thirdChild,thirdAdult),
  fourthAdult,fourthChild:number(price.fourthChild,fourthAdult),single:number(price.single,0),
  singleSettlement:number(price.singleSettlement,null),port:number(price.port,null),service:number(price.service,null),
  childMinMonths:number(price.childMinMonths,0),childMaxMonths:number(price.childMaxMonths,40),currency:price.currency||'CNY',
  first:adult,second:adult,third:thirdAdult,fourth:fourthAdult,child:number(price.thirdChild,thirdAdult)};
}
function priceCapacity(st,s){
 const voyage=find(s.voyages,st.voyage);
 return root.CaesarCruiseResources?.ships.find(ship=>ship.id===voyage.ship)?.cabins.find(cabin=>cabin.code===st.code)?.maximum
  || (st.code==='BC'?2:st.code==='SU'?3:4);
}
function validateModernPrice(price,capacity){
 for(const key of newFareMoney){
  const n=price[key];
  if(n!==null&&(!Number.isFinite(n)||n<0))throw Error('价格不能为负数');
 }
 if(price.singleSettlement==null)throw Error('请补录单房差结算价，可填 0');
 if(!Number.isInteger(price.childMinMonths)||!Number.isInteger(price.childMaxMonths)||price.childMinMonths<0||price.childMinMonths>price.childMaxMonths){
  throw Error('儿童年龄区间按月填写，最大月龄应不小于最小月龄');
 }
 if(capacity<3){price.thirdAdult=0;price.thirdChild=0;price.third=0;price.child=0;}
 if(capacity<4){price.fourthAdult=0;price.fourthChild=0;price.fourth=0;}
}
function pricePreview(s,d){const rows=[];const factor=Number(d.value);if(!Number.isFinite(factor)||factor<0||(d.mode==='折扣'&&factor>100))throw Error('价格规则数值不正确');
 for(const st of s.stocks){const v=find(s.voyages,st.voyage);if((Array.isArray(d.voyages)&&!d.voyages.includes(v.id))||!['预售','在售','截止'].includes(v.status)||v.date<d.start||v.date>d.end||(d.ship&&d.ship!==v.ship)||(d.code&&d.code!==st.code))continue;
 const days=Math.round((new Date(v.date+'T12:00:00Z')-new Date(d.asOf+'T12:00:00Z'))/864e5);if(d.rule==='早鸟价'&&days<+d.days||d.rule==='尾单价'&&(days<0||days>+d.days))continue;
 const capacity=priceCapacity(st,s);
 const key=d.field||'first';
 if((capacity<3&&/^third/.test(key))||(capacity<4&&/^fourth/.test(key)))continue;
 for(const channel of (d.channel?[d.channel]:priceChannels)){
  const before=clone(st.prices[channel]),modern=d.pricingVersion===2||before.pricingVersion===2;
  let after=modern?normalizePrice(before):clone(before);
  const original=Number(after[key]||0);
  after[key]=Math.round((d.mode==='指定价格'?factor:d.mode==='加价'?original+factor:original*factor/100)*100)/100;
  if(modern){
   if(after.singleSettlement==null&&d.singleSettlementDefault!=null&&String(d.singleSettlementDefault).trim()!==''){
    after.singleSettlement=Number(d.singleSettlementDefault);
   }
   after=normalizePrice(after);
  }
  rows.push({stock:st.id,channel,before,after});
 }}
 return rows;
}
function submitPrice(data,rows){
 const s=read(),current=pricePreview(s,data);
 if(!current.length)throw Error('当前条件没有可调整的航次舱型');
 if(rows&&JSON.stringify(rows)!==JSON.stringify(current))throw Error('价格已变化，请重新预览');
 for(const row of current)if(row.after.pricingVersion===2)validateModernPrice(row.after,priceCapacity(find(s.stocks,row.stock),s));
 const result={...clone(data),rows:current,id:uid(s,'TJ'),history:[],status:'待审批'};
 request(s,'price',result);s.priceRequests.unshift(result);log(s,'价格申请',result.id,data.rule+' '+current.length+'条价格待审批');
 write(s);return result;
}
function submitPriceDetail(stock,channel,after,reason){
 const s=read(),st=find(s.stocks,stock);
 if(!['预售','在售','截止'].includes(find(s.voyages,st.voyage).status))throw Error('已出团或结束航次不能调价');
 if(after.pricingVersion===2){
  if(after.adult==null||after.single==null)throw Error('请填写成人价和单房差，可填 0');
  after=normalizePrice(after);
  validateModernPrice(after,priceCapacity(st,s));
 }else{
  for(const k of ['first','second','third','fourth','child','single','port','service','fuel'])if(!Number.isFinite(+after[k])||after[k]<0)throw Error('价格不能为负数');
  if(!Number.isInteger(+after.childMin)||!Number.isInteger(+after.childMax)||+after.childMin<0||+after.childMin>+after.childMax)throw Error('儿童年龄区间不正确');
  if(st.code==='BC'&&(after.third!==0||after.fourth!==0))throw Error('该舱型仅支持2人入住');
 }
 const r={id:uid(s,'TJ'),rule:'单项舱价',reason,rows:[{stock,channel,before:clone(st.prices[channel]),after:clone(after)}],history:[]};
 request(s,'price',r);s.priceRequests.unshift(r);write(s);return r;
}
function decide(no,decision,opinion){const s=read(),a=find(s.approvals,no),r=find(a.kind==='transfer'?s.transfers:s.priceRequests,a.sourceId);if(a.status!=='待审批'||r.status!=='待审批')throw Error('该审批已处理');if(decision==='通过'){
 if(a.kind==='transfer')checkTransfer(s,r,true);else for(const l of r.rows){
  const st=find(s.stocks,l.stock);
  if(!['预售','在售','截止'].includes(find(s.voyages,st.voyage).status))throw Error('航次已执行或结束，请退回原调价申请');
  if(l.charter){
    const prev=charterRate(l.stock,l.after.start,s);
    if(prev?.request!==l.before?.request)throw Error('原包船报价已变化，请退回重新核对');
   }else if(l.settlement)checkSettlementRule(st,l.before,l.after);
  else if(JSON.stringify(st.prices[l.channel])!==JSON.stringify(l.before))throw Error('申请后原价已改变，请退回重新核对');
 }
 if(a.kind==='price')for(const l of r.rows){
  const st=find(s.stocks,l.stock);
  if(l.charter){
   (st.charterRates??=[]).unshift(clone(l.after));
   log(s,'包船调价审批通过',l.stock,r.id+' '+charterText(l.after));
  }else if(l.settlement){
   st.settlementRules=[...(st.settlementRules||[]).filter(rule=>rule.id!==l.after.id),clone(l.after)];
   log(s,'结算价审批通过',l.stock,r.id+' '+l.channel+' · '+l.after.start+(l.after.end?' 至 '+l.after.end:''));
  }else{
   st.prices[l.channel]=clone(l.after);
   if(st.priceReady)st.priceReady[l.channel]=true;
   log(s,'价格生效',l.stock,r.id+' '+l.channel+' 首人票价 '+l.before.first+' → '+l.after.first);
  }
 }
 r.status=r.rows?.[0]?.settlement||r.rows?.[0]?.charter?'已通过':'已生效';a.status='已通过';}else{r.status='已退回';a.status='已退回';}a.opinion=opinion;r.history.push({at:stamp(),text:a.status+'：'+(opinion||'已核对')});write(s);return r;}
function savePromotion(data){const s=read();if(!s.stocks.some(st=>st.voyage===data.voyage&&st.code===data.code))throw Error('所选航次尚无对应舱型');if(data.end<data.start)throw Error('活动结束日期早于开始日期');if(!Number.isFinite(+data.value)||data.value<0||(['第2人折扣','限时折扣'].includes(data.type)&&data.value>100))throw Error('请核对促销优惠数值');const old=s.promotions.find(p=>p.id===data.id),row={...clone(data),id:old?.id||uid(s,'CX'),history:[...(old?.history||[]),{at:stamp(),text:'保存促销适用条件'}]};if(old)s.promotions[s.promotions.indexOf(old)]=row;else s.promotions.unshift(row);log(s,'促销设置',row.id,row.name);write(s);return row;}
function quote(p,promo){const base=p.first+p.second+(promo?.type==='两大一小优惠'?p.child:0);const discount=!promo?0:promo.type==='第2人折扣'?p.second*(1-promo.value/100):promo.type==='限时折扣'?base*(1-promo.value/100):Number(promo.value);const tax=p.feeMode==='另收'?(p.port+p.service+p.fuel)*(promo?.type==='两大一小优惠'?3:2):0;const round=n=>Math.round(n*100)/100;return {fare:round(base),discount:round(Math.min(base,discount)),tax:round(tax),total:round(Math.max(0,base-discount)+tax)};}
function approvalRecords(){const s=read();return s.approvals.map(a=>{const r=a.review;return {no:a.id,cruiseInventory:true,matter:matters[a.kind],source:'邮轮中心',scopes:['todo','mine','overview'],status:a.status,applicant:'邮轮团控王强',applicantRole:'邮轮团控',businessTitle:a.kind==='transfer'?r.type:r.rule,businessNo:r.id,context:a.kind==='transfer'?r.lines.length+'条调拨':r.rows.length+'条舱价',impact:a.kind==='transfer'?r.lines.reduce((n,l)=>n+Number(l.quantity),0)+' 间':'价格变更',risk:'',riskLevel:'normal',node:a.status==='待审批'?'邮轮业务负责人':'已处理',due:a.status==='待审批'?'待处理':'已完成',appliedAt:a.at.slice(0,10),sourceHref:'../cruise/'+pages.inventory+'?id='+encodeURIComponent(r.id),detail:[['申请单号',r.id],['申请事项',matters[a.kind]],['调整原因',r.reason||r.rule],['生效方式',r.rows?.[0]?.settlement||r.rows?.[0]?.charter?'审批通过后按价格有效期使用':'审批通过后生效']],flow:[[a.at,'提交审批'],...(a.opinion?[[a.at,a.opinion]]:[])],opinion:a.opinion||'已核对（原型）'};});}
function approvalHtml(item){
 const s=read(),a=find(s.approvals,item.no),record=a.review;
 const transfer=a.kind==='transfer';
 const headers=transfer?['航次／舱型','调出／原占用','调入／替代舱型','间数']:['航次／舱型','渠道','调整前','调整后'];
 let rows;
 if(transfer)rows=record.lines.map(l=>[l.stock,l.from||l.position,l.to||l.targetStock,l.quantity]);
 else{
  const labels={adult:'成人价',thirdAdult:'第三人成人',thirdChild:'第三人儿童',fourthAdult:'第四人成人',
   fourthChild:'第四人儿童',single:'单房差',singleSettlement:'单房差结算价',port:'港务税',service:'服务费',
   childMinMonths:'儿童最小月龄',childMaxMonths:'儿童最大月龄'};
  rows=record.rows.map(line=>{
   if(line.charter)return [line.stock,line.channel,charterText(line.before),charterText(line.after)];
   if(line.settlement){
    const describe=rule=>rule?ruleLabel(rule)+' · '+rule.start+(rule.end?' 至 '+rule.end:' 起')+' · '+Object.entries(rule.rates).map(([key,value])=>settlementFields[key]+' ¥'+value).join('／')+' · '+rebateLabel(rule.rebate):'—';
    return [line.stock,line.channel,describe(line.before),describe(line.after)];
   }
   const before=normalizePrice(line.before),after=normalizePrice(line.after);
   const changes=Object.keys(labels).filter(key=>before[key]!==after[key]);
   const format=price=>changes.length?changes.map(key=>labels[key]+' '+(price[key]??'—')).join('／'):'同前';
   return [line.stock,line.channel,format(before),format(after)];
  });
 }
 const list='<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'
  +rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 return list+(record.type==='舱型替代'?'<p>'+esc('客人确认：'+(record.guestConfirmed?'已确认':'未确认')+'；船方确认：'+(record.supplierConfirmed?'已确认':'未确认')+'；补差约定：'+record.difference)+'</p>':'');
}
root.CaesarCruiseInventory={KEY,clone,esc,money,channels,origins,priceChannels,products,states,stateLabel,active,matters,pages,stamp,voyageId,key,seed,read,write,count,warning,used,availability,poolDimension,nextStates,saveVoyage,changeStatus,dispositionWays,recordDisposition,savePool,reserve,release,saveRules,submitTransfer,pricePreview,submitPrice,submitPriceDetail,submitCharterPrice,charterDay,charterRate,charterText,submitSettlementPrice,settlementPolicy,settlementFields,settlementKeys,settlementRebateBases,rebateLabel,ruleLabel,decide,savePromotion,quote,approvalRecords,approvalHtml,importReceipts,stockOwnership,expire,checkTransfer,normalizePrice,priceCapacity};
})(typeof window==='undefined'?globalThis:window);
