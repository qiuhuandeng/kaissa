/* 从已接收的邮轮名单收集实际上传的护照附件。 */
(function (root) {
  'use strict';
  const libraryUrl=new URL('vendor/jszip-3.10.1.min.js',document.currentScript.src).href;
  const safeName=value=>String(value||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').replace(/^\.+/,'').trim().slice(0,90);
  let zipScript;

  function zipLibrary(){
    if(root.caesarLoadLibrary)return root.caesarLoadLibrary('JSZip');
    if(root.JSZip)return Promise.resolve(root.JSZip);
    if(!zipScript){
      zipScript=new Promise((resolve,reject)=>{
        const script=document.createElement('script');
        script.src=libraryUrl;
        script.onload=()=>resolve(root.JSZip);
        script.onerror=()=>reject(Error('压缩组件无法加载，请重试'));
        document.head.append(script);
      }).catch(error=>{zipScript=null;throw error;});
    }
    return zipScript;
  }

  async function download(people,label){
    if(!people.some(person=>person.passportFile))throw Error('当前范围暂无已上传的护照');
    const Zip=await zipLibrary(),zip=new Zip();
    let count=0;
    for(const person of people){
      const file=person.passportFile;
      if(!file)continue;
      const blob=await root.CaesarCruisePurchase.openAttachment(file.id);
      if(!blob)continue;
      zip.file([person.id,person.name||'姓名待补',file.name].map(safeName).join('_'),blob);
      count++;
    }
    if(!count)throw Error('当前范围的护照附件无法读取');
    const result=await zip.generateAsync({type:'blob',compression:'DEFLATE'});
    const url=URL.createObjectURL(result),link=document.createElement('a');
    link.href=url;
    link.download=(safeName(label)||'邮轮名单')+'-护照.zip';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),2000);
    return {count,missing:people.length-count};
  }

  root.CaesarCruisePassportFiles={download};
})(window);
