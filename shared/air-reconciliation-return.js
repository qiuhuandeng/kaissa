/* 仅从对账差异或供应商确账过来时，在原导航保留本期返回位置。 */
(function(){
  const p=new URLSearchParams(location.search),id=p.get('recon'),supplier=p.get('fromSupplier');
  if(!id&&!supplier)return;
  const link=document.createElement('a');
  link.className='btn btn-secondary';
  link.textContent=supplier?'返回供应商对账':'返回本期对账';
  link.href=supplier?'../finance/air-reconciliation.html?kind=供应商账单&statement='+encodeURIComponent(supplier):
   '../finance/air-reconciliation.html?'+new URLSearchParams({id,kind:p.get('reconKind')||'BSP账单',line:p.get('reconLine')||'',
     keyword:p.get('search')||'',state:p.get('state')||'',currency:p.get('currency')||'',result:p.get('result')||'',find:p.get('find')||''});
  const place=()=>document.querySelector('.topbar .breadcrumb')?.after(link);
  if(document.readyState==='complete')place();else window.addEventListener('load',place,{once:true});
})();
