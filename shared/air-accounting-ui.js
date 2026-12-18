(function(){
'use strict';
const q=new URLSearchParams(location.search),M=window.AirAccounting;
if(!M||!location.pathname.endsWith('/finance-nc.html')||q.get('business')!=='airclose'||q.get('tab')==='vouchers')return;
const old=document.querySelector('.finance-nc-list-surface');old.hidden=true;old.dataset.airHidden='true';const root=document.createElement('main');root.id='air-accounting-app';root.className='ab-app az-app';old.after(root);
let db=M.load(),role='superadmin',selected=q.get('source')||'',recordId=q.get('record')||'',tab=q.get('scope')==='funds'?'收付来源':recordId?'准备记录':'结算来源',keyword=q.get('keyword')||'',editing=false,withdrawing=false;
if(!M.roles[role])role='ticket';
if(!db.recordDemoVersion){M.demoRecords(db,M.sources(window.AirBusiness.load(),window.AirCharter.load()),window.AirClose.load().periods);M.save(db);}
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money=n=>n===null||n===undefined?'未纳入':Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const btn=(t,a,id='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-ap="'+a+'" data-id="'+E(id)+'">'+E(t)+'</button>',anchor=(t,url)=>'<a class="btn btn-secondary" href="'+E(url)+'">'+E(t)+'</a>',line=(t,weak=false)=>'<span class="ab-line'+(weak?' ab-muted':'')+'">'+E(t)+'</span>',facts=a=>'<dl class="ab-facts">'+a.map(([k,v])=>'<div><dt>'+E(k)+'</dt><dd>'+E(v??'—')+'</dd></div>').join('')+'</dl>',section=(t,b)=>'<section class="ab-section"><h2>'+E(t)+'</h2>'+b+'</section>';
const link=(t,a,id)=>'<button class="ab-link" data-ap="'+a+'" data-id="'+E(id)+'">'+t+'</button>';
function table(headers,rows,ops=false){return '<div class="table-wrap az-table-wrap" tabindex="0"><table class="az-table '+(ops?'az-ops ap-table':headers.length===2?'ap-config-table':'ap-detail-table')+'"><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<div class="ab-empty">当前范围暂无记录</div>')+'</div>';}
function head(title,actions='',detail=false){return '<header class="ap-head">'+(detail?btn('返回','back'):'')+'<h1>'+title+'</h1><div class="ab-actions">'+actions+'</div></header><div id="ap-error" class="ab-error" role="alert" hidden></div>';}
const X=window.AirClose,F=window.AirFunds;
F.save(F.load());
function all(){return M.visible(M.sources(window.AirBusiness.load(),window.AirCharter.load(),F.load()),role);}
function task(r){return r?.voucher&&X.load().vouchers.find(v=>v.id===r.voucher&&v.preparation===r.id);}
function progress(r){
 const v=task(r);
 return v?v.state+(v.no?' · '+v.no:''):r?.state;
}
function configure(r,s,changed){
 if(!r)return '';
 const v=task(r);
 if(v)return section('本单凭证',facts([['任务号',v.id],['状态',v.state],['财务凭证号',v.no||'未返回'],['推送次数',v.attempt]])+
   anchor('查看凭证任务','finance-nc.html?business=airclose&tab=vouchers&id='+encodeURIComponent(v.id))+
   (['待校验','待推送','失败'].includes(v.state)?btn('撤回任务及准备','revoke',r.id):''));
 if(changed||r.state!=='待配置')return '';
 const rule=M.ruleFor(s);
 return section('凭证规则','<div class="ab-actions"><select id="ap-rule" aria-label="凭证规则"><option value="">待配置</option><option value="'+rule+'">'+rule+'（演示）</option></select>'+btn('生成凭证','create',r.id,true)+'</div><p class="ap-note">按本单核对金额生成演示分录。科目、税额及正式记账规则待财务确认。</p>');
}
function periods(){return window.AirClose.load().periods;}
function save(){if(!M.save(db))throw Error('浏览器未能保存准备记录，请保留页面');}
function sourceLink(s){const actor=role;return s.url+'&actor='+encodeURIComponent(actor);}
function record(){return db.records.find(r=>r.id===recordId&&M.visible([r.source],role).length);}
function source(){return all().find(s=>s.key===selected);}
function page(){editing=false;withdrawing=false;if(recordId||selected)return detail();
 const rows=all().filter(s=>Boolean(s.cash)===(tab==='收付来源')&&M.matches(s,keyword));
 const records=db.records.filter(r=>M.visible([r.source],role).length&&(M.matches(r.source,keyword)||[r.id,r.voucher,task(r)?.no].join(' ').includes(keyword)));
 root.innerHTML=window.AirList.html(head('航服核算准备',anchor('凭证任务','finance-nc.html?business=airclose&tab=vouchers&keyword='+encodeURIComponent(keyword))+anchor('其他业务','finance-nc.html'))+'<div class="ab-surface"><nav class="tab-bar">'+['结算来源','收付来源','准备记录'].map(t=>'<button class="tab-item '+(tab===t?'active':'')+'" data-ap="tab" data-id="'+t+'">'+t+'</button>').join('')+'</nav><form id="ap-search" class="ap-search"><input name="keyword" aria-label="结算单、客户或项目" placeholder="来源单号 / 订单 / 退改单 / 流水" value="'+E(keyword)+'"><button class="btn btn-secondary">查询</button>'+btn('重置','reset')+'</form>'+(tab==='收付来源'?table(['收付单 / 往来方','银行流水 / 日期','类型','发生额','币种','核算状态','操作'],rows.map(s=>{
  const r=M.active(db,s);
  return [line(s.id)+line(s.partner||'往来方待核',true),line(s.ref)+line(s.date,true),E(s.type),money(s.cashAmount),E(s.currency),line(progress(r)||'待核对'),link('详情','source',s.key)];
 }),true):tab==='结算来源'?table(['来源结算 / 客户或项目','类型 / 业务期间','销售 / 采购成本','币种','准备状态','操作'],rows.map(s=>{const r=M.active(db,s),state=r?progress(r):s.locked?'原单只读':s.ready?'待核对':'待结算';return [line(s.id)+line(s.partner,true)+line(s.group||'无团散票',true),line(s.type)+line(s.period||'期间待核',true),'<span class="ab-line ap-number">'+(s.sale===null?'待核':money(s.sale))+'</span><span class="ab-line ab-muted ap-number">'+(s.cost===null?'待核':money(s.cost))+'</span>',E(s.currency),'<span class="tag tag-gray">'+E(state)+'</span>',link('详情','source',s.key)];}),true):table(['准备单 / 来源','财务核对 / 会计期间','销售与成本或收付额','币种','状态','操作'],records.map(r=>[line(r.id)+line(r.source.id,true),line(r.history.at(-1)?.who||'')+line(r.period,true),r.source.cash?line(r.source.type+' '+money(r.source.cashAmount)):line(money(r.sale))+line(money(r.cost),true),E(r.source.currency),'<span class="tag tag-gray">'+E(progress(r))+'</span>',link('详情','record',r.id)]),true))+'<div class="ab-foot">准备记录用于交接核算资料。正式科目、收入确认和税额待配置。</div></div>');
}
function detail(){const r=record(),s=r?.source||source(),current=r?all().find(x=>x.key===r.source.key):s;if(!s){root.innerHTML=window.AirList.html(head('核算准备', '',true)+'<div class="ab-empty">未找到当前岗位可查看的来源。请返回核对公司及单号。</div>');return;}
 const existing=M.active(db,s),errors=r?[]:M.issues(s),changed=!!r&&(!current||M.stamp(current)!==r.stamp);let actions='';
 if((role==='superadmin'||role==='finance')){if(!r&&!existing&&!errors.length)actions+=btn('财务核对','edit','',true);if(r?.state==='已核对'&&!changed)actions+=btn('生成准备','generate',r.id,true);if(r&&['已核对','待配置'].includes(r.state))actions+=btn('撤回准备','withdraw',r.id);}
 root.innerHTML=window.AirList.html(head(r?'核算准备详情':s.cash?'收付核算准备':'结算核算准备',actions,true)+'<div class="ap-track">'+(errors.length?'<div class="ap-notice">'+errors.map(E).join('；')+'</div>':'')+(changed?'<div class="ap-notice">原业务已变化，本记录保留原核对金额。推送在途请先查证，已记账的差额另行调整。</div>':'')+(s.cash?section('收付回单',facts([['来源单号',s.id],['收付类型',s.type],['回单流水',s.ref],['收付日期',s.date],['实际发生额',money(s.cashAmount)+' '+s.currency],['公司',s.company],['往来方',s.partner],['关联订单',s.orderIds.join('、')||'—'],['回单依据',s.basis]])+anchor('查看原收付单',sourceLink(s))):section('来源结算',facts([['结算单',s.id],['类型 / 版本',s.type+' / '+(s.version?'第'+s.version+'版':'尚未审批')],['公司',s.company],['币种',s.currency],['客户 / 项目',s.partner],['团号 / 项目号',s.group||'无团散票'],['业务结算期',s.period||'来源未登记，待财务核对'],['原结算',s.parent||'本单为原结算'],['销售金额'+(s.parent?'增减':''),(s.sale===null?'待核':money(s.sale))],['采购成本'+(s.parent?'增减':''),(s.cost===null?'待核':money(s.cost))],['结算依据',s.basis||'见结算明细'],['关联退改',s.changeIds?.join('、')||'—'],['内部供票推送',s.internal?current?.delivery||'未推送':'不涉及']])+(window.caesarAirCharterEnabled||!s.url.includes('business=aircharter')?anchor('查看来源结算',sourceLink(s)):'')+(s.parent?'<p class="ap-note">本次仅准备本调整单的增减金额，原结算与原凭证保持。</p>':''))+
 section('可准备的业务明细',table(['订单 / 调整依据','销售金额','采购成本','成本确认'],s.lines.map(l=>[line(l.orderId)+line((l.changeIds||[]).join('、'),true)+line(l.basis,true),money(l.sale),l.cost===null?'待核':money(l.cost),E(l.confirmed?'已确认':'暂估，暂不纳入成本准备')]))+'<p class="ap-note">业务销售金额及采购成本供财务核对，不直接等同会计收入、结转成本或税额。</p>'))+
 (r?section('本次核算准备',facts([['准备单',r.id],['准备状态',r.state],['会计期间',r.period],...(s.cash?[['收付金额',money(s.cashAmount)]]:[['本次销售金额',money(r.sale)],['本次采购成本',money(r.cost)],['未纳入说明',r.scope.length===2?'销售及采购成本均纳入':r.exclusion]]),['财务核对依据',r.basis]])) : existing?section('已有准备记录',facts([['准备单',existing.id],['状态',progress(existing)]])+btn('查看准备记录','record',existing.id)):'<div id="ap-edit"></div>')+
 configure(r,s,changed)+section('正式记账规则',table(['待确认内容','当前情况'],[['科目与辅助核算','待配置'],['收入确认方式与时点','待财务确认'],['税率、税额及票据对应','待财务确认'],['内部公司结算关系','按本单实际交易关系核对，未自动认定']]))+
 (r?section('办理记录','<ul class="ab-history">'+r.history.map(h=>'<li>'+line(h.text)+line(h.time+' · '+h.who,true)+'</li>').join('')+'</ul>'):'')+'<div id="ap-withdraw"></div><p class="ap-note">当前为原型资料准备，尚未生成正式会计凭证或推送NC。</p></div>');
}
function edit(){const s=source();if(!s)throw Error('来源不存在');editing=true;const ps=periods().filter(p=>p.state==='开放');root.querySelector('#ap-edit').innerHTML=section('财务核对','<form id="ap-confirm"><div class="ab-grid"><label class="ab-field"><span>会计期间</span><select name="period"><option value="">请选择开放期间</option>'+ps.map(p=>'<option '+(p.period===(ps.find(x=>x.period===s.period)||ps.at(-1)).period?'selected':'')+'>'+p.period+'</option>').join('')+'</select></label>'+(s.cash?'<p>'+E(s.type)+' '+money(s.cashAmount)+' '+E(s.currency)+'</p>':'<label class="ap-check"><input name="sale" type="checkbox" '+(s.sale===null?'disabled':'checked')+'>销售金额 '+(s.sale===null?'待核':money(s.sale))+'</label><label class="ap-check"><input name="cost" type="checkbox" '+(s.lines.every(l=>l.confirmed)&&s.cost!==null?'checked':'disabled')+'>采购成本 '+(s.cost===null?'待核':money(s.cost))+'</label><label class="ab-field"><span>未纳入说明（仅准备一项时填写）</span><input name="exclusion" value="其余金额留待财务核定"></label>')+'<label class="ab-field"><span>财务核对依据</span><textarea name="basis" rows="3">已核对 '+E(s.id)+' 的业务依据和金额（演示）</textarea></label></div><p class="ap-note">本次确认资料范围和记账所属月份；收入确认及税额仍待批准政策。</p><div class="ab-actions">'+btn('取消','cancel-edit')+'<button type="submit" class="btn btn-primary">确认范围</button></div></form>');root.querySelector('#ap-confirm select').focus();}
root.addEventListener('click',e=>{const el=e.target.closest('[data-ap]');if(!el)return;e.preventDefault();try{const a=el.dataset.ap,id=el.dataset.id;if(a==='source'){selected=id;recordId='';page();}else if(a==='record'){recordId=id;selected='';page();}else if(a==='back'){selected='';recordId='';page();}else if(a==='tab'){tab=id;page();}else if(a==='reset'){keyword='';page();}else if(a==='edit')edit();else if(a==='cancel-edit')page();else if(a==='create'||a==='revoke'){
 const previousClose=X.load(),close=X.copy(previousClose),next=M.load(),r=next.records.find(r=>r.id===id);
 if(a==='create')M.createVoucher(next,close,id,all().find(s=>s.key===r?.source.key),root.querySelector('#ap-rule').value,role);
 else M.revoke(next,close,id,role);
 if(!X.save(close))throw Error('无法保存凭证任务');
 if(!M.save(next)){X.save(previousClose);throw Error('无法保存核算准备');}
 db=next;page();
 }else if(a==='generate'){M.generate(db,id,all().find(s=>s.key===record().source.key),periods(),role);save();page();}else if(a==='withdraw'){withdrawing=true;root.querySelector('#ap-withdraw').innerHTML=section('撤回准备','<form id="ap-withdraw-form"><label class="ab-field"><span>撤回原因</span><textarea name="reason" rows="2">重新核对业务金额或期间</textarea></label><p class="ap-note">保留原准备记录；来源结算及金额保持。</p>'+btn('取消','cancel-edit')+'<button class="btn btn-primary">确认撤回</button></form>');root.querySelector('[name=reason]').focus();}}catch(err){error(err.message);}});
function error(msg){const el=root.querySelector('#ap-error');el.textContent=msg;el.hidden=false;el.scrollIntoView({block:'nearest'});}
root.addEventListener('submit',e=>{e.preventDefault();try{const d=Object.fromEntries(new FormData(e.target));if(e.target.id==='ap-search'){keyword=d.keyword.trim();page();}else if(e.target.id==='ap-confirm'){const r=M.confirm(db,source(),{...d,sale:d.sale==='on',cost:d.cost==='on'},periods(),role);save();recordId=r.id;selected='';page();}else if(e.target.id==='ap-withdraw-form'){M.withdraw(db,recordId,d.reason,role);save();page();}}catch(err){error(err.message);}});
root.addEventListener('change',e=>{if(e.target.id==='ap-role'){role='superadmin';page();}});
window.addEventListener('beforeunload',e=>{if(editing||withdrawing){e.preventDefault();e.returnValue='';}});
page();
})();
