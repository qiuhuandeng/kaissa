/* 按邮轮出团分组保存通知附件，发布到原客户订单。 */
(function (root) {
  'use strict';

  const storeKey = 'caissa.cruise.group-notices.v1';
  const purchase = root.CaesarCruisePurchase;
  const escape = purchase.esc;
  const read = () => {
    try { return JSON.parse(root.localStorage.getItem(storeKey) || '{}') || {}; }
    catch { return {}; }
  };
  const recordKey = (voyage, team) => JSON.stringify([voyage, team]);
  const displayTime = at => new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Shanghai'
  }).format(new Date(at));
  const clientOrderUrl = order => '../../client/order-detail.html?' + new URLSearchParams({ type: 'cruise', order });

  let layer;
  let current;
  let previousFocus;

  function context(voyageId, teamId) {
    const rooms = root.CaesarCruiseRooms;
    const state = rooms.read();
    const team = state.teams.find(item => item.kind === 'tour' && item.id === teamId && item.voyage === voyageId);
    if (!team) throw Error('分团已变更，请从分团结果重新打开。');
    const voyage = root.CaesarCruiseInventory.read().voyages.find(item => item.id === voyageId);
    const ship = root.CaesarCruiseResources.ships.find(item => item.id === voyage?.ship)?.name || '';
    const stored = new Map(root.CaesarCruiseFulfillment.storedOrders().map(order => [order.orderNo, order]));
    const people = new Map(rooms.guests(state, voyageId).map(person => [person.id, person]));
    const recipients = new Map();
    const invalid = [];
    for (const id of new Set(team.members)) {
      const person = people.get(id);
      const orderNo = rooms.groupOf(state, voyageId, id)?.order;
      const order = stored.get(orderNo);
      if (!person?.name?.trim() || !orderNo || /取消|作废|已退团|已退订|已退款/.test(order?.orderStatus || '')) {
        invalid.push(person?.name || id);
        continue;
      }
      if (!recipients.has(orderNo)) recipients.set(orderNo, {
        order: orderNo, product: order?.productName || ship || '邮轮行程', departure: order?.sourceDate || voyage?.date || '', members: []
      });
      recipients.get(orderNo).members.push(id);
    }
    return { team, voyage, ship, invalid, recipients: [...recipients.values()],
      editable: !!voyage && !['完成', '取消'].includes(voyage.status) };
  }

  function signature(recipients) {
    return JSON.stringify(recipients.map(({ order, members }) => [order, [...members].sort()]).sort());
  }

  function paint() {
    for (const host of document.querySelectorAll('[data-cruise-notice-team]')) {
      if (host.firstElementChild) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'crp-link';
      button.dataset.cruiseNoticeAction = 'open';
      button.textContent = '出团通知';
      host.append(button);
    }
  }

  function ensureDrawer() {
    if (layer) return;
    layer = document.createElement('div');
    layer.className = 'modal-overlay drawer-overlay';
    layer.id = 'cruiseGroupNoticeDrawer';
    layer.hidden = true;
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = '<section class="modal drawer-modal fulfillment-drawer" role="dialog" aria-modal="true" aria-labelledby="cruiseGroupNoticeTitle">' +
      '<div class="modal-header"><h2 class="modal-title" id="cruiseGroupNoticeTitle">出团通知</h2>' +
      '<button class="modal-close" type="button" aria-label="关闭" data-cruise-notice-action="close">×</button></div>' +
      '<div class="modal-body"></div><div class="modal-footer"></div></section>';
    document.body.append(layer);
  }

  const section = (label, contents) => '<section class="drawer-section"><div class="drawer-section-head"><h3 class="drawer-section-title">' +
    escape(label) + '</h3></div>' + contents + '</section>';

  function renderDrawer() {
    const c = context(current.voyage, current.team);
    const { file, published } = read()[recordKey(current.voyage, current.team)] || {};
    const changed = !!published && signature(c.recipients) !== signature(published.recipients);
    const draft = file && file.id !== published?.file.id;
    const state = published ? draft || changed ? '有变更待推送' : '已推送' : file ? '待推送' : '待上传';
    const tag = published && !draft && !changed ? 'tag-green' : 'tag-orange';
    const recipients = c.recipients.map(person => '<li>' + escape(person.order) + ' · ' + person.members.length + '人</li>').join('');
    const publishedOrders = published?.recipients.map(({ order }) => '<li><a class="crp-link" href="' +
      escape(clientOrderUrl(order)) + '" target="_blank" rel="noopener">查看客户订单 ' + escape(order) + '</a></li>').join('');
    layer.querySelector('.modal-body').innerHTML =
      '<div class="drawer-object-summary"><div class="drawer-object-summary-main"><div><h3 class="drawer-object-title">' + escape(c.team.name) +
      '</h3><div class="drawer-object-subtitle">' + escape([c.ship, c.voyage?.date].filter(Boolean).join(' · ')) +
      '</div></div><span class="tag ' + tag + '">' + state + '</span></div></div>' +
      section('通知附件', (file ? '<p>' + purchase.attachmentHtml(file, 'crp-link') + '</p>' : '<p>尚未上传出团通知。</p>') + (c.editable ?
        '<label class="form-group"><span class="form-label">选择通知文件</span><input class="form-control" id="cruiseGroupNoticeFile" type="file" aria-label="选择通知文件"></label>' +
        '<button class="btn btn-secondary" type="button" data-cruise-notice-action="upload">上传附件</button>' : '')) +
      section('推送范围', '<p>' + c.recipients.length + ' 笔订单 · ' + c.recipients.reduce((count, row) => count + row.members.length, 0) + ' 位游客</p>' +
        (recipients ? '<details><summary>核对本团订单</summary><ul>' + recipients + '</ul></details>' : '') +
        (c.invalid.length ? '<p class="amount-red">请核对缺少订单、姓名或已取消的游客 ' + escape(c.invalid.join('、')) + '</p>' : '') +
        (changed ? '<p>本团人员已变更。复核分团和通知附件后可重新推送。</p>' : '')) +
      (published ? section('已推送至客户订单', '<p>' + escape(displayTime(published.at)) +
        (draft ? ' · ' + purchase.attachmentHtml(published.file, 'crp-link') : '') + '</p>' +
        '<details><summary>查看已推送的订单</summary><ul>' + publishedOrders + '</ul></details>') : '') +
      '<p class="amount-red" id="cruiseGroupNoticeError" role="alert" hidden></p>';
    const canPublish = c.editable && file && !!c.recipients.length && !c.invalid.length && (!published || draft || changed);
    layer.querySelector('.modal-footer').innerHTML =
      '<button class="btn btn-secondary" type="button" data-cruise-notice-action="close">关闭</button>' +
      (c.editable ? '<button class="btn btn-primary" type="button" data-cruise-notice-action="publish"' + (canPublish ? '' : ' disabled') + '>' +
        (published ? '重新推送' : '推送至客户订单') + '</button>' : '');
  }

  async function action(event) {
    const button = event.target.closest('[data-cruise-notice-action]');
    if (!button) return;
    const operation = button.dataset.cruiseNoticeAction;
    if (operation === 'open') {
      const host = button.closest('[data-cruise-notice-team]');
      current = { voyage: host.dataset.cruiseNoticeVoyage, team: host.dataset.cruiseNoticeTeam };
      previousFocus = button;
      ensureDrawer();
      try { renderDrawer(); }
      catch (error) { root.caesarUI.toast(error.message); return; }
      root.caesarUI.openLayer(layer);
      layer.querySelector('.modal-close').focus();
      return;
    }
    if (operation === 'close') {
      root.caesarUI.closeLayer(layer);
      previousFocus?.focus();
      return;
    }
    const target = current;
    button.disabled = true;
    try {
      const c = context(target.voyage, target.team);
      if (!c.editable) throw Error('该航次已结束，仅可查看已上传的通知。');
      const key = recordKey(target.voyage, target.team);
      if (operation === 'upload') {
        const input = layer.querySelector('#cruiseGroupNoticeFile').files[0];
        if (!input?.size) throw Error('请选择有内容的出团通知文件。');
        const file = await purchase.storeAttachment(input);
        const records = read();
        records[key] = { ...records[key], file };
        root.localStorage.setItem(storeKey, JSON.stringify(records));
        root.caesarUI.toast('通知附件已上传');
      } else {
        const records = read();
        const record = records[key];
        if (!record?.file || !c.recipients.length || c.invalid.length) throw Error('请先上传附件并核对本团客人。');
        record.published = { group: c.team.name, file: record.file, recipients: c.recipients, at: new Date().toISOString() };
        root.localStorage.setItem(storeKey, JSON.stringify(records));
        root.caesarUI.toast('通知已推送至 ' + c.recipients.length + ' 笔客户订单');
      }
      if (current === target) renderDrawer();
    } catch (error) {
      const message = current === target && layer.querySelector('#cruiseGroupNoticeError');
      if (message) { message.textContent = error.message; message.hidden = false; }
    } finally { button.disabled = false; }
  }

  function customerNotices(orderNo) {
    return Object.values(read()).flatMap(({ published }) => {
      const recipient = published?.recipients.find(item => item.order === orderNo);
      return recipient ? [{ group: published.group, file: published.file, at: published.at, recipient }] : [];
    }).sort((a, b) => b.at.localeCompare(a.at));
  }

  function scopeSummary(state, scope) {
    const ids = new Set(scope.groups.flatMap(group => group.members));
    const teams = state.teams.filter(team => team.kind === 'tour' && team.voyage === scope.voyage && team.members.some(id => ids.has(id)));
    const records = read();
    const published = teams.filter(team => {
      const record = records[recordKey(scope.voyage, team.id)];
      if (!record?.published) return false;
      const delivered = new Set(record.published.recipients.flatMap(recipient => recipient.members));
      return team.members.filter(id => ids.has(id)).every(id => delivered.has(id));
    }).length;
    return teams.length ? '已推送 ' + published + ' / ' + teams.length + ' 团' : '待分团';
  }

  function renderCustomerOrder() {
    const host = document.querySelector('.client-order-detail-page');
    if (!host) return;
    const query = new URLSearchParams(root.location.search);
    const order = query.get('order') || '';
    if (!order || query.get('type') !== 'cruise') return;
    const notices = customerNotices(order);
    const first = notices[0]?.recipient;
    const products = host.querySelector('.client-order-scroll');
    const hero = host.querySelector('.client-order-detail-hero');
    const serviceUrl = 'service.html?' + new URLSearchParams({ order });
    host.dataset.cruiseOrderNotices = '';
    for (const node of [...products.children]) {
      if (node !== hero && node.id !== 'clientCruiseGroupNotices') node.hidden = true;
    }
    hero.querySelector('.client-order-detail-status span').textContent = '邮轮订单';
    hero.querySelector('.client-order-detail-status b').textContent = order;
    hero.querySelector('.client-order-detail-product img').src = 'assets/product-cruise.jpg';
    hero.querySelector('.client-order-detail-product img').alt = '邮轮行程';
    hero.querySelector('.client-order-detail-product em').textContent = '出行准备';
    hero.querySelector('.client-order-detail-product h2').textContent = first?.product || '邮轮行程';
    hero.querySelector('.client-order-detail-product p').textContent = first?.departure ? first.departure + ' 出发' : '';
    hero.querySelector('.client-order-detail-paid').hidden = true;
    host.querySelector('.client-order-detail-footer a:last-child').hidden = true;
    host.querySelectorAll('a[href^="service.html"]').forEach(link => { link.href = serviceUrl; });
    let block = products.querySelector('#clientCruiseGroupNotices');
    if (!block) {
      block = document.createElement('section');
      block.id = 'clientCruiseGroupNotices';
      block.className = 'client-order-detail-card';
      block.setAttribute('aria-label', '出团通知');
      hero.after(block);
    }
    block.innerHTML = '<div class="client-order-card-title"><h2>出团通知</h2><span>' + (notices.length ? notices.length + '份' : '待发布') + '</span></div>' +
      '<div class="client-trip-docs">' + (notices.length ? notices.map(item => '<div><svg aria-hidden="true"><use href="#client-icon-file"></use></svg><span><strong>' +
        escape(item.group) + '</strong><em>' + escape(displayTime(item.at)) + '发布 · ' + escape(item.file.name) + '</em></span>' +
        '<a href="#" data-cruise-attachment="' + item.file.id + '" download="' + escape(item.file.name) + '" aria-label="下载 ' +
        escape(item.group) + ' 的出团通知">下载</a></div>').join('') : '<p>您的订单暂无已发布的出团通知。</p>') + '</div>';
  }

  root.CaesarCruiseGroupNotice = { paint, scopeSummary };
  if (document.querySelector('.client-order-detail-page')) {
    renderCustomerOrder();
    root.addEventListener('storage', event => { if (event.key === storeKey) renderCustomerOrder(); });
  } else if (document.body.dataset.cruiseRooms === 'services') {
    document.addEventListener('click', event => { void action(event); });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && layer?.classList.contains('show')) {
        root.caesarUI.closeLayer(layer);
        previousFocus?.focus();
      }
    });
    paint();
  }
})(window);
