/* 同一笔邮轮内部供货在现有公司间对账、付款及应收原型中办理。 */
(function (root) {
  'use strict';
  const M = root.CruiseInternalSettlement, source = M.source, format = M.currency;
  const E = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const company = id => M.companies[id];
  const link = (url,text) => '<a class="table-link" href="' + E(url) + '">' + E(text) + '</a>';
  const button = (text,action) => '<button class="btn btn-primary" type="submit" name="action" value="' + E(action) + '">' + E(text) + '</button>';

  function addDemo(schedules) {
    const amount = source.total / 100;
    const cost = [source.item,company(source.payee),'1项',amount,amount,'已确认',source.basis];
    Object.assign(cost,{currency:'CNY',rate:1,originalAmount:amount,attachment:source.basis,internalSupply:source.id});
    root.SettlementIncomeBasis.examples[source.schedule] = [{no:'KS-CRU-IC-DEMO-001',customer:'邮轮订单（演示）',people:'12人',
      receivable:28000,received:28000,refund:0,discount:0,receiptNo:'SK-CRU-IC-DEMO-001'}];
    schedules.push({id:source.schedule,type:'邮轮团期',typeClass:'tag tag-purple',route:source.product,plan:'独立核算演示',
      date:'2026-11-12 / 2026-11-19',people:'12人',status:'已确认',statusClass:'tag tag-blue',estimated:amount,actual:amount,income:28000,
      providingCompany:company(source.payer),owner:'计调',items:[cost],
      settlement:{status:'已结算',returnStatus:'已回航',basisStatus:'已补齐',confirmedPeople:'12人',receivedNet:28000,orders:'1单',
        settlementDraftNo:'JS-' + source.schedule,postSettlementItems:[]}});
  }

  function costPaid(item) {
    return item.internalSupply === source.id ? M.ledger(M.read()).paid / 100 : null;
  }

  function costLink(schedule, index) {
    const cost = schedule.items?.[index];
    if (schedule.id !== source.schedule || cost?.internalSupply !== source.id || cost[5] !== '已确认') return '';
    const summary = M.ledger(M.read());
    return link(M.url('finance-intercompany-reconciliation'),'公司间对账') +
      (summary.available ? link(M.url('finance-payment-apply'),'申请付款') : '');
  }

  const pages = {
    'finance-intercompany-reconciliation':['公司间对账','.ic-rec-page'],
    'finance-payable':['应付管理','[data-payable-ledger]'],
    'finance-payment-apply':['付款申请','.payment-apply-list-surface'],
    'finance-payment':['付款执行','.finance-payment-list-surface'],
    'finance-receivable':['应收管理','.finance-receivable-list-surface'],
    'finance-matching':['认款复核','.finance-matching-list-surface']
  };

  const facts = pairs => '<dl class="ics-facts">' + pairs.map(([key,value])=>'<div><dt>' + E(key) + '</dt><dd>' + E(value) + '</dd></div>').join('') + '</dl>';
  const table = (columns,rows) => '<div class="table-wrap ics-table"><table><thead><tr>' + columns.map(name=>'<th scope="col">' + E(name) + '</th>').join('') +
    '</tr></thead><tbody>' + (rows.length ? rows.map(row=>'<tr>' + row.map(cell=>'<td>' + cell + '</td>').join('') + '</tr>').join('') :
      '<tr><td colspan="' + columns.length + '" class="text-muted">暂无办理记录</td></tr>') + '</tbody></table></div>';
  const section = (title,content) => '<section class="ics-block"><h3>' + E(title) + '</h3>' + content + '</section>';
  const form = (classes,body) => '<form class="ics-form ' + classes + '">' + body + '</form>';
  const requestField = payment => '<input type="hidden" name="request" value="' + E(payment.request) + '">';
  const field = (name,label,value = '',type = 'text') => '<label><span>' + E(label) + '</span><input class="form-control" name="' + E(name) + '" type="' + type + '" value="' +
    E(value) + '"' + (type === 'number' ? ' min="0.01" step="0.01"' : ' maxlength="80"') + ' autocomplete="off" required></label>';

  function latestPaymentStatus(payment) {
    return payment.receiptReference ? '已认款' : payment.bankReference ? '已付款' : payment.approved ? '待付款' : '待复核';
  }

  function progress(state, actor) {
    const summary = M.ledger(state);
    const counterparty = actor.company === source.payer ? source.payee : source.payer;
    const outgoing = actor.company === source.payer;
    const status = !summary.confirmed ? '待双方确认' : summary.payeeBalance === 0 ? '已结清'
      : summary.paid > 0 ? '部分收付' : '待收付';
    return facts([['当前公司',company(actor.company)],['交易对方',company(counterparty)],
      ['结算关系',outgoing ? '我方采购' : '我方供货'],['本次结算金额',format(source.total)],
      [outgoing ? '我方已付' : '我方已收',format(outgoing ? summary.paid : summary.received)],
      [outgoing ? '我方未付' : '我方未收',format(outgoing ? summary.payerBalance : summary.payeeBalance)],
      ['对方' + (outgoing ? '已收' : '已付'),format(outgoing ? summary.received : summary.paid)],
      ['已付待认款',format(summary.inTransit)],['收付状态',status]]);
  }

  function documents(state, actor) {
    const summary = M.ledger(state);
    if (!summary.confirmed) return '<p class="text-muted">双方确认后可查本公司应收或应付。</p>';
    return actor.company === source.payer ?
      facts([['内部应付单',summary.payable],['应付',format(source.total)],['付款申请未付',format(summary.reserved)],['可申请',format(summary.available)]]) :
      facts([['内部应收单',summary.receivable],['应收',format(source.total)],['已确认到账',format(summary.received)],['未收',format(summary.payeeBalance)]]);
  }

  function comparison(state, actor) {
    const summary = M.ledger(state);
    const sideRows = [source.payer,source.payee].map(id=>[E(company(id)),id===source.payer?'采购方':'供货方',format(source.total),
      state.confirmed[id]?'已确认':'待确认']);
    let actions = '';
    if (!state.confirmed[actor.company]) actions = form('',button('确认我方对账','confirm'));
    if (summary.confirmed) actions = actor.company === source.payer
      ? link(M.url('finance-payable',actor),'查看本公司应付') + link(M.url('finance-payment-apply',actor),'进入付款申请')
      : link(M.url('finance-receivable',actor),'查看本公司应收') + link(M.url('finance-matching',actor),'进入到账认款');
    return section('双方核对',table(['公司','关系','确认金额','对账状态'],sideRows) + '<div class="ics-actions">' + actions + '</div>');
  }

  function documentsLink(destination,text,actor) {
    return '<div class="ics-actions">' + link(M.url(destination,actor),text) + '</div>';
  }

  function requests(state,actor) {
    const summary = M.ledger(state);
    const open = summary.available > 0
      ? form('',field('amount','本次付款金额',(summary.available/100).toFixed(2),'number') + button('提交付款申请','request')) : '';
    const rows = state.payments.map(p=>[E(p.request),format(p.amount),latestPaymentStatus(p),
      p.approved ? link(M.url('finance-payment',actor),p.payment) : form('ics-row-form',requestField(p)+button('复核通过','approve'))]);
    return section('付款申请',open + table(['申请单号','申请金额','状态','操作'],rows) +
      documentsLink('finance-payment','查看付款执行',actor));
  }

  function payments(state,actor) {
    const rows = state.payments.filter(p=>p.approved).map(p=>[E(p.payment),E(p.request),format(p.amount),
      p.bankReference ? E('已付款 · ' + p.bankReference) : '待付款',
      p.bankReference ? '已登记' : form('ics-row-form',requestField(p)+field('reference','付款回单号')+button('登记实际付款','pay'))]);
    return section('付款执行',table(['付款单号','关联付款申请','金额','付款状态／回单','操作'],rows) +
      documentsLink('finance-payment-apply','返回付款申请',actor));
  }

  function receipts(state,actor) {
    const rows = state.payments.filter(p=>p.bankReference).map(p=>[E(p.payment),E(p.bankReference),format(p.amount),
      p.receipt ? E(p.receipt + ' · ' + p.receiptReference) : '待认款',
      p.receipt ? '已确认' : form('ics-row-form',requestField(p)+field('reference','实际到账流水号')+button('确认到账并核销','receive'))]);
    return section('到账认款',table(['对方付款单','对方付款回单','待匹配金额','收款记录','操作'],rows) +
      documentsLink('finance-receivable','返回本公司应收',actor));
  }

  function statusLog(state) {
    if (!state.history.length) return '';
    const dateFormat = new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'});
    const rows = state.history.map(item=>[E(dateFormat.format(new Date(item.date))),E([item.operator,company(item.company),item.role].filter(Boolean).join(' / ')),E(item.action),E(item.reference)]);
    return '<details class="ics-block"><summary>办理记录</summary>' + table(['时间','经办人／主体／岗位','办理动作','业务单据／凭据'],rows) + '</details>';
  }

  function financeBody(page,state,actor) {
    const summary = M.ledger(state);
    if (page === 'finance-intercompany-reconciliation') return comparison(state,actor);
    const outgoing = ['finance-payable','finance-payment-apply','finance-payment'].includes(page);
    if (!summary.confirmed) return section('待双方确认',documentsLink('finance-intercompany-reconciliation','返回公司间对账办理',actor));
    if (actor.company !== (outgoing ? source.payer : source.payee)) return section(outgoing?'当前公司无本单付款事项':'当前公司无本单收款事项',
      documentsLink(outgoing?'finance-receivable':'finance-payable',outgoing?'查看本公司应收':'查看本公司应付',actor));
    const details = {
      'finance-payable':()=>documentsLink('finance-payment-apply','进入付款申请',actor),
      'finance-payment-apply':()=>requests(state,actor),
      'finance-payment':()=>payments(state,actor),
      'finance-receivable':()=>documentsLink('finance-matching','进入到账认款',actor),
      'finance-matching':()=>receipts(state,actor)
    };
    return section(outgoing?'本公司应付':'本公司应收',documents(state,actor)) + details[page]();
  }

  function mount() {
    const params = new URLSearchParams(location.search), id = params.get('cruiseInternal');
    if (!id) return;
    const page = location.pathname.split('/').at(-1).replace(/\.html$/,'');
    if (!pages[page]) return;
    const [title,selector] = pages[page], previous = document.querySelector(selector);
    if (!previous) return;
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = '../../shared/cruise-internal-settlement.css';
    document.head.append(sheet);
    const host = document.createElement('section');
    host.className = 'list-surface ics-scope';
    host.setAttribute('aria-label',title);
    previous.before(host);
    previous.style.display = 'none';
    if (id !== source.id) {
      host.innerHTML = '<div class="ics-block"><p>未找到该笔邮轮内部供货结算。</p>' + link(page+'.html','返回'+title) + '</div>';
      return;
    }
    let actor = M.perspective(params.get('workCompany') || (page === 'finance-receivable' || page === 'finance-matching' ? source.payee : source.payer),params.get('workRole'));
    const select = (name,label,options,current) => '<label><span>' + label + '</span><select class="form-control" name="' + name + '">' +
      options.map(([id,name])=>'<option value="' + E(id) + '"' + (id===current?' selected':'') + '>' + E(name) + '</option>').join('') + '</select></label>';
    function render() {
      const state = M.read();
      const shortcuts = (page !== 'finance-intercompany-reconciliation' ? link(M.url('finance-intercompany-reconciliation',actor),'返回公司间对账') : '') +
        link(M.scheduleUrl,'查看来源团期') + link(page+'.html','返回全部'+title);
      const context = select('workCompany','办理主体',Object.entries(M.companies),actor.company) +
        select('workRole','经办岗位',M.roles.map(role=>[role,role]),actor.role);
      host.innerHTML = '<div class="ics-header"><div><h2>' + E(title) + '</h2><p>邮轮内部供货 · 独立核算演示</p></div>' +
        '<div class="ics-context">' + context + '</div></div>' +
        '<div class="ics-links">' + shortcuts + '</div>' +
        section('结算来源',facts([['内部结算编号',source.id],['团期',source.schedule],['费用项目',source.item],['成本确认依据',source.basis]]) +
          progress(state,actor)) + financeBody(page,state,actor) + statusLog(state) +
        '<p id="icsMessage" class="ics-message" role="status" aria-live="polite"></p>';
    }
    host.addEventListener('change',event=>{
      const name = event.target.name;
      if (!['workCompany','workRole'].includes(name)) return;
      const previousCompany = actor.company;
      actor = M.perspective(name==='workCompany'?event.target.value:actor.company,name==='workRole'?event.target.value:actor.role);
      if (previousCompany !== actor.company && page !== 'finance-intercompany-reconciliation') {
        location.assign(M.url(actor.company===source.payer?'finance-payable':'finance-receivable',actor));
        return;
      }
      history.replaceState(null,'',M.url(page,actor));
      render();
      host.querySelector('[name="' + name + '"]').focus();
    });
    host.addEventListener('submit',event=>{
      event.preventDefault();
      const action = event.submitter.value;
      const messages = {confirm:'本方已确认对账',request:'付款申请已提交，待复核',approve:'已复核，付款单待支付',pay:'已登记付款，收款方可认款',receive:'到账已确认并核销'};
      try {
        M.commit(actor,action,Object.fromEntries(new FormData(event.target)));
        render();
        host.querySelector('#icsMessage').textContent = messages[action];
      } catch (error) {
        const alert = host.querySelector('#icsMessage');
        alert.classList.add('ics-error');
        alert.textContent = error.message;
      }
    });
    root.addEventListener('storage',event=>{if (event.key === M.KEY) render();});
    root.addEventListener('pageshow',event=>{if (event.persisted) render();});
    render();
  }

  root.CruiseInternalSettlementUI = {addDemo,costPaid,costLink};
  mount();
})(window);
