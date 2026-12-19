'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const R=require('../shared/air-reconciliation-model'),A=require('../shared/air-supplier-bill-scope');
function period(){
 const db=R.seed(),s=R.get(db,'HFDZ20261017001');
 R.suggest(s,'finance');
 for(const r of R.rows(s).filter(R.pending))R.resolve(s,r.id,{result:R.resolutionOptions(r)[0],reason:'航协调减',ref:'调整原件 AC-01'},'finance');
 return {db,s};
}
const note={result:'差异待查',reason:'核实另列项目',ref:'补充附件 1'};
test('两类差额分别核对，复核通过仍保留应缴差额，原付款依据不被改写',()=>{
 const {s,db}=period();s.dueAmount=93800;
 assert.equal(R.totals(s).delta,-500);assert.equal(R.totals(s).unresolved,0);
 assert.equal(R.periodCheck(s).delta,1300);
 assert.throws(()=>R.submit(s,'finance'),/应缴差额/);
 R.recordPeriod(s,note,'finance');R.submit(s,'finance');R.review(s,true,'本期保留另列费用','supervisor');
 assert.equal(R.paymentSource(db,s,'finance').total,92500);
 assert.equal(R.periodCheck(s).status,'差异保留');assert.equal(s.periodReviews[0].delta,1300);
 assert.throws(()=>R.recordPeriod(s,note,'finance'),/不可改动/);
});
test('更正前后金额留痕，改动数据后原处理依据不自动沿用，审批期间保护账单金额及说明',()=>{
 const {s}=period();s.dueAmount=93000;
 R.recordPeriod(s,{...note,dueAmount:'92500',result:'账单更正'},'finance');
 assert.equal(s.periodRecords[0].before.listed,93000);assert.equal(R.periodCheck(s).delta,0);
 s.dueAmount=92800;assert.ok(R.periodCheck(s).pending);
 R.recordPeriod(s,note,'finance');R.submit(s,'finance');
 s.periodRecords[0].reason='改写';assert.throws(()=>R.review(s,true,'同意','supervisor'),/审批资料/);
 s.periodRecords[0].reason=note.reason;s.dueAmount=92000;
 assert.throws(()=>R.review(s,true,'同意','supervisor'),/审批资料/);
});
test('分批导入与缺失金额不按零核平，零元、负差与交易净额分开',()=>{
 const {s}=period();
 assert.equal(R.periodCheck(s).delta,null);
 s.dueAmount=0;assert.equal(R.periodCheck(s).delta,-92500);
 s.partial=true;assert.equal(R.periodCheck(s).delta,null);
 assert.throws(()=>R.recordPeriod(s,note,'finance'),/补齐/);
 s.partial=false;assert.throws(()=>R.recordPeriod(s,{...note,dueAmount:''},'finance'),/清空/);
});
test('列示与流水相符时仍核对系统期末，补流水或更正后重新判定',()=>{
 const external=[{kind:'充值',amount:10000},{kind:'出票',amount:4000},{kind:'退票',amount:-500},{kind:'退回银行',amount:-2000}];
 const s={...R.get(R.seed(),'HFDZ20261017002'),kind:'平台订单',state:'待核对',history:[],opening:900,statementOpening:1000,statementEnding:5500,external,system:R.copy(external)};
 const c=R.periodCheck(s);assert.equal(c.delta,0);assert.equal(c.systemDelta,100);assert.ok(c.pending);
 R.recordPeriod(s,note,'finance');assert.equal(R.periodCheck(s).pending,false);
 s.system.push({kind:'充值',amount:100});assert.equal(R.periodCheck(s).status,'核对一致');
 s.statementEnding=5600;assert.equal(R.periodCheck(s).pending,true);
 R.recordPeriod(s,{...note,result:'余额更正',statementEnding:'5500'},'finance');
 assert.equal(R.periodCheck(s).status,'核对一致');assert.equal(s.periodRecords[0].before.listed,5600);
 assert.equal(R.totals(s,[]).ticketExternal,3500);
});
const scope=['A','B'].map(id=>({id,date:'2026-12-03',confirmation:'确认'+id}));
const read=rows=>A.parse('采购确认单号,金额\n'+rows,scope,()=>'', '2026-12-01','2026-12-31','按期间汇总');
test('原件合计含重复，确认版本、暂未选择、重复和后补分别统计',()=>{
 const s={id:'S1',state:'confirmed',lines:[{id:'A',amount:8000}],purchaseBill:{originalRows:read('A,8000\nB,2500\n确认B,2500\nOTHER,3000')}};
 const c=A.inspect(s);assert.deepEqual([c.gross,c.included,c.confirmed,c.remaining,c.excluded],[16000,8000,8000,5500,2500]);
 const child={state:'pending',purchaseBill:{sourceStatement:s.id,sourceRow:3}};
 assert.equal(A.inspect(s,[child]).processing,2500);child.state='confirmed';
 const done=A.inspect(s,[child]);assert.equal(done.supplemented,2500);assert.equal(done.remaining,3000);
 assert.equal(done.confirmed,8000);assert.equal(done.pending[0].ref,'OTHER');
 assert.throws(()=>A.supplement(s,{list:()=>[child]},3,'B','核本人原件'),/已办理/);
});
test('同单异额保留争议，空白金额不伪装成零，纠正后的确认额不覆盖原件金额',()=>{
 const originalRows=read('A,8000\nA,9000\nX,\nB,2500');
 const c=A.inspect({state:'confirmed',lines:[{id:'A',amount:7800},{id:'B',amount:2500}],purchaseBill:{originalRows}});
 assert.equal(c.gross,null);assert.equal(c.remaining,null);assert.equal(c.duplicates.length,0);
 assert.equal(c.included,10500);assert.equal(c.confirmed,10300);assert.equal(c.pending.length,2);
 assert.match(c.pending[0].reason,/金额不同/);
});
