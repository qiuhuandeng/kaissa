/* 客户询价：浏览器会话内的交接演示，独立于供应商采购。 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CustomInquiryModel=api;})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const key='caesar-customer-inquiries-v1',clone=v=>JSON.parse(JSON.stringify(v));
 const statuses=['草稿','待承接','处理中','已关联项目','已关闭'];
 const defaults={source:'customInquiry',sourceLabel:'客户询价',customer:'华辰医药有限公司',contact:'王经理',phone:'13800000001',projectName:'年度客户交流会',topic:'客户交流及会务接待',type:'MICE',dateCertainty:'日期待定',people:'80',budgetType:'总预算',budget:'50–60万元',quoteCurrency:'人民币',requirement:'会议、住宿及接待；出行日期待客户确认',owner:'陈刚',executionCompany:'北京凯撒',plannerGroup:'会奖计调组',planner:'李梅',urgency:'普通'};
 const seed=[{...defaults,id:'XJ-20261208-001',status:'待承接',sourceLabel:'企业客户',sourceNo:'华辰医药有限公司',createdAt:'2026-12-08 09:00',history:[{action:'提交询价',by:'陈刚',time:'2026-12-08 09:00'}]},{...defaults,id:'XJ-20261208-002',projectName:'区域伙伴培训会',status:'处理中',planner:'赵磊',createdAt:'2026-12-08 09:10',history:[{action:'提交询价',by:'陈刚',time:'2026-12-08 09:10'},{action:'接单',by:'赵磊',time:'2026-12-08 09:20'}]}];
 // 沿用意向订单中已展示的历史询价，旧链接不再进入不存在的项目。
 seed.push({...defaults,id:'INQ-20260711-012',source:'intentInquiry',sourceLabel:'意向订单',sourceNo:'YX20240617012',customer:'上海某教育集团',contact:'张老师',phone:'182****7890',projectName:'研学定制团',topic:'北京航天研学／学校包团',type:'定制团',destination:'北京',people:'30',budget:'80000元',owner:'张明',requirement:'北京航天研学，30名学员，日期待确认',status:'处理中',history:[{action:'原询价资料',by:'张明',time:'历史示例'}]});
 const canLink=(r,p)=>!!r&&r.status==='处理中'&&!!p&&p.customer===r.customer&&(p.executionCompany||p.company)===r.executionCompany&&['草稿','待确认','进行中'].includes(p.status);
 function projectContext(r){if(r?.status!=='处理中')throw Error('请先接单，再关联项目');return {...clone(r),inquiryId:r.id,source:'customerInquiry',sourceLabel:'客户询价',sourceNo:r.id,customerBudget:[r.budgetType,r.budget,r.quoteCurrency].filter(Boolean).join(' · '),requirement:[r.requirement,r.referenceAdjust,r.specialRequest].filter(Boolean).join('；')};}
 // 同一页反复保存使用原编号；所有动作先核主状态，结束记录只能查看。
 function createStore(storage,initial=seed){
  let memory=null;
  const read=()=>{const raw=storage?storage.getItem(key):memory;return raw?JSON.parse(raw):clone(initial);};
  const write=rows=>{const raw=JSON.stringify(rows);if(storage)storage.setItem(key,raw);else memory=raw;return rows;};
  const get=id=>read().find(r=>r.id===id);
  const time=()=>new Date().toLocaleString('zh-CN',{hour12:false});
  function mutate(id,allowed,action,by,fn){const rows=read(),r=rows.find(x=>x.id===id);if(!r||!allowed.includes(r.status))throw Error('询价状态已变化，请重新查看');fn(r);r.updatedAt=time();(r.history||(r.history=[])).push({action,by:by||'经办人',time:r.updatedAt});write(rows);return clone(r);}
  function save(data,submit=false){const rows=read();let r=data.id?rows.find(x=>x.id===data.id):null;if(data.id&&(!r||r.status!=='草稿'))throw Error('该询价已提交或结束，不能重复提交');if(!r){r={id:'XJ-'+Date.now().toString(36).toUpperCase(),history:[],createdAt:time()};while(rows.some(x=>x.id===r.id))r.id+='1';rows.unshift(r);}const id=r.id,history=r.history,createdAt=r.createdAt;Object.assign(r,clone(data),{id,history,createdAt,status:submit?'待承接':'草稿',projectId:''});r.updatedAt=time();history.push({action:submit?'提交询价':'保存草稿',by:r.owner||'销售',time:r.updatedAt});write(rows);return clone(r);}
  return {list:read,get,save,
   accept:(id,planner,catalog)=>mutate(id,['待承接'],'接单',planner,r=>{if(!catalog.staff.some(s=>s.name===planner&&s.canPlan&&s.companies.includes(r.executionCompany)))throw Error('请选择执行公司的承接计调');r.planner=planner;r.status='处理中';}),
   close:(id,reason)=>mutate(id,['草稿','待承接','处理中'],'关闭询价','经办人',r=>{r.status='已关闭';r.closeReason=reason||'客户暂不推进';}),
   link:(id,p)=>mutate(id,['处理中'],'关联项目',p.owner,r=>{if(!canLink(r,p))throw Error('仅可关联同客户、同执行公司且未进入结项的项目');r.projectId=p.id;r.projectNameLinked=p.name;r.status='已关联项目';})
  };
 }
 const catalog={companies:[{name:'北京凯撒'},{name:'福建凯撒'}],staff:[['张三',['北京凯撒','福建凯撒'],true],['李梅',['北京凯撒','福建凯撒'],true],['赵磊',['北京凯撒'],true],['王芳',['北京凯撒'],true],['陈刚',['北京凯撒'],false],['周伟',['福建凯撒','北京凯撒'],true],['刘总监',['北京凯撒'],false]].map(([name,companies,canPlan])=>({name,companies,canPlan}))};
 return {key,statuses,defaults,seed,catalog,createStore,canLink,projectContext};
});
