/* 航服原型：订单 / 名单版本 / 人段出票。只保存本标签页航服办理记录。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.AirOrders=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const Template=typeof module==='object'&&module.exports?require('./air-template-model.js'):window.AirTemplate;
const displayName=value=>({'BSP散票':'散客票','第三方票代':'其他供应商资源'}[value]||value);
// 票种按客户的购买方式判断。历史包机单保留原记录和协议，名单人数不决定票种。
function orderType(o){
 if(o.type==='包机票'){
   if(o.charterUse==='余位散卖')return '散客票';
   if(o.charterUse==='内部团队供票'||o.charterUse==='外部客户分销')return '团队票';
   return o.customerType==='散客'&&!o.group&&!o.externalGroup?'散客票':'团队票';
 }
 return displayName(o.type);
}
function seatSource(o){
 if(o.type==='包机票'||o.charterVersion||o.source==='包机协议')return '包机机位';
 if(o.seat||o.teamIntake?.allocation)return '团队机位';
 return '临时采购';
}
const company='北京凯撒航空服务有限公司', key='caesar-air-orders-v1';
const copy=x=>JSON.parse(JSON.stringify(x)), money=x=>Math.round(Number(x)*100)/100;
const airports={XMN:['厦门高崎','内地'],PEK:['北京首都','内地'],PKX:['北京大兴','内地'],SHA:['上海虹桥','内地'],PVG:['上海浦东','内地'],CAN:['广州白云','内地'],CTU:['成都双流','内地'],SZX:['深圳宝安','内地'],HGH:['杭州萧山','内地'],XIY:['西安咸阳','内地'],SYX:['三亚凤凰','内地'],HKG:['香港','港澳台'],MFM:['澳门','港澳台'],TPE:['台北桃园','港澳台'],KIX:['大阪关西','境外'],NRT:['东京成田','境外'],FRA:['法兰克福','境外'],CDG:['巴黎戴高乐','境外'],MLE:['马累','境外'],SIN:['新加坡','境外']};
const roles={superadmin:{name:'超级管理员',id:'superadmin',kind:'superadmin',company,cost:true,write:true},ticket:{name:'票务经办',company,cost:true,write:true},sales:{name:'销售顾问',company,cost:false,write:false,source:'KS20260704001'},operator:{name:'本团计调',company,cost:false,write:false,group:'EU20260715001'},other:{name:'其他公司',company:'上海凯撒旅游',cost:false,write:false}};
const templates=['中国国际航空','中国东方航空','中国南方航空','海南航空','四川航空','深圳航空','厦门航空','吉祥航空','法国航空','土耳其航空','卡塔尔航空','阿联酋航空'];
const seats=[{id:'AIR-BLK-20260618-001',name:'日本关西 · 11月20日 · 系列位',type:'团队票',from:'PEK',to:'KIX',date:'2026-11-20',flight:'CA927',back:'2026-11-26',backFlight:'CA928',remaining:20,supplier:'中国国际航空',currency:'CNY'}, {id:'AIR-EU-20261120',name:'欧洲经典 · 11月20日 · 单团位',type:'团队票',from:'PEK',to:'FRA',date:'2026-11-20',flight:'CA931',back:'2026-12-01',backFlight:'CA932',remaining:30,supplier:'中国国际航空',currency:'CNY'}, {id:'AIR-CH-20261212',name:'马尔代夫 · 12月12日 · 包机位',type:'包机票',from:'PEK',to:'MLE',date:'2026-12-12',flight:'HU7995',back:'2026-12-17',backFlight:'HU7996',project:'CH20261212001',agreement:'HU-CH-2026-01',remaining:29,supplier:'海南航空',currency:'CNY'}, {id:'AIR-EU-20260715',name:'欧洲经典 · 7月15日 · 单团位',type:'团队票',from:'PEK',to:'CDG',date:'2026-07-15',flight:'CA937',back:'2026-07-26',backFlight:'CA938',remaining:30,supplier:'中国国际航空',currency:'CNY'}];
function person(id,name='张建国'){return {id,name,english:name==='李梅'?'LI/MEI':'ZHANG/JIANGUO',docType:'护照',docNo:'E'+String(10000000+Number(id.replace(/\D/g,'')||1)%90000000),birth:'1988-05-20',expiry:'2031-05-20',gender:name==='李梅'?'女':'男',phone:'13800138000',nationality:'中国',origin:'PEK',cabin:'经济舱',meal:'普通餐'};}
function leg(id='L1',from='PEK',to='FRA',date='2026-11-20',flight='CA931'){return {id,from,to,date,flight,time:'',cabin:'经济舱',bookingCode:'',people:[]};}
function blank(){return {id:'',company,type:'BSP散票',customerType:'散客',customer:'',department:'',operator:'孙丽',group:'',sourceOrder:'',source:'BSP',supplier:'中国国际航空',carrier:'中国国际航空',account:'BSP结算账户',bookingPnr:'',bookingAirlineNo:'',seat:'',seatRequest:'',currency:'CNY',fare:'',tax:'',deduction:0,deductionBase:'票价',other:0,cost:'',sale:'',service:0,priceBasis:'',quoteUntil:'2026-12-31',terms:'现结',internalTerms:'按团供票结算',installments:[],received:0,credit:{valid:false,limit:0,used:0,until:''},supplierConfirmed:false,state:'草稿',legs:[leg()],people:[],tickets:[],roster:{sourceVersion:1,claimed:0,accepted:0,pending:null},history:[]};}
// 团队建单的只读演示来源。选取仅改变本单，不扣减采购库存、不回写销售订单。
// 日本采购的20席是部门未下分额度；本团40席已占用40席，不能作为本团可用20席。
const teamGroups=[
  {id:'EU20261120001',name:'欧洲经典12天',saleState:'销售中',department:'欧洲部',customer:'北京凯撒国际旅行社',seat:'AIR-EU-20261120',allocated:30,occupied:0},
  {id:'JP-20261120-001',name:'日本关西深度游7天',saleState:'销售中',department:'日本产品部',customer:'北京凯撒国际旅行社',seat:'AIR-BLK-20260618-001',allocated:40,occupied:40}
];
const teamSales=[
  {id:'KS20261102001',group:'EU20261120001',customer:'张建国',people:[{...person('KS20261102001-T1'),docNo:'E86112001'},{...person('KS20261102001-T2','李梅'),docNo:'E86112002'}]},
  {id:'KS20261102002',group:'EU20261120001',customer:'王强',people:[{...person('KS20261102002-T1','王强'),english:'WANG/QIANG',docNo:'E86112003'},{...person('KS20261102002-T2','赵敏'),english:'ZHAO/MIN',docNo:'E86112004'}]},
  {id:'KS20261101001',group:'JP-20261120-001',customer:'周伟',people:[{...person('KS20261101001-T1','周伟'),english:'ZHOU/WEI',docNo:'E86112101'}]}
];
const businessDay=()=>new Date().toLocaleDateString('sv-SE');
// 团期、来源销售单和分配使用同一组新编号。原团和原机位留给历史订单。
function addTeamSample(day){
 if(day<=seats[1].date)return;
 const [year,month]=day.split('-').map(Number);
 const date=new Date(Date.UTC(year,month-1+(day.slice(8)>'20'?1:0),20));
 const out=date.toISOString().slice(0,10),stamp=out.replaceAll('-','');
 date.setUTCDate(date.getUTCDate()+11);
 const seat={...seats[1],id:'AIR-EU-'+stamp,name:'欧洲经典 · '+out+' · 单团位',date:out,back:date.toISOString().slice(0,10),remaining:36,publicAvailable:6};
 const group={...teamGroups[0],id:'EU'+stamp+'001',seat:seat.id};
 seats.push(seat);
 teamGroups.push(group);
 teamSales.slice(0,2).forEach((source,i)=>{
  const id='KS'+stamp+'00'+(i+1);
  teamSales.push({...source,id,group:group.id,people:source.people.map((p,j)=>({...p,id:id+'-T'+(j+1)}))});
 });
}
addTeamSample(businessDay());
function availableGroups(){
 const day=businessDay();
 return teamGroups.filter(g=>seats.some(s=>s.id===g.seat&&s.date>=day)&&g.saleState==='销售中');
}
function hasSource(o){return !!(o.sourceOrder||o.sourceOrders?.length);}
function teamClearQuote(o){delete o.fareLines;Object.assign(o,{bookingPnr:'',bookingAirlineNo:'',account:'',fare:'',tax:'',cost:'',sale:'',service:0,other:0,priceBasis:'',installments:[],supplierConfirmed:false,received:0,credit:{valid:false,limit:0,used:0,until:''}});}
function teamReset(o){teamClearQuote(o);
  if(o.onDemand)for(const k of ['externalGroup','airGroup','departOn','returnOn','productName','clientCategory','copyFrom','requestLegs','tripKind','counts'])delete o[k];
  delete o.coveredTravelers;delete o.requestedSale;Object.assign(o,{group:'',sourceOrder:'',sourceOrders:[],department:'',customer:'',seat:'',seatRequest:'',supplier:'',carrier:'',legs:[leg('L1','','','','')],people:[],tickets:[],roster:{sourceVersion:1,claimed:0,accepted:0,pending:null}});}
function teamMode(o,mode){if(!['按团期','按销售订单','外部委托'].includes(mode))throw Error('请选择建单来源');teamReset(o);Object.assign(o,{teamSourceMode:mode,customerType:mode==='外部委托'?'同行':'内部',source:'航司平台',terms:'预付'});}
function teamRequest(o){const g=teamGroups.find(g=>g.id===o.group),s=seats.find(s=>s.id===g?.seat);return s?s.from+' → '+s.to+'，'+s.date+'出发 / '+s.back+'返回，'+o.people.length+'人':'';}
// 按原销售单和旅客识别，联运与往返分段核对。修改本单时排除它自己。
function sameFlight(a,b){
  return !!(a.date&&a.from&&a.to&&a.date===b.date&&a.from===b.from&&a.to===b.to&&(!a.flight||!b.flight||a.flight===b.flight));
}
function coverage(o,sale,orders=[]){
  const others=orders.filter(x=>x.id!==o.id&&x.type==='团队票'&&x.customerType==='内部'&&x.company===o.company&&x.group===o.group&&!['已取消','已作废'].includes(x.state));
  const legs=o.legs.filter(l=>!l.additional);
  return sale.people.map(p=>{
    const booked=others.filter(x=>x.people.some(y=>y.id===p.id&&(y.sourceOrder||x.sourceOrder)===sale.id));
    const remaining=legs.filter(l=>!booked.some(x=>x.legs.some(b=>legHasPerson(b,p.id)&&sameFlight(b,l))));
    return {p,remaining,booked:booked.filter(x=>x.legs.some(b=>legHasPerson(b,p.id)&&legs.some(l=>sameFlight(b,l))))};
  });
}
function teamSelectOrders(o,ids,orders=[]){
  const rows=teamSales.filter(s=>ids.includes(s.id)&&s.group===o.group);
  if(rows.length!==new Set(ids).size||o.teamSourceMode==='按销售订单'&&rows.length>1)throw Error('只能选择本团的来源销售订单');
  const old=new Map(o.people.map(p=>[p.id,p])),selected=[],excluded=[];
  for(const sale of rows){
    for(const item of coverage(o,sale,orders)){
      if(item.remaining.length)selected.push({...item,source:sale.id});
      else excluded.push(item.p.id);
    }
  }
  o.sourceOrders=[...new Set(selected.map(x=>x.source))];
  o.sourceOrder=o.sourceOrders.length===1?o.sourceOrders[0]:'';
  o.coveredTravelers=excluded;
  o.people=selected.map(({p,source})=>({...copy(p),...(old.has(p.id)?{meal:old.get(p.id).meal,origin:old.get(p.id).origin}:{}),sourceOrder:source}));
  for(const l of o.legs){
    if(l.additional){l.people=l.people.filter(id=>o.people.some(p=>p.id===id));continue;}
    const people=selected.filter(x=>x.remaining.includes(l)).map(x=>x.p.id);
    if(people.length===o.people.length){l.people=[];delete l.peopleMode;}
    else {l.peopleMode='selected';l.people=people;}
  }
  o.tickets=[];o.roster={sourceVersion:1,claimed:0,accepted:0,pending:null};
  if(!o.seat)o.seatRequest=teamRequest(o);
}
function teamSelectGroup(o,id,orderId,orders=[]){
  const g=teamGroups.find(g=>g.id===id);teamReset(o);if(!g)return;
  Object.assign(o,{group:g.id,department:g.department,customer:g.customer,customerType:'内部',requestedSale:orderId||''});
  const s=seats.find(s=>s.id===g.seat);o.legs=[leg('L1',s.from,s.to,s.date,s.flight),leg('L2',s.to,s.from,s.back,s.backFlight)];
  teamSelectOrders(o,orderId?[orderId]:teamSales.filter(s=>s.group===id).map(s=>s.id),orders);
  if(o.onDemand)return;
  const quota=teamQuota(o,orders);
  if(o.people.length&&quota?.available>=o.people.length)teamSelectSeat(o,quota.id,orders);
}
function teamSelectOrder(o,id,orders=[]){const s=teamSales.find(s=>s.id===id);teamSelectGroup(o,s?.group||'',s?.id,orders);}
function teamQuota(o,orders=[],today=businessDay()){
  const g=teamGroups.find(x=>x.id===o.group),s=seats.find(x=>x.id===g?.seat);
  if(!s||o.customerType!=='内部'||o.company!==company||o.currency!==s.currency)return null;
  const used=orders.filter(x=>x.id!==o.id&&x.type==='团队票'&&x.company===o.company&&x.group===o.group&&x.customerType==='内部'&&x.seat===s.id&&!['已取消','已作废','草稿'].includes(x.state));
  const occupied=g.occupied+used.reduce((n,x)=>n+x.people.length,0);
  return {...s,allocated:g.allocated,occupied,available:s.date<today?0:Math.max(0,g.allocated-occupied)};
}
// 城市、机场名称和机场三字码都可用来核对同一航线。
function matchesSeatRoute(o,seat){
 const leg=o.requestLegs?.[0]||o.legs.find(l=>!l.additional);
 const match=(value,code)=>!value||value.trim().toUpperCase()===code||!!airports[code]?.[0].includes(value.trim());
 if(!leg)return true;
 const [out,back]=o.requestLegs||[];
 return match(leg.from,seat.from)&&match(leg.to,seat.to)&&
   (!out?.date||out.date===seat.date)&&(!back?.date||back.date===(seat.returnDate||seat.back));
}
function teamSeatOptions(o,today=businessDay(),orders=[]){
  if(o.teamSourceMode==='外部委托')return seats.filter(s=>s.type==='团队票'&&s.date>=today&&s.publicAvailable>0).map(s=>({...s,available:s.publicAvailable}));
  const quota=teamQuota(o,orders,today);return quota?.available?[quota]:[];
}
function teamSelectSeat(o,id,orders=[]){
  const s=teamSeatOptions(o,businessDay(),orders).find(s=>s.id===id);if(id&&!s)throw Error('该机位不在本次可用范围内');teamClearQuote(o);o.seat=id;o.seatRequest=id?'':teamRequest(o);o.supplier=s?.supplier||'';o.carrier=s?.supplier||'';
  if(s){o.currency=s.currency;
    const main=[leg('L1',s.from,s.to,s.date,s.flight),leg('L2',s.to,s.from,s.back,s.backFlight)];
    for(const l of main){
      const previous=o.legs.find(b=>!b.additional&&sameFlight(l,b));
      if(previous?.peopleMode==='selected'){l.peopleMode='selected';l.people=previous.people.slice();}
    }
    o.legs=[...main,...o.legs.filter(l=>l.additional)];
  }
  o.tickets=o.tickets.filter(t=>o.legs.some(l=>l.id===t.legId&&l.additional));
}
// 额外航段的人员只在团队名单中勾选；空选择不能解释为全团。
function legHasPerson(l,id){return l.peopleMode==='selected'?l.people.includes(id):!l.people.length||l.people.includes(id);}
function seatForLeg(o,l){
  if((o.charterVersion&&l.charterMain)||(o.type==='包机票'&&!l.additional&&o.seat))return {id:o.seat,supplier:o.supplier};
  if(o.type!=='团队票'||l.additional)return null;
  const s=o.teamIntake?.seat||seats.find(s=>s.id===o.seat);if(!s)return null;
  return (l.from===s.from&&l.to===s.to&&l.date===s.date&&l.flight===s.flight||l.from===s.to&&l.to===s.from&&l.date===s.back&&l.flight===s.backFlight)?s:null;
}
function additionalLeg(id){return {...leg(id,'','','',''),additional:true,peopleMode:'selected',carrier:'',supplier:'',source:'航司平台'};}
function teamSourceErrors(o){
  if(o.type!=='团队票'||!o.teamSourceMode)return [];
  const e=[],external=o.teamSourceMode==='外部委托',g=teamGroups.find(g=>g.id===o.group),ids=o.sourceOrders||[];
  if(o.teamIntake){
    const plan=o.teamIntake;
    if(plan.company!==o.company||plan.currency!==o.currency||plan.customer!==o.customer||plan.customerId!==o.customerId||plan.group!==o.group||plan.externalGroup!==o.externalGroup)e.push('请按原委托的公司、客户、币种及团号建单');
    if(o.people.length!==plan.ids.length||o.people.some(p=>!plan.ids.includes(p.id)))e.push('本次名单与选定的委托人员不符');
    if(!external&&(!sourceCoverage(o)||o.people.some(p=>!plan.sources.includes(p.sourceOrder))))e.push('请核对每位乘客的来源销售单');
    if(plan.allocation&&(!o.seat||o.seat!==plan.record||o.people.length>plan.count))e.push('机位批次或本单人数超过认领范围');
    return e;
  }
  if(external){if(o.group||ids.length||o.sourceOrder||o.customerType==='内部')e.push('外部委托不关联内部团期及销售订单');}
  else{
    if(!g)e.push('请选择内部供票团期');
    if(g&&/停售|关闭|取消|终止|未开放|筹备/.test(g.saleState||''))e.push('所选团期已停售或取消，不能新增供票');
    if(!ids.length)e.push('请选择本次供票的来源销售订单');
    if(o.teamSourceMode==='按销售订单'&&ids.length!==1)e.push('按销售订单建单须选择一笔来源订单');
    if(ids.some(id=>!teamSales.some(s=>s.id===id&&s.group===o.group)))e.push('来源销售订单不属于本团');
    if(g&&(o.customer!==g.customer||o.department!==g.department||o.customerType!=='内部'))e.push('结算客户及产品部门须与团期一致');
    const allowed=teamSales.filter(s=>ids.includes(s.id)).flatMap(s=>s.people.map(p=>p.id));
    if(o.people.some(p=>!allowed.includes(p.id))||allowed.some(id=>!o.people.some(p=>p.id===id)&&!o.coveredTravelers?.includes(id)&&!o.reductions?.some(r=>r.ids.includes(id))))e.push('本单名单须与所选销售订单一致');
  }
  if(o.seat){const s=teamSeatOptions(o).find(s=>s.id===o.seat);if(!s||(o.requestedCount||o.people.length)>s.available)e.push('本单人数超过可用机位，或机位不属于本次来源');}
  return e;
}
const teamSource={coverage,sameFlight,quota:teamQuota,availableGroups,groups:teamGroups,sales:teamSales,mode:teamMode,selectGroup:teamSelectGroup,selectOrder:teamSelectOrder,selectOrders:teamSelectOrders,seatOptions:teamSeatOptions,selectSeat:teamSelectSeat,clearQuote:teamClearQuote,errors:teamSourceErrors};
function receivedTotal(o){const F=typeof window!=='undefined'?window.AirFunds:null;if(!F)return Number(o.received||0);const db=F.load();F.syncOrders(db,[o],window.AirBusiness?.load());return F.received(db,F.get(db,'orders',o.id));}
function totals(o){const sale=o.sale===''?null:money(o.sale),cost=o.cost===''?null:money(o.cost),n=o.people.length;return {sale: sale===null?null:money(sale+Number(o.service||0)),cost,margin:sale===null||cost===null?null:money(sale+Number(o.service||0)-cost),unpaid:sale===null?null:money(Math.max(0,sale+Number(o.service||0)-receivedTotal(o))),people:n,issued:o.people.filter(p=>o.tickets.filter(t=>t.personId===p.id).length>0&&o.tickets.filter(t=>t.personId===p.id).every(t=>t.state==='已出票')).length};}
function geo(legs){const kinds=new Set();for(const l of legs){const a=airports[l.from],b=airports[l.to];if(!a||!b)return '待核机场';kinds.add(a[1]==='境外'||b[1]==='境外'?'国际':a[1]==='港澳台'||b[1]==='港澳台'?'港澳台':'国内');}return kinds.size>1?'混合':Array.from(kinds)[0]||'待核机场';}
function syncTickets(o){const old=new Map(o.tickets.map(t=>[t.personId+'|'+t.legId,t]));o.tickets=o.legs.flatMap(l=>o.people.filter(p=>legHasPerson(l,p.id)).map(p=>old.get(p.id+'|'+l.id)||{personId:p.id,legId:l.id,pnr:l.additional?'':o.bookingPnr||'',airlineNo:l.additional?'':o.bookingAirlineNo||'',ticket:'',state:'未出票',reason:'',cabin:l.cabin||p.cabin,bookingCode:l.bookingCode||l.bookingClass||'',meal:p.meal||'普通餐'}));}
const docTypes=['身份证','护照','港澳通行证','台湾通行证','其他证件','其他出入境证件'];
const identityFields={name:'姓名',english:'英文姓名',docType:'证件类型',docNo:'证件号码',birth:'出生日期',expiry:'证件有效期',gender:'性别',nationality:'国籍'};
const personFields={...identityFields,phone:'手机号',origin:'联运出发地',cabin:'默认舱位',meal:'默认餐食'};
const orderFields={issueBy:'最晚出票时间',costBasis:'采购成本依据',bookingPnr:'PNR订座编号',bookingAirlineNo:'航司订单号',type:'业务类型',quoteUntil:'报价有效期',internalTerms:'内部供票方式',deductionBase:'扣点基数',customer:'结算客户',customerType:'客户类型',operator:'经办人',department:'产品部门',sourceOrder:'来源销售订单',sourceOrders:'来源销售订单范围',teamSourceMode:'建单来源',group:'团号',currency:'币种',source:'采购来源',supplier:'供应商',carrier:'承运航司',account:'结算账户',seat:'机位',seatRequest:'机位需求',fare:'票价',tax:'税费',cost:'采购成本',sale:'销售价',service:'服务费',deduction:'政策扣点',other:'其他费用',priceBasis:'价格依据',terms:'结算条件'};
const actors={superadmin:'超级管理员',ticket:'孙丽 · 票务经办（演示）',operator:'本团计调（演示岗位）',sales:'销售顾问（演示岗位）',system:'系统演示样例'};
function changes(before,after,fields,prefix=''){return Object.entries(fields).filter(([k])=>String(before?.[k]??'')!==String(after?.[k]??'')).map(([k,label])=>({field:k,label:prefix+label,before:before?.[k]??'',after:after?.[k]??''}));}
function rosterDiff(before,after){return [...new Set([...before,...after].map(p=>p.id))].flatMap(id=>{const a=before.find(p=>p.id===id),b=after.find(p=>p.id===id),items=changes(a,b,personFields);return !a||!b||items.length?[{id,name:b?.name||a.name,kind:!a?'新增':!b?'移除':'变更',changes:items}]:[];});}
function protectedPerson(o,id){return o.tickets.some(t=>t.personId===id&&['已出票','结果待查'].includes(t.state));}
function log(o,text,role='system',details={}){o.history||=[];o.history.unshift({time:new Date().toLocaleString('zh-CN'),who:actors[role]||role,text,version:o.roster?.sourceVersion,...copy(details)});}
function orderChanges(before,after){return [...changes(before,after,orderFields),...rosterDiff(before?.people||[],after.people).flatMap(p=>p.changes.map(c=>({...c,label:p.name+' / '+c.label}))),...[...new Set([...(before?.legs||[]),...after.legs].map(l=>l.id))].flatMap(id=>changes(before?.legs.find(x=>x.id===id),after.legs.find(x=>x.id===id),{date:'日期',time:'起飞时间',flight:'航班',from:'出发机场',to:'到达机场',cabin:'舱位',bookingCode:'订座舱位代码'},'航段 '+id+' / '))];}
function savePerson(o,id,values,services,reason,role='ticket'){assertWrite(o,role);if(sourceDemandOpen(o))throw Error('请先核对或退回供票需求，避免覆盖资料');if(o.roster.pending)throw Error('有待核对来源名单，请先核对或退回，避免覆盖两个版本');if(!reason?.trim())throw Error('请填写修改原因或依据');const next=copy(o),p=next.people.find(x=>x.id===id);if(!p)throw Error('乘客不存在');Object.keys(personFields).forEach(k=>{if(values[k]!==undefined)p[k]=String(values[k]).trim();});if(!p.name)throw Error('姓名不能为空');if(p.docNo&&next.people.some(x=>x.id!==id&&x.docType===p.docType&&x.docNo===p.docNo))throw Error('证件号码与其他乘客重复');for(const u of services){const t=next.tickets.find(t=>t.personId===id&&t.legId===u.legId);if(!t)throw Error('航段不属于本乘客');t.cabin=u.cabin;t.meal=u.meal;}protectIssued(o,next);const diff=[...changes(o.people.find(p=>p.id===id),p,personFields),...services.flatMap(u=>changes(o.tickets.find(t=>t.personId===id&&t.legId===u.legId),u,{cabin:'舱位',meal:'餐食'},o.legs.find(l=>l.id===u.legId).flight+' / '))];if(!diff.length)return false;const before=copy(o.people);o.people=next.people;o.tickets=next.tickets;o.roster.sourceVersion=Math.max(o.roster.sourceVersion,o.roster.latestVersion||0)+1;o.roster.latestVersion=o.roster.sourceVersion;o.roster.claimed=hasSource(o)?0:o.roster.sourceVersion;o.roster.accepted=0;log(o,'修订 '+p.name+' 资料，待重新核对及接收',role,{basis:reason.trim(),changes:diff,beforePeople:before,afterPeople:copy(o.people)});return true;}
function rejectSource(o,reason,role){if(!(canEdit(o,role)||role==='operator'&&canSee(o,role)))throw Error('仅本团计调或票务可退回名单');if(!o.roster.pending||!reason?.trim())throw Error('请填写退回原因');const version=o.roster.sourceVersion;log(o,'退回来源名单第'+version+'版，保留已核对资料',role,{basis:reason.trim(),changes:rosterDiff(o.people,o.roster.pending).flatMap(p=>p.changes.map(c=>({...c,label:p.name+' / '+c.label}))),beforePeople:copy(o.people),afterPeople:copy(o.roster.pending)});o.roster.latestVersion=Math.max(version,o.roster.latestVersion||0);o.roster.sourceVersion=o.roster.currentVersion||o.roster.claimed||o.roster.accepted||1;o.roster.pending=null;}

function seed(){const a=blank();Object.assign(a,{id:'HF20261017001',customerType:'内部',customer:'北京凯撒国际旅行社',department:'欧洲部',group:'EU20260715001',sourceOrder:'KS20260704001',type:'团队票',source:'航司平台',account:'国航平台 P01',seat:seats[3].id,fare:14000,tax:2000,cost:16000,sale:16400,priceBasis:'国航团队确认报价 Q-1017',terms:'账期',credit:{valid:true,limit:100000,used:20000,until:'2026-12-31'},supplierConfirmed:true,state:'待出票',people:[person('KS20260704001-T1'),person('KS20260704001-T2','李梅')],legs:[leg('L1','PEK','CDG','2026-07-15','CA937'),leg('L2','CDG','PEK','2026-07-26','CA938')],roster:{sourceVersion:2,claimed:1,accepted:1,pending:[person('KS20260704001-T1'),{...person('KS20260704001-T2','李梅'),docNo:'',meal:'素食'}]}});syncTickets(a);log(a,'接收销售订单 KS20260704001 名单第1版；第2版待计调核对');
const b=blank();Object.assign(b,{id:'HF20261017002',customer:'华远科技有限公司',customerType:'企业',fare:1200,tax:180,cost:1380,sale:1500,service:50,priceBasis:'BSP报价 Q-1002',state:'待出票',supplierConfirmed:true,roster:{sourceVersion:1,claimed:1,accepted:1,pending:null},people:[{...person('P3','王强'),english:'WANG/QIANG',docType:'身份证',docNo:'110101198805200011'}],legs:[leg('L1','PEK','SHA','2026-11-21','CA1501')]});syncTickets(b);
const c=copy(b);Object.assign(c,{id:'HF20261017003',customer:'张建国',customerType:'散客',received:1550,state:'出票中',people:[person('P4'),person('P5','李梅')],sale:3000,service:100,received:3100});syncTickets(c);c.tickets[0]={...c.tickets[0],state:'已出票',ticket:'9991234567890',pnr:'AB12CD',airlineNo:'CA1017001'};c.tickets[1].state='失败';c.tickets[1].reason='供应商返回：舱位不足';
const d=copy(b);Object.assign(d,{id:'HF20261017004',customer:'环游同行旅行社',customerType:'同行',type:'包机票',source:'包机协议',supplier:'海南航空',carrier:'海南航空',account:'海航包机账户',seat:seats[2].id,state:'待确认',terms:'预付',received:10000,sale:9600,cost:9000,fare:8200,tax:800,service:0,legs:[leg('L1','PEK','MLE','2026-12-12','HU7995'),leg('L2','MLE','PEK','2026-12-17','HU7996')],people:[person('P6','陈红')],supplierConfirmed:false});syncTickets(d);
const e=copy(b);Object.assign(e,{id:'HF20261017005',customer:'李梅',customerType:'散客',state:'出票中',received:1550,people:[person('P7','李梅')]});syncTickets(e);e.tickets[0].state='结果待查';e.tickets[0].pnr='UNKNOWN';e.tickets[0].reason='请求超时，尚无确定回执';
const f=copy(b);Object.assign(f,{id:'HF20261017006',customer:'待补结算客户',state:'草稿',sale:'',cost:1200,priceBasis:'日报导入待核',people:[person('P8','周伟')]});syncTickets(f);
const g=copy(b);Object.assign(g,{id:'HF20261017007',customer:'张建国',customerType:'散客',received:1550,state:'已出票',people:[person('P9')]});syncTickets(g);g.tickets[0]={...g.tickets[0],state:'已出票',ticket:'9991234567899',pnr:'XY78ZA',airlineNo:'CA1017007'};
return {orders:[a,b,c,d,e,f,g],batches:[],transactions:[]};}
function canSee(o,role='ticket'){if(role==='superadmin')return !!o;const r=roles[role]||roles.ticket;return o.company===r.company&&(!r.group||r.group===o.group)&&(!r.source||r.source===o.sourceOrder||!!o.sourceOrders?.includes(r.source));}
function orderStage(o){return ['草稿','待确认'].includes(o.state)?'待办理':o.state;}
function canEdit(o,role='ticket'){return canSee(o,role)&&!!roles[role]?.write;}
function assertWrite(o,role){if(!canEdit(o,role))throw Error('当前岗位无权办理此订单');}
function charterRules(){return typeof module==='object'&&module.exports?require('./air-charter-order-model.js'):window.AirCharterOrder;}
function sourceCoverage(o){
 if(o.sourceOrder)return true;
 return o.type==='团队票'&&o.people.length>0&&o.people.every(p=>p.sourceOrder&&o.sourceOrders?.includes(p.sourceOrder));
}
function lateRoster(o){return o.type==='团队票'&&o.teamSourceMode==='外部委托'&&!o.teamIntake&&o.rosterLater&&o.requestedCount>0;}
function validate(o){if(o.charterVersion)return charterRules().errors(o);const e=teamSourceErrors(o);if(!o.customer||o.customer==='待补结算客户')e.push('请选择结算客户');if(!o.operator)e.push('请填写经办人');if(o.customerType==='内部'&&!o.teamSourceMode&&(!o.department||!sourceCoverage(o)))e.push('内部供票须填写部门及来源销售订单');if(!lateRoster(o)&&!o.people.length)e.push('请先在乘客名单录入旅客');else if(o.requestedCount&&o.people.length!==Number(o.requestedCount)&&(!lateRoster(o)||o.people.length>o.requestedCount))e.push('购票需求 '+o.requestedCount+' 人，当前名单 '+o.people.length+' 人，请核对乘客名单');if(o.people.some(p=>!p.name))e.push('请补齐乘客姓名');if(!o.legs.length)e.push('至少填写1条行程');o.legs.forEach((l,i)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(l.date)||!l.flight||!l.from||!l.to||l.from===l.to)e.push('第'+(i+1)+'段日期、航班和机场不完整');if(l.additional&&!o.people.some(p=>legHasPerson(l,p.id)))e.push('第'+(i+1)+'段请在团队名单选择乘客');if(l.additional&&(!l.carrier||!l.supplier))e.push('第'+(i+1)+'段请补充航司及供票供应商');if(l.people.some(id=>!o.people.some(p=>p.id===id)))e.push('第'+(i+1)+'段存在不属于本单的乘客');});if(geo(o.legs)==='待核机场')e.push('有未知机场，请核对机场三字码');for(const f of ['fare','tax','cost','sale','service','other'])if(o[f]===''||!Number.isFinite(Number(o[f]))||Number(o[f])<0)e.push({fare:'票价',tax:'税费',cost:'预估采购成本',sale:'销售价',service:'服务费',other:'其他费用'}[f]+'须为非负金额');if(!o.priceBasis)e.push('请填写价格依据');if(!o.onDemand&&(!o.supplier||!o.carrier||!o.account))e.push('供应商、承运航司及结算账户须分别填写');if(!['CNY','USD','EUR'].includes(o.currency))e.push('请选择币种');if(!['现结','预付','账期'].includes(o.terms))e.push('请选择结算条件');if(!Number.isFinite(Number(o.deduction))||o.deduction<0||o.deduction>100)e.push('政策扣点须在0—100%');if(!o.onDemand&&o.type!=='BSP散票'&&!o.seat&&!o.seatRequest)e.push('请选择机位或填写待确认需求');if(o.type==='包机票'&&o.source!=='包机协议')e.push('使用包机机位须选择包机协议');const s=!o.teamIntake&&seats.find(s=>s.id===o.seat);if(s&&(s.type!==o.type||s.currency!==o.currency||s.supplier!==o.supplier||(o.requestedCount||o.people.length)>s.remaining||!o.legs.some(l=>l.date===s.date&&l.from===s.from&&l.to===s.to&&l.flight===s.flight)))e.push('机位类型、币种、供应商、航期或可用数量与本单不符');if(new Set(o.people.map(p=>p.id)).size!==o.people.length)e.push('乘客编号重复');const docs=o.people.filter(p=>p.docNo).map(p=>p.docType+'|'+p.docNo);if(new Set(docs).size!==docs.length)e.push('同证件乘客重复，请保留一个人员记录');o.installments.forEach(x=>{if(!x.date||!Number.isFinite(Number(x.amount))||Number(x.amount)<=0)e.push('分次收款的日期及金额不完整');});if(o.installments.length&&money(o.installments.reduce((n,x)=>n+Number(x.amount),0))!==totals(o).sale)e.push('分次收款合计须等于本单应收');return [...new Set(e)];}
function docGaps(p,o){const e=[];if(!p.docNo||!(/^[A-Z0-9]{5,30}$/i.test(p.docNo)))e.push('证件号码待补或有误');if(p.docType==='身份证'&&!/^\d{17}[0-9X]$/i.test(p.docNo))e.push('身份证须为18位');if(p.docType==='护照'&&(!p.english||!p.birth||!p.expiry))e.push('护照英文名、生日或有效期待补');if(p.expiry&&p.expiry<o.legs.map(l=>l.date).sort().at(-1))e.push('证件有效期不足行程日期');if(geo(o.legs)!=='国内'&&p.docType==='身份证')e.push('境外行程所需出入境证件待核');return e;}
function sourceDemandOpen(o){return (o.sourceDemands||[]).some(d=>['待计调核对','待票务接收','待退改办理','待取消办理'].includes(d.state));}
function issueLimit(o,day=businessDay()){
 if(!o.issueBy)return false;
 const time=new Date().toLocaleTimeString('en-GB',{hour12:false});
 return o.issueBy<day+'T'+time.slice(0,5);
}
function rosterPending(o){const r=o?.roster;return !!r&&!!(r.pending||r.claimed<r.sourceVersion||r.accepted<r.sourceVersion);}
function blockers(o,today=businessDay(),funding=null,business=typeof window!=='undefined'?window.AirBusiness?.load():null){const e=validate(o);if(lateRoster(o)&&!o.people.length)e.push('尚无乘客名单，请先补充本次出票的乘客资料');if(o.reductions?.some(x=>x.state==='待定损'))e.push('减人损失待确认');if(sourceDemandOpen(o))e.push('本单供票需求变更尚未办结');if(o.sourceConditionsPending)e.push('变更后的供应及供票报价待复核');if(!o.supplierConfirmed)e.push('供应确认未完成');if(!o.quoteAccepted&&o.quoteUntil&&o.quoteUntil<today)e.push('报价已过有效期');
 if(issueLimit(o,today))e.push('最晚出票时间已过，请核实新的订座时限');
 if(business?.changes?.some(c=>c.orderId===o.id&&c.repricing&&!c.effective&&['审批中','处理中'].includes(c.state)))e.push('报价变更尚未办结');
 if(rosterPending(o))e.push('当前名单版本尚未完成计调确认及票务接收');
 const F=typeof window!=='undefined'?window.AirFunds:null;
 if(!funding&&F){
   const db=F.load();F.syncOrders(db,[o],business);
   funding=F.creditCheck(db,o,today);
 }
 if(o.onDemand){
   if(!o.purchase)e.push('本单尚未登记采购');
   else if(o.purchase.parts?.some(p=>p.plan.reduce((n,x)=>n+Number(x.paid||0),0)+0.001<p.beforeIssue))e.push('部分采购尚未付足出票前应付金额');
   else if(Number(o.paid||0)<Number(o.purchase.beforeIssue))e.push('出票前应付 '+o.currency+' '+o.purchase.beforeIssue+'，已付 '+Number(o.paid||0));
 }else if(funding){if(!funding.allowed)e.push(...funding.reasons);}
 else if(o.retailSource){
   if(o.sourceOrder!==o.retailSource.no||!o.receiver||o.receiver!==o.retailSource.company||o.customer!==o.receiver)e.push('来源销售单或内部接收公司待核');
   if(!o.passNo)e.push('内部通行号待核，请从原单核对归属');
 }else{if(['现结','预付'].includes(o.terms)&&totals(o).unpaid>0)e.push('出票前款项未满足：尚差 '+o.currency+' '+totals(o).unpaid.toFixed(2));if(o.terms==='账期'&&(!o.credit.valid||o.credit.until<today||o.credit.limit-o.credit.used<totals(o).sale))e.push('账期授权、有效期或可用额度未满足');}return [...new Set(e)];}
function confirmOrder(o,role,proof='',acceptedBy=''){
 assertWrite(o,role);
 if(sourceDemandOpen(o)||o.sourceConditionsPending)throw Error('请先完成供票需求及变更后条件复核');
 if(!['草稿','待确认'].includes(o.state)||o.quoteAccepted||o.supplyAcceptance)throw Error('仅待办理的订单可以确认');
 checkBookingDate(o);
 const e=[...validate(o),...(o.charterVersion?charterRules().confirmIssues(o):[])];
 if(e.length)throw Error(e.join('；'));
 const date=businessDay();
 if(o.quoteUntil&&o.quoteUntil<date)throw Error('报价已失效，请修改资料并重新报价');
 if(issueLimit(o,date))throw Error('最晚出票时间已过，请重新核对订座');
 // 由经办人明确确认本笔交易。客户确认件与采购成本依据分别留在原单。
 const receipt={date,sale:Number(o.sale),service:Number(o.service||0),total:totals(o).sale,
   basis:o.priceBasis,currency:o.currency,until:o.quoteUntil,issueBy:o.issueBy||'',
   customer:o.customer,supplyProof:o.supplyProof||'',proof:(proof||o.priceBasis).trim(),acceptedBy:acceptedBy.trim(),operator:o.operator};
 if(!receipt.basis?.trim()||!receipt.proof)throw Error('请核对本笔报价和确认依据');
 if(o.type==='BSP散票'&&!o.charterVersion){
   o.quoteAccepted={...receipt,cost:Number(o.cost),costBasis:o.costBasis||''};
 }else{
   // 团队和包机按原供票约定、可售期及变更规则复核，不能沿用散客锁价放行。
   o.supplyAcceptance=receipt;
 }
 o.supplierConfirmed=true;o.state='待出票';refreshState(o);
 log(o,'确认订单',role,{basis:receipt.proof,changes:[
   ...(receipt.acceptedBy?[{label:'委托确认人',before:'',after:receipt.acceptedBy}]:[]),
   {label:'订单状态',before:'待办理',after:o.state}]});
}
// 出票前减人按旅客释放。挂原认领的往返票仍只占一个位置。
function reducible(o){
 if(o.charterVersion||o.type!=='团队票'||!['待确认','待出票','出票中'].includes(o.state)||sourceDemandOpen(o)||o.people.length<2)return [];
 return o.people.filter(p=>o.tickets.some(t=>t.personId===p.id)&&!o.tickets.some(t=>t.personId===p.id&&(t.ticket||['结果待查','已出票'].includes(t.state))));
}
function recordReduction(o,removed,note,role){
 const row={ids:removed.map(p=>p.id),names:removed.map(p=>p.name),source:removed.map(p=>p.sourceOrder).filter(Boolean),group:o.group||o.externalGroup,
  basis:note,qty:removed.length,allocation:o.teamIntake?.allocation||o.seat,originalSale:totals(o).sale,originalCost:totals(o).cost,
  state:'待定损',at:new Date().toLocaleString('zh-CN')};
 (o.reductions||=[]).push(row);
 log(o,'出票前减人 · '+row.names.join('、')+' · 释放 '+row.qty+' 席',role,{basis:note});
 return row;
}
function reduceBeforeIssue(o,d,role){
 assertWrite(o,role);
 const pending=o.reductions?.find(x=>x.state==='待定损');
 const person=reducible(o).find(p=>p.id===d.person);
 if(!pending&&!person)throw Error('请选本团未出票且无待查结果的旅客，整单请走取消');
 if(!d.basis?.trim())throw Error('请核实减人及供应商定损依据');
 const confirmed=d.state==='已确认';
 if(confirmed&&[d.sale,d.cost,d.loss,d.charge].some(v=>v===''||v==null||!Number.isFinite(Number(v))||Number(v)<0))throw Error('请核对余票金额、供应商损失及客户承担');
 const row=pending||recordReduction(o,[person],d.basis,role);
 if(!pending){
  o.people=o.people.filter(p=>p.id!==person.id);
  if(o.requestedCount){o.requestedCount=Math.max(o.people.length,o.requestedCount-1);delete o.counts;}
  o.tickets=o.tickets.filter(t=>t.personId!==person.id);
  o.legs=o.legs.filter(l=>{
    if(!l.people?.length)return true;
    l.people=l.people.filter(id=>id!==person.id);return l.people.length>0;
  });
  if(o.teamIntake)o.teamIntake.ids=o.people.map(p=>p.id);
  if(o.roster.pending)o.roster.pending=o.roster.pending.filter(p=>p.id!==person.id);
  if(o.tickets.every(t=>t.state==='已出票'))refreshState(o);
 }
 if(confirmed){
   Object.assign(row,{state:'已确认',sale:money(d.sale),cost:money(d.cost),charge:money(d.charge),loss:money(d.loss),evidence:d.basis,confirmedAt:new Date().toLocaleString('zh-CN')});
   o.sale=money(row.sale+row.charge);o.cost=money(row.cost+row.loss);o.costConfirmed=true;o.costBasis=d.basis;
   log(o,'减人定损确认 · 客户承担 '+row.charge+' · 供应商损失 '+row.loss,role,{basis:d.basis});
 }
 return row;
}

function cancelOrder(o,reason,role,result={}){
 assertWrite(o,role);
 const current=result.ticketResults||o.tickets,issued=o.tickets.some(t=>t.state==='已出票');
 if(current.some(t=>['已出票','结果待查'].includes(t.state))||issued&&(!result.ticketResults||current.length!==o.tickets.length||o.tickets.filter(t=>['已出票','结果待查'].includes(t.state)).some(t=>!current.some(x=>x.personId===t.personId&&x.legId===t.legId&&['已退票','已废票'].includes(x.state)))))throw Error('已有出票或待查结果，请从退改处理原票');
 if(!['草稿','待确认','待出票','出票中','已出票','已取消'].includes(o.state))throw Error('当前订单不能办理取消');
 if(o.cancellation?.state==='已确认')throw Error('取消结果已确认，请从结算调整办理，不重复定损');
 if(sourceDemandOpen(o))throw Error('请先核对来源供票需求');
 if(receivedTotal(o)>0&&!result.fundsReviewed)throw Error('本单已有收款，请先核对退款安排');
 if(!reason?.trim())throw Error('请填写取消原因');
 const state=result.state||'待定损';if(!['待定损','已确认'].includes(state))throw Error('请选择定损状态');
 if(state==='已确认'&&(!result.basis?.trim()||[result.sale,result.cost].some(v=>v===''||v==null||!Number.isFinite(Number(v))||Number(v)<0)))throw Error('请核对取消后最终客户费用、供应商损失和确认依据');
 const before=o.state,original=o.cancellation||{group:o.group||'',released:result.released??(o.seat||o.teamIntake?.allocation?Number(o.bookedSeats||o.requestedCount||o.people.length):0),allocation:o.teamIntake?.allocation||o.seat||'',originalSale:totals(o).sale,originalCost:o.cost};
 if(original.group!==(o.group||''))throw Error('取消损失必须保留原团号');
 o.cancellation={...original,state,sale:state==='已确认'?money(result.sale):null,cost:state==='已确认'?money(result.cost):null,basis:result.basis||'',reason:reason.trim(),refundPlan:result.refundPlan||original.refundPlan||'',time:original.time||new Date().toLocaleString('zh-CN'),issued};
 o.state='已取消';o.cancelReason=reason.trim();o.cancelTime=o.cancellation.time;
 log(o,'取消订单 · '+state+(state==='已确认'?'；客户费用 '+o.cancellation.sale+'，供应商损失 '+o.cancellation.cost:''),role,{basis:o.cancellation.basis||reason,changes:[{label:'订单状态',before,after:o.state}]});
}
function checkBookingDate(o){
 if(o.charterVersion)return charterRules().checkBooking(o);
 if(o.type==='BSP散票')return;
 const group=teamGroups.find(g=>g.id===o.group),day=businessDay();
 if(o.teamIntake){
   if(o.teamIntake.seat?.date<day||o.legs.some(l=>l.date<day))throw Error('原航期已过，请重新选择供票来源和机位');
   return;
 }
 if(seats.some(s=>(s.id===o.seat||s.id===group?.seat)&&s.date<day))throw Error('原航期已过，请重新选择供票来源和机位');
}
function submit(o,role,confirming=false){
 assertWrite(o,role);if(o.quoteAccepted)throw Error('已确认报价请在原单申请调价');
 if(sourceDemandOpen(o))throw Error('请先完成供票需求核对');
 if(!['草稿','待确认'].includes(o.state))throw Error('当前阶段不能重新提交');
 checkBookingDate(o);
 const e=validate(o);if(e.length)throw Error(e.join('；'));syncTickets(o);o.state='待确认';
 if(!confirming)log(o,'提交订单，待核供应及报价',role,{basis:o.priceBasis});}
function claim(o,role){if(sourceDemandOpen(o))throw Error('请先核对本次供票需求，不可单独覆盖名单');if(!(canEdit(o,role)||role==='operator'&&canSee(o,role)))throw Error('仅本团计调或票务可核对名单');const before=copy(o.people);if(o.roster.pending){if(new Set(o.roster.pending.map(p=>p.id)).size!==o.roster.pending.length)throw Error('源头人员编号重复，请退回核对');const next=copy(o);next.people=copy(o.roster.pending);syncTickets(next);protectIssued(o,next);o.people=next.people;o.tickets=next.tickets;o.roster.pending=null;}o.roster.currentVersion=o.roster.sourceVersion;o.roster.claimed=o.roster.sourceVersion;o.roster.accepted=0;log(o,'计调核对名单第'+o.roster.sourceVersion+'版',role,{basis:'核对来源名单；原票记录保留',changes:rosterDiff(before,o.people).flatMap(p=>p.changes.map(c=>({...c,label:p.name+' / '+c.label}))),beforePeople:before,afterPeople:copy(o.people)});} 
function accept(o,role){assertWrite(o,role);if(sourceDemandOpen(o))throw Error('请先接收本次供票需求');if(o.roster.claimed!==o.roster.sourceVersion||o.roster.pending)throw Error('请先完成计调名单核对');o.roster.accepted=o.roster.sourceVersion;log(o,'票务接收名单第'+o.roster.sourceVersion+'版',role,{basis:'计调已核对第'+o.roster.claimed+'版'});}
function receiveSource(o,people,role='sales',basis='来源销售订单提交供票名单'){if(sourceDemandOpen(o))throw Error('已有供票需求待处理，请先退回或撤回');if(!people.length)throw Error('源头名单为空');const before=o.roster.pending||o.people,diff=rosterDiff(before,people);if(!diff.length)return false;o.roster.currentVersion||=o.roster.claimed||o.roster.accepted||o.roster.sourceVersion;o.roster.sourceVersion=Math.max(o.roster.sourceVersion,o.roster.latestVersion||0)+1;o.roster.latestVersion=o.roster.sourceVersion;o.roster.pending=copy(people);log(o,'提交来源名单第'+o.roster.sourceVersion+'版，待计调核对',role,{basis,changes:diff.flatMap(p=>p.changes.map(c=>({...c,label:p.name+' / '+p.kind+' / '+c.label}))),beforePeople:copy(before),afterPeople:copy(people)});return true;}
function protectIssued(previous,next){if(!previous)return;for(const t of previous.tickets.filter(t=>['已出票','结果待查'].includes(t.state))){const old=previous.people.find(p=>p.id===t.personId),p=next.people.find(p=>p.id===t.personId),a=previous.legs.find(l=>l.id===t.legId),b=next.legs.find(l=>l.id===t.legId),nt=next.tickets.find(x=>x.personId===t.personId&&x.legId===t.legId);if(!p||!b||['date','flight','from','to'].some(k=>a[k]!==b[k])||!legHasPerson(b,p.id))throw Error('已有出票或待查记录，不能删除乘客、移除人段或覆盖航段；请先处理原票');if(changes(old,p,{...identityFields,origin:'联运出发地',cabin:'默认舱位'}).length||a.cabin!==b.cabin||(a.bookingCode||'')!==(b.bookingCode||'')||!nt||nt.cabin!==t.cabin||(nt.bookingCode||'')!==(t.bookingCode||''))throw Error(old.name+'已有出票或待查记录，身份与舱位不可直接修改；已出票请办理资料更正或升舱，结果待查须先查证原票');}}
function refreshState(o){if(o.tickets.length&&o.tickets.every(t=>t.state==='已出票')&&(!o.requestedCount||o.people.length>=o.requestedCount)&&(!o.charterVersion||o.people.length>=Number(o.bookedSeats)))o.state='已出票';else if(o.tickets.some(t=>['已出票','结果待查'].includes(t.state)))o.state='出票中';else if(o.state==='出票中')o.state='待出票';}
function ticketNo(s){return String(s||'').replace(/[ -]/g,'');}
// 外部回票是已发生的事实。每次查看都以当前原单的实际认款及约定重核，不能将回填当作收款。
function reviewContext(orders,funds,business){
 const F=typeof module==='object'&&module.exports?require('./air-funds-model.js'):window.AirFunds;
 const b=business||(typeof window!=='undefined'&&window.AirBusiness?.load())||{changes:[]};
 const db=funds?copy(funds):F?.load();
 if(db)F.syncOrders(db,orders,b);
 return {business:b,credit:o=>db?F.creditCheck(db,o,businessDay()):null};
}
function ticketReview(o,ctx,scope=o.tickets){
 // 历史原型以回票备注标识来源，重开旧单时一并复核。
 const rows=scope.filter(t=>t.state==='已出票'&&(t.external||o.importTicket||/^(航司回票导入|日报实出票记录)/.test(t.reason||'')));
 const result={status:'',reasons:[],pending:false,remaining:null,rows};
 if(!rows.length||o.state==='已取消')return result;
 ctx||=reviewContext([o]);
 const credit=ctx.credit(o),reasons=result.reasons;
 const gaps=blockers(o,businessDay(),credit,ctx.business);
 // 核对已经发生的出票，订座时限和报价期限只约束新出票。
 for(const g of gaps)if(!/报价已过有效期|最晚出票时间已过/.test(g))reasons.push(g);
 for(const t of rows){
   const person=o.people.find(p=>p.id===t.personId);
   if(person)for(const gap of docGaps(person,o))reasons.push(person.name+' · '+gap);
   if(!t.pnr||t.pnr==='UNKNOWN')reasons.push('订座编号待补');
   if((t.method==='航司平台'||!t.method&&!o.onDemand)&&(!t.airlineNo||t.airlineNo==='日报未提供'))reasons.push('航司订单号待补');
 }
 const cash=!o.onDemand&&credit&&!credit.allowed&&['现结','预付'].includes(credit.terms)&&credit.remaining>0;
 if(cash)result.remaining=credit.remaining;
 result.reasons=[...new Set(reasons)];
 result.pending=!!result.reasons.length;
 result.status=cash?'已出票待核款':result.pending?'已出票待核对':'已出票';
 return result;
}
function receipt(t,u,query,orderId){
 const at=new Date().toISOString(),previous=t.requests||[];
 const original=query&&previous.at(-1);
 if(original&&((original.pnr&&original.pnr!=='UNKNOWN'&&u.pnr&&original.pnr!==u.pnr)||(original.airlineNo&&u.airlineNo&&original.airlineNo!==u.airlineNo)))
   throw Error('查证须对应原订座编号和航司订单号');
 const requestNo=original?.requestNo||[orderId,t.personId,t.legId,previous.length+1].join('/');
 const event={requestNo,at,action:query?'查证':t.state==='失败'?'重办':'出票',pnr:u.pnr||t.pnr,airlineNo:u.airlineNo||t.airlineNo,
   state:u.state,ticket:u.state==='已出票'?u.ticket:'',reason:u.reason||''};
 return {...t,...u,...(u.state==='已出票'?{issuedDate:u.issuedDate||businessDay()}:{}),ticket:event.ticket,requestNo,requests:[...previous,event],checkedAt:at,...(query&&u.state==='已出票'?{external:'查证回执'}:{})};
}
function record(o,updates,role,allOrders=[o],query=false){assertWrite(o,role);if(!['待出票','出票中'].includes(o.state))throw Error('当前状态不能登记出票');if(!updates.length)throw Error('请选择需要办理的人段');const e=query?[]:blockers(o);if(e.length)throw Error(e.join('；'));const beforeTickets=copy(o.tickets),proposed=copy(o.tickets);for(const u of updates){const i=proposed.findIndex(t=>t.personId===u.personId&&t.legId===u.legId),t=proposed[i];if(!t)throw Error('乘客或航段不属于本单');if(t.state==='已出票')throw Error('已出票人段不能重复办理');if(t.state==='结果待查'&&!query)throw Error('结果待查人段必须先查询结果');if(query&&t.state!=='结果待查')throw Error('只能查询结果待查的人段');const p=o.people.find(p=>p.id===u.personId),g=query?[]:docGaps(p,o);if(g.length)throw Error(p.name+'：'+g.join('、'));if(!['已出票','失败','结果待查'].includes(u.state))throw Error('请选择明确的出票结果');if(u.state==='已出票'){u.ticket=ticketNo(u.ticket);if(!/^\d{13}$/.test(u.ticket))throw Error('票号须为13位数字；订座编号不能代替票号');if(u.method||o.onDemand){
 if(!['BSP','航司平台','其他'].includes(u.method)||!['国内','国际'].includes(u.region)||!u.issuedDate||!u.airline)throw Error('请核对出票方式、国内或国际、航司和出票日期');
 if(u.method==='航司平台'&&!u.airlineNo?.trim())throw Error('航司平台出票须填航空公司订单号');
 if(u.method==='BSP')u.airlineNo='';
 const prior=proposed.find(x=>x.ticket===u.ticket&&x.state==='已出票'&&x.personId===u.personId);
 if(prior&&['method','region','issuedDate','airline','airlineNo','ticketKind'].some(k=>prior[k]&&prior[k]!==u[k]))throw Error('同一票号各航段的出票资料须一致');
}else if(!u.pnr||!u.airlineNo)throw Error('请分别填写订座编号和航司订单号');const conflict=allOrders.some(other=>other.tickets.some(old=>old.state==='已出票'&&old.ticket===u.ticket&&(other.id!==o.id||old.personId!==u.personId)));if(conflict||proposed.some(old=>old.state==='已出票'&&old.ticket===u.ticket&&old.personId!==u.personId))throw Error('该票号已关联其他乘客，不能覆盖');}else if(!u.reason)throw Error('失败或待查结果须填写原因');proposed[i]=receipt(t,u,query,o.id);}o.tickets=proposed;refreshState(o);if(typeof window!=='undefined'&&window.AirFunds&&updates.some(u=>u.state==='已出票')){const F=window.AirFunds,db=F.load();F.syncOrders(db,[o],window.AirBusiness?.load());F.reserveCredit(db,o);F.save(db);}log(o,(query?'查证出票结果':'登记出票结果')+'：'+updates.length+'个人段',role,{basis:updates.map(u=>u.airlineNo||u.reason).join('；'),changes:updates.flatMap(u=>changes(beforeTickets.find(t=>t.personId===u.personId&&t.legId===u.legId),proposed.find(t=>t.personId===u.personId&&t.legId===u.legId),{state:'出票结果',ticket:'票号',pnr:'订座编号',airlineNo:'航司订单号'},u.personId+' / '+u.legId+' / '))});}
function templateGroups(o,carrier,version,config){
 config=config||(typeof window!=='undefined'&&window.AirClose?window.AirClose.load():null);
 const rule=config?.templates.find(x=>x.carrier===carrier&&x.version===version);
 if(config&&!rule)throw Error('模板版本不存在');if(rule?.state==='停用')throw Error('该航司模板版本已停用，请选择可用版本');
 const extraFields={'英文姓名':'english','出生日期':'birth','证件有效期':'expiry','国籍':'nationality'};
 if(rule)for(const f of rule.required)if(extraFields[f]&&o.people.some(p=>!p[extraFields[f]]))throw Error('模板要求补齐'+f);
 if(!templates.includes(carrier)||!['2026.1','2026.2'].includes(version))throw Error('请选择航司和模板版本');
 const errors=o.people.flatMap(p=>docGaps(p,o).map(g=>p.name+'：'+g));if(errors.length)throw Error(errors.join('；'));
 if(!o.people.length||!o.legs.length)throw Error('当前没有可导出的乘客与航段');
 const groups={};for(const p of o.people){const legs=o.legs.filter(l=>legHasPerson(l,p.id));if(!legs.length)throw Error(p.name+'尚未分配行程');if(!airports[p.origin])throw Error(p.name+'联运出发地待核');const k=p.origin+'_'+legs.map(l=>l.id).join('-');(groups[k]||=[]).push({person:p,legs});}
 return Object.entries(groups).map(([name,rows])=>{
  const records=rows.flatMap(({person:p,legs})=>legs.map(l=>{const t=o.tickets.find(t=>t.personId===p.id&&t.legId===l.id);return {personId:p.id,name:p.name,english:p.english,docType:p.docType,docNo:p.docNo,birth:p.birth,expiry:p.expiry,gender:p.gender||'',phone:p.phone||'',origin:p.origin,date:l.date,flight:l.flight,from:l.from,to:l.to,cabin:t?.cabin||p.cabin,meal:t?.meal||p.meal,carrier,version,notice:'演示模板，须经航司确认',nationality:p.nationality||''};}));
  return {name,carrier,version,people:rows.length,revision:rule?.revision||1,...Template.convert(records,rule||{carrier,version})};
 });
}
function fingerprint(r){return JSON.stringify(['type','issuedDate','ticket','original','pnr','airlineNo','name','docNo','date','flight','from','to','fare','tax','cost','customer','sale','currency','internal','group','amountScope','bookingCode','paymentMethod','issuingAgent','gender','phone','docType','expiry','salesOrderRef'].map(k=>{
 const v=String(r[k]??'').trim();
 if(['sale','cost','tax','fare'].includes(k)&&v&&Number.isFinite(Number(v)))return String(Number(v));
 return ['ticket','original'].includes(k)?ticketNo(v):v;
}));}
function classify(r,data,mode='日报'){const issues=[];r.ticket=ticketNo(r.ticket);r.original=ticketNo(r.original);if(!['出票','退票','改签'].includes(r.type))issues.push('交易类型须为出票、退票或改签');if(!/^\d{13}$/.test(r.ticket))issues.push('票号须为13位数字');if(!r.name||!r.date||!r.flight||!r.from||!r.to)issues.push('乘客、出行日期及航段必填');if(geo([{from:r.from,to:r.to}])==='待核机场')issues.push('机场三字码待核');for(const k of ['fare','tax','cost'])if(r[k]===''||!Number.isFinite(Number(r[k]))||Number(r[k])<0)issues.push('票价、税费及采购结算额须为非负数');if(r.sale!==''&&(!Number.isFinite(Number(r.sale))||Number(r.sale)<0))issues.push('销售价须为非负金额或留空');if(r.currency&&!['CNY','USD','EUR'].includes(r.currency))issues.push('币种不在支持范围');if(!/^\d{4}-\d{2}-\d{2}$/.test(r.date))issues.push('出行日期须为YYYY-MM-DD');if(issues.length)return {state:'错误',issues,candidates:[]};const same=data.transactions.find(t=>t.mode!=='票号回填'&&t.key===r.type+'|'+r.ticket+'|'+r.date+'|'+r.flight);if(same){
 if(r.orderId&&same.order!==r.orderId)return {state:'错误',issues:['本交易已属于其他订单，请核对原订单号'],candidates:[]};
 if(same.fingerprint===fingerprint(r)||fingerprint(same.row)===fingerprint(r))return {state:'重复',issues:['已应用同一交易'],candidates:[],original:same};return {state:'更正待确认',issues:['与原导入交易不同，须确认更正并保留原记录'],candidates:[],original:same};}
const exact=[];for(const o of data.orders.filter(o=>o.company===company&&!['已取消','已作废'].includes(o.state)&&(!r.orderId||r.orderId===o.id)))for(const t of o.tickets){const l=o.legs.find(l=>l.id===t.legId);if(t.ticket===r.ticket&&l.date===r.date&&l.flight===r.flight)exact.push({order:o.id,person:t.personId,leg:t.legId});}
if(r.type!=='出票'){const original=data.orders.filter(o=>o.company===company&&r.original&&o.tickets.some(t=>t.ticket===r.original));
return {state:original.length===1?'关联退改':'待匹配',issues:original.length===1?['保留交易，退改办理在后续步骤处理']:['原票号未唯一匹配'],candidates:original.map(o=>({order:o.id}))};}
const candidates=exact.length?exact:data.orders.filter(o=>o.company===company&&!['已取消','已作废'].includes(o.state)&&(!r.orderId||r.orderId===o.id)).flatMap(o=>o.tickets.filter(t=>{const p=o.people.find(p=>p.id===t.personId),l=o.legs.find(l=>l.id===t.legId);return p.name===r.name&&(!r.docNo||p.docNo===r.docNo)&&l.flight===r.flight&&l.date===r.date&&l.from===r.from&&l.to===r.to&&(!r.pnr||!t.pnr||r.pnr===t.pnr);}).map(t=>({order:o.id,person:t.personId,leg:t.legId})));
const owners=data.orders.flatMap(o=>o.tickets.filter(t=>t.ticket===r.ticket).map(t=>({o,t,p:o.people.find(p=>p.id===t.personId)})));
if(owners.length){if(new Set(owners.map(x=>x.o.id+'|'+x.p.id)).size!==1||owners.some(x=>x.p.name!==r.name||!r.docNo||x.p.docNo!==r.docNo))return {state:'错误',issues:['同票号已存在，乘客身份不一致或证件不足，不能另建订单'],candidates:[]};if(!exact.length&&!candidates.length){const o=owners[0].o;if(!o.importTicket)return {state:'待匹配',issues:['同票号已有订单，未找到对应航段；请核对原票行程，不能另建成交'],candidates:[]};return {state:'追加航段',issues:['归入原票订单；须确认整票或分段金额'],candidates:[{order:o.id,person:owners[0].p.id,append:true}]};}}
if(!candidates.length&&data.orders.some(o=>o.company===company&&!['已取消','已作废'].includes(o.state)&&o.tickets.some(t=>{
 const p=o.people.find(x=>x.id===t.personId),l=o.legs.find(x=>x.id===t.legId);
 return l?.date===r.date&&l.flight===r.flight&&(p?.docNo&&p.docNo===r.docNo);
})))return {state:'待匹配',issues:['同航班的原乘客或订座资料有冲突，请核实姓名、证件及航段'],candidates:[]};
if(!candidates.length&&r.salesOrderRef){const existing=data.orders.find(o=>o.importSale?.reference===r.salesOrderRef&&o.customer===r.customer);if(existing)return {state:'归入订单',issues:[],candidates:[{order:existing.id,mergeImport:true}]};}
if(candidates.length===1)return {state:'回填',issues:[],candidates};if(candidates.length>1)return {state:'待匹配',issues:['同名或多候选，须人工选择订单和乘客'],candidates};if(mode==='票号回填'||r.orderId||r.internal==='是'||r.group)return {state:'待匹配',issues:['未找到供票订单，请人工匹配'],candidates:[]};return {state:r.customer&&r.sale!==''?'新增':'待补资料',issues:r.customer&&r.sale!==''?[]:['缺客户或销售价，仅预建草稿，不以票面价推算售价'],candidates:[]};}
function importGroupIssue(r,rows){if(r.type!=='出票')return '';const group=rows.filter(x=>!x.skip&&x.type==='出票'&&ticketNo(x.ticket)===ticketNo(r.ticket));if(new Set(group.map(x=>x.date+'|'+x.flight)).size<2)return '';if(group.some(x=>!x.docNo||x.name!==r.name||x.docNo!==r.docNo||x.customer!==r.customer||(x.currency||'CNY')!==(r.currency||'CNY')))return '同票多段的乘客证件、结算客户或币种不一致，请逐项核对';if(!['整票','分段'].includes(r.amountScope)||group.some(x=>x.amountScope!==r.amountScope))return '同票多段须逐行确认一致的金额口径：整票金额每段重复列示，或分段金额逐段相加';if(r.amountScope==='整票'&&group.some(x=>['fare','tax','cost','sale'].some(k=>String(x[k])!==String(r[k])&&!(x[k]!==''&&r[k]!==''&&Number(x[k])===Number(r[k])))))return '整票金额在不同航段不一致，请核对原始日报';return '';}
function applyImport(rows,data,role='ticket',mode='日报'){if(role!=='superadmin'&&role!=='ticket')throw Error('仅票务可应用导入');const results=[],batchId='DR'+Date.now()+Math.random().toString(36).slice(2,5);
for(const r of rows){if(r.skip){results.push({row:copy(r),state:'跳过'});continue;}try{const groupIssue=importGroupIssue(r,rows);if(groupIssue)throw Error(groupIssue);const c=classify(r,data,mode);if(c.state==='错误'||c.state==='待匹配'&&!r.match)throw Error(c.issues.join('；'));if(c.state==='重复'){results.push({row:copy(r),state:'重复跳过',order:c.original.order,originalBatch:c.original.lastBatch||c.original.batch});continue;}if(c.state==='更正待确认'&&!r.correct)throw Error('更正未确认');let order;const chosen=r.match?JSON.parse(r.match):c.candidates[0];if(r.type!=='出票'&&c.state==='待匹配')throw Error('原票号未唯一匹配，须核对原票后重试');
if(r.match&&c.state!=='更正待确认'&&!c.candidates.some(x=>x.order===chosen.order&&x.person===chosen.person&&x.leg===chosen.leg&&!!x.append===!!chosen.append&&!!x.mergeImport===!!chosen.mergeImport))throw Error('所选乘客或航段与原记录不匹配，请重新核对');
if(r.orderId&&(chosen?.order||c.original?.order)!==r.orderId)throw Error('日报订单号与所选订单不一致');
if(c.state==='更正待确认'){const t=c.original;order=data.orders.find(o=>o.id===t.order);if(['name','docNo','from','to','pnr','currency','customer','amountScope','original'].some(k=>(r[k]||'')!==(t.row[k]||'')))throw Error('乘客、航段、客户或金额口径变动不可直接更正，请核对原记录');if(!r.changeReason?.trim())throw Error('请填写更正依据');const old=copy(t.row);t.versions||=[];t.versions.push({row:old,fingerprint:t.fingerprint,who:actors[role],time:new Date().toLocaleString('zh-CN'),basis:r.changeReason,batch:t.lastBatch||t.batch||''});t.lastBatch=batchId;t.row=copy(r);t.fingerprint=fingerprint(r);if(order)log(order,'导入交易更正：'+r.ticket+'；原记录保留，订单报价不变',role,{basis:r.changeReason,changes:changes(old,r,{fare:'日报票价',tax:'日报税费',cost:'日报采购结算额',sale:'日报销售价',issuedDate:'出票日期',airlineNo:'航司订单号'})});results.push({row:copy(r),state:'更正已记录',order:order?.id,previous:old});continue;}
const basis='日报第'+(r.sourceRow||rows.indexOf(r)+2)+'行 / 票号 '+r.ticket+' / '+(r.amountScope||'单航段金额');let diff=[],alreadyIssued=false;
if(c.state==='关联退改'){
 order=data.orders.find(o=>o.id===chosen.order);
 const t=order.tickets.find(t=>t.ticket===r.original),p=order.people.find(p=>p.id===t?.personId);
 if(!p||p.name!==r.name||r.docNo&&p.docNo!==r.docNo){
   results.push({row:copy(r),state:'退改待办理',error:'原票乘客或证件不一致，请核对原票号和证件'});continue;
 }
}
else if(chosen?.append||chosen?.mergeImport){order=data.orders.find(o=>o.id===chosen.order);const next=appendImported(data,order,r,chosen);diff=orderChanges(order,next);Object.assign(order,next);}
else if(chosen){order=data.orders.find(o=>o.id===chosen.order);if(!order||order.company!==company||['已取消','已作废'].includes(order.state))throw Error('所选订单不可接收出票记录');if(r.currency&&r.currency!==order.currency||r.customer&&order.customer&&order.customer!=='待补结算客户'&&r.customer!==order.customer)throw Error('日报客户或币种与所选订单不一致');const t=order.tickets.find(t=>t.personId===chosen.person&&t.legId===chosen.leg),p=order.people.find(p=>p.id===chosen.person),l=order.legs.find(l=>l.id===chosen.leg);if(!t||p.name!==r.name||r.docNo&&p.docNo!==r.docNo||l.date!==r.date||l.flight!==r.flight||l.from!==r.from||l.to!==r.to)throw Error('选择的乘客或航段不匹配');if(t.state==='结果待查')throw Error('原出票结果待查，请先按回执查证，不能用日报覆盖');if(t.state==='已出票'&&t.ticket!==r.ticket)throw Error('已出票人段有不同票号，请走退改核对');if(data.orders.some(o=>o.tickets.some(t=>t.ticket===r.ticket&&(o.id!==order.id||t.personId!==p.id))))throw Error('票号已关联其他乘客');if(t.state==='已出票'&&((r.pnr&&t.pnr&&r.pnr!==t.pnr)||(r.airlineNo&&t.airlineNo&&t.airlineNo!=='日报未提供'&&r.airlineNo!==t.airlineNo)||(r.bookingCode&&t.bookingCode&&r.bookingCode!==t.bookingCode)))throw Error('原票订座、航司订单号或舱位代码不同，请核对原出票记录');alreadyIssued=t.state==='已出票';if(!alreadyIssued){diff=changes(t,{state:'已出票',ticket:r.ticket,pnr:r.pnr,airlineNo:r.airlineNo||'日报未提供'},{state:'出票状态',ticket:'票号',pnr:'订座编号',airlineNo:'航司订单号'});Object.assign(t,{state:'已出票',ticket:r.ticket,pnr:r.pnr,airlineNo:r.airlineNo||'日报未提供',external:'日报',reason:'日报实出票记录，资金及名单另待核对',issuedDate:r.issuedDate||'',bookingCode:r.bookingCode||t.bookingCode||''});if(!['待确认','草稿'].includes(order.state))refreshState(order);}
if(!t.pnr&&r.pnr)t.pnr=r.pnr;
if((!t.airlineNo||t.airlineNo==='日报未提供')&&r.airlineNo)t.airlineNo=r.airlineNo;
if(r.bookingCode&&!t.bookingCode)t.bookingCode=r.bookingCode;}
else {if(data.orders.some(o=>o.tickets.some(t=>t.ticket===r.ticket)))throw Error('同票号已有订单，请核对原票，不能重复建单');order=blank();Object.assign(order,{id:'HFIMP'+Date.now()+String(data.orders.length),customer:r.customer||'待补结算客户',sale:r.sale===''?'':Number(r.sale),fare:Number(r.fare),tax:Number(r.tax),cost:Number(r.cost),currency:r.currency||'CNY',priceBasis:r.priceBasis||'日报交易 '+r.ticket,carrier:r.carrier||'',supplier:r.supplier||'',importSale:r.salesOrderRef?{reference:r.salesOrderRef,sale:r.sale,customer:r.customer}:null,importTicket:{ticket:r.ticket,scope:r.amountScope||'',amounts:Object.fromEntries(['fare','tax','cost','sale'].map(k=>[k,r[k]]))},legs:[leg('L1',r.from,r.to,r.date,r.flight)],people:[{...person('IMP'+(data.orders.length+1),r.name),english:'',docNo:r.docNo||'',docType:r.docType||'其他证件',birth:'',expiry:r.expiry||'',gender:r.gender||'',phone:r.phone||''}],state:c.state==='待补资料'?'草稿':'待确认'});syncTickets(order);Object.assign(order.tickets[0],{state:'已出票',ticket:r.ticket,pnr:r.pnr,airlineNo:r.airlineNo||'日报未提供',bookingCode:r.bookingCode||'',issuedDate:r.issuedDate||''});data.orders.unshift(order);diff=orderChanges(null,order);}
const tx={batch:batchId,lastBatch:batchId,mode,company:order.company,currency:order.currency,account:order.account,source:order.source,key:r.type+'|'+r.ticket+'|'+r.date+'|'+r.flight,fingerprint:fingerprint(r),row:copy(r),order:order.id,versions:[],who:actors[role],basis};data.transactions.push(tx);log(order,'导入'+r.type+'记录 '+r.ticket+(c.state==='追加航段'?'；追加航段，'+r.amountScope+'金额':'')+'；采购结算额 '+r.cost+'，报价保持独立',role,{basis,changes:diff});results.push({row:copy(r),...(alreadyIssued?{action:'核对采购额'}:{}),state:c.state==='待补资料'?'草稿待补':c.state==='关联退改'?'退改待办理':c.state==='追加航段'?'航段已合并':'已应用',order:order.id});}catch(e){results.push({row:copy(r),state:'未应用',error:e.message});}}
const batch={id:batchId,company,name:'导入文件',mode,time:new Date().toLocaleString('zh-CN'),who:actors[role],results};data.batches.unshift(batch);return batch;}

// Daily costs are source evidence. They never overwrite the original order quotation.
function dailyCosts(data,o,extra){
 const entries=data.transactions.filter(t=>t.order===o.id&&t.mode!=='票号回填'&&t.row.type==='出票').map(t=>t.row).concat(extra?[extra]:[]);
 const groups=new Map(),issues=[];for(const r of entries){if(!groups.has(r.ticket))groups.set(r.ticket,new Map());groups.get(r.ticket).set(r.date+'|'+r.flight,r);}
 let amount=0,fare=0,tax=0;const tickets=[];
 for(const [ticket,segments] of groups){const rs=[...segments.values()],first=rs[0],whole=first.amountScope==='整票';tickets.push(ticket);
  if(rs.some(r=>(r.currency||'CNY')!==o.currency))issues.push(ticket+'币种不一致');
  if(rs.length>1&&(rs.some(r=>r.amountScope!==first.amountScope)||!['整票','分段'].includes(first.amountScope)))issues.push(ticket+'多航段金额口径待核');
  if(whole&&rs.some(r=>['fare','tax','cost'].some(k=>Number(r[k])!==Number(first[k]))))issues.push(ticket+'整票金额不一致');
  for(const r of whole?[first]:rs){for(const k of ['fare','tax','cost'])if(r[k]===''||r[k]==null||!Number.isFinite(Number(r[k]))||Number(r[k])<0)issues.push(ticket+'金额待核');amount+=Number(r.cost)||0;fare+=Number(r.fare)||0;tax+=Number(r.tax)||0;}
 }
 const missing=o.tickets.filter(t=>{const l=o.legs.find(x=>x.id===t.legId),rs=groups.get(t.ticket);return !rs||![...rs.values()].some(r=>r.amountScope==='整票'||r.date===l?.date&&r.flight===l?.flight);}).length;
 const complete=!!entries.length&&!missing&&!issues.length;
 return {amount:entries.length?money(amount):null,fare:money(fare),tax:money(tax),complete,missing,issues:[...new Set(issues)],tickets,rows:entries.map(copy),signature:JSON.stringify([o.cost,o.currency,o.tickets.map(t=>[t.ticket,t.personId,t.legId]),entries.map(r=>fingerprint(r))])};
}
function withDailyCosts(data,o){return {...copy(o),dailyCostInfo:dailyCosts(data,o)};}
function appendImported(data,o,r,chosen){
 if(!o?.importTicket||!['草稿','待确认'].includes(o.state))throw Error('原导入订单已确认，请选择原订单人段核对');
 if(o.currency!==(r.currency||'CNY')||o.customer!==(r.customer||'待补结算客户'))throw Error('同一订单的结算客户或币种不一致');
 if(!r.docNo)throw Error('合并客票须核对乘客证件');
 const oldRows=data.transactions.filter(t=>t.order===o.id&&t.mode!=='票号回填'&&t.row.type==='出票').map(t=>t.row);
 const issue=importGroupIssue(r,[...oldRows,r]);if(issue)throw Error(issue);
 if(o.importSale&&r.salesOrderRef&&r.salesOrderRef!==o.importSale.reference)throw Error('客户订单号与原订单不一致');
 if(o.importSale&&r.sale!==''&&o.importSale.sale!==''&&Number(r.sale)!==Number(o.importSale.sale))throw Error('同一客户订单须填写一致的整单销售价');
 if(!o.importSale&&r.amountScope==='分段'&&!o.importTicket.scope)throw Error('原票金额口径未确认，不能直接累计分段报价');
 if(o.people.some(p=>p.docNo===r.docNo&&p.name!==r.name))throw Error('同证件的乘客姓名不一致，请核对原资料');
 const next=copy(o);next.legs.forEach(l=>{l.peopleMode='selected';l.people=next.tickets.filter(t=>t.legId===l.id).map(t=>t.personId);});
 let p=next.people.find(p=>p.docNo===r.docNo&&p.name===r.name);
 if(chosen.append&&(!p||p.id!==chosen.person))throw Error('同票乘客身份不一致');
 if(!p){p={...person('IMP'+Date.now()+next.people.length,r.name),english:'',docType:r.docType||'其他证件',docNo:r.docNo,birth:'',expiry:r.expiry||'',gender:r.gender||'',phone:r.phone||''};next.people.push(p);}
 let l=next.legs.find(l=>l.date===r.date&&l.flight===r.flight&&l.from===r.from&&l.to===r.to);
 if(!l){l={...leg('L'+(next.legs.length+1),r.from,r.to,r.date,r.flight),peopleMode:'selected',people:[],bookingCode:r.bookingCode||''};next.legs.push(l);}
 if(!l.people.includes(p.id))l.people.push(p.id);syncTickets(next);
 const t=next.tickets.find(t=>t.personId===p.id&&t.legId===l.id);if(t.ticket&&t.ticket!==r.ticket)throw Error('本乘客航段已有不同票号，请走退改核对');
 Object.assign(t,{state:'已出票',ticket:r.ticket,pnr:r.pnr,airlineNo:r.airlineNo||'日报未提供',issuedDate:r.issuedDate||'',bookingCode:r.bookingCode||''});
 const costs=dailyCosts(data,next,r);if(costs.issues.length)throw Error(costs.issues.join('；'));
 Object.assign(next,{fare:costs.fare,tax:costs.tax,cost:costs.amount});
 if(next.importSale){if(next.importSale.sale===''&&r.sale!=='')next.importSale.sale=r.sale;next.sale=next.importSale.sale===''?'':money(next.importSale.sale);}
 else if(r.amountScope==='分段')next.sale=next.sale===''||r.sale===''?'':money(Number(next.sale)+Number(r.sale));
 next.importTicket.scope=r.amountScope||next.importTicket.scope;return next;
}

// 原行只能由本行的纠错、或同一乘客同一交易的后续处理解除。
function laterImport(result,b,data){
 if(result.state!=='未应用'&&!result.error)return null;
 const i=data.batches.findIndex(x=>x.id===b.id);
 if(i<1)return null;
 const r=result.row;
 return data.batches.slice(0,i).find(x=>x.mode===b.mode&&x.company===b.company&&x.results.some(y=>{
  if(y.error||['未应用','跳过'].includes(y.state))return false;
  if(x.retryOf===b.id&&y.row.sourceRow===r.sourceRow)return true;
  if(!r.ticket||!r.docNo||r.docNo!==y.row.docNo||r.orderId&&r.orderId!==y.order||r.scopeOrder&&r.scopeOrder!==y.order)return false;
  const prior=['退票','改签'].includes(r.type)?{...r,original:y.row.original}:r;
  return fingerprint(prior)===fingerprint(y.row);
 }));
}
function previewImport(rows,data,mode='日报'){return applyImport(copy(rows),copy(data),'ticket',mode).results;}
// Add visible examples once to an untouched import workspace; never replace trial records.
function demoImports(data){
 if(data.importDemoVersion)return data;
 data.importDemoVersion=1;
 if(data.batches.length||data.transactions.length)return data;
 const sample=(orderId)=>{const o=data.orders.find(x=>x.id===orderId),t=o?.tickets.find(t=>t.state==='已出票');if(!t)return null;const p=o.people.find(p=>p.id===t.personId),l=o.legs.find(l=>l.id===t.legId);return {sourceRow:2,type:'出票',issuedDate:'2026-10-17',ticket:t.ticket,original:'',pnr:t.pnr,airlineNo:t.airlineNo,name:p.name,docNo:p.docNo,date:l.date,flight:l.flight,from:l.from,to:l.to,fare:'1200',tax:'180',cost:'1380',customer:o.customer,sale:'1500',currency:o.currency,internal:'否',group:o.group||'',amountScope:'整票'};};
 const good=sample('HF20261017007'),partial=sample('HF20261017003');
 if(!good||!partial)return data;
 const batch=(id,name,mode,time,results)=>({id,company,name,mode,time,who:actors.ticket,results});
 const applied=(r,order)=>({row:copy(r),state:'已应用',order});
 const success=batch('DR20261017001','国航出票日报-成功示例.xlsx','日报','2026/10/17 09:10:00',[applied(good,'HF20261017007')]);
 const mixed=batch('DR20261017002','票号回填-部分失败示例.xlsx','票号回填','2026/10/17 09:30:00',[applied(partial,'HF20261017003'),{row:{...partial,sourceRow:3,name:'李梅',docNo:'E10000005',ticket:'待核票号'},state:'未应用',error:'票号须为13位数字，请核对出票回执'}]);
 const duplicate=batch('DR20261017003','国航日报-重复示例.xlsx','日报','2026/10/17 10:00:00',[{row:copy(good),state:'重复跳过',order:success.results[0].order,originalBatch:success.id}]);
 const unmatched=batch('DR20261017004','退票日报-原票待匹配示例.xlsx','日报','2026/10/17 10:20:00',[{row:{...good,type:'退票',ticket:'9992234567893',original:'9990000000000',name:'陈红',docNo:'E10000006'},state:'未应用',error:'原票号未唯一匹配，请核对原供票订单'}]);
 data.batches=[unmatched,duplicate,mixed,success];
 for(const b of [success,mixed])for(const result of b.results.filter(x=>x.state==='已应用')){const r=result.row,o=data.orders.find(o=>o.id===result.order);data.transactions.push({batch:b.id,lastBatch:b.id,mode:b.mode,company,currency:o.currency,account:o.account,source:o.source,key:r.type+'|'+r.ticket+'|'+r.date+'|'+r.flight,fingerprint:fingerprint(r),row:copy(r),order:o.id,versions:[],who:actors.ticket,basis:'演示日报第'+r.sourceRow+'行 / 票号 '+r.ticket});}
 return data;
}
function load({readOnly=false}={}){let data;try{data=JSON.parse(sessionStorage.getItem(key));}catch(_){}if(!data?.orders)data=seed();if(typeof window!=='undefined'&&window.AirDemand&&!data.orders.some(x=>x.id==='HF-D1222')){
 const sample=copy(data.orders.find(x=>x.id==='HF20261017002')||seed().orders[1]);
 const plan=['一定','二定','三定','票款'].map((type,i)=>({type,amount:[800,0,0,3200][i],paid:[800,0,0,3200][i],date:'2026-12-21',paidAt:'2026-12-21',ref:'HK1221-'+i}));
 Object.assign(sample,{id:'HF-D1222',onDemand:true,type:'团队票',teamSourceMode:'外部委托',externalGroup:'HY-1222',seatRequest:'按需采购',state:'出票中',fare:3600,tax:400,sale:4400,service:100,cost:4000,paid:4000,costBasis:'国航采购单 1221',costConfirmed:true,priceBasis:'客户确认 1221',purchase:{supplier:sample.supplier,flight:'CA1501 / CA933',date:'2026-12-21',method:'银行汇款',beforeIssue:4000,plan}});
 Object.assign(sample.people[0],{docType:'护照',docNo:'E88000001'});sample.people.push({...copy(sample.people[0]),id:'P4',name:'李梅',english:'LI/MEI',docNo:'E88000002',gender:'女'});
 sample.legs=[leg('L1','PEK','SHA','2027-01-15','CA1501'),leg('L2','PVG','CDG','2027-01-16','CA933')];
 sample.legs[1].people=['P3'];sample.tickets=[];syncTickets(sample);
 sample.tickets.filter(t=>t.personId==='P3').forEach((t,i)=>Object.assign(t,{state:'已出票',ticket:'999122200000'+(i+1),issuedDate:'2026-12-21',region:i?'国际':'国内',method:i?'航司平台':'BSP',airline:sample.carrier,airlineNo:i?'CA122102':'',ticketKind:i?'团队票':'散客票'}));
 data.orders.unshift(sample);
}
if(typeof window!=='undefined'&&window.AirDemand){
 if(!data.orders.some(o=>o.id==='HF-D1223')){
  // 已付两期定金，三人同一订座。供分批出票、未出票减人和取消定损使用。
  const sample=copy(seed().orders.find(o=>o.id==='HF20261017002'));
  const people=[['周舟','ZHOU/ZHOU'],['宋佳','SONG/JIA'],['顾宁','GU/NING']].map(([name,english],i)=>({
   ...sample.people[0],id:'DEMO'+i,name,english,docNo:'E1200030'+i,docType:'护照'}));
  const plan=['一定','二定','三定','票款'].map((type,i)=>({type,amount:[600,300,0,2700][i],paid:[600,300,0,0][i],date:'2026-12-2'+(i+1),paidAt:i<2?'2026-12-2'+(i+1):'',ref:i<2?'HK1223-'+i:''}));
  Object.assign(sample,{id:'HF-D1223',type:'团队票',onDemand:true,teamSourceMode:'外部委托',externalGroup:'HY-1223',airGroup:'HF-T-D1223',productName:'上海会展往访团',requestedCount:3,
   bookingPnr:'KT23BJ',seatRequest:'按需采购',returnOn:'2027-02-05',departOn:'2027-02-01',state:'待出票',people,tickets:[],legs:[leg('L1','PEK','SHA','2027-02-01','CA1501')],
   sale:4050,service:0,cost:3600,fare:3300,tax:300,received:1000,paid:900,costConfirmed:true,costBasis:'航司确认件',purchase:{supplier:sample.supplier,flight:'CA1501',date:'2026-12-21',method:'银行汇款',beforeIssue:900,plan}});
  syncTickets(sample);data.orders.splice(1,0,sample);
 }
 for(const o of data.orders){
  if(['草稿','待确认','待出票','出票中'].includes(o.state)&&!o.charterVersion&&o.type!=='包机票')o.onDemand=true;
 }
}
const needsDemo=!data.importDemoVersion;demoImports(data);if(needsDemo&&!readOnly)save(data);return data;}
function save(data){try{sessionStorage.setItem(key,JSON.stringify(data));return true;}catch(_){return false;}}
return {orderType,seatSource,matchesSeatRoute,orderStage,lateRoster,recordReduction,reduceBeforeIssue,reducible,rosterPending,reviewContext,ticketReview,laterImport,businessDay,issueLimit,displayName,dailyCosts,withDailyCosts,cancelOrder,sourceDemandOpen,teamSource,hasSource,legHasPerson,seatForLeg,additionalLeg,company,key,copy,money,airports,roles,templates,seats,person,leg,blank,seed,totals,geo,syncTickets,docTypes,identityFields,personFields,changes,rosterDiff,protectedPerson,savePerson,rejectSource,orderChanges,log,canSee,canEdit,validate,docGaps,blockers,confirmOrder,submit,claim,accept,receiveSource,record,protectIssued,templateGroups,ticketNo,classify,importGroupIssue,previewImport,applyImport,fingerprint,demoImports,load,save};
});
