/* 集团客户和渠道报价。业务端与集团端在同一浏览器使用。 */
(function(root){
 const groups=['会奖客户','同业客户','渠道合作商','集团客户','个人会员'],channels=['门店零售','小程序','呼叫中心','同业渠道','大客户渠道','异业合作'];
 const clients=[
  ['北京某科技有限公司','会奖客户','会展'],['华北医疗集团','集团客户','亿步'],['某区文化局','会奖客户','会展'],['启航国际学校','会奖客户','研学','暂停'],
  ['途牛旅游网','同业客户','亿步'],['星光影城','渠道合作商','会展'],['凯撒商旅','集团客户','会展']
 ].map(([name,group,company,status='合作中'],i)=>({name,group,company,status,relation:i===6?'集团内兄弟企业':'集团外大客户',rate:i===6?95:97,
 employees:i===1?[['张建国','13800138001'],['张建国','13820000000']]:i===6?[['李明','13900139000']]:[]}));
 const key='kaissa.customers.1',pk='kaissa.prices.1',all=()=>JSON.parse(localStorage.getItem(key)||'null')||structuredClone(clients);
 function save(row,old=row.name,company=row.company){
  const a=all(),i=a.findIndex(e=>e.name===old&&(!company||e.company===company));
  if(a.some((e,j)=>j!==i&&e.name===row.name&&e.company===row.company))throw Error('该单位已有本主体的合作关系');
  if(row.code&&a.some(e=>e.name!==old&&e.code===row.code))throw Error('该信用代码已用于其他单位');
  if(row.name!==old&&a.some(e=>e.name===row.name))throw Error('该单位已建档');
  if(row.agreementFrom&&row.agreementTo&&row.agreementFrom>row.agreementTo)throw Error('请核对协议起止日期');
  if(row.employees){
   const before=a[i]?.employees||[],changes=[];
   for(const [from,to,action] of [[before,row.employees,'移出'],[row.employees,before,'加入']]){
    for(const [name,phone] of from)if(!to.some(([n,p])=>n===name&&phone===p))changes.push({name,phone,action,date:'2026-10-22'});
   }
   row.staffHistory=changes.concat(a[i]?.staffHistory||[]);
  }
  if(i<0){
   const existing=a.find(e=>e.name===row.name);
   if(existing)for(const k of ['code','region','parent','type'])if(existing[k])row[k]=existing[k];
   a.push(row);
  }else a[i]={...a[i],...row};
  for(const e of a)if(e.name===old){e.name=row.name;for(const k of ['code','region','parent','type'])if(row[k])e[k]=row[k];}
  localStorage.setItem(key,JSON.stringify(a));
 }
 function findOrg(name,company,group='集团客户'){return all().find(e=>e.name===name&&e.group===group&&(!company||company===e.company));}
 const active=(e,day='2026-10-22')=>e?.status==='合作中'&&(!e.agreementFrom||day>=e.agreementFrom)&&(!e.agreementTo||day<=e.agreementTo);
 const employee=(e,phone,name,day)=>active(e,day)&&e.group==='集团客户'&&(e.employees||[]).some(([n,p])=>p===phone&&(!name||n===name));
 const defaults={rates:{'同业客户/同业渠道':[100,88],'集团客户/大客户渠道':[97,97]},retail:channels.slice(0,3),cabins:[[1,4800,5100],[50,4500,4850],[101,4100,4500]]};
 const prices=(stock='',day)=>{
   const r=JSON.parse(localStorage.getItem(pk)||'null')||structuredClone(defaults);
   if(stock&&r.byStock?.[stock])r.cabins=r.byStock[stock];
   const applied=stock&&root.CaesarCruiseInventory?.charterRate(stock,day);
   if(applied){
    r.cabins=applied.cabins;r.charterRequest=applied.request;
   }
   return r;
 };
 function priceItems(r){
  const items={'零售价适用渠道':(r.retail||[]).join('、')||'未开放'};
  const describe=v=>'售价 '+v[0]+'% · 结算 '+(v[2]==='固定金额'?'¥'+v[1]:v[1]+'%');
  for(const [k,v] of Object.entries(r.rates||{}))items[k]=describe(v);
  for(const x of r.exceptions||[])items[[x.key,x.product,x.schedule,x.org,(x.from||'不限')+' 至 '+(x.to||'不限')].filter(Boolean).join(' · ')]=describe(x.values);
  for(const [min,h,s] of r.cabins||[])items['通用包船 '+min+' 间起']='硬切 ¥'+h+' / 软切 ¥'+s;
  return items;
 }
 function savePrices(r,stock){
   if(stock&&root.CaesarCruiseInventory)throw Error('具体航次舱型的包船梯度价须走调价审批');
   const old=prices();if(stock){old.byStock??={};old.byStock[stock]=r.cabins;r=old;}
   else {
    r.byStock=old.byStock;
    const prev=priceItems(old),next=priceItems(r);
    const changes=[...new Set([...Object.keys(prev),...Object.keys(next)])].filter(k=>prev[k]!==next[k]).map(k=>({scope:k,before:prev[k]||'未配置',after:next[k]||'已移除'}));
    r.history=old.history||[];
    if(changes.length)r.history.unshift({date:'2026-10-22',version:r.history.length+1,changes});
   }
   localStorage.setItem(pk,JSON.stringify(r));
 }
 // 档位单价按分计算。分段金额仅供复核，销售按整批命中结果取价。
 function charterAmounts(cabins,quantity,cut){
  const rooms=Number(quantity),column=cut==='硬切'?1:cut==='软切'?2:0;
  if(!column||!Number.isSafeInteger(rooms)||rooms<1)return {error:'请核对舱房数和切位方式'};
  if(!Array.isArray(cabins)||cabins[0]?.[0]!==1||cabins.some(([min],i)=>!Number.isSafeInteger(min)||i&&min<=cabins[i-1][0]))return {error:'请核对起订间数'};
  let subtotal=0;
  for(const [index,row] of cabins.entries()){
   const min=row[0],max=index+1<cabins.length?cabins[index+1][0]-1:null,unit=row[column];
   if(!Number.isFinite(unit)||unit<=0)return {error:'所选档位缺价'};
   const cents=Math.round(100*unit);
   subtotal+=(Math.min(max??rooms,rooms)-min+1)*cents;
   if(max===null||rooms<=max){
    const range=max===null?min+' 间起':min+'–'+max+' 间';
    const total=rooms*cents;
    return {range,min,max,unit,total:total/100,segmented:subtotal/100,difference:(total-subtotal)/100};
   }
  }
 }
 function quote({group,channel,org,company,name,phone,base,rooms,cut,productName,schedule,sourceSchedule,date},rules=prices()){
  const enterprise=findOrg(org,company,group),special=group==='集团客户',match=special&&employee(enterprise,phone,name);
  const key=group+'/'+channel,retail=rules.retail.includes(channel);
  const matches=(rules.exceptions||[]).filter(x=>x.key===key&&(!x.product||x.product===productName)&&(!x.schedule||x.schedule===schedule||x.schedule===sourceSchedule)&&(!x.org||x.org===org+'｜'+company)&&(!x.from||date>=x.from)&&(!x.to||date<=x.to));
  if(matches.length>1)return {error:'本次出发匹配多条指定报价，请核对适用范围'};
  const specific=matches[0],rates=specific?.values||rules.rates[key];
  if(!special&&group!=='个人会员'&&org&&!active(enterprise))return {error:'企业合作协议未生效或已到期'};
  if(special&&!match)return {error:'未匹配在约员工，请核对企业、姓名和手机号'};
  if(!rates&&!retail)return {error:'该客群与渠道尚未设置价格'};
  let [sale,cost]=rates||[100,100];
  if(match){if(!specific)sale=Number(enterprise.rate)||sale;if(!rates)cost=sale;}
  const slab=rooms||cut?charterAmounts(rules.cabins,rooms,cut):null;
  if(slab?.error)return slab;
  const value=slab?slab.total:base;
  if(!(value>0)||!Number.isFinite(+value))return {error:'请核对本次计价金额'};
  const fixed=rates?.[2]==='固定金额';
  return {sale:Math.round(value*sale)/100,cost:fixed?cost:Math.round(value*cost)/100,special,unit:slab?.unit??null,range:slab?.range,request:slab&&rules.charterRequest,rate:sale,
   basis:specific?[specific.product,specific.schedule,specific.org,specific.from,specific.to].filter(Boolean).join(' · '):match?enterprise.name+' 员工协议':rates?key:'统一零售价'};
 }
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 root.CustomerPolicy={groups,channels,all,save,findOrg,active,employee,prices,quote,charterAmounts,esc,savePrices};
})(globalThis);
