# 旅行社分销商小程序

打开 [原型总览](index.html)。左侧选择页面，中央为 375×812 手机预览。打开独立页面可在手机浏览器试用。需要分享至本机其他标签页时，建议在项目根目录运行 `python3 -m http.server 8080`，打开 `http://localhost:8080/distributor/`。

## 实施范围

集团销售顾问的移动工作台负责本企业客户、报价和预订。游客端负责产品浏览及客户服务。后台「分销渠道」维护合作信息、销售范围和佣金政策，「分销记录」跟踪订单，「分销对账」交财务处理。本入口服务分销企业的一线销售，集中选品、分享和代客办理。后台配置、计调确认、履约与财务办理通过原型展示结果。

需求中的页面名逐项展开后为 25 个界面，首批 12 个，第二批 13 个。客户列表和详情共用同一个 HTML，分享面板有独立 HTML 供预览，也从产品详情原位弹出。

| 批次及页面 | 操作与上下游 | 回归 |
| --- | --- | --- |
| 登录 | 微信或手机号进入，用企业邀请码直接绑定 | 两种登录及已绑定再次进入 |
| 首页 | 销售查看当月业绩并进入选品、客户、活动等常用业务 | 六项快捷入口、轮播与热销卡片 |
| 产品列表 | 读取上架产品及企业、个人都授权的产品线 | 关键词、月份、目的地、品类及空态 |
| 产品详情 | 选出发日期、看价格与行程，进入分享或下单 | 收藏、库存、行程、费用和签约文件 |
| 分享面板 | 生成带销售来源与客户参数的分享 | 小程序卡片预览、海报及复制 |
| 海报生成 | 从产品或活动生成推荐物料 | 三模板、图片保存和访客二维码 |
| 下单填写 | 销售沿四步录入资料、复用客户并核对价格 | 人数、护照、服务、联系人和金额 |
| 支付方式 | 游客线上付或分销商代付 | 支付链接、企业余额、授信和转账凭证 |
| 下单成功 | 查看订单或分享支付入口 | 订单号、金额和继续下单 |
| 合同签署 | 游客阅读、确认并签署，签完进入档案 | 滚动要求、验证码与现场签名 |
| 订单列表 | 按主状态定位可办理订单 | 八个筛选项及状态动作 |
| 订单详情 | 查支付、签署、来源、履约和佣金 | 支付至完成，跟踪售后 |
| 完善信息 | 补姓名、头像和手机，查看后台配置 | 首登和保存后首页显示 |
| 待签合同 | 从已付款订单进入签署 | 订单、游客、金额及截止 |
| 活动中心 | 查在办及预告活动 | 两个活动状态 |
| 活动详情 | 核对活动适用范围与额外奖励 | 适用产品及活动海报 |
| 售后申请 | 改签、退订或投诉，提交后由后台处理 | 订单详情显示工单及进度 |
| 个人中心 | 查身份、权限和月业绩 | 各个人业务入口 |
| 我的客户 | 手工新增，或从分享访问、下单沉淀 | 详情、历史订单、推荐及跟进 |
| 我的佣金 | 查待结算、已结算明细和 T+15 日期 | 退款重算，无提现入口 |
| 我的合同 | 只读归档 | 搜索、预览、PDF 和补发 |
| 我的收藏 | 查已收藏产品 | 收藏与移除同步 |
| 素材库 | 查四类产品营销素材 | 预览、转发、保存和文案 |
| 消息中心 | 按业务查看通知 | 分类、已读和关联入口 |
| 设置 | 查看安全资料、偏好、反馈和退出 | 偏好保存及重新登录 |

## 演示口径

- 售价口径按每位成人最低成交价解释，输入项为在底价上的每成人加价。结算与合同的正式口径由后台决定。金额按基础佣金、阶梯奖励、活动奖励三项展示。
- 分享归因按访客或已指定客户记录，首次登记、每次点击刷新 30 天有效期，创建订单时锁定，退款不改变归属。演示状态保存在同一浏览器与同一站点。
- 企业邀请码示例 `CAISSA2026`，验证码示例 `123456`。微信、短信、支付、对公凭证核对、合同签章和结算均使用本地演示。复制链接、二维码、海报图片及合同 PDF 可在本地试用。

## 浏览器验收

以 Chrome 校验 25 个页面在 375×812 下渲染，无横向溢出或页面脚本错误。桌面目录跟随手机内页面变化，独立页面按钮保留产品、客户和订单参数。

- 微信及手机号演示登录、企业邀请码、本次完善资料和再次登录
- 产品检索、筛选空态及企业授权、个人授权、上架状态取交集
- 转发归因、游客咨询、两位成人含保险下单 ¥8,267、客户付款、验证码签署、PDF 下载、履约状态
- 手写签名归档、企业授信代付、对公转账凭证待核对
- 售后申请及订单状态、工单编号和后台办理进度
- 海报模板切换、带归因二维码的 PNG 下载、素材库短视频播放
- 末次点击归因、30 天过期、全额退款佣金归零、部分退款按实际收款比例重算

## 配图

使用内置 ImageGen 生成目的地照片和演示头像，文件存放在 [assets](assets/)。云南目的地短片由配图制作。Tailwind 工具类已编译在本地，无需联网加载样式。

目的地配图提示词

> Use case photorealistic-natural. A precisely aligned 3-column by 2-row contact sheet of SIX unrelated, authentic travel photographs for a travel app. Overall landscape 3:2. Perfectly equal rectangular tiles, straight boundaries at x=33.333%,66.666% and y=50%, absolutely no gaps, margins or borders. Every tile is its own polished bright professional travel photography, with crisp natural color. Top left: Yunnan Dali Erhai lake, distant green mountains and Bai village white buildings with blue sky and wisps of cloud, calm blue foreground. Top center: Japanese Honshu Mount Fuji above Chureito pagoda and subtle scarlet autumn foliage. Top right: overhead coastal view of Sanya Yalong Bay with curved white beach, lush palm shore, turquoise water. Bottom left: Bangkok Wat Arun temple on Chao Phraya River golden evening. Bottom center: Vietnam Da Nang coastline with tropical palms and green peninsula in bright sunshine. Bottom right: wide dramatic jade-blue lake under bright snow mountains in Yunnan, panoramic composition, dark navy mountain in left third and illuminated peaks to right, for a promo card background. No lettering, no watermarks, no UI, no graphic elements anywhere.

销售头像提示词

> Use case photorealistic-natural. One square avatar photograph for a professional Chinese travel consultant in a mobile app. A friendly Chinese man around age 34 with a calm slight smile, short neat black hair, navy casual jacket over a white crew neck, facing directly forward with relaxed shoulders. Head and shoulders centered with comfortable room for a round crop. Light powder blue seamless studio backdrop. Natural soft lighting, crisp modern commercial photography, subtle warm skin tones. No props, no logos, no text or decorations.
