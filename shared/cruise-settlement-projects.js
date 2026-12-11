/* 邮轮团号的报表归属和只读项目汇总，沿用原团期结算金额。 */
(function(root){
  'use strict';
  const KEY='caissa.cruise.settlement-projects.v1';
  const example={code:'MED-WEST-261112',name:'理想号地中海西线'};
  const legacyGroups=new Set(['CZ20261112001','CZ20261112002']);
  const clean=value=>String(value??'').trim();
  const amount=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
  const round=value=>Math.round(value*100)/100;
  const compare=(a,b)=>a.localeCompare(b,'zh-CN');

  function read(){
    try{return JSON.parse(root.sessionStorage.getItem(KEY)||'{}')||{};}catch{return {};}
  }

  function projectFor(id,records=read()){
    return records[id]?.project===undefined?(legacyGroups.has(id)?example:null):records[id].project;
  }

  function choices(records=read()){
    const entries=new Map([[example.code,example]]);
    for(const entry of Object.values(records)){
      const project=entry.project;
      if(project)entries.set(project.code,project);
    }
    return [...entries.values()].sort((a,b)=>compare(a.name,b.name));
  }

  function assign(group,code,name){
    const records=read();
    code=clean(code).toUpperCase();name=clean(name);
    if(!group.id)throw Error('团号待核对');
    if(Boolean(code)!==Boolean(name))throw Error('请同时填写项目编号和项目名称');
    if(code.length>40||name.length>80)throw Error('项目编号或项目名称过长');
    const existing=choices(records).find(project=>project.code===code);
    if(existing&&existing.name!==name)throw Error('该项目编号已有名称「'+existing.name+'」，请核对后保存');
    const result=code?{code,name}:null;
    records[group.id]={snapshot:group,project:result};
    root.sessionStorage.setItem(KEY,JSON.stringify(records));
    return result;
  }

  function record(group){
    const records=read(),prior=records[group.id];
    if(!projectFor(group.id,records))return;
    records[group.id]={...prior,snapshot:group};
    root.sessionStorage.setItem(KEY,JSON.stringify(records));
  }

  function groups(voyages,records=read()){
    const known=new Map();
    for(const voyage of voyages){
      for(const group of voyage.groups){
        const prior=known.get(group.id);
        if(prior){
          if(prior.voyage!==voyage.voyage||prior.company!==group.company||prior.currency!==group.currency)prior.conflict=true;
          continue;
        }
        known.set(group.id,{...group,voyage:voyage.voyage,date:voyage.date,receivable:group.income,settlementNo:group.settlement==='已结算'?'JS-'+group.id:''});
      }
    }
    for(const {snapshot} of Object.values(records)){
      if(!snapshot?.id)continue;
      const prior=known.get(snapshot.id);
      if(!prior||(!prior.conflict&&prior.settlement!=='已结算'))known.set(snapshot.id,{...prior,...snapshot});
    }
    return [...known.values()].map(group=>({...group,project:projectFor(group.id,records)})).filter(group=>group.project);
  }

  function summarize(rows){
    const buckets=new Map();
    for(const row of rows){
      const key=JSON.stringify([row.project.code,row.company,row.currency]);
      if(!buckets.has(key))buckets.set(key,{project:row.project,company:row.company,currency:row.currency,groups:[]});
      buckets.get(key).groups.push(row);
    }
    return [...buckets.values()].map(bucket=>{
      const settled=bucket.groups.filter(row=>row.settlement==='已结算');
      const complete=settled.filter(row=>row.company&&row.currency&&row.costConfirmed&&!row.conflict&&amount(row.income)!==null&&amount(row.cost)!==null);
      const income=complete.length?round(complete.reduce((sum,row)=>sum+row.income,0)):null;
      const cost=complete.length?round(complete.reduce((sum,row)=>sum+row.cost,0)):null;
      return {...bucket,settled:settled.length,counted:complete.length,income,cost,profit:cost===null?null:round(income-cost)};
    });
  }

  function paint(host,group){
    const E=root.CaesarCruisePurchase.esc;
    const block=document.createElement('div');
    block.className='description-item cruise-project-assignment';
    block.innerHTML='<div class="description-label">报表项目</div><div class="description-value" data-cruise-project-value></div>';
    host.append(block);
    const value=block.querySelector('[data-cruise-project-value]');
    function summary(){
      const current=projectFor(group.id);
      value.innerHTML=(current?E(current.code+' · '+current.name):'未归项目')+' <button class="link-primary" type="button" data-project-edit>'+(current?'调整':'关联项目')+'</button>';
      value.querySelector('[data-project-edit]').onclick=editor;
    }
    function editor(){
      const current=projectFor(group.id),projects=choices();
      value.innerHTML='<div class="cruise-project-fields"><label class="form-label">项目编号<input class="form-control" name="project-code" list="cruiseSettlementProjectChoices" maxlength="40" value="'+E(current?.code||'')+'"></label><datalist id="cruiseSettlementProjectChoices">'+projects.map(p=>'<option value="'+E(p.code)+'">'+E(p.name)+'</option>').join('')+'</datalist><label class="form-label">项目名称<input class="form-control" name="project-name" maxlength="80" value="'+E(current?.name||'')+'"></label><button class="btn btn-primary" type="button" data-project-save>保存归属</button><button class="btn btn-secondary" type="button" data-project-cancel>取消</button></div><span class="form-error" role="alert" hidden></span>';
      const code=value.querySelector('[name=project-code]'),name=value.querySelector('[name=project-name]');
      code.onchange=()=>{const existing=projects.find(p=>p.code===clean(code.value).toUpperCase());if(existing)name.value=existing.name;};
      value.querySelector('[data-project-save]').onclick=()=>{
        try{assign(group,code.value,name.value);summary();root.caesarUI?.toast('项目归属已保存');}
        catch(error){const message=value.querySelector('[role=alert]');message.hidden=false;message.textContent=error.message;}
      };
      value.querySelector('[data-project-cancel]').onclick=summary;
      code.focus();
    }
    summary();
  }

  root.CruiseSettlementProjects={projectFor,choices,assign,record,groups,summarize,paint};
})(typeof window==='undefined'?globalThis:window);
