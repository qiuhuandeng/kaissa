'use strict';
/* 外部团队订单的分批名单。修正和追加都写回当前编辑中的订单，随原单保存。 */
window.createTeamOrderRoster=function({root,get,open,button,esc,changed,error}){
  const T=window.AirTeams,X=window.AirOrdersExcel,C=window.AirCharterOrder;
  let rows,file,batchId;
  function history(o){
    return (o.rosterBatches||[]).map(b=>'<div class="ao-toolbar"><span>'+esc(b.file)+'　已导入 '+b.accepted+' 人'+
      (b.excluded?'　已排除 '+b.excluded+' 行':'')+'</span>'+
      (b.pending.length?button('修正剩余 '+b.pending.length+' 行','roster-open',b.id):'')+'</div>').join('');
  }
  function start(id){
    const o=get(),batch=o.rosterBatches?.find(b=>b.id===id);
    batchId=id;
    file=batch?.file||'团队名单（演示）';
    rows=batch?window.AirOrders.copy(batch.pending):[0,1].map((n,i)=>({
      ...T.examplePerson(o.people.length+n,'MD'),origin:o.legs[0]?.from||'PEK',sourceRow:i+2
    }));
    preview();
  }
  function preview(){
    const checked=T.previewOrder(get(),rows),count=checked.filter(p=>!p.reason).length;
    const select=batchId?'':'<div class="ao-toolbar"><label class="btn btn-secondary ao-file-picker">选择名单文件<input type="file" aria-label="选择名单" accept=".xlsx,.csv" id="ao-team-file"></label>'+
      button('下载模板','roster-template')+'</div>';
    const grid='<div class="table-wrap ao-team-preview"><table><thead><tr><th>行</th><th>核对结果</th>'+
      C.importHeaders.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+checked.map((p,i)=>
        '<tr'+(p.reason?' data-problem':'')+'><td>'+esc(p.sourceRow)+'</td><td>'+esc(p.reason||'可导入')+'</td>'+C.importFields.map((k,j)=>
        '<td><input data-row="'+i+'" name="'+k+'" aria-label="'+p.sourceRow+' · '+C.importHeaders[j]+'" value="'+esc(p[k])+'"></td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    open(batchId?'修正团队名单':'导入团队名单',select+'<p>'+esc(file)+'　可导入 '+count+' 人　待修正 '+(checked.length-count)+' 行</p>'+grid+
      '<p class="ao-muted">新乘客追加到本单。待修正行随名单保存，不计入乘客人数。</p>',
      button('重新核对','roster-preview')+(checked.some(p=>p.reason==='证件重复')?button('排除重复并导入','roster-skip'):'')+
      button('确认导入','roster-apply','',true));
    root.querySelector('#ao-layer .drawer-modal').classList.add('ao-charter-import-drawer');
    const input=root.querySelector('#ao-team-file');
    if(input)input.onchange=async()=>{
      const f=input.files[0];if(!f)return;
      const actions=root.querySelectorAll('#ao-layer-footer [data-ao^="roster-"]');
      actions.forEach(b=>b.disabled=true);
      try{
        const incoming=await X.readRoster(f);
        if(!incoming.length)throw Error('未读到旅客，请核对表头。当前名单保持不变');
        if(input.isConnected&&input.files[0]===f){file=f.name;rows=incoming;preview();}
      }catch(e){if(input.isConnected)error(e.message);}
      finally{actions.forEach(b=>b.disabled=false);}
    };
  }
  function action(a,id){
    if(a==='roster-open')return start(id);
    if(a==='roster-template')return X.download('团队名单.xlsx',[],null,[C.importHeaders]).catch(e=>error(e.message));
    for(const el of root.querySelectorAll('.ao-team-preview input'))rows[el.dataset.row][el.name]=el.value.trim();
    if(a==='roster-preview')return preview();
    const {batch,added}=T.appendOrder(get(),rows,file,batchId,a==='roster-skip');
    changed();
    open('名单导入结果','<p>'+esc(batch.file)+'</p><p>本次新增 '+added+' 人　待修正 '+batch.pending.length+' 行　已排除 '+batch.excluded+' 行</p>'+
      '<p class="ao-muted">本单共 '+get().people.length+' 人。'+(root.dataset.page==='air-orders'?'返回名单后点「保存名单」。':'请保存草稿或提交订单。')+'</p>',
      batch.pending.length?button('修正剩余行','roster-open',batch.id,true):'');
    root.querySelector('#ao-layer-footer [data-ao=close]').textContent='返回名单';
  }
  return {history,action};
};
