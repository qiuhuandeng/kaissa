// 旧申请只在机位管理中查阅和收尾。新业务直接使用采购抽屉。
window.AirPurchaseHistory=function({Q,records,btn,link,h,field,section,open,detail,create,refresh,ask}){
  function show(id){
    const rows=Q.load(),r=rows.find(x=>x.id===id);
    const close=btn('关闭','close');
    if(!r){
      const list=rows.map(x=>{
        const t=Q.totals(x);
        return `<tr><td>${link(x.id,'history',x.id)}<br>${h(x.department)} · ${h(x.owner)}</td>
          <td>${h(x.out)} / ${h(x.back)}<br>${h(x.date)}</td><td>${x.qty} / ${t.approved} / ${t.held}</td>
          <td>${h(t.state)}${t.pending?'<br>'+h(t.due)+' 截止':''}</td></tr>`;
      });
      return open('历史申请',(!id||id==='all'?'':'<p class="air-warning">本次会话没有该记录</p>')+
        `<div class="air-table-scroll"><table class="air-table"><thead><tr><th>原编号 / 归属</th><th>航班 / 出发</th><th>需求 / 批位 / 保留</th><th>状态</th></tr></thead>
        <tbody>${list.join('')||'<tr><td colspan="4">暂无历史申请</td></tr>'}</tbody></table></div>`,close);
    }
    const t=Q.totals(r),waiting=['待报送','待批复'].includes(t.state);
    const purchase=no=>link('查看采购 '+no,'detail',no);
    const replies=r.replies.map(x=>{
      const controls=x.purchase?purchase(x.purchase):x.keep===0?'已放弃':
        `<div class="air-form-grid" data-reply="${h(x.id)}">
          ${x.keep==null?field('最终保留席数（放弃填 0）','keep',x.approved,'number','min="0" max="'+x.approved+'"'):''}
          ${field('确认依据','basis',x.reason||x.basis)}
          ${btn(x.keep==null?'保存结果':'转采购','history-result',r.id,'btn btn-primary')}</div>`;
      return section(x.out+' / '+x.back+' · '+x.date+' 至 '+x.returnDate,
        `<p>批复 ${h(x.id)} · 批 ${x.approved} 席 · 保留 ${x.keep??'待定'} · 单价 ${h(x.price)} 元 · ${h(x.basis)}</p>
        <p>取舍截止 ${h(x.decisionDue)} · 退位截止 ${h(x.cutoff)} · ${h(x.terms)}</p>${x.keep==null?'<p class="air-muted">保留的机位直接转为待确认采购。填 0 表示放弃本次批位。</p>':''}${controls}`);
    }).join('');
    const info=`<p>${h(r.id)} · ${h(t.state)} · ${h(r.department)} / ${h(r.owner)} · ${h(r.group||r.plan)}</p>
      <p>${h(r.out)} / ${h(r.back)} · ${h(r.date)} 至 ${h(r.returnDate)} · 需求 ${r.qty} 席 · 候补 ${t.waiting} 席 · ${h(r.memo)}</p>`;
    const log=section('原办理记录','<ol class="air-history">'+r.history.map(x=>`<li><strong>${h(x.action)}</strong><span>${h(x.text)}</span><small>${h(x.by)} · ${h(x.time)}</small></li>`).join('')+'</ol>');
    open('历史申请',info+replies+(r.directPurchase?purchase(r.directPurchase):'')+log,
      btn('全部历史','history')+close+(waiting?btn('结束跟踪','history-stop',id)+btn('录入已确认采购','history-create',id,'btn btn-primary'):''));
  }
  function action(a,id,el){
    if(a==='history')return show(id);
    const rows=Q.load(),r=rows.find(x=>x.id===id);
    if(!r)throw Error('未找到历史记录');
    if(a==='history-stop')return ask('结束跟踪？','原记录保留，已确认采购不受影响。',()=>{Q.stop(r);Q.save(rows);show(id);});
    if(a==='history-create')return create(r);
    const form=el.closest('[data-reply]'),x=r.replies.find(x=>x.id===form.dataset.reply);
    const basis=form.querySelector('[name=basis]').value.trim()||x.basis;
    if(x.keep==null)Q.decide(r,x,form.querySelector('[name=keep]').value,basis);
    const purchase=x.keep?Q.transfer(r,x,records,basis):null;
    Q.save(rows);
    if(!purchase)return show(id);
    refresh();detail(purchase);
  }
  return {action,show};
};

