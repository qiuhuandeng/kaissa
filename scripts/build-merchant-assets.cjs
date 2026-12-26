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
for (const entry of ['index.html','admin','client','distributor','leader','merchant','operator','sales','shared','supplier','website']) {
  fs.cpSync(path.join(root, entry), path.join(output, entry), {recursive:true});
}

const read = file => fs.readFileSync(path.join(root, 'shared', file), 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex').slice(0, 16);
const assets = new Map();
function emit(file, data) {
  // 航服1独立脚本仍在 /shared/ 下按内容发布，与同名的航服2脚本分别缓存。
  const name = path.posix.join(file.startsWith('air1/') ? '.' : path.posix.dirname(file), '_v' + digest(data) + '-' + path.posix.basename(file));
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
if (!nav.includes('const shellAssets = {};') || !nav.includes('const routeIndex = null;')) throw Error('缺少导航资源表');
// 导航本身的版本最后生成，避免页面与资源清单循环引用。
const navToken = '__KAISSA_SHELL__.js';
assets.set('nav-merchant.js', navToken);
const resourceIds = new Map(), routes = {}, pages = new Map();

// 按原 @import 顺序合并模块样式。匹配页面和业务脚本中的实际组件，未知样式默认保留。
const modules = {
  'website': /caissa-website/,
  'website-admin': /website-admin/,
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
  ['air-supply', 'air-charter-model air-inventory-model air-close-model'],
  ['air-document-data', 'air-documents-model air-import-flow-model air-reconciliation-model'],
  ['air-reconciliation-view', 'air-payables-model air-internal-cost-model air-orders-excel air-reconciliation-sources supplier-company-agreements supplier-reconciliation-model air-supplier-bill-scope air-supplier-reconciliation supplier-reconciliation air-reconciliation-ui'],
  ['air-order-tools', 'air-ticket-entry-model air-ticket-entry-ui air-issuance-ui'],
  ['air-retail', 'air-retail-model air-retail-ui'],
  ['air-client-data', 'air-customers-model supplier-company-view enterprise-profiles'],
  ['air-customer-tools', 'air-agreements-model air-customer-entry'],
  ['air-order-source', 'air-charter-order-model air-source-demand-model'],
  ['air-order-list', 'air-team-order-roster air-orders-ui'],
  ['air-change-funds', 'air-change-funds-model air-change-funds-ui'],
  ['approval-contracts', 'contract-channel contract-workflow-model contract-approval'],
  ['approval-organization', 'approval-org-data approval-org-workflow org-admin-ui approval-org-workflow-ui approval-config-model'],
  ['mice-work-data', 'mice-prototype-model mice-tax-model mice-work-model mice-prototype-data'],
  ['mice-approval-tools', 'mice-tax-ui mice-files mice-agreements mice-tax-summary mice-approval mice-changes'],
  ['cruise-schedule-tools', 'cruise-sales-supply cruise-supply cruise-schedule-addons cruise-batch-supply cruise-roster cruise-room-model cruise-schedule-view'],
  ['mice-overview', 'mice-prototype-model mice-tax-model mice-prototype-data'],
  ['mice-summary', 'mice-business-summary-model mice-business-summary-ui'],
  ['member-marketing-base', 'member-marketing-model member-marketing-catalog'],
  ['member-marketing-pages', 'member-marketing-ui member-marketing-views member-marketing-actions']
].flatMap(([name, list]) => {
  const files = list.split(' ').map(key => key + '.js');
  function group(paths, prefix) {
    const scripts = paths.map(read);
    if (scripts.some(s => /currentScript/.test(s))) throw Error('脚本需要独立加载 ' + name);
    const match = new RegExp(paths.map(file => '<script src="' + (prefix + file).replaceAll('.', '\\.') +
      '(?:\\?v=[^"]+)?"></script>').join('\\s*'), 'g');
    return {match, script:'<script src="' + prefix + emit(name + '.js', scripts.join('\n;\n')) + '"></script>'};
  }
  const versions = [group(files, '../../shared/')];
  if (name.startsWith('air-')) {
    const previous = files.map(file => fs.existsSync(path.join(root, 'shared/air1', file)) ? 'air1/' + file : file);
    versions.push(group(previous, '../../../shared/'));
  }
  return versions;
});

const sourceTag = /<(?:link|script)\b[^>]*?\b(?:href|src)="((?:\.\.\/)+shared\/)([\w./-]+\.(?:css|js))(?:\?v=[^"]*)?"[^>]*>/g;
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
  // 航服列表的相邻样式原本是十余次小文件请求。合并后仍在 shared 下解析相对地址。
  html = html.replace(/(?:<link rel="stylesheet" href="(?:\.\.\/)+shared\/air-[\w-]+\.css(?:\?v=[^"]+)?">\s*){3,}/g, tags => {
    const css = [...tags.matchAll(/shared\/(air-[\w-]+\.css)/g)].map(m=>read(m[1])).join('\n');
    if (/@import\b/.test(css)) return tags;
    return '<link rel="stylesheet" href="' + tags.match(/href="((?:\.\.\/)+shared\/)/)[1] + emit('air-page.css',css) + '">';
  });
  html = html.replace(sourceTag, (tag, prefix, resource) => {
    if (resource.startsWith('_v')) return tag;
    const link = tag.replace(/((?:\.\.\/)+shared\/)[^"]+"/, prefix + version(resource) + '"');
    if (resource !== 'style.css') return link;
    const before = css ? '<link rel="stylesheet" data-merchant-module href="' + prefix + combinations.get(css) + '">' : '';
    return before + link.replace('<link ', '<link data-merchant-core ');
  });
  // 只收录站内静态文件。索引仅供提前下载，实际执行仍以目标 HTML 的顺序和属性为准。
  const ids = new Set();
  for (const tag of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"?]+\.(?:js|css))"[^>]*>/g)) {
    if (tag[1].endsWith(navToken) || tag[0].includes('data-merchant-core')) continue;
    const relative = path.relative(path.join(output,'shared'), path.resolve(path.dirname(file),tag[1])).replaceAll('\\','/');
    if (!/^(?:vendor\/)?_v[0-9a-f]{16}-/.test(relative)) continue;
    if (!resourceIds.has(relative)) resourceIds.set(relative,resourceIds.size);
    ids.add(resourceIds.get(relative));
  }
  routes[name.replaceAll('\\','/')] = [...ids];
  pages.set(file,html);
}
const index = {files:[...resourceIds.keys()],routes};
const shellScript = nav
  .replace('const shellAssets = {};', () => 'const shellAssets = ' + JSON.stringify(manifest) + ';')
  .replace('const routeIndex = null;', () => 'const routeIndex = ' + JSON.stringify(index) + ';');
const navFile = emit('nav-merchant.js',shellScript);
for (const [file,html] of pages) fs.writeFileSync(file,html.replaceAll(navToken,navFile));
console.log('商户页面', pages.size, '共享文件', assets.size, '模块样式组合', combinations.size);
