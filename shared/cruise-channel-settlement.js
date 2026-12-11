/* Order-level cruise settlement figures in the existing channel settlement workbench. */
(function (root) {
  'use strict';
  const params=new URLSearchParams(root.location.search);
  if(params.get('view')!=='cruise')return;
  const view=document.getElementById('cruiseChannelSettlement');
  if(!view)return;

  const orders=root.CruiseOrderMainflow;
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
  const money=value=>value==null?'—':orders.money(value);
  const keyword=document.getElementById('cruiseChannelKeyword');
  const status=document.getElementById('cruiseChannelState');
  const rows=document.getElementById('cruiseChannelRows');
  const exportButton=document.getElementById('exportCruiseChannel');
  const form=document.getElementById('cruiseChannelFilters');
  let visible=[];

  function records() {
    return Object.values(orders.read().orders||{}).filter(order=>orders.isCruise(order)&&
      !/^(草稿|已取消|已作废|已关闭|已退订|已退团|已退款|已终止)$/.test(order.orderStatus))
      .map(order=>{
        const quote=root.CruiseOrderServices.settlement(order);
        const confirmed=/^已(确认|出团|回团|完成|结算)$/.test(order.orderStatus);
        const state=quote.total==null?'待核价':confirmed&&!quote.conflict?'可结算':'待确认';
        return {no:order.orderNo,product:order.productName||'—',schedule:order.sourceNo||'—',quote,state};
      }).sort((first,second)=>second.no.localeCompare(first.no));
  }

  function render() {
    const search=keyword.value.trim().toLowerCase();
    visible=records().filter(row=>(!status.value||row.state===status.value)&&
      (!search||[row.no,row.product,row.schedule,row.quote.party].some(value=>value.toLowerCase().includes(search))));
    rows.innerHTML=visible.map(row=>{
      const {no,product,schedule,quote,state}=row;
      const detail='../sales/orders-detail.html?'+new URLSearchParams({type:'cruise',orderNo:no,tab:'receivable'});
      return '<tr><td><strong>'+escape(no)+'</strong><br>'+escape(product)+'</td><td>'+escape(schedule)+
        '</td><td>'+escape(quote.party||'待确认')+'</td><td>'+money(quote.gross)+'</td><td>'+money(quote.rebate)+
        '</td><td>'+money(quote.total)+'</td><td>'+escape(state)+'</td><td class="sticky-action"><a href="'+escape(detail)+'">详情</a></td></tr>';
    }).join('')||'<tr><td colspan="8">暂无符合条件的邮轮订单</td></tr>';
    document.getElementById('cruiseChannelCount').textContent='共 '+visible.length+' 笔订单';
    exportButton.disabled=!visible.length;
  }

  function exportRows() {
    const heads=['订单号','产品','团期','结算对象','船票结算','单房差结算','附加费结算','返点前结算','返点扣减','公司到手','返点依据','核价状态'];
    const data=visible.map(({no,product,schedule,quote,state})=>[no,product,schedule,quote.party,quote.fare,quote.single,quote.addons,
      quote.gross,quote.rebate,quote.total,quote.rebateDetails.map(row=>[root.CaesarCruiseInventory.rebateLabel(row),row.request].filter(Boolean).join(' / ')).join('；'),state]);
    const cell=value=>'"'+String(value??'').replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"';
    const csv='\uFEFF'+[heads,...data].map(row=>row.map(cell).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');
    link.href=url;
    link.download='邮轮订单结算明细.csv';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
  }

  document.querySelector('[data-list-surface]').hidden=true;
  view.hidden=false;
  keyword.value=params.get('orderNo')||'';
  form.addEventListener('submit',event=>{event.preventDefault();render();});
  form.addEventListener('reset',event=>{event.preventDefault();keyword.value='';status.value='';render();});
  status.addEventListener('change',render);
  exportButton.addEventListener('click',exportRows);
  root.addEventListener('pageshow',render);
  render();
})(window);
