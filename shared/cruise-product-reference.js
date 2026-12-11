(function () {
  'use strict';
  var R=window.CaesarCruiseResources;
  if(!R)return;
  var e=R.escape;
  var applyCurrent;

  function portValue(value) {
    var name=String(value||'').trim();
    return R.ports.find(function(port){
      return [port.id,port.name,port.english,port.city].includes(name)||port.name.replace(/港$/,'')===name;
    })?.id||name;
  }
  function portLabel(value){
    return R.ports.some(function(port){return port.id===value;})?R.portName(value):value||'海上日';
  }
  function setPort(field,value){
    if(!field||!value)return;
    var id=portValue(value);
    if(field.tagName==='SELECT'&&!Array.from(field.options).some(function(option){return option.value===id;}))field.add(new Option(portLabel(id),id));
    field.value=field.tagName==='SELECT'?id:portLabel(id);
  }
  function storeKey(){
    var query=new URLSearchParams(location.search);
    return 'caissa.cruise.product-lines.'+(query.get('productId')||query.get('id')||query.get('productName')||query.get('routeCode')||'ideal');
  }

  function mount(page) {
    var shipSelect=page.querySelector('#lineShipName');
    if(!shipSelect) return;
    if(page.cruiseReferenceCleanup)page.cruiseReferenceCleanup();
    var selectedShip='glory';
    var dayList=page.querySelector('#lineItinerarySection .route-day-list');
    var dayTemplate=dayList.firstElementChild.cloneNode(true);
    var stored={};
    try{stored=JSON.parse(sessionStorage.getItem(storeKey())||'{}');}catch(error){}
    var lines=Object.assign(Object.create(null),stored.lines);
    var planFields=['supplierLineName','lineCruiseLineCode','planFeature','itineraryDraft','shoreIncluded','embarkService','prePostTraffic','prePostResource','prePostHotel','childPolicy','taxIncluded','includeFee','excludeFee','cruiseShoreCode','cruiseShoreContent'];
    var media=window.CaesarCruiseProductMedia?.mount(page);
    var files=[];
    shipSelect.innerHTML=R.ships.map(function(s){return '<option value="'+s.id+'"'+(s.id===selectedShip?' selected':'')+'>'+e(s.name)+'</option>';}).join('');
    function portSelect(id,selected){var old=document.getElementById(id);var replacement=document.createElement('select');replacement.id=id;replacement.className=old.className;replacement.innerHTML=R.portOptions(selected);old.replaceWith(replacement);}
    portSelect('lineHomePort','barcelona');portSelect('lineBoardingPort','barcelona');portSelect('lineDisembarkPort','barcelona');
    document.getElementById('lineRoutePorts').readOnly=true;
    shipSelect.closest('.form-group').insertAdjacentHTML('afterend','<div class="form-group"><label class="form-label" for="lineCruiseTemplate">邮轮模板</label><select id="lineCruiseTemplate" class="form-control"></select></div>');
    var basic=page.querySelector('#lineBasicSection .route-field-grid');
    basic.insertAdjacentHTML('beforeend','<details class="route-field-full cruise-reference-summary" id="lineShipReference"><summary>船舶介绍与资料</summary><div id="lineShipReferenceBody"></div></details>');
    var itinerary=page.querySelector('#lineItinerarySection');
    itinerary.querySelector('.route-field-grid').insertAdjacentHTML('beforeend','<div class="form-group"><label class="form-label" for="cruiseShoreCode">岸上方案编号</label><input id="cruiseShoreCode" class="form-control" value="A"></div><div class="form-group route-field-full"><label class="form-label" for="cruiseShoreContent">本方案岸上行程</label><textarea id="cruiseShoreContent" class="form-control" rows="2">马赛精选观光、热那亚老城游览；全单采用同一方案。</textarea></div><div class="form-group route-field-full"><label class="form-label">本方案已含服务</label><div class="cruise-plan-services">'+window.CaesarCruiseSalesRules.templates.map(function(t){return '<label><input type="checkbox" data-plan-included="'+t.id+'"'+(['transfer','insurance'].includes(t.id)?' checked':'')+'> '+e(t.name)+'</label>';}).join('')+'</div></div>');
    itinerary.querySelector('.route-itinerary-draft').insertAdjacentHTML('afterend','<div class="form-group"><label class="form-label">行程文档（PDF / Word）<input type="file" id="lineCruisePdf" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"></label><div id="lineCruisePdfFiles" class="cruise-resource-files"></div></div>');
    dayList.insertAdjacentHTML('afterend','<button class="btn btn-secondary btn-sm" type="button" data-cruise-add-day>新增一天</button>');
    function ship(){return R.ships.find(function(s){return s.id===selectedShip;});}
    function renderReference(){var s=ship();document.getElementById('lineShipReferenceBody').innerHTML='<p class="text-muted">采用资料：'+e(s.name)+' · '+e(s.version)+'</p><div class="cruise-resource-media"><a href="'+e(R.previewUrl(s.image))+'" target="_blank" rel="noopener"><img src="'+e(s.image)+'" alt="'+e(s.imageName)+'"></a><div><p>'+e(s.description)+'</p><p>'+e(s.facilities)+'</p><p>'+e(s.policy)+'</p></div></div><div class="cruise-resource-files">'+s.attachments.map(function(f){return '<a href="'+e(R.previewUrl(f.url))+'" target="_blank" rel="noopener">'+e(f.name)+'</a>';}).join('')+'</div>';}
    function templateOptions(){document.getElementById('lineCruiseTemplate').innerHTML='<option value="">选择可复用模板</option>'+R.routes.filter(function(r){return r.ship===selectedShip;}).map(function(r){return '<option value="'+r.id+'">'+e(r.name+' · '+r.duration)+'</option>';}).join('');}
    function cabinRow(c){return '<tr><td><input class="form-control" aria-label="舱型名称" value="'+e(c.name)+'"><input class="form-control" aria-label="船方舱型代码" data-cruise-code value="'+e(c.code)+'"></td><td><select class="form-control">'+R.options(['无窗','海景窗','阳台'],c.view)+'</select></td><td><input class="form-control" aria-label="标准入住" type="number" value="'+c.standard+'"></td><td><input class="form-control" aria-label="最大入住" type="number" value="'+c.maximum+'"></td><td><select class="form-control">'+R.options(['支持','不支持'],c.extra)+'</select></td><td><select class="form-control">'+R.options(['支持','需确认','不支持'],c.child)+'</select></td><td><button class="table-link danger" type="button" data-remove-row>删除</button></td></tr>';}
    function renderCabins(){var table=document.getElementById('cabinMatrix');table.closest('.table-wrap').classList.add('cruise-reference-table');table.querySelector('th').textContent='舱型名称／船方代码';table.querySelector('tbody').innerHTML=ship().cabins.map(cabinRow).join('');}
    function upgradeDay(card,data){
      var main=card.querySelector('.route-itinerary-main'),side=card.querySelector('.route-itinerary-side');
      main.insertAdjacentHTML('afterbegin','<label class="form-label">行程段<select class="form-control" data-cruise-segment><option>船上</option><option>陆地</option></select></label><label class="form-label">港口／海上日<select class="form-control" data-cruise-port>'+R.portOptions(portValue(data.port),true)+'</select></label><span class="text-muted" data-cruise-timezone></span>');
      main.querySelector('[data-cruise-segment]').value=data.segment==='陆地'?'陆地':'船上';
      setPort(main.querySelector('[data-cruise-port]'),data.port);
      main.querySelector('textarea').value=data.text||'';
      var old=side.querySelector('input');var oldLabel=old.previousElementSibling;
      oldLabel.textContent='到港时间';old.type='time';old.value=data.arrival||'';old.setAttribute('data-cruise-arrival','');
      old.insertAdjacentHTML('afterend','<label class="route-itinerary-label">离港时间</label><input class="form-control" type="time" data-cruise-departure value="'+e(data.departure)+'"><label><input type="checkbox" data-cruise-overnight'+(data.overnight?' checked':'')+'> 过夜停靠</label>');
      var meal=side.querySelector('input:not([type=time]):not([type=checkbox])');if(meal&&data.meal)meal.value=data.meal;
      card.insertAdjacentHTML('beforeend','<div class="cruise-stop-actions"><button class="table-link" type="button" data-cruise-day-up>上移</button><button class="table-link danger" type="button" data-cruise-day-remove>删除</button></div>');
    }
    function readDays(){return Array.from(dayList.children).map(function(c){return {segment:c.querySelector('[data-cruise-segment]').value,port:c.querySelector('[data-cruise-port]').value,arrival:c.querySelector('[data-cruise-arrival]').value,departure:c.querySelector('[data-cruise-departure]').value,overnight:c.querySelector('[data-cruise-overnight]').checked,text:c.querySelector('textarea').value,meal:c.querySelector('.route-itinerary-side input:not([type=time]):not([type=checkbox])').value};});}
    function syncDays(derive){
      var days=readDays();
      Array.from(dayList.children).forEach(function(c,i){c.querySelector('.route-day-index').textContent='D'+(i+1);var noPort=!days[i].port||days[i].segment==='陆地';var p=R.ports.find(function(p){return p.id===days[i].port;});c.querySelector('[data-cruise-timezone]').textContent=p&&!noPort?'当地时间 · '+p.timezone:'';c.querySelectorAll('[type=time],[data-cruise-overnight]').forEach(function(el){el.disabled=noPort;if(noPort){if(el.type==='checkbox')el.checked=false;else el.value='';}});});
      if(derive){
        updateDuration('sailingDays',days.filter(day=>day.segment!=='陆地').length);
        updateDuration('durationDays',days.length);
        updateDuration('durationNights',Math.max(0,days.length-1));
      }
      document.getElementById('lineRoutePorts').value=days.filter(day=>day.segment!=='陆地').map(function(d){return portLabel(d.port);}).join(' / ');
    }
    var durationFields=['sailingDays','durationDays','durationNights'];
    function updateDuration(id,value,explicit){
      var field=page.querySelector('#'+id);
      if(!field||(!explicit&&field.dataset.cruiseEntered))return;
      field.value=value;
      if(explicit)field.dataset.cruiseEntered='true';
    }
    durationFields.forEach(function(id){
      page.querySelector('#'+id)?.addEventListener('input',function(ev){ev.target.dataset.cruiseEntered='true';});
    });
    function renderDays(days,derive){dayList.replaceChildren();days.forEach(function(d){var c=dayTemplate.cloneNode(true);upgradeDay(c,d);dayList.appendChild(c);});syncDays(derive);}
    var initialCards=Array.from(dayList.children);initialCards.forEach(function(c,i){upgradeDay(c,{port:i?'marseille':'barcelona',text:c.querySelector('textarea').value,arrival:i?'08:00':'',departure:'18:00'});});R.routes.find(function(r){return r.id==='glory-west';}).days.slice(initialCards.length).forEach(function(d){var c=dayTemplate.cloneNode(true);upgradeDay(c,d);dayList.appendChild(c);});syncDays(true);
    // Confirmation only protects replacement of edits, not normal form progression.
    var modal=document.getElementById('cruiseReferenceConfirm');
    if(!modal){document.body.insertAdjacentHTML('beforeend','<div class="modal-overlay" id="cruiseReferenceConfirm" hidden><section class="modal modal-sm" role="dialog" aria-modal="true" aria-labelledby="cruiseReferenceConfirmTitle"><div class="modal-header"><h3 id="cruiseReferenceConfirmTitle" class="modal-title">确认更换资料</h3></div><div class="modal-body"><p id="cruiseReferenceConfirmText"></p></div><div class="modal-footer"><button class="btn btn-secondary" type="button" data-cruise-replace-cancel>取消</button><button class="btn btn-primary" type="button" data-cruise-replace-confirm>确认更换</button></div></section></div>');modal=document.getElementById('cruiseReferenceConfirm');}
    function confirmReplacement(text,yes,no){document.getElementById('cruiseReferenceConfirmText').textContent=text;window.caesarUI.openLayer(modal);modal.querySelector('[data-cruise-replace-confirm]').onclick=function(){window.caesarUI.closeLayer(modal);yes();};modal.querySelector('[data-cruise-replace-cancel]').onclick=function(){window.caesarUI.closeLayer(modal);no();};}
    shipSelect.addEventListener('change',function(){var next=shipSelect.value;shipSelect.value=selectedShip;confirmReplacement('更换船只将带入对应船舶资料和舱型，替换当前舱型编辑。',function(){selectedShip=next;shipSelect.value=next;renderReference();renderCabins();templateOptions();document.getElementById('lineHomePort').value=ship().home;},function(){});});
    document.getElementById('lineCruiseTemplate').addEventListener('change',function(ev){var select=ev.target,id=select.value;select.value='';if(!id)return;var r=R.routes.find(function(r){return r.id===id;});confirmReplacement('采用“'+r.name+'”将替换当前港口和逐日航程。',function(){durationFields.forEach(function(id){delete page.querySelector('#'+id).dataset.cruiseEntered;});renderDays(R.clone(r.days),true);select.value=id;var ports=r.days.filter(function(d){return d.port;});setPort(page.querySelector('#lineBoardingPort'),ports[0]?.port);setPort(page.querySelector('#lineDisembarkPort'),ports.at(-1)?.port);},function(){});});
    function onPageClick(ev){
      if(!page.querySelector('#lineShipName'))return;
      var t=ev.target;
      if(t.closest('[data-cruise-add-day]')){var c=dayTemplate.cloneNode(true);upgradeDay(c,{port:'',text:'海上巡游，船上自由活动。'});dayList.appendChild(c);syncDays(true);}
      if(t.closest('[data-cruise-day-remove]')){t.closest('.route-day-card').remove();syncDays(true);}
      if(t.closest('[data-cruise-day-up]')){var c=t.closest('.route-day-card');if(c.previousElementSibling)dayList.insertBefore(c,c.previousElementSibling);syncDays();}
      if(t.closest('[data-add-row="#cabinMatrix"]')){ev.preventDefault();var c=R.clone(ship().cabins[0]);c.name='新舱型';c.code='NEW';document.querySelector('#cabinMatrix tbody').insertAdjacentHTML('beforeend',cabinRow(c));}
      var plan=t.closest('[data-plan-switch]');
      if(plan){var current=page.querySelector('[data-plan-switch].active');if(current&&current!==plan){lines[current.dataset.planName]=snapshot();restore(lines[plan.dataset.planName]||defaultForPlan(plan.dataset.planName));}}
    }
    page.addEventListener('click',onPageClick);
    page.cruiseReferenceCleanup=function(){page.removeEventListener('click',onPageClick);};
    dayList.addEventListener('change',function(ev){syncDays(ev.target.matches('[data-cruise-segment]'));});
    function renderFiles(){
      page.querySelector('#lineCruisePdfFiles').replaceChildren(...files.map(function(file){
        var link=document.createElement('a');link.href=file.url;link.target='_blank';link.rel='noopener';link.textContent=file.name;
        return link;
      }));
    }
    page.querySelector('#lineCruisePdf').addEventListener('change',function(ev){
      var file=ev.target.files[0];
      if(!file)return;
      files=[{name:file.name,url:URL.createObjectURL(file)}];
      renderFiles();
      media?.addItinerary(file).catch(function(){window.caesarUI?.toast('行程附件暂未保存，请稍后重试');});
    });
    function snapshot(){
      var controls=Array.from(page.querySelectorAll('#cabinMatrix tbody tr'));
      return {
        ship:selectedShip,fields:['lineHomePort','lineBoardingPort','lineDisembarkPort','lineCruiseTemplate'].map(function(id){return page.querySelector('#'+id).value;}),
        days:readDays(),duration:durationFields.map(function(id){var field=page.querySelector('#'+id);return {value:field.value,entered:field.dataset.cruiseEntered};}),
        cabins:controls.map(function(row){return Array.from(row.querySelectorAll('input,select'),function(el){return el.value;});}),
        files:files.slice(),planFields:planFields.map(function(id){return page.querySelector('#'+id)?.value??null;}),
        included:Array.from(page.querySelectorAll('[data-plan-included]:checked'),function(f){return f.dataset.planIncluded;})
      };
    }
    function restore(s){
      selectedShip=R.ships.some(function(row){return row.id===s.ship;})?s.ship:selectedShip;
      shipSelect.value=selectedShip;renderReference();templateOptions();
      ['lineHomePort','lineBoardingPort','lineDisembarkPort'].forEach(function(id,i){setPort(page.querySelector('#'+id),s.fields[i]);});
      page.querySelector('#lineCruiseTemplate').value=s.fields[3]||'';
      renderDays(s.days||[],false);
      durationFields.forEach(function(id,i){
        var field=page.querySelector('#'+id),item=s.duration?.[i];
        if(item){field.value=item.value;if(item.entered)field.dataset.cruiseEntered='true';else delete field.dataset.cruiseEntered;}
      });
      if(s.cabins){
        page.querySelector('#cabinMatrix tbody').innerHTML=s.cabins.map(function(row){return cabinRow({name:row[0],code:row[1],view:row[2],standard:row[3],maximum:row[4],extra:row[5],child:row[6]});}).join('');
      }
      files=s.files||[];renderFiles();page.querySelector('#lineCruisePdf').value='';
      planFields.forEach(function(id,i){var f=page.querySelector('#'+id);if(f&&s.planFields?.[i]!=null)f.value=s.planFields[i];});
      page.querySelectorAll('[data-plan-included]').forEach(function(f){f.checked=s.included?.includes(f.dataset.planIncluded);});
    }
    templateOptions();renderReference();renderCabins();
    var initialReference=snapshot();
    function defaultForPlan(name){var state=R.clone(initialReference);if(/B方案/.test(name)){state.planFields[planFields.indexOf('cruiseShoreCode')]='B';state.planFields[planFields.indexOf('cruiseShoreContent')]='各港自由活动，不含成套岸上观光；单港项目可另选。';state.planFields[planFields.indexOf('shoreIncluded')]='岸上游自费';state.planFields[planFields.indexOf('embarkService')]='仅含码头协助';state.included=['insurance'];state.days.forEach(function(d,i){if(i&&d.port)d.text=portLabel(d.port)+'靠港自由活动，按船方离港时间返回。';});}return state;}
    page.cruiseReferenceCreateLine=function(previous,name,copy){
      if(previous)lines[previous]=snapshot();
      lines[name]=copy?snapshot():defaultForPlan(name);
      if(!copy)lines[name].files=[];
      restore(lines[name]);
    };
    var planList=page.querySelector('.route-plan-list');
    Object.keys(lines).forEach(function(name){
      if(Array.from(planList.querySelectorAll('[data-plan-switch]')).some(button=>button.dataset.planName===name))return;
      planList.insertAdjacentHTML('beforeend','<button class="route-plan-switch" type="button" data-plan-switch data-plan-name="'+e(name)+'"><strong>'+e(name)+'</strong></button>');
    });
    if(stored.active&&lines[stored.active]){
      var active=Array.from(planList.querySelectorAll('[data-plan-switch]')).find(button=>button.dataset.planName===stored.active);
      if(active){
        planList.querySelectorAll('[data-plan-switch]').forEach(button=>button.classList.toggle('active',button===active));
        page.querySelector('#planName').value=stored.active;
        restore(lines[stored.active]);
      }
    }
    page.cruiseReferenceSave=function(){
      var active=page.querySelector('[data-plan-switch].active')?.dataset.planName;
      if(active)lines[active]=snapshot();
      var saved=Object.fromEntries(Object.entries(lines).map(function([name,state]){var copy={...state};delete copy.files;return [name,copy];}));
      try{sessionStorage.setItem(storeKey(),JSON.stringify({active:active,lines:saved}));}catch(error){}
    };
    applyCurrent=function(data){
      if(page.cruiseProductSource?.apply(data)===false)return false;
      if(data.days?.length){
        durationFields.forEach(id=>{delete page.querySelector('#'+id).dataset.cruiseEntered;});
        renderDays(data.days,true);
      }
      [['sailingDays',data.sailingDays],['durationDays',data.itineraryDays],['durationNights',data.nights]].forEach(function([id,value]){
        if(Number.isFinite(value))updateDuration(id,value,true);
      });
      ['HomePort','BoardingPort','DisembarkPort'].forEach(function(name){
        setPort(page.querySelector('#line'+name), data[name[0].toLowerCase()+name.slice(1)]);
      });
      if(data.outline)page.querySelector('#itineraryDraft').value=data.outline;
      return true;
    };
    window.CaesarCruiseItineraryImport?.mount(page);
  }

  function mountLegacy(page){
    var itinerary=page.querySelector('#lineItinerarySection');
    var media=window.CaesarCruiseProductMedia?.mount(page);
    var duration=['sailingDays','durationDays','durationNights'];
    if(!itinerary)return;
    itinerary.querySelector('[data-ai-fill="#itineraryDraft"]')?.remove();
    itinerary.querySelector('#itineraryDraft').closest('.form-group').insertAdjacentHTML('afterend',
      '<div class="form-group"><label class="form-label">行程文档（PDF / Word）<input id="lineCruisePdf" type="file" accept=".pdf,.doc,.docx"></label><div id="lineCruisePdfFiles" class="cruise-resource-files"></div></div>');
    var map=['homePort','boardingPort','disembarkPort','itineraryDraft',...duration];
    var key=storeKey()+'.legacy';
    var fields=function(id){return page.querySelector('#'+id);};
    var updateOutline=function(value,days){
      if(value)fields('itineraryDraft').value=value;
      if(days?.length){
        var list=itinerary.querySelector('.route-day-list');
        list.innerHTML=days.map(function(day,i){
          return '<div class="route-day-card"><span class="route-day-index">D'+(i+1)+'</span><div class="form-group"><label class="form-label">每日行程安排</label><textarea class="form-control" rows="3">'+e(day.text)+'</textarea></div><div class="form-group"><label class="form-label">停留 / 餐饮</label><input class="form-control" value="'+e([day.segment,day.port,day.meal].filter(Boolean).join(' / '))+'"></div></div>';
        }).join('');
      }
    };
    try{
      var saved=JSON.parse(sessionStorage.getItem(key)||'{}');
      var values=saved.fields||saved;
      map.forEach(id=>{if(fields(id)&&values[id]!=null)fields(id).value=values[id];});
      if(saved.days?.length)updateOutline('',saved.days);
    }catch(error){}
    applyCurrent=function(data){
      if(page.cruiseProductSource?.apply(data)===false)return false;
      ['homePort','boardingPort','disembarkPort'].forEach(id=>setPort(fields(id),data[id]));
      [[duration[0],data.sailingDays],[duration[1],data.itineraryDays],[duration[2],data.nights]].forEach(function([id,value]){
        if(fields(id)&&Number.isFinite(value))fields(id).value=value;
      });
      updateOutline(data.outline,data.days);
      return true;
    };
    fields('lineCruisePdf').addEventListener('change',function(ev){
      var file=ev.target.files[0];
      if(!file)return;
      var link=document.createElement('a');link.href=URL.createObjectURL(file);link.textContent=file.name;link.target='_blank';link.rel='noopener';
      fields('lineCruisePdfFiles').replaceChildren(link);
      media?.addItinerary(file).catch(()=>window.caesarUI?.toast('行程附件暂未保存，请稍后重试'));
    });
    page.cruiseReferenceSave=function(){
      var saved={
        fields:Object.fromEntries(map.filter(id=>fields(id)).map(id=>[id,fields(id).value])),
        days:Array.from(itinerary.querySelectorAll('.route-day-list .route-day-card'),row=>({
          text:row.querySelector('textarea')?.value, meal:row.querySelector('input')?.value
        }))
      };
      try{sessionStorage.setItem(key,JSON.stringify(saved));}catch(error){}
    };
    window.CaesarCruiseItineraryImport?.mount(page);
  }
  window.CaesarCruiseProductReference={mount:mount,mountLegacy:mountLegacy,applyItinerary:function(data){return applyCurrent?.(data);}};
})();
