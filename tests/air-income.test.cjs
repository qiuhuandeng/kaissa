const test=require('node:test'),assert=require('node:assert/strict'),F=require('../shared/air-funds-model.js');
const incoming=(db,data={})=>F.register(db,{company:F.company,currency:'CNY',customer:'',payer:'演示付款人',amount:3200,date:F.today(),ref:'BANK-NEW',proof:'到账回单',accountId:'AF-CNY-01',summary:'机票票款',...data},'superadmin');
const collection=(db,ids=[db.orders[0].id],method='公账转账')=>F.createLink(db,ids,new Date(Date.now()+86400000).toISOString(),'superadmin',{method,accountId:'AF-CNY-01',lines:ids.map(orderId=>({orderId,amount:1000}))});
test('未知客户可先登记，原银行账户与摘要保留，重复流水不重复入账',()=>{const d=F.seed(),r=incoming(d);assert.equal(F.receiptStatus(d,r),'待确认客户');assert.equal(r.collectionAccount.id,'AF-CNY-01');assert.equal(r.summary,'机票票款');assert.throws(()=>incoming(d),/重复/);});
test('确认未知客户并保留预收，不增加订单实收',()=>{const d=F.seed(),r=incoming(d);F.handleReceipt(d,r.id,{customer:d.orders[0].customer,mode:'保留客户预收'},'superadmin');assert.equal(F.receiptStatus(d,F.get(d,'receipts',r.id)),'预收待用');assert.equal(F.received(d,d.orders[0]),0);assert.equal(d.receipts.length,3);});
test('一个原型动作完成客户确认及部分认款，余款仍在原流水',()=>{const d=F.seed(),r=incoming(d),o=d.orders[0];F.handleReceipt(d,r.id,{customer:o.customer,mode:'认领订单',thirdProof:'委托付款',lines:[{orderId:o.id,amount:2000}]},'superadmin');assert.equal(F.received(d,d.orders[0]),2000);assert.equal(F.receiptAvailable(d,F.get(d,'receipts',r.id)),1200);assert.equal(F.receiptStatus(d,F.get(d,'receipts',r.id)),'部分认领');assert.equal(d.claims[0].state,'已确认');});
test('错误分配不先改客户或生成半笔认款',()=>{const d=F.seed(),r=incoming(d),before=JSON.stringify(d);assert.throws(()=>F.handleReceipt(d,r.id,{customer:d.orders[0].customer,mode:'认领订单',thirdProof:'核对',lines:[{orderId:d.orders[0].id,amount:4000}]},'superadmin'),/余额/);assert.equal(JSON.stringify(d),before);});
test('公账申请登记到账不计为认款，确认分配后才更新原申请',()=>{const d=F.seed(),p=collection(d),r=incoming(d,{customer:p.customer,payer:p.customer,amount:1000,collectionId:p.id});assert.equal(p.received,0);F.handleReceipt(d,r.id,{customer:p.customer,mode:'认领订单',lines:[{orderId:d.orders[0].id,amount:1000}]},'superadmin');const saved=F.get(d,'links',p.id);assert.equal(saved.received,1000);assert.equal(saved.state,'已收齐');assert.equal(F.collectionReceipts(d,saved).length,1);});
test('来款认领时可明确关联公账申请，账户不符不得关联',()=>{const d=F.seed(),p=collection(d),r=incoming(d,{customer:p.customer,payer:p.customer,amount:1000,accountId:'AF-CNY-02'});assert.throws(()=>F.handleReceipt(d,r.id,{customer:p.customer,collectionId:p.id,mode:'认领订单',lines:[{orderId:d.orders[0].id,amount:1000}]},'superadmin'),/银行账户/);assert.equal(d.claims.length,0);});
test('每单申请1000时，到账2000不能全部分给第一单',()=>{const d=F.seed(),p=collection(d,d.orders.slice(0,2).map(o=>o.id),'支付链接');assert.throws(()=>F.payResult(d,p.id,{result:'成功',amount:2000,ref:'BAD',lines:[{orderId:d.orders[0].id,amount:2000}]},'superadmin'),/该订单剩余/);assert.equal(d.receipts.length,2);F.payResult(d,p.id,{result:'成功',amount:1500,ref:'OK',lines:[{orderId:d.orders[0].id,amount:1000},{orderId:d.orders[1].id,amount:500}]},'superadmin');assert.equal(F.collectionRemaining(d,p,d.orders[0].id),0);assert.equal(F.collectionRemaining(d,p,d.orders[1].id),500);});
test('支付结果待查遇到链接到期仍可查询原交易',()=>{const d=F.seed(),p=collection(d,undefined,'支付链接');F.payResult(d,p.id,{result:'结果待查',ref:'TIMEOUT'},'superadmin');p.until='2020-01-01';F.invalidateLinks(d);assert.equal(p.state,'结果待查');F.payResult(d,p.id,{result:'成功',query:true,ref:'QUERY',amount:1000,lines:[{orderId:d.orders[0].id,amount:1000}]},'superadmin');assert.equal(p.state,'已收齐');});
test('未知客户原款退回可查看退款状态，完成后不得显示已分配',()=>{const d=F.seed(),r=incoming(d),f=F.refund(d,{receipt:r.id,amount:3200,payee:r.payer,account:'原付款方账户',basis:'错款退回'},'superadmin');assert.equal(F.receiptStatus(d,r),'退款处理中');F.review(d,'refunds',f.id,true,'演示结果','superadmin');F.execute(d,'refunds',f.id,{result:'成功',ref:'RETURN'},'superadmin');assert.equal(F.receiptStatus(d,r),'已退回');assert.equal(F.receiptAvailable(d,r),0);});
test('默认收款资料只补一次，已有记录不覆盖，包含三种方式与待认来款',()=>{const d=F.seed();F.collectionExamples(d);const after=JSON.stringify(d);F.collectionExamples(d);assert.equal(JSON.stringify(d),after);assert.deepEqual(new Set(d.links.map(p=>p.method)),new Set(['支付链接','二维码','公账转账']));assert.ok(d.receipts.some(r=>!r.customer));assert.ok(d.links.some(p=>p.state==='部分到账'));assert.equal(d.receipts.find(r=>r.id==='HFSK20261017001').amount,10000);});
test('默认资料补充跳过已取消或跨币种订单，不破坏旧记录',()=>{const d=F.seed();d.orders[1].state='已取消';d.orders[2].currency='USD';F.collectionExamples(d);assert.equal(d.orders[1].state,'已取消');assert.equal(d.orders[2].currency,'USD');assert.ok(d.links.every(p=>p.lines.every(l=>!['HF20261017F02','HF20261017F03'].includes(l.orderId))));});

test('合收未足额按单指定，足额带入原申请，多收部分留在原流水',()=>{
 for(const [amount,values,free,missing] of [[1250,[0,0],1250,750],[2000,[1000,1000],2000,0],[2200,[1000,1000],2000,0]]){
  const d=F.seed(),p=collection(d,d.orders.slice(0,2).map(o=>o.id)),r=incoming(d,{amount,collectionId:p.id,customer:p.customer,payer:p.customer});
  const rows=F.receiptAllocationPlan(d,r,p.customer),progress=F.collectionProgress(d,p);
  assert.deepEqual(rows.map(x=>x.amount),values);
  assert.equal(progress.free,free);assert.equal(progress.missing,missing);assert.equal(p.received,0);
  if(amount<2000)continue;
  F.handleReceipt(d,r.id,{customer:p.customer,mode:'认领订单',lines:rows.map(x=>({orderId:x.order.id,amount:x.amount}))},'superadmin');
  assert.equal(F.receiptAvailable(d,r),amount-2000);
  assert.equal(F.collectionProgress(d,d.links[0]).free,0);assert.equal(d.links[0].received,2000);
 }
});
test('待复核占用与可分余额只计一次，主动保留客户预收后不冲减申请缺款',()=>{
 const d=F.seed(),p=collection(d),r=incoming(d,{collectionId:p.id,amount:900,customer:p.customer,payer:p.customer});
 const c=F.claim(d,r.id,{lines:[{orderId:d.orders[0].id,amount:300}]},'superadmin');
 const q=F.collectionProgress(d,p);
 assert.equal(q.pending,300);assert.equal(q.free,600);assert.equal(q.missing,100);assert.equal(q.changed,0);
 assert.equal(F.receiptAllocationPlan(d,r,p.customer)[0].amount,600);
 F.reviewClaim(d,c.id,true,'水单','superadmin');
 F.handleReceipt(d,r.id,{customer:p.customer,mode:'保留客户预收'},'superadmin');
 assert.equal(F.collectionProgress(d,d.links[0]).missing,700);assert.equal(d.links[0].received,300);
 assert.equal(F.receiptStatus(d,d.receipts[0]),'预收待用');
});
test('查支付成功必须与原请求逐单一致，待查期间不能改分给另一张订单',()=>{
 const d=F.seed(),[x,y]=d.orders,p=collection(d,[x.id,y.id],'二维码'),lines=[{orderId:y.id,amount:500}];
 F.payResult(d,p.id,{lines,amount:500,ref:'超时',result:'结果待查'},'superadmin');
 const query={amount:500,ref:'回单',result:'成功',query:true};
 assert.throws(()=>F.payResult(d,p.id,{...query,lines:[{orderId:x.id,amount:500}]},'superadmin'),/原支付/);
 assert.equal(p.received,0);assert.deepEqual(p.pendingPayment.lines,lines);
 F.payResult(d,p.id,{...query,lines},'superadmin');
 assert.equal(p.pendingPayment,undefined);assert.equal(F.received(d,x),0);assert.equal(F.received(d,y),500);
});
test('原单改用预收抵款后保留原申请金额，按仍可收金额重办',()=>{
 const d=F.seed(),o=d.orders[0],p=F.createLink(d,[o.id],new Date(Date.now()+86400000).toISOString(),'superadmin');
 const key=F.advanceKey(o),plan=F.advancePlan(d,key,[d.receipts[0].id],[{orderId:o.id,amount:1200}]);
 F.advanceUse(d,key,plan,'原款核销','','superadmin');
 const check=F.collectionProgress(d,d.links[0]);assert.equal(check.status,'余额待核');
 assert.equal(check.changed,1200);assert.equal(check.missing,4800);assert.equal(check.remaining,6000);
 assert.throws(()=>F.payResult(d,p.id,{lines:[{orderId:o.id,amount:6000}],amount:6000,result:'成功',ref:'旧申请'},'superadmin'),/原单可收/);
 F.closeLink(d,p.id,'superadmin');
 const next=F.createLink(d,[o.id],new Date(Date.now()+86400000).toISOString(),'superadmin');
 assert.equal(next.lines[0].amount,4800);assert.equal(d.receipts.length,2);
});
test('退款来源只列该流水已确认的订单，撤回释放本单占用，未用余额可另退',()=>{
 const d=F.seed(),r=d.receipts[0],[x,y]=d.orders;
 F.handleReceipt(d,r.id,{customer:r.customer,mode:'认领订单',lines:[{orderId:x.id,amount:2000}]},'superadmin');
 F.claim(d,r.id,{lines:[{orderId:y.id,amount:1000}]},'superadmin');
 assert.deepEqual(F.refundChoices(d,r).map(l=>[l.orderId,l.available]),[['',7000],[x.id,2000]]);
 const input={receipt:r.id,orderId:x.id,amount:600,account:'原户',payee:r.payer,basis:'退改'};
 const f=F.refund(d,input,'superadmin');
 assert.deepEqual(F.refundBreakdown(d,r,x.id),{orderId:x.id,assigned:2000,held:600,paid:0,available:1400});
 F.withdraw(d,'refunds',f.id,'superadmin');
 assert.equal(F.refundBreakdown(d,r,x.id).available,2000);
 assert.throws(()=>F.refund(d,{...input,orderId:''},'superadmin',f.id),/原退回退款/);
 assert.equal(F.refundBreakdown(d,r).available,7000);
});
