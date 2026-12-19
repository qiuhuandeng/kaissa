const {test}=require('node:test');
const assert=require('node:assert/strict');
const F=require('../shared/air-import-flow-model'),M=require('../shared/air-orders-model');
const R=require('../shared/air-reconciliation-model'),D=require('../shared/air-documents-model'),Funds=require('../shared/air-funds-model');
const header=[...F.refillHeaders,...F.tradeHeaders];
function row(fields={}){
 const values={乘客姓名:'陈平',出行日期:'2026-07-05',航班号:'CA1234',航司订单号:'CA-01',票号:'9990000000001',订座编号:'AA0001',出票日期:'2026-07-01',
   交易号:'T1',交易类型:'出票',交易日期:'2026-07-01',金额:'4000',账户:'P01',币种:'CNY',航司:'中国国际航空',公司:M.company,...fields};
 return header.map(k=>values[k]??'');
}
test('同次扣款多人多航段只取一笔。金额冲突不合并，充值和退票不能当作回票',()=>{
 const {trades,tickets}=F.splitFile([header,row(),row({票号:'9990000000002'}),row({金额:'4200'}),row({交易号:'T2',交易类型:'充值'}),row({交易号:'T3',交易类型:'退票'})]);
 assert.equal(tickets.length,3);assert.equal(trades.length,4);
 assert.equal(trades[0].ticketRows.length,2);assert.equal(trades[1].amount,'4200');
 const plain=F.splitFile([F.refillHeaders,row().slice(0,F.refillHeaders.length)]);
 assert.equal(plain.trades.length,0);assert.equal(plain.tickets.length,1);
});
test('同一份明细只取当前公司、航司、账户、币种、日期的交易，BSP 不使用平台文件',()=>{
 const {trades,tickets}=F.splitFile([header,row(),row({公司:'另一家公司'}),row({账户:'P10'}),row({币种:'USD'}),row({航司:'其他航司'}),row({交易日期:'2026-08-01'})]);
 assert.equal(tickets.length,5);
 const b=[{mode:'票号回填',id:'HP1',name:'回票.csv',company:M.company,platformTrades:trades}];
 const scope={kind:'平台订单',company:M.company,partner:'中国国际航空',currency:'CNY',account:'P01',from:'2026-07-01',to:'2026-07-31'};
 assert.equal(F.accountRows(b,scope)[0].rows.length,1);
 assert.equal(F.accountRows(b,{...scope,kind:'BSP账单'}).length,0);
 const s={...scope,id:'D1',external:[{...trades[0],amount:4000}]};
 F.rememberTickets(s,trades,'回票.csv');F.rememberTickets(s,trades,'回票.csv');
 assert.equal(s.ticketFiles.length,1);assert.equal(s.ticketFiles[0].rows.length,1);
 assert.equal(F.ticketFiles([s],M.company,'其他订单').length,0);
 assert.equal(F.ticketFiles([s],'其他公司').length,0);
 assert.equal(R.seed().sheets.some(x=>x.ticketFiles),false);
});
test('确认单未复核完整、非票代或已有其他付款依据时不重复归集。核款取原付款分配',()=>{
 const data=M.load();D.ensureExamples(data);
 const docs=D.load(),f=Funds.load(),orders=data.orders.filter(o=>o.id==='HF20261024QR01');
 const c=D.confirmationDraft(orders);c.settlementUse='随结';c.rows[1].verified=false;
 const first=D.confirm(docs,c,orders).record;
 assert.equal(D.supplierEvidence(docs,f,Funds).length,0);
 const repair=D.copy(first);repair.rows[1].verified=true;repair.settlementUse='另行对账';
 const done=D.confirm(docs,repair,orders).record;
 assert.equal(D.settlementUse(done),'凭确认单随结');
 D.syncSources(docs,f);
 const group=f.sources.find(x=>x.confirmationGroup&&x.confirmations.some(l=>l.id===done.id));
 group.confirmations[0].openingPaid=500;
 const lines=D.supplierEvidence(docs,f,Funds);assert.equal(lines.length,1);
 assert.equal(lines[0].payment.available,2260);assert.equal(lines[0].direct,true);
 f.sources.push({company:done.company,orderId:done.rows[0].orderId});
 assert.equal(D.supplierEvidence(docs,f,Funds).length,0);
 assert.equal(D.settlementUse({...done,rows:[{confirmed:true,paymentRoute:'平台扣款核对'}]}),'按原渠道核款');
});
