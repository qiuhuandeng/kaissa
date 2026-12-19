(function(){'use strict';
window.createAirTicketEntryViews=function(ctx){
 const {M,root,open,close,section,facts,esc,amount,persist}=ctx,T=window.AirTicketEntry;
 let state=null;
 const btn=(s,a,id='',primary=false)=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-secondary')+'" data-ati="'+a+'" data-id="'+esc(id)+'">'+esc(s)+'</button>';
 const input=(label,key,value,type='text')=>'<label class="ao-field"><span>'+esc(label)+'</span><input name="'+key+'" type="'+type+'" value="'+esc(value??'')+'"></label>';
 const select=(label,key,value,options)=>'<label class="ao-field"><span>'+esc(label)+'</span><select name="'+key+'">'+options.map(s=>'<option '+(s===value?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>';
 const collect=()=>Object.fromEntries([...root.querySelectorAll('#ati-form [name]')].map(el=>[el.name,el.value]));
 function menu(mode){
  if(!mode)return '<span class="dropdown table-action-more"><button class="btn btn-secondary table-more-toggle" type="button" data-row-more aria-expanded="false" aria-haspopup="true">导入建单</button><span class="dropdown-menu action-dropdown-menu">'+
   '<button class="dropdown-item" type="button" data-ati="open" data-id="pnr">订座资料建单</button>'+
   '<button class="dropdown-item" type="button" data-ati="open" data-id="daily">BSP日报导入</button>'+
   '<button class="dropdown-item" type="button" data-ad="start">供应商确认单</button></span></span>';
  if(mode==='PDF账单')return '';
  if(mode==='供应商确认单')return '<button class="btn btn-primary" type="button" data-ad="start">导入确认单</button>';
  const booking=btn('订座资料建单','open','pnr');
  return mode==='日报'?booking+btn('导入日报','open','daily',true):booking;
 }
 function steps(){return '<ol class="ao-import-steps">'+['选择资料','核对数据','建单结果'].map((s,i)=>'<li class="'+(i+1===state.step?'current':i+1<state.step?'done':'')+'"><span>'+(i+1)+'</span>'+s+'</li>').join('')+'</ol>';}

 function table(head,rows,widths){return '<div class="table-wrap ati-table-wrap"><table class="ati-table"><colgroup>'+widths.map(w=>'<col'+(w?' style="width:'+w+'px"':'')+'>').join('')+'</colgroup><thead><tr>'+head.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';}
 function panel(body,footer){
  open(state.history?'历史账单预核':'订座资料建单',(state.history?'':steps())+body,footer);
  const d=root.querySelector('#ao-layer .drawer-modal');
  d.classList.add('ati-drawer');
  d.dataset.ticketEntry='true';
  d.dataset.importStage=String(state.step);
  if(state.step===3)root.querySelector('#ao-layer-footer [data-ao="close"]')?.remove();
  root.querySelector('#ao-layer .modal-body').scrollTop=0;
 }
 // 切换来源只切换本次抽屉中的资料，避免把上一份名单或报价带入另一份订座。
 const sources=new Map();
 function choose(kind){
  if(!T.kinds.some(([k])=>k===kind))kind='pnr';
  if(!sources.has(kind))sources.set(kind,{
   kind,step:1,text:T.sample,parsedText:T.sample,pnr:'QWERTY',system:'航信白屏',file:'',image:'',source:T.parse(T.sample),
   values:{customer:'华远科技有限公司',currency:'CNY',sale:3600,fare:2400,tax:360,cost:2760,supplier:'中国国际航空',carrier:'中国国际航空',basis:'客户确认报价（演示）'}
  });
  state=sources.get(kind);
  render();
 }
 function start(kind){
  if(kind==='daily'){ctx.daily();return;}
  choose(kind);
 }
 function source(){
  const tabs='<div class="tab-bar ati-sources" role="tablist" aria-label="订座资料来源">'+T.kinds.map(([kind,label])=>
   '<button type="button" role="tab" aria-selected="'+(kind===state.kind)+'" class="tab-item '+(kind===state.kind?'active':'')+'" data-ati="source" data-id="'+kind+'">'+label+'</button>'
  ).join('')+'</div>';
  let content='';
  if(state.kind==='pnr')content='<label class="ao-field"><span>订座文本（PNR）</span><textarea name="text" rows="10">'+esc(state.text)+'</textarea></label><p class="ao-muted">可粘贴多人、多航段和证件资料，下一步核对名单与报价。</p>';
  if(state.kind==='screen')content='<div class="ao-grid">'+input('订座编号','pnr',state.pnr)+select('订座系统','system',state.system,['航信白屏','Amadeus','其他订座系统'])+'</div><p class="ao-muted">未连接真实白屏系统。下一步显示预置名单和航段，可对照白屏修改。</p>';
  if(state.kind==='image')content='<label class="ao-import-upload"><input id="ati-file" type="file" accept="image/*"><strong>选择订座截图（可选）</strong><span>'+esc(state.file||'可直接核对预置资料')+'</span></label>'+
   (state.image?'<img class="ati-source-image" src="'+esc(state.image)+'" alt="所选订座截图，供人工对照">':'')+
   '<p class="ao-muted">未自动识别图片。下一步可对照截图修订预置资料。</p>';
  panel('<section class="ao-section">'+tabs+'<div id="ati-form">'+content+'</div></section>',btn('下一步：核对数据','next','',true));
 }
 function review(){

  const s=state.source;
  const people=table(['姓名 / 性别 / 手机号','英文姓名','证件类型','证件号码','出生日期','证件有效期'],s.people.map((p,i)=>'<tr>'+['name','english','docType','docNo','birth','expiry'].map(k=>'<td><input data-ati-person="'+i+'" data-ati-key="'+k+'" value="'+esc(p[k]||'')+'" type="'+(['birth','expiry'].includes(k)?'date':'text')+'">'+(k==='name'?['gender','phone'].map(f=>'<input aria-label="'+(f==='gender'?'性别':'手机号')+'" placeholder="'+(f==='gender'?'性别':'手机号')+'" data-ati-person="'+i+'" data-ati-key="'+f+'" value="'+esc(p[f]||'')+'">').join(''):'')+'</td>').join('')+'</tr>'),[170,150,100,0,140,140]);
  const legs=table(['航班','出发机场','到达机场','出发日期','时间','舱等 / 订座代码'],s.legs.map((l,i)=>'<tr>'+['flight','from','to','date','time','cabin'].map(k=>'<td><input data-ati-leg="'+i+'" data-ati-key="'+k+'" value="'+esc(l[k])+'" type="'+(k==='date'?'date':k==='time'?'time':'text')+'">'+(k==='cabin'?'<input aria-label="订座舱位代码" data-ati-leg="'+i+'" data-ati-key="bookingCode" value="'+esc(l.bookingCode||l.bookingClass||'')+'">':'')+'</td>').join('')+'</tr>'),[110,120,120,150,110,0]);
  panel((state.kind==='image'&&state.image?'<details class="ati-image-reference"><summary>对照订座截图 · '+esc(state.file)+'</summary><img class="ati-source-image" src="'+esc(state.image)+'" alt="所选订座截图，供人工对照"></details>':'')+(s.notes.length?'<p class="ao-muted">'+esc(s.notes.join('；'))+'</p>':'')+section('订座资料 · '+(state.kind==='screen'?state.system:T.kinds.find(([k])=>k===state.kind)[1]),'<div id="ati-form"><div class="ao-grid">'+input('订座编号','pnr',s.pnr)+input('结算客户','customer',state.values.customer)+select('币种','currency',state.values.currency,['CNY','USD','EUR'])+'</div></div>')+section('乘客名单 · '+s.people.length+'人',people+btn('添加乘客','add-person'))+section('航班行程 · '+s.legs.length+'段',legs+btn('添加航段','add-leg'))+section('票价与报价','<div class="ao-grid" id="ati-values">'+input('本单销售价','sale',state.values.sale,'number')+input('本单票价','fare',state.values.fare,'number')+input('本单税费','tax',state.values.tax,'number')+input('本单采购金额','cost',state.values.cost,'number')+input('供票供应商','supplier',state.values.supplier)+input('报价依据','basis',state.values.basis)+'</div>'),btn('上一步','previous')+btn('建立订单草稿','save','',true));
 }
 function systemAmount(r){return r.systemCost===null||r.systemCost===undefined?'待补':r.systemCurrency?amount(r.systemCost,r.systemCurrency):Number(r.systemCost).toLocaleString('zh-CN')+'（币种待核）';}
 function result(){if(state.kind==='pdf'){
  const r=state.result,c=T.statementCounts(r.rows);
  panel(section('账单预核结果',facts([['预核记录',r.id],['账期',r.meta.period],['结算账户',r.meta.account],['账单币种',r.meta.currency],['资料文件',r.file],['核对依据',r.fileNote||'历史预核记录'],['保存时间',r.time],['金额一致',c.same+'条'],['金额差异',c.different+'条'],['待匹配',c.unmatched+'条'],['其他待核',c.pending+'条']])+table(['票号 / 订单','账单金额','系统采购额','核对结果 / 差额','说明'],r.rows.map(x=>'<tr><td>'+esc(x.ticket)+'<span class="ao-line ao-muted">'+esc(x.order||'未匹配订单')+'</span></td><td>'+amount(x.amount,x.currency||r.meta.currency)+'</td><td>'+systemAmount(x)+'</td><td>'+esc(x.result)+'<span class="ao-line ao-muted">'+(x.delta===null?'—':amount(x.delta,x.currency||r.meta.currency))+'</span></td><td>'+esc(x.note||'—')+'</td></tr>'),[220,140,140,160,0])), btn('返回列表','finish','',true));return;
  }
  const {order:o,existing}=state.result,destination=T.orderEntry(o),fromList=root.dataset.page==='air-orders';
  const orderNumber=fromList?'':'<p class="ao-related">订单号　<a class="ao-link" href="air-order-detail.html?id='+encodeURIComponent(o.id)+'">'+esc(o.id)+'</a></p>';
  const detail=facts([...(fromList?[['订单号',o.id]]:[]),['结算客户',o.customer],['人数 / 航段',o.people.length+'人 / '+o.legs.length+'段'],['订座编号',o.bookingPnr],['订单状态',o.state],['本单销售价',amount(o.sale,o.currency)]]);
  const edit=fromList?'<a class="btn btn-secondary" href="'+esc(destination.href)+'">'+destination.label+'</a>':'';
  panel(section(existing?destination.title:'订单草稿已建立',orderNumber+detail),edit+btn('完成','finish','',true));
 }
 function record(id){const saved=(ctx.getData().ticketIntakes||[]).find(r=>r.kind==='pdf'&&r.id===id);if(!saved)throw Error('核对记录不存在');const result=T.statementRecord(ctx.getData(),saved);state={kind:'pdf',step:3,history:true,meta:result.meta,result};render();}
 function render(){if(state.step===1)source();else if(state.step===2)review();else result();}
 function read(){
  const v=collect();
  if(state.step===1){
   if(state.kind==='pnr')state.text=v.text??state.text;
   if(state.kind==='screen'){state.pnr=v.pnr;state.system=v.system;}
  }else if(!state.history){
   state.source.pnr=v.pnr;state.pnr=v.pnr;
   Object.assign(state.values,v);
   root.querySelectorAll('#ati-values [name]').forEach(e=>{state.values[e.name]=e.value;});
  }
 }
 function next(){
  read();
  if(state.kind==='pnr'&&state.text!==state.parsedText){
   state.parsedText=state.text;state.source=T.parse(state.text);
   if(!state.source.people.length||!state.source.legs.length){
    const d=T.parse(T.sample);
    if(!state.source.people.length)state.source.people=d.people;
    if(!state.source.legs.length)state.source.legs=d.legs;
    state.source.notes.push('未识别部分展示预置资料，请核对修改');
   }
  }
  if(state.kind==='screen')state.source.pnr=state.pnr;
  state.step=2;render();
 }
 function finish(){
  const kind=state?.kind;
  for(const src of sources.values())if(src.image)URL.revokeObjectURL(src.image);
  sources.clear();state=null;ctx.dirty(false);close(true);ctx.onReturn(kind);
 }
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-ati]');if(!b)return;e.preventDefault();
  const a=b.dataset.ati;
  try{
   if(a==='open'){start(b.dataset.id);return;}
   if(!state)return;
   if(a==='finish'){finish();return;}
   if(state.history)return;
   if(a==='source'){read();choose(b.dataset.id);return;}
   if(a==='previous'){read();state.step=1;render();return;}
   if(a==='next'){next();return;}
   if(a==='add-person'){read();state.source.people.push({...M.person('P'+Date.now(),'李梅'),no:String(state.source.people.length+1)});review();return;}
   if(a==='add-leg'){read();state.source.legs.push(M.leg());review();return;}
   if(a==='save'&&state.step===2){
    read();state.result=T.draft(ctx.getData(),state.source,state.values,state.kind);
    if(!state.result.existing)persist();
    ctx.dirty(false);state.step=3;render();
   }
  }catch(err){ctx.error(err.message);}
 });
 root.addEventListener('input',e=>{
  const x=e.target;if(!state||state.step!==2)return;
  const key=x.dataset.atiKey;
  if(x.dataset.atiPerson!==undefined)state.source.people[Number(x.dataset.atiPerson)][key]=x.value;
  if(x.dataset.atiLeg!==undefined)state.source.legs[Number(x.dataset.atiLeg)][key]=x.value;
 });
 root.addEventListener('change',e=>{
  if(state?.kind!=='image'||e.target.id!=='ati-file'||!e.target.files[0])return;
  const f=e.target.files[0];state.file=f.name;
  if(state.image)URL.revokeObjectURL(state.image);
  state.image=URL.createObjectURL(f);source();
 });

 return {menu,start,record,closeRequested(){if(!root.querySelector('#ao-layer.show [data-ticket-entry="true"]'))return false;finish();return true;}};
};
})();
