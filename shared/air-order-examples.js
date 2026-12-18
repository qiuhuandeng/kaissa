/* 客户、资金和票务入口共用原订单示例，避免查看顺序影响客户未收金额。 */
(function(){
'use strict';
const M=window.AirOrders,C=window.AirCharterOrder,data=M.load();
if(data.confirmationDemoVersion&&data.detailDemoVersion)return;
window.AirDocuments.ensureExamples(data);
// Reuse two existing after-sales examples so detail records can be inspected from this list.
if(!data.detailDemoVersion&&window.AirBusiness&&C){
 const bd=window.AirBusiness.load();
 for(const id of ['HF20261017S03','HF20261017TG05']){const old=bd.orders.find(o=>o.id===id);if(!old||data.orders.some(o=>o.id===id))continue;const o={...M.blank(),...M.copy(old),customerType:'散客',supplier:'中国国际航空',carrier:'中国国际航空',fare:'',tax:'',operator:'孙丽',roster:{sourceVersion:1,claimed:1,accepted:1,pending:null},supplierConfirmed:true};o.people=old.people.map(p=>({...M.person(p.id,p.name),...p}));o.legs=old.legs.map(l=>({...M.leg(),...l}));o.tickets=old.tickets.map(t=>({cabin:'经济舱',meal:'普通餐',reason:'',...t}));o.history=[{text:'演示订单：引用原退改与结算案例',who:'孙丽 · 票务经办',time:'2026/10/17 09:00:00'}];data.orders.push(o);}
 if(!data.orders.some(o=>o.id==='HF20261018CH01')){const o=C.demo('外部客户分销');Object.assign(o,{id:'HF20261018CH01',state:'待确认',roster:{sourceVersion:1,claimed:1,accepted:1,pending:null},history:[{text:'演示包机供票：订购20席，首批名单12人',who:'孙丽 · 票务经办',time:'2026/10/18 09:00:00'}]});data.orders.push(o);}
 data.detailDemoVersion=1;
}

M.save(data);
})();
