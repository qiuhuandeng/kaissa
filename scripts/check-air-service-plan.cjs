'use strict';

// 只核对计划、证据位置和进度。业务结果由各步骤的实际验收记录说明。
const fs = require('node:fs');
const path = require('node:path');
const docs = path.resolve(__dirname, '../docs');
const read = name => fs.readFileSync(path.join(docs, name + '.md'), 'utf8');
const planName = '航服全业务改进方案与执行计划-20261215';
const plan = read(planName);
const history = read('航服87项需求收尾覆盖核对-20261017');
const progress = read('业财报表自动化改造进度');
const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const final = process.argv.includes('--final');

function section(text, name) {
  const parts = text.split('<!-- air-' + name + ':start -->');
  const end = '<!-- air-' + name + ':end -->';
  check(parts.length === 2 && text.split(end).length === 2 && parts[1]?.includes(end),
    '检查区段标记 ' + name);
  return (parts[1] || '').split(end)[0];
}

function checkEvidence(id, evidence) {
  const links = [...evidence.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)];
  check(links.length > 0, id + ' 缺少验收记录链接');
  for (const [, link] of links) {
    const [file, anchor] = link.split('#');
    const target = path.resolve(docs, file);
    if (!target.startsWith(docs + path.sep) || target === path.join(docs, planName + '.md')
        || !file.endsWith('.md') || !fs.statSync(target, { throwIfNoEntry: false })?.isFile()) {
      errors.push(id + ' 需要项目文档内可打开的验收记录 ' + link);
      continue;
    }
    if (!anchor) continue;
    const content = fs.readFileSync(target, 'utf8');
    const headings = [...content.matchAll(/^#+\s+(.+)$/gm)].map(m => m[1]);
    check(content.includes('id="' + anchor + '"') || headings.includes(anchor)
      || (/^L[1-9]\d*$/.test(anchor) && Number(anchor.slice(1)) <= content.split('\n').length),
      id + ' 找不到证据位置 ' + link);
  }
}

function table(name, prefix, expected) {
  const rows = section(plan, name).trim().split(/\r?\n/).slice(2);
  check(rows.length === expected, prefix + ' 应有 ' + expected + ' 项');
  return rows.map((line, index) => {
    const key = prefix + String(index + 1).padStart(2, '0');
    const fields = line.trim().split('|').slice(1, -1).map(s => s.trim());
    const [id, title, detail, refs = '', status, evidence = ''] = fields;
    check(id === key && fields.length === 6 && fields.every(Boolean), key + ' 编号、顺序或内容不完整');
    check(['待实施', '进行中', '待验收', '受阻', '已验收'].includes(status), key + ' 状态无效');
    if (status === '已验收' || (evidence && evidence !== '—')) checkEvidence(key, evidence);
    return { id, title, detail, refs: refs.split(/\s+/), status };
  });
}

const steps = table('steps', '航', 15);
const cases = table('cases', '验', 12);
const ids = steps.map(s => s.id);
const headings = [...plan.matchAll(/^### (航\d{2})\s/gm)].map(m => m[1]);
check(headings.join() === ids.join(), '逐步实施章节与步骤表不一致');
const views = [...plan.matchAll(/^\| (航服业务|结算与对账|航服财务) \| \[([^\]]+)\]/gm)].map(m => m[1] + '/' + m[2]);
const expectedViews = [
  '航服业务/机票订单', '航服业务/团队供票', '航服业务/机位管理', '航服业务/出票核对', '航服业务/退改处理',
  '结算与对账/业务结算', '结算与对账/客户对账', '结算与对账/采购对账', '结算与对账/内部对账',
  '航服财务/收款与退款', '航服财务/付款与预付', '航服财务/银行对账', '航服财务/发票管理', '航服财务/凭证核对'
];
check(views.join() === expectedViews.join() && !/^\| (机位采购|客户往来|票务办理|结算与账单) \|/m.test(plan),
  '核对航服业务五项、结算与对账四项及财务下的航服财务五项');
steps.forEach(({ id, detail }, index) => {
  const deps = (detail || '').split(/\s+/);
  check(index === 0 ? detail === '无' : deps.every(d => ids.slice(0, index).includes(d)),
    id + ' 直接依赖应为前序步骤');
});
for (const c of cases) check(c.refs.every(id => ids.includes(id)), c.id + ' 主责步骤无效');

const original = [...history.matchAll(/^\| ([A-L][0-9.]+) \|/gm)].map(m => m[1]);
const assigned = steps.flatMap(s => s.refs);
check(original.length === 87 && new Set(original).size === 87, '历史 87 项来源不完整');
for (const code of new Set([...assigned, ...original])) {
  check(original.includes(code) && assigned.filter(s => s === code).length === 1,
    code + ' 需要唯一有效的历史主复核步骤');
}

const pending = item => item.status !== '已验收';
const next = steps.find(pending);
const acceptedSteps = steps.filter(s => !pending(s)).length;
const acceptedCases = cases.filter(c => !pending(c)).length;
const pointer = section(progress, 'next');
function checkPointer(label, expected) {
  const lines = pointer.split(/\r?\n/).filter(line => line.startsWith(label));
  check(lines.length === 1 && lines[0].split(/\s+/)[1] === expected, label + ' 应为 ' + expected);
}
checkPointer('当前步骤', next?.id || '已收尾');
checkPointer('唯一下一步', next?.id || '无');
if (final || steps.find(s => s.id === '航15')?.status === '已验收') {
  check(acceptedSteps === 15 && acceptedCases === 12, '收尾需要 15 步及 12 个场景全部验收');
}
console.log(JSON.stringify({
  currentStep: next?.id || '已收尾', title: next?.title, views: views.length,
  historicalItems: original.length, acceptedSteps, acceptedCases, errors
}, null, 2));
if (errors.length) process.exitCode = 1;
