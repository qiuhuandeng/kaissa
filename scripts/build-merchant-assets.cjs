// node scripts/build-merchant-assets.cjs [输出目录]
// 在发布副本上处理商户页，原目录和其他端仍可按原路径打开。
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const output = path.resolve(process.argv[2] || path.join(root, 'dist'));
if (fs.existsSync(output) && fs.readdirSync(output).length && !fs.existsSync(path.join(output, '.kaissa-build'))) {
  throw Error('请使用空的构建输出目录');
}
fs.mkdirSync(output, {recursive:true});
fs.writeFileSync(path.join(output, '.kaissa-build'), '');
for (const entry of ['index.html','admin','client','distributor','leader','merchant','operator','sales','shared','supplier']) {
  fs.cpSync(path.join(root, entry), path.join(output, entry), {recursive:true});
}

const read = file => fs.readFileSync(path.join(root, 'shared', file), 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 16);
const assets = new Map();
function emit(file, data) {
  const name = path.posix.join(path.posix.dirname(file), '_v' + digest(data) + '-' + path.posix.basename(file));
  fs.writeFileSync(path.join(output, 'shared', name), data);
  return name;
}
function version(file) {
  if (!assets.has(file)) assets.set(file, emit(file, read(file)));
  return assets.get(file);
}

// 动态加载的文件也使用相同的地址。保留 shared 目录层级，兼容 currentScript 相对路径。
const shell = ['action-menus.js','demo-config.js','cruise-purchase-model.js','cruise-payment-reminders.js','air-orders-excel.js',
  'vendor/jszip-3.10.1.min.js','vendor/pdfjs-5.7.284-text.min.js','vendor/echarts-6.0.0.min.js'];
const manifest = Object.fromEntries(shell.map(file => [file, version(file)]));
const nav = read('nav-merchant.js');
if (!nav.includes('const shellAssets = {};')) throw Error('缺少导航资源表');
assets.set('nav-merchant.js', emit('nav-merchant.js',
  nav.replace('const shellAssets = {};', 'const shellAssets = ' + JSON.stringify(manifest) + ';')));

// 按原 @import 顺序合并模块样式。匹配页面和业务脚本中的实际组件，未知样式默认保留。
const modules = {
  'mice-prototype': /mice-/,
  'contract-workflow': /cw-|contract-workflow/,
  'contract-prepare': /cp-|contract-prepare/,
  'contract-settings': /contract-settings|cs-|ce-|contract-template/,
  'sales-workbench': /sw-app|sw-document/,
  'intercompany-reconciliation': /ic-rec-|intercompany-reconciliation/,
  'supplier-payment-request': /sp-(?:workspace|active|table|line|context)|supplier-payment-request/,
  'product-p0': /changeDrawer|changeQuantityRows|changePreviewText|batchQuoteMessage|p0-/,
  'supplier-finance': /supplier-bills|supplier-finance|sf-|payable-|payment-(?:apply|return|execute)|finance-(?:invoice|payment|prepayment)|(?:bill|invoice|payment)-(?:summary|tab-panels)|work-(?:section|decision-panel|mode-section)|conditional-field/,
  'supplier-reconciliation': /supplier-reconciliation|rec-app|group-cost|settlementWorkTabs|supplierReconciliationPanel/,
  'org-admin-members': /aom-|aow-|org-(?:picker|parent|node)|data-org-panel|org-admin-members/,
  'approval-config': /approval-config|ac-(?:config|zhiyuan|layer|node|condition|rule|editor|branch|flow)/,
  'predeposit-recharge': /charge-view|predeposit|pd-toolbar/,
  'finance-cashflow': /finance-cashflow|finance-balances|cf-page|cf-printing|fr-report/,
  'predeposit-control': /pd-master|pd-toolbar|pd-applications|predeposit/,
  'fund-account-settings': /fund-account|fa-(?:page|table|layer|master|field|requests|grid|head|tabs)/,
  'report-pages': /report-pages|finance-report|report-management|budget-target|channel-report|settlement-report|\/data\//
};
const imports = [];
const core = read('style.css').replace(/@import url\("(?:\.\/)?([\w-]+)\.css(?:\?[^"]*)?"\);/g, (_, name) => {
  imports.push({test:modules[name], css:read(name + '.css')});
  return '';
}).replace(/\/\* C端小程序首页 \*\/[\s\S]*?(?=\/\* 单团项目详情与报价版本抽屉 \*\/)/, '');
if (/@import\b/.test(core)) throw Error('公共样式出现未处理的 @import');
assets.set('style.css', emit('style.css', core));

// 仅合并已核对、连续且顺序完全一致的独立脚本。带属性、依赖 currentScript 的脚本保留原标签。
const groups = [
  ['air-common', 'air-list-ui air-template-model air-orders-model air-business-model'],
  ['air-bills', 'air-customers-model air-bills-model air-bills-ui'],
  ['air-reconciliation-input', 'air-charter-model air-inventory-model air-payables-model air-orders-excel air-documents-model air-import-flow-model air-internal-cost-model'],
  ['air-reconciliation-view', 'air-reconciliation-sources supplier-company-agreements supplier-reconciliation-model air-close-model air-supplier-bill-scope air-supplier-reconciliation supplier-reconciliation air-reconciliation-ui']
].map(([name, list]) => {
  const files = list.split(' ').map(key => key + '.js');
  const scripts = files.map(read);
  if (scripts.some(s => /currentScript/.test(s))) throw Error('脚本需要独立加载 ' + name);
  const match = new RegExp(files.map(file => '<script src="\\.\\./\\.\\./shared/' + file.replace('.', '\\.') +
    '(?:\\?v=[^"]+)?"></script>').join('\\s*'), 'g');
  return {match, script:'<script src="../../shared/' + emit(name + '.js', scripts.join('\n;\n')) + '"></script>'};
});

const sourceTag = /<(?:link|script)\b[^>]*?\b(?:href|src)="((?:\.\.\/)+shared\/)([\w./-]+\.(?:css|js))(?:\?v=[^"]*)?"[^>]*>/g;
let pages = 0;
const combinations = new Map();
for (const name of fs.readdirSync(path.join(root,'merchant'), {recursive:true})) {
  if (!name.endsWith('.html')) continue;
  const file = path.join(output, 'merchant', name);
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('nav-merchant.js')) continue;
  const sources = ['/merchant/' + name.replaceAll('\\','/'), html];
  for (const [, , resource] of html.matchAll(sourceTag)) {
    if (resource.endsWith('.js') && resource !== 'nav-merchant.js' && !resource.startsWith('vendor/')) sources.push(read(resource));
  }
  for (const [, src] of html.matchAll(/<script\b[^>]*\bsrc="([\w./-]+\.js)(?:\?[^"]*)?"/g)) {
    if (!src.includes('shared/') && !src.startsWith('/')) sources.push(fs.readFileSync(path.resolve(path.dirname(file), src), 'utf8'));
  }
  const usage = sources.join('\n');
  const selected = imports.filter(({test}) => !test || test.test(usage));
  const css = selected.map(item => item.css).join('\n');
  if (css && !combinations.has(css)) combinations.set(css, emit('modules.css', css));

  for (const {match, script} of groups) html = html.replace(match, script);
  html = html.replace(sourceTag, (tag, prefix, resource) => {
    if (resource.startsWith('_v')) return tag;
    const link = tag.replace(/((?:\.\.\/)+shared\/)[^"]+"/, prefix + version(resource) + '"');
    if (resource !== 'style.css') return link;
    const before = css ? '<link rel="stylesheet" data-merchant-module href="' + prefix + combinations.get(css) + '">' : '';
    return before + link.replace('<link ', '<link data-merchant-core ');
  });
  fs.writeFileSync(file, html);
  pages++;
}
console.log('商户页面', pages, '共享文件', assets.size, '模块样式组合', combinations.size);
