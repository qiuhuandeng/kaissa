(function(){
 const M=CaesarCenters,E=CustomerPolicy,field=document.querySelector('#lineName,#projectName');
 if(!field)return;
 const box=document.createElement('div');box.className='form-group route-field-full';box.style.gridColumn='1/-1';
 field.closest('.form-group').after(box);
 const key=()=>field.value.trim(),read=()=>M.load();
 function paint(){
  const s=read(),r=s.policyDrafts?.[key()]||s.productPolicies?.[key()]||{points:true,retail:E.prices().retail};
  const pending=s.approvals.find(a=>a.kind==='特价产品关闭积分'&&a.target===key()&&a.status==='审批中');
  const current=pending?.payload||r;
  box.innerHTML='<label class="form-label">统一零售价适用渠道</label><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13px;padding:6px 0 12px">'+E.channels.map(x=>'<label><input type="checkbox" data-retail value="'+x+'" '+(current.retail.includes(x)?'checked':'')+'> '+x+'</label>').join('')+'</div><label style="font-size:13px"><input type="checkbox" id="allowPoints" '+(current.points?'checked':'')+'> 允许积分抵扣</label><div id="specialTerms"><label class="form-label">特价产品关闭原因</label><input class="form-control" id="pointReason" value="'+E.esc(current.reason||'特价团期不参与积分抵扣')+'"><small>'+(pending?'审批中，仍按原设置执行':'随产品提交审核，通过后生效')+'</small></div>';
  const change=()=>box.querySelector('#specialTerms').hidden=box.querySelector('#allowPoints').checked;
  box.querySelector('#allowPoints').onchange=change;change();
 }
 window.saveCustomerSales=submit=>{
  const s=read(),name=key(),r={name,productPage:location.pathname.split('/').pop(),points:box.querySelector('#allowPoints').checked,reason:box.querySelector('#pointReason').value,retail:[...box.querySelectorAll('[data-retail]:checked')].map(x=>x.value)};
  if(!submit)(s.policyDrafts??={})[name]=r;
  else{
   const pending=s.approvals.find(a=>a.target===name&&a.kind==='特价产品关闭积分'&&a.status==='审批中');
   if(pending){window.caesarUI.toast('已有关闭积分申请待审批');return false}
   s.productPolicies??={};if(r.points)s.productPolicies[name]=r;
   else M.request(s,'特价产品关闭积分',name,r,r.reason||'特价产品免积分抵扣',['产品负责人','营销复核']);
   if(s.policyDrafts)delete s.policyDrafts[name];
  }
  M.save(s);paint();return true;
 };
 field.addEventListener('change',paint);paint();window.addEventListener('load',paint);
})();