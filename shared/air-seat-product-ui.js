// 产品查看采购到期节点及历史待定席位。
(function(){
  'use strict';
  function render(){
    const Q=window.AirSeatRequests,requests=Q.load(),inventory=window.AirInventory.load();
    document.querySelectorAll('tr[data-route-type="参团游"]').forEach(tr=>{
      const id=tr.dataset.routeCode.split('-')[1];
      if(!Q.product(id))return;
      tr.querySelectorAll('[data-seat-request]').forEach(x=>x.remove());
      const link=(text,href,cls)=>{
        const a=document.createElement('a');
        a.dataset.seatRequest=id;a.textContent=text;a.href='../tour/'+href;a.className=cls;return a;
      };
      const cell=tr.querySelector('.product-route-plan-cell');
      const prompts=requests.filter(r=>r.productId===id&&Q.totals(r).pending).map(r=>({due:Q.totals(r).due,
        label:Q.totals(r).pending+' 席待取舍',href:'resource-procurement-inventory.html?kind=air&history='+encodeURIComponent(r.id)}));
      inventory.filter(r=>(r.requestProduct||r.preProduct)===id&&r.status==='执行中').forEach(r=>{
        const payment=r.payments.find(p=>Number(p.paid||0)<p.amount);
        if(payment)prompts.push({due:payment.date,label:payment.name+'截止',href:'resource-procurement-inventory.html?kind=air&contractNo='+r.id+'&view=payments'});
      });
      prompts.sort((a,b)=>a.due.localeCompare(b.due)).forEach(x=>{
        const stage=window.AirInventory.deadlineState(x.due,false,Q.today());
        const a=link(x.label+' · '+x.due+(stage==='未到期'?'':' · '+stage),x.href,'table-action-primary');
        a.style.display='block';cell?.append(a);
      });
    });
  }
  render();
  window.addEventListener('pageshow',e=>{if(e.persisted)render();});
})();
