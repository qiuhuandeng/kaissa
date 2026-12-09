(() => {
  'use strict';

  const products = [
    { id:'dali', title:'云南大理丽江双飞6日游', from:'北京', to:'云南', days:6, type:'跟团游', line:'国内游', retail:4599, cost:3899, minimum:4099, rate:.07, bonus:80, stock:18, image:'dali', feature:'洱海骑行 · 玉龙雪山 · 丽江古城', dates:['2027-01-16','2027-01-23','2027-02-06','2027-02-20'], stops:['抵达丽江，到酒店办理入住','漫游大理古城，打卡崇圣寺三塔','洱海生态廊道骑行，体验喜洲扎染','玉龙雪山及蓝月谷','束河古镇自由活动','早餐后送机返回'] },
    { id:'japan', title:'日本本州经典7日游', from:'上海', to:'日本', days:7, type:'跟团游', line:'出境游', retail:9699, cost:8599, minimum:8999, rate:.08, bonus:180, stock:12, image:'japan', feature:'东京 · 富士山 · 京都 · 大阪', dates:['2027-01-20','2027-02-08','2027-02-22'], stops:['上海飞东京，酒店入住','浅草寺与上野公园','箱根温泉及富士山观景','名古屋至京都','京都清水寺、祇园散步','大阪心斋桥自由活动','大阪飞上海'] },
    { id:'sanya', title:'三亚亚龙湾5日自由行', from:'上海', to:'海南', days:5, type:'自由行', line:'国内游', retail:5299, cost:4699, minimum:4899, rate:.06, bonus:0, stock:8, image:'sanya', feature:'亚龙湾海景酒店 · 往返直飞', dates:['2027-01-17','2027-01-30','2027-02-12'], stops:['抵达三亚，专车送至亚龙湾酒店','亚龙湾海边自由活动','可选蜈支洲岛一日游','自由活动，推荐热带天堂森林公园','早餐后送机返回'] },
    { id:'thai', title:'泰国曼谷芭提雅5日游', from:'广州', to:'泰国', days:5, type:'跟团游', line:'出境游', retail:6599, cost:5599, minimum:5999, rate:.07, bonus:100, stock:6, image:'thai', feature:'郑王庙 · 海岛出游 · 曼谷夜市', dates:['2027-01-18','2027-03-06'], stops:['抵达曼谷，酒店入住','郑王庙、大皇宫与夜市','芭提雅海边休闲','格兰岛半日游','曼谷飞广州'] },
    { id:'vietnam', title:'越南岘港4日自由行', from:'深圳', to:'越南', days:4, type:'自由行', line:'出境游', retail:6299, cost:5299, minimum:5699, rate:.06, bonus:0, stock:0, image:'vietnam', feature:'美溪海滩 · 会安古城 · 海滨酒店', dates:['2027-02-13','2027-03-06'], stops:['飞抵岘港，送至海滨酒店','美溪海滩自由活动','推荐会安古城半日游','早餐后送机返回'] },
    { id:'sanya-park', title:'亚龙湾森林公园亲子套票', from:'三亚', to:'海南', days:1, type:'当地玩乐', line:'周边玩乐', retail:368, cost:278, minimum:298, rate:.08, bonus:0, stock:30, image:'sanya', feature:'公园门票 · 往返观光车', dates:['2027-01-17','2027-02-12'], stops:['核验门票入园，搭乘观光车游览'] },
    { id:'dali-flight', title:'大理洱海4日机酒套餐', from:'北京', to:'云南', days:4, type:'机票酒店', line:'机票酒店', retail:3699, cost:2999, minimum:3199, rate:.06, bonus:0, stock:16, image:'dali', feature:'往返机票 · 洱海酒店三晚', dates:['2027-02-04','2027-03-05'], stops:['直飞大理，入住洱海酒店','洱海周边自由活动','大理古城自由活动','酒店退房，乘机返程'] },
    { id:'visa', title:'日本个人旅游签证办理', from:'上海', to:'日本', days:8, type:'签证', line:'签证服务', retail:599, cost:399, minimum:459, rate:.09, bonus:0, stock:25, image:'japan', feature:'资料预审 · 个人旅游签', dates:['2027-01-11','2027-02-02'], stops:['递交证件及行程材料，预计 8 个工作日办理'] },
    { id:'hidden-rail', title:'云南山地精品专列', type:'跟团游', line:'专列', listed:true },
    { id:'hidden-company', title:'大理企业会奖团', type:'跟团游', line:'企业会奖', listed:true },
    { id:'hidden-draft', title:'云南湖畔度假预告', type:'自由行', line:'国内游', listed:false }
  ];

  const activities = [
    { id:'winter', title:'冬日山海旅行季', period:'12.01 – 12.31', dates:'2026.12.01 — 2026.12.31', type:'佣金加奖', sub:'指定线路每单加奖 ¥80 起', image:'winter', ongoing:true, products:['dali','japan','thai'], rules:'活动期间创建并支付指定产品订单，正常出行完成后计入奖励。每单按对应产品加奖，退款后按实收比例重算。' },
    { id:'island', title:'海岛焕新计划', period:'12.05 – 12.28', dates:'2026.12.05 — 2026.12.28', type:'主题推广', sub:'精选海岛自由行及玩乐套餐', image:'sanya', ongoing:true, products:['sanya','sanya-park','vietnam'], rules:'活动期间推广指定海岛产品，按各产品基础佣金规则计算。' },
    { id:'spring', title:'春节出游早鸟', period:'01.01 – 01.18', dates:'2027.01.01 — 2027.01.18', type:'即将开始', sub:'出境早鸟产品即将开放', image:'japan', ongoing:false, products:['japan','thai'], rules:'活动开始后可选参与线路。以产品确认的团期和价格为准。' }
  ];

  const sellers = { S1001:'李晓明', S1002:'王美丽', S1003:'张建国' };
  const productLines = ['国内游','出境游','周边玩乐','机票酒店','签证服务'];
  const companyLines = [...productLines,'专列'];
  const statusList = ['待付款','待确认','已确认','待出行','出行中','已完成','售后中'];
  const services = [{id:'insurance',name:'境内外意外险',price:69},{id:'transfer',name:'机场接送',price:160},{id:'upgrade',name:'升舱服务',price:600},{id:'visa',name:'签证代办',price:499}];
  const seedCustomers = [
    {id:'C101',name:'张**',fullName:'张雨桐',phone:'13800138021',tag:'家庭出游',follow:[{text:'计划带家人寒假去云南，优先看双飞团。',date:'2026-12-07'}]},
    {id:'C102',name:'李**',fullName:'李浩然',phone:'13900139032',tag:'出境游',follow:[]},
    {id:'C103',name:'王**',fullName:'王晓敏',phone:'13600136063',tag:'老客户',follow:[]}
  ];
  const defaultProfile = {name:'李晓明',phone:'13800138006',avatar:'',company:'远行国际旅行社',store:'北京朝阳门店',level:'金牌销售'};
  const blankTraveler = (i = 0, isChild = false) => ({
    name:isChild?'张小雨':['张雨桐','陈思远','宋文博'][i % 3],
    doc:'身份证', number:'DEMO-000'+(i+1), phone:'13800138021', expiry:'2029-12-31'
  });
  const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const money = n => '¥' + Number(n || 0).toLocaleString('zh-CN',{maximumFractionDigits:2});
  const nowISO = () => new Date().toISOString();
  function addDays(value, days) {
    const date = new Date(value + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0,10);
  }
  function price(p, adult, children, extras, markup, orderDate=nowISO().slice(0,10)) {
    const unit = round(p.cost + Math.max(0, Number(markup) || 0));
    const childUnit = Math.max(0,unit - 600);
    const serviceTotal = services.filter(s => extras.includes(s.id)).reduce((n,s) => n + s.price,0);
    const travel = round(unit * adult + childUnit * children);
    const base = round(travel * p.rate);
    const tier = travel >= 15000 ? 120 : 0;
    const bonus = orderDate >= '2026-12-01' && orderDate <= '2026-12-31' ? p.bonus : 0;
    return {unit, childUnit, serviceTotal, travel, total:round(travel + serviceTotal), base, tier, bonus, commission:round(base + tier + bonus)};
  }
  function commission(order) {
    const collected = Math.max(0, Math.min(order.total, order.total - (order.refund || 0)));
    return order.total ? round(order.commission * collected / order.total) : 0;
  }
  function createSamples() {
    const samples = [
      ['dali','待付款','C101','2027-01-16',2],
      ['japan','待确认','C102','2027-01-20',2],
      ['thai','已确认','C103','2027-01-18',1],
      ['sanya','待出行','C103','2026-12-15',2],
      ['dali','出行中','C101','2026-12-08',2],
      ['japan','已完成','C102','2026-11-29',2],
      ['sanya','售后中','C103','2026-12-22',1],
      ['thai','已完成','C102','2026-11-10',1]
    ];
    return samples.map(([pid,status,cid,date,adult],i) => {
      const p = products.find(item => item.id === pid);
      const c = seedCustomers.find(item => item.id === cid);
      const travelers = Array.from({length:adult}, (_,k) => ({...blankTraveler(k),name:k?blankTraveler(k).name:c.fullName,phone:c.phone}));
      const created=i===7?'2026-11-04':i===5?'2026-11-12':i===4?'2026-12-02':'2026-12-08';
      const amounts = price(p,adult,0,[],p.minimum-p.cost,created);
      const signed = i >= 2;
      return {
        id:'KS202612'+String(9810-i).padStart(6,'0'),pid,cid,date,adult,children:0,travelers,
        created, sample:true, contact:c.fullName,phone:c.phone,emergency:'李梅',emergencyPhone:'13700137027',note:'',extras:[],...amounts,status,
        salesId:'S1001',source:i===1?'分享归因':'销售代客下单', paid:i!==0, payType:'客户在线支付',
        signed, signedAt:signed?'2026-12-08':'', finished:status==='已完成'?addDays(date,p.days-1):'',
        settled:i===7, settledAt:i===7?'2026-12-02':'', refund:i===7?500:0, ticket:i===6?{id:'SH202612090031',type:'退订',reason:'游客出行日期有变，申请退订。',state:'后台处理中',created:'2026-12-09'}:null
      };
    });
  }
  const storageKey = 'caissa-distributor-v1';
  const initial = () => ({
    profile:{...defaultProfile}, bound:false, completedProfile:false, customers:structuredClone(seedCustomers), orders:createSamples(),
    lastAttribution:{}, favorites:['dali'], readMessages:[], materialUses:{}, notifications:{orders:true,commissions:true,campaigns:true}, consultations:[], feedback:[]
  });
  function load() {
    try {
      const existing = JSON.parse(localStorage.getItem(storageKey));
      return existing ? {...initial(),...existing} : initial();
    } catch { return initial(); }
  }
  const s = load();
  function save() { try { localStorage.setItem(storageKey,JSON.stringify(s)); } catch {} }
  window.addEventListener('storage',event => {
    if (event.key === storageKey) Object.assign(s,load());
  });
  const visible = p => Boolean(p && p.listed !== false && companyLines.includes(p.line) && productLines.includes(p.line));
  const catalog = products.filter(visible);
  const product = id => catalog.find(p => p.id === id);
  const customer = id => s.customers.find(c => c.id === id);
  const order = id => s.orders.find(o => o.id === id);
  const mask = name => name ? name.slice(0,1)+'**' : '访客';
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now()+'-'+Math.random().toString(36).slice(2);
  function upsertCustomer(name, phone, tag = '新客户') {
    const existing = phone && s.customers.find(c => c.phone === phone);
    if (existing) return existing;
    const c = {id:'C-'+uid(),name:mask(name),fullName:name,phone,tag,follow:[]};
    s.customers.unshift(c);
    save();
    return c;
  }
  function recordShare(pid, salesId, visitorId, cid, at = Date.now()) {
    if (!product(pid) || !sellers[salesId] || !visitorId) return null;
    const existing = customer(cid) || s.customers.find(c => c.visitorId === visitorId);
    const c = existing || {id:'C-'+uid(),name:'微信访客',fullName:'',phone:'',tag:'分享访客',visitorId,follow:[]};
    if (!existing) s.customers.unshift(c);
    const prior = s.lastAttribution[c.id];
    if (prior?.clickedAt > at) return c;
    s.lastAttribution[c.id] = {salesId,pid,clickedAt:at,expires:at+30*86400000,firstAt:prior?.expires>=at?prior.firstAt:at};
    save();
    return c;
  }
  function attribution(cid, at = Date.now()) {
    const entry = s.lastAttribution[cid];
    return entry && entry.clickedAt <= at && entry.expires >= at ? entry : null;
  }
  function createOrder(draft,payType,voucher) {
    const p = product(draft.pid);
    if (!p) throw new Error('产品暂不可售');
    if (draft.adult + draft.children > stockFor(p,draft.date)) throw new Error('该团期剩余名额不足，请调整人数或日期。');
    const amounts = price(p,draft.adult,draft.children,draft.extras,draft.markup);
    if (amounts.unit < p.minimum) throw new Error('每位成人售价低于最低成交价。');
    const c = customer(draft.cid) || upsertCustomer(draft.contact,draft.phone,'订单客户');
    if (!c.phone && draft.phone) Object.assign(c,{phone:draft.phone,fullName:draft.contact,name:mask(draft.contact)});
    const source = attribution(c.id);
    const date = nowISO().slice(0,10);
    let seq = Math.max(1, ...s.orders.filter(o => o.id.startsWith('KS'+date.slice(0,7).replace('-',''))).map(o => Number(o.id.slice(8)))) + 1;
    const id = 'KS'+date.slice(0,7).replace('-','')+String(seq).padStart(6,'0');
    const paid = ['企业余额','企业授信'].includes(payType);
    const o = {...draft,...amounts,id,cid:c.id,created:date,payType,voucher,paid,
      status:paid?'待确认':'待付款',signed:false,salesId:source?.salesId || 'S1001',source:source?'分享归因':'销售代客下单',
      clickedAt:source?.clickedAt,voucherState:voucher?'待财务核对':'',settled:false,refund:0};
    s.orders.unshift(o);
    save();
    return o;
  }
  function stockFor(p,date) {
    const base = date === p.dates[1] ? Math.min(4,p.stock) : p.stock;
    return Math.max(0,base-s.orders.filter(o => !o.finished && o.pid===p.id && o.date===date).reduce((n,o) => n+o.adult+o.children,0));
  }
  function defaultDate(p) { return p.dates.find(d => stockFor(p,d)>0) || p.dates[0]; }
  function freshDraft(p,date,cid) {
    const c = customer(cid);
    const traveler = blankTraveler();
    if (p.line==='出境游') Object.assign(traveler,{doc:'护照',number:'DEMO-P001'});
    if (c?.fullName) Object.assign(traveler,{name:c.fullName,phone:c.phone});
    return {pid:p.id,date:date || defaultDate(p),cid:c?.id || '',adult:1,children:0,travelers:[traveler],extras:[],
      contact:c?.fullName || traveler.name,phone:c?.phone || traveler.phone,emergency:'李梅',emergencyPhone:'13700137027',note:'',markup:p.minimum-p.cost};
  }
  const draftKey = 'caissa-distributor-draft';
  function draftFor(p,date,cid,force = false) {
    try {
      const d = JSON.parse(sessionStorage.getItem(draftKey));
      if (!force && d?.pid===p.id && (!date || date===d.date) && (!cid || cid===d.cid)) return d;
    } catch {}
    return freshDraft(p,date,cid);
  }
  function storeDraft(d) { try { d ? sessionStorage.setItem(draftKey,JSON.stringify(d)) : sessionStorage.removeItem(draftKey); } catch {} }
  window.Dist = {s,save,product,catalog,visible,activities,sellers,productLines,statusList,services,customer,order,mask,uid,upsertCustomer,
    money,round,addDays,nowISO,price,commission,recordShare,attribution,createOrder,stockFor,defaultDate,blankTraveler,draftFor,storeDraft};
})();
