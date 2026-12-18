const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../shared/air-business-model'),F=require('../shared/air-funds-model'),M=require('../shared/air-orders-model'),
 I=require('../shared/air-internal-cost-model'),L=require('../shared/air-settlement-ledger');
const id='HFJS20261017001',group='EU20261014001',role='superadmin';
function init(){
 const db=B.seed(),s=db.settlements.find(x=>x.id===id),f=F.seed();
 L.examples(db);
 return {db,s,f,ctx:L.context(db,M.seed(),f),receipts:I.seed()};
}
function approve(db,s){
 B.submitSettlement(db,s,role);
 assert.equal(s.state,'审核中');
 for(const node of s.review.nodes)B.review(db,'settlement',s.id,'通过',node+' 核对',role);
}
function send(db,s,opts={}){
 B.dispatch(db,s,{result:'已送达',group:s.group,currency:s.currency,receiver:s.receiver,amount:s.versions.at(-1).totals.sale,...opts},role);
}
test('同一通行号从两张单都回原稿，新增一张后先补核，不重复送审',()=>{
 const {db,s}=init();
 for(const l of s.lines)assert.equal(B.beginSettlement(db,[l.orderId]),s);
 assert.throws(()=>B.createSettlement(db,[s.lines[0].orderId]),/有效结算/);
 const more=B.copy(B.order(db,s.lines[0].orderId));more.id='LATER';more.tickets[0].ticket='9998000000091';db.orders.push(more);
 assert.equal(B.beginSettlement(db,[more.id]),s);
 assert.throws(()=>B.submitSettlement(db,s,role),/遗漏订单/);
 B.refreshSettlement(db,s,role);assert.equal(s.lines.length,3);
 approve(db,s);assert.throws(()=>B.submitSettlement(db,s,role),/不能提交/);
});
test('内部通行号缺失、改号、错团、改公司、改币种与接收方冲突均须回原归属核对',()=>{
 for(const patch of [{group:''},{group:'更正团号'},{teamIntake:{group:'错团'}},{company:'其他公司'},{receiver:'其他接收方'},{currency:'USD'},{retailSource:{unit:'门店'},passNo:''}]){
  const {db,s}=init();Object.assign(B.order(db,s.lines[0].orderId),patch);
  assert.throws(()=>B.submitSettlement(db,s,role),/通行号|归属|公司|币种/);
  assert.equal(s.state,'草稿');
 }
});
test('分离票务推送、履约接收与凭证，回执待查仅查原次，确认未送达后可重试',()=>{
 const {db,s,receipts}=init();approve(db,s);
 assert.equal(s.state,'待结算推送');assert.equal(I.source(db,id).ready,false);
 for(const patch of [{group:'错团'},{receiver:'其他公司'},{currency:'USD'},{amount:80000}])assert.throws(()=>send(db,s,patch),/不符/);
 assert.throws(()=>I.decide(receipts,db,id,'','接收','提前接收',role),/不能接收/);
 send(db,s,{result:'结果待查'});const attempt=s.delivery.attempt;
 assert.throws(()=>send(db,s),/先查询/);
 send(db,s,{query:true,result:'未送达'});assert.equal(s.delivery.attempt,attempt);
 assert.equal(I.source(db,id).ready,false);send(db,s);
 assert.equal(s.state,'已结算');assert.equal(s.pushed,false);
 assert.throws(()=>send(db,s),/重复推送/);
 const src=I.source(db,id);assert.equal(src.amount,81000);assert.equal(src.externalCost,80000);
 I.decide(receipts,db,id,src.stamp,'拒绝','需核对名单',role);
 assert.equal(s.delivery.state,'已退回');
 assert.throws(()=>I.decide(receipts,db,id,src.stamp,'接收','原版本',role),/已拒绝/);
 assert.throws(()=>send(db,s),/依据/);
 send(db,s,{note:'复核乘客后原额送达'});
 assert.throws(()=>I.decide(receipts,db,id,src.stamp,'接收','原次',role),/来源版本/);
 const fresh=I.source(db,id);I.decide(receipts,db,id,fresh.stamp,'接收','复核通过',role);
 assert.equal(I.view(receipts,fresh).amount,81000);
 assert.throws(()=>I.decide(receipts,db,id,fresh.stamp,'接收','再次',role),/重复办理/);
});
test('已审原单偷偷改价或改挂团期无法送达',()=>{
 const {db,s}=init();approve(db,s);
 s.lines[0].sale+=1;assert.throws(()=>send(db,s),/明细变动/);
 s.lines[0].sale-=1;B.order(db,s.lines[1].orderId).group='其他团';
 assert.throws(()=>send(db,s),/归属/);assert.equal(I.source(db,id).ready,false);
});
test('外部按客户与委托团，两单合结，另一同号客户另结，散客两张各结一次',()=>{
 const {db}=init(),group=B.beginSettlement(db,['HFS08-WT02']);
 assert.deepEqual(group.lines.map(l=>l.orderId),['HFS08-WT01','HFS08-WT02']);
 for(const key of ['HFS08-WT01','HFS08-WT02'])assert.equal(B.beginSettlement(db,[key]),group);
 approve(db,group);assert.equal(group.state,'已结算');assert.equal(group.versions[0].totals.profit,650);
 assert.equal(I.eligible(group),false);assert.throws(()=>send(db,group),/无需内部推送/);
 assert.notEqual(B.beginSettlement(db,['HFS08-WT03']).id,group.id);
 assert.throws(()=>B.beginSettlement(db,['HFS08-WT03','HFS08-WT01']),/分别核单/);
 const ids=['HFS08-01','HFS08-02'];
 for(const [i,id] of ids.entries()){
  const o={...B.copy(B.order(db,'HFS08-WT01')),customerType:'散客',id};
  o.tickets[0].ticket='999800000002'+i;db.orders.push(o);
 }
 assert.throws(()=>B.beginSettlement(db,ids),/分别核单/);
 const originals=ids.map(id=>B.beginSettlement(db,[id]));
 assert.notEqual(originals[0].id,originals[1].id);
 for(const s of originals){approve(db,s);assert.equal(s.lines.length,1);assert.equal(B.beginSettlement(db,[s.lines[0].orderId]),s);}
});
test('按出发、回团及交易日期查已付未提、取消定损、成本待核和已结后新增',()=>{
 const {db,ctx}=init();
 for(const [dateType,date] of [['start','2026-12-16'],['end','2026-12-22'],['trade','2026-12-08']]){
  const list=L.rows(ctx,{dateType,from:date,to:date,state:'未提',keyword:'HFS08-'});
  assert.equal(list.length,4);assert.equal(list.filter(r=>r.scope.unit==='外部委托团').length,2);
 }
 const pay=L.rows(ctx,{reason:'已付款',keyword:'HFS08-PAY'})[0];
 assert.equal(pay.t.paid,1200);assert.throws(()=>approve(db,B.beginSettlement(db,pay.ids)),/出票结果/);
 const cancel=L.rows(ctx,{reason:'取消定损',keyword:'HFS08-CANCEL'})[0];assert.equal(cancel.t.profit,100);
 assert.equal(L.fees(db,B.lineFrom(db,cancel.orders[0]))[0].type,'取消定损');
 const unknown=L.rows(ctx,{reason:'成本待核',keyword:'HF20261017S05'})[0];assert.equal(unknown.t.profit,null);
 const late=L.rows(ctx,{state:'已结后新增',reason:'新增费用'})[0];assert.equal(late.pending.length,1);
 assert.equal(late.s.versions[0].totals.sale-late.t.sale,100);
 const a=B.createSupplement(db,late.s,late.pending.map(c=>c.id),role);
 assert.equal(L.rows(L.context(db,ctx.data,ctx.funds),{state:'已结后新增'}).length,0);
 assert.equal(a.parent,late.s.id);assert.equal(a.lines[0].sale,-100);
});
test('审批时实收五万，合并申请不增收，到账分配后三万一清零，待付四万及审批版本不变',()=>{
 const {db,s,f,ctx}=init();approve(db,s);send(db,s);
 F.syncSettlementOrders(f,[],db);
 const rows=()=>F.receivables(f).filter(r=>r.group===group);
 assert.deepEqual(rows().map(r=>r.remaining),[15500,15500]);
 const ids=rows().map(r=>r.orderId),request=F.createLink(f,ids,new Date(Date.now()+3600000).toISOString(),role);
 assert.equal(L.current(ctx,s).received,50000);
 F.payResult(f,request.id,{result:'成功',amount:31000,ref:'S08-31000',lines:ids.map(orderId=>({orderId,amount:15500}))},role);
 F.syncSettlementOrders(f,[],db);const t=L.current(ctx,s);
 assert.equal(t.received,81000);assert.equal(t.sale-t.received,0);
 assert.equal(t.paid,40000);assert.equal(t.cost-t.paid,40000);assert.equal(t.profit,1000);
 assert.deepEqual(rows().map(r=>r.remaining),[0,0]);assert.equal(s.versions.length,1);
 assert.equal(s.versions[0].totals.received,50000);assert.equal(s.versions[0].totals.paid,40000);
});
test('出票和退改按费用分别列示，航服承担补收四百后毛利六百，原版本不改',()=>{
 const {db,s}=init(),o=B.order(db,s.lines[0].orderId);
 approve(db,s);send(db,s);
 const changes=['退票','改签','升舱','联运差价','ADM'].map((type,i)=>({id:'C'+i,orderId:o.id,effective:true,type,evidence:'航司依据',costDelta:i===4?400:0,saleDelta:[-300,100,100,100,0][i],customer:{},supplier:{}}));
 db.changes.push(...changes);
 const line=B.lineFrom(db,o),fees=L.fees(db,line);
 assert.deepEqual(fees.map(r=>r.type),['出票','退票','换开','升舱','联运','航司补收（ADM）']);
 assert.equal(fees.reduce((n,r)=>n+r.cost,0),40400);
 const supplement=B.createSupplement(db,s,changes.map(c=>c.id),role);
 assert.equal(B.adjustmentTotals(db,supplement).after.profit,600);assert.equal(s.versions[0].totals.profit,1000);
});
test('预收仅在核销后计入实收，平台扣款减去退回，审批版本按办理时的款项保留',()=>{
 const {s,f,ctx,db}=init(),orderId=s.lines[0].orderId,customer=s.customer;
 B.submitSettlement(db,s,role);
 const receipt=F.register(f,{company:s.company,currency:'CNY',customer,payer:customer,amount:2000,date:F.today(),ref:'RC-08',proof:'到账回单'},role);
 assert.equal(L.current(ctx,s).received,50000);
 F.advanceUse(f,F.advanceKey(receipt),[{receipt:receipt.id,orderId,amount:1200}],'客户确认','',role);
 const account=f.platforms[0].id;
 const debit=F.movement(f,account,{kind:'扣款',amount:1000,ref:'DEB-08',basis:'机票扣款',orderId,airlineOrder:'CA08'},role);
 F.movement(f,account,{kind:'退款回余额',original:debit.id,amount:300,ref:'RT-08',basis:'航司回单'},role);
 const latest=L.current(ctx,s);assert.equal(latest.offset,700);assert.equal(latest.advance,1200);
 assert.equal(latest.received,51200);assert.equal(latest.paid,40700);
 L.updateCash(ctx,s);
 for(const node of s.review.nodes)B.review(db,'settlement',s.id,'通过',node+' 核对',role);
 assert.equal(s.versions[0].totals.received,51200);assert.equal(s.versions[0].totals.paid,40700);
});
test('退回后原稿续办，撤销的原单不占范围，审核中撤回仍沿用原结算',()=>{
 const {db,s,ctx}=init(),ids=s.lines.map(l=>l.orderId);
 B.submitSettlement(db,s,role);B.review(db,'settlement',s.id,'退回','核对名单',role);
 assert.equal(L.rows(ctx,{state:'退回补充'})[0].s,s);assert.equal(B.beginSettlement(db,ids),s);
 B.submitSettlement(db,s,role);B.cancel(s,role,true);assert.equal(B.beginSettlement(db,ids),s);
 B.cancel(s,role);const replacement=B.beginSettlement(db,ids);assert.notEqual(replacement.id,s.id);
 assert.equal(replacement.lines.length,2);assert.equal(B.originals(db,B.order(db,ids[0])).length,1);
 assert.equal(L.rows(ctx,{view:'records',state:'已作废'})[0].s,s);
});

test('门店代内部公司委托的两张散客单按通行号归集，保留来源订单，不造旅游团',()=>{
 const {db}=init(),customer='北京凯撒国际旅行社';
 const ids=['RETAIL-ONE','RETAIL-TWO'];
 ids.forEach((id,i)=>{
  const o={...B.copy(B.order(db,'HFS08-WT01')),id,customerType:'内部',customer,receiver:customer,retailSource:{unit:'门店'},
   type:'BSP散票',passNo:'PASS-8',group:'',externalGroup:'',sourceOrder:'SHOP-'+i};
  o.tickets[0].ticket='999800000903'+i;db.orders.push(o);
 });
 const s=B.beginSettlement(db,[ids[1]]);
 assert.equal(s.unit,'内部通行号');assert.equal(s.group,'PASS-8');
 assert.deepEqual(s.lines.map(l=>l.orderId),ids);assert.equal(B.order(db,ids[0]).group,'');
 assert.equal(B.beginSettlement(db,[ids[0]]),s);approve(db,s);assert.equal(s.state,'待结算推送');
});
test('明确的外部委托团缺号时保留缺口，不合并两笔无号委托或退成散客订单',()=>{
 const {db,ctx}=init();
 for(const id of ['NO-A','NO-B']){
  db.orders.push({...B.copy(B.order(db,'HFS08-WT01')),id,group:'内部参考号',externalGroup:'',teamSourceMode:'外部委托'});
 }
 const due=L.rows(ctx,{unit:'外部委托团',reason:'缺委托团号'});assert.equal(due.length,2);
 assert.throws(()=>B.beginSettlement(db,['NO-A','NO-B']),/分别核单/);
 assert.throws(()=>B.submitSettlement(db,B.beginSettlement(db,['NO-A']),role),/缺外部委托团号/);
});
test('企业散票同一合同月结也逐订单核算，服务费计一次，按票号可找到两人订单',()=>{
 const {db,ctx}=init(),ids=['HF20261017003','HF20261017007'];
 ids.forEach(id=>Object.assign(B.order(db,id),{customer:'同一家企业',customerType:'企业',terms:'月结',billingPeriod:'2026-12',contract:'A'}));
 assert.throws(()=>B.beginSettlement(db,ids),/分别核单/);
 const o=B.order(db,ids[0]),line=B.lineFrom(db,o);
 assert.deepEqual(L.rows(ctx,{keyword:o.tickets[0].ticket}).map(r=>r.ids),[[o.id]]);
 assert.deepEqual(L.fees(db,line).map(x=>x.sale),[3000,100]);assert.equal(line.sale,3100);
 assert.equal(line.basis,'');assert.equal(L.costGap(line),'缺采购依据');
 assert.ok(L.rows(ctx,{reason:'成本待核'}).some(r=>r.ids.includes(o.id)));
});
test('原单采购凭据可沿用，报价不能充作凭据，日报差额只在对应版本复核一次',()=>{
 const {db}=init(),o=B.order(db,'HFS08-WT03');
 assert.equal(B.lineFrom(db,o).confirmed,true);
 const basis=o.costBasis;o.costBasis='';
 assert.equal(B.lineFrom(db,o).confirmed,false);assert.equal(B.lineFrom(db,o).basis,'');
 o.costBasis=basis;
 o.dailyCostInfo={signature:'D1',amount:4100,complete:true};
 o.importCostReview={signature:'D1',cost:'4100',basis:'原日报凭据'};
 const s=B.beginSettlement(db,[o.id]),l=s.lines[0];assert.deepEqual([l.cost,l.dailyReviewed,l.basis,l.confirmed],[4100,true,'原日报凭据',false]);
 l.confirmed=true;B.syncEvidence(db,s);assert.equal(l.confirmed,true);
 B.submitSettlement(db,s,role);
 o.dailyCostInfo={signature:'D2',amount:4200,complete:true};
 assert.throws(()=>B.review(db,'settlement',s.id,'通过','通过',role),/日报已更新/);
 B.review(db,'settlement',s.id,'退回','请复核日报',role);B.syncEvidence(db,s);
 assert.deepEqual([l.cost,l.dailyReviewed,l.basis,l.confirmed],[4100,false,'',false]);
 assert.throws(()=>B.submitSettlement(db,s,role),/日报成本/);
});
test('日报复核与新增退改先后到达，刷新两次也只加一次差价',()=>{
 const {db}=init(),o=B.order(db,'HFS08-WT03'),s=B.beginSettlement(db,[o.id]);
 o.dailyCostInfo={signature:'D3',amount:4300,complete:true};o.importCostReview={signature:'D3',cost:'4300',basis:'第三版'};
 db.changes.push({id:'A-COST',orderId:o.id,type:'升舱',effective:true,saleDelta:200,costDelta:100,customer:{},supplier:{}});
 B.syncEvidence(db,s);assert.equal(s.lines[0].cost,4300);
 B.refreshSettlement(db,s,role);B.refreshSettlement(db,s,role);assert.equal(s.lines[0].cost,4400);assert.equal(s.lines[0].sale,4700);
});
test('已核取消按实际零损失直接送审，待定损不冒充零金额',()=>{
 const {db}=init(),o=B.order(db,'HFS08-CANCEL');
 Object.assign(o.cancellation,{sale:0,cost:0,state:'待定损'});o.costConfirmed=false;
 const s=B.beginSettlement(db,[o.id]);assert.equal(B.total(s.lines).profit,null);
 assert.throws(()=>B.submitSettlement(db,s,role),/取消损失待确认/);
 o.cancellation.state='已确认';B.syncEvidence(db,s);assert.equal(B.total(s.lines).confirmedProfit,0);approve(db,s);
 assert.equal(s.versions[0].totals.cost,0);
});

function batchItems(ctx,keyword=''){
 return L.rows(ctx,{keyword}).map(row=>L.batchItem(ctx,row,role)).filter(Boolean);
}
test('按筛选后的完整结算范围预核，未提交不建草稿，原团续用原号，异常不进金额',()=>{
 const {db,s,ctx}=init(),before=B.copy(db.settlements);
 const items=['HF20261017S02','HFS08-WT02','HF20261017S05','HFS08-PAY'].flatMap(k=>batchItems(ctx,k));
 assert.deepEqual(items.map(i=>i.row.ids.length),[2,2,1,1]);
 assert.deepEqual(db.settlements,before);
 assert.match(items[2].issues.join(),/成本未齐/);
 assert.match(items[3].issues.join(),/出票结果未齐/);
 const [t]=L.batchTotals(items);
 assert.deepEqual([t.count,t.sale,t.cost,t.profit],[2,90000,88350,1650]);
 const {submitted,skipped}=L.submitBatch(ctx,items,role);
 assert.equal(skipped.length,0);assert.equal(submitted.length,2);
 assert.equal(submitted[0].id,s.id);assert.equal(db.settlements.length,before.length+1);
 assert.equal(s.state,'审核中');assert.deepEqual(s.review.nodes,['supervisor','finance']);
 assert.equal(db.settlements[0].lines.length,2);
 assert.equal(batchItems(ctx,'HFS08-WT02').length,0);
 assert.equal(L.submitBatch(ctx,items,role).submitted.length,0);
 assert.equal(db.settlements.length,before.length+1);
});
test('同号外团分客户，同企业散票分单，按币种分别汇总并保留原审批',()=>{
 const {ctx,db}=init();
 const sample=B.order(db,'HF20261017TG05');
 for(const n of [1,2]){
  const o={...B.copy(sample),id:'MIX-00'+n,customerType:'企业',customer:'华南贸易',currency:'USD',terms:'月结',contract:'TEST2',service:10};
  o.tickets[0].ticket='999810091000'+n;db.orders.push(o);
 }
 const items=[...batchItems(ctx,'委托-1216'),...batchItems(ctx,'MIX-00')];
 assert.deepEqual(L.batchTotals(items).map(t=>[t.currency,t.count,t.sale,t.cost,t.profit]),[['CNY',2,13500,12550,950],['USD',2,6020,5600,420]]);
 const {submitted}=L.submitBatch(ctx,items,role);
 assert.equal(new Set(submitted.map(x=>x.id)).size,4);
 assert.deepEqual(submitted.map(i=>db.settlements.find(s=>s.id===i.id).lines.length),[2,1,1,1]);
 B.review(db,'settlement',submitted[0].id,'通过','已核原单',role);
 assert.deepEqual(submitted.map(i=>db.settlements.find(s=>s.id===i.id).review.at),[1,0,0,0]);
});
test('预览后更换票号、增单、修改依据或另建草稿时仅跳过变化的原范围',()=>{
 const {db,ctx}=init();
 const items=['HF20261017TG05','HF20261017TG06','HF20261017TG07','委托-1216'].flatMap(k=>batchItems(ctx,k));
 B.order(db,'HF20261017TG05').tickets[0].ticket='9999992000900';
 B.order(db,'HF20261017TG06').costBasis='更正采购确认单';
 const draft=B.createSettlement(db,['HF20261017TG07'],role);
 const o=B.copy(B.order(db,'HFS08-WT01'));o.id='同团新单';o.tickets[0].ticket='9998100910123';db.orders.push(o);
 const {submitted,skipped}=L.submitBatch(ctx,items,role);
 assert.deepEqual(submitted.map(i=>i.row.customer),['远行同业旅行社']);
 assert.equal(skipped.length,4);assert.equal(draft.state,'草稿');assert.equal(B.originals(db,o).length,0);
 assert.ok(skipped.every(x=>x.changed));
});
test('未核退改、未齐出票、待确认暂估和未清款限制回原单，退回、修订、调整均不进入普通送审',()=>{
 const {db,s,ctx}=init();
 s.policy='cleared';
 assert.match(batchItems(ctx,group)[0].issues.join(),/应收实收/);
 s.policy='estimate';s.note='暂估';s.lines[0].confirmed=false;
 assert.match(batchItems(ctx,group)[0].issues.join(),/暂估/);
 for(const patch of [{state:'退回补充'},{state:'审核中'},{state:'草稿',revision:true},{state:'草稿',revision:false,kind:'调整'}]){
  Object.assign(s,patch);
  assert.equal(L.batchItem(ctx,{state:s.state,s},role),null);
 }
 const {ctx:c}=init(),all=batchItems(c);
 assert.match(all.find(x=>x.row.ids.includes('HF20261017TG04')).issues.join(),/退改/);
 assert.match(all.find(x=>x.row.ids.includes('HF20261017003')).issues.join(),/出票结果未齐/);
 assert.throws(()=>L.submitBatch(c,all.filter(x=>x.issues.length),role),/没有可提交/);
 assert.throws(()=>L.submitBatch(c,[all[0],all[0]],role),/重复/);
});
test('一百笔散客订单一次核对，九十二张送审，八张异常不建单、不占用其他业务',()=>{
 const {db,ctx}=init(),sample=B.order(db,'HF20261017TG05'),n=db.settlements.length;
 for(let i=0;i<100;i++){
  const o=B.copy(sample);o.id='DAY-BULK-'+String(i);o.tickets[0].ticket=String(9998300000000+i);
  if(i<5)o.cost=null;
  else if(i<7)o.tickets[0].ticket='';
  else if(i===7)o.dailyCostInfo={amount:2700,signature:'日报不一致',complete:true};
  db.orders.push(o);
 }
 const items=batchItems(ctx,'DAY-BULK-'),[totals]=L.batchTotals(items);
 assert.equal(items.length,100);assert.deepEqual([totals.count,totals.sale,totals.cost,totals.profit],[92,276000,257600,18400]);
 const {submitted}=L.submitBatch(ctx,items,role);
 assert.equal(new Set(submitted.map(i=>i.id)).size,92);assert.equal(db.settlements.length,n+92);
 assert.ok(db.settlements.slice(0,92).every(s=>s.lines.length===1&&s.state==='审核中'));
 assert.equal(batchItems(ctx,'DAY-BULK-').length,8);
});

test('同一团的收付余额不算业务差额，结算金额改动时只比较对应方向',()=>{
 const {ctx,s}=init(),v=L.alignment(ctx,s);
 assert.deepEqual([v.income.delta,v.purchase.delta,v.income.balance,v.purchase.balance],[0,0,31000,40000]);
 s.lines[0].cost+=150;
 const edited=L.alignment(ctx,s);
 assert.deepEqual([edited.income.changed,edited.purchase.delta,edited.purchase.changed,edited.purchase.balance,edited.profit],[0,150,1,40150,850]);
 s.lines[1].cost-=150;
 const offset=L.alignment(ctx,s);
 assert.deepEqual([offset.purchase.delta,offset.purchase.changed,offset.profit],[0,2,1000]);
});
test('缺成本不能当零，已经收付超过结算金额保留多收多付',()=>{
 const {ctx,s}=init();
 s.lines[0].cost=null;
 assert.deepEqual([L.alignment(ctx,s).purchase.balance,L.alignment(ctx,s).profit],[null,null]);
 for(const l of s.lines){l.sale=24000;l.cost=18000;}
 const v=L.alignment(ctx,s);
 assert.deepEqual([v.income.balance,v.purchase.balance],[-2000,-4000]);
});
test('退费已生效未结也要核净收付，补充调整送审前后只计一次，原审批记录保持原值',()=>{
 const {db,ctx}=init(),s=db.settlements.find(x=>x.id==='HFJS20261017010');
 const before=B.copy(s.versions);
 const check=(amount,extra)=>{
  const a=L.alignment(ctx,s);
  assert.deepEqual([a.income.value,a.income.pending,a.income.expected,a.income.actual,a.income.balance],[amount,extra,2900,2900,0]);
  assert.deepEqual([a.purchase.expected,a.purchase.actual,a.purchase.balance],[2720,2720,0]);
  assert.deepEqual([a.income.delta,a.purchase.delta],[0,0]);
  assert.deepEqual(s.versions,before);
 };
 check(3000,-100);
 const supplement=B.createSupplement(db,s,['HFTG20261018F10'],role);
 const change=L.alignment(ctx,supplement);
 assert.deepEqual([change.income.base,change.purchase.base,change.profit],[-100,-80,-20]);
 check(3000,-100);approve(db,supplement);check(2900,0);
 assert.equal(L.alignment(ctx,s).adjustments,1);
});
test('一团调增只核对应订单，航服自担扣款不向客户多收',()=>{
 const {db,ctx,s}=init();approve(db,s);send(db,s);
 db.changes.push({id:'ADMX',orderId:s.lines[0].orderId,effective:true,type:'ADM',evidence:'航司扣款',saleDelta:0,costDelta:400,customer:{},supplier:{}});
 const adj=B.createSupplement(db,s,['ADMX'],role);
 const proposed=L.alignment(ctx,s);
 assert.equal(proposed.purchase.pending,400);assert.equal(proposed.income.pending,0);
 approve(db,adj);const final=L.alignment(ctx,s);
 assert.deepEqual([final.sale,final.cost,final.profit,final.income.balance,final.purchase.balance],[81000,80400,600,31000,40400]);
 assert.deepEqual(final.lines.map(l=>l.cost),[40400,40000]);assert.equal(final.pendingCount,0);
});

test('收付明细只列本单认款和已执行退款，整笔金额与预收核销分列',()=>{
 const {s,ctx,f}=init(),[a,b]=s.lines.map(l=>l.orderId);
 const receipt=F.register(f,{company:s.company,currency:'CNY',customer:s.customer,payer:s.customer,amount:2000,date:F.today(),ref:'RC-TABS',proof:'到账回单'},role);
 F.advanceUse(f,F.advanceKey(receipt),[{receipt:receipt.id,orderId:a,amount:1200},{receipt:receipt.id,orderId:b,amount:500}],'确认','',role);
 f.refunds.push({orderId:a,id:'RF-1',amount:700,state:'待执行',executedAmount:200,executions:[{amount:200,ref:'RF-A',date:'2026-12-01'}]});
 const [first,second]=L.alignment(ctx,s).lines.map(l=>L.cashDetails(ctx,s,l).receipts);
 for(const [rows,value] of [[first,1200],[second,500]]){
  const r=rows.find(x=>x.kind==='预收核销');assert.deepEqual([r.whole,r.amount],[2000,value]);assert.match(r.ref,/RC-TABS/);
  assert.equal(rows.find(x=>x.kind==='原单已收').state,'未关联逐笔凭据');
 }
 assert.equal(first.find(x=>x.ref.includes('RF-A')).amount,-200);
 assert.equal(second.some(x=>x.ref.includes('RF-A')),false);
 assert.equal(L.alignment(ctx,s).income.actual,51500);
});
test('收付明细按确认单分到各订单，合付未分单只保留回单，不重复计预付',()=>{
 const {s,ctx,f}=init(),[a,b]=s.lines.map(l=>l.orderId);
 const src={id:'SRC-T',company:s.company,currency:s.currency,confirmations:[{id:'ca',orderIds:[a]},{id:'cb',orderIds:[b]},{id:'shared',orderIds:[a,b]}]};
 f.sources.push(src);
 f.requests.push({id:'PAY-T',source:src.id,state:'已完成',amount:1400,confirmationAllocations:[{id:'ca',amount:600},{id:'cb',amount:500},{id:'shared',amount:300}],
  executions:[{ref:'BANK-A',amount:800},{ref:'BANK-B',amount:300},{ref:'BANK-C',amount:300}]});
 f.vendorAdvances=[{id:'ADV-T',uses:[{id:'USED',state:'已抵用',source:src.id,amount:100}]}];
 const [first,second]=L.alignment(ctx,s).lines.map(l=>L.cashDetails(ctx,s,l).payments);
 assert.deepEqual(first.filter(x=>x.kind==='付款').map(x=>x.amount),[600,null]);
 assert.deepEqual(second.filter(x=>x.kind==='付款').map(x=>x.amount),[200,300,null]);
 for(const rows of [first,second]){
  assert.equal(rows.find(x=>x.ref.includes('BANK-C')).state,'合付未分单');
  assert.equal(rows.find(x=>x.kind==='预付抵用').amount,null);
 }
 assert.equal(L.alignment(ctx,s).purchase.actual,41100);
});
test('供应商同一笔银行退回只扣一次，补充调整只展示本次退回，非现金冲抵不计实收',()=>{
 const {s,ctx,f,db}=init(),orderId=s.lines[0].orderId;
 approve(db,s);send(db,s);
 const change={id:'RETURN-01',effective:true,orderId,type:'退票',saleDelta:-200,costDelta:-150,
  supplier:{ledgerManaged:true,settled:-150,state:'成功'},customer:{ledgerManaged:true,settled:0,state:'成功'}};
 db.changes.push(change);
 f.sources.push({id:'SRC-RT',orderId,paid:19000});
 f.requests.push({id:'PAY-RT',source:'SRC-RT',state:'已完成',amount:1000,executions:[{ref:'ORIGIN',amount:1000}],
  returns:[{amount:150,ref:'RETURN-BANK',changeId:change.id}]});
 f.changeActions=[{id:'ACT',changeId:change.id,side:'customer',kind:'冲减未收',amount:200,state:'成功'}];
 const line=L.alignment(ctx,s).lines[0];assert.equal(line.paid,19850);assert.equal(line.received,25000);
 const rows=L.cashDetails(ctx,s,line);assert.deepEqual(rows.payments.map(x=>x.amount),[1000,-150,19000]);
 assert.equal(rows.receipts.find(x=>x.kind==='冲减未收').amount,null);
 const adj=B.createSupplement(db,s,[change.id],role);
 const trace=L.cashDetails(ctx,adj,L.alignment(ctx,adj).lines[0]);
 assert.deepEqual(trace.payments.map(x=>x.amount),[-150]);assert.match(trace.payments[0].ref,/RETURN-BANK/);
});
