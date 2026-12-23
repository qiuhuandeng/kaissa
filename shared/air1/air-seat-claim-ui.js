// 部门额度由团期认领。票务代办和计调本人使用同一认领规则。
(function(){
  'use strict';
  const M=window.AirInventory,Q=window.AirSeatRequests;
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const claimed=(r,a,g)=>r.allocations.find(x=>x.qty&&x.parent===a.id&&x.name===g.no&&x.claim);
  function limit(records,r,a,g){
    if(M.ended(r))return 0;
    const used=records.filter(x=>x.company===r.company&&x.out===r.out&&x.date===r.date)
      .flatMap(x=>x.allocations).filter(x=>x.kind==='团期使用'&&x.name===g.no).reduce((sum,x)=>sum+x.qty,0);
    return Math.min(M.free(r,a.id),Math.max(0,g.capacity-used));
  }
  function known(records,data){
    return records.flatMap(Q.groupOptions).find(x=>x.no===data.code&&x.date===data.depart&&x.returnDate===data.back&&Q.product(x.productId).name===data.product);
  }
  function groupFor(records,data){
    const g=known(records,data);
    if(g)return g;
    const p=M.products.find(x=>x.name===data.product);
    if(!p||!data.code)return null;
    const source=Q.schedule(data.code,p.id,data.depart,data.back,data.stock,Q.department(p.id),data.planner);
    source.originalGroup=true;source.plan=data.route||p.plan;
    if(p.id==='EU')Object.assign(source,{out:'CA937',back:'CA938'});
    return source;
  }
  function proxyForm(records,r,a,g){
    return `<div class="air-form-grid">
      <label class="air-field"><span>认领数量</span><input name="qty" type="number" min="1" value="${limit(records,r,a,g)}"></label>
      <label class="air-field"><span>授权人</span><input name="authorizer" value="${h(g.owner)}"></label>
      <label class="air-field"><span>代办原因</span><input name="reason" value="境外带团，授权票务代办（演示）"></label>
      <label class="air-field"><span>授权附件</span><input type="file" name="proof" accept=".pdf,.png,.jpg,.jpeg"></label>
      <label class="air-field"><span>随单保留附件名</span><input name="attachment" readonly value="计调授权记录（演示）.png"></label>
    </div>`;
  }
  function mount(panel,data,config){
    panel.querySelector('#scheduleAirSeats')?.remove();
    if(config.typeKey!=='group')return;
    const records=M.load(),g=groupFor(records,data);
    if(!g)return;
    const list=[];
    records.forEach(r=>r.allocations.filter(a=>a.qty&&Q.compatible(r,a,g,true)).forEach(a=>list.push({r,a})));
    const label=panel.querySelector('#trafficAllocated').previousElementSibling;
    label.textContent=list.length||panel.querySelector('#scheduleAirSupply')?'其他交通座次':'本团座次';
    const requests=Q.load().filter(x=>x.group===g.no&&!x.cancelled);
    const section=document.createElement('section');
    section.className='schedule-detail-block';section.id='scheduleAirSeats';
    section.innerHTML=`<div class="schedule-detail-block-head"><div><h2 class="detail-section-title">本团机位</h2>
      <span class="schedule-muted">${h(g.department)} · ${h(g.no)} · 名额 ${g.capacity} 人</span></div>
      ${list.some(x=>x.r?.allocations.some(a=>a.claim&&a.name===g.no))||panel.querySelector('#scheduleAirSupply')?`<a class="btn btn-secondary" href="air-teams.html?group=${encodeURIComponent(g.no)}">团队供票</a>`:''}
      ${list.length?'':`<a class="btn btn-secondary" data-seat-inventory href="resource-procurement-inventory.html?kind=air&amp;group=${encodeURIComponent(g.no)}">本团采购</a>`}</div>
      ${requests.map(x=>`<p><a class="table-action-primary" href="resource-procurement-inventory.html?kind=air&amp;history=${encodeURIComponent(x.id)}">${h(x.id)} · 历史需求 ${x.qty} 席 · ${Q.totals(x).state}</a></p>`).join('')}
      ${list.length?`<div class="table-wrap"><table><thead><tr><th>航班 / 舱位</th><th>采购编号</th><th>部门可用</th><th>本团认领</th><th>订单占用 / 出票</th><th>交名单 / 出票截止</th><th>操作</th></tr></thead>
      <tbody>${list.map(({r,a},i)=>{
        const used=claimed(r,a,g);
        return `<tr><td>${h(r.out+' / '+r.back+' · '+r.cabin)}</td><td><a class="table-action-primary" href="resource-procurement-inventory.html?kind=air&amp;contractNo=${r.id}&amp;view=allocation">${r.id}</a></td>
          <td>${M.free(r,a.id)} 席</td><td>${used?used.qty+' 席':'—'}</td><td>${used?.occupied||0} / ${used?.issued||0} 席</td><td>${h(r.rosterDue||'—')} / ${h(r.issueDue||'—')}</td>
          <td>${used?h((used.claim.proxy?'票务代办':'已认领')+' · '+used.claim.time):r.status==='执行中'&&limit(records,r,a,g)?`<button type="button" class="table-action-primary" data-claim="${i}">认领</button>`:'无可领数量'}</td></tr>`;
      }).join('')}</tbody></table></div>`:'<span class="schedule-muted">暂无匹配本团航期的部门额度</span>'}`;
    section.style.marginBottom='16px';
    panel.prepend(section);
    if(!list.length)section.querySelector('[data-seat-inventory]').onclick=()=>sessionStorage.setItem('air1-request-source',JSON.stringify(g));
    section.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>{
      const {r,a}=list[b.dataset.claim];
      let layer=document.getElementById('seatClaimDrawer');
      if(!layer){
        layer=document.createElement('div');layer.id='seatClaimDrawer';layer.className='modal-overlay drawer-overlay';
        document.body.append(layer);
      }
      layer.innerHTML=`<section class="modal drawer-modal" role="dialog" aria-modal="true" aria-label="本团认领机位">
        <div class="modal-header"><h2 class="modal-title">本团认领机位</h2><button type="button" class="modal-close" data-cancel aria-label="关闭">×</button></div>
        <div class="modal-body"><h3 class="detail-section-title">${h(g.no)} · ${h(g.plan)}</h3>
        <p>${h(r.out+' / '+r.back+' · '+r.cabin+' · '+r.date+' 至 '+r.returnDate)}</p>
        <p>${h(a.name)}可用 ${M.free(r,a.id)} 席 · 本团名额 ${g.capacity} 人</p>
        <label class="form-group"><span class="form-label">本次认领（席）</span><input class="form-control" name="qty" type="number" value="${limit(records,r,a,g)}"></label>
        <p class="schedule-muted">认领后从部门额度扣减。订单占用和出票按供票订单另行登记。</p><p role="alert" class="text-danger"></p></div>
        <div class="modal-footer"><button type="button" data-cancel class="btn btn-secondary">取消</button><button type="button" class="btn btn-primary" data-confirm-seat>确认认领</button></div></section>`;
      const close=()=>window.caesarUI.closeLayer(layer);
      layer.querySelectorAll('[data-cancel]').forEach(el=>el.onclick=close);
      layer.querySelector('[data-confirm-seat]').onclick=()=>{
        try{
          M.claimSeats(records,r,a.id,g,layer.querySelector('[name=qty]').value);
          M.save(records);close();mount(panel,data,config);
        }catch(e){layer.querySelector('[role=alert]').textContent=e.message;}
      };
      window.caesarUI.openLayer(layer);
    });
  }
  window.AirSeatClaim={mount,known,claimed,limit,proxyForm};
})();
