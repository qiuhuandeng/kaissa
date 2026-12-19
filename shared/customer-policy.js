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
  if(i<0){
   const existing=a.find(e=>e.name===row.name);
   if(existing)for(const k of ['code','region','parent','type'])if(existing[k])row[k]=existing[k];
   a.push(row);
  }else a[i]={...a[i],...row};
  for(const e of a)if(e.name===old){e.name=row.name;for(const k of ['code','region','parent','type'])if(row[k])e[k]=row[k];}
  localStorage.setItem(key,JSON.stringify(a));
 }
 function findOrg(name,company,group='集团客户'){return all().find(e=>e.name===name&&e.group===group&&(!company||company===e.company));}
 const employee=(e,phone,name)=>e?.status==='合作中'&&e.group==='集团客户'&&(e.employees||[]).some(([n,p])=>p===phone&&(!name||n===name));
 const defaults={rates:{'同业客户/同业渠道':[100,88],'集团客户/大客户渠道':[97,97]},retail:channels.slice(0,3),cabins:[[1,4800,5100],[50,4500,4850],[101,4100,4500]]};
 const prices=(stock='')=>{
   const r=JSON.parse(localStorage.getItem(pk)||'null')||structuredClone(defaults);
   if(stock&&r.byStock?.[stock])r.cabins=r.byStock[stock];
   return r;
 };
 function savePrices(r,stock){
   const old=prices();if(stock){old.byStock??={};old.byStock[stock]=r.cabins;r=old;}
   else r.byStock=old.byStock;
   localStorage.setItem(pk,JSON.stringify(r));
 }
 function quote({group,channel,org,company,name,phone,base,rooms,cut,productName,schedule,date},rules=prices()){
  const enterprise=findOrg(org,company,group),special=group==='集团客户',match=special&&employee(enterprise,phone,name);
  const key=group+'/'+channel,retail=rules.retail.includes(channel);
  const matches=(rules.exceptions||[]).filter(x=>x.key===key&&(!x.product||x.product===productName)&&(!x.schedule||x.schedule===schedule)&&(!x.org||x.org===org+'｜'+company)&&(!x.from||date>=x.from)&&(!x.to||date<=x.to));
  if(matches.length>1)return {error:'本次出发匹配多条指定报价，请核对适用范围'};
  const specific=matches[0],rates=specific?.values||rules.rates[key];
  if(special&&!match)return {error:'未匹配在约员工，请核对企业、姓名和手机号'};
  if(!rates&&!retail)return {error:'该客群与渠道尚未设置价格'};
  let [sale,cost]=rates||[100,100];
  if(match){if(!specific)sale=Number(enterprise.rate)||sale;if(!rates)cost=sale;}
  if(rooms&&(!Number.isInteger(+rooms)||rooms<1||!['硬切','软切'].includes(cut)))return {error:'请核对舱房数和切位方式'};
  const slab=rooms&&rules.cabins.filter(row=>rooms>=row[0]).at(-1);
  if(rooms&&!slab?.[cut==='硬切'?1:2])return {error:'所选档位缺价'};
  const value=slab?slab[cut==='硬切'?1:2]*rooms:base;
  const fixed=rates?.[2]==='固定金额';
  return {sale:Math.round(value*sale)/100,cost:fixed?cost:Math.round(value*cost)/100,special,unit:slab?value/rooms:null,rate:sale,
   basis:specific?[specific.product,specific.schedule,specific.org,specific.from,specific.to].filter(Boolean).join(' · '):match?enterprise.name+' 员工协议':rates?key:'统一零售价'};
 }
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 root.CustomerPolicy={groups,channels,all,save,findOrg,employee,prices,quote,esc,savePrices};
})(globalThis);
