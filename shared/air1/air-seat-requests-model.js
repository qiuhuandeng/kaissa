// 申请、航司批复与产品取舍。库存数量只由机位采购、分配和退位记录决定。
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./air-inventory-model'));
  else root.AirSeatRequests=factory(root.AirInventory);
})(globalThis,function(M){
 'use strict';
 const key='caesar-air1-requests-v1';
 const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
 const add=M.addDays,uid=prefix=>prefix+Date.now().toString().slice(-9)+Math.random().toString(36).slice(-3).toUpperCase();
 const flight=id=>M.flights.find(f=>f.id===id);
 const product=id=>M.products.find(p=>p.id===id);
 const departments=['欧洲一部','欧洲二部','欧洲产品部','日本产品部','日本二部','国内产品部','包机经营部'];
 const department=id=>({EU:'欧洲一部',JP:'日本产品部',HN:'国内产品部'}[id]||'国内产品部');
 const count=(n,min=0)=>Number.isSafeInteger(Number(n))&&n!==''&&Number(n)>=min;
 const sum=(rows,k)=>rows.reduce((s,x)=>s+Number(x[k]||0),0);
 const note=(r,action,text,by='票务周伟')=>r.history.unshift({action,text,by,time:new Date().toLocaleString('zh-CN')});
 function defaults(productId='EU',group){
   const p=product(productId)||product('EU'),date=group?.date||String(Number(today().slice(0,4))+1)+'-03-12';
   return {productId:p.id,plan:group?.plan||p.plan,department:group?.department||department(p.id),owner:group?.owner||p.owner,
    period:group?'单团':'半年度',group:group?.no||'',requestedGroup:group,out:group?.out||(p.id==='JP'?'MU515':p.out),back:group?.back||(p.id==='JP'?'MU516':p.back),
    date,returnDate:group?.returnDate||add(date,p.days-1),qty:group?.capacity||100,cabin:'经济舱G',deadline:add(today(),5),memo:''};
 }
 function create(d){
   if(!product(d.productId)||!flight(d.out)||flight(d.back)?.from!==flight(d.out).to||flight(d.back)?.to!==flight(d.out).from)throw Error('请核对线路与往返航班');
   if(!count(d.qty,1)||!M.validDate(d.date)||!M.validDate(d.returnDate)||d.returnDate<d.date)throw Error('请核对申请数量和往返日期');
   if(d.requestedGroup&&(!d.group||d.requestedGroup.no!==d.group||d.requestedGroup.productId!==d.productId||d.requestedGroup.department!==d.department||
      d.requestedGroup.date!==d.date||d.requestedGroup.returnDate!==d.returnDate||d.requestedGroup.out!==d.out||d.requestedGroup.back!==d.back))throw Error('单团申请与来源团期不一致');
   const r={...d,id:uid('SQ'),company:M.company,carrier:flight(d.out).airline,qty:Number(d.qty),replies:[],history:[]};
   note(r,'提交需求',r.period+' · '+r.qty+' 席',r.owner);return r;
 }
 function totals(r){
   const approved=sum(r.replies,'approved'),held=sum(r.replies,'keep'),sent=sum(r.replies.filter(x=>x.purchase),'keep');
   const pending=sum(r.replies.filter(x=>x.keep==null),'approved');
   const waiting=r.waitClosed?0:r.replies.at(-1)?.waiting??0;
   const state=r.closed?'已办结':r.cancelled?'已撤回':!r.submission?'待报送':pending?'待取舍':held>sent?'待转采购':!r.replies.length||waiting?'待批复':'已办结';
   return {approved,held,sent,pending,waiting,state,remaining:r.closed||r.cancelled?0:r.replies.length?waiting:r.qty,refused:r.replies.length?r.qty-approved-(r.replies.at(-1)?.waiting||0):0,
    due:r.replies.filter(x=>x.keep==null).map(x=>x.decisionDue).sort()[0]||r.deadline};
 }
 function submit(rows,ref){
   if(!rows.length||rows.some(x=>totals(x).state!=='待报送')||new Set(rows.map(x=>x.id)).size!==rows.length)throw Error('请选择尚未报送的申请');
   const batches=new Map();
   for(const row of rows){
    if(!batches.has(row.carrier))batches.set(row.carrier,uid('BS'));
    row.submission=batches.get(row.carrier);row.reference=ref;
    note(row,row.group?'单团询价':'登记报送',row.carrier+' · '+row.submission+' · '+ref);
   }
   return batches;
 }
 function replyDefaults(r){
   const left=totals(r).remaining,approved=r.replies.length||r.group?left:Math.floor(left*.8)||1;
   return {out:r.out,back:r.back,date:r.date,returnDate:r.returnDate,cabin:r.cabin,approved,waiting:left-approved,price:3200,
     decisionDue:r.deadline,cutoff:add(r.date,-21),rosterDue:add(r.date,-14),issueDue:add(r.date,-7),
     firstDue:add(r.date,-45),secondDue:add(r.date,-25),finalDue:add(r.date,-7),first:300,second:500,
     terms:'出票率 80%，退位损失按确认件核实（演示）',basis:'航司批复（演示）'+(r.replies.length+1)};
 }
 function reply(r,d){
   const {remaining}=totals(r);
   if(!r.submission||r.cancelled||!remaining)throw Error('没有待批复或候补数量');
   if(!count(d.approved)||!count(d.waiting)||+d.approved + +d.waiting>remaining)throw Error('批位和继续候补合计不能超过本次待批数量');
   if(!d.basis||r.replies.some(x=>x.basis===d.basis&&x.out===d.out&&x.date===d.date))throw Error('请核对航司批复编号，同一航班不能重复登记同一回复');
   const agreement=M.agreements.find(a=>a.supplier===r.carrier&&a.flights.includes(d.out)&&a.flights.includes(d.back));
   if(!agreement||!agreement.types.includes(r.group?'单团位':'系列位')||flight(d.out).from!==flight(r.out).from||flight(d.out).to!==flight(r.out).to||d.out===d.back)throw Error('批复须为申请航司和对应往返航线');
   if(!M.validDate(d.date)||!M.validDate(d.returnDate)||d.returnDate<d.date)throw Error('请核对实际航期');
   if(+d.approved&&(!(+d.price>0)||!(+d.first>=0&&+d.second>=0)||+d.first + +d.second>+d.price))throw Error('两次押金总额不能超过每席采购价');
   if(+d.approved){
     if(r.group&&(d.date!==r.date||d.returnDate!==r.returnDate||d.out!==r.out||d.back!==r.back))throw Error('实际航期与来源团期不同，请核实团期后再登记');
     const dates=[d.firstDue,d.secondDue,d.finalDue,d.rosterDue,d.issueDue,d.cutoff];
     if(!d.cabin||!M.validDate(d.decisionDue)||dates.some(t=>!M.validDate(t)||t>d.date)||d.firstDue>d.secondDue||d.secondDue>d.finalDue||d.rosterDue>d.issueDue)throw Error('请核对舱位、付款顺序和各截止日');
   }
   const line={...d,id:uid('PF'),approved:+d.approved,waiting:+d.waiting,agreement:agreement.id,keep:+d.approved?null:0};
   r.replies.push(line);
   note(r,'登记批复',d.out+' · 批 '+d.approved+' 席，候补 '+d.waiting+' 席 · '+d.basis);return line;
 }
 function decide(r,x,qty,reason){
   if(!r.replies.includes(x)||x.keep!=null||!count(qty)||+qty>x.approved)throw Error('仅可对待取舍的批复确认一次，保留量不得超过批位');
   x.keep=+qty;x.reason=reason;x.decidedBy=r.owner;
   note(r,'产品确认',x.id+' · 保留 '+qty+' 席，放弃 '+(x.approved-qty)+' 席 · '+reason,r.owner);
 }
 function stop(r){
   const s=totals(r);
    if(r.closed||r.cancelled)throw Error('已办结的记录不能重复处理');
   if(!r.submission||!r.replies.length)r.cancelled=true;
   else if(s.waiting)r.waitClosed=true;
   else throw Error('当前没有可撤回的申请或候补');
   note(r,r.cancelled?'撤回申请':'终止候补',(s.waiting||r.qty)+' 席',r.owner);
 }
 function transfer(r,x,records,evidence){
   if(!r.replies.includes(x)||x.keep<=0||x.purchase||records.some(a=>a.replyId===x.id))throw Error('仅已确认保留且未转采购的批复可转一次');
   const qty=x.keep,amount=price=>Math.round(price*qty*100)/100;
   const first=amount(x.first),second=amount(x.second),balance=Number((amount(x.price)-first-second).toFixed(2));
   const raw={company:r.company,type:r.group?'单团位':'系列位',supplier:r.carrier,agreement:x.agreement,currency:'CNY',
    out:x.out,back:x.back,date:x.date,returnDate:x.returnDate,cabin:x.cabin,qty,price:+x.price,markup:0,cutoff:x.cutoff,
    rosterDue:x.rosterDue,issueDue:x.issueDue,returnTerms:x.terms,evidence,requestId:r.id,replyId:x.id,groupNo:r.group,requestedGroup:r.requestedGroup,
    confirmedSeats:qty,requestDepartment:r.department,requestProduct:r.productId,requestOwner:r.owner,
    payments:[{name:'一押',date:x.firstDue,amount:first},{name:'二押',date:x.secondDue,amount:second},
      {name:'尾款',date:x.finalDue,amount:balance}].filter(p=>p.amount>0)};
   const errors=M.validate(raw,records);if(errors.length)throw Error(errors.join('，'));
   const rec=M.make(raw,'待确认');
   records.unshift(rec);x.purchase=rec.id;x.evidence=evidence;note(r,'转采购',rec.id+' · '+qty+' 席 · '+evidence);return rec;
 }
 function save(rows){sessionStorage.setItem(key,JSON.stringify(rows));}
 function load(){
   const rows=JSON.parse(sessionStorage.getItem(key)||'[]');
   return Array.isArray(rows)?rows:[];
 }
  function schedule(no,id,date,back,capacity=30,dept=department(id),owner){
   const p=product(id);return {no,productId:id,department:dept,owner:owner||p.owner,company:M.company,date,returnDate:back,
     out:p.out,back:p.back,capacity:Number(capacity),plan:p.plan};
 }
 function groupOptions(r){
   const p=product(r.requestProduct)||product(r.groups?.[0]?.productId)||M.products.find(p=>p.out===r.out&&p.back===r.back);
   if(!p)return [];
   const groups=(r.groups||[]).map(g=>({...schedule(g.no,p.id,g.date,g.returnDate,g.qty,g.department||department(p.id),g.owner),out:r.out,back:r.back,plan:g.plan||p.plan}));
   if(r.groupNo)groups.push(r.requestedGroup||{...schedule(r.groupNo,p.id,r.date,r.returnDate,r.groupCapacity||r.qty,r.requestDepartment,r.requestOwner),out:r.out,back:r.back});
   // 已有团期示例只在对应航期出现，其他日期使用按机位建团的实际结果。
   const plan=defaults(p.id),day=plan.date;
   if(!r.groupNo&&r.date===day&&r.returnDate===add(day,p.days-1)&&r.out===plan.out&&r.back===plan.back){
     groups.push({...schedule(p.id+day.replaceAll('-','')+'001',p.id,day,r.returnDate),out:r.out,back:r.back});
     if(p.id==='EU')groups.push(schedule('EU'+day.replaceAll('-','')+'002',p.id,day,r.returnDate,30,'欧洲二部'));
   }
   return Array.from(new Map(groups.map(g=>[g.no,g])).values());
 }
 function scheduleLink(g){
   return '../../tour/schedules-detail.html?'+new URLSearchParams({type:'group',scheduleNo:g.no,product:product(g.productId).name,package:g.plan,plannedDepart:g.date,plannedReturn:g.returnDate,tab:'resource'});
 }
 function compatible(r,a,g,history=false){
   return (r.status==='执行中'||history&&r.status==='已关闭')&&a.kind==='部门额度'&&a.name===g.department&&(!a.product||a.product===g.productId)&&(!r.requestProduct||r.requestProduct===g.productId)&&
    r.company===g.company&&(!r.groupNo||r.groupNo===g.no)&&g.date===r.date&&g.returnDate===r.returnDate&&g.out===r.out&&g.back===r.back;
 }
 return {today,defaults,department,departments,flight,product,totals,create,submit,replyDefaults,reply,decide,stop,transfer,load,save,
   schedule,groupOptions,scheduleLink,compatible};
});
