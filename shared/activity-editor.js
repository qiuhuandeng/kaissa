/* 活动三步：基础信息直接填写；选券和产品在同页；提交统一审批。 */
(function(root){'use strict';
const U=root.CaesarCenterUI,M=U.M,H=U.handlers,{esc,num,money,btn,C}=U,F=U.field,G=U.grid,S=U.section;
const steps=['基础信息','选券与团期','审批提交'],req=U.require;
const list=v=>String(v||'').split(/[\s,，;；]+/).filter(Boolean);
function estimate(a){
 const d=a.delivery||{},s={...U.state,activities:[{...a,id:'preview'}]};
 if(d.scene==='专场'&&d.entry==='专属链接 / 二维码')return '邀请链接按实际到访核对，暂不预估人数';
 let n=0;
 for(const u of s.users){try{M.checkActivityEligibility(s,'preview',u.id);n++;}catch{/* 未入选 */}}
 return '预计符合参与条件 '+n+' 人'+(d.scene==='专场'&&d.capacity?'，本场最多 '+Math.min(n,d.capacity)+' 人':'')+' · 按当前档案估算，领券时另核券规则';
}
function placementHint(w){
 const p=M.placement(w);
 return w.delivery?.period==='每日定时'?(p?p.text+'。未排期额度不会自动补放。':'请核对活动起止时间、开放时段和投放量。'):'';
}
function progress(a){
 const d=a.delivery;if(!d)return '';
 const p=M.deliveryProgress(U.state,a);
 return S('参与与投放',U.description({'客户范围':estimate(a),'实际参与':p.people.size+' 人','累计投放':p.used+' / '+d.limit+' 张','总量剩余':p.left+' 张',...(d.period==='每日定时'?{'计划覆盖':placementHint(a),'今日时段':M.TODAY+' '+d.from+' 至 '+d.to,'今日已投':p.today+' / '+d.quota+' 张','本时段余量':p.available+' 张'}:{})}));
}
function audienceSelect(a){return F('eligibilityMode','参与客户',M.eligibility(a.eligibility).mode,'select',[['all','所选门店全部客户'],['conditions','按条件选择'],['uids','指定UID名单']]);}
function audienceFields(a){const r=M.eligibility(a.eligibility);return F('memberStores','成交门店',a.delivery?.scene==='直客'?r.stores:M.stores,'checks',M.stores,{full:true})+`<div class="cx-plan-wide cx-plan-audience-details" data-plan-conditions ${r.mode==='conditions'?'':'hidden'}>${G(F('memberType','会员身份',r.memberType,'select',['全部','会员','非会员'])+F('grades','会员等级',r.grades,'checks',M.gradeNames,{full:true})+F('companies','客户法人主体',r.companies,'checks',M.companies,{full:true}))}</div><div class="cx-plan-wide cx-plan-audience-details" data-plan-uids ${r.mode==='uids'?'':'hidden'}>${G(F('eligibilityUids','参与客户UID（一行一个）',r.uids.join('\n'),'textarea',[],{full:true})+F('planUidFile','导入UID名单（XLSX／CSV）','','file'))}<p data-plan-import-result></p></div>`;}
U.readWizard=()=>{if(!U.wizard)return;const w=U.wizard,f=U.read(U.app);if(U.app.querySelector('[data-offer-tier]'))U.readOffers(w);for(const k of ['name','level','start','end','target','description','owner','company','note'])if(f[k]!==undefined)w[k]=f[k];if(f.scene){
 w.delivery={scene:f.scene,entry:f.entry,org:f.org?.split('｜')[0],orgCompany:f.org?.split('｜')[1],phones:f.entry==='手机号名单'?list(f.phones):[],capacity:+f.capacity,period:f.period,from:f.hourFrom,to:f.hourTo,quota:+f.hourLimit,limit:+f.campaignLimit,token:w.delivery?.token||Math.random().toString(36).slice(2)};
 if(f.scene==='专场')w.eligibility=M.eligibility();else w.eligibility=M.eligibility({mode:f.eligibilityMode,memberType:f.memberType,grades:f.grades,stores:f.memberStores,companies:f.eligibilityMode==='conditions'?f.companies:[],uids:list(f.eligibilityUids)});}if(f.attachmentFile){w.attachment=f.attachmentFile.name;U.wizardFile=f.attachmentFile;}};
function basicFields(w){
 const r=w.delivery||{},special=r.scene==='专场',entry=r.entry||'企业名单';
 const orgs=CustomerPolicy.all().filter(x=>x.group==='集团客户'&&CustomerPolicy.active(x)).map(x=>x.name+'｜'+x.company);
 const audience=special?F('entry','参与方式',entry,'select',['企业名单','专属链接 / 二维码','手机号名单'])+
 (entry==='企业名单'?F('org','签约企业',r.org+'｜'+r.orgCompany,'select',orgs):entry==='手机号名单'?F('phones','参与手机号',(r.phones||['13820000000']).join('\n'),'textarea'): '<p class="cx-note">审批通过后在活动详情分享专属链接或二维码</p>')+
 F('capacity','专场人数上限（0 不限）',r.capacity||0,'number')+'<p class="cx-note">仅限专场客户，不叠加会员权益。</p>':audienceSelect(w)+audienceFields(w);
 const timed=r.period==='每日定时';
 const delivery=G(F('period','投放周期',r.period,'select',['活动期间','每日定时'])+F('campaignLimit','活动投放总量（张）',r.limit??5000,'number')+(timed?F('hourFrom','每日开始',r.from||'10:00','time')+F('hourTo','每日结束',r.to||'11:00','time')+F('hourLimit','每时段投放量（张）',r.quota||100,'number'):''));
 return G(F('id','活动编号',w.id,'text',[],{disabled:true})+F('name','活动名称',w.name)+F('level','活动级别',w.level,'select',['A','B','常规'])+F('target','应收流水目标（元）',w.target,'number')+F('start','活动开始时间',w.start,'datetime-local')+F('end','活动结束时间',w.end,'datetime-local')+F('owner','负责人',w.owner,'select',['周宁','张敏','李佳','孙丽'])+F('scene','活动类型',r.scene,'select',['直客','专场'])+audience+F('description','活动描述',w.description,'textarea',[],{full:true}))+'<p class="cx-note" id="estimateAudience">'+esc(estimate(w))+'</p>'+S('投放计划',delivery+'<p id="placementHint" aria-live="polite"></p>')+S('销售范围',U.activitySalesFields(w));}
const allowed=(o)=>{const scopes=o.templateSnapshot.tiers.filter(t=>o.tierIds.includes(t.id)).map(t=>M.templateProductScope(U.state,o.templateSnapshot,t));return{productIds:[...new Set(scopes.flatMap(s=>s.productIds))],scheduleIds:[...new Set(scopes.flatMap(s=>s.scheduleIds))]};};
const eligible=(t,a)=>t.sale==='启售'&&(a.schedulePolicy!=='empty'||!t.received);
function setSchedules(o,ids){
 const upper=new Set(allowed(o).scheduleIds),chosen=new Set(ids.filter(id=>upper.has(id)));
 o.activityScope={scheduleIds:[...chosen],productIds:[...new Set(U.state.schedules.filter(t=>chosen.has(t.id)).map(t=>t.product))]};
}
function chooseEligible(o,a){setSchedules(o,U.state.schedules.filter(t=>allowed(o).scheduleIds.includes(t.id)&&eligible(t,a)).map(t=>t.id));}
const productPages=new Map();
function productRows(o,a,editing){
 const upper=allowed(o),scope=M.activityOfferScope(U.state,o),page=productPages.get(o.id)||{size:20,page:1,key:'name',dir:1};productPages.set(o.id,page);
 const products=U.state.products.filter(p=>upper.productIds.includes(p.id)&&(editing||scope.productIds.includes(p.id))).map(p=>({...p,count:U.state.schedules.filter(t=>t.product===p.id&&scope.scheduleIds.includes(t.id)).length}));
 products.sort((a,b)=>(page.key==='count'?a.count-b.count:String(a[page.key]).localeCompare(String(b[page.key]),'zh-CN'))*page.dir);const pages=Math.max(1,Math.ceil(products.length/page.size));page.page=Math.min(page.page,pages);
 return `<div class="cx-table-wrap"><table class="cx-table cx-plan-products"><thead><tr>${[['name','产品名称'],['branch','产品归属／子公司'],['count','已选团期']].map(([key,label])=>`<th><button type="button" data-cx-action="plan-product-sort" data-id="${esc(o.id+'|'+key)}">${label} ${page.key===key?(page.dir===1?'↑':'↓'):'↕'}</button></th>`).join('')}<th class="cx-operation">操作</th></tr></thead><tbody>${products.slice((page.page-1)*page.size,page.page*page.size).map(p=>`<tr><td><div class="cx-plan-name">${esc(p.name)}</div><small>${p.id}</small></td><td>${esc(p.source+'／'+p.branch)}</td><td>${p.count?num(p.count)+' 个':'未选用'}</td><td class="cx-operation"><button type="button" class="cx-link" data-cx-action="${editing?'plan-adjust-product':'plan-view-product'}" data-id="${esc(o.id+'|'+p.id)}">${editing?'调整':'团期明细'}</button></td></tr>`).join('')||'<tr><td colspan="4" class="cx-empty">尚未选用产品</td></tr>'}</tbody></table></div><div class="cx-pagination"><span>共 ${products.length} 个产品</span><div><select data-plan-product-size="${esc(o.id)}" aria-label="产品每页条数">${[20,50,100].map(n=>`<option value="${n}" ${page.size===n?'selected':''}>${n}条／页</option>`).join('')}</select>${btn('plan-product-page','上一页',o.id+'|-1').replace('<button ',`<button ${page.page<=1?'disabled':''} `)}<span>${page.page} / ${pages}</span>${btn('plan-product-page','下一页',o.id+'|1').replace('<button ',`<button ${page.page>=pages?'disabled':''} `)}</div></div>`;
}
let productPicker;
function openProduct(key,editing){
 if(editing)U.readWizard();const [offerId,pid]=key.split('|'),a=editing?U.wizard:U.wizard||U.currentActivity,o=a.couponOffers.find(o=>o.id===offerId),product=U.state.products.find(p=>p.id===pid),scope=M.activityOfferScope(U.state,o);
 const rows=U.state.schedules.filter(t=>t.product===pid&&allowed(o).scheduleIds.includes(t.id)&&(editing||scope.scheduleIds.includes(t.id)));
 productPicker={offerId,pid,editing,a,rows,selected:new Set(rows.filter(t=>scope.scheduleIds.includes(t.id)).map(t=>t.id)),size:20,page:1,query:'',sort:'depart',dir:1};
 U.layer(product.name+' · '+(editing?'调整团期':'团期明细'),`<div class="cx-plan-schedule-toolbar"><input class="cx-inline-field" type="search" data-plan-schedule-search placeholder="搜索团期编号或日期" aria-label="搜索团期编号或日期"><span data-plan-schedule-count></span>${editing?btn('plan-schedule-all','全选可用')+btn('plan-schedule-clear','清空'):''}</div><div data-plan-schedule-table></div>${editing?`<p class="cx-scroll-note">仅显示该产品在所选券档位内的团期。${a.schedulePolicy==='empty'?'未启售或已有收客':'未启售'}团期不可新增；已勾选项可取消。</p>`:''}`,editing?btn('plan-schedule-save','确定','',true):'',{center:true,wide:true});paintSchedules();
}
function paintSchedules(){
 const p=productPicker,rows=p.rows.filter(t=>(t.id+' '+t.depart+' '+t.returned).includes(p.query)).sort((a,b)=>String(a[p.sort]).localeCompare(String(b[p.sort]))*p.dir),pages=Math.max(1,Math.ceil(rows.length/p.size));p.page=Math.min(p.page,pages);
 document.querySelector('[data-plan-schedule-count]').textContent='已选 '+p.selected.size+' / '+p.rows.length+' 个团期';
 document.querySelector('[data-plan-schedule-table]').innerHTML=`<div class="cx-table-wrap"><table class="cx-table"><thead><tr>${p.editing?'<th>选择</th>':''}<th><button type="button" data-cx-action="plan-schedule-sort" data-id="id">团期编号 ↕</button></th><th><button type="button" data-cx-action="plan-schedule-sort" data-id="depart">出发日期 ↕</button></th><th>回团日期</th><th>售卖状态</th><th>收客人数</th></tr></thead><tbody>${rows.slice((p.page-1)*p.size,p.page*p.size).map(t=>`<tr>${p.editing?`<td><input type="checkbox" data-plan-schedule="${t.id}" aria-label="选择${t.id}" ${p.selected.has(t.id)?'checked':''} ${!eligible(t,p.a)&&!p.selected.has(t.id)?'disabled':''}></td>`:''}<td>${t.id}</td><td>${t.depart}</td><td>${t.returned}</td><td>${U.badge(t.sale)}</td><td>${num(t.received)} 人</td></tr>`).join('')||'<tr><td colspan="6" class="cx-empty">暂无匹配团期</td></tr>'}</tbody></table></div><div class="cx-pagination"><span>共 ${rows.length} 条</span><div><select data-plan-schedule-size aria-label="团期每页条数">${[20,50,100].map(n=>`<option value="${n}" ${p.size===n?'selected':''}>${n}条／页</option>`).join('')}</select>${btn('plan-schedule-page','上一页','-1').replace('<button ',`<button ${p.page<=1?'disabled':''} `)}<span>${p.page} / ${pages}</span>${btn('plan-schedule-page','下一页','1').replace('<button ',`<button ${p.page>=pages?'disabled':''} `)}</div></div>`;
}
H['plan-adjust-product']=key=>openProduct(key,true);H['plan-view-product']=key=>openProduct(key,false);
H['plan-schedule-all']=()=>{productPicker.rows.filter(t=>eligible(t,productPicker.a)).forEach(t=>productPicker.selected.add(t.id));paintSchedules();};
H['plan-schedule-clear']=()=>{productPicker.selected.clear();paintSchedules();};
H['plan-schedule-save']=()=>{const p=productPicker,o=U.wizard.couponOffers.find(o=>o.id===p.offerId),scope=M.activityOfferScope(U.state,o),other=scope.scheduleIds.filter(id=>!p.rows.some(t=>t.id===id));setSchedules(o,other.concat([...p.selected]));U.close();changed();U.toast('产品团期已更新');};
H['plan-product-sort']=key=>{const [id,sort]=key.split('|'),p=productPages.get(id);p.dir=p.key===sort?-p.dir:1;p.key=sort;p.page=1;U.render();};
H['plan-product-page']=key=>{const [id,delta]=key.split('|'),p=productPages.get(id);p.page=Math.max(1,p.page+(+delta));U.render();};
H['plan-schedule-page']=delta=>{productPicker.page=Math.max(1,productPicker.page+(+delta));paintSchedules();};
H['plan-schedule-sort']=key=>{productPicker.dir=productPicker.sort===key?-productPicker.dir:1;productPicker.sort=key;paintSchedules();};
document.addEventListener('input',e=>{if(e.target.hasAttribute('data-plan-schedule-search')){productPicker.query=e.target.value.trim();productPicker.page=1;paintSchedules();}});
document.addEventListener('change',e=>{const el=e.target;if(el.dataset.planSchedule){el.checked?productPicker.selected.add(el.dataset.planSchedule):productPicker.selected.delete(el.dataset.planSchedule);paintSchedules();}if(el.hasAttribute('data-plan-schedule-size')){productPicker.size=+el.value;productPicker.page=1;paintSchedules();}if(el.dataset.planProductSize){const p=productPages.get(el.dataset.planProductSize);p.size=+el.value;p.page=1;U.render();}});
function bearerSummary(o){const rows=o.templateSnapshot.tiers.filter(r=>o.tierIds.includes(r.id)).map(r=>({label:M.priceSummary(r),text:M.couponRulesFor(U.state,o.templateSnapshot,r).allocations.map(x=>M.partyName(x.party)+' '+x.percent+'%').join('／')}));return new Set(rows.map(r=>r.text)).size<=1?(rows[0]?.text||'请选择档位'):rows.map(r=>r.label+'：'+r.text).join('；');}
function offersEditor(a,editing=true,showProducts=true){const offers=a.couponOffers||[];return (editing?`<div class="${offers.length?'cx-plan-add-toolbar':'cx-plan-add-empty'}">${btn('plan-add-coupon','＋ 添加优惠券','',true)}${offers.length>1?btn('plan-batch','多券批量选期','multi'):''}${offers.length?'':'<p>沿用所选券的品类与团期，可批量排除团期。</p>'}</div>`:'')+offers.map(o=>{const t=o.templateSnapshot,scope=M.activityOfferScope(U.state,o),upper=allowed(o);return `<section class="cx-offer-card" data-offer-id="${esc(o.id)}">${editing&&offers.length>1?'<label><input type="checkbox" data-bulk-offer="'+esc(o.id)+'" checked> 参与多券批量选期</label>':''}<div class="cx-offer-heading"><strong>${esc(t.name)} <small>V${t.version||1}</small></strong><span>${M.isPoints(t)?'积分兑换':'免费领取'}</span>${editing?btn('plan-remove-coupon','移除模板',o.id):''}</div><div class="cx-checks cx-offer-tiers">${t.tiers.filter(r=>editing||o.tierIds.includes(r.id)).map(r=>`<label>${editing?`<input type="checkbox" data-offer-tier value="${r.id}" ${o.tierIds.includes(r.id)?'checked':''}>`:''}${esc((r.points?r.points+'积分，':'')+M.priceSummary(r))}</label>`).join('')}</div><p class="cx-note">承担比例：${esc(bearerSummary(o))}。${esc(M.couponRuleText('stacking',M.normalizeCouponRules(t.useRules).stacking))}；使用规则沿用该券模板。</p>${editing?G(F('offerStart','领取／兑换开始',o.start,'datetime-local')+F('offerEnd','领取／兑换结束',o.end,'datetime-local')+F('offerTotal','活动券总额度（张）',o.total,'number')+F('offerPerUser','每人限领（张）',o.perUser,'number')+F('offerExpiry','活动结束后未用券',o.expireWithActivity?'expire':'keep','select',[['expire','随活动结束失效'],['keep','按券有效期使用']])):U.description({'领取／兑换时间':o.start+' 至 '+o.end,'活动额度':o.total+'张，每人'+o.perUser+'张','活动结束后':o.expireWithActivity?'未用券失效':'按券有效期使用'})}${showProducts?`<div class="cx-plan-product-head"><strong>活动团期</strong>${editing?btn('plan-batch','批量选择 / 排除',o.id):''}<span>模板可用 ${upper.productIds.length} 个产品；本活动选用 ${scope.productIds.length} 个产品、${scope.scheduleIds.length} 个团期</span></div>${productRows(o,a,editing)}`:""}</section>`;}).join('');}
H['plan-batch']=id=>{
 U.readWizard();const selected=[...U.app.querySelectorAll('[data-bulk-offer]:checked')].map(e=>e.dataset.bulkOffer);
 const targets=U.wizard.couponOffers.filter(o=>id==='multi'?selected.includes(o.id):o.id===id);
 if(!targets.length)return U.toast('请先勾选参与调整的优惠券');
 const ranges=targets.map(o=>new Set(allowed(o).scheduleIds)),current=targets.map(o=>new Set(o.activityScope.scheduleIds));
 const ids=new Set([...ranges[0]].filter(x=>ranges.every(set=>set.has(x))));
 const sel=new Set([...ids].filter(x=>current.every(set=>set.has(x)))),touched=new Map();
 function mark(key,on){touched.set(key,on);if(on)sel.add(key);else sel.delete(key);}
 const rows=U.state.schedules.filter(t=>ids.has(t.id)&&eligible(t,U.wizard));
 const el=U.layer('批量选择团期','<div class="cx-template-scope-search"><input id="batchQuery" placeholder="团号、产品、日期或目的地"><button class="btn btn-secondary" id="includeBatch">全选筛选结果</button><button class="btn btn-secondary" id="excludeBatch">排除筛选结果</button></div><p class="cx-note" id="batchCount"></p><div id="batchList"></div>',btn('batch-apply','确认选择','',true),{wide:true});
 let filtered,page=0;
 function paint(){
 filtered=rows.filter(t=>[t.id,t.name,t.depart,t.destination].join(' ').includes(batchQuery.value.trim()));
 batchCount.textContent=(targets.length>1?targets.length+' 张券，仅调整共同可用团期，未操作的各券选择保持不变。':'')+'符合 '+filtered.length+' 个团期，已选 '+sel.size+' 个';
 batchList.innerHTML='<table class="cx-table"><tbody>'+filtered.slice(page*30,page*30+30).map(t=>'<tr><td><input type="checkbox" data-row="'+esc(t.id)+'" '+(sel.has(t.id)?'checked':'')+'></td><td>'+esc(t.id)+'</td><td>'+esc(t.name)+'</td><td>'+t.depart+'</td></tr>').join('')+'</tbody></table><div class="cx-footer-actions"><button class="btn btn-secondary" id="prevBatch" '+(!page?'disabled':'')+'>上一页</button><button class="btn btn-secondary" id="nextBatch" '+((page+1)*30>=filtered.length?'disabled':'')+'>下一页</button></div>';
 for(const box of batchList.querySelectorAll('[data-row]')){
  const key=box.dataset.row;
  if(!touched.has(key)&&!sel.has(key)&&current.some(set=>set.has(key))){box.indeterminate=true;box.title='部分券已选择此团期';}
 }
 prevBatch.onclick=()=>{page--;paint()};nextBatch.onclick=()=>{page++;paint()};
 }
 batchQuery.oninput=()=>{page=0;paint()};includeBatch.onclick=()=>{filtered.forEach(t=>mark(t.id,true));paint()};excludeBatch.onclick=()=>{filtered.forEach(t=>mark(t.id,false));paint()};
 batchList.onchange=e=>{const x=e.target;mark(x.dataset.row,x.checked);paint()};
 H['batch-apply']=()=>{targets.forEach((o,i)=>{
   for(const [key,on] of touched)if(on)current[i].add(key);else current[i].delete(key);
   setSchedules(o,[...current[i]]);
  });U.close();changed()};paint();
};
function summary(a,showCouponNames=true){const rows=M.activityManifest(U.state,a);return share(a)+progress(a)+U.description({'活动类型':M.deliverySummary(a),'活动名称':a.name,'活动级别':a.level,'活动周期':a.start.replace('T',' ')+' 至 '+a.end.replace('T',' '),'应收目标':money(a.target),'负责人':a.owner,'销售范围':M.salesSummary(a.salesScope),'参与资格':(a.delivery?.scene==='专场'?'仅限本场受邀客户':M.eligibilitySummary(a.eligibility)),...(showCouponNames?{'关联券':(a.couponOffers||[]).map(o=>o.templateSnapshot.name+' V'+(o.templateSnapshot.version||1)).join('；')||'无',}:{}),'活动产品':new Set(rows.map(r=>r.product)).size+'个产品／'+rows.length+'个团期'});}
function share(a){
 const d=a.delivery;if(d?.entry!=='专属链接 / 二维码'||d.scene!=='专场'||!['已报批','上线'].includes(a.status))return '';
 const url=new URL('../../client/member-benefits.html',location.href);url.search=new URLSearchParams({activity:a.id,invite:d.token});
 const qr=qrcode(0,'M');qr.addData(url.href);qr.make();
 return '<div class="cx-template-scope-summary">'+qr.createSvgTag({cellSize:3,margin:8,scalable:false})+'<a class="cx-link" href="'+esc(url.href)+'">专属领取链接</a><input class="form-control" readonly value="'+esc(url.href)+'" onclick="this.select()"></div>';
}
function approvalCouponSummary(a){return (a.couponOffers||[]).map((o,i)=>{const t=o.templateSnapshot;return U.description({
 [(a.couponOffers.length>1?'关联券 '+(i+1):'关联券')]:t.name+' V'+(t.version||1),
 '领取方式':M.isPoints(t)?'积分兑换':'免费领取',
 '优惠档位':t.tiers.filter(r=>o.tierIds.includes(r.id)).map(r=>(r.points?num(r.points)+'积分，':'')+M.priceSummary(r)).join('；'),
 '承担比例':bearerSummary(o),
 '用券规则':M.couponRuleText('stacking',M.normalizeCouponRules(t.useRules).stacking)+'；使用规则沿用该券模板',
 '领取／兑换时间':o.start.replace('T',' ')+' 至 '+o.end.replace('T',' '),
 '活动额度':num(o.total)+' 张，每人 '+num(o.perUser)+' 张',
 '活动结束后':o.expireWithActivity?'未用券失效':'按券有效期使用'
 });}).join('');}
U.renderActivityEditor=()=>{if(!U.wizard){U.wizard=M.activityDraft(U.state,U.activity(U.params.get('id')));U.step=0;}const w=U.wizard,step=U.step||0;if(!['筹备','配置中'].includes(w.status)){U.app.innerHTML=U.summary(w.name,'activities')+'<div class="cx-note">当前活动'+esc(w.status)+'，请从详情查看；需要调整可复制新一期。</div>';return;}let content='';if(step===0)content=basicFields(w);if(step===1)content=offersEditor(w);if(step===2)content=`<div class="cx-plan-approval-summary">${summary(w,false)}${approvalCouponSummary(w)}</div>`+G(F('note','审批备注',w.note,'textarea',[],{full:true})+F('attachment','报批方案附件','','file',[],{hint:w.attachment||'可附Word、PDF'}))+`<p class="cx-note">进入系统统一审批，通过后按本次券版本、产品和团期范围执行。</p>`;U.app.innerHTML=U.summary(U.params.get('id')?'编辑活动':'新建活动','activities',btn('save-activity','保存草稿'))+U.steps(steps,step)+`<section class="cx-panel">${content}</section><div class="cx-footer-actions">${step?btn('wizard-prev','上一步'):''}${step<2?btn('wizard-next','下一步','',true):btn('submit-activity','提交审批','',true)}</div>`;if(step===0){U.readWizard();document.getElementById('estimateAudience').textContent=estimate(w);document.getElementById('placementHint').textContent=placementHint(w);}};
H['wizard-next']=()=>{U.readWizard();U.step=Math.min(2,U.step+1);U.render();};H['wizard-prev']=()=>{U.readWizard();U.step=Math.max(0,U.step-1);U.render();};
function changed(){U.dirty=true;U.render();}
let couponPicker;
function couponMatches(){const p=couponPicker,q=p.query.trim().toLowerCase();return p.items.filter(t=>(!p.type||M.couponPricingMethods(t).includes(p.type))&&(t.id+' '+t.name).toLowerCase().includes(q));}
function paintCouponPicker(){
 const p=couponPicker,rows=couponMatches(),pages=Math.max(1,Math.ceil(rows.length/p.size));p.page=Math.min(p.page,pages);p.visible=rows.slice((p.page-1)*p.size,p.page*p.size);
 const linked=new Set(U.wizard.couponOffers.map(o=>o.template));
 document.querySelector('[data-plan-coupon-results]').innerHTML=`<div class="cx-table-wrap"><table class="cx-table cx-plan-coupon-table"><thead><tr><th style="width:36px"><input type="checkbox" data-plan-coupon-all aria-label="选择本页优惠券"></th><th>优惠券</th><th>券类型</th><th>优惠内容</th><th class="cx-num">适用产品</th></tr></thead><tbody>${p.visible.map(t=>`<tr class="${linked.has(t.id)?'cx-plan-coupon-linked':''}"><td><input type="checkbox" data-plan-coupon-id="${esc(t.id)}" aria-label="选择${esc(t.name)}" ${p.selected.has(t.id)||linked.has(t.id)?'checked':''} ${linked.has(t.id)?'disabled':''}></td><td><span>${esc(t.name)}</span><small>${esc(t.id)}${linked.has(t.id)?' · 已添加':''}</small></td><td>${esc(M.couponPricingLabel(t))}</td><td><span>${esc(M.priceSummary(t.tiers[0]))}</span><small>${t.tiers.length>1?'共 '+t.tiers.length+' 个档位':'单档优惠'}${M.isPoints(t)?' · 积分兑换':''}</small></td><td class="cx-num">${M.templateProductScope(U.state,t).productIds.length} 个</td></tr>`).join('')||'<tr><td colspan="5" class="cx-empty">没有找到优惠券，请更换名称、编号或券类型</td></tr>'}</tbody></table></div><div class="cx-pagination"><span>共 ${rows.length} 张优惠券</span><div><select data-plan-coupon-size aria-label="优惠券每页条数">${[20,50,100].map(n=>`<option value="${n}" ${p.size===n?'selected':''}>${n}条／页</option>`).join('')}</select>${btn('plan-coupon-page','上一页','-1').replace('<button ',`<button ${p.page<=1?'disabled':''} `)}<span>${p.page} / ${pages}</span>${btn('plan-coupon-page','下一页','1').replace('<button ',`<button ${p.page>=pages?'disabled':''} `)}</div></div>`;
 syncCouponSelection();
}
function syncCouponSelection(){
 const p=couponPicker,linked=new Set(U.wizard.couponOffers.map(o=>o.template)),available=p.visible.filter(t=>!linked.has(t.id)),selected=available.filter(t=>p.selected.has(t.id)).length,all=document.querySelector('[data-plan-coupon-all]');
 all.checked=available.length>0&&selected===available.length;all.indeterminate=selected>0&&selected<available.length;all.disabled=!available.length;
 document.querySelector('[data-plan-coupon-count]').textContent='已选 '+p.selected.size+' 张';const submit=document.querySelector('[data-cx-action=plan-coupons-confirm]');submit.disabled=!p.selected.size;submit.textContent=p.selected.size?'添加已选（'+p.selected.size+'）':'添加已选';
}
H['plan-add-coupon']=()=>{
 U.readWizard();couponPicker={items:U.state.templates.filter(t=>t.status==='启用'&&t.tiers?.length),selected:new Set(),query:'',type:'',page:1,size:20,visible:[]};
 const types=M.pricingTypes.filter(([method])=>couponPicker.items.some(t=>M.couponPricingMethods(t).includes(method)));
 U.layer('添加优惠券',`<div class="cx-plan-coupon-search"><input type="search" data-plan-coupon-search aria-label="搜索优惠券" placeholder="搜索优惠券名称或编号"><select data-plan-coupon-type aria-label="优惠券类型"><option value="">全部券类型</option>${types.map(([id,name])=>`<option value="${esc(id)}">${esc(name)}</option>`).join('')}</select><span data-plan-coupon-count></span></div><div data-plan-coupon-results></div>`,btn('plan-coupons-confirm','添加已选','',true),{center:true,wide:true}).classList.add('cx-plan-selection-modal','cx-plan-coupon-modal');
 paintCouponPicker();document.querySelector('[data-plan-coupon-search]').focus();
};
H['plan-coupon-page']=delta=>{couponPicker.page=Math.max(1,couponPicker.page+(+delta));paintCouponPicker();};
H['plan-coupons-confirm']=()=>{
 const selected=[...couponPicker.selected].filter(id=>!U.wizard.couponOffers.some(o=>o.template===id));req(selected.length,'请选择优惠券');
 const offers=selected.map(id=>{const t=U.template(id),o=M.makeCouponOffer(U.state,U.wizard,id,{tierIds:[t.tiers[0].id]});chooseEligible(o,U.wizard);return o;});
 U.wizard.couponOffers.push(...offers);U.wizard.coupons=U.wizard.couponOffers.map(o=>o.template);U.close();changed();U.toast('已添加 '+offers.length+' 张优惠券，适用产品已展示');
};
document.addEventListener('input',e=>{if(e.target.hasAttribute('data-plan-coupon-search')){couponPicker.query=e.target.value;couponPicker.page=1;paintCouponPicker();}});
document.addEventListener('change',e=>{const el=e.target;
 if(el.hasAttribute('data-plan-coupon-type')){couponPicker.type=el.value;couponPicker.page=1;paintCouponPicker();}
 if(el.hasAttribute('data-plan-coupon-size')){couponPicker.size=+el.value;couponPicker.page=1;paintCouponPicker();}
 if(el.dataset.planCouponId){el.checked?couponPicker.selected.add(el.dataset.planCouponId):couponPicker.selected.delete(el.dataset.planCouponId);syncCouponSelection();}
 if(el.hasAttribute('data-plan-coupon-all')){const linked=new Set(U.wizard.couponOffers.map(o=>o.template));couponPicker.visible.filter(t=>!linked.has(t.id)).forEach(t=>el.checked?couponPicker.selected.add(t.id):couponPicker.selected.delete(t.id));paintCouponPicker();}
});
H['plan-remove-coupon']=id=>{U.readWizard();U.wizard.couponOffers=U.wizard.couponOffers.filter(o=>o.id!==id);U.wizard.coupons=U.wizard.couponOffers.map(o=>o.template);changed();};
async function persist(submit){U.readWizard();const w=M.clone(U.wizard);w.target=+w.target;w.actual??=0;w.orders??=[];w.created??=M.NOW;w.coupons=w.couponOffers.map(o=>o.template);if(submit)M.validateActivityPlan(U.state,w);const file=await U.fileData(U.wizardFile);const save=()=>U.commit(s=>{const existing=s.activities.find(a=>a.id===w.id);req(!existing||['筹备','配置中'].includes(existing.status),'活动状态已变化，请刷新后重试');w.status=submit?'报批中':'筹备';delete w.approvedConfig;const i=s.activities.findIndex(a=>a.id===w.id);if(i<0)s.activities.unshift(w);else s.activities[i]=w;M.syncActivityManifest(s,w);if(file){s.attachments=s.attachments.filter(x=>x.id!==w.id);s.attachments.push({id:w.id,...file});}for(const t of s.templates){t.activityIds=t.activityIds.filter(id=>id!==w.id);if(w.coupons.includes(t.id))t.activityIds.push(w.id);}if(submit)M.request(s,'活动报批',w.id,{attachment:w.attachment},w.note||'提交活动券与产品清单');M.audit(s,w.id,submit?'活动报批':'保存活动',w.name);return w.id;},submit?'已提交系统统一审批':'活动草稿已保存');const finish=()=>{if(save()){U.dirty=false;U.go(submit?'activity-detail':'activity-edit',{id:w.id});}};if(submit)U.confirmAction('提交活动审批',w.name+'；'+w.level+'级；'+M.activityManifest(U.state,w).length+'个团期',finish);else finish();}
H['save-activity']=()=>persist(false);H['submit-activity']=()=>persist(true);
const oldLaunch=H['activity-launch'];H['activity-launch']=id=>{if(!(U.activity(id).flowVersion>=2))return oldLaunch(id);U.confirmAction('活动上线','按已审批的券版本、产品与团期范围执行。上线后不可扩大团期范围。',()=>U.commit(s=>M.launchActivityPlan(s,s.activities.find(a=>a.id===id)),'活动已上线'));};
const oldCopy=H['activity-copy'];H['activity-copy']=id=>{if(!(U.activity(id).flowVersion>=2))return oldCopy(id);U.confirmAction('复制活动','复制关联券与产品配置，建立新一期活动并重新审批。',()=>{const result=U.commit(s=>{const a=M.activityDraft(s,s.activities.find(a=>a.id===id));a.id=M.id(s,'HD');a.name+=' · 新一期';a.status='筹备';a.orders=[];a.actual=0;a.start='2026-11-01T10:00';a.end='2026-11-30T23:59';delete a.approvedConfig;a.couponOffers.forEach(o=>{o.id=a.id+'::'+o.template;o.start=a.start;o.end=a.end;});s.activities.unshift(a);M.syncActivityManifest(s,a);M.audit(s,a.id,'复制活动',id);return a.id;});if(result)U.go('activity-edit',{id:result});});};
document.addEventListener('change',async e=>{if(U.page!=='activity-edit')return;const el=e.target;try{if(document.getElementById('estimateAudience')){U.readWizard();estimateAudience.textContent=estimate(U.wizard);document.getElementById('placementHint').textContent=placementHint(U.wizard);}if(['scene','entry','period'].includes(el.name)){U.readWizard();changed();return;}if(el.name==='eligibilityMode'){U.readWizard();U.app.querySelector('[data-plan-conditions]').hidden=el.value!=='conditions';U.app.querySelector('[data-plan-uids]').hidden=el.value!=='uids';}if(el.hasAttribute('data-offer-tier')){U.readWizard();const o=U.wizard.couponOffers.find(o=>o.id===el.closest('[data-offer-id]').dataset.offerId);setSchedules(o,M.activityOfferScope(U.state,o).scheduleIds);changed();}if(el.name==='planUidFile'&&el.files[0]){const file=el.files[0],rows=(await root.CaesarCenterFiles.readGrid(file)).flat().map(String).map(x=>x.trim()).filter(x=>x&&!/^(会员)?UID$/i.test(x));M.validateEligibility(U.state,{mode:'uids',uids:rows});U.app.querySelector('[name=eligibilityUids]').value=rows.join('\n');U.app.querySelector('[data-plan-import-result]').textContent=file.name+'：已校验 '+rows.length+' 人';U.readWizard();U.dirty=true;}}catch(error){U.error(error);}});
// Preserve inline changes when the shared shell redraws a page.
const render=U.render;U.render=()=>{if(U.page==='activity-edit'&&U.wizard)U.readWizard();return render();};
const renderSpecial=U.renderSpecial;U.renderSpecial=()=>{if(U.page==='activity-edit')return U.renderActivityEditor();renderSpecial();if(U.page!=='activity-detail')return;const a=U.currentActivity;if(!(a?.flowVersion>=2))return;const panel=U.app.querySelector('.cx-panel.flush>.cx-panel');if(!panel)return;U.app.querySelector('[data-cx-tab="产品范围"]').textContent='活动产品';if(!U.tab||U.tab==='基础信息'){panel.innerHTML=summary(a)+'<div id="cxActivityChart" class="cx-chart"></div>';U.chart('cxActivityChart',['第1周','第2周','第3周','第4周'],[.15,.4,.7,1].map(x=>Math.round(a.actual*x)),'累计流水');}if(U.tab==='产品范围')panel.innerHTML=offersEditor(a,false);if(U.tab==='关联券'&&['筹备','配置中'].includes(a.status)){const button=panel.querySelector('[data-cx-action=activity-add-coupon]');if(button){button.dataset.cxAction='activity-edit';button.textContent='编辑活动产品';}}};
const enrich=U.enrich;U.enrich=r=>{const x=enrich(r);if(r.flowVersion>=2){x.sources=[...new Set(M.activityProducts(U.state,r).map(p=>p.source))];x.scheduleCount=M.activityManifest(U.state,r).length;}return x;};
const renderList=U.renderList;U.renderList=()=>{const a=U.activity(U.params.get('activity'));if(U.page==='activity-whitelist'&&a?.flowVersion>=2){U.currentActivity=a;U.app.innerHTML=U.summary(a.name+' · 活动产品','activities')+`<section class="cx-panel">${offersEditor(a,false)}</section>`;return;}return renderList();};
})(window);
