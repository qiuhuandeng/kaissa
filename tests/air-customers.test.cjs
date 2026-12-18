'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const F=require('../shared/air-funds-model.js');
const C=require('../shared/air-customers-model.js');
const M=require('../shared/air-orders-model.js');
const H=require('../shared/air-charter-order-model.js');
const Agreements=require('../shared/air-agreements-model.js');
const source={company:F.company,name:'委托客户',unit:'KH01',currency:'CNY',type:'企业',source:'直接委托'};
const terms={terms:'月结',contract:'HF-01',file:'约定.pdf',cycle:'次月10日',basis:'信用核准',limit:5000,used:0,overdue:0,blockOverdue:true,from:'2026-01-01',until:'2099-12-31'};
function approve(c,changes={}){
  const v=C.propose(c,{...terms,...changes});
  C.review(c,v.version,true,'同意');
  return v;
}
function order(c,id='NEW',sale=3200){
  const o={...M.blank(),id,sale,state:'待出票'};
  C.bind(o,c,'2026-12-15');return o;
}
test('企业与分销资料沿用原联系人，渠道月结不转为航服授信',()=>{
  const window={};
  require('node:vm').runInNewContext(fs.readFileSync(path.join(__dirname,'../shared/enterprise-profiles.js'),'utf8'),{window});
  const all=C.archive(window.EnterpriseProfiles);
  assert.equal(all.find(x=>x.name==='华北医疗集团').contact,'王主任');
  const html=fs.readFileSync(path.join(__dirname,'../merchant/channel/distributors.html'),'utf8');
  const peers=all.filter(c=>c.type==='同行');
  const raw=[...html.matchAll(/<tr data-name="([^"]+)" data-type="同行分销商" data-unit="([^"]+)"[^>]*data-contact="([^"]+)" data-phone="([^"]+)"/g)];
  assert.deepEqual(peers.map(c=>[c.name,c.contact,c.phone,c.unit]),raw.map(([,n,k,c,p])=>[n,c,p,k]));
  for(const c of all)assert.equal(c.terms,undefined);
});
test('未购票先登记，单位编号、供票公司及币种相同才复用',()=>{
  const rows=[],c=C.add(rows,source);
  assert.deepEqual(C.summary(F.load(),c).orders,[]);
  assert.equal(C.add(rows,{...source,unit:' kh01 '}),c);
  for(const d of [{unit:'KH02'},{currency:'USD'},{company:'另一公司'}])assert.notEqual(C.add(rows,{...source,...d}).id,c.id);
  assert.equal(rows.length,4);
});
test('未复核、退回、通过不重复生效，待复核不影响旧约定',()=>{
  const c=C.add([],source);
  const first=C.propose(c,terms);
  assert.equal(C.current(c),null);
  assert.throws(()=>C.propose(c,terms),/待复核/);
  C.review(c,first.version,false,'缺附件');
  assert.equal(C.current(c),null);
  assert.throws(()=>C.review(c,first.version,true),/已办理/);
  const now=approve(c);C.propose(c,{...terms,terms:'现结'});
  assert.equal(C.current(c),now);
});
test('月结缺合同或授信依据时可留待补资料，不能作为有效授权',()=>{
  for(const key of ['file','contract','basis','cycle','until']){
    const c=C.add([],source);
    assert.throws(()=>approve(c,{[key]:''}),/月结/);
    assert.equal(C.pending(c).status,'待复核');
  }
});
test('现结旧单、后续月结及再次续约分别保留原条款和签约客户',()=>{
  const list=[],c=C.add(list,source),db=F.load();
  approve(c,{terms:'现结'});
  const old=order(c);
  C.edit(list,c,{name:'更名单位'});
  approve(c,{contract:'HF-02'});
  const next=order(c,'NEXT');
  approve(c,{contract:'HF-03',limit:100});
  db.orders.push(old,next);
  assert.equal(F.credit(db,old).terms,'现结');assert.equal(old.customer,source.name);
  assert.equal(F.credit(db,next).contract,'HF-02');
  assert.equal(F.creditCheck(db,next,'2026-12-15').allowed,true);
  assert.equal(F.creditCheck(db,order(c,'LATER'),'2026-12-15').allowed,false);
  assert.equal(C.summary(db,c).remaining,6400);
  assert.deepEqual(c.aliases,[source.name]);
  F.scope([old,next]);
});
test('到期不自动回退到旧合同，未来合同按生效日切换',()=>{
  const c=C.add([],source);
  approve(c,{terms:'现结'});
  approve(c,{from:'2026-12-16',until:'2026-12-18'});
  assert.equal(C.current(c,'2026-12-15').terms,'现结');
  assert.equal(C.current(c,'2026-12-18').terms,'月结');
  assert.throws(()=>C.bind(M.blank(),c,'2026-12-19'),/到期.*续签/);
});
test('异公司或异币种不可套合同，过期、可用额度和逾期分别给出原因',()=>{
  const c=C.add([],source),db=F.load();
  approve(c,{used:2000,overdue:50,until:'2026-12-15'});
  assert.throws(()=>C.bind({...M.blank(),company:'其他'},c,'2026-12-15'),/公司不符/);
  assert.throws(()=>C.bind({...M.blank(),currency:'USD'},c,'2026-12-15'),/币种不符/);
  const o=order(c);
  assert.deepEqual(F.creditCheck(db,o,'2026-12-16').reasons,['信用授权不在有效期','可用信用额度不足','存在逾期欠款']);
  assert.equal(F.creditCheck(db,o,'2026-12-15').available,3000);
  o.currency='EUR';assert.match(F.creditCheck(db,o).reasons[0],/币种不符/);
});
test('同名购票单位不可合收、共用信用或认领对方原款',()=>{
  const rows=[],a=C.add(rows,source),b=C.add(rows,{...source,unit:'TK-B'}),db=F.load();
  [a,b].forEach(c=>approve(c));
  const x=order(a,'A'),y=order(b,'B'),z=order(a,'C');
  db.orders.push(x,y,z);F.reserveCredit(db,x);
  assert.equal(F.creditCheck(db,y).available,5000);
  assert.equal(F.creditCheck(db,z).available,1800);
  assert.throws(()=>F.scope([x,y]),/同一收款公司/);
  assert.equal(C.summary(db,a).remaining,6400);
  assert.equal(C.summary(db,b).remaining,3200);
  assert.throws(()=>F.createLink(db,[x.id],'2099-12-31','superadmin'),/客户账单/);
  // 同客户另有现结原单，仍须核对付款归属。
  const cash={...x,id:'CASH',clientTerms:{...x.clientTerms,terms:'现结'},terms:'现结'};db.orders.push(cash);
  const link=F.createLink(db,[cash.id],'2099-12-31','superadmin');
  F.payResult(db,link.id,{result:'成功',amount:10,ref:'PAY',lines:[{orderId:cash.id,amount:10}]},'superadmin');
  const r=db.receipts.find(r=>r.collectionId===link.id);
  assert.equal(F.advanceKey(r),F.advanceKey(x));assert.notEqual(F.advanceKey(r),F.advanceKey(y));
  assert.throws(()=>F.claim(db,r.id,{lines:[{orderId:y.id,amount:1}]},'superadmin'),/原款不符/);
});
test('无会员随单留联系人，同名个人分开核对',()=>{
  const db=F.load();
  for(let i=0;i<2;i++){
    const o={...M.blank(),id:'P'+i};C.individual(o);o.personalName='周女士';C.finish(o);
    assert.equal(o.terms,'现结');assert.equal(o.group,'');assert.equal(o.payer,'周女士');db.orders.push(o);
  }
  assert.equal(C.complete([],db).filter(c=>c.name==='周女士').length,2);
});
test('客户未收按原计划汇总，预付及月结分列，草稿不计应收',()=>{
  const db=F.load(),c=C.complete([],db).find(c=>c.name.startsWith('远航商旅'));
  db.orders.push({...db.orders.find(o=>o.id==='HFYSDEMO-MONTH01'),state:'草稿',id:'DRAFT'});
  const s=C.summary(db,c,F.today());
  assert.deepEqual([s.paid,s.remaining,s.overdue],[33000,62000,20000]);
  assert.equal(s.rows.filter(r=>r.category==='月结客户').reduce((n,r)=>n+r.remaining,0),11000);
  assert.equal(C.current(c),null);
});
test('同一同行买票与供票各核一侧，未审或变更后的收款账户不能付款',()=>{
  const db=F.load(),c=C.complete([],db).find(c=>c.supplierId);
  const sources=C.sources(db,{company:c.company,currency:c.currency,source:'第三方票代',supplier:c.name});
  assert.equal(C.summary(db,c).remaining,0);
  assert.deepEqual(sources.map(r=>F.accountReady(db,r)),[true,false]);
  assert.equal(F.sourceBalance(db,sources[0]).paid,5000);
  const acct=F.accountRecords(db).find(a=>a.supplier===c.name);
  F.selectAccount(db,sources[1].id,acct.id,'原账户财务复核','superadmin');
  assert.equal(F.accountReady(db,sources[1]),true);acct.account='已变更';assert.equal(F.accountReady(db,sources[1]),false);
});
test('航司协议续签保留原编号、期限和双方关联',()=>{
  const db=Agreements.seed(),old=db.records[0],end=old.end;
  const next=Agreements.saveRecord(db,Agreements.draft(db,old.id,true));
  assert.equal(next.previous,old.id);assert.equal(old.end,end);
  assert.equal(old.history[0].next,next.id);
});
test('名称相同的新同行不可取用历史分销客户的团队和份额',()=>{
  const o=H.demo('外部客户分销');
  o.customerId='NEW-BUYER';o.originalBuyer='';
  assert.deepEqual(H.availableGroups(o),[]);
  assert.ok(H.quotaOptions(o).every(q=>q.key==='public'));
});
test('团队从外部切回内部，原客户、付款人与条款均清除',()=>{
  const c=C.add([],source);approve(c);
  const o=order(c);C.reset(o);M.teamSource.mode(o,'按团期');
  assert.equal(o.customerType,'内部');assert.equal(o.customerId,undefined);
  assert.equal(o.clientTerms,undefined);assert.equal(o.payer,undefined);
});

test('客户业务先引用单位，按现有联系人、曾用名和合同查到同一单位，换币种沿用资料但另订条件',()=>{
  const rows=[],archives=C.archive({'已有企业':{unit:'QY-001',contact:'客户经理',phone:'1234'}});
  const c=C.add(rows,{...source,...archives[0]});
  C.edit(rows,c,{name:'更名单位',contact:'新联系人'});approve(c);
  const usd=C.add(rows,{...source,unit:c.unit,currency:'USD',contact:'美金联系人'});
  for(const q of ['已有企业','QY-001','新联系人','HF-01','1234']){
    const hits=C.lookup(rows,archives,source,q);
    assert.equal(hits.length,1);assert.equal(hits[0].refSource,'已有客户');
    assert.equal(hits[0].contact,'新联系人');
  }
  assert.equal(C.lookup(rows,archives,usd,'已有企业')[0].contact,'美金联系人');
  assert.equal(C.relation(rows,{...source,unit:' qy-001 '}),c);
  assert.equal(C.relation(rows,{...source,currency:'EUR',unit:c.unit}),undefined);
  assert.equal(C.current(usd),null);
});
test('同名两家不能按名称代选，编号可定位，未购票企业和同行能直接引用',()=>{
  const rows=[],archives=C.archive({'委托客户':{unit:'QY-002',contact:'王主任'}});
  const a=C.add(rows,source);
  assert.equal(C.lookup(rows,archives,source,'委托客户').length,2);
  assert.equal(C.lookup(rows,archives,source,'kh01')[0].id,a.id);
  assert.equal(C.lookup(rows,archives,source,'王主任')[0].refSource,'企业档案');
  assert.equal(C.lookup(rows,archives,source,'FX-001')[0].refSource,'同行分销');
  assert.deepEqual(C.lookup(rows,archives,source,''),[]);
});
test('现结和预付不继承授信数据，书面合同按实际保留，待复核不能用于首单',()=>{
  for(const mode of ['现结','预付']){
    const c=C.add([],source),d={...terms,terms:mode,basis:'本次委托',used:500,overdue:30,exceptionBasis:'例外'};
    const v=C.propose(c,d);
    assert.deepEqual([v.cycle,v.limit,v.used,v.overdue,v.blockOverdue,v.exceptionBasis],['',0,0,0,false,'']);
    assert.equal(d.used,500);assert.throws(()=>order(c),/复核/);
    C.review(c,v.version,true,'已核收款约定');
    const o=order(c);assert.equal(o.terms,mode);assert.equal(o.clientTerms.contract,d.contract);
    assert.equal(F.creditCheck(F.load(),o,'2026-12-15').allowed,false);
  }
});

