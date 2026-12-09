const assert = require('node:assert/strict');
require('../merchant/mice/mice-model.js');

const model = globalThis.MiceModel;
const state = model.seed();
const project = state.projects[0];
const sub = state.subs[0];
const first = state.tours[0];
const second = state.tours[1];
const key = model.scope(first);

assert.equal(model.projectAvailable(state, project), 0);
assert.equal(model.remaining(state, sub), model.cents(1945000));
const expected = model.results(first);
assert.deepEqual(expected, {
  revenue: 3180000, cost: 1905000, gross: 1275000, netRevenue: 3000000, netCost: 1800000, net: 1200000,
});
assert.deepEqual(model.results({ ...first, state: '草稿', revenue: null, costs: [] }), {
  revenue: null, cost: 0, gross: null, netRevenue: null, netCost: 0, net: null,
});
first.costs.push({ type: '团组备用金', amount: model.cents(800), rate: 0 });
assert.deepEqual(model.results(first), expected, '借款不计入毛利成本');
assert.equal(model.results(state.tours[3]).net, null, '旅游团须另行确认计税范围');
assert.equal(model.paid(state, first, 'C02'), 0);
assert.equal(model.reserved(state, first, 'C02'), 545000);

const subFee = { amount: model.cents(2120), rate: 6 };
const projectFee = { amount: model.cents(1090), rate: 9 };
const settled = structuredClone(second);
settled.costs[0].amount += model.cents(500);
const tours = [first, settled, { ...first, state: '草稿' }];
assert.deepEqual(model.groupResults(tours, [subFee], project.mode), {
  revenue: 5180000, cost: 2917000, gross: 2263000, netRevenue: 4886792, netCost: 2754717, net: 2132075,
});
assert.deepEqual(model.groupResults(tours, [subFee, projectFee], project.mode), {
  revenue: 5180000, cost: 3026000, gross: 2154000, netRevenue: 4886792, netCost: 2854717, net: 2032075,
});
assert.equal(model.groupResults([], [subFee], project.mode).net, -200000);
assert.equal(model.groupResults([...tours, state.tours[3]], [subFee], project.mode).net, null);

const before = model.remaining(state, sub);
first.state = '已结算';
first.requested = true;
assert.equal(model.remaining(state, sub) - before, 320000);
assert.equal(model.poolBalance(state, key), 8000000);
assert.notEqual(model.allocate(state, key, [
  { tour: first.id, amount: 100 },
  { tour: first.id, amount: 100 },
]), '');
assert.equal(state.allocations.length, 0);
assert.notEqual(model.allocate(state, key, [{ tour: state.tours[2].id, amount: 100 }]), '');
assert.equal(model.allocate(state, key, [
  { tour: first.id, amount: first.revenue },
  { tour: second.id, amount: second.revenue },
]), '');
assert.equal(model.poolBalance(state, key), 2820000);
assert.equal(model.availableToInvoice(state, first), 3180000);

state.invoices.push({ state: '审批中', rows: [{ tour: first.id, amount: 3180000 }] });
assert.equal(model.availableToInvoice(state, first), 0);
state.invoices.at(-1).state = '已退回';
assert.equal(model.availableToInvoice(state, first), 3180000);

const saved = model.seed();
delete saved.sampleVersion;
saved.projects[0].name = '北京医学会年度会议项目';
saved.projects[0].customer = '北京医学会';
saved.subs[0].name = '肿瘤学科';
saved.tours[0].name = '华北肿瘤诊疗交流会';
saved.tours[0].customer = '北京医学会';
saved.tours[1].name = '经办人自定义会议';
saved.tours[0].revenue = 3270000;
saved.tours[0].state = '已结算';
saved.receipts[0].file = '学会 11 月转账回单.pdf';
saved.config.customers[0].name = '北京医学会';
saved.contracts[0].name = 'HY-2026-001 学术会议年度框架协议';
saved.invoices.push({ title: '北京医学会', state: '已开票', rows: [{ tour: first.id, amount: 100000 }] });
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => JSON.stringify(saved) }, configurable: true });
const refreshed = model.load();
assert.equal(refreshed.projects[0].name, '远山科技年度会务项目');
assert.equal(refreshed.config.customers[0].name, '远山科技集团');
assert.equal(refreshed.contracts[0].name, 'HY-2026-001 企业会务年度框架协议');
assert.equal(refreshed.subs[0].name, '产品发布');
assert.equal(refreshed.tours[0].name, '远山科技新品发布会');
assert.equal(refreshed.tours[1].name, '经办人自定义会议');
assert.equal(refreshed.tours[0].revenue, 3270000);
assert.equal(refreshed.tours[0].state, '已结算');
assert.equal(refreshed.receipts[0].file, '远山科技 11 月转账回单.pdf');
assert.equal(refreshed.invoices[0].title, '远山科技集团');
assert.deepEqual(refreshed.allocations, saved.allocations);
assert.equal(refreshed.tours[0].sub, saved.tours[0].sub);
console.log('独立会奖金额、额度、备用金、认款、开票及示例名称更新检查通过');
