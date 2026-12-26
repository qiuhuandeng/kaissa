// 官网与业务端共用同一份本地栏目资料。销售资料只引用产品目录。
window.CaissaCMS=(()=>{
  const catalog=CaissaCatalog;
  const products=catalog.products;
  const sources=[
    ['fjord','北欧峡湾'],['coast','地中海海岸'],['train','丝路专列'],['venice','威尼斯'],['kyoto','京都'],['beach','海岛水屋'],
    ['castle','伦敦'],['ship','邮轮港'],['paris','巴黎'],['fuji','富士山'],['dubai','迪拜'],['sydney','悉尼'],['wall','长城']
  ].map(([id,title])=>['assets/'+id+'.webp',title]);
  const assets=[...sources,...['home-hero','home-member','product-italy','product-cruise','product-nordic','product-study']
    .map((file,i)=>['../client/assets/'+file+'.jpg',['夏日海岛','会员权益','欧洲宫殿','理想号邮轮','北欧旅行','英国研学'][i]])];
  const lists=[
    ['全部产品',''],['出境游','direction=出境游'],['入境游','direction=入境游'],['国内游','direction=国内游'],
    ['凯撒自营','source=凯撒自营'],['凯撒甄选','source=凯撒甄选'],['签证','type=单项服务&q=签证'],['海岛度假','q=海岛'],
    ...catalog.types.map(t=>[t,'type='+t]),...['欧洲','中东非','澳美新','亚洲','中国'].map(t=>[t,'region='+t])
  ];
  const labels={slides:'首页轮播',groups:'热门路线',products:'产品展示',themes:'主题游',tiles:'快捷入口',pages:'栏目内容',news:'凯撒动态',stores:'门店',partners:'合作伙伴',settings:'站点设置'};
  const defaults={
    slides:[["nordic-iceland","遇见北欧","NORDIC JOURNEY","北欧四国＋冰岛 13 天 11 晚","fjord"],
      ["mediterranean-cruise","蓝梦地中海","MEDITERRANEAN CRUISE","理想号邮轮 · 西地中海 8 天 7 晚","coast"],
      ["silk-express","走丝路","SILK ROAD EXPRESS","东方丝路专列 · 西安至乌鲁木齐 12 天","train"],
      ["italy-heritage","寻味意大利","ITALIAN HERITAGE","从罗马到威尼斯 · 意大利世遗 13 天","venice"],
      ["kansai","花样日本","JAPAN IN BLOOM","京都 · 大阪 · 奈良深度游 7 天","kyoto"]].map(([product,title,en,text,file],i)=>({id:'slide'+i,product,title,en,text,image:'assets/'+file+'.webp',action:'探索行程'})),
    groups:[["全球精选",""],
      ["全球邮轮","邮轮"],
      ["寻梦欧洲","欧洲"],
      ["燃情中东非","中东非"],
      ["缤纷澳美新","澳美新"],
      ["魅力亚洲","亚洲"],
      ["大美中国","中国"]].map(([title,filter],i)=>({
      id:'group'+i,title,target:filter?(filter==='邮轮'?'type=':'region=')+filter:'',
      items:products.filter(p=>!p.service&&(!filter||p.type===filter||p.region===filter)).slice(0,3).map(p=>p.id)
    })),
    products:products.map(p=>({id:p.id,title:p.name,image:'',summary:'',covers:{}})),
    themes:[["环球邮轮","../client/assets/product-cruise.jpg","type=邮轮"],
      ["亲子研学","../client/assets/product-study.jpg","type=研学"],
      ["走遍欧洲","assets/venice.webp","region=欧洲"],
      ["海岛度假","assets/beach.webp","q=海岛"],
      ["丝路专列","assets/train.webp","type=专列"],
      ["自在旅行","assets/paris.webp","type=自由行"]].map(([title,image,target],i)=>({id:'theme'+i,title,image,target})),
    tiles:[["出境游","plane","direction=出境游"],
      ["国内游","home","direction=国内游"],
      ["凯撒自营","medal","source=凯撒自营"],
      ["凯撒甄选","diamond","source=凯撒甄选"],
      ["环球邮轮","ship","type=邮轮"],
      ["定制游","pen"],
      ["签证","passport","type=单项服务&q=签证"],
      ["全部旅游","world",""]].map(([title,icon,target='chat'],i)=>({id:'tile'+i,title,icon,target})),
    pages:[
      {"id":"exhibition","title":"会议会展","deck":"让来自不同城市的伙伴在同一场活动中相聚。","image":"assets/dubai.webp","header":true,"footer":true,"copy":[["h2","企业会议"],["p","从参会人数和会议议程出发，安排主会场、分组讨论室、住宿和餐饮，按抵达批次衔接接送。"],["h2","展览与考察"],["p","围绕布展、参展和撤展时间规划行程，协调往返交通、展馆周边酒店和商务考察。"],["h2","奖励旅游"],["p","按团队偏好搭配目的地体验、主题晚宴和团队活动，为家属同行或自由活动留出时间。"],["h2","筹备一场活动"],["p","请准备意向城市、活动日期、预计人数和预算范围。"]]},
      {"id":"overseas","title":"海外业务","deck":"从目的地行程到落地接待，按旅行需要选择服务。","image":"assets/venice.webp","header":true,"footer":true,"copy":[["h2","出境旅行"],["p","跟随领队探索欧洲古城，搭乘邮轮游览地中海，或为自己安排一周海岛假期。"],["h2","入境接待"],["p","为海外来宾安排中国文化体验，依照抵离时间选择接送、住宿和游览内容。"],["h2","单项服务"],["p","已有行程的旅客可单独查询签证代办、境外保险、酒店、机票和机场接送。"],["h2","海外团队定制"],["p","告诉我们出发地、目的地、人数与旅行节奏。"]]},
      {"id":"joinus","title":"加入凯撒","deck":"一起为旅客设计行程、解答疑问、照顾旅途中的每个细节。","image":"assets/sydney.webp","header":true,"footer":true,"copy":[["h2","了解岗位方向"],["summary","旅游顾问"],["p","了解旅客的出行计划，比较线路与团期，协助核对报价、预订材料和出行须知。"],["summary","旅游产品与运营"],["p","设计目的地线路，协调交通、酒店和当地体验，维护产品介绍与出发安排。"],["summary","领队与目的地服务"],["p","出发前核对团队资料，途中协调交通和住宿，协助旅客处理行程变化。"],["h2","岗位咨询"],["p","以上为工作方向介绍，具体岗位和工作城市以招聘信息为准。"]]},
      {"id":"contact","title":"联系我们","deck":"查询服务时间与门店地址，或在这里咨询行程。","image":"assets/coast.webp","header":true,"footer":true,"copy":[["h2","在线客服"],["p","咨询预订方式、产品安排与到店服务。在产品详情咨询还可查看所选日期的报价。"],["h2","线下门店"],["p","按城市查找附近门店，查看详细地址和联系电话，便于规划到店时间。"]]},
      {"id":"about","title":"关于我们","deck":"凯撒旅游，陪你走进世界各地的风景与日常。","image":"assets/fjord.webp","header":false,"footer":true,"copy":[["h2","凯撒旅游"],["p","从欧洲古城到中国丝路，从峡湾游船到远洋邮轮，凯撒旅游为个人、家庭和团队提供出境游、国内游与入境接待服务。你可以跟团旅行、自由安排行程，或围绕孩子的兴趣选择研学课程。"],["p","在官网查找目的地，比较出发日期与费用。确定行程后，可在小程序继续预订。需要当面了解签证材料、舱房或同行安排，也可以到附近门店咨询。"]]},
      {"id":"corporation","title":"集团简介","deck":"凯撒旅业　·　股票代码 000796","image":"assets/wall.webp","header":false,"footer":true,"copy":[["h2","凯撒同盛发展股份有限公司"],["p","凯撒旅业旗下的凯撒旅游为消费者提供目的地旅行与相关服务。通过门店、官网和小程序，旅客可以从行程咨询、线路选择一路办理到出行预订。"],["p","面向企业与团体，会议会展服务涵盖会议接待、展览考察和奖励旅游。海外业务为出境旅客和来华团队提供目的地安排。"]]},
      {"id":"notices","title":"公司公告","deck":"旅客服务公告与出行提醒","image":"assets/castle.webp","header":false,"footer":true,"copy":[["h2","服务公告"],["summary","关于产品预订与团期查询的说明"],["p","产品页按出发日期展示参考价和余位。请选择可订日期，在小程序核对出行人、产品名称、日期和费用。已满的团期可改选其他日期。"],["summary","关于机票与海外酒店代订的说明"],["p","机票和海外酒店的可订情况随日期变化。请先准备出发地、目的地及往返或入住日期，再向顾问咨询。"],["summary","到店前请核对地址与接待时间"],["p","各门店接待时间可能不同，出发前请查看所选门店的联系电话和详细地址。"]]},
      {"id":"brand","title":"品牌荣誉","deck":"旅行品质、产品设计与目的地合作","image":"assets/paris.webp","header":false,"footer":true,"copy":[["h2","旅行品质"],["p","2025 年度品质旅行社领军大奖"],["p","2024 高品质旅行运营商 5 强"],["h2","产品与服务"],["p","产品研发创新先锋奖"],["p","2025 年度优质产品服务商"],["h2","目的地合作"],["p","卡塔尔旅游局优秀合作伙伴"],["p","卡塔尔航空杰出贡献奖"],["h2","体验凯撒旅游"],["p","从心仪的目的地开始，找一条适合你的线路。"]]},
      {"id":"stores","title":"全国门店","deck":"查找门店地址和联系方式，到店前请先确认接待时间。","image":"assets/kyoto.webp","header":false,"footer":false,"copy":[]},
      {"id":"news","title":"凯撒动态","deck":"新航次、特色专列与目的地旅行灵感","image":"assets/ship.webp","header":false,"footer":false,"copy":[]}
    ],
    news:[
      {"id":"news0","product":"mediterranean-cruise","image":"assets/coast.webp","title":"从巴塞罗那出发，沿地中海探访三国港城","text":"在马赛老港看渔船归来，在热那亚的街巷寻找当地美食。理想号邮轮将三国海岸串成八天七晚的航程。","action":"查看航次","home":true},
      {"id":"news1","product":"silk-express","image":"assets/train.webp","title":"坐上东方丝路专列，十二天从西安走到乌鲁木齐","text":"白天下车探访沿途古城与绿洲，夜晚回到列车休息，在车窗前看西北大地的色彩慢慢变化。","action":"查看班期","home":false},
      {"id":"news2","product":"nordic-iceland","image":"assets/fjord.webp","title":"从挪威峡湾到冰岛南岸的夏日长旅","text":"漫步卑尔根老码头，乘船进入松恩峡湾，再去冰岛探访间歇泉、瀑布和黑沙滩。","action":"查看行程","home":false}
    ],
    stores:[
      {"id":"beijing","city":"北京","name":"北京总店","address":"北京市朝阳区东三环中路24号楼23层23号2302单元","phone":"400 606 6666"},
      {"id":"experience","city":"北京","name":"体验中心","address":"北京市朝阳区清河营南街7号院3号楼华贸天地负一层137","phone":"400 606 6666"},
      {"id":"guomao","city":"北京","name":"国贸店","address":"北京市朝阳区光华路15号院1号楼4层401号086室","phone":"138 1098 6057"},
      {"id":"wangjing","city":"北京","name":"望京凯德MALL店","address":"北京市朝阳区广顺北大街33号院213号楼4层401","phone":"139 1076 7272"},
      {"id":"tianjin","city":"天津","name":"天津公司","address":"天津市和平区解放北路海信广场塔楼信达广场28层2801–2802室","phone":"186 0222 8851"},
      {"id":"qingdao","city":"青岛","name":"青岛公司","address":"青岛市市北区馆陶路3号","phone":"400 606 6666"},
      {"id":"anli","city":"北京","name":"安立路店","address":"北京市朝阳区安立路68号1层8区内1F-038","phone":"139 1042 6673"},
      {"id":"xizhimen","city":"北京","name":"西直门凯德MALL店","address":"北京市西城区西直门凯德MALL四层凯撒旅游","phone":"158 0140 9869"},
      {"id":"tongzhou","city":"北京","name":"通州万达广场店","address":"北京市通州区新华西街58号院1号楼2层223-JY-BX-201","phone":"400 606 6666"},
      {"id":"teda","city":"天津","name":"泰达荟店","address":"天津市南开区南马路18号、城厢东路209号、215号泰达荟商业广场E区1层015号商铺","phone":"186 2282 1160"},
      {"id":"binhai","city":"天津","name":"滨海新区店","address":"天津市滨海新区新村街道河北路583号底商二楼（弘基天城底商）","phone":"130 4220 7900"},
      {"id":"jinan","city":"济南","name":"山东公司","address":"山东省济南市槐荫区财富时代广场1号楼1309室","phone":"400 606 6666"}
    ].map((s,i)=>({...s,home:i<6})),
    partners:["爱达邮轮","Polar Latitudes","66度探险邮轮","Oceanwide Expeditions","地中海邮轮","诺唯真邮轮","庞洛邮轮","维京游轮","皇家加勒比","夸克邮轮","南非旅游局","沙特阿拉伯"].map((title,i)=>({id:'partner'+i,title,image:'assets/partner'+(i+1)+'.jpg'})),
    settings:[
      {id:'layout',title:'首页布局',seconds:9,blocks:[['themes','主题游'],['groups','热门路线'],['stores','推荐门店'],['news','凯撒动态'],['partners','合作伙伴']].map(([id,title])=>({id,title}))},
      {id:'brand',title:'品牌与页脚',image:'assets/logo.png',name:'凯撒旅游',stock:'股票代码　000796',copyright:'Copyright © 2005–2026 凯撒旅游 All Rights Reserved.',icp:'京ICP备2025137386号',license:'旅行社业务经营许可证编号　L-BJ02314'},
      {id:'contact',title:'客服与热线',phone:'400 606 6666',hours:'9:00 – 20:00',greeting:'您好，想了解哪条路线或哪项服务？',productGreeting:'您好，您可以咨询这款产品的费用、安排和预订要求。'},
      {id:'nav',title:'主导航',links:[['首页','index.html'],...['出境游','入境游','国内游'].map(t=>[t,'products.html?direction='+t]),['全部产品','products.html']].map(([title,path])=>({title,path}))}
    ]
  };
  const key='caissa-website-v1:'+new URL('../',document.currentScript.src).href;
  const initial=()=>({live:{number:1,when:'初始版本',summary:'官网初始内容',data:defaults},history:[]});
  // 多个版本引用同一张上传图时，浏览器只保存一份图片。
  function save(state){
    const images=new Map();
    const content=JSON.stringify(state,(_,v)=>{
      if(typeof v!=='string'||!v.startsWith('data:image/'))return v;
      if(!images.has(v))images.set(v,images.size);
      return {localPicture:images.get(v)};
    });
    localStorage.setItem(key,JSON.stringify({content,images:[...images.keys()]}));
  }
  function read(){
    try{
      const value=localStorage.getItem(key);
      if(!value)return initial();
      const {content,images}=JSON.parse(value);
      return JSON.parse(content,(_,v)=>Number.isInteger(v?.localPicture)?images[v.localPicture]:v);
    }catch{return initial();}
  }
  const enabled=r=>!r.hidden;
  const listURL=target=>'products.html'+(target&&lists.some(([,q])=>q===target)?'?'+target:'');
  const productURL=r=>'detail.html?'+new URLSearchParams({id:r.product,...(r.route&&{route:r.route})});
  const root=new URL('./',document.currentScript.src);
  const picture=path=>{
    if(/^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(path))return path;
    const valid=/^(?:assets|\.\.\/(?:website|client)\/assets)\/[\w-]+\.(?:png|jpg|webp)$/.test(path);
    return new URL(valid?path:'assets/fjord.webp',root).href;
  };
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const featurePhoto=p=>({fjord:'../client/assets/product-nordic.jpg',venice:'../client/assets/product-italy.jpg',
    study:'assets/castle.webp',cruise:'assets/coast.webp',coast:'assets/ship.webp'})[p.photo];
  const preview=new URLSearchParams(location.search).get('preview')==='draft';
  return {key,read,save,defaults,labels,assets,lists,picture,enabled,listURL,productURL,esc,preview,featurePhoto};
})();

if(document.body.classList.contains('caissa-website')){
  window.CaissaWebsite=(()=>{
    const {read,preview,enabled}=CaissaCMS;
    const state=read();
    const config=preview&&state.draft?state.draft:state.live.data;
    const {products,get}=CaissaCatalog;
    const visible=[];
    for(const row of config.products.filter(enabled)){
      const product=get(row.id);
      if(!product)continue;
      product.cardImage=row.image;
      product.featureImage=row.feature;
      product.summary=row.summary;
      for(const line of product.routes){
        const image=row.covers[line.route||'default'];
        if(image)line.options.forEach(o=>o.image=CaissaCMS.picture(image));
      }
      visible.push(product);
    }
    products.splice(0,products.length,...visible);
    const active=rows=>rows.filter(r=>enabled(r)&&(!r.product||get(r.product)));
    return {
      ...config,columns:Object.fromEntries(config.pages.map(r=>[r.id,r.title])),
      ...Object.fromEntries(config.settings.map(r=>[r.id,r])),
      slides:active(config.slides),themes:active(config.themes),tiles:active(config.tiles),
      groups:active(config.groups).map(r=>({...r,items:r.items.map(get).filter(Boolean)})).filter(r=>r.items.length),
      stores:active(config.stores),partners:active(config.partners),news:active(config.news)
    };
  })();
}
