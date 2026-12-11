(function (root) {
  'use strict';

  const storageKey = 'caissa.cruise.payment-reminders.v1';
  const dayMilliseconds = 24 * 60 * 60 * 1000;
  let messages = [];

  function store() {
    try { root.sessionStorage.setItem(storageKey, JSON.stringify(messages)); } catch {}
  }

  function read() {
    try {
      const saved = JSON.parse(root.sessionStorage.getItem(storageKey));
      if (Array.isArray(saved)) messages = saved;
    } catch {}
    return messages;
  }

  function collect(state, today, existing = []) {
    const model = root.CaesarCruisePurchase;
    const result = [...existing];
    const known = new Set(existing.map(message => message.id));
    const day = Date.parse(today);

    for (const contract of state.contracts.map(model.activeContract)) {
      if (contract?.status !== '已签订' || contract.archivedAgency) continue;
      const days = Math.max(0, Math.trunc(Number(contract.reminderDays ?? 5)));
      const recipients = new Set([contract.creator, ...(contract.reminderRecipients || [])].filter(Boolean));
      contract.payments.forEach((payment, index) => {
        const until = Date.parse(payment.due) - day;
        if (!Number.isFinite(until) || until < 0 || until > days * dayMilliseconds) return;
        const groupId = 'cruise-plan-' + contract.id + '-' + (payment.id ?? index);
        const paid = (state.cruisePaymentHandoffs?.requests || []).some(request =>
          (request.groupIds || [request.groupId]).includes(groupId) && (request.paymentStatus === '已付款' || request.status === '已付款')
        );
        if (paid) return;
        for (const recipient of recipients) {
          const id = JSON.stringify([groupId, payment.due, recipient]);
          if (known.has(id)) continue;
          known.add(id);
          result.push({
            id, groupId, recipient, sent: today, due: payment.due,
            contractId: contract.id, company: contract.signingCompany, title: contract.title,
            node: payment.name, amount: payment.amount, read: false
          });
        }
      });
    }
    return result;
  }

  function refresh() {
    const today = new Date().toLocaleDateString('sv-SE', {timeZone: 'Asia/Shanghai'});
    const existing = read();
    messages = collect(root.CaesarCruisePurchase.read(), today, existing);
    if (messages.length !== existing.length) store();
    return messages;
  }

  function markRead(ids) {
    const selected = new Set(ids);
    messages = read().map(message => selected.has(message.id) ? {...message, read: true} : message);
    store();
  }

  function mount(host, trigger, badge, contractUrl) {
    const panel = document.createElement('section');
    panel.className = 'topbar-user-menu cruise-notify-panel';
    panel.setAttribute('aria-label','站内消息');
    const header = document.createElement('div');
    header.className = 'cruise-notify-head';
    const heading = document.createElement('strong');
    heading.textContent = '站内消息';
    const recipients = document.createElement('select');
    recipients.className = 'form-control';
    recipients.setAttribute('aria-label','消息接收人');
    const list = document.createElement('div');
    list.className = 'cruise-notify-list';
    header.append(heading, recipients);
    panel.append(header, list);
    host.append(panel);
    let shownRecipient = '';

    function render() {
      const rows = refresh();
      const visible = rows.filter(row => !shownRecipient || row.recipient === shownRecipient);
      const unseen = new Set(visible.filter(row => !row.read).map(row => [row.groupId,row.due].join('|'))).size;
      badge.hidden = unseen === 0;
      badge.textContent = String(unseen);
      if (!panel.classList.contains('show')) return;
      const names = [...new Set(rows.map(row => row.recipient))].sort((a,b) => a.localeCompare(b,'zh-CN'));
      recipients.replaceChildren(new Option('全部接收人',''), ...names.map(name => new Option(name,name)));
      recipients.value = shownRecipient;
      const grouped = new Map();
      for (const row of visible) {
        const id = [row.groupId,row.due].join('|');
        if (!grouped.has(id)) grouped.set(id,[]);
        grouped.get(id).push(row);
      }
      list.replaceChildren();
      const ordered = [...grouped.values()].sort((a,b) => b[0].sent.localeCompare(a[0].sent) || a[0].due.localeCompare(b[0].due));
      for (const group of ordered) {
        const row = group[0];
        const link = document.createElement('a');
        link.className = 'cruise-notify-item';
        if (group.some(message => !message.read)) link.dataset.unread = 'true';
        link.href = contractUrl(row.contractId);
        const title = document.createElement('strong');
        title.textContent = '付款到期提醒 · ' + row.node;
        const source = document.createElement('span');
        source.textContent = row.title + ' · ' + (row.company || row.contractId);
        const detail = document.createElement('span');
        detail.textContent = '截止 ' + row.due + ' · 计划金额 ' + root.CaesarCruisePurchase.money(row.amount);
        const addressedTo = document.createElement('span');
        addressedTo.textContent = '接收人 ' + group.map(message => message.recipient).join('、');
        link.append(title, source, detail, addressedTo);
        link.addEventListener('click', () => markRead(group.map(message => message.id)));
        list.append(link);
      }
      if (!ordered.length) {
        const empty = document.createElement('p');
        empty.textContent = '暂无付款提醒';
        list.append(empty);
      }
    }

    function open(value) {
      panel.classList.toggle('show', value);
      trigger.setAttribute('aria-expanded', String(value));
      if (value) render();
    }

    trigger.addEventListener('click', () => open(!panel.classList.contains('show')));
    recipients.addEventListener('change', () => {
      shownRecipient = recipients.value;
      render();
    });
    document.addEventListener('click', event => { if (!host.contains(event.target)) open(false); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && panel.classList.contains('show')) {
        open(false);
        trigger.focus();
      }
    });
    root.addEventListener('pageshow', render);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
    root.addEventListener('caissa:cruise-purchase-change', render);
    root.setInterval(() => { if (!document.hidden) render(); }, 60_000);
    render();
  }

  root.CruisePaymentReminders = {collect, mount};
})(window);
