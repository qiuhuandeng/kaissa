(function (global) {
  'use strict';

  const storageKey = 'caesar-independent-mice-v1';
  const sampleVersion = 2;
  const cents = value => Math.round((Number(value) || 0) * 100);
  const sum = (rows, field = 'amount') => rows.reduce((total, row) => total + row[field], 0);
  const date = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format();
  const taxCost = (gross, rate) => Math.round(gross * 100 / (100 + Number(rate)));

  function seed() {
    const hotel = { id: 'C01', type: '房费', supplier: '北京国际会议中心', amount: cents(10600), rate: 6, confirmed: true, invoice: '酒店发票（演示）', currency: 'CNY', exchange: 1 };
    const car = { ...hotel, id: 'C02', type: '车费', supplier: '京华商务车队', amount: cents(5450), rate: 9, invoice: '用车发票（演示）' };
    const lecturer = { ...hotel, id: 'C03', type: '讲师费', supplier: '华北会务服务中心', amount: cents(3000), rate: 0 };
    const agreement = 'HY-2026-001 企业会务年度框架协议';
    const prototype = {
      name: '远山科技新品发布会', project: 'HJ2026001', sub: 'ZX2026001', customer: '远山科技集团', category: '会议服务',
      mode: '会奖专票团', rate: 6, date: '2026-12-02', place: '北京 · 国际会议中心', guests: 60, price: cents(530),
      limit: cents(35000), revenue: cents(31800), contract: agreement, runner: '李晴', sales: '王宁', state: '待结算',
      finished: '2026-12-02', due: '2026-12-08', execution: '会议与接送服务已完成', document: '会议执行准单（演示）',
      people: [{ name: '李晴', role: '主计调', duty: '会议执行及结算' }, { name: '赵敏', role: '资源岗', duty: '车辆及接送协调' }],
      costs: [hotel, car, lecturer], settlements: [], logs: [], requested: false,
    };
    const second = { ...structuredClone(prototype), id: 'HT2026002', name: '远山科技产品体验交流会', date: '2026-12-04', finished: '2026-12-04',
      revenue: cents(20000), limit: cents(25000), state: '已结算', requested: true, costs: [{ ...hotel, amount: cents(8000) }] };
    second.settlements = [{ date: '2026-12-05', revenue: second.revenue, costs: structuredClone(second.costs), note: '首次结算', changes: [] }];
    const direct = { ...structuredClone(prototype), id: 'HT2026003', name: '政务服务专题培训', project: '', sub: '',
      customer: '东城区政务服务中心', category: '公务培训', place: '北京 · 东城培训中心', date: '2026-12-12', finished: '', due: '2026-12-25',
      state: '待执行', guests: 40, price: cents(500), revenue: cents(20000), limit: cents(20000), contract: 'HY-2026-003 政务培训服务协议',
      execution: '会场、用车及课程安排', costs: [{ ...car, amount: cents(5500), rate: 3 }], people: [{ name: '李晴', role: '主计调', duty: '现场执行' }] };
    return {
      sampleVersion,
      serial: 10,
      projects: [
        { id: 'HJ2026001', name: '远山科技年度会务项目', customer: '远山科技集团', category: '会议服务', amount: cents(7000000), mode: '会奖专票团', rate: 6,
          owner: '周岚', start: '2026-01-01', end: '2026-12-31', contract: agreement, file: '远山科技年度会务框架协议.pdf', state: '进行中', people: [{ name: '周岚', role: '总负责人', duty: '框架协议及额度' }], logs: [] },
        { id: 'HJ2026002', name: '华辰集团开门红奖励游', customer: '华辰保险集团', category: '旅游奖励', amount: cents(1200000), mode: '旅游团', rate: 3,
          owner: '陈策', start: '2026-12-01', end: '2027-02-28', contract: 'HY-2026-002 奖励旅游服务协议', file: '华辰保险集团活动协议.pdf', state: '进行中', people: [], logs: [] },
        { id: 'HJ2026003', name: '城市投资推介展', customer: '东城区政务服务中心', category: '旅游展览服务', amount: cents(320000), mode: '会奖专票团', rate: 6,
          owner: '周岚', start: '2027-01-08', end: '2027-02-18', contract: '', file: '', state: '草稿', people: [], logs: [] },
      ],
      subs: [
        { id: 'ZX2026001', project: 'HJ2026001', name: '产品发布', amount: cents(2000000), limit: cents(35000), sales: '王宁', runner: '李晴、赵敏', contract: 'PO-2026-01 产品发布采购订单', file: '', deposit: 30, due: '2026-12-15', logs: [] },
        { id: 'ZX2026002', project: 'HJ2026001', name: '渠道培训', amount: cents(2000000), limit: cents(30000), sales: '陈策', runner: '赵敏', contract: 'PO-2026-02 渠道培训采购订单', file: '', deposit: 0, due: '', logs: [] },
        { id: 'ZX2026003', project: 'HJ2026001', name: '品牌活动与展会', amount: cents(3000000), limit: cents(50000), sales: '王宁', runner: '李晴', contract: '', file: '', deposit: 0, due: '', logs: [] },
        { id: 'ZX2026004', project: 'HJ2026002', name: '华东奖励游', amount: cents(400000), limit: cents(120000), sales: '陈策', runner: '赵敏', contract: 'PO-2026-05 华东奖励游', file: '', deposit: 20, due: '', logs: [] },
      ],
      tours: [{ ...prototype, id: 'HT2026001' }, second, direct,
        { ...structuredClone(direct), id: 'HT2026004', name: '华辰开门红 · 杭州线', project: 'HJ2026002', sub: 'ZX2026004', customer: '华辰保险集团',
          category: '旅游奖励', mode: '旅游团', rate: 3, place: '杭州', revenue: cents(112000), limit: cents(120000), state: '执行中', contract: 'HY-2026-002 奖励旅游服务协议' }],
      receipts: [{ id: 'SK2026001', scope: 'p:HJ2026001', amount: cents(80000), date: '2026-11-28', method: '银行转账', file: '远山科技 11 月转账回单.pdf', state: '已到账', operator: '王宁', note: '' }],
      allocations: [],
      invoices: [],
      payments: [{ id: 'FK2026001', tour: 'HT2026001', state: '部分已付', date: '2026-12-01', applicant: '李晴', note: '财务已审核，车费等待出纳付款。', files: '成本票据（演示）',
        history: [{ date: '2026-12-01', role: '财务', text: '通过，部门经理与总经理同人节点已转知会' }], rows: [
          { cost: 'C01', supplier: hotel.supplier, type: hotel.type, amount: hotel.amount, paid: hotel.amount, method: '银行转账' },
          { cost: 'C02', supplier: car.supplier, type: car.type, amount: car.amount, paid: 0, method: '银行转账' },
          { cost: 'C03', supplier: lecturer.supplier, type: lecturer.type, amount: lecturer.amount, paid: lecturer.amount, method: '银行转账' },
        ] }],
      config: {
        categories: ['会议服务', '旅游奖励', '旅游展览服务', '单项服务', '公务培训', '公务出访'],
        customerTypes: ['政府客户', '企业客户', '个人'],
        customers: [{ name: '远山科技集团', type: '企业客户' }, { name: '华辰保险集团', type: '企业客户' }, { name: '东城区政务服务中心', type: '政府客户' }],
        suppliers: ['北京国际会议中心', '京华商务车队', '华北会务服务中心', '杭州国际会议酒店'],
        people: ['周岚', '王宁', '李晴', '赵敏', '陈策', '刘畅'],
        costTypes: ['房费', '餐费', '车费', '机票', '讲师费', '制作物', '场租', '服务费', '项目备用金', '团组备用金', '报销', '其他'],
        taxRates: [0, 3, 6, 9, 13, 17],
        invoiceItems: ['会议服务费', '旅游服务费', '培训服务费', '展览服务费'],
        exchangeRule: '合同固定值', settlementDays: 5,
      },
      contracts: [
        { name: agreement, customer: '远山科技集团', amount: cents(7000000) },
        { name: 'HY-2026-002 奖励旅游服务协议', customer: '华辰保险集团', amount: cents(1200000) },
        { name: direct.contract, customer: direct.customer, amount: cents(20000) },
      ],
    };
  }

  // Update earlier demo labels without replacing saved amounts, links, or progress.
  function updateSamples(state) {
    if (state.sampleVersion >= sampleVersion) return state;
    const labels = new Map([
      ['北京医学会', '远山科技集团'],
      ['北京医学会年度会议项目', '远山科技年度会务项目'],
      ['HY-2026-001 学术会议年度框架协议', 'HY-2026-001 企业会务年度框架协议'],
      ['北京医学会年度会议框架协议.pdf', '远山科技年度会务框架协议.pdf'],
      ['肿瘤学科', '产品发布'],
      ['慢病学科', '渠道培训'],
      ['其他学科与学术活动', '品牌活动与展会'],
      ['PO-2026-01 肿瘤学科采购订单', 'PO-2026-01 产品发布采购订单'],
      ['PO-2026-02 慢病学科采购订单', 'PO-2026-02 渠道培训采购订单'],
      ['华北肿瘤诊疗交流会', '远山科技新品发布会'],
      ['肿瘤多学科交流会', '远山科技产品体验交流会'],
      ['肿瘤学科交流会', '产品发布交流会'],
      ['慢病学科交流会', '渠道培训交流会'],
      ['其他学科与学术活动交流会', '品牌活动与展会交流会'],
      ['学会 11 月转账回单.pdf', '远山科技 11 月转账回单.pdf'],
    ]);
    const records = [
      [state.projects, ['name', 'customer', 'contract', 'file']],
      [state.subs, ['name', 'contract']],
      [state.tours, ['name', 'customer', 'contract']],
      [state.config?.customers, ['name']],
      [state.contracts, ['name', 'customer']],
      [state.receipts, ['file']],
      [state.invoices, ['title']],
    ];
    for (const [rows, fields] of records) {
      for (const row of rows || []) {
        for (const field of fields) {
          if (labels.has(row[field])) row[field] = labels.get(row[field]);
        }
      }
    }
    state.sampleVersion = sampleVersion;
    return state;
  }

  function load() {
    try {
      const value = global.localStorage.getItem(storageKey);
      if (value) return updateSamples(JSON.parse(value));
    } catch (error) {
      // A browser that blocks storage can still display the current page.
    }
    return seed();
  }

  function save(state) {
    global.localStorage.setItem(storageKey, JSON.stringify(state));
  }

  function nextId(state, prefix) {
    state.serial += 1;
    return prefix + date().slice(0, 4) + String(state.serial).padStart(3, '0');
  }

  const find = (rows, id) => rows.find(row => row.id === id);
  const projectSubs = (state, id) => state.subs.filter(sub => sub.project === id);
  const subTours = (state, id) => state.tours.filter(tour => tour.sub === id);
  const use = tour => ['草稿','已取消'].includes(tour.state) ? 0 : tour.state === '已结算' ? tour.revenue : tour.limit;
  const remaining = (state, sub, excluding = '') => sub.amount -
    subTours(state, sub.id).filter(tour => tour.id !== excluding).reduce((total, tour) => total + use(tour), 0);
  const projectAvailable = (state, project, excluding = '') => project.amount -
    sum(projectSubs(state, project.id).filter(sub => sub.id !== excluding));

  const isExpense = row => !['项目备用金', '团组备用金'].includes(row.type);
  const costBeforeTax = rows => rows.reduce((total, row) => total + taxCost(row.amount, row.rate), 0);

  function results(tour, costs = tour.costs.filter(isExpense), revenue = tour.revenue) {
    const cost = sum(costs);
    const taxable = tour.mode === '会奖专票团';
    const netCost = taxable ? costBeforeTax(costs) : null;
    const netRevenue = taxable && revenue != null ? taxCost(revenue, tour.rate) : null;
    return { revenue, cost, gross: revenue == null ? null : revenue - cost, netRevenue, netCost,
      net: netRevenue == null ? null : netRevenue - netCost };
  }

  function effectiveResults(tour) {
    const latest = tour.settlements.at(-1);
    return latest ? results(tour, latest.costs, latest.revenue) : results(tour);
  }

  function groupResults(tours, publicCosts, mode) {
    const valid = tours.filter(tour => !['草稿','已取消'].includes(tour.state)).map(effectiveResults);
    const revenue = sum(valid, 'revenue');
    const cost = sum(valid, 'cost') + sum(publicCosts);
    const taxable = valid.length ? valid.every(result => result.net != null) :
      publicCosts.length > 0 && mode === '会奖专票团';
    const netRevenue = taxable ? sum(valid, 'netRevenue') : null;
    const netCost = taxable ? sum(valid, 'netCost') + costBeforeTax(publicCosts) : null;
    return { revenue, cost, gross: revenue - cost, netRevenue, netCost, net: taxable ? netRevenue - netCost : null };
  }

  const scope = tour => tour.project ? 'p:' + tour.project : 't:' + tour.id;
  const receivedFor = (state, scopeKey) => state.receipts.filter(row => row.scope === scopeKey && row.state === '已到账');
  const receiptBalance = (state, receipt) => receipt.amount -
    sum(state.allocations.filter(row => row.receipt === receipt.id));
  const poolBalance = (state, scopeKey) => receivedFor(state, scopeKey)
    .reduce((total, receipt) => total + receiptBalance(state, receipt), 0);
  const recognized = (state, tour) => sum(state.allocations.filter(row => row.tour === tour.id));
  const due = (state, tour) => Math.max(0, tour.revenue - recognized(state, tour));
  const invoiceRows = (state, tour, states) => state.invoices.filter(invoice => states.includes(invoice.state))
    .flatMap(invoice => invoice.rows.filter(row => row.tour === tour.id));
  const invoiced = (state, tour) => sum(invoiceRows(state, tour, ['已开票']));
  const availableToInvoice = (state, tour) => Math.max(0, Math.min(tour.revenue, recognized(state, tour)) -
    sum(invoiceRows(state, tour, ['审批中', '开票中', '开票失败', '已开票'])));
  const activePayments = (state, tour) => state.payments.filter(row => row.tour === tour.id && row.state !== '已退回');
  const paymentLines = (state, tour, cost) => activePayments(state, tour)
    .flatMap(row => row.rows.filter(line => line.cost === cost));
  const paid = (state, tour, cost) => sum(paymentLines(state, tour, cost), 'paid');
  const reserved = (state, tour, cost) => sum(paymentLines(state, tour, cost));

  function allocate(state, scopeKey, rows, origin = '') {
    const sources = receivedFor(state, scopeKey)
      .filter(receipt => !origin || receipt.id === origin)
      .sort((left, right) => left.date.localeCompare(right.date));
    const available = sources.map(row => ({ id: row.id, value: receiptBalance(state, row) }));
    if (!rows.length || rows.some(row => !Number.isSafeInteger(row.amount) || row.amount <= 0)) return '请核对本次认款金额';
    if (sum(rows) > sum(available, 'value')) return '到账余额不足，还差 ' + (sum(rows) - sum(available, 'value')) / 100 + ' 元';
    const seen = new Set();
    for (const row of rows) {
      const tour = find(state.tours, row.tour);
      if (!tour || !(tour.requested && tour.state === '已结算' || tour.project && !['草稿','已取消'].includes(tour.state)) || scope(tour) !== scopeKey || seen.has(row.tour) || row.amount > due(state, tour)) {
        return '存在同团重复、超应收或归属不符的认款，请核对';
      }
      seen.add(row.tour);
    }
    const batch = nextId(state, 'RK');
    for (const row of rows) {
      let pending = row.amount;
      for (const source of available) {
        const amount = Math.min(pending, source.value);
        if (amount > 0) {
          state.allocations.push({ batch, receipt: source.id, tour: row.tour, amount, date: date() });
          source.value -= amount;
          pending -= amount;
        }
        if (!pending) break;
      }
    }
    return '';
  }

  global.MiceModel = { seed, load, save, nextId, cents, sum, date, taxCost, find, projectSubs, subTours, use, remaining, projectAvailable,
    results, effectiveResults, groupResults, costBeforeTax, isExpense, scope, receivedFor, receiptBalance, poolBalance,
    recognized, due, invoiced, availableToInvoice, activePayments, paid, reserved, allocate };
})(globalThis);
