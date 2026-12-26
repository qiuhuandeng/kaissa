// 官网与小程序共用的公开产品样例。来源、产品品类和出游方向分别筛选，价格按日期取值。
window.CaissaCatalog = (() => {
  const types = ['参团游', '邮轮', '专列', '自由行', '研学', '单项服务'];
  const labels = {
    参团游: ['出发日期', '线路', '席'], 邮轮: ['出航日期', '舱型', '席'], 专列: ['发车日期', '铺位', '铺'],
    自由行: ['出行日期', '套餐', '份'], 研学: ['开营日期', '课程', '席'], 单项服务: ['办理日期', '服务项目', '份']
  };
  const products = [
    {
      id:'nordic-iceland', code:'KY-NORDIC', name:'北欧四国＋冰岛 13天11晚', type:'参团游', region:'欧洲', city:'北京',
      routes:[
        {
          route:'NO-A', routeName:'峡湾经典线',
          photo:'fjord', plan:'峡湾经典线', tags:['一价全含','峡湾游船','卑尔根连住'],
          intro:'沿着松恩峡湾驶入群山，再到冰岛看瀑布、温泉和黑沙滩。两晚连住卑尔根，留出时间慢逛彩色木屋与老码头。',
          dates:[['07-18',51999,12],['08-03',53999,8],['08-19',51999,0]],
          itinerary:[
            ['1–3','芬兰 · 赫尔辛基','北京飞往赫尔辛基，漫步议会广场和南码头，乘夜船前往瑞典。'],
            ['4–6','瑞典与丹麦 · 双城漫步','从斯德哥尔摩老城与市政厅出发，前往哥本哈根新港，沿运河欣赏彩色建筑。'],
            ['7–9','挪威 · 松恩峡湾','抵达奥斯陆，换乘峡湾游船，探访卑尔根布吕根码头，连住两晚。'],
            ['10–13','冰岛 · 黄金圈与南岸','飞抵雷克雅未克，探访间歇泉、黄金瀑布与黑沙滩，转机返回北京。']
          ],
          included:'往返国际机票及税费、行程内交通、酒店、团队餐、所列景点首道门票与中文领队。',
          notice:'部分海岸风大，建议携带防水外套。签证办理、单房差和个人消费另计。'
        },
        {
          route:'NO-B', routeName:'冰岛南岸线', city:'上海', plan:'冰岛南岸线', photo:'fjord',
          tags:['冰河湖','钻石沙滩','南岸连住'],
          intro:'从上海启程，走访北欧四国首都，随后在冰岛南岸连住两晚，沿着冰川边缘探访冰河湖与黑沙滩。',
          dates:[['08-03',56999,10],['08-28',55999,8]],itinerary:[
            ['1–3','上海至赫尔辛基、斯德哥尔摩','游览赫尔辛基海港与岩石教堂，乘夜船抵达斯德哥尔摩老城。'],
            ['4–6','哥本哈根与奥斯陆','游览新港、王宫广场和奥斯陆海滨步道。'],
            ['7–10','冰岛南岸 · 冰河湖与钻石沙滩','飞抵冰岛，沿南岸观瀑布、黑沙滩和冰河湖，在维克附近连住两晚。'],
            ['11–13','雷克雅未克与返程','漫步雷克雅未克市中心，转机返回上海。']
          ],included:'上海往返国际机票及税费、北欧段夜船、当地交通、酒店、团队餐、景区门票及中文领队。',
          notice:'南岸部分路段步行时间较长。签证、冰河湖游船和个人消费另计。'
        }
      ]
    },
    {
      id:'mediterranean-cruise', code:'CR-MED-001', name:'理想号地中海蓝岸航线 8天7晚', type:'邮轮', region:'欧洲', city:'巴塞罗那',
      photo:'cruise', routes:[
        {
          route:'CR-A', routeName:'地中海西线', city:'巴塞罗那',
          tags:['西法意三国','马赛老港','亲子同行'],
          intro:'从巴塞罗那母港起航，停靠法国南岸和意大利古城。海上日看日出、听音乐会，靠港日可参加岸上观光。',
          itinerary:[
            ['1','西班牙 · 巴塞罗那登船','在码头核对护照、船票及行李牌，办理登船手续。'],
            ['2–4','法国 · 马赛至意大利热那亚','靠港后自由游览老港或另选岸上游，按船方通知返船。'],
            ['5–8','罗马门户与海上巡游','停靠奇维塔韦基亚，海上日享受剧场与甲板泳池，第八天返回巴塞罗那离船。']
          ],included:'港务税费、指定餐厅用餐和船上公共娱乐。',
          notice:'两人同住一舱。往返巴塞罗那交通、签证、船上服务费及自选岸上游另计，靠港以船方安排为准。',
          cabins:[
            {cabin:'inside',plan:'双人内舱',feature:'舒适无窗',dates:[['08-16',12999,10],['09-06',13999,0]]},
            {cabin:'ocean',plan:'双人海景舱',feature:'独立观景窗',dates:[['08-16',14999,0],['09-06',15999,12]]},
            {cabin:'balcony',plan:'双人阳台舱',feature:'私人阳台',dates:[['08-16',16999,16],['09-06',17999,6]]},
            {cabin:'suite',plan:'全景套房',feature:'独立起居区',dates:[['08-16',23999,4],['09-06',24999,2]]}
          ],defaultCabin:'balcony'
        },
        {
          route:'CR-B', routeName:'地中海东线', city:'雅典', photo:'coast',
          tags:['爱琴海岛屿','圣托里尼','罗马离船'],
          intro:'从雅典比雷埃夫斯港登船，在圣托里尼看蓝顶教堂，穿过爱奥尼亚海沿意大利南岸北上，最后在罗马附近离船。',
          itinerary:[
            ['1','希腊 · 雅典登船','在比雷埃夫斯港集合，办理登船手续，傍晚驶入爱琴海。'],
            ['2–3','米科诺斯与圣托里尼','漫步白色小巷，在火山岛眺望海湾，按当日接驳安排返船。'],
            ['4–6','海上巡游与西西里岛','海上日参加船上活动，随后靠泊墨西拿，探访西西里东岸。'],
            ['7–8','那不勒斯与罗马离船','停靠那不勒斯，次日抵达奇维塔韦基亚港，下船后乘接驳车前往罗马市区。']
          ],included:'港务税费、指定餐厅用餐、船上公共娱乐及离船日罗马市区接驳。',
          notice:'两人同住一舱。雅典登船、罗马离船，请按不同城市安排往返交通。签证、船上服务费和岸上游另计。',
          cabins:[
            {cabin:'ocean',plan:'双人海景舱',feature:'独立观景窗',dates:[['09-20',18800,6],['10-04',19800,0],['10-18',17800,0]]},
            {cabin:'balcony',plan:'双人阳台舱',feature:'私人阳台',dates:[['09-20',21800,8],['10-04',22800,4],['10-18',20800,0]]},
            {cabin:'suite',plan:'全景套房',feature:'独立起居区',dates:[['09-20',26800,4],['10-04',27800,2],['10-18',25800,0]]}
          ],defaultCabin:'suite'
        }
      ]
    },
    {
      id:'silk-express', code:'TR-SILK-001', name:'东方丝路专列 12天11晚', type:'专列', region:'中国', city:'西安',
      routes:[
        {
          route:'TR-A', routeName:'河西走廊线',
          photo:'train', plan:'四人软卧包厢 · 单铺', tags:['丝绸之路','夜行日游','敦煌莫高窟'],
          intro:'从长安出发，乘专列穿过河西走廊。白天走访绿洲古城，夜晚在列车上休息，沿途不必频繁搬运行李。',
          dates:[['05-02',13800,20],['06-12',14600,8]],itinerary:[
            ['1–3','西安至兰州','西安站集合登车，穿过秦岭北麓，在兰州沿黄河散步。'],
            ['4–6','张掖至嘉峪关','观赏七彩丹霞，登上嘉峪关关城远望戈壁。'],
            ['7–9','敦煌 · 大漠与石窟','参观莫高窟，在鸣沙山月牙泉看落日。'],
            ['10–12','吐鲁番至乌鲁木齐','探访坎儿井，在乌鲁木齐结束行程。']
          ],included:'专列软卧铺位、沿途接驳、所列住宿与用餐、景区首道门票和讲解。',
          notice:'上下铺及同包厢需求由铁路部门协调。出发地至西安和乌鲁木齐返程交通自理。'
        },
        {
          route:'TR-B', routeName:'丝路全景线', photo:'train', plan:'双人包厢 · 单铺',
          tags:['双人包厢','张掖丹霞','天山天池'],
          intro:'从西安上车，两人独享一个包厢。过河西走廊后继续向北，在天山脚下多留一天。',
          dates:[['06-12',20800,6],['07-10',21800,4]],itinerary:[
            ['1–3','西安至张掖','从西安出发，经兰州前往张掖，傍晚游览七彩丹霞。'],
            ['4–7','嘉峪关与敦煌','参观嘉峪关关城、莫高窟和鸣沙山月牙泉，乘专列向西。'],
            ['8–10','吐鲁番与乌鲁木齐','游览葡萄沟与坎儿井，列车抵达乌鲁木齐。'],
            ['11–12','天山天池','前往天山天池，次日于乌鲁木齐结束行程。']
          ],included:'双人包厢每人一个铺位、当地接驳、行程内食宿、天山天池等景点门票及讲解。',
          notice:'两人同订一个包厢，西安集合，乌鲁木齐散团。往返大交通另计。',pair:true
        }
      ]
    },
    {
      id:'italy-heritage', code:'KY-IT', name:'意大利世遗魅影 13天11晚', type:'参团游', region:'欧洲', city:'北京',
      photo:'venice', plan:'文艺复兴之旅', tags:['美术馆导览','水城漫步','托斯卡纳'],
      intro:'在罗马的古迹与佛罗伦萨的画廊之间读懂文艺复兴。深入托斯卡纳小镇，最后乘船走进威尼斯。',
      dates:[['08-03',38999,18],['09-12',39999,12]],itinerary:[
        ['1–4','罗马','北京出发，走访古罗马广场、斗兽场和许愿池。'],
        ['5–8','托斯卡纳与佛罗伦萨','漫游锡耶纳小城，预约参观乌菲齐美术馆。'],
        ['9–13','威尼斯与米兰','乘船前往圣马可广场，经米兰返程，抵达北京。']
      ],included:'往返机票、当地车船、酒店双人房、行程内用餐与所列门票。',notice:'美术馆预约时段可能调整，签证、单房差与自由活动餐费另计。'
    },
    {
      id:'uk-study-tour',code:'ST-UK',name:'英伦名校人文研学 10天8晚',type:'研学',region:'欧洲',city:'北京',
      photo:'study',plan:'英伦人文课堂',tags:['亲子研学','牛津访学','博物馆任务'],
      intro:'跟随导师在牛津和伦敦完成小组任务，用英文记录校园生活，以一场博物馆主题分享结束旅程。',
      dates:[['07-26',28999,16],['08-09',29800,10]],itinerary:[
        ['1–3','伦敦 · 开营','抵达伦敦，进行安全培训，分组完成城市观察手册。'],
        ['4–6','牛津 · 学院课堂','在导师带领下走访学院，参加英文表达与辩论工作坊。'],
        ['7–10','伦敦 · 结营展示','参观大英博物馆，整理观察笔记并完成成果展，搭机回国。']
      ],included:'往返航班、食宿、课程、导师、学习材料及随队服务。',notice:'适合 10 至 16 岁学生与陪同家长。请准备护照及监护授权材料，签证另计。'
    },
    {
      id:'kansai',code:'GT-JP-002',name:'日本关西深度游 7天6晚',type:'参团游',region:'亚洲',city:'上海',
      photo:'kyoto',plan:'关西古都线',tags:['京都慢游','奈良公园','温泉旅馆'],
      intro:'沿着京都石板路探访古寺与町屋，留一个下午在奈良公园看小鹿，入住日式温泉旅馆。',
      dates:[['03-21',9680,10],['04-02',10880,6]],itinerary:[
        ['1–2','大阪','上海飞抵关西，游览大阪城和道顿堀。'],['3–5','京都','漫步清水寺、祇园与岚山，体验茶道。'],['6–7','奈良与返程','参观东大寺与奈良公园，返回上海。']
      ],included:'往返机票、当地交通、酒店、所列门票、团队餐与中文导游。',notice:'赏花受气候影响。签证及个人消费另计。'
    },
    {
      id:'paris',code:'FIT-PAR',name:'巴黎塞纳河畔自由行 7天5晚',type:'自由行',region:'欧洲',city:'上海',
      photo:'paris',plan:'往返机票＋市区酒店',tags:['机酒套餐','市区连住','自由探索'],
      intro:'入住交通便利的巴黎市区酒店，五晚连住。美术馆、街边咖啡馆和旧书摊都由你自己安排行程。',
      dates:[['04-23',12999,20],['05-16',13999,14]],itinerary:[
        ['1','飞抵巴黎','从上海出发，自行前往酒店入住。'],['2–5','市区自由活动','推荐沿塞纳河游览奥赛博物馆、卢浮宫与埃菲尔铁塔。'],['6–7','退房返程','自行前往机场，次日抵达上海。']
      ],included:'上海往返巴黎经济舱含税机票、五晚双人间住宿与早餐。',notice:'推荐景点仅供参考，门票、签证、市内交通和接送机另计。'
    },
    {
      id:'beijing-culture',code:'ST-BJ-002',name:'北京故宫非遗研学 5天4晚',type:'研学',region:'中国',city:'北京',
      photo:'wall',plan:'故宫非遗体验课',tags:['亲子研学','榫卯工坊','长城徒步'],
      intro:'从长城的砖石到故宫的屋脊，观察古建筑的结构，动手拼出一件榫卯作品。',
      dates:[['02-05',4980,18],['07-18',5280,10]],itinerary:[
        ['1','北京集合','开营，领取课程手册和分组任务。'],['2–3','故宫与工坊','寻访中轴线，学习识别屋脊瑞兽，体验榫卯拼装。'],['4–5','长城与结营','走访长城，分享建筑观察作品，家长接营。']
      ],included:'营期食宿、课程讲师、材料、门票和北京当地交通。',notice:'适合 8 至 15 岁亲子家庭，往返北京交通自理。'
    },
    {
      id:'maldives',code:'FIT-MLE',name:'马尔代夫水屋度假 6天4晚',type:'自由行',region:'亚洲',city:'北京',source:'凯撒甄选',
      photo:'beach',plan:'双人水屋＋快艇接送',tags:['海岛度假','一岛一酒店','含早晚餐'],
      intro:'快艇上岛，推开露台门就是泻湖。入住水上别墅，白天浮潜，傍晚在沙滩看落日。',
      dates:[['02-18',16500,8],['05-02',16900,4]],itinerary:[
        ['1','马累','北京飞往马累，乘快艇上岛。'],['2–4','海岛时光','岛上自由活动，可另订出海观豚或潜水课程。'],['5–6','离岛','快艇返回机场，乘机返京。']
      ],included:'往返含税机票、四晚双人水屋、早晚餐及快艇接送。',notice:'房态需酒店二次确认。出海项目及午餐另计。'
    },
    {
      id:'china-inbound',code:'IN-BJ',name:'北京古都文化体验 5天4晚',type:'参团游',region:'中国',direction:'入境游',city:'北京',photo:'wall',
      plan:'英语导览小团',tags:['英语导游','长城','胡同文化'],intro:'为入境宾客安排从机场接机到古都游览的英文服务，登长城、游故宫，深入老北京胡同。',
      dates:[['04-12',5680,10],['06-08',5980,10]],itinerary:[['1','北京接机','入住市中心酒店。'],['2–4','古都探访','英文讲解故宫、慕田峪长城与天坛，体验胡同生活。'],['5','送机','按航班时间安排离店。']],
      included:'当地接送、酒店、景点首道门票及英语导游。',notice:'国际机票与入境手续自理，预订时请提供抵离航班。'
    },
    {
      id:'dubai',code:'GT-DXB',name:'迪拜与阿布扎比 6天5晚',type:'参团游',region:'中东非',city:'北京',photo:'dubai',source:'凯撒甄选',
      plan:'双城探索',tags:['沙漠日落','城市建筑','海滨度假'],intro:'从迪拜的天际线走到阿布扎比的艺术空间，傍晚在沙丘看日落。',
      dates:[['02-12',11800,16],['03-06',12200,14]],itinerary:[['1–2','迪拜','抵达后游览老城和香料市集。'],['3–4','阿布扎比','参观卢浮宫分馆与海滨大道。'],['5–6','沙漠与返程','傍晚进入沙漠营地，次日返京。']],
      included:'往返机票、住宿、团队餐、当地交通与中文导游。',notice:'沙漠自费项目另计，报名后需供应商确认余位。'
    },
    {
      id:'sydney',code:'FIT-SYD',name:'悉尼港湾自由行 7天5晚',type:'自由行',region:'澳美新',city:'广州',photo:'sydney',
      plan:'往返机票＋港湾住宿',tags:['海港晨光','市区连住','含早餐'],intro:'住在环形码头附近，步行前往悉尼歌剧院，搭渡轮穿行于港湾之间。',
      dates:[['02-26',11680,16],['04-10',12880,10]],itinerary:[['1–2','广州至悉尼','夜航抵达悉尼，自行前往酒店。'],['3–6','自由活动','推荐游览岩石区、歌剧院和邦迪海滩。'],['7','返程','退房后乘机回广州。']],
      included:'往返含税机票与五晚双人间含早住宿。',notice:'签证、接送、门票与当地交通自理。'
    },
    {
      id:'japan-visa',code:'SV-JP',name:'日本旅游签证代办',type:'单项服务',region:'亚洲',city:'北京',photo:'fuji',
      plan:'单次旅游签证',duration:'8–10 个工作日',tags:['材料预审','代送签','进度查询'],intro:'按申请人情况整理材料清单，提供资料预审、送签及取件服务。',
      dates:[['01-11',980,20],['01-18',980,15]],itinerary:[['1','准备材料','准备护照、照片、申请表及资产证明。'],['2','材料预审','专员核对资料，按受理要求补充后送签。'],['3','取件','受理结束后通知取件或安排邮寄。']],
      included:'每人代办服务费，含材料预审、送签及取件。',notice:'所选日期为提交资料日期。审核时间与结果以受理机构为准，邮费、加急费用另计。'
    },
    {
      id:'airport-transfer',code:'SV-CAR',name:'接送机服务',type:'单项服务',region:'全球',city:'全国',photo:'paris',unit:'单',
      plan:'目的地用车',duration:'出行前 24 小时确认',tags:['航班接送','专车服务'],intro:'根据抵离航班时间安排车辆，提前核对行李数量与接送地址。',
      dates:[['02-03',280,10],['02-18',280,8]],itinerary:[['1','提供用车信息','准备航班号、接送地址、人数、行李数与车型要求。'],['2','确认车辆','核对车型和上车时间，出行前确认司机信息。']],
      included:'每单一次标准车型接送服务。',notice:'车型升级及超出接送范围的差价另计。'
    },
    {
      id:'travel-insurance',code:'SV-INS',name:'境外旅行保险代购',type:'单项服务',region:'全球',city:'全国',photo:'sydney',
      plan:'保单代购',duration:'当天出单',tags:['旅行保障','按人办理'],intro:'按目的地与出行时间核对保障计划，协助办理保单。',
      dates:[['01-11',80,20],['02-18',80,12]],itinerary:[['1','核对出行信息','准备被保人证件、出行日期和目的地。'],['2','确认计划','核对保障范围及费用，完成投保后查收电子保单。']],
      included:'按人收取代购服务费。',notice:'保费按保障计划另行报价，保障范围和生效时间以保单为准。'
    },
    {
      id:'hotel',code:'SV-HT',name:'海外酒店代订',type:'单项服务',region:'全球',city:'全国',photo:'beach',unit:'单',
      plan:'单酒店预订',duration:'1 个工作日内确认',tags:['房型咨询','早餐确认'],intro:'按入住日期、城市、客房数量与早餐需求查询酒店房态。',fee:300,
      itinerary:[['1','提供需求','请提供入住人、城市、日期、房型及早餐要求。'],['2','核对报价','确认酒店房价和取消政策后由顾问协助办理。']],
      included:'酒店预订服务费。',notice:'房费另计，由顾问确认房态后办理。'
    },
    {
      id:'flight',code:'SV-AIR',name:'国际机票代订',type:'单项服务',region:'全球',city:'全国',photo:'castle',
      plan:'航段询价与出票',duration:'按出票时限办理',tags:['航段询价','舱位查询'],intro:'向票务顾问提供目的地与日期，比较直飞、中转航班及舱位选择。',fee:400,
      itinerary:[['1','航段询价','请提供乘机人数量、出发地、目的地、日期及舱位偏好。'],['2','到店办理','确认票价、行李额、退改条件及证件信息后办理出票。']],
      included:'机票代订服务费。',notice:'机票款另计，此项由门店受理。'
    }
  ].map(({routes,...item}) => {
    const service = item.type === '单项服务';
    const [dateLabel,planLabel,stockUnit]=labels[item.type];
    const lines=(routes||[{}]).map(({cabins,defaultCabin,...line},index)=>{
      const options=(cabins||[{}]).map(option=>{
        const data={source:'凯撒自营',direction:item.region==='中国'?'国内游':'出境游',unit:'人',
          duration:item.name.match(/\d+天\d+晚/)?.[0],...item,...line,...option};
        const {photo,city,route,routeName,plan,cabin}=data;
        const image=['study','cruise'].includes(photo)?'../client/assets/product-'+photo+'.jpg':'../website/assets/'+photo+'.webp';
        const dates=(data.dates||[]).map(([day,price,left])=>({
          date:'2027-'+day,price,left,number:[item.code,index?route:null,'2027'+day.replace('-','')].filter(Boolean).join('-')
        }));
        const choice=[...new Set([routeName,plan].filter(Boolean))].join(' · ');
        const included=cabin?plan+'每人床位（'+option.feature+'）、'+line.included:data.included;
        return {...data,dates,image,service,dateLabel,planLabel,stockUnit,choice,included,
          pair:data.pair||item.type==='邮轮'||item.type==='自由行',origin:city+(service?'受理':'出发')};
      });
      const preferred=options.find(p=>p.cabin===defaultCabin)||options[0];
      const days=[...new Set(options.flatMap(p=>p.dates.map(d=>d.date)))].sort();
      return {route:line.route,options,preferred,days};
    });
    // 没有线路参数的旧地址仍用原行程和默认舱型。
    return {...lines[0].preferred,routes:lines};
  });
  const get = id => products.find(p => p.id === id);
  const money = n => '¥'+n.toLocaleString('zh-CN');
  const onDay=(offer,day)=>offer.dates.find(d=>d.date===day);
  const available=(line,day)=>line.options.filter(p=>onDay(p,day)?.left>0);
  // 同一天优先保留原舱型。仅在原日期或舱型不可选时，官网提示并显示替代选择。
  function choose(product,{route,cabin,schedule}={}){
    if(!product)return;
    const line=route ? product.routes.find(r=>r.route===route) :
      product.routes.find(r=>r.days.includes(schedule))||product.routes[0];
    if(!line)return;
    const day=available(line,schedule).length?schedule:line.days.find(d=>available(line,d).length);
    const choices=available(line,day);
    const offer=choices.find(p=>p.cabin===cabin) ||
      (choices.includes(line.preferred)?line.preferred:choices[0]) || line.preferred;
    return {line,offer,slot:onDay(offer,day)};
  }
  // 一张产品卡只使用同一条线路、同一规格和同一日期的展示信息。
  function best(product,filter=()=>true,soon=false){
    const matches=[];
    for(const line of product.routes){
      for(const offer of line.options){
        const dates=offer.dates.length?offer.dates.filter(d=>d.left):[null];
        for(const slot of dates){
          const price=slot?.price??offer.fee;
          if(filter(offer,slot,price))matches.push({offer,slot,price,date:slot?.date});
        }
      }
    }
    return matches.sort((a,b)=>(soon?(a.date||'9999').localeCompare(b.date||'9999'):0)||a.price-b.price)[0];
  }
  const selection=(p,day)=>({schedule:day,...(p.route&&{route:p.route}),...(p.cabin&&{cabin:p.cabin})});
  const mobile=(p,day)=>'../client/product-detail.html?'+new URLSearchParams({from:'website',id:p.id,...selection(p,day)});
  return {products,types,get,money,onDay,available,choose,best,selection,mobile};
})();
