(function () {
  'use strict';

  const app = document.getElementById('mice-app');
  if (!app || app.dataset.ready) return;
  app.dataset.ready = 'true';
  const page = app.dataset.page;
  const params = new URLSearchParams(location.search);
  const model = window.MiceModel;
  const { effectiveResults } = model;
  let state = model.load();
  const current = params.get('id');
  const map = { project: 'projects', subproject: 'subs', tour: 'tours' };
  const record = () => model.find(state[map[page]] || [], current);
  const find = (kind, id) => model.find(state[kind], id);
  const acts = {};
  const renderers = {};
  const customerType = name => state.config.customers.find(customer => customer.name === name)?.type || '—';
  const scopeName = key => key?.startsWith('p:') ? find('projects', key.slice(2))?.name :
    key?.startsWith('t:') ? find('tours', key.slice(2))?.name : '';
  const today = model.date;
  const modes = ['会奖专票团', '旅游团'];
  const tourStates = ['草稿', '待执行', '执行中', '待结算', '已结算', '已取消'];
  const travelTypes = ['境内游', '出境游', '入境游', '港澳台'];
  const contractRoles = ['项目负责人、销售、计调、财务', '项目负责人、销售、财务', '项目负责人、财务'];
  const accessField = row => select('合同附件可见岗位', 'contractAccess', contractRoles, row.contractAccess || contractRoles[0]);
  const tourAccess = tour => tour.contractAccess || find('subs', tour.sub)?.contractAccess ||
    find('projects', tour.project)?.contractAccess || contractRoles[0];
  const tourAttachmentFields = tour => field('合同附件', 'contractFile', '', 'file') +
    accessField({ contractAccess: tourAccess(tour) });
  const tourAttachment = (tour, data) => ({
    contractFile: fileName(data, 'contractFile', tour.contractFile),
    contractAccess: data.get('contractAccess') || tourAccess(tour)
  });
  const listPages = ['projects', 'tours'];
  const tabKey = 'caesar-mice-search-' + page;
  const moneyInput = amount => amount / 100;
  const safe = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const currency = new Intl.NumberFormat('zh-CN', { style: 'currency', currency: 'CNY' });
  const money = amount => amount == null ? '—' : '<span class="mi-money">' + currency.format(amount / 100) + '</span>';
  const pct = (amount, revenue) => amount == null || !revenue ? '—' : (amount / revenue * 100).toFixed(2) + '%';
  const amount = (form, field) => model.cents(form.get(field));
  const url = (name, values = {}) => name + '.html' + (Object.keys(values).length ? '?' + new URLSearchParams(values) : '');
  const sign = value => value > 0 ? '+' + money(value) : money(value);
  const summary = (fields, className = '') => '<dl class="mi-summary' + (className ? ' ' + className : '') + '">' +
    fields.map(([key, value, width]) => '<div' + (width ? ' class="mi-summary-' + width + '"' : '') +
      '><dt>' + safe(key) + '</dt><dd>' + value + '</dd></div>').join('') + '</dl>';
  const tag = value => '<span class="mi-tag ' + (/^已(到账|结算|付款|结束|开票|认款)$/.test(value) ? 'good' : /草稿|已退回/.test(value) ? 'neutral' : /待|失败|部分/.test(value) ? 'warn' : '') + '">' + safe(value) + '</span>';
  const small = value => value ? '<span class="mi-subline">' + safe(value) + '</span>' : '';
  const note = value => '<p class="mi-note">' + value + '</p>';
  const link = (label, href, className = 'mi-title-link') => '<a class="' + className + '" href="' + safe(href) + '">' + safe(label) + '</a>';
  const button = (label, action, id = '', className = 'mi-link') => '<button type="button" class="' + className + '" data-action="' + action + '" data-id="' + safe(id) + '">' + safe(label) + '</button>';
  const primary = (label, action, id) => button(label, action, id, 'btn btn-primary');
  const secondary = (label, action, id) => button(label, action, id, 'btn btn-secondary');
  const actions = html => '<div class="mi-actions">' + html + '</div>';
  const options = (values, selected) => values.map(value => {
    const [key, name] = Array.isArray(value) ? value : [value, value];
    return '<option value="' + safe(key) + '"' + (String(key) === String(selected) ? ' selected' : '') + '>' + safe(name) + '</option>';
  }).join('');
  const choice = (name, values, selected, label = '') => '<select name="' + name + '" aria-label="' + safe(label || name) + '">' + options(values, selected) + '</select>';
  const field = (label, name, value = '', type = 'text', extra = '') => '<label class="mi-field"><span>' + safe(label) + '</span><input type="' + type +
    '" name="' + name + '" value="' + safe(value) + '"' + (type === 'number' ? ' step="any"' : '') + ' ' + extra + '></label>';
  const select = (label, name, values, selected) => '<label class="mi-field"><span>' + safe(label) + '</span>' + choice(name, values, selected, label) + '</label>';
  const inputList = (label, name, value, values) => field(label, name, value, 'text', 'list="mi-' + name + '"') + '<datalist id="mi-' + name + '">' + options(values) + '</datalist>';
  const textArea = (label, name, value = '') => '<label class="mi-field mi-field-wide"><span>' + safe(label) + '</span><textarea name="' + name + '" rows="2">' + safe(value) + '</textarea></label>';
  const formGrid = html => '<div class="mi-field-grid">' + html + '</div>';
  const fileName = (data, name, fallback = '') => data.get(name)?.name || fallback;
  const checkbox = (value, label) => '<input type="checkbox" name="selected" value="' + safe(value) + '" aria-label="' + safe(label) + '">';
  const section = (title, body, tools = '', id = '') => '<section class="mi-card"' + (id ? ' id="' + id + '"' : '') + '><div class="mi-section-head"><h2>' + title + '</h2>' + (tools ? actions(tools) : '') + '</div>' + body + '</section>';

  function table(columns, rows, { list = false, sticky = false, empty = '没有符合条件的记录' } = {}) {
    const op = index => sticky && index === columns.length - 1 ? ' class="mi-ops"' : '';
    const header = columns.map((column, index) => '<th scope="col"' + op(index) + '>' + column + '</th>').join('');
    const body = rows.length ? rows.map(item => {
      const { cells, status, href, subproject, selected } = Array.isArray(item) ? { cells: item } : item;
      return '<tr' + (status ? ' data-tab-status="' + safe(status) + '"' : '') + (href ? ' data-row-link="' + safe(href) + '"' : '') +
        (subproject ? ' data-project-sub="' + safe(subproject) + '"' : '') + (selected ? ' class="mi-row-selected"' : '') + '>' +
        cells.map((content, index) => '<td' + op(index) + '>' + content + '</td>').join('') + '</tr>';
    }).join('') : '<tr><td class="mi-empty" colspan="' + columns.length + '">' + safe(empty) + '</td></tr>';
    return '<div class="mi-table-wrap"><table class="mi-table"' + (list ? ' aria-label="' + safe(document.title.split(' - ')[0]) + '"' : '') +
      '><thead><tr>' + header + '</tr></thead><tbody' + (list ? ' id="mi-list-body"' : '') + '>' + body + '</tbody></table></div>';
  }

  function workbar(title, back, tools = '', badge = '') {
    return '<header class="page-workbar mi-workbar"><div class="mi-identity">' + link('返回', back, 'btn btn-secondary mi-return') +
      '<h1>' + safe(title) + '</h1>' + (badge ? tag(badge) : '') + '</div>' + actions(tools) + '</header>';
  }

  function projectOverview(details, amounts) {
    return '<div class="mi-detail-overview">' + summary(details, 'mi-detail-information') +
      summary(amounts, 'mi-project-amounts') + '</div>';
  }

  function notify(message) {
    if (window.caesarUI?.toast) window.caesarUI.toast(message);
    else {
      const alert = document.createElement('p');
      alert.className = 'mi-note';
      alert.textContent = message;
      alert.setAttribute('role', 'status');
      app.prepend(alert);
    }
  }

  function drawer(title, body, save, label = '保存', afterOpen) {
    closeDrawer();
    const target = document.activeElement;
    app.insertAdjacentHTML('beforeend', '<div class="modal-overlay drawer-overlay show" aria-hidden="false" data-static="true" data-mice-layer>' +
      '<form class="modal drawer-modal mi-drawer" role="dialog" aria-modal="true" aria-labelledby="mi-drawer-title" novalidate>' +
      '<div class="modal-header"><h2 id="mi-drawer-title" class="modal-title">' + safe(title) + '</h2>' +
      '<button class="modal-close" type="button" data-close-mice aria-label="关闭">×</button></div>' +
      '<div class="modal-body">' + body + '<div class="mi-error" data-error role="alert" hidden></div></div>' +
      '<div class="modal-footer"><button class="btn btn-secondary" type="button" data-close-mice>' + (save ? '取消' : '关闭') + '</button>' +
      (save ? '<button class="btn btn-primary" type="submit">' + safe(label) + '</button>' : '') + '</div></form></div>');
    const layer = app.querySelector('[data-mice-layer]');
    const form = layer.querySelector('form');
    layer.returnFocus = target;
    layer.addEventListener('click', event => { if (event.target === layer || event.target.closest('[data-close-mice]')) closeDrawer(); });
    layer.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.stopPropagation(); closeDrawer(); }
      if (event.key !== 'Tab') return;
      const controls = [...form.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea, a[href]')].filter(el => el.getClientRects().length);
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!save) return;
      if (!fresh()) return showError(form, '本业务已在其他页面更新，请关闭后刷新再办理。');
      const result = save(new FormData(form), form);
      if (typeof result === 'string' && result) showError(form, result);
    });
    if (afterOpen) afterOpen(form);
    layer.querySelector('[data-close-mice]').focus();
  }

  function closeDrawer() {
    const layer = app.querySelector('[data-mice-layer]');
    if (!layer) return;
    layer.remove();
    layer.returnFocus?.focus();
  }

  function showError(root, message) {
    const error = root.querySelector('[data-error]');
    if (!error) return notify(message);
    error.textContent = message;
    error.hidden = false;
    error.scrollIntoView({ block: 'nearest' });
  }

  const revision = state.revision || 0;
  let savedRevision = revision;
  const fresh = () => (model.load().revision || 0) === savedRevision;

  function commit(message, href, nextState = state) {
    const scroll = app.closest('.content');
    const top = scroll?.scrollTop || 0;
    nextState.revision = savedRevision + 1;
    try { model.save(nextState); } catch { notify('本地存储不可用，请在本地服务地址中办理。'); return; }
    state = nextState;
    savedRevision = state.revision;
    closeDrawer();
    if (href) { location.href = href; return; }
    render();
    if (scroll) scroll.scrollTop = top;
    notify(message);
  }

  const log = (object, text, role = '会奖经办') => object.logs.push({ date: today(), role, text });
  function ok(title, explanation, save, label = '确认') {
    drawer(title, explanation, save, label);
  }

  function readSearch() {
    try { return JSON.parse(sessionStorage.getItem(tabKey) || '{}'); } catch { return {}; }
  }
  function rememberSearch(values) {
    try { sessionStorage.setItem(tabKey, JSON.stringify(values)); } catch { /* Filtering still works in the current page. */ }
  }
  let filters = listPages.includes(page) ? readSearch() : {};
  if (filters.customer && !state.config.customers.some(row => row.name === filters.customer)) {
    delete filters.customer;
  }
  if (page === 'tours' && filters.project === 'direct') {
    filters.affiliation = 'direct';
    delete filters.project;
  }
  if (page === 'tours' && !params.has('new') && find('projects', params.get('project'))) {
    filters = { affiliation: 'project', project: params.get('project') };
    rememberSearch(filters);
  }
  function setFilters(next) {
    if (page === 'tours' && params.has('project')) {
      params.delete('project');
      window.history.replaceState(window.history.state, '', url(page, Object.fromEntries(params)));
    }
    filters = next;
    rememberSearch(filters);
    render();
  }

  function listShell(search, tools, tabs, active, result) {
    return '<div class="mi-list mice-workspace"><form class="mi-search" data-search novalidate><div class="mi-search-conditions">' + search +
      '<div class="mi-actions"><button class="btn btn-secondary" type="submit">搜索</button>' + secondary('重置', 'reset-search') + '</div></div>' +
      '<div class="mi-actions mi-search-tools">' + tools + '</div></form>' +
      '<section class="mi-result"><div class="tab-bar mi-tabs" aria-label="状态筛选" data-filter-tabs data-filter-target="#mi-list-body">' +
      tabs.map(tab => '<button type="button" class="tab-item' + (tab === active ? ' active' : '') + '" aria-pressed="' + (tab === active) + '" data-action="tab" data-filter-value="' + safe(tab) + '" data-id="' + safe(tab) + '">' + safe(tab) + '</button>').join('') +
      '</div>' + result + '</section></div>';
  }

  function dateRange(startLabel, endLabel) {
    return '<div class="mi-search-dates"><input type="date" name="from" aria-label="' + safe(startLabel) + '" value="' + safe(filters.from) +
      '"><span aria-hidden="true">至</span><input type="date" name="to" aria-label="' + safe(endLabel) + '" value="' + safe(filters.to) + '"></div>';
  }

  function projectRows() {
    const keyword = (filters.q || '').trim().toLowerCase();
    return state.projects.filter(row => [row.id, row.name, row.customer].some(value => value.toLowerCase().includes(keyword)) &&
      (!filters.category || filters.category === row.category) && (!filters.owner || filters.owner === row.owner) &&
      (!filters.customer || filters.customer === row.customer) && (!filters.from || row.end >= filters.from) &&
      (!filters.to || row.start <= filters.to) && (!filters.tab || filters.tab === '全部' || row.state === filters.tab));
  }

  function rowMore(id, options, attribute) {
    return '<span class="dropdown table-action-more"><button type="button" class="mi-link table-more-toggle" aria-expanded="false" aria-haspopup="true">更多</button>' +
      '<span class="dropdown-menu action-dropdown-menu">' + options.map(([label, action]) => '<button type="button" class="dropdown-item" ' +
        attribute + '="' + action + '" data-id="' + safe(id) + '">' + label + '</button>').join('') + '</span></span>';
  }

  function projectRow(row) {
    const subs = model.projectSubs(state, row.id);
    const count = state.tours.filter(tour => tour.project === row.id).length;
    const countLabel = count + ' 个单团';
    const href = url('project', { id: row.id });
    const details = link('详情', href);
    const tools = row.state === '草稿' ? button('编辑', 'project-edit', row.id) : row.state === '进行中' ?
      rowMore(row.id, [['编辑项目资料', 'profile'], ['新增项目公共成本', 'cost']], 'data-project-quick') : '';
    return { status: row.state, href, cells: [
      link(row.name, href) + small(row.id + ' · ' + (row.travelType || '境内游')), safe(row.customer) + small(customerType(row.customer)), safe(row.category), money(row.amount),
      money(model.sum(subs)), money(model.projectAvailable(state, row)),
      subs.length + ' 个执行项目' + '<span class="mi-subline">' + (count ? link(countLabel, url('tours', { project: row.id })) : countLabel) + '</span>',
      safe(row.owner), tag(row.state), details + tools,
    ] };
  }

  renderers.projects = () => listShell(
    '<input type="search" name="q" placeholder="项目名称、编号或客户" aria-label="项目关键词" value="' + safe(filters.q) + '">' +
    choice('category', [['', '项目分类'], ...state.config.categories], filters.category, '项目分类') +
    choice('owner', [['', '负责人'], ...state.config.people], filters.owner, '负责人') +
    choice('customer', [['', '客户'], ...state.config.customers.map(row => row.name)], filters.customer, '客户') +
    dateRange('项目开始日期范围起', '项目结束日期范围止'),
    secondary('导出', 'export', 'projects') + primary('新建项目', 'project-edit'), ['全部', '草稿', '进行中', '已结束'], filters.tab || '全部',
    table(['项目', '客户', '项目分类', '合同含税总价', '已分配', '剩余可分配', '下辖团组', '负责人', '状态', '操作'],
      projectRows().map(projectRow), { list: true, sticky: true }));

  function tourRows(tours = state.tours) {
    const keyword = (filters.q || '').trim().toLowerCase();
    return tours.filter(row => [row.id, row.name, row.customer, row.place].some(value => value.toLowerCase().includes(keyword)) &&
      (!filters.mode || filters.mode === row.mode) && (!filters.owner || row.runner.includes(filters.owner)) &&
      (!filters.affiliation || (filters.affiliation === 'direct' ? !row.project : Boolean(row.project))) &&
      (!filters.project || row.project === filters.project) && (!filters.sub || row.sub === filters.sub) &&
      (!filters.from || row.date >= filters.from) && (!filters.to || row.date <= filters.to) &&
      (!filters.task || overdue(row).includes(filters.task)) &&
      (!filters.tab || filters.tab === '全部' || row.state === filters.tab));
  }

  function overdue(tour) {
    const alerts = [];
    const deadline = tour.finished ? new Date(tour.finished + 'T12:00:00+08:00') : null;
    if (deadline) deadline.setUTCDate(deadline.getUTCDate() + state.config.settlementDays);
    if (tour.state === '待结算' && deadline?.toISOString().slice(0, 10) < today()) alerts.push('结算超期');
    if (tour.due && tour.due < today() && tour.state !== '草稿' && model.due(state, tour) > 0) alerts.push('回款超期');
    return alerts;
  }

  function tourTable(rows, list = false, source = '', viewSub = '') {
    const columns = [...(list ? ['选择'] : []), '单团', source ? '客户' : '客户／归属', '日期／地点', '含税应收', '含税成本', '计调', '团组状态', '操作'];
    return table(columns, rows.map(row => {
      const href = url('tour', {
        id: row.id, ...(source ? { from: source } : {}), ...(source === 'project' ? { viewSub } : {}),
      });
      const project = find('projects', row.project);
      const sub = find('subs', row.sub);
      const affiliation = project && sub ? project.name + ' › ' + sub.name : '直接单团';
      return { status: row.state, href, cells: [
        ...(list ? [row.state === '已取消' ? '—' : checkbox(row.id, row.name)] : []),
        link(row.name, href) + small(row.id + ' · ' + (row.travelType || '境内游')), safe(row.customer) + (source ? '' : small(affiliation)),
        safe(row.date) + small(row.place), money(row.revenue), money(effectiveResults(row).cost), safe(row.runner),
        tag(row.state) + small(overdue(row).join(' · ')), link('详情', href) + (source === 'project' ? (!['已结算','已取消'].includes(row.state) ? button('取消单团','cancel-tour',row.id) : '') : tourMore(row)),
      ] };
    }), { list, sticky: true });
  }

  const subOptions = project => [['', '全部执行项目'], ...model.projectSubs(state, project).map(row => [row.id, row.name])];

  function tourMore(tour) {
    if (['已结算','已取消'].includes(tour.state)) return '';
    const quick = [ ['维护执行', 'execution'], ['添加协作人员', 'person']];
    if (tour.state === '草稿') {
      quick.unshift(['编辑草稿', 'draft'], ['补录合同与应收', 'contract']);
      quick.push(['确认建团', 'confirm']);
    }
    return rowMore(tour.id, quick, 'data-tour-quick');
  }

  renderers.tours = () => listShell(
    '<input type="search" name="q" placeholder="团号、团名、客户或地点" aria-label="单团关键词" value="' + safe(filters.q) + '">' +
    choice('affiliation', [['', '全部归属'], ['project', '项目团'], ['direct', '直接单团']], filters.affiliation, '团组归属') +
    choice('project', [['', '全部项目'], ...state.projects.map(row => [row.id, row.name])], filters.project, '所属项目') +
    choice('sub', subOptions(filters.project), filters.sub, '所属执行项目') +
    choice('mode', [['', '做团模式'], ...modes], filters.mode, '做团模式') + choice('owner', [['', '计调'], ...state.config.people], filters.owner, '计调') +
    choice('task', [['', '超期事项'], '结算超期', '回款超期'], filters.task, '超期事项') +
    dateRange('执行开始日期范围起', '执行结束日期范围止'),
    secondary('合并确认单','confirmation') + secondary('导出', 'export', 'tours') + primary('新建单团', 'tour-draft'),
    ['全部', ...tourStates], filters.tab || '全部', tourTable(tourRows(), true));

  acts['cancel-tour'] = id => {
    const tour = find('tours', id);
    if (page !== 'project' || !tour || tour.project !== record().id || ['已结算','已取消'].includes(tour.state)) return;
    drawer('取消单团', summary([['单团',safe(tour.name)],['团号',safe(id)],['释放预算',money(model.use(tour))]]) +
      textArea('取消依据','reason','客户已确认取消'), data => {
      if (model.activePayments(state,tour).length || model.recognized(state,tour) || model.invoiced(state,tour)) return '该团已有付款申请、实收或发票，请先核对原单。';
      tour.state='已取消';tour.cancelReason=data.get('reason');log(tour,'取消单团 · '+tour.cancelReason);
      log(record(),'取消单团 '+id+' · '+tour.cancelReason);commit('单团已取消');
    },'确认取消');
  };
  acts.confirmation = () => {
    const rows=selectedTours('', '合并确认');
    if (!rows.length) return;
    const customer=rows[0].customer;
    if(rows.some(t=>t.customer!==customer || t.state==='已取消'))return notify('请勾选同一客户的有效单团');
    const total=model.sum(rows,'revenue');
    const details=rows.map(t=>[t.id,t.name,t.date,t.place,t.guests+' 人',t.revenue==null?'待定':currency.format(t.revenue/100)]);
    const title=rows.some(t=>t.revenue==null)?'已定金额合计':'合计';
    drawer('客户确认单',summary([['客户',safe(customer)],[title,money(total)]])+
      table(['订单号','单团','日期','地点','人数','金额'],details.map(r=>r.map(safe))),()=>{
      const id='QR'+Date.now(),content=[customer,...details.map(r=>r.join('　')),title+' '+currency.format(total/100)].join('\n');
      window.CaesarCenterFiles.pdf({name:'会奖客户确认单',id,notice:today(),effective:today(),status:'待客户确认',summary:customer,content},'会奖客户确认单').catch(()=>notify('文件未生成，请重试'));
      closeDrawer();
    },'下载确认单 PDF');
  };

  function metrics(tour) {
    const result = effectiveResults(tour);
    return table(['指标', '含税', '不含税'], [
      ['应收', money(result.revenue), money(result.netRevenue)],
      ['成本', money(result.cost), money(result.netCost)],
      ['毛利额', money(result.gross), money(result.net)],
      ['毛利率', pct(result.gross, result.revenue), pct(result.net, result.netRevenue)],
    ]);
  }

  function projectMetrics(tours, publicCosts, mode) {
    const result = model.groupResults(tours, publicCosts, mode);
    return [['含税总成本', money(result.cost)], ['不含税总成本', money(result.netCost)],
      ['含税毛利', money(result.gross) + small(pct(result.gross, result.revenue))],
      ['不含税毛利', money(result.net) + small(pct(result.net, result.netRevenue))]];
  }

  function publicCostSection(owner, title, editable) {
    const rows = owner.publicCosts || [];
    const columns = ['成本名称', '供应商／收款方', '发生日期', '含税金额', '税率', '不含税金额', '票据'];
    if (editable) columns.push('操作');
    const body = table(columns, rows.map(row => [safe(row.name) + small(row.note), safe(row.supplier || '—'), safe(row.date),
      money(row.amount), safe(row.rate + '%'), money(model.taxCost(row.amount, row.rate)), safe(row.invoice || '待补'),
      ...(editable ? [button('编辑', 'public-cost-edit', row.id) + button('删除', 'public-cost-delete', row.id)] : [])]),
    { sticky: editable, empty: '暂无公共成本' });
    const totals = rows.length ? '<div class="mi-editor-band"><span>含税合计 ' + money(model.sum(rows)) +
      '</span><span>不含税合计 ' + money(model.costBeforeTax(rows)) + '</span></div>' : '';
    return section(title, body + totals, editable ? secondary('新增公共成本', 'public-cost-edit') : '', 'mi-public-costs');
  }

  const roster = record => table(['人员', '岗位', '负责事项', '操作'], record.people.map((row, i) =>
    [safe(row.name), safe(row.role), safe(row.duty), button('编辑', 'person-edit', String(i))]), { empty: '暂无参与人员' });
  const history = rows => table(['日期', '办理岗位', '记录'], [...rows].reverse().map(row => [safe(row.date), safe(row.role), safe(row.text)]), { empty: '暂无操作记录' });

  function receiptTable(rows) {
    return table(['收款编号', '资金归属', '金额', '到账日', '收款方式', '未认金额', '状态', '操作'], rows.map(row => ({ status: '收款记录', cells: [
      safe(row.id), safe(scopeName(row.scope)), money(row.amount), safe(row.date), safe(row.method),
      row.state === '已到账' ? money(model.receiptBalance(state, row)) : '—', tag(row.state), button('详情', 'receipt-view', row.id),
    ] })), { sticky: true });
  }

  function projectSubprojects(project, subs, selected) {
    return table(['执行项目', '销售负责人', '合同额度', '已使用额度', '可用额度', '下辖单团', '操作'], subs.map(sub => {
      const available = model.remaining(state, sub);
      const navigation = url('subproject', { id: sub.id });
      const active = sub.id === selected?.id;
      const pick = '<button type="button" class="mi-link" data-action="select-project-sub" data-id="' + safe(sub.id) +
        '" aria-pressed="' + active + '" aria-controls="mi-project-tours">' + safe(sub.name) + '</button>';
      return { subproject: sub.id, selected: active, cells: [
        pick + small(sub.id), safe(sub.sales), money(sub.amount), money(sub.amount - available),
        money(available), model.subTours(state, sub.id).length + ' 个团', link('执行项目详情', navigation),
      ] };
    }), { sticky: true, empty: project.state === '草稿' ? '项目立项后可新建执行项目' : '暂无执行项目' });
  }

  function projectTourList(tours, selected) {
    const subId = selected?.id || '';
    const visible = selected ? tours.filter(tour => tour.sub === subId) : tours;
    return '<div id="mi-project-tours" class="mi-project-tours"><div class="mi-section-head">' +
      '<h3 id="mi-project-tours-heading" tabindex="-1" aria-live="polite">' +
      safe(selected ? selected.name + ' · 单团' : '全部单团') + '</h3>' +
      (selected ? actions(secondary('查看全部单团', 'select-project-sub', '')) : '') + '</div>' +
      tourTable(visible, false, 'project', subId) + '</div>';
  }

  acts['select-project-sub'] = id => {
    if (id === params.get('sub')) return;
    if (id) params.set('sub', id);
    else params.delete('sub');
    window.history.replaceState(window.history.state, '', url('project', Object.fromEntries(params)));
    render();
    const active = id ? app.querySelector('[data-action="select-project-sub"][data-id="' + CSS.escape(id) + '"]') :
      app.querySelector('#mi-project-tours-heading');
    active?.focus({ preventScroll: true });
  };

  renderers.project = () => {
    const row = record();
    if (!row) return missing('projects');
    const subs = model.projectSubs(state, row.id);
    const tours = state.tours.filter(tour => tour.project === row.id);
    const publicCosts = [...(row.publicCosts || []), ...subs.flatMap(sub => sub.publicCosts || [])];
    const selected = model.find(subs, params.get('sub'));
    const scopeKey = 'p:' + row.id;
    const received = model.sum(model.receivedFor(state, scopeKey));
    const edit = row.state !== '已结束' ? secondary('编辑', 'project-edit', row.id) : '';
    const flow = row.state === '草稿' ? primary('确认立项', 'project-state', '进行中') :
      row.state === '进行中' ? secondary('结束项目', 'project-state', '已结束') : '';
    return '<div class="mi-page">' + workbar(row.name, url('projects'), edit + flow, row.state) +
      section('合同与项目预算', projectOverview([
        ['项目编号', safe(row.id)], ['客户', safe(row.customer) + small(customerType(row.customer))],
        ['项目分类', safe(row.category)], ['负责人', safe(row.owner)],
        ['合同期限', safe(row.start + ' 至 ' + row.end), 'wide'], ['默认做团模式', safe(row.mode)],
        ['开票税率', safe(row.rate + '%')], ['框架协议', safe(row.contract || '待补') + small(row.file) + small('附件可见 · '+(row.contractAccess||contractRoles[0])), 'full'],
      ], [
        ['项目预算（含税合同总价）', money(row.amount)], ['已分配额度', money(model.sum(subs))], ['剩余可分配', money(model.projectAvailable(state, row))],
        ['已结算应收', money(model.sum(tours.filter(tour => tour.state === '已结算'), 'revenue'))], ...projectMetrics(tours, publicCosts, row.mode),
      ])) +
      section('执行项目与单团', projectSubprojects(row, subs, selected) + projectTourList(tours, selected),
        row.state === '进行中' ? secondary('调整分配', 'budget-move', row.id) + primary('新建执行项目', 'sub-edit', row.id) : '') +
      publicCostSection(row, '项目公共成本', row.state === '进行中') +
      section('收款池', summary([['确认到账', money(received)], ['已认款', money(received - model.poolBalance(state, scopeKey))], ['可用余额', money(model.poolBalance(state, scopeKey))]]) +
        receiptTable(state.receipts.filter(item => item.scope === scopeKey)) + note('评审口径：预收款按项目归集，财务确认到账后可分配到团。'),
        primary('新增收款', 'receipt-edit', scopeKey)) +
      section('项目组人员', roster(row), secondary('添加人员', 'person-edit')) + section('操作记录', history(row.logs)) + '</div>';
  };

  renderers.subproject = () => {
    const sub = record();
    if (!sub) return missing('projects');
    const project = find('projects', sub.project);
    const tours = model.subTours(state, sub.id);
    return '<div class="mi-page">' + workbar(sub.name, url('project', { id: project.id, sub: sub.id }),
      project.state === '进行中' ? secondary('编辑', 'sub-edit', project.id + '/' + sub.id) +
        primary('创建单团', 'tour-draft') : '') +
      section('合同与执行安排', projectOverview([
        ['执行项目编号', safe(sub.id)], ['所属项目', link(project.name, url('project', { id: project.id, sub: sub.id })), 'wide'],
        ['销售负责人', safe(sub.sales)], ['指定计调', safe(sub.runner)],
        ['收款计划', safe((sub.deposit ? sub.deposit + '% 定金' : '—') + (sub.due ? ' · 尾款 ' + sub.due : '')), 'wide'],
        ['单团预算上限', money(sub.limit)], ['子合同／PO', safe(sub.contract || '—') + small(sub.file) + small('附件可见 · '+(sub.contractAccess||contractRoles[0])), 'full'],
      ], [
        ['执行项目预算', money(sub.amount)], ['已建团占用', money(sub.amount - model.remaining(state, sub))],
        ['可用额度', money(model.remaining(state, sub))],
        ['有效团含税应收', money(model.sum(tours.filter(tour => !['草稿','已取消'].includes(tour.state)), 'revenue'))],
        ...projectMetrics(tours, sub.publicCosts || [], project.mode),
      ])) +
      section('单团订单', tourTable(tours, false, sub.id)) +
      publicCostSection(sub, '执行项目公共成本', project.state === '进行中') +
      section('收款与认款', summary([['项目池可用余额', money(model.poolBalance(state, 'p:' + project.id))],
        ['本执行项目已认款', money(tours.reduce((total, tour) => total + model.recognized(state, tour), 0))],
        ['本执行项目待认款', money(tours.filter(tour => tour.requested).reduce((total, tour) => total + model.due(state, tour), 0))]])) +
      section('操作记录', history(sub.logs)) + '</div>';
  };

  function currencyCost(row) {
    return row.currency === 'CNY' || !row.currency ? '' : small(row.currency + ' ' + row.original + ' × ' + row.exchange + ' · ' + (row.exchangeRule || '合同固定值'));
  }

  function costTable(tour) {
    const selectCosts = tour.state !== '草稿';
    return table([...(selectCosts ? ['选择'] : []), '成本项', '供应商／经办', '含税金额', '税率', '不含税金额', '抵扣税额算例', '已付', '发票', '操作'],
      tour.costs.map(row => {
        const eligible = model.reserved(state, tour, row.id) < row.amount;
        const info = safe(row.type) + (model.isExpense(row) ? (row.confirmed ? '' : small('预计成本')) : small('借款 · ¥' + (row.returned / 100 || 0) + ' 已归还'));
        const net = tour.mode === '会奖专票团' ? model.taxCost(row.amount, row.rate) : null;
        const edit = tour.state === '已结算' ? button('变更', 'cost-change', row.id) : button('编辑', 'cost-edit', row.id);
        return [...(selectCosts ? [eligible ? checkbox(row.id, '选择' + row.type) : '—'] : []), info, safe(row.supplier) + small(row.borrower), money(row.amount) + currencyCost(row),
          row.rate == null ? '—' : safe(row.rate + '%'), money(net), money(net == null ? null : row.amount - net),
          money(model.paid(state, tour, row.id)), safe(row.invoice || '待补'),
          edit + (tour.state !== '已结算' && model.reserved(state, tour, row.id) === 0 ? button('删除', 'cost-delete', row.id) : '')];
      }), { sticky: true, empty: '暂无成本明细' });
  }

  function paymentTable(tour) {
    return table(['申请编号', '收款方', '申请金额', '已付金额', '状态', '操作'], state.payments.filter(row => row.tour === tour.id).map(row =>
      [safe(row.id) + small(row.date), safe([...new Set(row.rows.map(line => line.supplier))].join('、')), money(model.sum(row.rows)),
        money(model.sum(row.rows, 'paid')), tag(row.state), button('详情', 'payment-view', row.id)]), { sticky: true });
  }

  function invoiceTable(rows) {
    return table(['申请编号', '开票抬头', '关联单团', '金额', '票种／税率', '状态', '操作'], rows.map(row => ({ status: '开票记录', cells: [
      safe(row.id) + small(row.number || row.date), safe(row.title), row.rows.map(line =>
        link(line.tour, url('tour', { id: line.tour })) + small(currency.format(line.amount / 100))).join(' '),
      money(model.sum(row.rows)), safe(row.type + ' · ' + row.rate + '%'), tag(row.state),
      button('详情', 'invoice-view', row.id) + (row.state === '已开票' ? button('PDF', 'invoice-pdf', row.id) : ''),
    ] })), { sticky: true });
  }

  function settlementPanel(tour) {
    const latest = tour.settlements.at(-1);
    const confirmed = tour.costs.filter(cost => cost.confirmed && model.isExpense(cost));
    const paid = confirmed.reduce((total, item) => total + model.paid(state, tour, item.id), 0);
    const sub = find('subs', tour.sub);
    const waiting = tour.state === '待结算';
    const tools = waiting && tour.revenue<=tour.limit ? primary('确认结算','settle') : tour.state === '已结算' && !tour.requested ? primary('我要收款', 'request-money') : '';
    return section('团期结算', summary([['单团预算', money(tour.limit)], ['结算含税应收', money(latest?.revenue ?? tour.revenue)],
      ['已付款成本', money(paid)], ['已确认未付款成本', money(Math.max(0, model.sum(confirmed) - paid))],
      ['尚待确认成本', money(model.sum(tour.costs.filter(cost => !cost.confirmed && model.isExpense(cost))))],
      [latest ? '结算已释放额度' : '预计可释放额度', sub ? money(Math.max(0, tour.limit - (latest?.revenue ?? tour.revenue))) : '—']]) +
      note((waiting && tour.revenue > tour.limit ? '含税应收超过限额 ' + money(tour.revenue - tour.limit) + '，请先调整。' : '') +
        '业务结算按已确认成本演示，出纳付款可在结算后办理。未付成本及额度释放口径待财务确认。') +
      (latest ? table(['确认日期', '结算应收', '本次成本变动', '说明', '操作'], tour.settlements.map((row, i) => [
        safe(row.date), money(row.revenue), i ? sign(model.sum(row.changes, 'delta')) : '—', safe(row.note), button('查看', 'settlement-view', i),
      ]), { sticky: true }) : ''), tools, 'mi-settlement');
  }

  function billingPanel(tour) {
    const scopeKey = model.scope(tour);
    const receipts = state.receipts.filter(row => row.scope === scopeKey);
    const allocations = state.allocations.filter(row => row.tour === tour.id);
    const invoices = state.invoices.filter(row => row.rows.some(line => line.tour === tour.id));
    const toolbar = secondary('新增收款', 'receipt-edit', scopeKey) +
      ((tour.requested||tour.project&&tour.state!=='草稿') && model.due(state, tour) > 0 ? secondary(tour.project?'预收转实收':'认款', 'recognize', tour.id) : '') +
      (model.availableToInvoice(state, tour) > 0 ? primary('申请开票', 'invoice-edit', tour.id) : '');
    return section('收款与开票', summary([['确认应收', money(tour.revenue)], ['已认款', money(model.recognized(state, tour))],
      ['待认款', money(model.due(state, tour))], [tour.project ? '项目池可用' : '本团可用到账', money(model.poolBalance(state, scopeKey))],
      ['本团已开票', money(model.invoiced(state, tour))], ['可申请开票', money(model.availableToInvoice(state, tour))]]) +
      '<h3 class="mi-subline">到账记录</h3>' + receiptTable(receipts) +
      '<h3 class="mi-subline">本团认款</h3>' + table(['认款批次', '到账来源', '分配金额', '认款日期'], allocations.map(row =>
        [safe(row.batch), button(row.receipt, 'receipt-view', row.receipt), money(row.amount), safe(row.date)]), { empty: '暂无认款记录' }) +
      '<h3 class="mi-subline">开票记录</h3>' + invoiceTable(invoices), toolbar, 'mi-billing');
  }

  function tourOrigin() {
    const source = params.get('from');
    if (source === 'project') return { from: source, viewSub: params.get('viewSub') ?? params.get('sub') ?? '' };
    if (source) return { from: source };
    return {};
  }

  function tourBack(tour) {
    const { from, viewSub } = tourOrigin();
    if (from === 'project') return url('project', { id: params.get('project') || tour.project, ...(viewSub ? { sub: viewSub } : {}) });
    if (find('subs', from)) return url('subproject', { id: from });
    return url('tours');
  }

  renderers.tour = () => {
    const tour = record();
    if (!tour) return missing('tours');
    const project = find('projects', tour.project);
    const sub = find('subs', tour.sub);
    if(tour.state==='已取消')return '<div class="mi-page">'+workbar(tour.name,tourBack(tour),'',tour.state)+
      section('取消记录',summary([['团号',safe(tour.id)],['取消依据',safe(tour.cancelReason)]])+history(tour.logs))+'</div>';
    const step = { 草稿: ['确认建团', '待执行'], 待执行: ['开始执行', '执行中'], 执行中: ['确认完成', '待结算'], 待结算: null }[tour.state];
    const overLimit = tour.state === '待结算' && tour.revenue > tour.limit;
    const controls = (tour.state === '草稿' ? secondary('编辑草稿', 'tour-draft', tour.id) : '') +
      (overLimit ? primary('调整限额', 'limit-edit') : step ? primary(step[0], step[1] === '已结算' ? 'settle' : 'tour-state', step[1]) : '');
    const sections = [['概览', 'overview'], ['执行', 'execution'], ['团期结算', 'settlement'], ['人员与记录', 'people']];
    const rosterControls = secondary('添加人员', 'person-edit');
    const tourInformation = summary([
      ['团号', safe(tour.id)], ['旅游类型',safe(tour.travelType||'境内游')], ['客户名单',safe(tour.guestList||'—').replaceAll('\n','、'),'full'], ['客户', safe(tour.customer) + small(customerType(tour.customer))],
      ['销售／计调', safe(tour.sales + '／' + tour.runner), 'wide'],
      ...(project && sub ? [['所属项目', link(project.name, url('project', { id: project.id, sub: sub.id })), 'wide'],
        ['所属执行项目', link(sub.name, url('subproject', { id: sub.id }))]] : [['团组归属', '直接单团', 'wide']]),
      ['做团模式', safe(tour.mode)], ['含税应收', money(tour.revenue)], ['单团预算', money(tour.limit)],
    ], 'mi-detail-information');
    const overview = '<div class="mi-detail-overview">' + tourInformation +
      '<div class="mi-overview-table"><h3>' + (tour.state === '已结算' ? '按当前业务结算' : '预计毛利') + '</h3>' +
      metrics(tour) + (tour.mode === '旅游团' ? note('旅游团差额计税口径待财务确认。') : '') + '</div></div>';
    return '<div class="mi-page">' + workbar(tour.name, tourBack(tour), controls, tour.state) +
      '<nav class="mi-quick-nav" aria-label="单团工作区">' + sections.map(([label, key]) => button(label, 'section', 'mi-' + key)).join('') + '</nav>' +
      section('订单概览', overview, tour.state === '草稿' ? secondary('补录合同与应收', 'tour-contract') : secondary('调整应收', 'revenue-edit'), 'mi-overview') +
      section('执行安排', summary([
        ['计划日期', safe(tour.date)], ['实际完成', safe(tour.finished || '—')], ['地点', safe(tour.place)], ['人数', safe(tour.guests)],
        ['收款到期日', safe(tour.due || '—')], ['准单资料', safe(tour.document || '待补')],
        ['合同依据', safe(tour.contract || '待补') + small(tour.contractFile) + small('附件可见 · ' + tourAccess(tour)), 'wide'], ['执行安排', safe(tour.execution || '—'), 'full'],
      ], 'mi-detail-information') +
        (overdue(tour).length ? note(safe(overdue(tour).join('、')) + ' · 经办 ' + safe(tour.sales + '、' + tour.runner) + ' · 部门经理 ' + safe(find('projects', tour.project)?.owner || '周岚')) : ''),
        tour.state === '已结算' ? '' : secondary('维护执行', 'execution-edit'), 'mi-execution') +
      '<div class="mi-settlement-area">'+settlementPanel(tour)+
      section('成本明细', costTable(tour), (tour.state === '已结算' ? secondary('新增变更成本', 'cost-change') : primary('新增成本', 'cost-edit')) +
        (tour.state !== '草稿' ? secondary('申请付款', 'payment-edit') : ''), 'mi-costs') +
      section('付款申请', paymentTable(tour), '', 'mi-payment') + billingPanel(tour) + '</div>' +
      section('项目组人员', roster(tour), rosterControls, 'mi-people') + section('操作记录', history(tour.logs)) + '</div>';
  };

  function newTour(project, sub) {
    return { id: '', name: sub ? sub.name + '交流会' : project ? '项目会务活动' : '政务服务专题培训',
      project: project?.id || '', sub: sub?.id || '', customer: project?.customer || '东城区政务服务中心',
      category: project?.category || '公务培训', mode: project?.mode || '会奖专票团', rate: project?.rate ?? 6,
      contract: sub?.contract || project?.contract || '', limit: sub?.limit ?? 0, due: sub?.due || '',
      runner: sub?.runner.split('、')[0] || '李晴', sales: sub?.sales || '王宁',
      date: today(), place: '北京 · 国际会议中心', guests: 40, price: 0, revenue: null, execution: '',
      state: '草稿', finished: '', document: '', costs: [], people: [], logs: [], settlements: [], requested: false };
  }

  acts['tour-draft'] = (id, preset) => {
    const previous = id ? find('tours', id) : null;
    if (id && previous?.state !== '草稿') return;
    const locked = page === 'subproject' ? record() : null;
    const search = page === 'tours' && app.querySelector('[data-search]');
    const selection = preset || (search ? Object.fromEntries(new FormData(search)) : {});
    const availableProjects = state.projects.filter(row => row.state === '进行中' || row.id === previous?.project);
    let project = model.find(availableProjects, locked?.project || (previous ? previous.project : selection.project));
    let sub = model.find(model.projectSubs(state, project?.id), locked?.id || (previous ? previous.sub : selection.sub));
    if (locked && !project) return notify('所属项目已结束，当前执行项目无法新建单团。');
    let affiliation = project || (!previous && selection.affiliation === 'project') ? 'project' : 'direct';
    const row = previous || newTour(project, sub);

    const scopeFields = () => affiliation === 'project' ? select('所属项目', 'project',
      [['', '请选择项目'], ...availableProjects.map(item => [item.id, item.name])], project?.id || '') +
      select('所属执行项目', 'sub', [['', '请选择执行项目'], ...model.projectSubs(state, project?.id).map(item => [item.id, item.name])], sub?.id || '') : '';

    const scope = locked ? note('所属项目 · ' + safe(project.name + ' / ' + locked.name)) :
      formGrid(select('建团归属', 'affiliation', [['direct', '直接单团'], ['project', '项目单团']], affiliation) +
        '<div class="mi-draft-scope" data-tour-draft-scope>' + scopeFields() + '</div>');
    const fields = formGrid(field('单团名称', 'name', row.name) +
      inputList('客户', 'customer', row.customer, state.config.customers.map(item => item.name)) +
      select('项目分类', 'category', state.config.categories, row.category) +
      select('旅游类型', 'travelType', travelTypes, row.travelType || '境内游') +
      textArea('客户名单（每行一人）','guestList',row.guestList || '') +
      field('日期', 'date', row.date, 'date') + field('地点', 'place', row.place) +
      field('人数', 'guests', row.guests, 'number') + select('负责计调', 'runner', state.config.people, row.runner));

    drawer(previous ? '编辑单团草稿' : '新建单团', scope + '<div class="mi-draft-fields">' + fields + '</div>', data => {
      if (affiliation === 'project' && !sub) return '请选择本团所属的执行项目。';
      const defaults = newTour(project, sub);
      const sameScope = project?.id === (previous?.project || undefined) && sub?.id === (previous?.sub || undefined);
      const inherited = sameScope ? {} : { project: defaults.project, sub: defaults.sub, contract: defaults.contract,
        mode: defaults.mode, rate: defaults.rate, limit: defaults.limit, sales: defaults.sales, due: defaults.due };
      const tour = { ...row, ...inherited, travelType:data.get('travelType'), guestList:data.get('guestList').trim(), name: data.get('name').trim() || defaults.name,
        customer: project?.customer || data.get('customer').trim() || defaults.customer, category: data.get('category'),
        date: data.get('date') || row.date, place: data.get('place').trim() || row.place,
        guests: Math.max(0, Math.trunc(Number(data.get('guests')))) || row.guests,
        runner: data.get('runner'), logs: [...row.logs] };
      const nextState = { ...state };
      if (!previous) tour.id = model.nextId(nextState, 'HT');
      log(tour, previous ? '更新建团草稿' : '新建单团草稿', '计调');
      nextState.tours = previous ? state.tours.map(item => item.id === tour.id ? tour : item) : [tour, ...state.tours];
      const hidden = page === 'tours' && !tourRows([tour]).length;
      const message = '草稿 ' + tour.id + (previous ? ' 已更新。' : ' 已保存。') +
        (hidden ? '当前筛选未显示该团，可按团号查询。' : page === 'tour' ? '' : '可从「更多」补录合同与应收和成本。');
      commit(message, '', nextState);
    }, '保存草稿', form => {
      const controls = form.elements;
      controls.customer.readOnly = Boolean(project);
      const wrapper = form.querySelector('[data-tour-draft-scope]');
      if (!wrapper) return;
      form.addEventListener('change', event => {
        const fieldName = event.target.name;
        if (!['affiliation', 'project', 'sub'].includes(fieldName)) return;
        const before = newTour(project, sub);
        affiliation = controls.affiliation.value;
        const chosen = controls.project?.value || '';
        project = affiliation === 'project' ? model.find(availableProjects, chosen) : undefined;
        sub = fieldName === 'sub' ? model.find(model.projectSubs(state, project?.id), controls.sub.value) : undefined;
        const after = newTour(project, sub);
        if (controls.name.value === before.name) controls.name.value = after.name;
        if (project || controls.customer.value === before.customer) controls.customer.value = after.customer;
        controls.customer.readOnly = Boolean(project);
        controls.category.value = after.category;
        controls.runner.value = after.runner;
        wrapper.innerHTML = scopeFields();
        if (fieldName !== 'affiliation') controls[fieldName]?.focus();
      });
    });
  };

  function missing(back, message = '没有找到这条记录') {
    return '<div class="mi-page">' + workbar(message, url(back)) + '</div>';
  }

  renderers.settings = () => '<div class="mi-page">' + workbar('会奖设置', url('projects'), primary('保存设置', 'config-save')) +
    '<form data-config novalidate>' + section('业务选项', formGrid(
      textArea('客户类型（每行一项）', 'customerTypes', state.config.customerTypes.join('\n')) +
      textArea('客户档案（每行填写 客户名称｜客户类型）', 'customers', state.config.customers.map(row => row.name + '｜' + row.type).join('\n')) +
      textArea('项目分类（每行一项）', 'categories', state.config.categories.join('\n')) +
      textArea('成本分类（每行一项）', 'costTypes', state.config.costTypes.join('\n')))) +
    section('财务选项', formGrid(textArea('税率（%，每行一项）', 'taxRates', state.config.taxRates.join('\n')) +
      textArea('开票项目（每行一项）', 'invoiceItems', state.config.invoiceItems.join('\n')) +
      select('汇率取值日', 'exchangeRule', ['出团日', '回团日', '准单日', '合同固定值'], state.config.exchangeRule) +
      field('完成后结算提醒天数', 'settlementDays', state.config.settlementDays, 'number')) +
      note('当前维护用于原型演示。实际税率、汇率来源和审批规则由财务确认。')) + '</form></div>';

  acts['config-save'] = () => {
    if (!fresh()) return notify('本业务已在其他页面更新，请先刷新。');
    const data = new FormData(app.querySelector('[data-config]'));
    for (const key of ['categories', 'customerTypes', 'costTypes', 'invoiceItems', 'taxRates']) {
      const values = [...new Set(data.get(key).split(/\n/).map(value => value.trim()).filter(Boolean))];
      if (values.length) state.config[key] = key === 'taxRates' ? values.map(Number).filter(value => value >= 0 && value <= 100) : values;
    }
    if (!state.config.taxRates.length) state.config.taxRates = [0, 3, 6];
    const customers = data.get('customers').split(/\n/).map(line => {
      const [name, type] = line.split('｜').map(value => value.trim());
      return { name, type };
    }).filter(row => row.name && state.config.customerTypes.includes(row.type));
    if (customers.length) state.config.customers = [...new Map(customers.map(row => [row.name, row])).values()];
    state.config.exchangeRule = data.get('exchangeRule');
    state.config.settlementDays = Math.max(0, Math.round(Number(data.get('settlementDays'))));
    commit('会奖设置已保存');
  };

  function saveProject(project, previous, description) {
    const nextState = { ...state };
    const row = { ...project, logs: [...project.logs] };
    if (row.owner !== previous?.owner) {
      const oldLead = row.people.find(person => person.name === previous?.owner && person.role === '总负责人');
      row.people = row.people.filter(person => person !== oldLead);
      if (!row.people.some(person => person.name === row.owner && person.role === '总负责人')) {
        row.people.unshift({ name: row.owner, role: '总负责人', duty: oldLead?.duty || '合同与项目额度管理' });
      }
    }
    if (!previous) row.id = model.nextId(nextState, 'HJ');
    nextState.projects = previous ? state.projects.map(item => item.id === row.id ? row : item) : [...state.projects, row];
    log(row, description, '项目总负责人');
    const href = !previous && page === 'projects' ? url('project', { id: row.id }) : '';
    commit('项目已保存', href, nextState);
  }

  function projectProfile(row) {
    drawer('编辑项目资料', '<p class="mi-note mi-drawer-context">' + safe(row.id + ' · ' + row.customer) + '</p>' +
      formGrid(field('项目名称', 'name', row.name) + select('总负责人', 'owner', state.config.people, row.owner) +
        field('协议附件', 'file', '', 'file') + accessField(row)) + small(row.file), data => {
      const updated = { ...row, name: data.get('name').trim() || row.name, owner: data.get('owner') || row.owner,
        contractAccess:data.get('contractAccess'), file: fileName(data, 'file', row.file) };
      saveProject(updated, row, '更新项目资料 · ' + updated.name + ' · 负责人 ' + updated.owner);
    });
  }

  acts['project-edit'] = id => {
    const existing = find('projects', id);
    if (id && (!existing || existing.state === '已结束')) return;
    const draftFromList = page === 'projects' && Boolean(existing);
    const draft = existing || { name: '企业年度会议项目', customer: state.config.customers[0].name, category: state.config.categories[0],
      amount: model.cents(150000), mode: modes[0], rate: 6, owner: '周岚', start: today(), end: today().slice(0, 4) + '-12-31',
      contract: state.contracts[0].name, file: '', people: [], logs: [], state: '草稿' };
    const fields = formGrid(field('项目名称', 'name', draft.name) + inputList('签约客户', 'customer', draft.customer, state.config.customers.map(row => row.name)) +
      select('项目分类', 'category', state.config.categories, draft.category) + select('总负责人', 'owner', state.config.people, draft.owner) +
      select('做团模式', 'mode', modes, draft.mode) + select('开票税率（%）', 'rate', state.config.taxRates, draft.rate) +
      field('项目预算 / 合同含税总价（元）', 'total', moneyInput(draft.amount), 'number') + field('合同开始日期', 'start', draft.start, 'date') +
      field('合同结束日期', 'end', draft.end, 'date') + inputList('框架协议／已审合同', 'contract', draft.contract, state.contracts.map(row => row.name)) +
      field('协议附件', 'file', '', 'file') + accessField(draft) + (draftFromList ? '' : select('保存状态', 'state', ['草稿', '进行中'], existing?.state || '进行中')));
    drawer(existing ? '编辑会奖项目' : '新建会奖项目', fields + small(draft.file), data => {
      const total = amount(data, 'total') || draft.amount;
      if (total < model.sum(model.projectSubs(state, id))) return '新合同总价低于已分配额度，请先核对分配。';
      const start = data.get('start') || draft.start;
      const end = data.get('end') || draft.end;
      if (start > end) return '合同结束日期应在开始日期之后。';
      const row = { ...draft, name: data.get('name') || draft.name, customer: data.get('customer') || draft.customer,
        category: data.get('category'), owner: data.get('owner'), mode: data.get('mode'), rate: Number(data.get('rate')), amount: total, start, end,
        contract: data.get('contract') || draft.contract, contractAccess:data.get('contractAccess'), file: fileName(data, 'file', draft.file),
        state: draftFromList || existing?.state === '进行中' ? existing.state : data.get('state') };
      const description = existing ? '项目资料已更新，合同总价 ' + currency.format(existing.amount / 100) + ' → ' + currency.format(row.amount / 100) : '建立项目';
      saveProject(row, existing, description);
      return '';
    });
  };

  acts['project-state'] = next => {
    const project = record();
    const inProgress = state.tours.filter(row => row.project === project.id && !['已结算','草稿','已取消'].includes(row.state)).length;
    const body = next === '已结束' ? '项目结束后暂停新增执行项目与单团，已有关联团仍可办理。' + (inProgress ? '当前有 ' + inProgress + ' 个团尚未结算。' : '') : '立项后可建立执行项目并分配额度。';
    ok(next === '已结束' ? '结束项目' : '确认立项', note(body), () => {
      project.state = next;
      log(project, next, '项目总负责人');
      commit('项目状态已更新');
    });
  };

  acts['sub-edit'] = key => {
    const [projectId, subId] = key.split('/');
    const project = find('projects', projectId);
    const existing = find('subs', subId);
    const spare = model.projectAvailable(state, project, subId);
    const draft = existing || { project: projectId, name: '会务执行组', amount: Math.min(Math.max(0, spare), model.cents(100000)),
      limit: model.cents(35000), sales: '王宁', runner: '李晴、赵敏', contract: '', file: '', deposit: 0, due: '', logs: [] };
    drawer(existing ? '编辑执行项目' : '新建执行项目', formGrid(field('执行项目名称', 'name', draft.name) +
      field('执行项目预算（元）', 'total', moneyInput(draft.amount), 'number') + field('单团预算（元）', 'limit', moneyInput(draft.limit), 'number') +
      select('销售负责人', 'sales', state.config.people, draft.sales) + field('指定计调（多人可用顿号分隔）', 'runner', draft.runner) +
      field('子合同或采购订单', 'contract', draft.contract) + field('合同附件', 'file', '', 'file') + accessField(draft) +
      field('定金比例（%，可选）', 'deposit', draft.deposit, 'number') + field('尾款日期（可选）', 'due', draft.due, 'date')) +
      note('项目本次可分配 ' + money(spare)), data => {
      const total = data.get('total') === '' ? draft.amount : amount(data, 'total');
      const spent = existing ? existing.amount - model.remaining(state, existing) : 0;
      if (project.state !== '进行中' || total > spare || total < spent || total < 0) return '可分配额度不足或新额度低于已使用金额。请由项目总负责人调整。';
      const next = { ...draft, amount: total, name: data.get('name') || draft.name, limit: Math.max(0, amount(data, 'limit')),
        sales: data.get('sales'), runner: data.get('runner') || draft.runner, contract: data.get('contract'), contractAccess:data.get('contractAccess'), file: fileName(data, 'file', draft.file),
        deposit: Math.min(100, Math.max(0, Number(data.get('deposit')))), due: data.get('due') };
      if (existing) Object.assign(existing, next);
      else { next.id = model.nextId(state, 'ZX'); state.subs.push(next); }
      log(existing || next, '保存执行项目合同和额度', '销售负责人');
      log(project, (existing ? '调整 ' : '建立 ') + next.name + '，分配 ' + currency.format(total / 100), '项目总负责人');
      commit('执行项目已保存', url('subproject', { id: (existing || next).id }));
      return '';
    });
  };

  acts['budget-move'] = id => {
    const project = find('projects', id);
    const subs = model.projectSubs(state, id);
    if (subs.length < 2) return notify('至少有两个执行项目时可调整分配。');
    drawer('调整执行项目额度', formGrid(select('调出执行项目', 'from', subs.map(row => [row.id, row.name]), subs[0].id) +
      select('调入执行项目', 'to', subs.map(row => [row.id, row.name]), subs[1].id) + field('调整金额（元）', 'amount', 10000, 'number') +
      textArea('调整原因', 'reason', '按项目执行安排调整')) +
      table(['执行项目', '当前额度', '可调出额度'], subs.map(row => [safe(row.name), money(row.amount), money(model.remaining(state, row))])), data => {
      const source = find('subs', data.get('from'));
      const target = find('subs', data.get('to'));
      const value = amount(data, 'amount');
      if (!source || !target || source === target || value <= 0 || value > model.remaining(state, source)) return '请核对调入、调出执行项目及可调出额度。';
      source.amount -= value;
      target.amount += value;
      log(project, source.name + ' → ' + target.name + ' ' + currency.format(value / 100) + ' · ' + data.get('reason'), '项目总负责人');
      commit('执行项目额度已调整');
      return '';
    }, '确认调整');
  };

  function personEdit(row, index, context = '') {
    const position = index === '' ? -1 : Number(index);
    const person = row.people[position] || { name: '赵敏', role: '资源岗', duty: '现场资源协调' };
    drawer(position < 0 ? '添加参与人员' : '编辑参与人员', context + formGrid(select('人员', 'name', state.config.people, person.name) +
      select('岗位', 'role', ['总负责人', '销售', '主计调', '计调', '资源岗', '助理岗', '酒店专员', '签证专员'], person.role) +
      field('负责事项', 'duty', person.duty)), data => {
      const next = { name: data.get('name'), role: data.get('role'), duty: data.get('duty') || person.duty };
      if (position < 0) row.people.push(next);
      else row.people[position] = next;
      log(row, next.name + ' · ' + next.role + ' · ' + next.duty);
      commit('参与人员已更新');
      return '';
    });
  }
  acts['person-edit'] = index => personEdit(record(), index);

  function tourError(tour) {
    const sub = find('subs', tour.sub);
    const project = find('projects', tour.project);
    if (tour.revenue == null || !tour.contract) return '请先补录本团合同与应收，再确认建团。';
    if (tour.revenue < 0 || tour.limit < 0) return '请核对含税应收和单团限额。';
    if (tour.revenue > tour.limit) return '含税应收超过单团限额，请先调整限额。';
    if (sub && (project?.state !== '进行中' || tour.limit > model.remaining(state, sub, tour.id))) {
      return '执行项目可用额度不足或项目已结束，请核对归属及额度。';
    }
    if (!tour.costs.some(model.isExpense)) return '请先补录本团预计成本，再确认建团。';
    return '';
  }

  function tourState(tour, status, context = '') {
    if (status === '待执行') {
      const error = tourError(tour);
      if (error) {
        notify(error);
        return;
      }
    }
    const labels = { 待执行: '确认建团', 执行中: '开始执行', 待结算: '确认完成' };
    const body = status === '待结算' ? formGrid(field('实际完成日期', 'finished', today(), 'date')) :
      note(status === '待执行' ? '确认后，本团进入待执行。' + (tour.sub ? '占用执行项目额度 ' + money(tour.limit) + '。' : '') : '开始后可继续维护执行资料和成本。');
    ok(labels[status], context + body, data => {
        tour.state = status;
        if (status === '待结算') tour.finished = data.get('finished') || today();
        log(tour, labels[status], '计调');
        commit('单团状态已更新');
      });
  }
  acts['tour-state'] = status => tourState(record(), status);

  function executionEdit(tour, context = '') {
    drawer('维护执行安排', context + formGrid(field('执行日期', 'date', tour.date, 'date') + field('会场或地点', 'place', tour.place) +
      field('人数', 'guests', tour.guests, 'number') + field('准单资料', 'file', '', 'file') + textArea('执行安排', 'execution', tour.execution) +
      field('说明', 'reason', '执行安排调整')) + small(tour.document), data => {
      const before = tour.date + ' · ' + tour.place;
      tour.date = data.get('date') || tour.date;
      tour.place = data.get('place') || tour.place;
      tour.guests = Number(data.get('guests')) || tour.guests;
      tour.execution = data.get('execution');
      tour.document = fileName(data, 'file', tour.document);
      log(tour, before + ' → ' + tour.date + ' · ' + tour.place + ' · ' + data.get('reason'), '计调');
      commit('执行安排已保存');
    });
  }
  acts['execution-edit'] = () => executionEdit(record());

  function tourContract(tour, context = '') {
    if (tour.state !== '草稿') return;
    const sub = find('subs', tour.sub);
    const available = sub ? model.remaining(state, sub, tour.id) : null;
    const basis = tour.contract || state.contracts.find(item => item.customer === tour.customer)?.name || '客户确认单（演示）';
    const defaultRevenue = tour.revenue ?? (sub ? Math.min(tour.limit, model.cents(20000)) : model.cents(20000));
    const defaultLimit = sub ? tour.limit : tour.limit || defaultRevenue;
    drawer('补录合同与应收', context + formGrid(
      inputList('合同依据', 'contract', basis, state.contracts.map(row => row.name)) + tourAttachmentFields(tour) +
      select('做团模式', 'mode', modes, tour.mode) + select('开票税率（%）', 'rate', [...new Set([...state.config.taxRates, tour.rate])], tour.rate) +
      field('单客价（元）', 'price', moneyInput(tour.price || Math.round(defaultRevenue / Math.max(1, tour.guests))), 'number') +
      field('含税应收（元）', 'revenue', moneyInput(defaultRevenue), 'number') +
      field('单团预算（元）', 'limit', moneyInput(defaultLimit), 'number', sub ? 'readonly' : '') +
      select('款票经办', 'sales', state.config.people, tour.sales) + field('回款到期日', 'due', tour.due, 'date')) +
      (sub ? note('执行项目可用额度 ' + money(available)) : ''), data => {
      const revenue = data.get('revenue') === '' ? defaultRevenue : amount(data, 'revenue');
      const limit = sub ? tour.limit : data.get('limit') === '' ? defaultLimit : amount(data, 'limit');
      if (revenue < 0 || limit < 0) return '请核对含税应收和单团限额。';
      Object.assign(tour, tourAttachment(tour, data), { contract: data.get('contract').trim() || basis, mode: data.get('mode'), rate: Number(data.get('rate')),
        price: amount(data, 'price'), revenue, limit, sales: data.get('sales'), due: data.get('due') });
      log(tour, '录入合同与含税应收 ' + currency.format(moneyInput(revenue)), '销售');
      commit('合同与应收已保存');
    });
  }
  acts['tour-contract'] = () => tourContract(record());

  function saveSettlement(tour, text, changes = []) {
    tour.settlements.push({ date: today(), revenue: tour.revenue, costs: structuredClone(tour.costs.filter(row => row.confirmed && model.isExpense(row))), note: text, changes });
    log(tour, text, '计调');
  }

  acts['revenue-edit'] = () => {
    const tour = record();
    drawer('调整含税应收', formGrid(field('当前含税应收（元）', 'old', moneyInput(tour.revenue), 'number', 'readonly') +
      field('最新含税应收（元）', 'next', moneyInput(tour.revenue), 'number') + field('合同依据', 'contract', tour.contract) + tourAttachmentFields(tour) +
      textArea('调整原因', 'reason', '客户确认金额调整')) + note('该团已认款 ' + money(model.recognized(state, tour)) +
        '，已开票 ' + money(model.invoiced(state, tour)) + '。涉及已认或已开差额时请由财务先核对。'), data => {
      const value = data.get('next') === '' ? tour.revenue : amount(data, 'next');
      if (value < Math.max(model.recognized(state, tour), model.invoiced(state, tour))) return '新应收低于已认款或已开票金额，请先办理财务差额。';
      if (value < 0) return '含税应收不能小于零。';
      if (tour.state === '已结算' && tour.sub && value>model.remaining(state,find('subs',tour.sub),tour.id))return '调整后超出执行项目剩余预算，请先在项目调整分配。';
      if (tour.state === '已结算' && value > tour.limit) return '已结算团的调整超过限额，请先调整限额。';
      const prev = tour.revenue;
      const attachment = tourAttachment(tour, data);
      const contract = data.get('contract') || tour.contract;
      const changed = contract !== tour.contract || data.get('contractFile')?.name || attachment.contractAccess !== tourAccess(tour);
      if (prev === value && !changed) return closeDrawer();
      Object.assign(tour, attachment, { contract });
      if (prev === value) {
        log(tour, '调整合同依据或附件可见岗位', '销售');
        return commit('合同资料已更新');
      }
      tour.revenue = value;
      if (tour.state === '已结算') saveSettlement(tour, '应收变更 ' + currency.format((value - prev) / 100) + ' · ' + data.get('reason'));
      log(tour, currency.format(prev / 100) + ' → ' + currency.format(value / 100) + ' · ' + data.get('reason'), '销售');
      commit('本团应收已更新');
    });
  };

  acts['limit-edit'] = () => {
    const tour = record();
    const sub = find('subs', tour.sub);
    const spare = sub ? model.remaining(state, sub, tour.id) : null;
    drawer('调整单团限额', formGrid(field('本团原限额（元）', 'old', moneyInput(tour.limit), 'number', 'readonly') +
      field('本团新限额（元）', 'next', moneyInput(tour.revenue), 'number') + field('合同依据', 'contract', tour.contract) +
      textArea('调整理由', 'note', '按客户确认金额调整')) + (sub ? note('本执行项目可用于该团的额度 ' + money(spare)) : ''), data => {
      const value = amount(data, 'next');
      if ((sub && value > spare) || value < tour.revenue) return '请核对新限额与可用额度、当前应收的关系。';
      tour.limit = value;
      tour.contract = data.get('contract') || tour.contract;
      log(tour, '单团限额已调整为 ' + currency.format(value / 100) + ' · ' + data.get('note'), '销售负责人');
      commit('本团限额已调整');
    });
  };

  function makeCost(data, previous, tour) {
    const curr = data.get('currency');
    const exchange = curr === 'CNY' ? 1 : Number(data.get('exchange')) || 1;
    const source = data.get('gross') === '' ? previous.original || previous.amount / 100 : Number(data.get('gross'));
    const rate = data.get('rate') === '' ? null : Number(data.get('rate'));
    return { ...previous, type: data.get('type'), supplier: data.get('supplier') || previous.supplier, amount: model.cents(source * exchange),
      currency: curr, original: source, exchange, exchangeRule: data.get('exchangeRule'), exchangeDate: data.get('exchangeDate'),
      confirmed: tour.state === '已结算' || data.get('confirmed') === '已确认', invoice: fileName(data, 'invoice', previous.invoice),
      rate: data.get('useTicket') && data.get('ticketRate') !== '' ? Number(data.get('ticketRate')) : rate,
      borrower: data.get('borrower'), loan: data.get('loan'), returned: amount(data, 'returned') };
  }

  function savePublicCost(owner, previous, next) {
    const isProject = !owner.project;
    const collection = isProject ? 'projects' : 'subs';
    const nextState = { ...state };
    const rows = owner.publicCosts || [];
    if (next && !previous) next.id = model.nextId(nextState, 'GF');
    const publicCosts = !previous ? [...rows, next] : next ?
      rows.map(row => row.id === previous.id ? next : row) : rows.filter(row => row.id !== previous.id);
    const updated = { ...owner, publicCosts, logs: [...owner.logs] };
    const action = next ? (previous ? '更新' : '新增') : '删除';
    const detail = next || previous;
    const format = value => currency.format(moneyInput(value));
    const amounts = previous && next ? format(previous.amount) + ' → ' + format(next.amount) : format(detail.amount);
    log(updated, action + '公共成本 · ' + detail.name + ' · ' + amounts, isProject ? '项目总负责人' : '销售负责人');
    nextState[collection] = state[collection].map(row => row.id === owner.id ? updated : row);
    commit(next ? '公共成本已保存' : '公共成本已删除', '', nextState);
  }

  function publicCostEdit(owner, id) {
    const project = owner.project ? find('projects', owner.project) : owner;
    if (project.state !== '进行中') return;
    const previous = model.find(owner.publicCosts || [], id);
    const rates = state.config.taxRates;
    const row = previous || { name: project === owner ? '年度报名系统服务费' : '系列活动主视觉制作费',
      supplier: '华北会务服务中心', date: today(), amount: model.cents(1060), rate: rates.includes(6) ? 6 : rates[0], invoice: '', note: '' };
    drawer(previous ? '编辑公共成本' : '新增公共成本',
      note('成本归属 · ' + safe((project === owner ? '' : project.name + ' / ') + owner.name)) +
      formGrid(field('成本名称', 'name', row.name) + inputList('供应商／收款方', 'supplier', row.supplier, state.config.suppliers) +
        field('发生日期', 'date', row.date, 'date') + field('含税金额（元）', 'gross', moneyInput(row.amount), 'number', 'min="0"') +
        select('成本税率（%）', 'rate', [...new Set([...rates, row.rate])], row.rate) +
        field('票据（可后补）', 'invoice', '', 'file') + textArea('成本说明', 'note', row.note)) +
      small(row.invoice) + '<div class="mi-editor-band"><span>不含税金额 <output data-public-net>' +
        money(model.taxCost(row.amount, row.rate)) + '</output></span></div>', data => {
        const value = data.get('gross') === '' ? row.amount : amount(data, 'gross');
        if (!Number.isSafeInteger(value) || value < 0) return '请输入大于或等于零的含税金额。';
        savePublicCost(owner, previous, { ...row, name: data.get('name').trim() || row.name, supplier: data.get('supplier').trim(),
          date: data.get('date') || row.date, amount: value, rate: Number(data.get('rate')),
          invoice: fileName(data, 'invoice', row.invoice), note: data.get('note').trim() });
      }, '保存', form => {
        form.addEventListener('input', () => {
          const data = new FormData(form);
          const value = data.get('gross') === '' ? row.amount : amount(data, 'gross');
          form.querySelector('[data-public-net]').innerHTML = money(model.taxCost(value, data.get('rate')));
        });
      });
  }
  acts['public-cost-edit'] = id => publicCostEdit(record(), id);

  acts['public-cost-delete'] = id => {
    const owner = record();
    const project = page === 'project' ? owner : find('projects', owner.project);
    const previous = model.find(owner.publicCosts || [], id);
    if (project.state !== '进行中' || !previous) return;
    ok('删除公共成本', note('确认删除「' + safe(previous.name) + '」？成本和毛利将重新计算。'), () => {
      savePublicCost(owner, previous, null);
    }, '确认删除');
  };

  function costEdit(id, changing, tour = record(), context = '') {
    const old = model.find(tour.costs, id);
    if (old && !changing && model.reserved(state, tour, id) > 0) {
      return notify('该成本已有付款申请。可核对原申请，结算后按差额变更。');
    }
    const row = old || { id: '', type: '房费', supplier: state.config.suppliers[0], amount: model.cents(615),
      rate: tour.mode === '会奖专票团' ? 6 : null, currency: 'CNY', exchange: 1, confirmed: tour.state !== '草稿', invoice: '', returned: 0 };
    const rates = state.config.taxRates;
    const fields = formGrid(select('成本分类', 'type', [...new Set([...state.config.costTypes, row.type])], row.type) +
      inputList('供应商／收款方', 'supplier', row.supplier, state.config.suppliers) +
      field(changing ? '最新成本金额（原币・含税）' : '含税金额（原币）', 'gross', row.original ?? moneyInput(row.amount), 'number') +
      select('币种', 'currency', ['CNY', 'USD', 'EUR', 'JPY'], row.currency || 'CNY') + field('取用汇率', 'exchange', row.exchange || 1, 'number') +
      select('汇率取值', 'exchangeRule', ['出团日', '回团日', '准单日', '合同固定值'], row.exchangeRule || state.config.exchangeRule) +
      field('汇率日期', 'exchangeDate', row.exchangeDate || today(), 'date') +
      select('成本税率（%）', 'rate', [['', '按适用口径'], ...new Set([...rates, ...(row.rate == null ? [] : [row.rate])])], row.rate ?? '') +
      select('成本进度', 'confirmed', ['已确认', '预计'], row.confirmed ? '已确认' : '预计') +
      field('成本发票（可后补）', 'invoice', '', 'file') + select('演示识别税率（%）', 'ticketRate', [['', '待识别'], ...rates], '') +
      select('借款／报销经办', 'borrower', [['', '—'], ...state.config.people], row.borrower || '') +
      field('关联备用金记录', 'loan', row.loan || '') + field('已归还（元）', 'returned', moneyInput(row.returned || 0), 'number') +
      textArea('成本说明', 'reason', changing ? '以供应商最终确认金额为准' : ''));
    drawer(changing ? '变更结算成本' : old ? '编辑成本' : '新增成本',
      context + (changing ? summary([['首次确认金额', money(model.find(tour.settlements[0]?.costs || [], id)?.amount)], ['当前有效金额', money(row.amount)]]) : '') +
      fields + '<div class="mi-editor-band"><span>人民币含税成本 <output data-cost-cny>' + money(row.amount) + '</output></span>' +
      (changing ? '<span>本次差额 <output data-cost-delta>—</output></span>' : '') + '</div>' +
      '<label class="mi-note" data-ticket-notice hidden>票面税率与所选税率不同。<input type="checkbox" name="useTicket"> 确认以票为准并重算</label>' + small(row.invoice),
      data => {
        if (data.get('ticketRate') !== '' && data.get('ticketRate') !== data.get('rate') && !data.get('useTicket')) return '请核对票面税率，并确认是否以票为准。';
        const next = makeCost(data, row, tour);
        if (next.amount < 0) return '请输入大于或等于零的含税金额。';
        if (tour.mode === '会奖专票团' && next.rate == null) next.rate = tour.rate;
        if (next.type.includes('备用金')) next.borrower = next.borrower || tour.runner;
        if (!next.id) next.id = model.nextId(state, 'CB');
        if (data.get('useTicket') && !next.invoice) next.invoice = '票面税率已核对（演示）';
        const delta = next.amount - (old?.amount || 0);
        if (old) Object.assign(old, next);
        else tour.costs.push(next);
        if (changing) saveSettlement(tour, data.get('reason') || '已确认成本变更', [{ cost: next.id, name: next.type, previous: next.amount - delta, latest: next.amount, delta }]);
        else log(tour, next.type + ' · ' + currency.format(next.amount / 100) + (data.get('useTicket') ? ' · 按票面税率 ' + next.rate + '% 重算' : ''), '计调');
        commit(changing ? '差额结算已确认' : '成本已保存');
        return '';
      }, changing ? '确认差额结算' : '保存', form => {
        const preview = () => {
          const data = new FormData(form);
          const next = makeCost(data, row, tour);
          form.querySelector('[data-cost-cny]').innerHTML = money(next.amount);
          const delta = form.querySelector('[data-cost-delta]');
          if (delta) delta.innerHTML = sign(next.amount - row.amount);
          form.querySelector('[data-ticket-notice]').hidden = !data.get('ticketRate') || data.get('ticketRate') === data.get('rate');
        };
        form.addEventListener('input', preview);
      });
  }

  acts['cost-edit'] = id => costEdit(id, false);
  acts['cost-change'] = id => costEdit(id, true);
  acts['cost-delete'] = id => {
    const tour = record();
    if (model.reserved(state, tour, id) > 0) return notify('付款申请中的成本不能删除。');
    ok('删除成本', note('确认删除这条成本记录？'), () => {
      tour.costs = tour.costs.filter(c => c.id !== id);
      log(tour, '删除未请款成本', '计调');
      commit('成本已删除');
    }, '确认删除');
  };

  acts.settle = () => {
    const tour = record();
    const confirmed = tour.costs.filter(row => row.confirmed && model.isExpense(row));
    const released = Math.max(0, tour.limit - tour.revenue);
    if (tour.revenue > tour.limit) return acts['limit-edit']();
    const report = model.results(tour, confirmed);
    drawer('确认业务结算', summary([['含税应收', money(report.revenue)], ['已确认成本', money(report.cost)],
      ['预计释放额度', tour.sub ? money(released) : '—'], ['含税毛利', money(report.gross)], ['不含税毛利', money(report.net)]]) +
      note('已确认未付成本按评审口径计入，未确认成本留待补充。') + formGrid(textArea('结算说明', 'note', '本场服务已完成，确认业务结算。')), data => {
      if (tour.state !== '待结算') return '仅已完成的待结算单团可确认。';
      saveSettlement(tour, data.get('note') || '首次业务结算');
      tour.state = '已结算';
      commit('业务结算已确认');
    }, '确认结算');
  };

  acts['settlement-view'] = index => {
    const tour = record();
    const settlement = tour.settlements[Number(index)];
    drawer('结算确认记录', summary([['确认日期', safe(settlement.date)], ['处理说明', safe(settlement.note)], ['含税应收', money(settlement.revenue)]]) +
      (settlement.changes.length ? table(['变更成本', '原有效金额', '最新金额', '本次差额'], settlement.changes.map(row =>
        [safe(row.name), money(row.previous), money(row.latest), sign(row.delta)])) : '') +
      table(['成本', '供应商', '确认含税金额', '税率'], settlement.costs.map(row =>
        [safe(row.type), safe(row.supplier), money(row.amount), row.rate == null ? '—' : row.rate + '%'])));
  };

  acts['request-money'] = () => {
    if (!fresh()) return notify('本业务已在其他页面更新，请先刷新。');
    const tour = record();
    if (tour.requested || tour.state !== '已结算') return;
    tour.requested = true;
    log(tour, '我要收款，待 ' + tour.sales + ' 认款', '计调');
    commit('已进入销售待认款');
  };

  const selectedIds = (root = app) => [...root.querySelectorAll('input[name="selected"]:checked')].map(control => control.value);

  function editPayment(tour, previous) {
    const eligible = tour.costs.filter(row => row.amount > model.reserved(state, tour, row.id));
    if (!eligible.length) return notify('当前没有可申请付款的成本。');
    const selected = previous ? previous.rows.map(row => row.cost) : selectedIds();
    const rows = selected.length ? eligible.filter(row => selected.includes(row.id)) : eligible;
    if (!rows.length) return notify('原申请成本已无可申请金额，请返回付款记录查看。');
    const excluded = selected.length - rows.length;
    const priorNote = previous?.history.at(-1)?.text;
    const priorSummary = previous ? note('原申请 ' + safe(previous.id) + ' · ' + safe(priorNote)) : '';
    const excludedNote = excluded > 0 ? note('有 ' + excluded + ' 条成本已无可申请余额，本次仅提交下表中的成本。') : '';
    drawer(previous ? '补充付款申请' : '申请付款', priorSummary + excludedNote +
      table(['成本项', '收款方', '可申请', '本次付款（元）', '付款方式'], rows.map(row => {
        const available = row.amount - model.reserved(state, tour, row.id);
        const old = previous?.rows.find(line => line.cost === row.id);
        const proposed = old ? Math.min(old.amount, available) : available;
        return [
          safe(row.type), safe(row.supplier), money(available),
          '<input class="mi-inline-input" aria-label="' + safe(row.type + '本次付款') + '" type="number" min="0" step="0.01" name="amt-' + safe(row.id) +
            '" value="' + moneyInput(proposed) + '">',
          choice('method-' + row.id, ['银行转账', '备用金', '公司卡'], old?.method || '银行转账', '付款方式'),
        ];
      })) + formGrid(field('付款凭证附件', 'file', '', 'file') + textArea('申请说明', 'note', previous?.note || '单团供应商付款申请')) +
      note(previous ? '当前付款凭证 ' + safe(previous.files) : '已预置演示凭证，可直接提交。'), data => {
      const lines = rows.map(row => ({ cost: row.id, type: row.type, supplier: row.supplier, amount: amount(data, 'amt-' + row.id),
        method: data.get('method-' + row.id), paid: 0 }));
      if (lines.some(line => line.amount < 0 || line.amount > model.find(rows, line.cost).amount - model.reserved(state, tour, line.cost))) {
        return '某条成本超过可申请金额，请核对已有申请和实付记录。';
      }
      const checked = lines.filter(line => line.amount > 0);
      if (!checked.length) return '请至少填写一笔本次付款金额。';
      const id = previous?.id || model.nextId(state, 'FK');
      const change = previous ? '补充后重提，原申请 ' + currency.format(model.sum(previous.rows) / 100) + '，本次 ' +
        currency.format(model.sum(checked) / 100) : '提交付款申请';
      const application = { id, tour: tour.id, state: '审批中', date: previous?.date || today(),
        applicant: previous?.applicant || tour.runner, rows: checked,
        files: fileName(data, 'file', previous?.files || '演示付款票据.pdf'), note: data.get('note'),
        history: [...(previous?.history || []), { date: today(), role: '计调', text: change }] };
      if (previous) Object.assign(previous, application);
      else state.payments.push(application);
      log(tour, (previous ? '重提付款 ' : '申请付款 ') + id + ' · ' + currency.format(model.sum(checked) / 100), '计调');
      commit(previous ? '原付款申请已重新提交' : '付款申请已提交财务');
    }, previous ? '重新提交审批' : '提交审批');
  }

  acts['payment-edit'] = () => editPayment(record());
  acts['payment-retry'] = id => {
    const previous = find('payments', id);
    if (previous.state === '已退回') editPayment(find('tours', previous.tour), previous);
  };

  acts['payment-view'] = id => {
    const item = find('payments', id);
    const approval = item.state === '审批中';
    const payable = ['待付款', '部分已付'].includes(item.state);
    drawer('付款申请 ' + id, summary([['状态', tag(item.state)], ['申请人', safe(item.applicant)], ['申请金额', money(model.sum(item.rows))],
      ['已付金额', money(model.sum(item.rows, 'paid'))], ['票据', safe(item.files)], ['说明', safe(item.note)]]) +
      '<h3 class="mi-subline">对应成本构成</h3>' + table(['成本项', '收款方', '申请金额', '已付金额', '付款方式'], item.rows.map(row =>
        [safe(row.type), safe(row.supplier), money(row.amount), money(row.paid), safe(row.method)])) +
      '<h3 class="mi-subline">审批与付款记录</h3>' + history(item.history) + '<div class="mi-editor-band">' +
      (approval ? primary('审批通过', 'payment-review', id + '/yes') + secondary('退回', 'payment-review', id + '/no') : '') +
      (item.state === '已退回' ? primary('补充并提交', 'payment-retry', id) : '') +
      (payable ? primary('登记付款', 'payment-pay', id) : '') + '</div>');
  };

  acts['payment-review'] = key => {
    const [id, result] = key.split('/');
    const item = find('payments', id);
    if (item.state !== '审批中') return;
    const passed = result === 'yes';
    drawer(passed ? '付款审批通过' : '退回付款申请', formGrid(textArea('审批意见', 'reason', passed ? '成本构成与票据已核对。' : '请补充成本或发票依据。')),
      data => {
        item.state = passed ? '待付款' : '已退回';
        item.history.push({ date: today(), role: '财务', text: (passed ? '通过 · ' : '退回 · ') + data.get('reason') });
        if (passed) item.history.push({ date: today(), role: '管理审批', text: '按岗位带出审批人，同人后一节点转知会（演示）' });
        log(find('tours', item.tour), id + ' ' + item.state, '财务');
        commit(passed ? '审批通过，等待出纳付款' : '已退回，可在原付款申请补充后提交');
      }, passed ? '确认通过' : '确认退回');
  };

  acts['payment-pay'] = id => {
    const item = find('payments', id);
    const rows = item.rows.filter(row => row.paid < row.amount);
    drawer('登记实际付款', table(['收款方', '成本项', '未付金额', '本次实付（元）'], rows.map(row => [
      safe(row.supplier), safe(row.type), money(row.amount - row.paid),
      '<input class="mi-inline-input" type="number" min="0" step="0.01" name="paid-' + safe(row.cost) + '" aria-label="' + safe(row.type + '本次实付') +
        '" value="' + moneyInput(row.amount - row.paid) + '">',
    ])) + formGrid(select('付款结果', 'result', ['付款成功', '付款失败'], '付款成功') + field('付款日期', 'date', today(), 'date') +
      field('回单附件', 'file', '', 'file') + textArea('付款说明', 'note', '出纳确认付款结果')), data => {
      if (data.get('result') === '付款失败') {
        item.history.push({ date: data.get('date') || today(), role: '出纳', text: '付款失败 · ' + data.get('note') });
        commit('已登记失败，可继续办理未付金额');
        return '';
      }
      const amounts = rows.map(row => amount(data, 'paid-' + row.cost));
      if (amounts.some((value, index) => value < 0 || value > rows[index].amount - rows[index].paid)) return '本次实付金额不能超过对应未付金额。';
      if (!amounts.some(value => value > 0)) return '请至少登记一笔本次实付金额。';
      rows.forEach((row, i) => { row.paid += amounts[i]; });
      item.state = item.rows.every(row => row.amount === row.paid) ? '已付款' : '部分已付';
      item.history.push({ date: data.get('date') || today(), role: '出纳', text: item.state + ' · ' +
        currency.format(amounts.reduce((a, b) => a + b, 0) / 100) + ' · ' + fileName(data, 'file', '演示付款回单') });
      log(find('tours', item.tour), id + ' ' + item.state, '出纳');
      commit('付款回单已登记');
      return '';
    }, '确认付款结果');
  };

  acts['receipt-edit'] = (key, existing) => {
    const scopes = [...state.projects.map(row => ['p:' + row.id, row.name]),
      ...state.tours.filter(row => !row.project).map(row => ['t:' + row.id, row.name + '（直接团）'])];
    const old = typeof existing === 'object' ? existing : null;
    drawer(old ? '补充收款资料' : '新增收款', formGrid(select('资金归属', 'scope', scopes, old?.scope || key) +
      field('到账金额（元）', 'amount', old ? moneyInput(old.amount) : 80000, 'number') +
      field('到账日期', 'date', old?.date || today(), 'date') + select('收款方式', 'method', ['银行转账', '对公汇款', '其他'], old?.method || '银行转账') +
      field('到账回单编号', 'reference', old?.reference || '') + field('到账回单', 'file', '', 'file') +
      select('登记经办', 'operator', state.config.people, old?.operator || '王宁') + textArea('收款说明', 'note', old?.note || '客户支付会奖款项')) +
      note('审批到账后增加所属项目或直接团的可认余额。'), data => {
      const value = amount(data, 'amount');
      if (value <= 0) return '请填写正数到账金额。';
      const ref = data.get('reference') || '';
      if (ref && state.receipts.some(row => row.id !== old?.id && row.reference === ref && row.state !== '已退回')) return '同一到账回单已登记，请查看原收款记录。';
      const row = { id: old?.id || model.nextId(state, 'SK'), scope: data.get('scope'), amount: value,
        date: data.get('date') || today(), method: data.get('method'), file: fileName(data, 'file', old?.file || '演示到账回单.pdf'),
        operator: data.get('operator'), state: '待确认', reference: ref, note: data.get('note'), history: old?.history || [] };
      row.history.push({ date: today(), role: '销售', text: old ? '补充资料并提交' : '登记收款并提交' });
      if (old) Object.assign(old, row);
      else state.receipts.push(row);
      commit('收款已提交财务确认');
    }, '提交确认');
  };

  acts['receipt-view'] = id => {
    const row = find('receipts', id);
    const tours = state.allocations.filter(line => line.receipt === row.id);
    drawer('收款记录 ' + id, summary([['归属', safe(scopeName(row.scope))], ['金额', money(row.amount)], ['到账日期', safe(row.date)],
      ['回单', safe(row.file) + small(row.reference)], ['经办', safe(row.operator)], ['状态', tag(row.state)]]) + note(safe(row.note)) +
      table(['认款批次', '关联单团', '已分配'], tours.map(line => [safe(line.batch), link(line.tour, url('tour', { id: line.tour })), money(line.amount)]),
        { empty: '暂无认款分配' }) + history(row.history || []) + '<div class="mi-editor-band">' +
      (row.state === '待确认' ? primary('确认到账', 'receipt-review', id + '/yes') + secondary('退回', 'receipt-review', id + '/no') : '') +
      (row.state === '已退回' ? primary('补充并提交', 'receipt-retry', id) : '') + '</div>');
  };

  acts['receipt-retry'] = id => { const row = find('receipts', id); acts['receipt-edit'](row.scope, row); };
  acts['receipt-review'] = key => {
    const [id, result] = key.split('/');
    const row = find('receipts', id);
    if (row.state !== '待确认') return;
    const approved = result === 'yes';
    drawer(approved ? '财务确认到账' : '退回收款登记', formGrid(textArea('财务意见', 'note', approved ? '到账回单已核对' : '回单与到账资料需补充')), data => {
      row.state = approved ? '已到账' : '已退回';
      row.history ||= [];
      row.history.push({ date: today(), role: '财务', text: row.state + ' · ' + data.get('note') });
      commit(approved ? '到账已确认，可用于认款' : '收款登记已退回');
    }, approved ? '确认到账' : '确认退回');
  };

  function selectedTours(id, action) {
    const ids = id ? [id] : selectedIds();
    if (!ids.length) { notify('请先选择要' + action + '的单团。'); return []; }
    return ids.map(key => find('tours', key)).filter(Boolean);
  }

  acts.recognize = id => {
    const tours = selectedTours(id, '认款');
    if (!tours.length) return;
    const key = model.scope(tours[0]);
    if (tours.some(tour => model.scope(tour) !== key)) return notify('本次只能认款到同一个项目，直接团按本团办理。');
    const receipts = model.receivedFor(state, key).filter(row => model.receiptBalance(state, row) > 0);
    drawer(tours.length > 1 ? '批量认款' : '单团认款',
      summary([['资金归属', safe(scopeName(key))], ['可用到账余额', money(model.poolBalance(state, key))]]) +
      formGrid(select('到账来源', 'receipt', [['', '按到账先后分配'], ...receipts.map(row => [row.id, row.id + '　' + currency.format(model.receiptBalance(state, row) / 100)])], '')) +
      table(['单团', '未认金额', '本次认款（元）'], tours.map(tour => [safe(tour.name), money(model.due(state, tour)),
        '<input class="mi-inline-input" type="number" min="0" step="0.01" name="amt-' + safe(tour.id) + '" aria-label="' + safe(tour.name + '本次认款') +
        '" value="' + moneyInput(model.due(state, tour)) + '">'])) +
      '<div class="mi-editor-band"><span>本次合计 <output data-assign-total></output></span><span>分配后余额 <output data-assign-left></output></span></div>', data => {
        const lines = tours.map(tour => ({ tour: tour.id, amount: amount(data, 'amt-' + tour.id) })).filter(row => row.amount !== 0);
        const error = model.allocate(state, key, lines, data.get('receipt'));
        if (error) return error;
        for (const row of lines) log(find('tours', row.tour), '认款 ' + currency.format(row.amount / 100), '销售');
        commit('认款已完成');
        return '';
      }, '确认认款', form => {
        const preview = () => {
          const data = new FormData(form);
          const total = tours.reduce((sum, tour) => sum + amount(data, 'amt-' + tour.id), 0);
          const source = find('receipts', data.get('receipt'));
          form.querySelector('[data-assign-total]').innerHTML = money(total);
          form.querySelector('[data-assign-left]').innerHTML = money((source ? model.receiptBalance(state, source) : model.poolBalance(state, key)) - total);
        };
        form.addEventListener('input', preview);
        preview();
      });
  };

  function editInvoice(tours, previous) {
    if (!tours.length) return;
    const first = tours[0];
    if (tours.some(tour => tour.customer !== first.customer || tour.rate !== first.rate || tour.mode !== first.mode)) {
      return notify('所选单团的客户、票种口径或税率不同，请分别申请。');
    }
    if (!tours.some(tour => model.availableToInvoice(state, tour) > 0)) return notify('所选单团的金额已开票或正在开票。');
    const priorNote = previous?.history.at(-1)?.text;
    const priorSummary = previous ? note('原申请 ' + safe(previous.id) + ' · ' + safe(priorNote)) : '';
    const defaultType = first.mode === '会奖专票团' ? '增值税专用发票' : '增值税普通发票';
    const defaultItem = first.category === '公务培训' ? '培训服务费' : '会议服务费';
    drawer(previous ? '补充开票申请' : tours.length > 1 ? '合并开票' : '申请开票', priorSummary +
      formGrid(field('开票抬头', 'title', previous?.title || first.customer) + field('税号（适用时）', 'taxCode', previous?.taxCode) +
        select('发票类型', 'type', ['增值税专用发票', '增值税普通发票'], previous?.type || defaultType) +
        select('开票项目', 'item', [...new Set([...state.config.invoiceItems, ...(previous?.item ? [previous.item] : [])])], previous?.item || defaultItem) +
        field('开票税率（%）', 'rate', first.rate, 'number', 'readonly') + textArea('给财务的备注', 'note', previous?.note || '按已认款金额开票')) +
      table(['单团', '可开金额', '本次开票（元）'], tours.map(tour => {
        const available = model.availableToInvoice(state, tour);
        const old = previous?.rows.find(row => row.tour === tour.id);
        return [safe(tour.name), money(available),
          '<input class="mi-inline-input" type="number" min="0" step="0.01" name="amt-' + safe(tour.id) + '" aria-label="' + safe(tour.name + '本次开票') +
          '" value="' + moneyInput(old ? Math.min(old.amount, available) : available) + '">'];
      })) +
      note('评审口径：对已结算且已认款的金额申请开票，已提交金额在途中占用。'), data => {
        const lines = tours.map(tour => ({ tour: tour.id, amount: amount(data, 'amt-' + tour.id) }));
        if (lines.some((row, index) => row.amount < 0 || row.amount > model.availableToInvoice(state, tours[index]))) return '本次开票不能超过各团可开金额。';
        const checked = lines.filter(row => row.amount > 0);
        if (!checked.length) return '请至少填写一个团的本次开票金额。';
        const event = previous ? '补充后重提，原申请 ' + currency.format(model.sum(previous.rows) / 100) + '，本次 ' +
          currency.format(model.sum(checked) / 100) : '已提交开票审批';
        const invoice = { id: previous?.id || model.nextId(state, 'KP'), rows: checked, title: data.get('title') || first.customer, taxCode: data.get('taxCode'),
          item: data.get('item'), type: data.get('type'), rate: first.rate, note: data.get('note'), date: previous?.date || today(), state: '审批中',
          history: [...(previous?.history || []), { date: today(), role: '销售', text: event }] };
        if (previous) Object.assign(previous, invoice);
        else state.invoices.push(invoice);
        checked.forEach(row => log(find('tours', row.tour), (previous ? '重提开票 ' : '提交开票 ') + invoice.id, '销售'));
        commit(previous ? '原开票申请已重新提交' : '开票申请已提交财务');
        return '';
      }, previous ? '重新提交审批' : '提交开票审批');
  }

  acts['invoice-edit'] = id => editInvoice(selectedTours(id, '开票'));
  acts['invoice-retry'] = id => {
    const previous = find('invoices', id);
    if (previous.state === '已退回') editInvoice(previous.rows.map(row => find('tours', row.tour)).filter(Boolean), previous);
  };

  acts['invoice-view'] = id => {
    const row = find('invoices', id);
    const options = {
      审批中: primary('审批通过', 'invoice-action', id + '/approve') + secondary('退回', 'invoice-action', id + '/return'),
      已退回: primary('补充并提交', 'invoice-retry', id),
      开票中: primary('确认开具结果', 'invoice-action', id + '/issue') + secondary('登记平台失败', 'invoice-action', id + '/fail'),
      开票失败: primary('重试开票', 'invoice-action', id + '/retry'),
      已开票: primary('下载 PDF', 'invoice-pdf', id) + secondary('复制查看地址', 'invoice-share', id),
    };
    drawer('开票记录 ' + id, summary([['抬头', safe(row.title)], ['税号', safe(row.taxCode || '—')], ['开票项目', safe(row.item)], ['票种', safe(row.type)],
      ['票面税率', safe(row.rate + '%')], ['含税金额', money(model.sum(row.rows))], ['状态', tag(row.state)], ['发票号码', safe(row.number || '—')],
      ['平台单号', safe(row.platform || '—')], ['销售备注', safe(row.note)]]) +
      table(['关联单团', '分配金额'], row.rows.map(line => [link(line.tour, url('tour', { id: line.tour })), money(line.amount)])) +
      history(row.history) + '<div class="mi-editor-band">' + (options[row.state] || '') + '</div>');
  };

  acts['invoice-action'] = key => {
    const [id, action] = key.split('/');
    const row = find('invoices', id);
    const transitions = {
      approve: ['审批中', '开票中', '财务审批通过', '发票资料已核对'],
      return: ['审批中', '已退回', '退回开票申请', '请核对开票信息后重新申请'],
      issue: ['开票中', '已开票', '确认开具结果', '演示平台已开具'],
      fail: ['开票中', '开票失败', '登记平台失败', '平台暂未返回开具结果'],
      retry: ['开票失败', '开票中', '重试开票', '针对原申请重查并补发'],
    };
    const [before, after, label, reason] = transitions[action];
    if (row.state !== before) return;
    drawer(label, formGrid(textArea('办理意见', 'note', reason)) +
      (action === 'issue' ? note('保存演示开票结果并提供可下载的演示 PDF。') : ''), data => {
      row.state = after;
      if (action === 'approve') row.platform = 'SIM-' + id;
      if (action === 'issue') row.number = 'DEMO-' + id;
      row.history.push({ date: today(), role: action === 'approve' || action === 'return' ? '财务' : '开票平台（演示）', text: data.get('note') || reason });
      commit('开票记录已更新');
    }, label);
  };

  acts['invoice-pdf'] = async id => {
    const row = find('invoices', id);
    if (row.state !== '已开票') return;
    const content = [
      '演示票据，仅用于原型评审', '发票编号 ' + row.number, '抬头 ' + row.title, '税号 ' + (row.taxCode || '—'),
      '发票类型 ' + row.type, '开票项目 ' + row.item, '税率 ' + row.rate + '%', '含税合计 ' + currency.format(model.sum(row.rows) / 100), '',
      '业务分配', ...row.rows.map(line => line.tour + '  ' + find('tours', line.tour).name + '  ' + currency.format(line.amount / 100)),
    ].join('\n');
    await window.CaesarCenterFiles.pdf({ name: '会奖电子发票（演示）', id, notice: row.date, effective: row.date, status: row.state, summary: row.platform, content }, '凯撒旅游会奖 · 演示发票');
  };

  acts['invoice-share'] = async id => {
    const invoice = find('invoices', id);
    const line = invoice?.rows.find(item => item.tour === current) || invoice?.rows.find(item => find('tours', item.tour));
    if (!line) return;
    const href = new URL(url('tour', { id: line.tour, invoice: id }), location.href).href;
    try {
      await navigator.clipboard.writeText(href);
      notify('已复制本地原型查看地址');
    } catch {
      drawer('本地查看地址', field('地址', 'link', href, 'text', 'readonly'));
    }
  };

  function exportRecords(kind) {
    const unit = value => value == null ? '' : (value / 100).toFixed(2);
    if (kind === 'projects') {
      return { name: '会奖项目', columns: ['项目编号', '项目名称', '签约客户', '分类', '合同含税总价', '已分配', '剩余可分配', '项目状态', '负责人', '项目组成员'],
        rows: projectRows().map(row => [row.id, row.name, row.customer, row.category, unit(row.amount), unit(model.sum(model.projectSubs(state, row.id))),
          unit(model.projectAvailable(state, row)), row.state, row.owner, row.people.map(item => item.name + ' ' + item.duty).join('；')]) };
    }
    return { name: '会奖单团', columns: ['团号', '项目名称', '执行项目', '日期', '地点', '名称', '客户', '含税应收', '不含税应收', '含税成本', '不含税成本',
      '含税毛利额', '不含税毛利额', '含税毛利率', '不含税毛利率', '结算状态', '收款状态', '开票状态', '负责人', '项目组人员', '项目分类'],
      rows: tourRows().map(tour => {
        const metric = effectiveResults(tour);
        const collected = model.recognized(state, tour);
        const opened = model.invoiced(state, tour);
        return [tour.id, find('projects', tour.project)?.name || '', find('subs', tour.sub)?.name || '', tour.date, tour.place, tour.name, tour.customer,
          unit(metric.revenue), unit(metric.netRevenue), unit(metric.cost), unit(metric.netCost), unit(metric.gross), unit(metric.net), pct(metric.gross, metric.revenue),
          pct(metric.net, metric.netRevenue), tour.state === '已结算' ? '已结算' : '未结算', collected ? collected >= tour.revenue ? '已认款' : '部分认款' : '未认款',
          opened ? opened >= tour.revenue ? '已开票' : '部分开票' : '未开票', tour.runner,
          tour.people.map(item => item.name + ' ' + item.role + ' ' + item.duty).join('；'), tour.category];
      }) };
  }

  acts.export = kind => {
    const book = exportRecords(kind);
    drawer('导出' + book.name, '<div class="mi-field-grid">' + book.columns.map((column, index) =>
      '<label><input type="checkbox" name="columns" value="' + index + '" checked> ' + safe(column) + '</label>').join('') + '</div>' +
      note('按当前已查询条件导出，共 ' + book.rows.length + ' 条。'), data => {
        const indexes = data.getAll('columns').map(Number);
        if (!indexes.length) return '请至少选择一个导出字段。';
        const grid = [book.columns, ...book.rows].map(row => indexes.map(index => row[index]));
        window.CaesarCenterFiles.download(book.name + '-' + today() + '.xlsx', [], undefined, grid, book.name).catch(() => notify('文件未生成，请重试。'));
        closeDrawer();
        return '';
      }, '下载 Excel');
  };

  acts.section = id => document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  acts.tab = value => setFilters({ ...filters, tab: value });
  acts['reset-search'] = () => setFilters({ tab: filters.tab });

  function syncSearchScope(form) {
    const controls = form.elements;
    const direct = controls.affiliation.value === 'direct';
    controls.project.disabled = direct;
    if (direct) controls.project.value = '';
    const project = controls.project.value;
    controls.sub.innerHTML = options(subOptions(project), controls.sub.value);
    controls.sub.disabled = !project;
  }

  function render() {
    app.innerHTML = renderers[page]();
    if (page === 'tours') syncSearchScope(app.querySelector('[data-search]'));
  }

  app.addEventListener('click', event => {
    const trigger = event.target.closest('button[data-action]');
    if (!trigger) {
      const row = event.target.closest('[data-project-sub]');
      if (row && !event.target.closest('a,button,input,select')) acts['select-project-sub'](row.dataset.projectSub);
      return;
    }
    const result = acts[trigger.dataset.action]?.(trigger.dataset.id || '');
    if (result instanceof Promise) result.catch(() => notify('操作未完成，请重试。'));
  });
  app.addEventListener('submit', event => {
    if (event.target.matches('[data-search]')) {
      event.preventDefault();
      const next = Object.fromEntries(new FormData(event.target));
      setFilters({ ...next, tab: filters.tab });
    }
  });
  app.addEventListener('change', event => {
    const search = event.target.closest('[data-search]');
    if (search && page === 'tours') syncSearchScope(search);
  });

  if (page === 'projects') document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-project-quick]');
    const project = find('projects', trigger?.dataset.id);
    if (project?.state !== '进行中') return;
    window.CaesarActionMenus?.close(true);
    if (trigger.dataset.projectQuick === 'profile') projectProfile(project);
    if (trigger.dataset.projectQuick === 'cost') publicCostEdit(project);
  });

  if (page === 'tours' || page === 'subproject') document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-tour-quick]');
    const tour = find('tours', trigger?.dataset.id);
    if (!trigger || !tour || tour.state === '已结算') return;
    window.CaesarActionMenus?.close(true);
    const context = '<p class="mi-note mi-drawer-context">' + safe(tour.name + ' · ' + tour.id) + '</p>';
    switch (trigger.dataset.tourQuick) {
      case 'draft': return acts['tour-draft'](tour.id);
      case 'contract': return tourContract(tour, context);
      case 'cost': return costEdit('', false, tour, context);
      case 'execution': return executionEdit(tour, context);
      case 'person': return personEdit(tour, '', context);
      case 'confirm': return tourState(tour, '待执行', context);
    }
  });

  render();
  if (page === 'tour' && record() && params.has('invoice')) {
    const invoice = find('invoices', params.get('invoice'));
    if (invoice?.rows.some(line => line.tour === current)) acts['invoice-view'](invoice.id);
  }
  if ((page === 'tours' || page === 'subproject') && params.has('new')) {
    window.history.replaceState(window.history.state, '', url(page, current ? { id: current } : {}));
    acts['tour-draft']('', Object.fromEntries(params));
  }
  if (page === 'tour' && params.has('edit')) {
    params.delete('edit');
    window.history.replaceState(window.history.state, '', url(page, Object.fromEntries(params)));
    acts['tour-draft'](current);
  }
})();
