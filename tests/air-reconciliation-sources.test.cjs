const {test}=require('node:test'),assert=require('node:assert/strict');
const R=require('../shared/air-reconciliation-model'),X=require('../shared/air-reconciliation-sources');
const M=require('../shared/air-orders-model'),B=require('../shared/air-business-model'),F=require('../shared/air-funds-model');
const role='superadmin',sheet=n=>R.get(R.seed(),'HFDZ2026101700'+n);
function blank(n){
 const s=sheet(n);
 return {...s,id:'current',external:[],system:[],matches:{},resolutions:{},imports:[]};
}
test('同一份已核日报只取一次，未完成的原票不取，成功退票及补收按原交易方向',()=>{
 const s=blank(1),data=M.load(),b=B.load(),o=data.orders.find(o=>o.id==='HF20261017007');
 const change={company:s.company,currency:s.currency,orderId:o.id,tradeDate:s.to,effective:true,customer:{state:'不涉及',amount:0},supplier:{state:'不涉及'},saleDelta:0,results:[{state:'成功',oldTicket:'9991234567899'}]};
 b.changes.push({...change,id:'A',type:'退票',costDelta:-1300},{...change,id:'B',type:'ADM',costDelta:200},{...change,id:'C',costDelta:90,effective:false});
 const original=X.bsp(s,data,b);
 assert.deepEqual(original.system.map(x=>x.amount),[1380,-1300,200]);
 assert.equal(X.sync(s,original,role),3);assert.equal(X.sync(s,original,role),0);
 assert.equal(R.totals(s).system,280);
});
test('正式明细乱序、重复、原票不符和缺页均保留原始业务',()=>{
 const s=sheet(1),before=R.copy(s.system);
 const valid=X.pdfData([['Page 1/1','ACM1017 ACM 2026-10-15 -500 9997000000001','9997000000001 TICKET 2026-10-15 90000','ADM1017 ADM 2026-10-15 3000 9997000000001']]);
 assert.equal(X.apply(s,valid,role).duplicates,3);
 const miss=X.pdfData([['Page 2/2','A ADM 2026-10-15 100 WRONG']]);
 assert.deepEqual(miss.warnings,['缺第 1 页','应有 2 页，实有 1 页']);
 X.apply(s,miss,role);assert.throws(()=>R.submit(s,role),/待核账单/);
 assert.deepEqual(s.system,before);assert.equal(s.external.length,3);
 s.system[1].original='other';R.suggest(s,role);assert.equal(R.rows(s)[1].issue,'原票不符');
});
test('航司账户期初结转及余额、退回引用实际扣款，不能用同额错单号匹配',()=>{
 const f=X.funds(),s={...blank(2),account:'P10',from:F.today(),to:F.today()},b=B.load();
 const data=X.platform(s,f,b);
 X.sync(s,data,role);
 assert.deepEqual(X.balance(s.opening,s.system),{opening:1000,charged:10000,net:3500,bank:2000,ending:5500});
 assert.equal(s.system[2].original,'CA-PAY-10');
 assert.equal(X.platform({...s,company:'其他'},f,b).system.length,0);
 const rows=X.demo(s);rows[2].original='other';rows[1].airlineOrder='other';
 R.addRows(s,'external',rows,role);assert.equal(R.suggest(s,role),2);
 assert.equal(R.rows(s)[2].issue,'原扣款不符');assert.equal(R.rows(s)[1].issue,'航司订单不符');
 assert.throws(()=>R.match(s,s.external[2].id,[{id:s.system[2].id,amount:500}],role));
});
test('银行流水号即使相同，有第二笔同额候选也须人工分配，退款原款与方向独立核对',()=>{
 const s=sheet(3);s.system[0].ref=s.external[0].ref;s.system[3].original='other';
 R.suggest(s,role);assert.equal(R.rows(s)[0].issue,'多笔候选');assert.deepEqual(s.matches,{});
 assert.equal(R.candidates(s,s.external[2]).length,0);
});
test('银行按到账户取认款分配和实际回单，未执行申请不记入',()=>{
 const f=X.funds(),s={...blank(3),account:'AF-CNY-01',from:F.today(),to:F.today()};
 const {system}=X.bank(s,f);assert.match(system.find(x=>x.ref==='DEMO-PARTIAL-1000').allocation,/HF20261017F02/);
 s.account='航服付款账户（演示）';
 const rows=X.bank(s,f).system;assert.equal(rows.find(x=>x.ref==='BANK-HF10-PT').amount,-10000);
 assert.equal(rows.filter(x=>x.allocation==='HF10-AP01').length,0);
});
test('原结算同版少接一千和旧版同额分开核，更新原单撤销旧配对',()=>{
 const s=blank(5),b=B.load(),o=b.settlements.find(x=>x.group===s.group);
 const v={version:2,lines:[{orderId:'HF-1',sale:81000,cost:80000}],totals:{sale:81000,cost:80000},period:s.period};
 Object.assign(o,{versions:[v],sentVersion:2});
 const accepted={company:o.company,currency:o.currency,group:o.group,customer:o.customer,parts:[{id:o.id,version:2,period:s.period,amount:80000}]};
 const k={receipts:[{id:o.id,accepted}]};
 X.sync(s,X.internal(s,b,k),role);assert.equal(R.suggest(s,role),0);
 R.match(s,s.external[0].id,[{id:s.system[0].id,amount:81000}],role);
 assert.equal(R.rows(s)[0].delta,-1000);
 Object.assign(accepted.parts[0],{version:1,amount:81000});
 X.sync(s,X.internal(s,b,k),role);assert.equal(R.suggest(s,role),0);
 assert.equal(R.rows(s)[0].issue,'通行号或版本不符');assert.equal(s.priorRows[0].amount,80000);
 accepted.group='other';assert.equal(X.internal(s,b,k).external.length,0);
});
test('跨年日历保留旧扣款日，付款账户复核后仍定位原账期清单',()=>{
 const db=R.seed(),c=db.calendar[0];
 const n=R.calendarSave(db,{...c,id:'',period:'next',from:'2026-12-30',to:'2027-01-02',statement:'2027-01-04',due:'2027-01-06',debit:'2027-01-07'},role);
 assert.equal(R.calendarSave(db,{...n,debit:'2027-01-08'},role).revisions[0].debit,'2027-01-07');
 const s=R.get(db,'HFDZ20261017001'),f=F.load();
 R.suggest(s,role);R.resolve(s,s.external[2].id,{ref:'ACM',reason:'已核',result:'原单调整已核实'},role);R.submit(s,role);R.review(s,true,'已核',role);
 const p=R.connectPayment(db,s,f,role);p.account='经财务复核的付款账户';
 assert.equal(R.connectPayment(db,s,f,role).id,'SF05');assert.equal(f.sources.filter(x=>x.reconciliation===s.id).length,1);
});
test('页齐时先取正常行，未识别行修正后只补差；同号不同金额不被当作普通重复跳过',()=>{
 const s=blank(1),a={ref:'A',date:s.from,kind:'出票',amount:200},b={...a,ref:'B'};
 const apply=rs=>X.apply(s,{name:'本期核对',text:X.csv(rs),warnings:[]},role);
 assert.equal(apply([a,{...b,kind:'未识别'}]).added,1);
 assert.ok(s.pendingFile);assert.equal(s.external.length,1);
 assert.equal(apply([a,b]).added,1);assert.equal(s.external.length,2);assert.ok(!s.pendingFile);
 assert.equal(apply([{...b,amount:190}]).duplicates,0);
 assert.equal(s.external[1].amount,200);assert.match(s.pendingFile.issues[0].error,/同号内容不同/);
});
test('同账户期间不同通行号可分别核对，同通行号不可重建',()=>{
 const db=R.seed(),s=sheet(5);R.create(db,{...s,group:'EU-1'},role);
 assert.throws(()=>R.create(db,{...s,group:'EU-1'},role),/已有对账单/);
});

function statement(s,external){
 return X.apply(s,{name:'本期账单',text:X.csv(external),warnings:[]},role);
}
test('平台出票 100 笔都已扣款，80 笔已交结算，净差为零仍有 20 笔待提',()=>{
 const s=blank(2),tickets=Array.from({length:100},(_,i)=>({ref:'T'+i,kind:'出票',date:s.from,carrier:s.partner,airlineOrder:'CA'+i,amount:300}));
 X.sync(s,{system:tickets.map((x,i)=>({...x,source:'流水'+i,paid:true,orderId:'订单'+i,settlement:i<80?'结算'+i:''}))},role);
 assert.equal(statement(s,tickets).matched,100);
 const rows=R.rows(s);
 assert.equal(rows.length,100);
 assert.equal(rows.filter(r=>R.missingSettlement(s,r)).length,20);
 assert.equal(R.totals(s).delta,0);
 assert.equal(R.totals(s).unresolved,20);
 assert.throws(()=>R.submit(s,role),/仍有/);
 assert.equal(statement(s,tickets).duplicates,100);
 assert.equal(s.external.length,100);
});
test('同订单两边流水不同须人工认定整笔，错航司订单或错原扣款不可强配',()=>{
 const s=blank(2),x=X.demo(s)[1];
 R.addRows(s,'system',[{...x,settlement:'JS1'}],role);
 assert.equal(statement(s,[{...x,ref:'另一流水'}]).matched,0);
 assert.equal(R.rows(s)[0].issue,'同订单流水号不同');
 const e=s.external[0],line={id:s.system[0].id,amount:x.amount};
 assert.throws(()=>R.match(s,e.id,[{...line,amount:10}],role),/整笔/);
 R.match(s,e.id,[line],role);assert.equal(R.totals(s).unresolved,0);
 R.unmatch(s,e.id,role);assert.equal(statement(s,[e]).matched,0);
 assert.equal(R.rows(s)[0].issue,'同订单流水号不同');
 e.airlineOrder='CA-OTHER';assert.throws(()=>R.match(s,e.id,[line],role),/候选/);
});
test('同航司订单多条扣款，不把第一笔同额自动配掉',()=>{
 const s=blank(2),x=X.demo(s)[1];
 R.addRows(s,'system',[x],role);
 assert.equal(statement(s,[x,{...x,ref:'其他扣款'}]).matched,0);
 assert.deepEqual(R.rows(s).slice(0,2).map(r=>r.issue),['多笔候选','多笔候选']);
 assert.equal(R.rows(s).filter(r=>R.missingSettlement(s,r)).length,1);
});
test('充值及退回银行只核余额，正常同额无需登记差异，错原扣款仍需核对',()=>{
 const s=blank(2),data=X.demo(s);
 R.addRows(s,'system',data.map(x=>({...x,settlement:x.kind==='出票'?'JS1':''})),role);
 assert.equal(statement(s,data).matched,4);
 assert.deepEqual(s.resolutions,{});
 assert.equal(R.totals(s).ticketExternal,3500);
 assert.equal(R.totals(s).unresolved,0);R.submit(s,role);
 const t=blank(2);R.addRows(t,'system',data,role);
 data[2].original='退错单';
 assert.equal(statement(t,data).matched,3);
 assert.equal(R.rows(t)[2].issue,'原扣款不符');
 assert.equal(R.totals(t).delta,0);assert.throws(()=>R.submit(t,role),/仍有/);
});
test('跨公司、币种、草稿及退回补充不抵漏提，已审核待推送可查原结算',()=>{
 const s=blank(2),orderId='HFO-1',bill={id:'JS1',state:'审核中',company:s.company,currency:s.currency,lines:[{orderId}]};
 for(const change of [{state:'草稿'},{state:'退回补充'},{company:'另一公司'},{currency:'USD'},{parent:'JS0'}])
   assert.equal(X.settlement({settlements:[{...bill,...change}]},orderId,s),'');
 for(const state of ['审核中','待结算推送','推送待查','已结算'])
   assert.equal(X.settlement({settlements:[{...bill,state}]},orderId,s),'JS1');
});
test('原结算退回后更新凭据，原扣款保持对应，失效结算号留痕',()=>{
 const s=blank(2),x=X.demo(s)[1],y={...x,paid:true,source:'原扣款',orderId:'ORDER'};
 X.sync(s,{system:[y]},role);statement(s,[x]);
 const e=s.external[0],basis={result:'结算资料已补',settlement:'JS1',reason:'补提',ref:'JS1'};
 R.resolve(s,e.id,basis,role);
 assert.throws(()=>X.checkSubmitted(s,{settlements:[]}),/原结算已变更/);
 X.sync(s,{system:[y]},role);
 assert.equal(R.totals(s).unresolved,1);
 assert.equal(s.previousDecisions[0].ref,'JS1');
 X.sync(s,{system:[{...y,settlement:'JS2'}]},role);
 assert.equal(R.rows(s).length,1);assert.equal(R.totals(s).unresolved,0);
 assert.equal(s.system[0].settlement,'JS2');
});
test('有原订单的未付日报显示未提结算，补提时不清除已核实的票款差额',()=>{
 const s=blank(1),x={ref:'9991234567001',amount:1380,kind:'出票',date:s.from},y={...x,orderId:'ORDER',source:'日报'};
 X.sync(s,{system:[y]},role);
 assert.equal(statement(s,[{...x,amount:1480}]).matched,0);
 R.match(s,s.external[0].id,[{id:s.system[0].id,amount:1380}],role);
 assert(R.missingSettlement(s,R.rows(s)[0]));
 R.resolve(s,s.external[0].id,{result:'原单调整已核实',reason:'原票补差',ref:'GZ1'},role);
 X.sync(s,{system:[{...y,settlement:'JS1'}]},role);
 assert.equal(R.rows(s)[0].delta,100);assert.equal(R.rows(s)[0].resolution.ref,'GZ1');
 assert(!R.missingSettlement(s,R.rows(s)[0]));
 X.sync(s,{system:[{...y,amount:1480,settlement:'JS1'}]},role);
 assert.equal(s.previousDecisions[0].delta,100);assert.equal(s.previousDecisions[0].ref,'GZ1');
 assert(!s.matches[s.external[0].id]);
});
test('平台退款缺原扣款号只留待查，不能填客票号替代扣款号',()=>{
 const s=blank(2),x=X.demo(s)[2];
 R.addRows(s,'system',[x],role);
 assert.equal(statement(s,[{...x,original:''}]).matched,0);
 const r=R.rows(s)[0];assert.equal(r.issue,'原扣款不明');
 assert(!R.resolutionOptions(r).includes('原单调整已核实'));
});

function postedGroup(){
 const b=B.load(),k={receipts:[]},db=R.seed();
 const original=b.settlements.find(x=>x.internal&&!x.parent);
 const version=(sale,cost,period='2026-10')=>({version:1,lines:[{orderId:'HF-Y',sale,cost}],totals:{sale,cost},period,at:'2026-10-19'});
 Object.assign(original,{sentVersion:1,versions:[version(81000,80000)],state:'已结算'});
 const adjustment={...original,parent:original.id,kind:'调整',id:'HFJT-100',versions:[version(-500,-400)]};
 b.settlements.push(adjustment);
 return {b,k,db,original,adjustment,version,legal:{relation:'跨法人',sellerLegal:original.company,buyerLegal:original.customer}};
}
test('内部对账只归集已推送部分，账期、币种和接收公司分别核对',()=>{
 const {b,k,db,original,adjustment,version}=postedGroup();
 const queue=()=>X.internalQueue(db,b,k);
 assert.equal(queue().length,1);
 assert.deepEqual(queue()[0].system.map(x=>x.amount).sort((a,b)=>a-b),[-500,81000]);
 assert.equal(queue()[0].externalCost,79600);
 adjustment.sentVersion=0;
 assert.deepEqual(queue()[0].internalRefs,[original.id]);
 adjustment.sentVersion=1;adjustment.versions=[version(250,100,'2026-11')];
 const other='其他接收公司';
 b.settlements.push({...original,id:'HFJS-USD',currency:'USD'},{...original,id:'HFJS-OTHER',customer:other,receiver:other});
 assert.equal(queue().length,4);
 assert.equal(queue().find(x=>x.period==='2026-11').system[0].amount,250);
 original.sentVersion=0;
 assert.equal(queue().length,2);
});
test('内部对账保留原记录，不自动确账，同期后到的二次结算只增加新差额',()=>{
 const {b,k,db,original,adjustment,legal}=postedGroup();
 adjustment.sentVersion=0;
 const count=db.sheets.length,scope=X.internalQueue(db,b,k)[0];
 assert.equal(db.sheets.length,count);
 assert.throws(()=>X.startInternal(db,scope,{...legal,relation:''},role,b,k),/法人/);
 assert.equal(db.sheets.length,count);
 const s=X.startInternal(db,scope,legal,role,b,k);
 assert.equal(s.state,'待核对');assert.equal(s.external.length,0);
 assert.throws(()=>R.submit(s,role),/双方/);
 assert.throws(()=>X.startInternal(db,scope,legal,role,b,k),/已有对账单/);
 assert.equal(X.internalQueue(db,b,k).length,0);
 adjustment.sentVersion=1;
 assert.deepEqual(X.internalQueue(db,b,k)[0].internalRefs,[adjustment.id]);
 const late=X.startInternal(db,X.internalQueue(db,b,k)[0],legal,role,b,k);
 assert.deepEqual(late.system.map(x=>x.amount),[-500]);
 assert.deepEqual(X.internal(s,b,k).system.map(x=>x.ref),[original.id]);
 assert.equal(X.internalQueue(db,b,k).length,0);
});
test('已推送结算或接收版本变化时重核，旧接收版本不自动匹配',()=>{
 const {b,k,db,original,legal}=postedGroup();
 const scope=X.internalQueue(db,b,k)[0];
 k.receipts.push({id:original.id,accepted:{company:original.company,customer:original.customer,group:original.group,currency:original.currency,
   parts:[{id:original.id,amount:81000,period:'2026-10',version:2}]}});
 assert.throws(()=>X.startInternal(db,scope,legal,role,b,k),/已变化/);
 const fresh=X.internalQueue(db,b,k)[0],s=X.startInternal(db,fresh,legal,role,b,k);
 assert.deepEqual(s.matches,{});
 assert.equal(R.rows(s)[0].issue,'通行号或版本不符');
});

test('履约退回与未接收可区分，首次接收更新只匹配新增的同号同版同额记录',()=>{
 const {b,k,db,original,adjustment,legal}=postedGroup(),K=require('../shared/air-internal-cost-model');
 adjustment.sentVersion=0;
 const sent=K.source(b,original.id);
 k.receipts.push({id:original.id,rejected:{stamp:sent.stamp,note:'原单退回'}});
 const s=X.startInternal(db,X.internalQueue(db,b,k)[0],legal,role,b,k);
 assert.deepEqual(s.returnedRefs,[original.id]);
 k.receipts[0]={id:original.id,accepted:sent};
 X.sync(s,X.internal(s,b,k),role);
 assert.deepEqual(s.returnedRefs,[]);
 assert.equal(R.rows(s)[0].issue,'金额一致');
 R.unmatch(s,s.external[0].id,role);
 X.sync(s,X.internal(s,b,k),role);
 assert.deepEqual(s.matches,{});
});

test('日历待导入项不占用对账单，改账期名称不能重复包含已有交易日',()=>{
 const d=R.seed(),prior=d.sheets.length,slots=R.pendingPeriods(d);
 assert.equal(slots.length,1);assert.equal(slots[0].state,'待导入');assert.equal(d.sheets.length,prior);
 const original=sheet(2);
 assert.equal(R.scopeMatch(d,{...original,period:'另一个名称'}).exact.id,original.id);
 assert.throws(()=>R.create(d,{...original,period:'新账期',from:'2026-10-30',to:'2026-11-05'},role),/已有对账单/);
 assert.equal(R.scopeMatch(d,{...original,account:'其他账户'}).overlap.length,0);
});
test('资料不全时不把系统原单当成对方漏单，补齐后再按两侧逐笔判断',()=>{
 const s=blank(2),[a,b]=X.demo(s);
 R.addRows(s,'system',[a,b],role);
 assert(R.rows(s).every(r=>r.issue==='待补账单'&&!R.pending(r)));
 s.partial=true;R.addRows(s,'external',[a],role);R.suggest(s,role);
 assert.equal(R.rows(s).find(r=>!r.external).issue,'待补账单');
 assert.throws(()=>R.submit(s,role),/补齐待核账单/);
 s.partial=false;assert.equal(R.rows(s).find(r=>!r.external).issue,'平台缺记录');
});
test('同一期间导入已有终审单不覆盖，换日期重复原流水不落单',()=>{
 const d=R.seed(),s=R.get(d,'HFDZ20261017002'),rows=s.external;
 s.state='已确认';
 const before=R.copy(d);
 assert.throws(()=>X.importPurchase(d,s,{name:'重导',text:X.csv(rows),warnings:[]},role),/已有对账记录/);
 assert.deepEqual(d,before);
 const scope={account:s.account,kind:s.kind,currency:s.currency,partner:s.partner,company:s.company,period:'2026-11',from:'2026-11-01',to:'2026-11-30'};
 const out=X.importPurchase(d,scope,{name:'旧流水',warnings:[],text:X.csv([{...rows[0],period:scope.period,date:scope.from}])},role);
 assert.match(out.result.warnings.join(''),/其他账期已有交易/);assert.deepEqual(d,before);
});
