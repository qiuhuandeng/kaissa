(function(root){'use strict';const U=root.CaesarCenterUI,{M,C,esc,num,money,btn}=U,F=U.field;
const summary=(title,back,actions='',sub='')=>`<div class="cx-summary"><div><div class="cx-info">${back?`<a class="cx-link" href="${U.backLink(back)}" data-cx-back><span aria-hidden="true">‹</span> 返回</a>`:''}<h1>${esc(title)}</h1></div>${sub?`<p>${sub}</p>`:''}</div><div class="cx-actions">${actions}</div></div>`;
const section=(title,body)=>`<section class="cx-section"><h3 class="cx-section-title">${title}</h3>${body}</section>`;
const grid=s=>`<div class="cx-grid">${s}</div>`;
U.summary=summary;U.section=section;U.grid=grid;
U.levelFields=(levels,disabled=false)=>`<div class="cx-table-wrap"><table class="cx-table" id="cxLevelFields"><thead><tr><th>等级</th><th>消费下限（含）</th><th>消费上限（不含）</th><th>积分加速倍数</th><th>年度活动次数</th><th>等级有效期</th></tr></thead><tbody>${levels.map((r,i)=>`<tr data-grade="${i}"><td>${disabled?U.badge(r.name,'grade'):'<input class="cx-inline-field" data-level-name value="'+esc(r.name)+'">'}</td>${['min','max','multiplier','annual'].map(k=>`<td><input class="cx-inline-field" type="number" step="${k==='multiplier'?'.1':'1'}" data-level-field="${k}" value="${r[k]??''}" ${disabled||k==='max'&&i===levels.length-1?'disabled':''} aria-label="${r.name}${k}"></td>`).join('')}<td>${esc(r.validity)}</td></tr>`).join('')}</tbody></table></div>`;
U.gradeBenefitFields=v=>{const r=v.benefitDefinitions?.find(r=>r.id===v.benefitSource);if(!r)return '';return U.description({'权益名称':r.name,'权益说明':r.description,'变更原因':v.summary})+(r.kind==='service'?U.table(M.gradeNames.map(name=>({name,treatment:r.values?.[name]||'不享有'})),[C('name','会员等级','grade'),C('treatment','权益待遇','',360)],[],{all:true}):'');};
U.pointFields=(v,disabled=false)=>{const ex={disabled};return section('基础积分规则',grid(F('baseRate','基础积分比例（%）',v.baseRate,'number',[],ex)+F('rounding','取整规则',v.rounding,'select',['基础四舍五入后乘倍率，最终四舍五入'],ex))+`<p class="cx-note">获取触发：实际付款客户的官方有效订单回团或核销后入账。消费1万元基础积分1,500分；黑钻加速后合计4,500分。</p>`)+section('等级加速倍数',`<div class="cx-info">${U.state.levelVersions.find(x=>x.status==='生效中').levels.map(r=>`<span>${U.badge(r.name,'grade')} ×${r.multiplier}</span>`).join('')}<a class="cx-link" href="${U.link('level-rules')}">查看等级规则</a></div>`)+section('积分使用规则',grid(F('ratio','抵扣比例（积分抵1元）',v.ratio,'number',[],ex)+F('cap','单笔抵扣上限（%）',v.cap,'number',[],ex)+F('scope','可抵扣产品范围',v.scope,'checks',['自营','甄选'],ex)+`<label class="cx-field"><span>外采产品</span><span><input type="checkbox" disabled> 不参与抵扣</span></label>`+F('exclude','不可抵扣费用类型',v.exclude,'checks',['保险','税费','签证代收款','升舱费','其他代收款'],{...ex,full:true})))+section('积分有效期',grid(F('days','有效期天数',v.days,'number',[],ex)+F('consumeOrder','扣减规则','先获取先使用（FIFO）','text',[],{disabled:true})+F('expiryTime','过期清零时间点',v.expiryTime,'time',[],ex)+F('refund','退款积分处理',v.refund,'text',[],{disabled:true})))+section('积分到期提醒',grid(F('reminder','提醒开关',v.reminder?'开启':'关闭','select',['开启','关闭'],ex)+F('remindDays','提前天数，逗号分隔',v.remindDays,'text',[],ex)+F('channels','提醒渠道',v.channels,'checks',['小程序消息','短信'],ex)));};
function memberDetail(){const uid=U.params.get('uid'),u=U.user(uid);if(!u){U.app.innerHTML='<div class="cx-empty">未找到会员档案</div>';return;}U.currentMember=u;const lv=U.state.levelVersions.find(x=>x.status==='生效中').levels,next=u.member&&lv[lv.findIndex(l=>l.name===u.grade)+1],tabs=['基础信息','身份轨迹','等级信息','积分账户','订单轨迹','券包','权益使用记录','操作日志'],tab=U.tab||tabs[0];const near=U.state.pointBatches.filter(b=>b.uid===u.id&&b.expires<= '2026-11-21'&&b.expires>=M.TODAY).reduce((n,b)=>n+b.remaining,0);let body='';
if(tab==='基础信息')body=U.description({'UID':u.id,'手机号':u.phone.replace(/(\d{3})\d{4}(\d{4})/,'$1****$2'),'姓名 / 昵称':u.name,'授权昵称':u.nickname||'—','注册时间':u.registered,'首次成为会员时间':u.joined||'尚未入会','数据来源':u.channel,'成交门店':[...new Set(U.state.orders.filter(o=>o.uid===uid).map(o=>o.store))].join('、')||'—','经营主体':[...new Set(U.state.orders.filter(o=>o.uid===uid).map(o=>o.company).filter(Boolean))].join('、')||'—','实付主体识别':u.payer,'内部运营备注':u.remark})+`<div class="cx-footer-actions">${btn('member-note','编辑内部备注',u.id)}</div>`;
if(tab==='等级信息'){const changes=U.state.levelChanges.filter(x=>x.uid===u.id).map(U.enrich);body=`<div class="cx-note">${U.badge(u.grade,'grade')} 有效期：${esc(u.expires)}；近12个月消费 ${money(u.spend)}；${!u.member?'尚未实名入会':next?'距'+next.name+'还差'+money(Math.max(0,next.min-u.spend)):'已达到最高等级'}</div>`+U.table(changes,[C('time','变更时间'),C('old','原等级','grade'),C('grade','新等级','grade'),C('type','变更类型'),C('source','触发来源'),C('amount','消费快照','money')],['snapshot'])+`<h3 class="cx-section-title">各月回团实收</h3><div class="cx-months">${Array.from({length:12},(_,i)=>{const d=new Date(Date.UTC(2026,9-i,1));return`<div><span>${d.toISOString().slice(0,7)}</span><strong class="cx-sub">${money(U.state.orders.filter(o=>o.uid===u.id&&o.status==='已完成'&&!o.special&&o.returned?.slice(0,7)===d.toISOString().slice(0,7)).reduce((n,o)=>n+Math.max(0,(+o.paid||0)-(+o.refund||0)),0))}</strong></div>`;}).join('')}</div>`;}
if(tab==='积分账户'){const type=U.detailPointType||'';const rows=U.state.pointFlows.filter(x=>x.uid===u.id&&(!type||x.type===type));body=`<div class="cx-info" style="margin-bottom:12px"><select class="cx-inline-field" style="width:170px" data-detail-point-type><option value="">全部积分类型</option>${[...new Set(U.state.pointFlows.filter(r=>r.uid===u.id).map(r=>r.type))].map(t=>`<option ${type===t?'selected':''}>${t}</option>`).join('')}</select>${btn('export','导出Excel')}</div>`+U.table(rows,[C('id','流水编号','',210),C('time','时间','',170),C('type','类型','status'),C('qty','数量','delta'),C('order','关联订单','order',190),C('balance','变动后余额','number'),C('expires','过期时间')]);}
if(tab==='身份轨迹'){
 const first=U.state.orders.filter(o=>o.uid===uid).sort((a,b)=>a.created.localeCompare(b.created))[0];
 const rows=[{time:u.registered,type:'建立档案',source:u.channel}];
 if(u.joined)rows.push({time:u.joined,type:'成为会员',source:'首次入会'});
 if(first)rows.push({time:first.created,type:'首次下单',source:[first.store,first.id].filter(Boolean).join(' · ')});
 for(const x of U.state.levelChanges.filter(x=>x.uid===uid))rows.push({time:x.time,type:x.type,source:[x.old+' → '+x.grade,x.source].join(' · ')});
 body=U.table(rows.sort((a,b)=>String(b.time).localeCompare(a.time)),[C('time','时间'),C('type','身份事件'),C('source','来源及变化')],[],{all:true});
}
if(tab==='订单轨迹'){
 const orders=U.state.orders.filter(x=>x.uid===uid),shops=new Map();
 for(const o of orders){
  if(o.status==='已取消')continue;
  const store=o.store||'无成交门店',row=shops.get(store)||{store,count:0,paid:0,refund:0};
  row.count++;row.paid+=o.paid||0;row.refund+=o.refund||0;row.net=row.paid-row.refund;shops.set(store,row);
 }
 body=shops.size?section('按成交门店汇总',U.table([...shops.values()],[C('store','成交门店'),C('count','订单数'),C('paid','实收','money'),C('refund','退款','money'),C('net','退款后金额','money')],[],{all:true})):'<p class="cx-note">暂无成交订单，不分配门店。</p>';
 body+=U.table(orders,[C('id','订单号','order',190),C('store','成交门店'),C('created','下单时间','',165),C('name','产品名称','',245),C('amount','原价','money'),C('paid','实收金额','money'),C('refund','退款金额','money'),C('returned','回团／核销日期','',155),C('pointStatus','积分发放状态','status'),C('status','订单状态','status')],['order-points']);}
if(tab==='券包'){const wallet=U.state.wallet.filter(x=>x.uid===u.id);body=`<div class="cx-actions" style="margin-bottom:12px">${btn('member-redeem','积分兑换优惠券',u.id,true)}</div><div class="cx-card-grid">${[['可用及待领取',['已领取','已发放','已锁定']],['已使用',['已使用']],['已过期',['已过期','已回收']]].map(([label,statuses])=>`<div><h3 class="cx-section-title">${label}</h3>${wallet.filter(w=>statuses.includes(w.status)).map(w=>`<article class="cx-ticket"><h3>${esc(w.name)}</h3><strong>${esc(M.priceSummary(w.terms))}</strong><p>${U.badge(w.status)} · ${num(w.points)}积分</p><p>有效期至 ${esc(w.expires)}</p><p>活动：${esc(U.activity(w.activity)?.name||'常规会员权益')}</p>${btn('wallet-view','查看',w.id)} ${w.status==='已领取'?btn('coupon-use','订单用券',w.id):''}</article>`).join('')||'<p class="cx-empty">暂无记录</p>'}</div>`).join('')}</div>`;}
if(tab==='权益使用记录'){const q=root.CaesarBenefits?.quota(U.state,u.id),rights=root.CaesarBenefits?.gradeRights(U.state).filter(r=>r.status==='生效中'&&r.grades.includes(u.grade))||[];body=section('当前等级权益',U.table(rights.map(r=>({...U.enrich(r),...(r.kind==='service'?{ruleSummary:r.values?.[u.grade]||r.description}:{})})),[C('name','权益名称','',200),C('kindName','权益类型'),C('ruleSummary','权益标准','',260)],[],{all:true}))+(q?section('年度活动权益',U.description({'当前等级':u.grade,'年度上限':q.total+'次','已使用':q.used+'次','报名冻结':q.held+'次','剩余可用':q.remaining+'次'})):'')+section('会员活动',U.table(U.state.invitations.filter(x=>x.uid===u.id).map(U.enrich),[C('name','活动名称','',260),C('time','邀请时间'),C('status','报名状态','status'),C('quotaState','年度次数')],[],{all:true}))+section('第三方权益',U.table(U.state.benefitUses.filter(x=>x.uid===u.id).map(U.enrich),[C('partnerName','合作方','',240),C('benefitName','权益名称','',210),C('applied','申请时间'),C('mode','领取方式'),C('points','消耗积分','number'),C('status','状态','status')],[],{all:true}));}
if(tab==='操作日志')body=U.table(U.state.logs.filter(x=>x.object===u.id),[C('id','日志编号','',210),C('time','操作时间','',170),C('type','操作类型'),C('by','操作人'),C('detail','内容','',360)])+'<p class="cx-note">所有后台操作保留记录，不提供删除入口。</p>';
U.app.innerHTML=summary('会员详情','members',btn('freeze',u.status==='冻结'?'解冻':'冻结',u.id)+(u.member?btn('manual-grade','人工调级',u.id)+btn('manual-points','手工补发积分',u.id):'')+btn('member-message','发送消息',u.id))+
`<div class="cx-summary"><div class="cx-info"><div class="cx-avatar">${esc(u.avatar)}</div><div><strong>${esc(u.name)}</strong> ${U.badge(u.status)}<p><span title="${esc(u.phone)}">${esc(u.phone.replace(/(\d{3})\d{4}(\d{4})/,'$1****$2'))}</span> · ${u.id}</p></div></div><div>${U.badge(u.grade,'grade')} ${U.value(u,{key:'expires',format:'expiry'})}<p>${next?'距'+next.name+'还差'+money(Math.max(0,next.min-u.spend)):u.member?'最高等级会员':'实名后为蓝卡'}</p></div></div>`+U.stats([['可用积分',u.balance-u.frozen],['冻结积分',u.frozen],['即将过期',near],['累计获取／消耗',num(u.obtained)+'／'+num(u.consumed)]])+`<section class="cx-panel flush">${U.tabs(tabs)}<div class="cx-panel" style="border:0">${body}</div></section>`;}
function levelRules(){const active=U.state.levelVersions.find(v=>v.status==='生效中'),v=U.state.levelVersions.find(v=>v.id===U.params.get('version'))||active;U.app.innerHTML=summary('等级规则配置',null,btn('new-level-version','新建版本','',true),`当前生效 ${active.id} · 生效日期 ${active.effective}`)+`<div class="cx-panel"><h3 class="cx-section-title">${esc(v.name)} ${U.badge(v.status)}</h3>${U.levelFields(v.levels,true)}<p class="cx-note">回团次日凌晨按前 12 个月订单实收累计评估，满减、早鸟和积分抵现不计入。升级有效期 12 个月，最高档无上限。修改通过复制新版本办理，审批通过后按公示生效日期执行。</p></div><section class="cx-panel flush">${U.table(U.state.levelVersions,[C('id','版本号','',170),C('created','创建时间','',165),C('notice','公示日期'),C('effective','生效日期'),C('by','创建人'),C('status','状态','status')],['level-version-view'])}</section>`;}
function pointRules(){const active=U.state.pointVersions.find(v=>v.status==='生效中')||U.state.pointVersions[0];U.app.innerHTML='<div class="cx-note">现行示例供核对。积分比例与等级加速系数待会员部确认。</div>'+summary('积分规则配置',null,btn('new-point-version','新建版本','',true),`${active.id} · 生效日期 ${active.effective}`)+`<div class="cx-panel">${U.pointFields(active,true)}</div><section class="cx-panel flush">${U.table(U.state.pointVersions,[C('id','版本号','',180),C('created','创建时间','',170),C('notice','公示日期'),C('effective','生效日期'),C('status','状态','status')],['point-version-view'])}</section>`;}
const offerTierText=r=>(r.points?num(r.points)+'积分 · ':'')+M.priceSummary(r);
U.offerFields=a=>{
 const offers=a.couponOffers||[],available=U.state.templates.filter(t=>t.status==='启用'&&(t.type!=='direct'||a.flowVersion===3)&&!offers.some(o=>o.template===t.id));
 return `<div class="cx-offer-toolbar"><select class="cx-inline-field" data-offer-template aria-label="选择券模板">${available.map(t=>`<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</select>${btn('offer-add','关联优惠券')}${U.page==='activity-edit'?`<a class="cx-link" href="${U.link('coupon-templates')}">优惠券</a>`:''}</div>`+
 offers.map(o=>`<section class="cx-offer-card" data-offer-id="${esc(o.id)}"><div class="cx-offer-heading"><strong>${esc(o.templateSnapshot.name)}</strong><span>${M.isPoints(o.templateSnapshot)?'积分兑换':'免费领取'}</span>${btn('offer-delete','移除',o.id)}</div><div class="cx-checks cx-offer-tiers">${o.templateSnapshot.tiers.map(r=>`<label><input type="checkbox" data-offer-tier value="${esc(r.id)}" ${o.tierIds.includes(r.id)?'checked':''}>${esc(offerTierText(r))}</label>`).join('')}</div>${grid(F('offerStart','领取／兑换开始',o.start,'datetime-local')+F('offerEnd','领取／兑换结束',o.end,'datetime-local')+F('offerTotal','活动券总额度（张）',o.total,'number')+F('offerPerUser','每人限领（张）',o.perUser,'number')+F('offerExpiry','活动结束后未用券',o.expireWithActivity?'expire':'keep','select',[['expire','随活动结束失效'],['keep','按领取后有效期使用']]))}<div class="cx-note">适用范围沿用所选券模板：${M.templateProductScope(U.state,o.templateSnapshot).productIds.length} 个产品、${M.templateProductScope(U.state,o.templateSnapshot).scheduleIds.length} 个团期。${btn('offer-scope','查看适用范围',o.id)}</div></section>`).join('')+(offers.length?'':'<div class="cx-empty">暂无关联券</div>');
};
U.readOffers=(a,container=U.app)=>{
 container.querySelectorAll('[data-offer-id]').forEach(el=>{const o=a.couponOffers.find(o=>o.id===el.dataset.offerId);if(!o)return;
 const field=n=>el.querySelector('[name="'+n+'"]')?.value;
 o.tierIds=[...el.querySelectorAll('[data-offer-tier]:checked')].map(e=>e.value);
 Object.assign(o,{start:field('offerStart'),end:field('offerEnd'),total:+field('offerTotal'),perUser:+field('offerPerUser'),expireWithActivity:field('offerExpiry')==='expire'});
 });a.coupons=(a.couponOffers||[]).map(o=>o.template);
};
U.activityOfferTable=a=>{
 const rows=(a.couponOffers||[]).map(o=>{const ws=U.state.wallet.filter(w=>w.activity===a.id&&w.template===o.template);return{id:o.id,name:o.templateSnapshot.name,tierLabels:o.templateSnapshot.tiers.filter(r=>o.tierIds.includes(r.id)).map(offerTierText).join('；'),mode:M.isPoints(o.templateSnapshot)?'积分兑换':'免费领取',total:o.total,received:ws.length,used:ws.filter(w=>w.status==='已使用').length,period:o.start.replace('T',' ')+' 至 '+o.end.replace('T',' ')};});
 return U.table(rows,[C('name','券名称','',230),C('tierLabels','已选档位','',280),C('mode','获取方式'),C('total','活动额度','number'),C('received','已获得','number'),C('used','已使用','number'),C('period','领取／兑换时间','',260)],['offer-view',...(['上线','已报批','配置中'].includes(a.status)?['offer-deliver','offer-entry']:[]),...(a.status!=='已结束'?['offer-remove']:[])]);
};

function activityEdit(){U.renderActivityEditor();}
function activityDetail(){const a=U.activity(U.params.get('id'));if(!a){U.app.innerHTML='<div class="cx-empty">未找到活动</div>';return;}U.currentActivity=a;const tabs=['基础信息','产品范围','关联券','订单数据','审批记录','操作日志'],tab=U.tab||tabs[0],flows=U.state.couponFlows.filter(x=>x.activity===a.id&&x.type==='使用'),orders=U.state.orders.filter(x=>a.orders.includes(x.id)),countdown=new Date(a.end)-new Date(M.TODAY+'T10:00');let content='';
if(tab==='基础信息'&&!(a.flowVersion>=2))content=U.description({'活动编号':a.id,'名称':a.name,'活动级别':a.level,'周期':a.start.replace('T',' ')+' 至 '+a.end.replace('T',' '),'负责人':a.owner,'法人主体':a.company,'描述':a.description,'配套渠道':a.channels.join('、'),'直降承担':`产品${a.shares.product}%／渠道${a.shares.channel}%／供应商${a.shares.supplier}%`})+`<div id="cxActivityChart" class="cx-chart"></div>`;
if(tab==='产品范围'&&!(a.flowVersion>=2))content=U.description({'产品归属':a.sources.join('、'),'自营子公司':a.branches.join('、'),'适配团期数量':U.state.whitelist.filter(x=>x.activity===a.id).length})+`<p><a class="btn btn-primary" href="${U.link('activity-whitelist',{activity:a.id})}">管理活动团期白名单</a></p>`;
if(tab==='关联券')content=`<div class="cx-actions" style="margin-bottom:12px">${a.status!=='已结束'?btn('activity-add-coupon','配置关联券',a.id,true):''}</div>`+U.activityOfferTable(a);
if(tab==='订单数据')content=U.table(orders.map(o=>{const f=flows.filter(f=>f.order===o.id);return{...o,shares:U.allocationSummary(f.flatMap(M.flowAllocations).concat(o.autoPromotion?.activity===a.id?o.autoPromotion.allocations:[]))};}),[C('id','订单号','order',190),C('uid','会员UID','member',150),C('name','产品名称','',250),C('amount','支付金额','money'),C('store','归属门店','',190),C('shares','承担方拆分','',280),C('status','订单状态','status')],['order-points']);
if(tab==='审批记录')content=U.table(U.state.approvals.filter(x=>x.target===a.id).map(U.enrich),[C('id','审批编号','',190),C('kind','审批事项'),C('time','申请时间','',160),C('applicant','申请人'),C('node','当前节点'),C('status','审批状态','status')],['approval']);
if(tab==='操作日志')content=U.table(U.state.logs.filter(x=>x.object===a.id),[C('time','操作时间'),C('type','操作'),C('by','操作人'),C('detail','内容','',360)]);
U.app.innerHTML=summary(a.name,'activities',(a.status==='已报批'||a.status==='配置中'?btn('activity-launch','活动上线',a.id,true):'')+(['筹备','配置中'].includes(a.status)?btn('activity-edit','编辑',a.id):'')+btn('activity-copy','复制',a.id),`${U.badge(a.status)} ${a.start.replace('T',' ')} 至 ${a.end.replace('T',' ')} · ${a.status==='已结束'||countdown<=0?'活动已结束':a.start>M.TODAY+'T10:00'?'距开始'+Math.ceil((new Date(a.start)-new Date(M.TODAY+'T10:00'))/86400000)+'天':'剩余'+Math.ceil(countdown/86400000)+'天'}`)+U.stats([['目标流水',money(a.target)],['实时流水',money(a.actual)],['达成率',num(a.actual/a.target*100,1)+'%'],['关联订单数',orders.length],['券使用数',flows.length],['承担金额总计',money(flows.reduce((n,x)=>n+x.amount,0)+orders.filter(o=>o.autoPromotion?.activity===a.id).reduce((n,o)=>n+(o.autoDiscount||0),0))]])+`<section class="cx-panel flush">${U.tabs(tabs)}<div class="cx-panel" style="border:0">${content}</div></section>`;if(tab==='基础信息'&&!(a.flowVersion>=2))U.chart('cxActivityChart',['第1周','第2周','第3周','第4周'],[.15,.4,.7,1].map(x=>Math.round(a.actual*x)),'累计流水');}
// Detail, creation and editing share the same two coupon tabs.
const couponFieldName=key=>'coupon'+key[0].toUpperCase()+key.slice(1);
U.syncCouponRuleFields=()=>{
  const expiry=U.app.querySelector('[name=couponExpiryPolicy]'),days=U.app.querySelector('[name=couponExtensionDays]');
  if(days)days.closest('.cx-field').hidden=expiry.value!=='extend';
};
U.readCouponAllocations=()=>[...U.app.querySelectorAll('[data-coupon-allocation]')].filter(el=>el.querySelector('[data-allocation-party]')?.checked).map(el=>({party:el.querySelector('[data-allocation-party]').value,percent:el.querySelector('[data-allocation-percent]').value===''?NaN:Number(el.querySelector('[data-allocation-percent]').value)}));
U.updateCouponAllocationTotal=()=>{
  U.app.querySelectorAll('[data-coupon-allocation]').forEach(el=>{const selected=el.querySelector('[data-allocation-party]').checked;el.querySelector('[data-allocation-input]').hidden=!selected;el.querySelector('[data-allocation-percent]').disabled=!selected;});
  const rows=U.readCouponAllocations(),total=rows.reduce((n,r)=>n+(Number.isFinite(r.percent)?r.percent:0),0),output=U.app.querySelector('[data-allocation-total]');
  if(output){const valid=!M.validateAllocations(rows).length;output.textContent='合计：'+num(total,2)+'%'+(valid?'':'（须合计100%）');output.className='cx-allocation-total '+(valid?'is-valid':'is-invalid');}
};
U.couponAllocationFields=(rows,editing)=>`<div id="cxCouponAllocations"><div class="cx-allocation-options">${editing?[['channel','销售（渠道）'],['product','产品'],['headquarters','公司']].map(([key,label])=>{const matches=rows.filter(row=>(['channel','store'].includes(row.party)?'channel':row.party==='product'?'product':'headquarters')===key),r=matches.length?{percent:matches.reduce((a,b)=>a+b.percent,0)}:null;return `<div class="cx-allocation-option" data-coupon-allocation="${key}"><label class="cx-allocation-check"><input type="checkbox" value="${key}" data-allocation-party ${r?'checked':''}><span>${esc(label)}</span></label><label class="cx-allocation-input" data-allocation-input ${r?'':'hidden'}><input type="number" min="0.01" max="100" step="0.01" value="${Number.isFinite(r?.percent)?r.percent:''}" data-allocation-percent aria-label="${esc(label)}承担比例" ${r?'':'disabled'}><span>%</span></label></div>`;}).join(''):rows.map(r=>`<div class="cx-allocation-option"><span>${esc(M.partyName(r.party))}</span><strong>${num(r.percent,2)}%</strong></div>`).join('')}</div><p class="cx-allocation-total is-valid" data-allocation-total>合计：${num(rows.reduce((n,r)=>n+r.percent,0),2)}%</p></div>`;
U.readCouponTemplate=()=>{
  const d=U.couponDraft,f=U.read(U.app);
  Object.assign(d,{name:f.name,instructions:f.instructions,instructionsHtml:f.instructionsHtml,useRules:Object.fromEntries(M.couponRuleFields.map(rule=>{const value=f[couponFieldName(rule.key)];return [rule.key,rule.type==='boolean'?value==='允许':rule.type==='number'?(value===''?NaN:Number(value)):value];}))});
  d.useRules.userScope='holder';d.useRules.allocations=U.readCouponAllocations();
  if(f.couponSources)d.scopeConfig.sources=f.couponSources;
  d.useRules.partners=f.partners||[];d.useRules.salesParty=f.salesParty;
  for(const r of d.useRules.allocations)if(r.party==='channel')r.channel=f.salesParty;
  for(const tier of d.tiers){tier.family=f.family;tier.advance=+f.advance;tier.peopleRule=f.family==='多人报名'?f.peopleRule:'';if(f.family!=='订单优惠')delete tier.allocations;
   if(f.family==='多人报名'){
    const positive=value=>Math.max(1,Math.floor(+value||1));
    Object.assign(tier,{minAdults:positive(f.minAdults),minChildren:positive(f.minChildren),byGroup:f.peopleRule!=='老带新'&&f.groupMode==='按组优惠',maxGroups:Math.max(0,Math.floor(+f.maxGroups||0))});
   }}
  if(f.family==='早鸟'){d.useRules.allocations=[{party:'product',percent:100}];}
  if(f.family==='多人报名'){d.useRules.allocations=[{party:'channel',channel:f.salesParty,percent:100}];}
  U.app.querySelectorAll('[data-tier-index]').forEach(el=>{
    const r=d.tiers[+el.dataset.tierIndex];
    el.querySelectorAll('[data-tier-field]').forEach(input=>r[input.dataset.tierField]=input.value===''?NaN:Number(input.value));
    if(el.querySelector('[data-order-limit]')?.value==='none')r.threshold=0;
    r.pricing=M.pricing(r);el.querySelectorAll('[data-tier-pricing]').forEach(input=>r.pricing[input.dataset.tierPricing]=input.value===''?NaN:Number(input.value));
  });
  if(f.couponPointsExchange!==undefined)d.pointsExchange=f.couponPointsExchange==='yes';
  U.app.querySelectorAll('[data-coupon-tier-points]').forEach(input=>d.tiers[+input.dataset.couponTierPoints].points=d.pointsExchange?(input.value===''?NaN:Number(input.value)):0);
  if(f.allowRegular!==undefined)d.allowRegular=f.allowRegular==='允许';
  d.tiers.forEach(r=>Object.assign(r,{start:f.tierStart,end:f.tierEnd,days:Number(f.tierDays),total:Number(f.tierTotal),perUser:Number(f.tierPerUser)}));
  return d;
};
U.couponTypeChanged=method=>{
  if(U.couponMode()==='view'||!M.pricingTypes.some(x=>x[0]===method))return;
  const d=U.readCouponTemplate();
  d.tiers.forEach(r=>{const previous=M.pricing(r).method;U.context.couponOrderThresholds??={};if(previous!=='bundle')U.context.couponOrderThresholds[r.id]=r.threshold;r.pricing={...M.pricing(r),method};r.perPerson=method==='perPerson';if(method==='bundle')r.threshold=0;else if(previous==='bundle')r.threshold=U.context.couponOrderThresholds[r.id]??0;});
  if(d.type==='standard')d.label=M.couponPricingLabel(d);
  U.dirty=true;U.render();
};
U.syncCouponPricingFields=()=>{
  const points=U.app.querySelector('[name=couponPointsExchange]:checked')?.value==='yes';
  U.app.querySelectorAll('[data-coupon-points-fields]').forEach(el=>el.hidden=!points);
  U.app.querySelectorAll('[data-order-limit]').forEach(el=>el.closest('[data-tier-index]').querySelector('[data-order-threshold]').hidden=el.value==='none');
};
function couponPricingEditor(t,editing){
  const methods=M.couponPricingMethods(t),method=methods.length===1?methods[0]:'mixed',points=M.isPoints(t);
  const choices=[['fixed','直减券'],['percent','折扣券'],...(methods.includes('bundle')?[['bundle','家庭组合']]:[]),...(U.couponSupportsPerPerson?[['perPerson','按人直减']]:[])];
  const radios=(name,options,value,disabled=false)=>options.map(([key,label])=>`<label><input type="radio" name="${name}" value="${key}" ${key===value?'checked':''} ${disabled?'disabled':''}>${esc(label)}</label>`).join('');
  const rows=t.tiers.map((tier,i)=>{
    const p=M.pricing(tier);
    const input=(key,label,{nested=false,step='0.01',min=0}={})=>{const value=nested?p[key]:tier[key];return `<input class="cx-price-input" type="number" ${nested?'data-tier-pricing':'data-tier-field'}="${key}" value="${Number.isFinite(+value)?value:''}" min="${min}" step="${step}" aria-label="档位${i+1}${label}">`;};
    const count=(key,label,min)=>`<select class="cx-price-input" data-tier-pricing="${key}" aria-label="档位${i+1}${label}">${Array.from({length:Math.max(10,+p[key]+1)-min},(_,n)=>n+min).map(n=>`<option value="${n}" ${+p[key]===n?'selected':''}>${n}</option>`).join('')}</select>`;
    const threshold=`<span class="cx-price-part">订单 <select data-order-limit aria-label="档位${i+1}订单限制" ${t.type==='domestic'?'disabled':''}><option value="none" ${!tier.threshold?'selected':''}>不限金额</option><option value="limited" ${tier.threshold?'selected':''}>限制金额</option></select></span><span class="cx-price-part" data-order-threshold ${tier.threshold?'':'hidden'}>满 ${input('threshold','订单门槛')} 元可使用</span>`;
    const values=p.method==='bundle'?`<span class="cx-price-part">限定 ${count('adults','成人数',1)} 成人和 ${count('children','儿童数',0)} 儿童</span><span class="cx-price-part">组合价 ${input('target','组合价格',{nested:true})} 元</span>`:
      p.method==='percent'?`<span class="cx-price-part">指定折扣 ${input('rate','折扣',{nested:true,step:'0.1'})} 折</span>${threshold}<span class="cx-price-part">最多优惠 ${input('cap','最多优惠',{nested:true})} 元</span>`:
      `<span class="cx-price-part">${p.method==='perPerson'?'每人减免':'面额'} ${input('amount','优惠金额')} 元</span>${threshold}`;
    return `<div class="cx-price-tier" data-tier-index="${i}">${t.tiers.length>1?`<div class="cx-price-tier-head"><span>档位 ${i+1}</span>${editing?btn('tier-allocation',tier.allocations?'独立分摊':'默认分摊',String(i)):''}</div>`:''}${editing?`<div class="cx-price-strip">${values}</div>`:U.description({'优惠内容':M.priceSummary(tier),'承担比例':(tier.allocations||M.couponRulesFor(U.state,t,tier).allocations).map(x=>M.partyName(x.party)+' '+x.percent+'%').join('／')})}${tier.allocations&&t.tiers.length===1&&editing?`<div class="cx-price-tier-head">${btn('tier-allocation','分摊设置',String(i))}</div>`:''}</div>`;
  }).join('');
  const pointsFields=editing?`<div class="cx-price-line" data-coupon-points-fields ${points?'':'hidden'}><span class="cx-price-label">积分值 <i>*</i></span><div class="cx-price-points">${t.tiers.map((tier,i)=>`<label>${t.tiers.length>1?'档位'+(i+1)+' ':''}<input type="number" class="cx-price-input" data-coupon-tier-points="${i}" value="${tier.points||''}" min="1" step="1" aria-label="档位${i+1}兑换积分"> 分</label>`).join('')}</div></div>`:points?U.description(Object.fromEntries(t.tiers.map((r,i)=>[t.tiers.length>1?'档位'+(i+1)+'兑换积分':'兑换积分',num(r.points)+' 分']))):'';
  return `<div class="cx-coupon-pricing"><div class="cx-price-line"><span class="cx-price-label">优惠方式 <i>*</i></span><div class="cx-price-radios">${editing?radios('couponPricingMethod',choices,method,t.type==='domestic')+(method==='mixed'?'<span class="cx-sub">原档位分别计价；选择后统一优惠方式</span>':''):esc(M.couponPricingLabel(t))}</div></div><div class="cx-price-details">${rows}</div>${methods.includes('bundle')?'<div class="cx-price-hint">每单限1组；超出组合的旅客按原价计费。</div>':''}<div class="cx-price-line"><span class="cx-price-label">积分兑换 <i>*</i></span><div class="cx-price-radios">${editing?radios('couponPointsExchange',[['no','否'],['yes','是']],points?'yes':'no'):(points?'是':'否')}</div></div>${pointsFields}</div>`;
}
function couponTiers(){
  const mode=U.couponMode(),isNew=mode==='new',editing=mode!=='view';
  if(editing&&!U.couponDraft){
    if(isNew){const method=M.pricingTypes.some(x=>x[0]===U.params.get('method'))?U.params.get('method'):'fixed';U.couponDraft={name:'金秋出游优惠券',type:'standard',label:M.pricingTypes.find(x=>x[0]===method)[1],tiers:M.tiers('standard').map(r=>({...r,threshold:method==='bundle'?0:r.threshold,perPerson:method==='perPerson',pricing:{...M.pricing(r),method}})),allowRegular:true,pointsExchange:false,useRules:M.normalizeCouponRules(),status:'启用',instructions:'使用范围及优惠以券模板配置为准。'};}
    else U.couponDraft=M.clone(U.template(U.params.get('template')));
  }
  const t=editing?U.couponDraft:U.template(U.params.get('template')),r=t.tiers[0],rules=M.couponRulesFor(U.state,t);U.currentTemplate=t;U.couponSupportsPerPerson??=M.couponPricingMethods(t).includes('perPerson');
  U.couponTab=U.couponTab||(['rules','scope'].includes(U.params.get('tab'))?U.params.get('tab'):'basic');
  const title=isNew?'新建券模板':editing?'编辑券模板':'券模板详情';
  document.title=title+' - 凯撒旅游';U.app.setAttribute('aria-label',title);
  const basic=editing?grid(F('name','券名称',t.name,'text',[],{required:true}))+(isNew?'':`<div class="cx-info cx-coupon-meta"><span>模板编号：${esc(t.id)}</span>${U.badge(t.status)}</div>`):U.description({'模板编号':t.id,'券名称':t.name,'默认承担方':t.bearer,'状态':t.status,'创建时间':t.created});
  const limits=editing?grid(F('tierTotal','每档发放上限（张）',r.total,'number',[],{required:true})+F('tierPerUser','每人每档限领（张）',r.perUser,'number',[],{required:true})):U.description({'每档发放上限':num(r.total)+' 张','每人每档限领':num(r.perUser)+' 张'});
  const validity=editing?grid(F('tierStart','领取开始日期',r.start,'date',[],{required:true})+F('tierEnd','领取结束日期',r.end,'date',[],{required:true})+F('validityMode','用券有效期方式',r.validityMode||'relative','select',[['relative','领取后N天'],['fixed','固定起止时间']])+F('tierDays','领取后有效天数',r.days,'number',[],{required:true})+F('validFrom','固定用券开始',M.minute(r.validFrom)||M.businessNow(),'datetime-local')+F('validTo','固定用券结束',M.minute(r.validTo,true)||'2026-12-31T23:59','datetime-local')):U.description({'领取开始日期':r.start,'领取结束日期':r.end,'用券有效期':M.validitySummary(r)});
  const instructions=editing?F('instructions','使用说明',t.instructions,'rich',[],{full:true,html:t.instructionsHtml}):`<div class="cx-coupon-instructions">${t.instructionsHtml?U.sanitizeRich(t.instructionsHtml):esc(t.instructions||'—')}</div>`;
  const family=r.family||'订单优惠',extra=editing?grid(F('family','券类型',family,'select',['订单优惠','早鸟','多人报名'])+F('advance','出发前至少（天）',r.advance||30,'number')+F('peopleRule','报名条件',r.peopleRule||'第二人','select',['第二人','第三人','家庭','老带新'])+F('minAdults','每组成人数',r.minAdults||1,'number')+F('minChildren','每组儿童数',r.minChildren||1,'number')+F('groupMode','优惠次数',r.byGroup?'按组优惠':'每单一次','select',['每单一次','按组优惠'])+F('maxGroups','每单最多组数（0 不限）',r.maxGroups||0,'number')):U.description({'券类型':family,...(family==='早鸟'?{'提前天数':r.advance}:family==='多人报名'?{'报名条件':M.priceSummary(r)}:{})});
  const basicPanel=section('基本信息',basic+extra)+section('优惠设置',couponPricingEditor(t,editing))+section('领取限制',(editing?grid(F('allowRegular','常规领取',t.allowRegular===false||['boost','direct'].includes(t.type)?'不允许':'允许','select',['允许','不允许'],{disabled:['boost','direct'].includes(t.type)})):U.description({'常规领取':t.allowRegular?'允许':'不允许'}))+limits)+section('领取与用券时间',validity);
  const rulePanel=['适用对象','叠加规则','失效规则'].map(group=>{
    const fields=M.couponRuleFields.filter(f=>f.group===group);
    const body=editing?grid(fields.map(f=>F(couponFieldName(f.key),f.label,f.type==='boolean'?(rules[f.key]?'允许':'不允许'):rules[f.key],f.type==='boolean'?'select':f.type,f.type==='boolean'?['不允许','允许']:f.options||[],{required:true})).join('')):U.description(Object.fromEntries(fields.filter(f=>f.key!=='extensionDays'||rules.expiryPolicy==='extend').map(f=>[f.label,M.couponRuleText(f.key,rules[f.key])])));
    return section(group,body+(group==='叠加规则'?(editing?grid(F('partners','可叠加券',rules.partners,'checks',U.state.templates.filter(x=>x.id!==t.id).map(x=>[x.id,x.name]),{full:true})):rules.stacking==='selected'?esc(rules.partners.map(id=>U.template(id)?.name).join('、')):'') :''));
  }).join('')+section('承担方规则',U.couponAllocationFields(rules.allocations,editing)+(editing?grid(F('salesParty','销售承担渠道',rules.salesParty,'select',['实际销售门店','门店零售','同业渠道','大客户渠道','小程序','异业合作'])):esc(rules.salesParty))+'<p class="cx-note">产品与门店分别按承担比例从各自结算价中扣减。</p>')+section('使用说明',instructions);
  U.app.innerHTML=summary(title,'coupon-templates',editing?`<a class="btn btn-secondary" href="${U.backLink('coupon-templates')}">取消</a>`+btn('template-save','保存',t.id||'',true):btn('template-edit','编辑',t.id,true))+
    `<div class="cx-steps cx-coupon-tabs" role="tablist" aria-label="券模板内容">${[['basic','基本信息'],['scope','适用范围'],['rules','用券规则']].map(([key,label],i)=>`<button type="button" role="tab" id="coupon-tab-${key}" aria-controls="coupon-panel-${key}" aria-selected="${U.couponTab===key}" class="${U.couponTab===key?'active':''}" data-coupon-tab="${key}">${`<span>${i+1}</span>`}${label}</button>`).join('')}</div>`+
    `<div class="cx-panel cx-coupon-content" role="tabpanel" id="coupon-panel-basic" aria-labelledby="coupon-tab-basic" ${U.couponTab==='basic'?'':'hidden'}>${basicPanel}</div>`+
    `<div class="cx-panel cx-coupon-content" role="tabpanel" id="coupon-panel-scope" aria-labelledby="coupon-tab-scope" ${U.couponTab==='scope'?'':'hidden'}>${U.couponScopeFields?.(t,editing)||''}</div>`+
    `<div class="cx-panel cx-coupon-content" role="tabpanel" id="coupon-panel-rules" aria-labelledby="coupon-tab-rules" ${U.couponTab==='rules'?'':'hidden'}>${rulePanel}</div>`+(editing?`<div class="cx-footer-actions"><button class="btn ${U.couponTab==='basic'?'btn-primary':'btn-secondary'}" type="button" data-coupon-step="${U.couponTab==='basic'?'rules':'basic'}">${U.couponTab==='basic'?'下一步':'上一步'}</button></div>`:'');
  if(editing){
    const field=n=>U.app.querySelector('[name="'+n+'"]'),sync=()=>{
     const v=field('family').value;field('advance').closest('.cx-field').hidden=v!=='早鸟';field('peopleRule').closest('.cx-field').hidden=v!=='多人报名';
     const multi=v==='多人报名',rule=field('peopleRule').value;
     for(const k of ['minAdults','minChildren'])field(k).closest('.cx-field').hidden=!multi||rule!=='家庭';
     field('groupMode').closest('.cx-field').hidden=!multi||rule==='老带新';
     field('maxGroups').closest('.cx-field').hidden=!multi||rule==='老带新'||field('groupMode').value!=='按组优惠';
     const fixed=v!=='订单优惠',party=v==='早鸟'?'product':'channel';
     U.app.querySelectorAll('[name=couponPricingMethod]').forEach(el=>{el.closest('label').hidden=fixed&&el.value!=='fixed'});
     const allocations=U.app.querySelector('#cxCouponAllocations');
     if(allocations){
       allocations.hidden=fixed;
       let note=U.app.querySelector('#fixedBearer');
       if(!note){note=document.createElement('p');note.id='fixedBearer';allocations.after(note);}
       note.textContent=fixed?M.partyName(party)+'承担 100%':'';
     }
     field('salesParty').closest('.cx-field').hidden=v==='早鸟';
     const pair=field('partners')?.closest('.cx-field');if(pair)pair.hidden=field('couponStacking').value!=='selected';
    };field('peopleRule').onchange=field('groupMode').onchange=sync;field('family').onchange=()=>{if(field('family').value!=='订单优惠'&&!U.app.querySelector('[name=couponPricingMethod][value=fixed]:checked')){U.couponTypeChanged('fixed');return;}sync();};field('couponStacking').onchange=()=>{sync();field('couponMaxPerOrder').value=field('couponStacking').value==='none'?1:2};sync();U.syncCouponRuleFields();U.updateCouponAllocationTotal();U.updateCouponSteps?.();U.syncCouponPricingFields();}
}
U.switchCouponTab=key=>{
 if(!['basic','scope','rules'].includes(key))return;U.couponTab=key;
 U.app.querySelectorAll('[data-coupon-tab]').forEach(el=>{const active=el.dataset.couponTab===key;el.classList.toggle('active',active);el.setAttribute('aria-selected',String(active));});
 ['basic','scope','rules'].forEach(name=>{U.app.querySelector('#coupon-panel-'+name).hidden=name!==key;});
 U.updateCouponSteps?.();
};
U.renderSpecial=()=>{({'member-detail':memberDetail,'level-rules':levelRules,'point-rules':pointRules,'activity-edit':activityEdit,'activity-detail':activityDetail,'coupon-tiers':couponTiers}[U.page]||(()=>{}))();};
})(window);
