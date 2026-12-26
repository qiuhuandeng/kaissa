(function () {
  const bootScript = document.currentScript;
  // 切换到不同层级的目录后，浏览器会按新地址重新解析 script.src。
  const shellUrl = new URL(bootScript.src || "../../shared/nav-merchant.js", window.location.href);
  // 发布时填入带内容版本的文件名。本地直接打开 HTML 仍使用原目录。
  const shellAssets = {};
  const routeIndex = null;
  const assetUrl = file => new URL(shellAssets[file.split("?")[0]] || file, shellUrl).href;
  const libraries = {
    JSZip: "vendor/jszip-3.10.1.min.js",
    CaesarPdfText: "vendor/pdfjs-5.7.284-text.min.js",
    AirOrdersExcel: "air-orders-excel.js",
    echarts: "vendor/echarts-6.0.0.min.js"
  };
  const loadingLibraries = new Map();
  window.caesarLoadLibrary = function (name) {
    if (!Object.hasOwn(libraries, name)) return Promise.reject(new Error("未知组件"));
    if (window[name]) return Promise.resolve(window[name]);
    if (!loadingLibraries.has(name)) {
      const request = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = assetUrl(libraries[name]);
        script.dataset.caesarShell = "true";
        const fail = () => {
          script.remove();
          reject(new Error("组件未能加载，请重试"));
        };
        script.onload = () => window[name] ? resolve(window[name]) : fail();
        script.onerror = fail;
        document.head.append(script);
      }).finally(() => loadingLibraries.delete(name));
      loadingLibraries.set(name, request);
    }
    return loadingLibraries.get(name);
  };
  if (!document.querySelector('script[data-caesar-action-menus]')) {
    const actionMenuScript = document.createElement('script');
    actionMenuScript.dataset.caesarActionMenus = 'true';
    actionMenuScript.src = assetUrl('action-menus.js?v=20261018-global1');
    actionMenuScript.async = false;
    document.head.appendChild(actionMenuScript);
  }
  // 本期收起包机项目及依赖该项目的办理入口。历史订单、收付和报表原数保留。
  window.caesarAirCharterEnabled = false;
  function deferredCharterDestination(url) {
    if (window.caesarAirCharterEnabled) return null;
    const { pathname, searchParams } = url;
    if (/\/tour\/air-charter(s|-detail)\.html$/.test(pathname)) return new URL("air-orders.html", url);
    if (pathname.endsWith("/tour/air-order-edit.html") && searchParams.get("type") === "charter" && !searchParams.has("id")) {
      return new URL("air-order-edit.html", url);
    }
    if (searchParams.get("business") === "aircharter") {
      if (pathname.endsWith("/finance/air-settlement.html")) return new URL("air-settlement.html", url);
      if (pathname.endsWith("/approval/approvals.html")) return new URL("approvals.html?view=todo", url);
    }
    return null;
  }

  const isAir1 = url => url.pathname.includes("/merchant/air1/");
  function merchantDestination(url) {
    // 老的外采入口和内部供票地址归回各自的菜单，保留单号、账期和明细筛选。
    const params = url.searchParams;
    if (url.pathname.endsWith("/tour/fulfillment-payment-apply.html")) {
      const target = new URL("fulfillment-cost.html", url);
      target.search = url.search;
      target.searchParams.delete("tab");
      target.searchParams.set("view", "payment");
      return target;
    }
    const path = url.pathname;
    // 已撤下的独立页面只属于航服1。两版同名页面仍以原地址打开航服2。
    if (isAir1(url)) {
      if (/\/finance\/finance-(invoice|nc)\.html$/.test(path) && params.get("business") !== "airclose") {
        const other = new URL(url);
        other.pathname = path.replace("/merchant/air1/", "/merchant/");
        return other;
      }
      if (path.endsWith("/approval/approvals.html") && !params.has("business")) {
        return new URL("../../approval/approvals.html?view=todo", url);
      }
    } else if (/\/tour\/air-(teams|import)\.html$/.test(path) ||
        path.endsWith("/tour/resource-procurement-inventory.html") && params.get("kind") === "air" ||
        path.endsWith("/finance/air-bills.html") ||
        path.endsWith("/finance/air-reconciliation.html") && ["供应商账单","平台订单","银行流水"].includes(params.get("kind"))) {
      const target = new URL(url);
      target.pathname = path.replace(/\/merchant\//, "/merchant/air1/");
      return target;
    } else if (path.endsWith("/tour/supplier-reconciliation.html") && params.get("air") === "1") {
      const target = new URL("../air1/finance/air-reconciliation.html", url);
      target.search = url.search;
      target.searchParams.delete("air");
      target.searchParams.set("kind", "供应商账单");
      return target;
    }
    if (url.pathname.endsWith("/finance/air-settlement.html") && params.get("kind") === "内部供票") {
      const target = new URL("air-reconciliation.html", url);
      target.search = url.search;
      return target;
    }
    return deferredCharterDestination(url) || reportDestination(url);
  }

  const financeReportPages = {
    cashflow: ['cashflow-reports', '收付明细'],
    balances: ['balance-reports', '往来账龄'],
    prepayments: ['prepayment-reports', '预款余额'],
    funds: ['fund-reports', '资金分析'],
    invoices: ['invoice-reports', '票款核对'],
    accounting: ['accounting-reports', '核算核对']
  };
  function reportDestination(input) {
    const url = new URL(input.href), params = url.searchParams;
    // Retired navigation targets resolve to the surviving business entry.
    const retiredCruise = url.pathname.match(/\/cruise\/(voyages|price-calendar|voyage-calendar|procurement-receipts|inventory-transfers|inventory-locks|guest-preferences)\.html$/)?.[1];
    if (retiredCruise) {
      let target = 'inventory';
      if (retiredCruise === 'procurement-receipts') {
        target = 'procurement-orders';
        if (params.has('id')) params.set('receipt', params.get('id'));
        params.delete('id');
      } else if (retiredCruise === 'guest-preferences') {
        target = 'room-assignments';
        params.set('view', 'preferences');
      } else if (['voyages', 'voyage-calendar'].includes(retiredCruise)) {
        target = (params.get('id') || '').includes('|') ? 'inventory' : 'procurement-orders';
      } else if (retiredCruise === 'price-calendar') {
        target = 'procurement-orders';
        if (params.has('voyage')) params.set('action', 'price');
      }
      url.pathname = url.pathname.replace(/[^/]+\.html$/, target + '.html');
    }
    if (url.pathname.endsWith('/tour/resource-procurement-inventory.html') && (params.get('kind') === 'train' || (params.get('contractNo') || '').startsWith('TRN'))) {
      return new URL('schedules.html?type=train', url);
    }
    if (url.pathname.endsWith('/finance/finance-reports.html')) {
      const old = params.get('report') || 'cashflow';
      const key = ({ receipt: 'cashflow', payment: 'cashflow', 'ar-ap': 'balances', prepay: 'prepayments', fund: 'funds' })[old] || old;
      const target = old === 'profit' ? '../data/monthly-profit-reports.html' : old === 'fund' && params.get('view') === 'pool' ? 'finance-fund-pool.html' : '../data/' + (financeReportPages[key] || financeReportPages.cashflow)[0] + '.html';
      const next = new URL(target, url);
      if (['receipt', 'payment'].includes(old)) params.set('type', old);
      params.delete('report');
      next.search = params.toString(); next.hash = url.hash;
      return next;
    }
    if (url.pathname.endsWith('/data/report-management.html') && params.get('section') === 'scenarios') {
      url.pathname = url.pathname.replace('report-management.html', 'report-scenarios.html');
      params.delete('section');
    }
    if (url.pathname.endsWith('/data/return-report-details.html') && (params.get('mode') === 'flows' || params.get('view') === 'flows')) {
      url.pathname = url.pathname.replace('return-report-details.html', 'accounting-reports.html');
      params.set('section', 'confirmations'); params.delete('view');
    }
    return url;
  }
  const initialReportUrl = merchantDestination(new URL(location.href));
  if (initialReportUrl.href !== location.href) { location.replace(initialReportUrl.href); return; }
  const menu = [
    {
      title: "工作",
      icon: "chart",
      href: "dashboard.html",
    },
    {
      title: "资源",
      icon: "file",
      children: [
        {
          title: "基础资源",
          children: [
            { title: "景点库", href: "resource/resource-masterdata.html?type=poi" },
            { title: "酒店库", href: "resource/resource-masterdata.html?type=hotel" },
            { title: "餐厅库", href: "resource/resource-masterdata.html?type=restaurant" },
            { title: "车型库", href: "resource/resource-masterdata.html?type=vehicle" },
            { title: "别名库", href: "resource/resource-masterdata.html?type=alias" },
          ],
        },
        {
          title: "航空资源",
          children: [
            { title: "航空公司", href: "resource/resource-airlines.html" },
            { title: "航线库", href: "resource/resource-flight-routes.html" },
            { title: "航司协议", href: "resource/resource-flight-block.html" },
          ],
        },
        {
          title: "专列资源",
          children: [
            { title: "运营商", href: "resource/resource-train-operators.html" },
            { title: "车次库", href: "resource/resource-train-trips.html" },
            { title: "专列模板", href: "resource/resource-train-routes.html" },
          ],
        },
        {
          title: "产品配置",
          children: [
            { title: "目的地分类", href: "product/product-destination-config.html" },
            { title: "出发地配置", href: "product/product-departure-config.html" },
            { title: "签证国家", href: "resource/visa-library.html" },
          ],
        },
        { title: "供应商", href: "resource/suppliers.html" },
        { title: "领队资源", href: "resource/resource-tour-leaders.html" },
      ],
    },
    {
      title: "产品中心",
      icon: "map",
      children: [
        { title: "自营产品", href: "product/products.html" },
        {
          title: "外采产品",
          children: [
            { title: "产品市场", href: "product/product-market.html" },
            { title: "代理产品", href: "product/product-outsource-list.html" },
          ],
        },
        {
          title: "销售政策",
          children: [
            { title: "定价策略", href: "product/product-pricing.html" },
            { title: "佣金政策", href: "channel/commission_rules.html" },
            { title: "退改规则", href: "resource/refund-rules.html" },
          ],
        },
      ],
    },
    {
      title: "单团会奖",
      icon: "users",
      hidden: true,
      children: [
        { title: "单团项目", href: "tour/product-custom-list.html" },
        { title: "项目团控", href: "tour/schedules.html?mice=1" },
        { title: "项目采购", href: "tour/fulfillment-cost.html?mice=1" },
      ],
    },
    {
      title: "会奖",
      icon: "target",
      children: [
        { title: "会奖项目", href: "mice/projects.html" },
        { title: "会奖单团", href: "mice/tours.html" },
      ],
    },
    {
      title: "履约中心",
      icon: "clipboard",
      children: [
        { title: "团期订单", href: "tour/schedule-orders.html" },
        { title: "团期管理", href: "tour/schedules.html" },
        { title: "团期结算", href: "tour/fulfillment-cost.html" },
        { title: "付款申请", href: "tour/fulfillment-payment-apply.html" },
        { title: "签证办理", href: "tour/visa-processing.html" },
        { title: "供应商对账", href: "tour/supplier-reconciliation.html" },
      ],
    },
    {
      title: "邮轮中心",
      icon: "ship",
      children: [
        { title: "航次库存", children: [
          { title: "采购合同", href: "cruise/procurement-contracts.html" },
          { title: "航次管理", href: "cruise/procurement-orders.html" },
          { title: "库存管理", href: "cruise/inventory.html" },
          { title: "共享库存", href: "cruise/inventory-pools.html" },
        ] },
        { title: "分房管理", children: [
          { title: "房号管理", href: "cruise/room-assignments.html" },
          { title: "名单管理", href: "cruise/passenger-manifests.html" },
          { title: "分团与领队", href: "cruise/service-groups.html" },
        ] },
      ],
    },
    {
      title: "航服1",
      icon: "plane",
      children: [
        {
          title: "航服业务",
          children: [
            { title: "机票订单", href: "air1/tour/air-orders.html" },
            { title: "团队供票", href: "air1/tour/air-teams.html" },
            { title: "机位管理", href: "air1/tour/resource-procurement-inventory.html?kind=air" },
            { title: "出票核对", href: "air1/tour/air-import.html" },
            { title: "退改处理", href: "air1/tour/air-changes.html" },
          ],
        },
        {
          title: "结算与对账",
          children: [
            { title: "业务结算", href: "air1/finance/air-settlement.html" },
            { title: "客户对账", href: "air1/finance/air-bills.html" },
            { title: "采购对账", href: "air1/finance/air-reconciliation.html" },
            { title: "内部对账", href: "air1/finance/air-reconciliation.html?kind=内部供票" },
          ],
        },
      ],
    },
    {
      title: "航服2",
      icon: "plane",
      children: [
        {
          title: "航服业务",
          children: [
            { title: "机票订单", href: "tour/air-orders.html" },
            { title: "退改处理", href: "tour/air-changes.html" },
          ],
        },
        {
          title: "结算与对账",
          children: [
            { title: "业务结算", href: "finance/air-settlement.html" },
            { title: "BSP 大账单", href: "finance/air-reconciliation.html" },
            { title: "内部成本接收", href: "finance/air-reconciliation.html?kind=内部供票" },
          ],
        },
      ],
    },
    {
      title: "销售中心",
      icon: "clipboard",
      children: [
        { title: "产品预订", href: "sales/sales-product-quote.html" },
        { title: "意向订单", href: "sales/orders-intent.html" },
        { title: "订单管理", href: "sales/orders.html" },
        { title: "收款认领", href: "sales/payment-claim.html" },
        { title: "售后处理", href: "sales/orders-after-sales.html" },
        { title: "合同管理", href: "sales/contracts.html" },
      ],
    },
    {
      title: "门店中心",
      icon: "target",
      children: [
        {
          title: "门店管理",
          children: [
            { title: "门店管理", href: "sales/store/index.html" },
            { title: "门店客户", href: "member/store-customers.html" },
            { title: "门店成员", href: "sales/store/members.html" },
            { title: "预存余额", href: "sales/store/predeposit.html" },
            { title: "门店对账", href: "sales/store/reconciliation.html" },
          ],
        },
        {
          title: "呼叫中心",
          children: [
            { title: "电销意向", href: "sales/call-center/intents.html" },
            { title: "电销顾问", href: "sales/call-center/consultants.html" },
            { title: "电销业绩", href: "sales/call-center/performance.html" },
          ],
        },
      ],
    },
    {
      title: "客户管理", icon: "users", children: [{ title: "企业客户", href: "customer/enterprise-list.html" }]
    },
    {
      title: "渠道中心",
      icon: "handshake",
      children: [
        {
          title: "分销合作",
          children: [
            { title: "分销渠道", href: "channel/distributors.html" },
            { title: "渠道报价", href: "channel/pricing.html" },
            { title: "分销记录", href: "channel/distribution-orders.html" },
            { title: "分销对账", href: "channel/distribution-reconciliation.html" },
          ],
        },
        {
          title: "OTA平台",
          children: [
            { title: "店铺配置", href: "channel/ota_shops.html" },
            { title: "商品映射", href: "channel/ota_products.html" },
            { title: "平台对账", href: "channel/ota_reconcile.html" },
            { title: "异常日志", href: "channel/ota_exceptions.html" },
          ],
        },
      ],
    },
    {
      title: "营销中心",
      icon: "gift",
      children: [
{
  "title": "营销工具",
  "children": [
    {
      "title": "营销活动",
      "href": "marketing/activities.html"
    },
    {
      "title": "优惠券",
      "href": "marketing/coupon-templates.html"
    },
    {
      "title": "发券管理",
      "href": "marketing/coupon-issue.html"
    },
    {
      "title": "发券记录",
      "href": "marketing/coupon-ledger.html"
    }
  ]
},
{
  "title": "销售激励",
  "children": [
    {
      "title": "激励团组",
      "href": "marketing/incentive-groups.html"
    },
    {
      "title": "激励规则",
      "href": "marketing/incentive-rules.html"
    },
    {
      "title": "激励统计",
      "href": "marketing/incentive-triggers.html"
    },
    {
      "title": "发放记录",
      "href": "marketing/incentive-payouts.html"
    }
  ]
},
        {
          title: "小程序运营",
          children: [
            { title: "网店装修", href: "marketing/miniapp-pages.html" },
            { title: "专题活动", href: "marketing/miniapp-templates.html" },
          ],
        },
        { title: "官网配置", href: "marketing/website.html" },
        { title: "素材中心", href: "marketing/miniapp-assets.html" },
      ],
    },
    {
  "title": "会员中心",
  "icon": "users",
  "children": [

    {
      "title": "等级管理",
      "children": [
        {
          "title": "等级规则",
          "href": "member/level-rules.html"
        },
        {
          "title": "等级评估",
          "href": "member/level-tasks.html"
        },
        {
          "title": "等级变更",
          "href": "member/level-changes.html"
        }
      ]
    },
    {
      "title": "积分管理",
      "children": [
        {
          "title": "积分规则",
          "href": "member/point-rules.html"
        },
        {
          "title": "积分任务",
          "href": "member/behavior-tasks.html"
        },
        {
          "title": "积分流水",
          "href": "member/point-ledger.html"
        },
        {
          "title": "积分发放",
          "href": "member/point-dispatch.html"
        },
        {
          "title": "兑换订单",
          "href": "member/shop-orders.html"
        }
      ]
    },
    {
      "title": "权益管理",
      "children": [
        {
          "title": "会员权益",
          "href": "member/own-benefits.html"
        },
        {
          "title": "会员活动",
          "href": "member/member-events.html"
        }
      ]
    },
    {
      "title": "会员章程",
      "href": "member/charters.html"
    }
  ]
},
    {
      title: "财务",
      icon: "wallet",
      children: [
        {
          title: "收款应收",
          children: [
            { title: "到账流水", href: "finance/receipts.html" },
            { title: "认款复核", href: "finance/finance-matching.html" },
            { title: "应收管理", href: "finance/finance-receivable.html" },
            { title: "预收管理", href: "finance/finance-advance-receipts.html" },
            { title: "预存账户", href: "finance/finance-predeposit.html" },
            { title: "退款执行", href: "finance/finance-refund-execute.html" },
            { title: "转款处理", href: "finance/finance-transfer-records.html" },
          ],
        },
        {
          title: "成本应付",
          children: [
            { title: "账单核验", href: "finance/finance-supplier-bills.html" },
            { title: "应付管理", href: "finance/finance-payable.html" },
            { title: "付款复核", href: "finance/finance-payment-apply.html" },
            { title: "付款管理", href: "finance/finance-payment-management.html" },
            { title: "回单核销", href: "finance/finance-remittance.html" },
            { title: "预付管理", href: "finance/finance-prepayment-offset.html" },
          ],
        },
        {
          title: "结算对账",
          children: [
            { title: "业务结算", href: "finance/finance-settlement.html" },
            { title: "渠道结算", href: "finance/finance-channel-settlement.html" },
            { title: "门店对账", href: "finance/finance-store-reconciliation.html" },
            { title: "公司间对账", href: "finance/finance-intercompany-reconciliation.html" },
            { title: "期间关账", href: "finance/finance-period-close.html" },
          ],
        },
        {
          title: "资金票据",
          children: [
            { title: "资金池", href: "finance/finance-fund-pool.html" },
            { title: "资金调拨", href: "finance/finance-control.html?view=fund-transfer" },
            { title: "发票管理", href: "finance/finance-invoice.html" },
          ],
        },
        {
          title: "航服财务",
          children: [
            { title: "收款与退款", href: "finance/air-funds.html" },
            { title: "付款与预付", href: "finance/air-funds.html?tab=付款办理" },

            { title: "发票管理", tabTitle: "航服票据", href: "finance/finance-invoice.html?business=airclose" },
            { title: "凭证核对", href: "finance/finance-nc.html?business=airclose" },
          ],
        },
        { title: "NC推送", href: "finance/finance-nc.html" },
        { title: "收付款配置", href: "finance/finance-account-settings.html" },
      ],
    },
    {
      title: "数据中心",
      icon: "trend",
      children: [
        {
          title: "经营分析",
          children: [
            { title: "经营总览", href: "data/performance-reports.html" },
            { title: "月度损益", href: "data/monthly-profit-reports.html" },
            { title: "产品分析", href: "data/product-reports.html" },
            { title: "渠道分析", href: "data/channel-reports.html" },
            { title: "门店分润", href: "data/store-profit-reports.html" },
            { title: "业务毛利", href: "data/settlement-reports.html" },
            { title: "供应商分析", href: "data/supplier-reports.html" },
          ],
        },
        {
          title: "业务明细",
          children: [
            { title: "订单明细", href: "data/order-report-details.html" },
            { title: "回团明细", href: "data/return-report-details.html" },
          ],
        },
        {
          title: "资金核算",
          children: [
            { title: "收付明细", href: "data/cashflow-reports.html" },
            { title: "往来账龄", href: "data/balance-reports.html" },
            { title: "预款余额", href: "data/prepayment-reports.html" },
            { title: "资金分析", href: "data/fund-reports.html" },
            { title: "票款核对", href: "data/invoice-reports.html" },
            { title: "核算核对", href: "data/accounting-reports.html" },
          ],
        },
        {
          title: "报表管理",
          children: [
            { title: "任务预算", href: "data/budget-targets.html" },
            { title: "数据管理", href: "data/report-management.html" },
          ],
        },
      ],
    },
    {
      title: "审批",
      icon: "bell",
      children: [
        { title: "待我审批", href: "approval/approvals.html?view=todo" },
        { title: "我发起的", href: "approval/approvals.html?view=mine" },
        { title: "抄送我", href: "approval/approvals.html?view=cc" },
        { title: "审批总览", href: "approval/approvals.html?view=overview" },
      ],
    },
    {
      title: "AI",
      icon: "sparkles",
      children: [
        { title: "线路拆解", href: "ai/route_parser.html", ai: true },
        { title: "竞品分析", href: "ai/competitor.html", ai: true },
        { title: "签证审查", href: "ai/visa_checker.html", ai: true },
        { title: "出行助理", href: "ai/travel_assistant.html", ai: true },
      ],
    },
    {
      title: "系统设置",
      icon: "settings",
      children: [
        { title: "组织架构", href: "system/my-org.html" },
        { title: "员工任职", href: "system/staff-management.html" },
        { title: "基础参数", href: "system/business-params.html" },
        { title: "财务设置", href: "finance/finance-currency.html" },
        { title: "通知模板", href: "system/notice-templates.html" },
        { title: "航服设置", href: "system/air-settings.html" },
        { title: "会奖设置", href: "mice/settings.html" },
      ],
    },
  ];
  if (window.caesarAirCharterEnabled) {
    const air = menu.find(item => item.title === "航服2");
    air.children.find(group => group.title === "航服业务").children.push({ title: "包机项目", href: "tour/air-charters.html" });
  }
  const fullMenu = menu.slice();

  const icons = {
    ship: '<path d="M5 12V5h14v7"/><path d="M9 5V2h6v3"/><path d="m3 13 9-3 9 3-3 6H6z"/><path d="M12 10v9"/><path d="M3 21q3-2 6 0 3-2 6 0 3-2 6 0"/>',
    chart: '<path d="M4 19V9"/><path d="M10 19V5"/><path d="M16 19v-7"/><path d="M3 19h18"/>',
    map: '<path d="M9 18 3 20V6l6-2 6 2 6-2v14l-6 2-6-2Z"/><path d="M9 4v14"/><path d="M15 6v14"/>',
    clipboard: '<path d="M9 5h6"/><path d="M9 3h6v4H9z"/><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>',
    plane: '<path d="M3 11 21 3l-7 18-3-7-8-3Z"/><path d="m11 14 10-11"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>',
    wallet: '<path d="M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M16 12h5v4h-5a2 2 0 0 1 0-4Z"/><path d="M3 7l12-4 2 4"/>',
    handshake: '<path d="m8 12 3 3a2 2 0 0 0 3 0l1-1"/><path d="M7 17 3 13l4-4 3 3"/><path d="m17 17 4-4-4-4-3 3"/><path d="M12 8l2-2a2 2 0 0 1 3 0l1 1"/>',
    gift: '<path d="M20 12v8H4v-8"/><path d="M2 7h20v5H2z"/><path d="M12 7v13"/><path d="M12 7H8a2.5 2.5 0 1 1 2.5-2.5L12 7Z"/><path d="M12 7h4a2.5 2.5 0 1 0-2.5-2.5L12 7Z"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    sparkles: '<path d="m12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3Z"/><path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14Z"/><path d="m5 15 .8 2.2L8 18l-2.2.8L5 21l-.8-2.2L2 18l2.2-.8L5 15Z"/>',
    palette: '<path d="M12 22a10 10 0 1 1 10-10 3 3 0 0 1-3 3h-2a2 2 0 0 0-2 2v1a4 4 0 0 1-4 4Z"/><circle cx="7.5" cy="10.5" r=".8"/><circle cx="12" cy="7.5" r=".8"/><circle cx="16.5" cy="10.5" r=".8"/>',
    trend: '<path d="m3 17 6-6 4 4 7-7"/><path d="M14 8h6v6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 1 1 7.1 4l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 19.9 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
    menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  };

  const primaryLabels = {
    单团会奖: "单团",
    邮轮中心: "邮轮",
    工作: "工作",
    数据中心: "数据",
    资源: "资源",
    产品中心: "产品",
    营销中心: "营销",
    会员中心: "会员",
    航服1: "航服1",
    航服2: "航服2",
    销售中心: "销售",
    门店中心: "门店",
    客户管理: "客户",
    渠道中心: "渠道",
    客户: "客户",
    财务: "财务",
    审批: "审批",
    AI: "AI",
    系统设置: "系统",
  };

  const primaryFullLabels = {
    单团会奖: "单团会奖",
    邮轮中心: "邮轮中心",
    工作: "工作台",
    数据中心: "数据中心",
    资源: "资源管理",
    产品中心: "产品中心",
    营销中心: "营销中心",
    会员中心: "会员中心",
    销售中心: "销售中心",
    门店中心: "门店中心",
    客户管理: "客户管理",
    渠道中心: "渠道中心",
    客户: "客户",
    财务: "财务管理",
    审批: "审批中心",
    AI: "AI工具",
    系统设置: "系统设置",
  };

  function createIcon(name) {
    const icon = document.createElement("span");
    icon.className = "nav-icon";
    icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + "</svg>";
    return icon;
  }

  function primaryLabel(item) {
    return primaryLabels[item.title] || item.title.slice(0, 2);
  }

  function primaryFullLabel(item) {
    return primaryFullLabels[item.title] || item.title;
  }

  let primaryScroll = null;
  let secondaryTitle = null;
  let secondaryNav = null;
  let currentPrimaryIndex = 0;
  let primaryTooltip = null;
  let currentRouteUrl = new URL(window.location.href);
  const secondaryOpenStorageKey = "caesar-merchant-secondary-open";
  const secondaryOpenKeys = new Set(readSecondaryOpenKeys());
  const merchantThemeStorageKey = "caesar-merchant-theme";
  const merchantNavLayoutStorageKey = "caesar-merchant-nav-layout";

  const financeControlViewKeys = new Set(["fund-transfer"]);
  const approvalViewKeys = new Set(["todo", "mine", "cc", "overview", "config"]);
  const masterdataRouteKeys = new Set(["poi", "hotel", "restaurant", "vehicle", "alias"]);
  const trafficProcurementKeys = new Set(["air", "cruise"]);
  const merchantBaseUrl = new URL("../merchant/", shellUrl);

  function normalizeMerchantTheme(value) {
    return value === "purple" || value === "teal" || value === "onyx" || value === "titan" ? value : "blue";
  }

  function normalizeMerchantNavLayout(value) {
    return value === "t" ? "t" : "double";
  }

  function readMerchantAppearance() {
    let theme = "blue";
    let navLayout = "double";
    try {
      theme = normalizeMerchantTheme(localStorage.getItem(merchantThemeStorageKey));
      navLayout = normalizeMerchantNavLayout(localStorage.getItem(merchantNavLayoutStorageKey));
    } catch (error) {
      theme = "blue";
      navLayout = "double";
    }
    return { theme, navLayout };
  }

  function applyMerchantAppearance(settings) {
    const next = settings || readMerchantAppearance();
    document.documentElement.dataset.merchantTheme = normalizeMerchantTheme(next.theme);
    document.documentElement.dataset.merchantNavLayout = normalizeMerchantNavLayout(next.navLayout);
  }

  function saveMerchantAppearance(settings) {
    const next = {
      theme: normalizeMerchantTheme(settings && settings.theme),
      navLayout: normalizeMerchantNavLayout(settings && settings.navLayout),
    };
    try {
      localStorage.setItem(merchantThemeStorageKey, next.theme);
      localStorage.setItem(merchantNavLayoutStorageKey, next.navLayout);
    } catch (error) {
      // Local storage can be unavailable in a restricted preview context.
    }
    applyMerchantAppearance(next);
    window.dispatchEvent(new CustomEvent("caesar-merchant-appearance-change", { detail: next }));
    return next;
  }

  window.caesarMerchantAppearance = {
    get: readMerchantAppearance,
    apply: applyMerchantAppearance,
    save: saveMerchantAppearance,
  };

  window.addEventListener("storage", (event) => {
    if (event.key === merchantThemeStorageKey || event.key === merchantNavLayoutStorageKey) {
      applyMerchantAppearance();
    }
  });

  window.addEventListener("caesar-merchant-appearance-change", (event) => {
    applyMerchantAppearance(event.detail);
  });

  function routeKeyFromUrl(url) {
    url = merchantDestination(url);
    const normalizedPath = url.pathname.replace(/\/+/g, "/");
    const merchantMarker = "/merchant/";
    const markerIndex = normalizedPath.lastIndexOf(merchantMarker);
    let file = markerIndex >= 0 ? normalizedPath.slice(markerIndex + merchantMarker.length) : (normalizedPath.split("/").pop() || "dashboard.html");
    file = (file || "dashboard.html").split("?")[0];
    if (file.endsWith("/")) file += "dashboard.html";
    if (file.startsWith("air1/")) {
      if (file === "air1/tour/resource-procurement-inventory.html") return file + "?kind=air";
      if (file === "air1/finance/air-funds.html" && ["付款办理","平台预付"].includes(url.searchParams.get("tab"))) return file + "?tab=付款办理";
      if (file === "air1/finance/air-reconciliation.html" && ["内部供票","银行流水"].includes(url.searchParams.get("kind"))) return file + "?kind=" + url.searchParams.get("kind");
      if (file === "air1/approval/approvals.html") return file + "?business=" + url.searchParams.get("business");
      if (file === "air1/finance/finance-invoice.html" || file === "air1/finance/finance-nc.html") return file + "?business=airclose";
      return file;
    }
    if (file === "tour/schedules.html" && (url.searchParams.get("mice") === "1" || url.searchParams.get("batchType") === "项目团")) {
      return "tour/schedules.html?mice=1";
    }
    if (file === "tour/schedules-detail.html" && (url.searchParams.get("mice") === "1" || url.searchParams.get("type") === "project" || url.searchParams.get("groupMode") === "project")) {
      return "tour/schedules-detail.html?mice=1";
    }
    if (file === "resource/resource-masterdata.html") {
      const type = url.searchParams.get("type") || "poi";
      return "resource/resource-masterdata.html?type=" + (masterdataRouteKeys.has(type) ? type : "poi");
    }
    if (file === "finance/air-funds.html" && ["付款办理", "平台预付"].includes(url.searchParams.get("tab"))) return file + "?tab=付款办理";
    if (file === "finance/air-reconciliation.html" && ["内部供票","银行流水"].includes(url.searchParams.get("kind"))) {
      return file + "?kind=" + url.searchParams.get("kind");
    }
    if (["finance/finance-invoice.html", "finance/finance-nc.html"].includes(file) && url.searchParams.get("business") === "airclose") {
      return file + "?business=airclose";
    }
    if (file === "finance/finance-control.html") {
      const view = url.searchParams.get("view") || "fund-transfer";
      return "finance/finance-control.html?view=" + (financeControlViewKeys.has(view) ? view : "fund-transfer");
    }
    if (file === "approval/approvals.html") {
      const view = url.searchParams.get("view") || "todo";
      return "approval/approvals.html?view=" + (approvalViewKeys.has(view) ? view : "todo");
    }
    if (file === "tour/resource-procurement-inventory.html") {
      const contractNo = url.searchParams.get("contractNo") || "";
      const inferredKind = contractNo.startsWith("CRU") ? "cruise" : contractNo.startsWith("TRN") ? "train" : "air";
      const kind = url.searchParams.get("kind") || inferredKind;
      return "tour/resource-procurement-inventory.html?kind=" + (trafficProcurementKeys.has(kind) ? kind : "air");
    }
    if (file === "tour/fulfillment-cost.html") {
      if (url.searchParams.get("mice") === "1") return "tour/fulfillment-cost.html?mice=1";
      const view = url.searchParams.get("view") || url.searchParams.get("tab") || "";
      if (view === "payment" || view === "records") return "tour/fulfillment-payment-apply.html";
    }
    return file;
  }

  function currentFile() {
    return routeKeyFromUrl(new URL(window.location.href));
  }

  function merchantRootHref(fileName) {
    const file = currentFile().split("?")[0];
    const depth = Math.max(file.split("/").length - 1, 0);
    return "../".repeat(depth) + fileName;
  }

  function readSecondaryOpenKeys() {
    try {
      const keys = JSON.parse(localStorage.getItem(secondaryOpenStorageKey) || "[]");
      return Array.isArray(keys) ? keys : [];
    } catch (error) {
      return [];
    }
  }

  function saveSecondaryOpenKeys() {
    localStorage.setItem(secondaryOpenStorageKey, JSON.stringify(Array.from(secondaryOpenKeys)));
  }

  function fileFromUrl(url) {
    return routeKeyFromUrl(url);
  }

  function resolvedAppHref(href) {
    if (!href || href.startsWith("#")) return href || "#";
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("/")) return href;
    return new URL(href, merchantBaseUrl).href;
  }

  function couponPageTitle(search) {
    const mode = new URLSearchParams(search).get('mode');
    return mode === 'new' ? '新建券模板' : ['edit', 'config'].includes(mode) ? '编辑券模板' : '券模板详情';
  }

  const pageOwners = {
    "mice/project.html": { href: "mice/projects.html", title: "会奖项目详情", preserveQuery: true },
    "mice/subproject.html": { href: "mice/projects.html", title: "子项目详情", preserveQuery: true },
    "mice/tour.html": { href: "mice/tours.html", title: "会奖单团详情", preserveQuery: true },
    "mice/tour-edit.html": { href: "mice/tours.html", title: "新建会奖单团", preserveQuery: true },
    "tour/resource-procurement-inventory.html?kind=cruise": { href: "cruise/inventory.html", title: "舱位库存", tabHref: "tour/resource-procurement-inventory.html?kind=cruise" },
    "member/member-detail.html": { href: "member/store-customers.html", title: "会员详情", preserveQuery: true },
    "marketing/issue-create.html": { href: "marketing/coupon-issue.html", title: "发券任务", preserveQuery: true },
    "marketing/activity-edit.html": { href: "marketing/activities.html", get title() { return currentRouteUrl.searchParams.has("id") ? "编辑活动" : "新建活动"; }, preserveQuery: true },
    "marketing/activity-detail.html": { href: "marketing/activities.html", title: "活动详情", preserveQuery: true },
    "marketing/activity-whitelist.html": { href: "marketing/activities.html", title: "活动团期白名单", preserveQuery: true },
    "marketing/coupon-tiers.html": { href: "marketing/coupon-templates.html", get title() { return couponPageTitle(currentRouteUrl.search); }, preserveQuery: true },
    "data/report-scenarios.html": { href: "data/report-management.html", title: "报表业务场景验收" },
    "data/performance-reports-legacy.html": { href: "data/performance-reports.html", title: "历史经营分析（已归档）" },
    "data/finance-dashboard-v2.html": { href: "data/performance-reports.html", title: "历史方案二（已归档）" },
    "data/finance-dashboard-v3.html": { href: "data/performance-reports.html", title: "历史方案三（已归档）" },
    "data/product-analysis.html": { href: "data/performance-reports.html", title: "历史产品分析（已归档）" },
    "dashboard-group.html": { href: "dashboard.html", title: "集团汇总视角工作台" },
    "dashboard-store.html": { href: "dashboard.html", title: "门店店长工作台" },
    "ai/ai-assistant.html": { href: "dashboard.html", title: "工作台助手" },
    "product/product-cruise-routes.html": { href: "product/products.html", title: "邮轮产品航线" },
    "product/product-train-routes.html": { href: "product/products.html", title: "专列产品线路" },
    "product/product-free-travel-list.html": { href: "product/products.html", title: "出行日期" },
    "product/product-self-edit.html": { href: "product/products.html", title: "自营产品编辑" },
    "product/product-cruise-edit.html": { href: "product/products.html", title: "自营产品编辑" },
    "product/product-train-edit.html": { href: "product/products.html", title: "自营产品编辑" },
    "product/products-detail.html": { href: "product/products.html", title: "自营产品详情" },
    "product/product-schedules.html": { href: "product/products.html", title: "产品团期" },
    "product/product-destination-config.html": { href: "product/product-destination-config.html", title: "目的地分类" },
    "product/product-departure-config.html": { href: "product/product-departure-config.html", title: "出发地配置" },
    "resource/visa-library.html": { href: "resource/visa-library.html", title: "签证国家" },
    "resource/supplier-requests.html": { href: "resource/suppliers.html", title: "合作申请" },
    "resource/supplier-detail.html": { href: "resource/suppliers.html", title: "供应商详情" },
    "resource/refund-rules.html": { href: "resource/refund-rules.html", title: "退改规则" },
    "product/product-competitor-price.html": { href: "product/product-pricing.html", title: "竞品价格" },
    "marketing/miniapp-pages.html": { href: "marketing/miniapp-pages.html", title: "网店装修" },
    "marketing/miniapp-editor.html": { href: "marketing/miniapp-pages.html", title: "页面配置" },
    "marketing/miniapp-templates.html": { href: "marketing/miniapp-templates.html", title: "专题活动" },
    "marketing/website.html": { href: "marketing/website.html", title: "官网配置" },
    "marketing/miniapp-assets.html": { href: "marketing/miniapp-assets.html", title: "素材中心" },
    "tour/product-custom-detail.html": { href: "tour/product-custom-list.html", title: "单团项目详情" },
    "tour/product-custom-inquiry-create.html": { href: "tour/product-custom-list.html", title: "发起单团询价" },
    "sales/contract-prepare.html": { href: "sales/contracts.html", title: "合同准备" },
    "sales/contract-template-edit.html": { href: "sales/contracts.html", title: "合同模板查看" },
    "sales/contract-templates.html": { href: "sales/contracts.html", title: "合同模板" },
    "product/product-outsource-detail.html": { href: "product/product-outsource-list.html", title: "代理产品详情" },
    "product/product-outsource-package.html": { href: "product/product-outsource-list.html", title: "代理产品包装" },
    "product/product-outsource-quota.html": { href: "product/product-outsource-list.html", title: "可代理团期" },
    "product/product-outsource-schedules.html": { href: "product/product-outsource-list.html", title: "代理团期" },
    "approval/approval-product-review.html": { href: "approval/approvals.html?view=todo", title: "审批详情" },
    "system/role-assignment.html": { href: "system/staff-management.html", title: "员工任职" },
    "system/data-scope.html": { href: "system/staff-management.html", title: "员工任职" },
    "system/hr-requests.html": { href: "approval/approvals.html?view=mine", title: "我发起的" },
    "product/product-study-edit.html": { href: "product/products.html", title: "研学产品编辑" },
    "tour/team-create.html": { href: "tour/schedules.html", title: "新建团期" },
    "tour/schedules-calendar.html": { href: "tour/schedules.html", title: "团期日历" },
    "tour/schedules-detail.html": { href: "tour/schedules.html", title: "团期详情" },
    "tour/schedules-detail.html?mice=1": { href: "tour/schedules.html?mice=1", title: "项目团详情" },
    "tour/air-customers.html": { href: "finance/air-funds.html", title: "客户条款" },
    "tour/air-order-edit.html": { href: "tour/air-orders.html", get title() { return currentRouteUrl.searchParams.has("id") ? "编辑机票订单" : ({bsp:"新增散客票",team:"新增团队票",charter:"新增包机票"}[currentRouteUrl.searchParams.get("type")] || "选择机票订单类型"); } },
    "tour/air-order-detail.html": { href: "tour/air-orders.html", title: "机票订单详情" },
    "tour/air-charter-detail.html": { href: "tour/air-charters.html", title: "包机项目详情" },
    "tour/visa-processing.html": { href: "tour/visa-processing.html", title: "签证办理" },
    "tour/resource-procurement-inventory.html": { href: "tour/resource-procurement-inventory.html?kind=air", title: "机位管理" },
    "tour/fulfillment-supplier-fees.html": { href: "tour/fulfillment-cost.html", title: "团期结算" },
    "tour/fulfillment-payment-apply.html": { href: "tour/fulfillment-payment-apply.html", title: "付款申请" },
    "tour/fulfillment-roster.html": { href: "tour/schedules.html", title: "团期管理" },
    "tour/fulfillment-notice.html": { href: "tour/schedules.html", title: "团期管理" },
    "tour/schedule-orders.html": { href: "tour/schedule-orders.html", title: "团期订单" },
    "tour/schedule-orders-detail.html": { href: "tour/schedule-orders.html", title: "团期订单详情" },
    "tour/schedule-order-booking.html": { href: "tour/schedule-orders.html", title: "新建团期订单" },
    "tour/schedule-orders-after-sales.html": { href: "tour/schedule-orders.html", title: "团期订单售后处理" },
    "tour/schedule-orders-transfer.html": { href: "tour/schedule-orders.html", title: "变更申请" },
    "tour/schedule-orders-cancel.html": { href: "tour/schedule-orders.html", title: "退团退订" },
    "tour/schedule-orders-payment-transfer.html": { href: "tour/schedule-orders.html", title: "转单申请" },
    "tour/schedule-orders-refund.html": { href: "tour/schedule-orders.html", title: "退款申请" },
    "sales/orders-detail.html": { href: "sales/orders.html", title: "订单详情" },
    "sales/booking.html": { href: "sales/orders.html", title: "新建订单" },
    "sales/orders-transfer.html": { href: "sales/orders-after-sales.html", title: "变更申请" },
    "sales/orders-cancel.html": { href: "sales/orders-after-sales.html", title: "退团退订" },
    "sales/orders-payment-transfer.html": { href: "sales/orders-after-sales.html", title: "转单申请" },
    "sales/orders-refund.html": { href: "sales/orders-after-sales.html", title: "退款申请" },
    "sales/store/detail.html": { href: "sales/store/index.html", title: "门店详情" },
    "sales/store/index.html": { href: "sales/store/index.html", title: "门店管理" },
    "sales/store/members.html": { href: "sales/store/members.html", title: "门店成员" },
    "sales/store/predeposit.html": { href: "sales/store/predeposit.html", title: "预存余额" },
    "sales/store/reconciliation.html": { href: "sales/store/reconciliation.html", title: "门店对帐" },
    "sales/consultant/index.html": { href: "sales/store/members.html", title: "门店成员" },
    "sales/consultant/detail.html": { href: "sales/store/members.html", title: "顾问详情" },
    "sales/call-center/intents.html": { href: "sales/call-center/intents.html", title: "电销意向" },
    "sales/call-center/consultants.html": { href: "sales/call-center/consultants.html", title: "电销顾问" },
    "sales/call-center/performance.html": { href: "sales/call-center/performance.html", title: "电销业绩" },
    "tour/projects.html": { href: "tour/product-custom-list.html", title: "单团项目" },
    "tour/projects-detail.html": { href: "tour/product-custom-list.html", title: "单团项目详情" },
    "finance/finance-settlement-detail.html": { href: "finance/finance-settlement.html", title: "业务结算详情" },
    "finance/finance-advance-receipts.html": { href: "finance/finance-advance-receipts.html", title: "预收管理" },
    "finance/finance-predeposit.html": { href: "finance/finance-predeposit.html", title: "预存账户" },
    "finance/finance-transfer-records.html": { href: "finance/finance-transfer-records.html", title: "转款处理" },
    "finance/finance-refund-execute.html": { href: "finance/finance-refund-execute.html", title: "退款执行" },
    "finance/finance-payment-apply.html": { href: "finance/finance-payment-apply.html", title: "付款复核" },
    "finance/finance-payment.html": { href: "finance/finance-payment-management.html", title: "付款管理" },
    "finance/finance-payment-return.html": { href: "finance/finance-payment-management.html", title: "付款管理" },
    "finance/finance-remittance.html": { href: "finance/finance-remittance.html", title: "回单核销" },
    "finance/finance-settlement-adjustment.html": { href: "finance/finance-settlement.html", title: "业务结算" },
    "resource/resource-leader-schedule.html": { href: "resource/resource-tour-leaders.html", title: "领队详情" },
    "customer/enterprise-list.html": { href: "customer/enterprise-list.html", title: "企业客户" },
    "customer/enterprise-detail.html": { href: "customer/enterprise-list.html", title: "企业客户详情" },
    "channel/ota_shops.html": { href: "channel/ota_shops.html", title: "店铺配置" },
    "channel/ota_products.html": { href: "channel/ota_products.html", title: "商品映射" },
    "channel/ota_orders.html": { href: "sales/orders.html", title: "订单管理" },
    "channel/ota_refunds.html": { href: "sales/orders-after-sales.html", title: "售后处理" },
    "channel/ota_reconcile.html": { href: "channel/ota_reconcile.html", title: "平台对账" },
    "channel/ota_exceptions.html": { href: "channel/ota_exceptions.html", title: "异常日志" },
    "channel/distributors.html": { href: "channel/distributors.html", title: "分销渠道" },
    "channel/agents.html": { href: "channel/distributors.html", title: "分销渠道" },
    "channel/commission_rules.html": { href: "channel/commission_rules.html", title: "佣金政策" },
    "channel/distribution-orders.html": { href: "channel/distribution-orders.html", title: "分销记录" },
    "channel/distribution-reconciliation.html": { href: "channel/distribution-reconciliation.html", title: "分销对账" },
    "channel/sync_logs.html": { href: "channel/ota_exceptions.html", title: "异常日志" },
  };

  // 航服1从单据打开的财务和审批页面保留各自归属，使用独立标签。
  pageOwners["air1/tour/air-order-detail.html"] = {href:"air1/tour/air-orders.html", title:"机票订单详情"};
  pageOwners["air1/tour/air-order-edit.html"] = {
    href:"air1/tour/air-orders.html", get title() { return pageOwners["tour/air-order-edit.html"].title; }
  };
  pageOwners["air1/tour/air-customers.html"] = pageOwners["tour/air-customers.html"];
  pageOwners["air1/finance/air-reconciliation.html?kind=银行流水"] = {href:"finance/air-funds.html",title:"银行对账"};
  for (const item of menu.find(m => m.title === "财务").children.find(g => g.title === "航服财务").children) {
    pageOwners["air1/" + item.href] = {href:item.href, title:item.tabTitle || item.title};
  }
  for (const [key, title] of Object.entries({air:"航服审批",airfunds:"航服资金审批",airrecon:"航服对账审批",airclose:"航服开票"})) {
    pageOwners["air1/approval/approvals.html?business=" + key] = {href:"approval/approvals.html?view=todo", title};
  }

  function demoConfig() {
    return window.CAESAR_DEMO_CONFIG || {};
  }

  function demoPhase() {
    return window.CAESAR_DEMO_PHASE || demoConfig().phase || "full";
  }

  function demoPhaseLabel() {
    const labels = demoConfig().phaseLabels || {};
    return labels[demoPhase()] || demoPhase();
  }

  function demoAllowedModules() {
    const phase = demoPhase();
    const phases = demoConfig().phases || {};
    const allowed = phases.merchant && phases.merchant[phase];
    if (phase === "full" || allowed === "*" || !Array.isArray(allowed)) return null;
    return new Set(allowed);
  }

  function applyDemoMenuVisibility() {
    menu.splice(0, menu.length, ...fullMenu);
  }

  const organizationTree = [
    {
      id: "group-caesar",
      type: "group",
      typeLabel: "集团",
      name: "凯撒旅游集团",
      children: [
        {
          id: "plate-tourism",
          type: "plate",
          typeLabel: "业务板块",
          name: "旅游板块",
          children: [
            {
              id: "company-fj-tourism",
              entityId: "company-fj",
              type: "company",
              typeLabel: "主体公司",
              name: "福建凯撒",
              children: [
                {
                  id: "branch-fj-xiamen",
                  type: "branch",
                  typeLabel: "公司",
                  name: "厦门分公司",
                  children: [
                    {
                      id: "store-dept-fj-xiamen",
                      type: "storeDepartment",
                      typeLabel: "门市部",
                      name: "厦门思明区门市部",
                      children: [
                        { id: "store-fj-xm-a", type: "store", typeLabel: "门店", name: "软件园门店" },
                        { id: "store-fj-xm-b", type: "store", typeLabel: "门店", name: "文灶门店" },
                        { id: "store-fj-xm-c", type: "store", typeLabel: "门店", name: "观音山门店" },
                      ],
                    },
                  ],
                },
                {
                  id: "branch-fj-quanzhou",
                  type: "branch",
                  typeLabel: "公司",
                  name: "泉州分公司",
                  children: [
                    {
                      id: "store-dept-fj-quanzhou",
                      type: "storeDepartment",
                      typeLabel: "门市部",
                      name: "门市部",
                      children: [
                        { id: "store-fj-qz-a", type: "store", typeLabel: "门店", name: "泉州丰泽门店" },
                        { id: "store-fj-qz-b", type: "store", typeLabel: "门店", name: "泉州鲤城门店" },
                        { id: "store-fj-qz-c", type: "store", typeLabel: "门店", name: "泉州东海门店" },
                      ],
                    },
                  ],
                },
                {
                  id: "branch-fj-fuzhou",
                  type: "branch",
                  typeLabel: "公司",
                  name: "福州分公司",
                },
                {
                  id: "branch-fj-zhangzhou",
                  type: "branch",
                  typeLabel: "公司",
                  name: "漳州分公司",
                },
                {
                  id: "center-fj-product",
                  type: "center",
                  typeLabel: "中心",
                  name: "产品中心",
                },
                {
                  id: "center-fj-longhaul",
                  type: "center",
                  typeLabel: "中心",
                  name: "长线中心",
                  children: [
                    { id: "dept-fj-eu", type: "department", typeLabel: "部门", name: "欧洲部" },
                    { id: "dept-fj-au", type: "department", typeLabel: "部门", name: "澳洲部" },
                    { id: "dept-fj-america", type: "department", typeLabel: "部门", name: "美洲部" },
                  ],
                },
                {
                  id: "center-fj-shorthaul",
                  type: "center",
                  typeLabel: "中心",
                  name: "短线中心 / 销售中心",
                },
              ],
            },
          ],
        },
      ],
    },
  ];

  // Read-only organization access for business selectors; selection does not switch workspace.
  window.caesarOrganizationTree = () => JSON.parse(JSON.stringify(organizationTree));

  const workspaceExpandedIds = new Set([
    "plate-tourism",
    "company-fj-tourism",
    "branch-fj-xiamen",
    "store-dept-fj-xiamen",
    "center-fj-longhaul",
    "branch-fj-quanzhou",
    "store-dept-fj-quanzhou",
  ]);
  let currentWorkspaceId = "company-fj-tourism";
  let currentScopeId = "branch-fj-xiamen";
  let subjectTextNode = null;
  let scopeTextNode = null;

  function workspaceRoots() {
    const companies = [];
    organizationTree.forEach((group) => {
      (group.children || []).forEach((plate) => {
        (plate.children || []).forEach((company) => {
          companies.push(company);
        });
      });
    });
    return companies.length ? companies : organizationTree;
  }

  function findActive(items, file, ancestors) {
    const path = ancestors || [];
    for (const item of items) {
      if (item.href === file) {
        return { item, parent: path[path.length - 1] || null, ancestors: path };
      }
      if (item.children) {
        const found = findActive(item.children, file, path.concat(item));
        if (found) return found;
      }
    }
    return null;
  }

  function resolveActive(file) {
    const direct = findActive(menu, file);
    if (direct) return direct;

    const owner = pageOwners[file];
    if (!owner) return null;

    const active = findActive(menu, owner.href);
    if (!active) return null;
    return Object.assign({}, active, { currentTitle: owner.title, ownerHref: owner.href, tabHref: owner.preserveQuery ? file + currentRouteUrl.search : owner.tabHref });
  }

  function resolveActiveFromMenu(items, file) {
    const direct = findActive(items, file);
    if (direct) return direct;

    const owner = pageOwners[file];
    if (!owner) return null;

    const active = findActive(items, owner.href);
    if (!active) return null;
    return Object.assign({}, active, { currentTitle: owner.title, ownerHref: owner.href, tabHref: owner.preserveQuery ? file + currentRouteUrl.search : owner.tabHref });
  }

  function rootTitleFromActive(active) {
    if (!active) return "";
    const root = active.ancestors && active.ancestors.length > 0 ? active.ancestors[0] : active.item;
    return root ? root.title : "";
  }

  function isDemoFileAllowed(file) {
    const allowed = demoAllowedModules();
    if (!allowed) return true;
    const active = resolveActiveFromMenu(fullMenu, file);
    if (!active) return true;
    return allowed.has(rootTitleFromActive(active));
  }

  function createDemoUnavailablePanel(url) {
    const file = url ? fileFromUrl(url) : currentFile();
    const active = resolveActiveFromMenu(fullMenu, file);
    const pageTitle = active ? active.currentTitle || active.item.title : "该页面";
    const panel = document.createElement("section");
    panel.className = "route-error-panel";

    const title = document.createElement("div");
    title.className = "route-error-title";
    title.textContent = "功能待开发";

    const desc = document.createElement("div");
    desc.className = "route-error-desc";
    desc.textContent = pageTitle + " 页面功能开发中，暂时无法提供业务演示。";

    const actions = document.createElement("div");
    actions.className = "route-error-actions";
    const home = document.createElement("a");
    home.className = "btn btn-secondary";
    home.href = resolvedAppHref(menu[0] && menu[0].href ? menu[0].href : "dashboard.html");
    home.textContent = "返回工作台";
    actions.appendChild(home);

    panel.append(title, desc, actions);
    return panel;
  }

  function showDemoUnavailablePage(content, url) {
    const target = content || document.querySelector(".content");
    if (!target) {
      window.alert("当前演示批次暂未开放");
      return;
    }
    target.replaceChildren(createDemoUnavailablePanel(url));
    target.scrollTop = 0;
  }

  function activeHrefFrom(active, file) {
    return active ? active.ownerHref || active.item.href : file;
  }

  function rootIndexFromActive(active) {
    if (!active) return 0;
    const root = active.ancestors && active.ancestors.length > 0 ? active.ancestors[0] : active.item;
    const index = menu.indexOf(root);
    return index >= 0 ? index : 0;
  }

  function currentActiveState() {
    const file = currentFile();
    const active = resolveActive(file);
    return { active, activeHref: activeHrefFrom(active, file) };
  }

  function isNavCollapsed() {
    const layout = document.querySelector(".layout");
    return Boolean(layout && layout.classList.contains("nav-collapsed"));
  }

  function ensurePrimaryTooltip() {
    if (primaryTooltip) return primaryTooltip;
    primaryTooltip = document.createElement("div");
    primaryTooltip.className = "nav-primary-tooltip";
    primaryTooltip.setAttribute("role", "tooltip");
    document.body.appendChild(primaryTooltip);
    return primaryTooltip;
  }

  function showPrimaryTooltip(control) {
    if (!isNavCollapsed()) return false;
    const tooltip = ensurePrimaryTooltip();
    const rect = control.getBoundingClientRect();
    tooltip.textContent = control.dataset.title || control.title || "";
    tooltip.style.left = rect.right + 8 + "px";
    tooltip.style.top = rect.top + rect.height / 2 + "px";
    tooltip.classList.add("show");
    return true;
  }

  function hidePrimaryTooltip() {
    if (primaryTooltip) primaryTooltip.classList.remove("show");
  }

  function createPrimaryItem(item, index, pageRootIndex) {
    const control = item.children ? document.createElement("button") : document.createElement("a");
    control.className = "nav-primary-item";
    control.dataset.primaryIndex = String(index);
    control.dataset.title = primaryFullLabel(item);
    control.title = primaryFullLabel(item);

    if (item.children) {
      control.type = "button";
      control.setAttribute("aria-expanded", String(index === currentPrimaryIndex));
      control.addEventListener("mouseenter", () => showPrimaryTooltip(control));
      control.addEventListener("mouseleave", hidePrimaryTooltip);
      control.addEventListener("click", (event) => {
        currentPrimaryIndex = index;
        const state = currentActiveState();
        updatePrimaryActive(state.active);
        renderSecondary(state.activeHref);
        if (event.isTrusted) warmPrimary();

        const layout = document.querySelector(".layout");
        if (layout && layout.classList.contains("nav-collapsed")) {
          layout.classList.remove("nav-collapsed");
        }
        hidePrimaryTooltip();
      });
    } else {
      control.href = resolvedAppHref(item.href);
      control.addEventListener("mouseenter", () => showPrimaryTooltip(control));
      control.addEventListener("mouseleave", hidePrimaryTooltip);
    }

    if (index === currentPrimaryIndex) control.classList.add("active");
    if (index === pageRootIndex) {
      control.classList.add("current");
      control.setAttribute("aria-current", "page");
    }

    const text = document.createElement("span");
    text.className = item.ai ? "nav-label nav-label-ai" : "nav-label";
    text.textContent = primaryLabel(item);

    if (item.icon) control.appendChild(createIcon(item.icon));
    control.appendChild(text);
    return control;
  }

  function renderPrimary(active) {
    if (!primaryScroll) return;

    const pageRootIndex = rootIndexFromActive(active);
    primaryScroll.replaceChildren();
    menu.forEach((item, index) => {
      if (item.hidden) return;
      primaryScroll.appendChild(createPrimaryItem(item, index, pageRootIndex));
    });
  }

  function updatePrimaryActive(active) {
    if (!primaryScroll) return;

    const pageRootIndex = rootIndexFromActive(active);
    Array.from(primaryScroll.querySelectorAll(".nav-primary-item")).forEach((item) => {
      const index = Number(item.dataset.primaryIndex);
      const isActive = index === currentPrimaryIndex;
      const isCurrent = index === pageRootIndex;
      item.classList.toggle("active", isActive);
      item.classList.toggle("current", isCurrent);
      if (item.tagName === "BUTTON") item.setAttribute("aria-expanded", String(isActive));
      if (isCurrent) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }
    });
  }

  function renderSecondary(activeHref, primaryIndex) {
    if (!secondaryTitle || !secondaryNav) return;

    const rootIndex = typeof primaryIndex === "number" ? primaryIndex : currentPrimaryIndex;
    const root = menu[rootIndex] || menu[0];
    const hasSecondaryMenu = Boolean(!root.hidden && root.children && root.children.length > 0);

    document.body.classList.toggle("nav-primary-only", !hasSecondaryMenu);
    secondaryTitle.textContent = hasSecondaryMenu ? primaryFullLabel(root) : "";
    secondaryNav.replaceChildren();
    if (!hasSecondaryMenu) return;

    const items = root.children && root.children.length > 0 ? root.children : [root];
    const hasActiveInRoot = hasActive(root, activeHref);
    let openedDefault = false;

    rememberRenderedSecondaryOpenKeys();
    items.forEach((item) => {
      if (item.hidden) return;
      const openByDefault = !hasActiveInRoot && !openedDefault && Boolean(item.children);
      if (openByDefault) openedDefault = true;
      secondaryNav.appendChild(item.children ? createSecondaryParent(item, activeHref, 0, openByDefault, rootIndex, [item.title]) : createSecondaryLink(item, activeHref, 0));
    });
  }

  function createSecondaryLink(item, activeFile, depth) {
    const link = document.createElement("a");
    link.className = "nav-item";
    link.dataset.title = item.title;
    link.dataset.depth = String(depth || 0);
    link.dataset.routeHref = item.href;
    link.title = item.title;
    if (!item.icon || depth > 0) link.classList.add("nav-child");
    link.href = resolvedAppHref(item.href);
    if (item.href === activeFile) link.classList.add("active");

    const text = document.createElement("span");
    text.className = item.ai ? "nav-label nav-label-ai" : "nav-label";
    text.textContent = item.title;

    if (item.icon) link.appendChild(createIcon(item.icon));
    if ((depth || 0) === 0) {
      const arrowPlaceholder = document.createElement("span");
      arrowPlaceholder.className = "nav-arrow nav-arrow-placeholder";
      arrowPlaceholder.setAttribute("aria-hidden", "true");
      link.appendChild(arrowPlaceholder);
    }
    link.appendChild(text);
    return link;
  }

  function openSecondaryParents(link) {
    let parent = link ? link.closest(".nav-parent") : null;
    while (parent) {
      parent.classList.add("open");
      const head = parent.querySelector(":scope > .nav-item");
      if (head) head.setAttribute("aria-expanded", "true");
      parent = parent.parentElement ? parent.parentElement.closest(".nav-parent") : null;
    }
  }

  function updateSecondaryActive(activeHref) {
    if (!secondaryNav) return false;

    secondaryNav.querySelectorAll("a.nav-item.active").forEach((link) => link.classList.remove("active"));
    const activeLink = Array.from(secondaryNav.querySelectorAll("a.nav-item")).find((link) => {
      return link.dataset.routeHref === activeHref;
    });
    if (!activeLink) return false;

    activeLink.classList.add("active");
    openSecondaryParents(activeLink);
    return true;
  }

  function readTabs(storageKey) {
    try {
      const tabs = JSON.parse(localStorage.getItem(storageKey) || "[]");
      const archived = ['cruise/price-calendar.html','cruise/voyage-calendar.html','cruise/voyages.html','cruise/procurement-receipts.html','cruise/inventory-transfers.html','cruise/inventory-locks.html','cruise/guest-preferences.html','member/partner-benefits.html','customer/list.html', 'customer/detail.html', 'customer/customers-detail.html', 'customer/member-rules.html', 'customer/member-rule-config.html', 'marketing/campaigns.html', 'marketing/campaign-edit.html', 'marketing/coupons.html', 'marketing/coupon-edit.html', 'marketing/issue-center.html', 'marketing/issue-detail.html', 'marketing/marketing-analysis.html', 'data/performance-reports-legacy.html', 'data/finance-dashboard-v2.html', 'data/finance-dashboard-v3.html', 'data/product-analysis.html', 'mice/billing.html'];
      const reportTitles = Object.fromEntries(menu.find(item => item.title === '数据中心').children.flatMap(group => group.children.map(item => [item.href, item.title])));
      const centerTitles = {"tour/air-customers.html":"客户条款"};
      const collectCenterTitles = (items) => items.forEach(item => {
        if (item.href) centerTitles[item.href] = item.tabTitle || item.title;
        if (item.children) collectCenterTitles(item.children);
      });
      collectCenterTitles(menu.filter(item => ["会员中心", "营销中心", "产品中心", "履约中心", "邮轮中心", "航服1", "航服2"].includes(item.title)));
      collectCenterTitles(menu.find(item => item.title === "财务").children.filter(item => item.title === "航服财务"));
      if (!Array.isArray(tabs)) return [];
      const migrated = tabs.filter(tab => tab && typeof tab.href === 'string' &&
        (window.caesarAirCharterEnabled || tab.title !== '新增包机票') &&
        !deferredCharterDestination(new URL(tab.href, merchantBaseUrl)) && !archived.includes(tab.href.split('?')[0]) && !(tab.href.startsWith('tour/resource-procurement-inventory.html') && (new URLSearchParams(tab.href.split('?')[1] || '').get('kind') === 'train' || (new URLSearchParams(tab.href.split('?')[1] || '').get('contractNo') || '').startsWith('TRN')))).map(tab => {
        if (tab.href.split('?')[0] === 'marketing/coupon-rules.html') {
          const params = new URLSearchParams(tab.href.split('?')[1] || '');
          const template = params.get('template');
          return template ? { href: 'marketing/coupon-tiers.html?' + new URLSearchParams({template, mode: 'edit', tab: 'rules'}), title: '编辑券模板' } : { href: 'marketing/coupon-templates.html', title: '优惠券' };
        }
        if (['marketing/activity-approvals.html','member/level-approvals.html'].includes(tab.href.split('?')[0])) return {href:'approval/approvals.html?view=todo',title:'待我审批'};
        // 恢复浏览器里已有的团队、机位和客户对账标签，避免与新地址重复。
        if (/^(tour\/(air-|resource-procurement-inventory)|finance\/air-)/.test(tab.href)) {
          const destination = merchantDestination(new URL(tab.href, merchantBaseUrl));
          if (isAir1(destination)) {
            const file = fileFromUrl(destination);
            return airTab(file, destination, centerTitles[file] || tab.title) || {href:file, title:tab.title};
          }
        }
        // Older center tabs omitted the member/activity/template identifier.
        if (tab.href.startsWith("finance/air-settlement.html?")) {
          const params = new URL(tab.href, merchantBaseUrl).searchParams;
          if (params.get("kind") === "内部供票") {
            const id = params.get("id");
            return { href: "finance/air-reconciliation.html?kind=内部供票" + (id ? "&id=" + encodeURIComponent(id) : ""), title: id ? "内部对账 · " + id : "内部对账" };
          }
        }
        const owner = pageOwners[tab.href];
        if (owner?.preserveQuery && tab.href !== 'marketing/activity-edit.html') {
          const parent = findActive(menu, owner.href);
          return { href: owner.href, title: parent ? parent.item.title : tab.title };
        }
        const affected = tab.href.startsWith('finance/finance-reports.html') || tab.href.startsWith('data/');
        const href = affected ? fileFromUrl(new URL(tab.href, merchantBaseUrl)) : tab.href;
        return { ...tab, href, title: href === "tour/schedules.html?mice=1" ? "项目团控" : reportTitles[href] || centerTitles[href] || (href.startsWith('marketing/coupon-tiers.html?') ? couponPageTitle(href.slice(href.indexOf('?'))) : tab.title) };
      });
      return migrated.filter((tab, i) => migrated.findIndex(t => t.href === tab.href) === i);
    } catch (error) {
      return [];
    }
  }

  function saveTabs(storageKey, tabs) {
    localStorage.setItem(storageKey, JSON.stringify(tabs.slice(-10)));
  }

  function isHiddenMenuRoute(href) {
    const active = resolveActiveFromMenu(fullMenu, fileFromUrl(new URL(href, merchantBaseUrl)));
    return Boolean(active && (active.item.hidden || active.ancestors.some((item) => item.hidden)));
  }

  // 航服单据按编号区分标签。来源页的查询、页签和抽屉只在当前浏览器会话内恢复。
  const airTabRules = {
    "tour/air-order-detail.html": ["id", "机票订单"],
    "tour/air-teams.html": ["team", "团队供票"],
    "tour/air-changes.html": ["id", "退改单"],
    "tour/air-import.html": ["batch", "出票核对"],
    "tour/resource-procurement-inventory.html?kind=air": ["contractNo", "机位"],
    "finance/air-settlement.html": ["id", "业务结算"],
    "finance/air-bills.html": ["id", "客户账单"],
    "finance/air-reconciliation.html": ["id", "BSP 大账单"],
    "finance/air-reconciliation.html?kind=内部供票": ["id", "内部成本接收"],
    "tour/air-customers.html": ["id", "客户条款"],
    "finance/finance-invoice.html?business=airclose": ["id", "航服发票"],
    "sales/orders-detail.html?fromAir=1": ["orderNo", "销售订单"],
    "tour/schedules-detail.html?fromAir=1": ["scheduleNo", "团期"]
  };
  const airTabStorage = "caesar-air-view:";
  let activeAirTab;
  function airTab(file, url, title) {
    if (!file.startsWith("air1/")) return airRecord(file, url, title);
    const tab = airRecord(file.slice(5), url, title);
    return tab && { ...tab, href:"air1/" + tab.href };
  }
  function airRecord(file, url, title) {
    if (file === "tour/air-orders.html") return {href:file, title:title || "机票订单"};
    if (url.searchParams.get("fromAir")==="1" && ["sales/orders-detail.html","tour/schedules-detail.html"].includes(file)) file+="?fromAir=1";
    if (file === "tour/air-order-edit.html" && url.searchParams.get("type") === "team" && !url.searchParams.has("id")) {
      return {href:file+"?type=team", title:"新增团队票"};
    }
    if (file === "tour/air-order-edit.html" && url.searchParams.get("type") === "bsp" && !url.searchParams.has("id")) {
      return {href:file+"?type=bsp", title:"新增散客票"};
    }
    if (file === "tour/air-order-edit.html" && url.searchParams.has("id")) {
      return {href:file + url.search, title:"编辑机票订单 · " + url.searchParams.get("id")};
    }
    let rule = airTabRules[file];
    if (isAir1(url)) {
      if (file === "finance/air-reconciliation.html") rule = ["id","采购对账"];
      if (file === "finance/air-reconciliation.html?kind=内部供票") rule = ["id","内部对账"];
      if (file === "finance/air-reconciliation.html?kind=银行流水") rule = ["id","银行对账"];
      if (file.startsWith("approval/approvals.html?business=")) rule = ["id",title];
    }
    if (file==="finance/air-funds.html" || file==="finance/air-funds.html?tab=付款办理") {
      rule=[["request","付款申请"],["collection","收款申请"],["receipt","到账记录"]].find(([name])=>url.searchParams.has(name));
    }
    if (file==="tour/air-import.html" && url.searchParams.has("confirmation")) rule=["confirmation","供应商确认单"];
    if (!rule) return null;
    const [field, label] = rule, value = url.searchParams.get(field);
    if (!value) return {href:file, title};
    let number = value;
    if (field === "team") {
      try { number = JSON.parse(value).at(-1) || ""; } catch { number = ""; }
    }
    const href = file + (file.includes("?") ? "&" : "?") + new URLSearchParams([[field, value]]);
    return {href, title:number ? label + " · " + number : label};
  }
  function savedAirView(href) {
    try {
      const state = JSON.parse(sessionStorage.getItem(airTabStorage + href));
      if (!state) return null;
      const url = new URL(state.href, merchantBaseUrl);
      if (url.origin !== merchantBaseUrl.origin || !url.pathname.startsWith(merchantBaseUrl.pathname)) return null;
      return airTab(fileFromUrl(url),url)?.href === href ? state : null;
    } catch { return null; }
  }
  const tabTarget = tab => savedAirView(tab.href)?.href || tab.href;
  const airScrollAreas = ".main-content,.content,.modal-overlay.show .modal-body,.air-overlay.show .air-drawer-body,.at-tbl,.table-wrap,.ao-track,.air-table-scroll";
  function saveAirView(source) {
    if (!activeAirTab) return;
    const {key, file, title} = activeAirTab;
    const tabs = readTabs("caesar-merchant-tabs");
    const index = tabs.findIndex(t => t.href === key);
    if (index < 0 || fileFromUrl(source) !== file) return;
    const url = new URL(source);
    window.dispatchEvent(new CustomEvent("caesar-air-save-view", {detail:url}));
    const current = airTab(file, url, title);
    if (!current) return;
    if (key !== current.href) {
      sessionStorage.removeItem(airTabStorage + key);
      const parent = sessionStorage.getItem("caesar-air-parent:" + key);
      if (parent && parent !== current.href) sessionStorage.setItem("caesar-air-parent:" + current.href, parent);
      sessionStorage.removeItem("caesar-air-parent:" + key);
    }
    const scroll = Array.from(document.querySelectorAll(airScrollAreas), el => [el.scrollLeft,el.scrollTop]);
    sessionStorage.setItem(airTabStorage + current.href, JSON.stringify({
      href:url.pathname.split("/merchant/").pop()+url.search, scroll, top:window.scrollY
    }));
    if (sessionStorage.getItem("caesar-last-page") === key) sessionStorage.setItem("caesar-last-page",current.href);
    tabs[index] = current;
    saveTabs("caesar-merchant-tabs", tabs.filter((t,i) => i === index || t.href !== current.href));
  }
  window.addEventListener("pagehide", () => saveAirView(new URL(location.href)));
  function restoreAirView() {
    if (!activeAirTab) return;
    const state = savedAirView(activeAirTab.key);
    if (!state || resolvedAppHref(state.href) !== currentRouteUrl.href) return;
    requestAnimationFrame(() => {
      window.scrollTo(0,state.top);
      document.querySelectorAll(airScrollAreas).forEach((el,i) => {
        if (state.scroll[i]) el.scrollTo(...state.scroll[i]);
      });
    });
  }
  window.addEventListener("load", restoreAirView);

  function createPageTabs(active, file) {
    const storageKey = "caesar-merchant-tabs";
    const title = active ? active.currentTitle || active.item.tabTitle || active.item.title : file;
    const air = airTab(file, new URL(location.href), title);
    const currentHref = air?.href || active?.tabHref || file;
    const current = air || {title, href:currentHref};
    activeAirTab = air ? {key:currentHref,file,title} : null;
    const tabs = readTabs(storageKey);
    // 旧标签没有订单号，不能让它重新打开列表第一单。
    if (file.endsWith("tour/air-order-detail.html") && air?.href !== file) {
      const legacy = tabs.findIndex(tab => tab.href === file);
      if (legacy >= 0) tabs.splice(legacy,1);
    }
    const existingIndex = tabs.findIndex((tab) => tab.href === currentHref);
    const previous = sessionStorage.getItem("caesar-last-page");
    if (previous && previous !== currentHref && air) sessionStorage.setItem("caesar-air-parent:" + currentHref, previous);
    sessionStorage.setItem("caesar-last-page",currentHref);
    if (existingIndex >= 0) {
      tabs[existingIndex] = current;
    } else {
      tabs.push(current);
    }
    const recentTabs = tabs.slice(-10);
    saveTabs(storageKey, recentTabs);

    const tabsBar = document.createElement("div");
    tabsBar.className = "page-tabs";

    recentTabs.forEach((tab) => {
      // Keep history for later restoration; only a directly opened hidden page shows its own tab.
      if (tab.href !== currentHref && isHiddenMenuRoute(tab.href)) return;
      const item = document.createElement("a");
      item.className = "page-tab";
      if (tab.href === currentHref) item.classList.add("active");
      item.href = resolvedAppHref(tabTarget(tab));
      const destination = new URL(item.href);
      if (tab.title?.includes(" · ") && airTab(fileFromUrl(destination), destination)) {
        item.classList.add("air-record-tab");
        item.title=tab.title;
      }

      const label = document.createElement("span");
      label.className = "page-tab-label";
      const version = isAir1(destination) ? "航服1" :
        /\/merchant\/(tour\/air-(orders|changes|order-edit|order-detail)|finance\/air-(settlement|reconciliation))\.html$/.test(destination.pathname) ? "航服2" : "";
      label.textContent = version ? version + " · " + tab.title : tab.title;
      if (version) {
        item.title = label.textContent;
        item.classList.add("air-record-tab");
      }

      const close = document.createElement("button");
      close.className = "page-tab-close";
      close.type = "button";
      close.setAttribute("aria-label", "关闭标签");
      close.textContent = "×";
      close.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const nextTabs = readTabs(storageKey).filter((itemTab) => itemTab.href !== tab.href);
        const parent = sessionStorage.getItem("caesar-air-parent:" + tab.href);
        const removeTab = () => {
          sessionStorage.removeItem("caesar-air-parent:" + tab.href);
          sessionStorage.removeItem(airTabStorage + tab.href);
          saveTabs(storageKey, readTabs(storageKey).filter(saved => saved.href !== tab.href));
        };
        const visibleTabs = nextTabs.filter((nextTab) => !isHiddenMenuRoute(nextTab.href));
        if (tab.href === currentHref && visibleTabs.length > 0) {
          const target = visibleTabs.find(t => t.href === parent) || visibleTabs[visibleTabs.length - 1];
          if (location.protocol === "file:") removeTab();
          navigateTo(tabTarget(target), removeTab);
          return;
        }
        removeTab();
        item.remove();
      });

      item.append(label, close);
      tabsBar.appendChild(item);
    });

    if (air) requestAnimationFrame(() => {
      const bar = document.querySelector(".page-tabs");
      const selected = bar?.querySelector(".page-tab.active");
      if (selected) bar.scrollLeft = Math.max(0, selected.offsetLeft + selected.offsetWidth - bar.clientWidth + 16);
    });
    return tabsBar;
  }

  function replaceBreadcrumb(active) {
    const left = document.querySelector(".topbar-left");
    const oldBreadcrumb = left ? left.querySelector(".breadcrumb") : null;
    if (left && oldBreadcrumb) {
      oldBreadcrumb.replaceWith(createBreadcrumb(active));
    }
  }

  function replacePageTabs(active, file) {
    const oldTabs = document.querySelector(".page-tabs");
    if (!oldTabs) return;
    const nextTabs = createPageTabs(active, file);
    oldTabs.replaceChildren(...Array.from(nextTabs.childNodes));
  }

  function syncNavActive(file) {
    const active = resolveActive(file);
    const activeHref = activeHrefFrom(active, file);
    const nextPrimaryIndex = rootIndexFromActive(active);

    if (nextPrimaryIndex !== currentPrimaryIndex) {
      currentPrimaryIndex = nextPrimaryIndex;
      updatePrimaryActive(active);
      renderSecondary(activeHref);
    } else {
      currentPrimaryIndex = nextPrimaryIndex;
      updatePrimaryActive(active);
      if (!updateSecondaryActive(activeHref)) renderSecondary(activeHref);
    }
    replaceBreadcrumb(active);
    replacePageTabs(active, file);
  }

  // 业务页大多用立即执行脚本，在 document 或 window 上注册委托事件。
  // 只在页面脚本初始化期间收集这些事件，不改原型，不重放整个窗口的 load。
  function startPageScope(initial) {
    const controller = new AbortController();
    const { signal } = controller;
    window.caesarPageSignal = signal;
    const ready = [], leave = [], guards = [];
    const restore = [];
    function capture() {
      for (const target of [window, document, document.body]) {
        const add = target.addEventListener;
        const own = Object.hasOwn(target, "addEventListener");
        target.addEventListener = function (type, handler, options) {
          const script = document.currentScript;
          // 站内消息与采购附件属于常驻顶栏。异步加载的消息控件不随首个业务页销毁。
          if (!handler || script === bootScript || script?.matches("[data-caesar-action-menus], [data-caesar-shell]") ||
              script?.src.split("?")[0].endsWith("cruise-purchase-model.js") ||
              (!script && window.event?.type !== "DOMContentLoaded" && !runningReady)) {
            return add.call(this, type, handler, options);
          }
          const opts = typeof options === "boolean" ? {capture: options} : {...options};
          const call = (event = new Event(type)) => {
            if (opts.signal?.aborted) return;
            if (typeof handler === "function") handler.call(target, event);
            else handler.handleEvent(event);
          };
          if (target === window && type === "beforeunload") guards.push(call);
          if (target === window && type === "pagehide") leave.push(call);
          if (!initial && ((type === "DOMContentLoaded" && target === document) ||
              (target === window && (type === "load" || type === "pageshow")))) {
            ready.push(call);
            if (type !== "pageshow" || opts.once) return;
          }
          if (opts.signal) signal.addEventListener("abort", () => target.removeEventListener(type, handler, opts));
          else opts.signal = signal;
          return add.call(this, type, handler, opts);
        };
        restore.push(() => {
          if (own) target.addEventListener = add;
          else delete target.addEventListener;
        });
      }
    }
    capture();
    let runningReady = false;
    function finish() {
      try {
        runningReady = true;
        for (const fn of ready.splice(0)) fn();
      } finally {
        runningReady = false;
        for (const fn of restore.splice(0)) fn();
      }
    }
    return {
      capture,
      finish,
      canLeave() {
        const event = new Event("beforeunload", {cancelable:true});
        for (const guard of guards) guard(event);
        return !event.defaultPrevented || window.confirm("当前内容未保存，确认离开吗？");
      },
      dispose() {
        finish();
        try {
          for (const fn of leave) fn();
        } finally {
          controller.abort();
        }
      }
    };
  }

  const sharedStylePath = new URL("style.css", shellUrl).pathname;
  const styleSelector = 'style,link[rel="stylesheet"]';
  function pageStyles(doc, url) {
    return Array.from(doc.querySelectorAll(styleSelector)).filter(node =>
      !node.hasAttribute("data-merchant-core") &&
      (!node.href || new URL(node.getAttribute("href"), url).pathname !== sharedStylePath));
  }

  // 只有发布清单里的静态模板才能跨参数复用，业务参数始终由目标 URL 决定。
  const routeHtml = new Map();
  const routeKey = url => url.pathname.slice(merchantBaseUrl.pathname.length);
  const indexed = url => routeIndex?.routes[routeKey(url)];
  const templateKey = url => indexed(url) ? url.pathname : url.href;
  let preview;
  async function readRoute(url, signal, priority) {
    const key = templateKey(url);
    const cached = routeHtml.get(key);
    if (cached?.expires > Date.now()) return cached.html;
    const response = await fetch(url.href, {signal, priority, headers: {"X-Requested-With": "caesar-pjax"}});
    if (!response.ok) throw new Error("页面加载失败 " + response.status);
    const html = await response.text();
    if (!signal.aborted && !response.redirected && html.length < 512000 && html.includes("data-merchant-core") &&
        !/no-store|private/i.test(response.headers.get("Cache-Control") || "")) {
      routeHtml.delete(key);
      routeHtml.set(key, {html, expires:Date.now() + 180000});
      if (routeHtml.size > 16) routeHtml.delete(routeHtml.keys().next().value);
    }
    return html;
  }

  // 普通列表不执行其它工作区的脚本。直接进入具体单据、项目团等仍使用完整依赖。
  function assetGroup(url, href) {
    const page = routeKey(url), q = url.searchParams;
    const name = href.split("?")[0].split("/").pop().replace(/^_v[0-9a-f]{16}-/, "");
    if (page === "approval/approvals.html" && !q.has("business") && name.startsWith("air-")) return "omit";
    if (page === "tour/schedules.html" && !q.has("mice") && !q.has("batchType") && name.startsWith("mice-")) return "omit";
    if ((page === "cruise/procurement-contracts.html" || page === "cruise/procurement-orders.html") &&
        !url.search && /^(cruise-closeout[.-]|cruise-finance-model\.)/.test(name)) return "cruiseDetail";
    if ((page === "tour/air-orders.html" || page === "air1/tour/air-orders.html") && !q.has("resumeTeam")) {
      switch (name) {
        case "air-business-ui.js":
        case "air-source-demand-ui.js": return "change";
        case "air-customers-ui.js": return "customer";
        case "air-documents-ui.js": return "documents";
        case "air-import-flow-ui.js": return "ticketImport";
        case "qrcode-generator-1.4.4.js": return "qr";
      }
    }
    return "";
  }

  // Chrome 会在当前文档中保留失败的 preload。只给失败过的地址加重试参数，
  // 让下一次点击真正发起请求，预载和执行时仍使用同一个地址。
  const failedAssets = new Map();
  function assetRequest(href) {
    const retry = failedAssets.get(href.split("?")[0]);
    if (!retry) return href;
    const url = new URL(href);
    url.searchParams.set("caesarRetry", retry);
    return url.href;
  }

  function createHints(pending, priority) {
    const hints = new Map();
    return function hint(href, type) {
      if (hints.has(href)) return hints.get(href);
      const link = document.createElement("link");
      Object.assign(link, {rel:"preload", as:type, href, fetchPriority:priority});
      const loaded = new Promise(resolve => {
        link.onload = () => resolve(true);
        link.onerror = () => {
          if (link.isConnected) failedAssets.set(href.split("?")[0],Date.now());
          resolve(false);
        };
      });
      hints.set(href,loaded);
      pending.push(link);
      document.head.append(link);
      return loaded;
    };
  }

  async function preloadGroup(group, pending, signal) {
    const hint = createHints(pending,"high");
    const loads = group.map(node => {
      if (node.src) node.src = assetRequest(node.src);
      else node.href = assetRequest(node.href);
      return hint(node.src || node.href, node.src ? "script" : "style");
    });
    const cancelled = new Promise(resolve => signal.addEventListener("abort", () => resolve([]), {once:true}));
    const ready = await Promise.race([Promise.all(loads), cancelled]);
    if (!signal.aborted && ready.includes(false)) throw Error("操作组件加载失败，请重试");
  }

  // 仅在原页面仍然有效时初始化抽屉组件。加载可取消，执行脚本期间与页面切换互斥。
  function pageTools(groups, content) {
    const signal = window.caesarPageSignal;
    const inflight = new Set();
    async function activate(key, init) {
      const group = groups.get(key);
      const pending = [];
      let notice;
      const timer = setTimeout(() => {
        if (!pendingRoute && !signal.aborted) notice = showToast("正在加载操作界面…");
      }, 600);
      const cleanup = () => {
        clearTimeout(timer);
        notice?.remove();
        pending.forEach(node => node.remove());
      };
      signal.addEventListener("abort", cleanup, {once:true});
      try {
        await preloadGroup(group, pending, signal);
        while (mounting && !signal.aborted) await mounting;
        if (signal.aborted || pendingRoute || !content.isConnected) return false;
        const scope = pageScope;
        const run = async () => {
          const scripts = group.filter(node => node.src);
          for (const node of group) {
            if (node.href) document.head.append(node);
          }
          scope.capture();
          try {
            await runPageScripts(scripts,content);
            init?.();
            groups.delete(key);
          } finally {
            scope.finish();
          }
        };
        const executing = run();
        // 组件失败交给原动作处理，不污染等待中的下次导航。
        mounting = executing.catch(() => {}).finally(() => { mounting = null; });
        await executing;
        return !signal.aborted && !pendingRoute;
      } finally {
        signal.removeEventListener("abort",cleanup);
        cleanup();
        inflight.delete(key);
      }
    }
    return {
      has:key => groups.has(key),
      load(key, init) {
        if (!groups.has(key)) return Promise.resolve(!signal.aborted);
        if (inflight.has(key) || signal.aborted) return Promise.resolve(false);
        inflight.add(key);
        return activate(key,init);
      }
    };
  }

  // 跨发布时清单可能落后于页面。资源和页面并行下载，只等待实际引用，仍按文档顺序执行。
  async function prepareRoute(url, signal, pending, priority = "auto") {
    const key = templateKey(url);
    const earlier = preview;
    preview = null;
    if (earlier && earlier.key !== key) earlier.controller.abort();
    if (earlier?.key === key) signal.addEventListener("abort", () => earlier.controller.abort(), {once:true});
    const request = earlier?.key === key ? earlier.promise : readRoute(url,signal,priority);
    const hint = createHints(pending,priority);
    for (const id of indexed(url) || []) {
      const file = routeIndex.files[id];
      if (!assetGroup(url,file)) hint(assetRequest(assetUrl(file)),file.endsWith(".css") ? "style" : "script");
    }
    const html = await request;
    if (signal.aborted) return null;
    const doc = new DOMParser().parseFromString(html, "text/html");
    if (!doc.querySelector('script[src*="nav-merchant.js"]')) return null;
    doc.querySelectorAll('script[src*="nav-merchant.js"]').forEach(node => node.remove());
    const wait = [], groups = new Map(), scripts = [], styles = [];
    function deferred(node) {
      const group = assetGroup(url,node.src || node.href);
      if (!group) return false;
      if (group !== "omit") {
        if (!groups.has(group)) groups.set(group,[]);
        groups.get(group).push(node);
      }
      return true;
    }
    for (const script of doc.querySelectorAll("script")) {
      if (script.type && !/javascript|module/.test(script.type)) continue;
      script.remove();
      if (script.hasAttribute("src")) {
        script.src = assetRequest(new URL(script.getAttribute("src"), url).href);
        if (deferred(script)) continue;
        wait.push(hint(script.src,"script").then(ok => {
          if (!ok) throw Error("资源加载失败 " + script.src);
        }));
      }
      scripts.push(script);
    }
    for (const node of pageStyles(doc,url)) {
      node.remove();
      const style = document.importNode(node,true);
      if (node.hasAttribute("href")) {
        style.href = assetRequest(new URL(node.getAttribute("href"),url).href);
        if (deferred(style)) continue;
        style.media = "not all";
        style.fetchPriority = priority;
        pending.push(style);
        wait.push(new Promise((resolve,reject) => {
          style.onload = resolve;
          style.onerror = () => reject(Error("资源加载失败 " + style.href));
        }));
        const core = style.hasAttribute("data-merchant-module") && document.head.querySelector("[data-merchant-core]");
        document.head.insertBefore(style,core || null);
      }
      styles.push({style,media:node.media});
    }
    if (wait.length) {
      const cancelled = new Promise(resolve => signal.addEventListener("abort", resolve, {once:true}));
      await Promise.race([Promise.all(wait),cancelled]);
    }
    return {doc,scripts,styles,groups};
  }

  function allowWarmup() {
    const connection = navigator.connection;
    return !document.hidden && !pendingRoute && !mounting && !connection?.saveData && !/2g/.test(connection?.effectiveType);
  }

  // 未明确指向二级菜单前只取一份静态模板，不预取整个模块或初始化业务脚本。
  function previewTemplate(url) {
    if (!allowWarmup() || !isMerchantPage(url) || !indexed(url) ||
        !isDemoFileAllowed(fileFromUrl(url)) || url.pathname === currentRouteUrl.pathname) return;
    const key = templateKey(url);
    if (key === preview?.key || routeHtml.get(key)?.expires > Date.now()) return;
    preview?.controller.abort();
    const controller = new AbortController();
    const promise = readRoute(url,controller.signal,"low");
    const task = preview = {controller,key,promise};
    promise.catch(() => {}).finally(() => { if (preview === task) preview = null; });
  }

  function warmPrimary() {
    if (!routeIndex || !allowWarmup()) return;
    const links = Array.from(secondaryNav.querySelectorAll("a.nav-item[data-route-href]"));
    const recent = Array.from(document.querySelectorAll("a.page-tab:not(.active)")).reverse();
    const match = recent.find(tab => tab.pathname !== currentRouteUrl.pathname && links.some(link => link.href === tab.href));
    const target = match || links.find(link => link.pathname !== currentRouteUrl.pathname);
    if (target) previewTemplate(merchantDestination(new URL(target.href)));
  }

  function warmRecent() {
    if (!routeIndex || location.protocol === "file:" || window !== window.top) return;
    const initial = currentRouteUrl;
    const prepare = () => {
      if (initial !== currentRouteUrl || preview || warmed || !allowWarmup()) return;
      const recent = Array.from(document.querySelectorAll("a.page-tab:not(.active)")).reverse();
      const tab = recent.find(item => !item.search && item.pathname !== location.pathname);
      if (tab) previewTemplate(new URL(tab.href));
    };
    setTimeout(() => {
      if (window.requestIdleCallback) window.requestIdleCallback(prepare,{timeout:2500});
      else prepare();
    }, 1600);
  }

  // 仅预取鼠标停留的一个菜单或标签。保留旧页面，不执行脚本、不修改地址或单据。
  let hoverTimer, warmed;
  function discardWarmRoute() {
    clearTimeout(hoverTimer);
    if (!warmed) return;
    clearTimeout(warmed.expiry);
    warmed.request.abort();
    warmed.pending.forEach(node => node.remove());
    warmed = null;
  }

  function warmMenu(event) {
    const link = event.target.closest?.(".nav-secondary-panel a.nav-item, a.page-tab, a.nav-primary-item");
    if (!link || link.contains(event.relatedTarget) || event.pointerType !== "mouse" || !isPjaxLink(link)) return;
    const url = merchantDestination(new URL(link.href));
    const connection = navigator.connection;
    if (!isMerchantPage(url) || !isDemoFileAllowed(fileFromUrl(url)) || url.href === location.href ||
        connection?.saveData || /2g/.test(connection?.effectiveType) || warmed?.href === url.href) return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (!link.matches(":hover") || pendingRoute || mounting || document.hidden) return;
      discardWarmRoute();
      const entry = warmed = {href:url.href, request:new AbortController(), pending:[]};
      entry.expiry = setTimeout(discardWarmRoute, 15000);
      entry.route = prepareRoute(url, entry.request.signal, entry.pending, "low");
      entry.route.catch(() => {
        if (warmed === entry) {
          routeHtml.delete(templateKey(url));
          discardWarmRoute();
        }
      });
    }, 100);
  }

  async function runPageScripts(scripts, content) {
    let batch = [];
    for (const source of scripts) {
      const script = document.createElement("script");
      for (const attr of source.attributes) script.setAttribute(attr.name, attr.value);
      script.textContent = source.textContent;
      if (script.src || script.type === "module") {
        batch.push(new Promise((resolve, reject) => {
          script.onload = resolve;
          script.onerror = () => reject(new Error("脚本加载失败 " + script.src));
          script.async = false;
          content.append(script);
        }));
      } else {
        // 外部经典脚本由浏览器依次执行。内联脚本必须等到前面的依赖全部就绪。
        if (batch.length) await Promise.all(batch);
        batch = [];
        content.append(script);
      }
    }
    await Promise.all(batch);
  }

  function hasActive(item, activeFile) {
    if (item.href === activeFile) return true;
    return item.children ? item.children.some((child) => hasActive(child, activeFile)) : false;
  }

  function secondaryOpenKey(rootIndex, path) {
    return String(rootIndex) + ":" + path.join(">");
  }

  function rememberRenderedSecondaryOpenKeys() {
    if (!secondaryNav) return;
    secondaryNav.querySelectorAll(".nav-parent").forEach((wrap) => {
      const key = wrap.dataset.openKey;
      if (!key) return;
      if (wrap.classList.contains("open")) {
        secondaryOpenKeys.add(key);
      } else {
        secondaryOpenKeys.delete(key);
      }
    });
    saveSecondaryOpenKeys();
  }

  function createSecondaryParent(item, activeFile, depth, openByDefault, rootIndex, path) {
    const wrap = document.createElement("div");
    wrap.className = "nav-parent";
    wrap.dataset.depth = String(depth || 0);
    const openKey = secondaryOpenKey(rootIndex, path || [item.title]);
    wrap.dataset.openKey = openKey;

    const head = document.createElement("div");
    head.className = "nav-item";
    head.dataset.title = item.title;
    head.dataset.depth = String(depth || 0);
    head.title = item.title;
    if (depth > 0) head.classList.add("nav-child");

    const text = document.createElement("span");
    text.className = "nav-label";
    text.textContent = item.title;

    const arrow = document.createElement("span");
    arrow.className = "nav-arrow";
    arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons.chevron + "</svg>";

    const sub = document.createElement("div");
    sub.className = "nav-sub";

    item.children.forEach((child) => {
      if (child.hidden) return;
      const childPath = (path || [item.title]).concat(child.title);
      sub.appendChild(child.children ? createSecondaryParent(child, activeFile, (depth || 0) + 1, false, rootIndex, childPath) : createSecondaryLink(child, activeFile, (depth || 0) + 1));
    });
    if (secondaryOpenKeys.has(openKey) || openByDefault || item.children.some((child) => hasActive(child, activeFile))) {
      wrap.classList.add("open");
      secondaryOpenKeys.add(openKey);
      saveSecondaryOpenKeys();
    }

    head.addEventListener("click", () => {
      wrap.classList.toggle("open");
      if (wrap.classList.contains("open")) {
        secondaryOpenKeys.add(openKey);
      } else {
        secondaryOpenKeys.delete(openKey);
      }
      saveSecondaryOpenKeys();
    });
    if (item.icon) head.appendChild(createIcon(item.icon));
    head.append(text, arrow);
    wrap.append(head, sub);
    return wrap;
  }

  function createBreadcrumb(active) {
    const breadcrumb = document.createElement("div");
    breadcrumb.className = "breadcrumb";

    const parts = active
      ? (active.ancestors || []).map((item) => item.title).concat(active.item.title)
      : ["未归属页面"];

    if (active && active.currentTitle && active.currentTitle !== active.item.title) {
      parts.push(active.currentTitle);
    }

    parts.forEach((part, index) => {
      const node = document.createElement("span");
      node.textContent = part;
      if (index === parts.length - 1) node.className = "current";
      if (index > 0) {
        const sep = document.createElement("span");
        sep.textContent = "/";
        breadcrumb.appendChild(sep);
      }
      breadcrumb.appendChild(node);
    });

    return breadcrumb;
  }

  function loadNotificationScript(file, globalName) {
    if (window[globalName]) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = assetUrl(file);
      script.fetchPriority = "low";
      script.dataset.caesarShell = "true";
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  function createNotify() {
    const notify = document.createElement("div");
    notify.className = "cruise-notify";
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "topbar-notify";
    trigger.setAttribute("aria-label", "站内消息");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = '<span class="topbar-icon"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.bell + "</svg></span>";

    const badge = document.createElement("span");
    badge.className = "notify-badge";
    badge.hidden = true;

    trigger.append(badge);
    notify.append(trigger);
    loadNotificationScript("cruise-purchase-model.js", "CaesarCruisePurchase")
      .then(() => loadNotificationScript("cruise-payment-reminders.js", "CruisePaymentReminders"))
      .then(() => window.CruisePaymentReminders.mount(notify, trigger, badge, id =>
        new URL("cruise/procurement-contracts.html?id=" + encodeURIComponent(id), merchantBaseUrl).href))
      .catch(() => { trigger.disabled = true; });
    return notify;
  }

  function findOrgNode(nodes, id) {
    for (const node of nodes) {
      if (node.id === id) return node;
      if (node.children) {
        const found = findOrgNode(node.children, id);
        if (found) return found;
      }
    }
    return null;
  }

  function findOrgPath(nodes, id, path) {
    const currentPath = path || [];
    for (const node of nodes) {
      const nextPath = currentPath.concat(node);
      if (node.id === id) return nextPath;
      if (node.children) {
        const found = findOrgPath(node.children, id, nextPath);
        if (found) return found;
      }
    }
    return null;
  }

  function currentPlate() {
    const path = findOrgPath(organizationTree, currentWorkspaceId) || [];
    return path.find((node) => node.type === "plate") || null;
  }

  function currentSubjectLabel() {
    const plate = currentPlate();
    const subject = currentSubject();
    return (plate ? plate.name + " / " : "") + subject.name;
  }

  function orgNodeMatches(node, keyword) {
    if (!keyword) return true;
    const haystack = [node.typeLabel, node.name].join(" ").toLowerCase();
    if (haystack.includes(keyword)) return true;
    return node.children ? node.children.some((child) => orgNodeMatches(child, keyword)) : false;
  }

  function currentSubject() {
    const current = findOrgNode(organizationTree, currentWorkspaceId);
    return current && current.type === "company" ? current : workspaceRoots()[0];
  }

  function firstScopeForSubject(subject) {
    if (subject && subject.children && subject.children.length) return subject.children[0];
    return subject || workspaceRoots()[0];
  }

  function scopeRoots() {
    const subject = currentSubject();
    return subject && subject.children ? subject.children : [];
  }

  function currentScope() {
    const scope = findOrgNode(scopeRoots(), currentScopeId);
    if (scope && scope.type !== "company") return scope;
    const fallback = firstScopeForSubject(currentSubject());
    currentScopeId = fallback.id;
    return fallback;
  }

  const currentUserName = "张三";
  window.caesarCurrentUser = () => currentUserName;
  window.caesarCompanyContext = () => ({company:currentSubject().name,department:currentScope().name});
  function refreshOrgTopbar() {
    const scope = currentScope();
    if (subjectTextNode) subjectTextNode.textContent = currentSubjectLabel();
    if (scopeTextNode) scopeTextNode.textContent = scope.name;
    window.dispatchEvent(new CustomEvent("caesar-company-change", {detail:window.caesarCompanyContext()}));
  }

  function createScopeNode(node, depth, state) {
    const wrap = document.createElement("div");
    wrap.className = "org-tree-node";

    const row = document.createElement("div");
    row.className = "org-tree-row depth-" + Math.min(depth, 4);
    if (node.id === currentScopeId) row.classList.add("active");

    const hasChildren = Boolean(node.children && node.children.length);
    const caret = document.createElement("button");
    caret.className = hasChildren ? "org-tree-caret" : "org-tree-caret placeholder";
    caret.type = "button";
    caret.setAttribute("aria-label", hasChildren ? "展开或收起" : "");
    if (hasChildren && (workspaceExpandedIds.has(node.id) || state.keyword)) caret.classList.add("open");
    caret.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons.chevron + "</svg>";
    caret.addEventListener("click", (event) => {
      event.stopPropagation();
      if (!hasChildren) return;
      if (workspaceExpandedIds.has(node.id)) {
        workspaceExpandedIds.delete(node.id);
      } else {
        workspaceExpandedIds.add(node.id);
      }
      state.render();
    });

    const select = document.createElement("button");
    select.className = "org-tree-select";
    select.type = "button";
    select.title = node.name;
    select.addEventListener("click", () => {
      currentScopeId = node.id;
      refreshOrgTopbar();
      state.menu.classList.remove("show");
      state.trigger.setAttribute("aria-expanded", "false");
      state.render();
    });

    const name = document.createElement("span");
    name.className = "org-node-name";
    name.textContent = node.name;

    const scopeTypeLabelMap = {
      branch: "公司",
      center: "中心",
    };
    if (scopeTypeLabelMap[node.type]) {
      const tag = document.createElement("span");
      tag.className = "org-type-tag " + node.type;
      tag.textContent = scopeTypeLabelMap[node.type];
      select.append(tag);
    }
    select.append(name);

    row.append(caret, select);
    wrap.appendChild(row);

    if (hasChildren && (workspaceExpandedIds.has(node.id) || state.keyword)) {
      const children = document.createElement("div");
      children.className = "org-tree-children";
      node.children.forEach((child) => {
        const childNode = createScopeNode(child, depth + 1, state);
        if (childNode) children.appendChild(childNode);
      });
      wrap.appendChild(children);
    }

    return wrap;
  }

  function createSubjectDisplay() {
    const wrap = document.createElement("div");
    wrap.className = "workspace-subject-label";
    wrap.title = "业务板块 / 主体公司";

    subjectTextNode = document.createElement("span");
    subjectTextNode.className = "workspace-current-text";
    subjectTextNode.textContent = currentSubjectLabel();

    wrap.append(subjectTextNode);
    return wrap;
  }

  function createScopeSwitcher() {
    const current = currentScope();
    const wrap = document.createElement("div");
    wrap.className = "workspace-switcher";

    const trigger = document.createElement("button");
    trigger.className = "workspace-badge workspace-scope-badge";
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");

    scopeTextNode = document.createElement("span");
    scopeTextNode.className = "workspace-current-text";
    scopeTextNode.textContent = current.name;

    const workspaceArrow = document.createElement("span");
    workspaceArrow.className = "topbar-chevron";
    workspaceArrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons.chevronDown + "</svg>";
    trigger.append(scopeTextNode, workspaceArrow);

    const menu = document.createElement("div");
    menu.className = "workspace-menu";

    const tree = document.createElement("div");
    tree.className = "org-tree";

    const state = {
      menu,
      trigger,
      render: null,
    };

    state.render = () => {
      tree.replaceChildren();
      scopeRoots().forEach((node) => {
        const item = createScopeNode(node, 0, state);
        if (item) tree.appendChild(item);
      });
    };

    menu.append(tree);
    state.render();

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const opened = menu.classList.toggle("show");
      trigger.setAttribute("aria-expanded", String(opened));
      if (opened) {
        state.render();
      }
    });

    menu.addEventListener("click", (event) => event.stopPropagation());
    document.addEventListener("click", () => {
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
    });

    wrap.append(trigger, menu);
    return wrap;
  }

  function createUserMenu() {
    const wrap = document.createElement("div");
    wrap.className = "topbar-user topbar-user-dropdown";

    const trigger = document.createElement("button");
    trigger.className = "topbar-user-button";
    trigger.type = "button";
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");

    const userIcon = document.createElement("span");
    userIcon.className = "topbar-user-icon";
    userIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons.user + "</svg>";
    const name = document.createElement("span");
    name.textContent = currentUserName;
    const arrow = document.createElement("span");
    arrow.className = "topbar-chevron";
    arrow.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons.chevronDown + "</svg>";
    trigger.append(userIcon, name, arrow);

    const menu = document.createElement("div");
    menu.className = "topbar-user-menu";
    const accountActions = document.createElement("div");
    accountActions.className = "topbar-account-actions";
    const passwordAction = document.createElement("button");
    passwordAction.type = "button";
    passwordAction.className = "topbar-account-item";
    passwordAction.textContent = "修改密码";
    const switchSubjectAction = document.createElement("button");
    switchSubjectAction.type = "button";
    switchSubjectAction.className = "topbar-account-item";
    switchSubjectAction.textContent = "切换板块/主体";
    const logoutAction = document.createElement("button");
    logoutAction.type = "button";
    logoutAction.className = "topbar-account-item danger";
    logoutAction.textContent = "退出登录";
    accountActions.append(passwordAction, switchSubjectAction, logoutAction);

    passwordAction.addEventListener("click", () => {
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
      if (window.caesarUI && typeof window.caesarUI.toast === "function") {
        window.caesarUI.toast("已打开修改密码入口");
      }
    });
    logoutAction.addEventListener("click", () => {
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
      window.location.href = merchantRootHref("login.html");
    });
    switchSubjectAction.addEventListener("click", () => {
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
      window.location.href = merchantRootHref("workspace.html");
    });

    menu.append(accountActions);

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const opened = menu.classList.toggle("show");
      trigger.setAttribute("aria-expanded", String(opened));
    });
    menu.addEventListener("click", (event) => event.stopPropagation());
    document.addEventListener("click", () => {
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      menu.classList.remove("show");
      trigger.setAttribute("aria-expanded", "false");
    });

    wrap.append(trigger, menu);
    return wrap;
  }

  function initNav() {
    applyMerchantAppearance();
    applyDemoMenuVisibility();
    installCaesarUI();
    const file = currentFile();
    const active = resolveActive(file);
    const activeHref = activeHrefFrom(active, file);

    const layout = document.createElement("div");
    layout.className = "layout";

    const sidebar = document.createElement("aside");
    sidebar.className = "sidebar";

    const primaryRail = document.createElement("div");
    primaryRail.className = "nav-primary-rail";

    const logo = document.createElement("div");
    logo.className = "sidebar-logo caesar-brand-logo";
    logo.setAttribute("aria-label", "凯撒");
    logo.innerHTML = [
      '<span class="caesar-brand-mark" aria-hidden="true">',
      '<svg viewBox="0 0 40 40" focusable="false">',
      '<path class="caesar-brand-orbit" d="M7.5 24.8c4.7-9.7 13.8-15.1 23.7-13.9 2.1.3 3.7.9 5 1.7-2.2 1.2-4.7 2.1-7.3 2.8-7.1 1.9-12.7 5.1-16.6 11.2-1.4 2.2-3.1 1.4-4.8-1.8Z"/>',
      '<path class="caesar-brand-sail" d="M17.4 27.6c2.4-5.5 7.2-8.9 14.1-10.7-1.1 4.2-3.7 7.6-7.4 9.8-2.2 1.4-4.4 1.7-6.7.9Z"/>',
      '<path class="caesar-brand-star main" d="M15.6 6.4 17.3 10l3.8.7-3 2.7.5 4-3.5-2-3.7 1.7.8-4-2.7-3 4-.4 2.1-3.3Z"/>',
      '<path class="caesar-brand-star small" d="m29.4 5.4 1 2.1 2.3.4-1.7 1.6.3 2.3-2-1.1-2.2 1 .5-2.3-1.6-1.7 2.3-.3 1.1-2Z"/>',
      '</svg>',
      '</span>',
      '<span class="caesar-brand-name">凯撒</span>'
    ].join("");

    primaryScroll = document.createElement("nav");
    primaryScroll.className = "nav-scroll nav-primary-scroll";
    primaryScroll.setAttribute("aria-label", "一级模块导航");

    const secondaryPanel = document.createElement("div");
    secondaryPanel.className = "nav-secondary-panel";

    secondaryTitle = document.createElement("div");
    secondaryTitle.className = "nav-secondary-title";

    secondaryNav = document.createElement("nav");
    secondaryNav.className = "nav-scroll nav-secondary-scroll";
    secondaryNav.setAttribute("aria-label", "二三级菜单导航");

    currentPrimaryIndex = rootIndexFromActive(active);
    renderPrimary(active);
    renderSecondary(activeHref);

    primaryRail.append(logo, primaryScroll);
    secondaryPanel.append(secondaryTitle, secondaryNav);
    sidebar.append(primaryRail, secondaryPanel);
    sidebar.addEventListener("mouseleave", () => {
      hidePrimaryTooltip();
    });

    const main = document.createElement("main");
    main.className = "main-area";

    const topbar = document.createElement("header");
    topbar.className = "topbar";

    const left = document.createElement("div");
    left.className = "topbar-left";

    const toggle = document.createElement("button");
    toggle.className = "nav-toggle";
    toggle.type = "button";
    toggle.setAttribute("aria-label", "收起或展开侧栏");
    toggle.innerHTML = '<span class="topbar-icon"><svg viewBox="0 0 24 24" aria-hidden="true">' + icons.menu + "</svg></span>";

    left.append(toggle, createBreadcrumb(active));

    const right = document.createElement("div");
    right.className = "topbar-right";
    right.append(createSubjectDisplay(), createScopeSwitcher(), createNotify(), createUserMenu());

    topbar.append(left, right);

    const content = document.createElement("section");
    content.className = "content";
    main.append(topbar, createPageTabs(active, file), content);
    layout.append(sidebar, main);
    document.body.appendChild(layout);

    toggle.addEventListener("click", () => {
      layout.classList.toggle("nav-collapsed");
      hidePrimaryTooltip();
    });

    // 先建立常驻框架，正文由浏览器按原顺序解析，完成后一次移入右侧。
    initLayerSemantics(content);
    initPjaxNavigation();
    syncRouteTools();
    document.body.classList.add("merchant-starting");
    const finish = () => {
      const nodes = Array.from(document.body.childNodes).filter(node =>
        node !== bootScript && node !== layout && node !== primaryTooltip);
      content.append(...nodes);
      if (!isDemoFileAllowed(file)) showDemoUnavailablePage(content, currentRouteUrl);
      document.body.classList.remove("merchant-starting");
      window.caesarRefreshListSurfaces();
      requestAnimationFrame(window.caesarRefreshListSurfaces);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", finish, {once:true});
    else finish();
  }

  function syncRouteTools() {
    document.getElementById("air-work-return")?.remove();
    if (fileFromUrl(new URL(location.href)) === "finance/finance-nc.html?business=airclose") {
      document.title = "凭证核对 - 凯撒旅游";
    }
    // 航服工作台保留检索条件，原业务处理完成后重新读取待办。
    if (new URLSearchParams(location.search).get("fromAirWork") === "1") {
      const back = document.createElement("a");
      back.className = "link-primary";
      back.id = "air-work-return";
      back.textContent = "返回航服待办";
      const params = new URLSearchParams(sessionStorage.getItem("air-work-return") || "");
      params.set("business","air");
      back.href = resolvedAppHref("dashboard.html") + "?" + params;
      document.querySelector(".topbar-left").appendChild(back);
    }
  }

  function isPjaxLink(link) {
    if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return false;

    const url = new URL(link.getAttribute("href"), currentRouteUrl || window.location.href);
    const isSameAppOrigin = window.location.protocol === "file:"
      ? url.protocol === "file:"
      : url.origin === window.location.origin;
    if (!isSameAppOrigin) return false;
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) return false;
    return isMerchantPage(url) || (url.protocol === "file:" && url.pathname.endsWith(".html"));
  }

  function resolveNavigationTarget(href) {
    const baseUrl = currentRouteUrl || new URL(window.location.href);
    if (!href) return new URL(window.location.href);
    if (href instanceof URL) return href;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("/")) {
      return new URL(href, baseUrl);
    }
    if (href.startsWith("./") || href.startsWith("../") || !href.includes("/")) {
      return new URL(href, baseUrl);
    }
    return new URL(href, merchantBaseUrl);
  }

  function isMerchantPage(url) {
    return /^https?:$/.test(url.protocol) && url.origin === merchantBaseUrl.origin &&
      url.pathname.startsWith(merchantBaseUrl.pathname) && url.pathname.endsWith(".html") &&
      !/\/(login|select-workspace|workspace)\.html$/.test(url.pathname);
  }

  function navigateTo(href, onCommit) {
    return loadPage(resolveNavigationTarget(href), {push:true, onCommit});
  }

  // 资金和对账的两个菜单各用同一页面，切换时按新地址同步菜单和页签。
  window.caesarSyncAirRoute = () => {
    const next = new URL(location.href);
    if (!/\/finance\/air-(funds|reconciliation)\.html$/.test(next.pathname)) return;
    currentRouteUrl = next;
    if (document.querySelector(".topbar-left")) syncNavActive(fileFromUrl(next));
  };
  window.caesarNavigateTo = navigateTo;
  window.caesarLoadPage = loadPage;
  window.caesarRefreshListSurfaces = () => {
    const currentContent = document.querySelector(".main-area > .content");
    if (!currentContent) return;
    initListSurfaces(currentContent);
    initFilterTabs(currentContent);
    initActionMenus(currentContent);
    initLayerSemantics(currentContent);
  };

  let pageScope;
  let pendingRoute;
  let mounting;
  let historyIndex;
  const routeBody = document.body;

  function resetPage(route) {
    window.CaesarActionMenus?.close?.();
    hidePrimaryTooltip();
    // 清除离开页面的浮层及按需加载的样式。主题、侧栏折叠、导航和公共样式保留。
    for (const node of Array.from(routeBody.children)) {
      if (node !== bootScript && node !== primaryTooltip && !node.matches(".layout")) node.remove();
    }
    for (const node of pageStyles(document, currentRouteUrl)) {
      if (!route?.styles.some(entry => entry.style === node)) node.remove();
    }
    for (const name of routeBody.getAttributeNames()) {
      if (name !== "class") routeBody.removeAttribute(name);
    }
    routeBody.className = routeBody.classList.contains("nav-primary-only") ? "nav-primary-only" : "";
    document.documentElement.classList.remove("data-report-ui-enabled", "batch-drawer-embed-mode");
    delete document.documentElement.dataset.paymentEmbedded;
    if (!route) return;
    const { doc, styles } = route;
    for (const attr of doc.body.attributes) routeBody.setAttribute(attr.name, attr.value);
    for (const {style, media} of styles) {
      style.media = media;
      if (!style.isConnected) document.head.append(style);
    }
    document.title = doc.title;
  }

  async function mountRoute(url, route, options) {
    const file = fileFromUrl(url);
    const source = options.push ? new URL(location.href) : currentRouteUrl;
    options.onCommit?.();
    saveAirView(source);
    pageScope.dispose();
    // 导航常驻。切换版本时释放上版业务对象，避免复用另一版的出票及结算规则。
    if (isAir1(currentRouteUrl) !== isAir1(url)) {
      for (const key of Object.keys(window)) {
        if (/^(Air[A-Z]|createAir[A-Z]|openAirCustomerTerms|airSupplier)/.test(key) && key !== "AirOrdersExcel") delete window[key];
      }
    }
    const content = document.createElement("section");
    content.className = "content caesar-content-loading";
    document.querySelector(".main-area > .content").replaceWith(content);
    resetPage(route);
    if (options.push) history.pushState({ caesarPjax: true }, "", url.href);
    else if (url.href !== location.href) history.replaceState({ caesarPjax: true }, "", url.href);
    historyIndex = window.navigation?.currentEntry?.index;
    currentRouteUrl = url;
    syncNavActive(file);
    syncRouteTools();
    pageScope = startPageScope(false);
    window.caesarPageAssets = pageTools(route?.groups || new Map(), content);
    content.setAttribute("aria-busy", "true");
    try {
      if (route) {
        content.append(...Array.from(route.doc.body.childNodes, node => document.importNode(node, true)));
        await runPageScripts(route.scripts, content);
      } else {
        showDemoUnavailablePage(content, url);
      }
    } finally {
      pageScope.finish();
      content.removeAttribute("aria-busy");
    }
    currentRouteUrl = new URL(location.href);
    window.caesarRefreshListSurfaces();
    restoreAirView();
    if (url.hash) document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView();
  }

  async function loadPage(target, options = {}) {
    const url = merchantDestination(new URL(target, location.href));
    if (!isMerchantPage(url)) {
      window.location.href = url.href;
      return;
    }
    // 只取消尚未提交的加载。开始执行页面脚本后，下一次切换等本次初始化结束再处理。
    pendingRoute?.abort();
    const prepared = warmed?.href === url.href ? warmed : null;
    if (prepared) {
      clearTimeout(prepared.expiry);
      warmed = null;
      prepared.pending.forEach(node => { node.fetchPriority = "auto"; });
    }
    discardWarmRoute();
    const request = pendingRoute = prepared?.request || new AbortController();
    const { signal } = request;
    const pending = prepared?.pending || [];
    let committed = false;
    try {
      if (mounting) await mounting;
      if (signal.aborted) return;
      if (options.push && url.href === location.href) {
        syncNavActive(fileFromUrl(url));
        return;
      }
      if (!pageScope.canLeave()) {
        if (!options.push) restorePreviousAddress();
        return;
      }
      document.querySelector(".main-area > .content").classList.add("caesar-content-loading");
      const allowed = isDemoFileAllowed(fileFromUrl(url));
      const route = allowed ? await (prepared?.route || prepareRoute(url, signal, pending)) : null;
      if (signal.aborted) return;
      if (allowed && !route) {
        // 独立入口及旧地址跳转页保留原页面生命周期。
        window.location.href = url.href;
        return;
      }
      committed = true;
      mounting = mountRoute(url, route, options).finally(() => { mounting = null; });
      await mounting;
    } catch (error) {
      if (signal.aborted) return;
      routeHtml.delete(templateKey(url));
      if (committed) showPageLoadError(null, url, error);
      else {
        if (!options.push) restorePreviousAddress();
        showToast("页面未能加载，请重试。", {type:"error", title:error.message});
      }
    } finally {
      if (!committed) request.abort();
      for (const node of pending) {
        if (!committed || node.rel === "preload") node.remove();
      }
      if (pendingRoute === request) {
        pendingRoute = null;
        document.querySelector(".main-area > .content")?.classList.remove("caesar-content-loading");
      }
    }
  }

  function restorePreviousAddress() {
    const delta = historyIndex - window.navigation?.currentEntry?.index;
    if (delta) history.go(delta);
    else history.pushState({caesarPjax:true}, "", currentRouteUrl.href);
  }

  function showPageLoadError(content, url, error) {
    const target = content || document.querySelector(".content");
    const message = error && error.message ? error.message : "未知错误";
    if (!target) {
      window.alert("页面加载失败：" + message);
      return;
    }
    target.replaceChildren();
    const panel = document.createElement("section");
    panel.className = "route-error-panel";
    panel.innerHTML = [
      '<div class="route-error-title">页面加载失败</div>',
      '<div class="route-error-desc">无法通过内容路由加载目标页面，请检查页面规范或稍后重试。</div>',
      '<div class="route-error-meta"></div>',
      '<div class="route-error-actions"><a class="btn btn-secondary" target="_blank" rel="noopener">在新窗口打开</a></div>'
    ].join("");
    panel.querySelector(".route-error-meta").textContent = url.href + " ｜ " + message;
    panel.querySelector("a").href = url.href;
    target.appendChild(panel);
  }

  function initPjaxNavigation() {
    if (document.documentElement.dataset.pjaxReady === "true") return;
    document.documentElement.dataset.pjaxReady = "true";
    if (location.protocol !== "file:") document.addEventListener("pointerover", warmMenu);

    history.replaceState({ caesarPjax: true }, "", window.location.href);
    historyIndex = window.navigation?.currentEntry?.index;
    window.navigation?.addEventListener("currententrychange", event => {
      if (event.navigationType === "replace") currentRouteUrl = new URL(location.href);
    });

    window.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const link = event.target.closest("a[href]");
      if (!isPjaxLink(link)) return;

      event.preventDefault();
      navigateTo(link.href);
    });

    document.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.target.closest("a, button, input, select, textarea, label")) return;

      const trigger = event.target.closest("[data-nav-href], [data-href], [data-row-link]");
      if (!trigger) return;

      const href = trigger.dataset.navHref || trigger.dataset.href || trigger.dataset.rowLink;
      const url = resolveNavigationTarget(href);
      const isSameAppOrigin = window.location.protocol === "file:"
        ? url.protocol === "file:"
        : url.origin === window.location.origin;
      const isSamePageTarget = isSameAppOrigin
        && url.pathname.endsWith(".html");

      if (!isSamePageTarget) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      navigateTo(url.href);
    }, true);

    window.addEventListener("popstate", () => {
      if (location.href === currentRouteUrl.href) {
        pendingRoute?.abort();
        return;
      }
      loadPage(new URL(window.location.href), { push: false });
    });
  }

  function isListSurfacePart(node) {
    return node && node.matches && node.matches(".alert, [class$='-warning'], [class*='-warning '], .tab-bar, .table-wrap, .pagination");
  }

  function isExcludedListSurfaceNode(node) {
    return !node || Boolean(node.closest(".modal, .modal-overlay, .drawer-modal, .mobile-frame, .mice-workspace"));
  }

  function hasDirectListPart(container, selector) {
    return Array.from(container.children).some((child) => child.matches(selector));
  }

  function isEmptyListPageShell(panel) {
    if (!panel || !panel.matches(".list-page-panel")) return false;
    const pageHead = panel.querySelector(":scope > .list-page-head");
    if (!pageHead) return false;
    const hasActions = Boolean(pageHead.querySelector(
      ".btn-group, .page-actions, .list-page-actions, button, a.btn, a[class*='btn'], .dropdown, [data-open], [data-export], [data-bulk-menu-toggle]"
    ));
    if (hasActions) return false;
    return Boolean(pageHead)
      && !panel.querySelector(":scope > .filter-card, :scope > .table-wrap");
  }

  function hideEmptyListPageShellBefore(surface) {
    const previous = surface ? surface.previousElementSibling : null;
    if (isEmptyListPageShell(previous)) {
      previous.classList.add("list-page-panel-empty");
    }
  }

  function isTabbedListPanel(node) {
    if (!node || !node.matches || isExcludedListSurfaceNode(node)) return false;
    if (node.matches(".modal-overlay, .list-page-panel")) return false;
    if (!node.matches("section, div, main")) return false;
    if (!/(^|\s|-)panel(\s|$)|(^|\s|-)pane(\s|$)|(^|\s|-)content(\s|$)/.test(node.className)) return false;
    return Boolean(node.querySelector(".filter-card, .table-wrap"));
  }

  function moveChildren(from, to) {
    while (from.firstChild) {
      to.appendChild(from.firstChild);
    }
  }

  function hasChildren(node) {
    return Array.from(node.childNodes).some((child) => {
      return child.nodeType !== Node.TEXT_NODE || child.textContent.trim();
    });
  }

  function resolveElement(target) {
    if (!target) return null;
    if (typeof target === "string") return document.querySelector(target);
    return target instanceof HTMLElement ? target : null;
  }

  function ensureToastContainer() {
    let container = document.querySelector(".caesar-toast-container");
    if (container) return container;
    container = document.createElement("div");
    container.className = "caesar-toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "true");
    document.body.appendChild(container);
    return container;
  }

  function showToast(message, options = {}) {
    const container = ensureToastContainer();
    const toast = document.createElement("div");
    const type = options.type || "info";
    toast.className = `caesar-toast caesar-toast-${type}`;
    toast.setAttribute("role", type === "error" ? "alert" : "status");

    const content = document.createElement("div");
    if (options.title) {
      const title = document.createElement("strong");
      title.className = "caesar-toast-title";
      title.textContent = options.title;
      content.appendChild(title);
    }
    const body = document.createElement("span");
    body.className = "caesar-toast-message";
    body.textContent = message || "操作已完成";
    content.appendChild(body);
    toast.appendChild(content);
    container.appendChild(toast);

    const duration = Number(options.duration || 2400);
    window.setTimeout(() => {
      toast.classList.add("closing");
      window.setTimeout(() => toast.remove(), 180);
    }, duration);
    return toast;
  }

  function openLayer(target) {
    const layer = resolveElement(target);
    if (!layer) return null;
    layer.hidden = false;
    layer.classList.remove("closing");
    layer.setAttribute("aria-hidden", "false");
    scheduleDrawerTitleSync(layer);
    requestAnimationFrame(() => layer.classList.add("show"));
    return layer;
  }

  function closeLayer(target) {
    const layer = resolveElement(target);
    if (!layer) return null;
    layer.classList.remove("show");
    layer.classList.add("closing");
    const delay = layer.classList.contains("drawer-overlay") ? 360 : 180;
    window.setTimeout(() => {
      layer.classList.remove("closing");
      layer.hidden = true;
      layer.setAttribute("aria-hidden", "true");
    }, delay);
    return layer;
  }

  const drawerTitleCapture = { title: "", time: 0 };

  function normalizeActionTitle(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .replace(/[×✕]/g, "")
      .trim();
  }

  function triggerHasLayerIntent(trigger) {
    if (!trigger || !trigger.attributes) return false;
    return Array.from(trigger.attributes).some((attr) => {
      return attr.name === "data-drawer-title" ||
        attr.name === "data-modal-title" ||
        attr.name.indexOf("data-open") === 0 ||
        attr.name.indexOf("data-view") === 0 ||
        attr.name.indexOf("data-edit") === 0 ||
        attr.name.indexOf("data-show") === 0;
    });
  }

  function triggerCanProvideDrawerTitle(trigger) {
    if (!trigger) return false;
    if (trigger.hasAttribute && (trigger.hasAttribute("data-drawer-title") || trigger.hasAttribute("data-modal-title"))) return true;
    if (trigger.matches && trigger.matches("button, [role='button']")) return true;
    return trigger.matches && trigger.matches("a.btn, a.table-action-primary, a.table-action-secondary, a.dropdown-item");
  }

  function drawerTitleFromTrigger(trigger) {
    if (!trigger) return "";
    return normalizeActionTitle(
      trigger.getAttribute("data-drawer-title") ||
      trigger.getAttribute("data-modal-title") ||
      normalizeActionTitle(trigger.textContent) ||
      trigger.getAttribute("aria-label") ||
      ""
    );
  }

  function rememberDrawerTitleTrigger(event) {
    const trigger = event.target && event.target.closest ? event.target.closest("button, a, [role='button'], [data-drawer-title], [data-modal-title]") : null;
    if (!triggerCanProvideDrawerTitle(trigger)) return;
    const title = drawerTitleFromTrigger(trigger);
    if (!title) return;
    drawerTitleCapture.title = title;
    drawerTitleCapture.time = Date.now();
  }

  function drawerDialog(layer) {
    if (!layer) return null;
    return layer.classList && layer.classList.contains("drawer-modal") ? layer : layer.querySelector(".drawer-modal");
  }

  function drawerTitleNode(layer) {
    const dialog = drawerDialog(layer);
    const header = dialog ? dialog.querySelector(":scope > .modal-header") : null;
    if (!header) return null;
    const title = header.querySelector(".modal-title");
    if (title) return title;
    const fallback = Array.from(header.children).find((child) => {
      return !child.matches(".modal-close, [data-close-modal], [data-close-drawer], [data-close-layer]");
    });
    if (!fallback) return null;
    fallback.classList.add("modal-title");
    return fallback;
  }

  function normalizeDrawerHeader(layer) {
    const dialog = drawerDialog(layer);
    if (!dialog) return;
    const header = dialog.querySelector(":scope > .modal-header");
    const title = drawerTitleNode(layer);
    if (header && title && title.parentElement !== header && title.parentElement && title.parentElement.parentElement === header) {
      title.parentElement.classList.add("drawer-title-stack");
    }
  }

  function titleForDrawer(layer, options) {
    const dialog = drawerDialog(layer);
    const capturedFresh = drawerTitleCapture.title && Date.now() - drawerTitleCapture.time < 1400;
    return normalizeActionTitle(
      (options && options.title) ||
      (dialog && dialog.getAttribute("data-drawer-title-fixed")) ||
      (capturedFresh ? drawerTitleCapture.title : "") ||
      (dialog && dialog.getAttribute("data-drawer-title")) ||
      (layer && layer.getAttribute && layer.getAttribute("data-drawer-title")) ||
      ""
    );
  }

  function lockDrawerTitle(layer, title) {
    if (!title) return;
    const node = drawerTitleNode(layer);
    if (!node) return;
    node.dataset.drawerTitleLocked = title;
    if (normalizeActionTitle(node.textContent) !== title) node.textContent = title;
    if (node.dataset.drawerTitleObserverReady === "true") return;
    node.dataset.drawerTitleObserverReady = "true";
    new MutationObserver(() => {
      const expected = node.dataset.drawerTitleLocked;
      if (expected && normalizeActionTitle(node.textContent) !== expected) {
        node.textContent = expected;
      }
    }).observe(node, { childList: true, characterData: true, subtree: true });
  }

  function syncDrawerTitle(layer, options) {
    const dialog = drawerDialog(layer);
    if (!dialog) return;
    normalizeDrawerHeader(layer);
    lockDrawerTitle(layer, titleForDrawer(layer, options));
  }

  function scheduleDrawerTitleSync(layer, options) {
    syncDrawerTitle(layer, options);
    window.setTimeout(() => syncDrawerTitle(layer, options), 0);
    window.requestAnimationFrame(() => syncDrawerTitle(layer, options));
  }

  function initDrawerTitleSemantics(scope) {
    if (document.documentElement.dataset.drawerTitleCaptureReady !== "true") {
      document.documentElement.dataset.drawerTitleCaptureReady = "true";
      document.addEventListener("click", rememberDrawerTitleTrigger, true);
    }
    scope.querySelectorAll(".modal-overlay, .drawer-modal").forEach((layer) => {
      const targetLayer = layer.classList.contains("modal-overlay") ? layer : (layer.closest(".modal-overlay") || layer);
      if (!drawerDialog(targetLayer)) return;
      normalizeDrawerHeader(targetLayer);
      if (targetLayer.dataset.drawerTitleReady === "true") return;
      targetLayer.dataset.drawerTitleReady = "true";
      new MutationObserver(() => {
        if (targetLayer.classList.contains("show") || targetLayer.getAttribute("aria-hidden") === "false" || targetLayer.hidden === false) {
          scheduleDrawerTitleSync(targetLayer);
        }
      }).observe(targetLayer, { attributes: true, attributeFilter: ["class", "hidden", "aria-hidden"] });
    });
  }

  function ensureListStateNode(surface, className, titleText, messageText) {
    let node = surface.querySelector(`:scope > .${className}`);
    if (node) return node;
    node = document.createElement("div");
    node.className = `list-state-panel ${className}`;
    if (className === "list-loading-state") {
      const skeleton = document.createElement("div");
      skeleton.className = "list-loading-lines";
      skeleton.innerHTML = "<span></span><span></span><span></span>";
      node.appendChild(skeleton);
    }
    const title = document.createElement("strong");
    title.className = "list-state-title";
    title.textContent = titleText;
    const message = document.createElement("div");
    message.className = "list-state-message";
    message.textContent = messageText;
    node.append(title, message);

    const anchor = surface.querySelector(":scope > .list-surface-table, :scope > .table-wrap, :scope > .list-empty-state, :scope > [data-list-empty]");
    if (anchor) {
      anchor.insertAdjacentElement("afterend", node);
    } else {
      surface.appendChild(node);
    }
    return node;
  }

  function ensureListStatePanels(surface) {
    if (!surface) return;
    ensureListStateNode(surface, "list-loading-state", "正在加载", "请稍候，数据正在更新。");
    ensureListStateNode(surface, "list-error-state", "加载失败", "请稍后重试，或检查筛选条件。");
  }

  function setListLoading(target, loading = true, message) {
    const surface = resolveElement(target);
    if (!surface) return;
    ensureListStatePanels(surface);
    const node = surface.querySelector(":scope > .list-loading-state");
    if (message && node) {
      const msg = node.querySelector(".list-state-message");
      if (msg) msg.textContent = message;
    }
    surface.classList.toggle("is-loading", Boolean(loading));
    if (loading) surface.classList.remove("is-error");
  }

  function setListError(target, message) {
    const surface = resolveElement(target);
    if (!surface) return;
    ensureListStatePanels(surface);
    const node = surface.querySelector(":scope > .list-error-state");
    if (message && node) {
      const msg = node.querySelector(".list-state-message");
      if (msg) msg.textContent = message;
    }
    surface.classList.remove("is-loading");
    surface.classList.add("is-error");
  }

  function clearListState(target) {
    const surface = resolveElement(target);
    if (!surface) return;
    surface.classList.remove("is-loading", "is-error");
    updateListSurfaceState(surface);
  }

  function installCaesarUI() {
    window.caesarUI = Object.assign({}, window.caesarUI || {}, {
      openLayer,
      closeLayer,
      openDrawer: openLayer,
      closeDrawer: closeLayer,
      openModal: openLayer,
      closeModal: closeLayer,
      syncDrawerTitle,
      toast: showToast,
      setListLoading,
      setListError,
      clearListState,
    });
  }

  function normalizeListTabButton(button) {
    if (button.dataset.listTabNormalized === "true") return;
    const badgeSelector = ".list-tab-count, .intent-tab-count, .tab-badge, .tab-corner-badge";
    const badge = button.querySelector(badgeSelector);
    const existingLabel = Array.from(button.children).find((child) => {
      return child.matches(".tab-label, .list-tab-label") || !child.matches(badgeSelector);
    });

    if (existingLabel && existingLabel.matches("span")) {
      existingLabel.classList.add("tab-label", "list-tab-label");
      button.dataset.listTabNormalized = "true";
      return;
    }

    const textNodes = Array.from(button.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE);
    const text = textNodes.map((node) => node.textContent).join("").trim();
    const match = text.match(/^(.+?)\s*[（(]([^()（）]+)[）)]\s*(.*)$/);
    const labelText = match ? match[1].trim() : text;
    if (!labelText && badge) {
      button.dataset.listTabNormalized = "true";
      return;
    }

    const label = document.createElement("span");
    label.className = "tab-label list-tab-label";
    label.textContent = labelText;

    textNodes.forEach((node) => node.remove());

    if (badge) {
      button.insertBefore(label, badge);
      button.dataset.listTabNormalized = "true";
      return;
    }

    button.textContent = "";
    button.appendChild(label);

    if (match) {
      const count = document.createElement("span");
      count.className = "list-tab-count";
      count.textContent = match[2].trim();
      button.appendChild(count);
    }

    if (match && match[3].trim()) {
      const suffix = document.createElement("span");
      suffix.className = "list-tab-suffix";
      suffix.textContent = match[3].trim();
      button.appendChild(suffix);
    }
    button.dataset.listTabNormalized = "true";
  }

  function collectFilterControls(source, target) {
    Array.from(source.childNodes).forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        if (node.textContent.trim()) target.appendChild(node);
        return;
      }

      if (!(node instanceof HTMLElement)) {
        target.appendChild(node);
        return;
      }

      if (node.matches(".filter-row, .list-surface-filter-layout, .list-surface-filter-fields")) {
        collectFilterControls(node, target);
        node.remove();
        return;
      }

      if (!node.hidden && node.querySelector(":scope > .filter-row, :scope > .list-surface-filter-layout, :scope > .list-surface-filter-fields")) {
        collectFilterControls(node, target);
        node.remove();
        return;
      }

      target.appendChild(node);
    });
  }

  function insertActionBar(layout, actionBar) {
    if (!hasChildren(actionBar)) return;

    actionBar.classList.add("list-filter-pinned-actions");
    layout.appendChild(actionBar);
  }

  function normalizePrimarySearchField(fields) {
    if (fields.querySelector(".filter-item-search, .filter-item-long, .orders-quick-search")) return;

    const searchInput = fields.querySelector(
      ":scope > .filter-item input[type='search'], :scope > .filter-item input[placeholder*='搜索'], :scope > .filter-item input[placeholder*='关键词']"
    );
    const searchField = searchInput ? searchInput.closest(".filter-item, .filter-item-sm, .filter-item-wide, .filter-item-status") : null;
    if (searchField) searchField.classList.add("filter-item-search");
  }

  function normalizeFilterSearchAction(control, text) {
    if (!/^(搜索|查询)$/.test(text)) return;
    control.classList.add("btn-filter-search");
    if (text !== "查询") return;
    const textNodes = Array.from(control.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (textNodes.length === 1) {
      textNodes[0].textContent = textNodes[0].textContent.replace("查询", "搜索");
    } else {
      control.textContent = "搜索";
    }
  }

  function normalizeFilterSearchButtons(scope) {
    const root = scope || document;
    root.querySelectorAll(".filter-actions .btn, .filter-card .btn, .list-surface-filter .btn, .list-surface-filter-actions .btn").forEach((control) => {
      normalizeFilterSearchAction(control, compactText(control.textContent));
    });
  }

  function isFilterSubmitAction(control) {
    const text = compactText(control.textContent);
    normalizeFilterSearchAction(control, text);
    if (control.hasAttribute("data-filter-submit-action")) return true;
    if (!text) return false;
    return /^(搜索|查询|重置)$/.test(text);
  }

  function normalizeFilterSubmitActions(fields, actionBar) {
    const submitActions = Array.from(fields.querySelectorAll(":scope > .filter-actions"));
    submitActions.forEach((actions) => {
      Array.from(actions.children).forEach((control) => {
        if (!isFilterSubmitAction(control)) actionBar.appendChild(control);
      });
      if (hasChildren(actions)) {
        actions.classList.remove("list-surface-filter-actions", "list-filter-pinned-actions");
        fields.appendChild(actions);
      } else {
        actions.remove();
      }
    });
  }

  const metaTagTexts = new Set([
    "线路", "团期", "自由行", "单项服务", "普通团期", "邮轮航次", "专列班期", "研学团期", "邮轮航次", "专列班期", "研学营期",
    "景点", "酒店", "餐厅", "车型", "航线", "锁位", "船公司", "船只", "邮轮模板", "运营商", "专列模板", "供应商", "领队",
    "产品管理", "自营", "自营产品", "外采", "外采产品", "代理", "代理产品", "团期结算", "按团期配额", "按航次舱房配额", "按班期铺位配额", "按出行日期配额", "按服务单额度", "邮轮", "邮轮产品", "专列", "专列产品", "研学", "研学产品", "服务单",
    "参团游", "出境游", "入境游", "境内游", "港澳台", "小包团", "定制团", "半自由行", "普通报价", "团队报价",
    "成人/儿童对客价", "舱型库存价", "铺位/包厢结算价", "服务费/加急费",
    "门店", "门店渠道", "门店POS", "小程序", "官网", "OTA", "OTA平台", "OTA结算", "携程", "飞猪", "同程", "代理", "代理渠道", "分销", "分销渠道",
    "银行流水", "线下转账", "手动认款", "OTA认款", "OTA批量", "门店POS", "直客", "官网直客",
    "欧洲", "东南亚", "国内", "法国", "德国", "意大利", "荷兰", "比利时", "日本", "英国", "MICE", "全线路",
    "资源", "产品中心", "履约中心", "销售中心", "门店中心", "渠道中心", "营销中心", "客户", "财务", "审批", "AI", "系统设置",
    "产品发布", "价格调整", "渠道授权", "成本差异", "交通资源付款", "超DL还位", "损耗确认", "付款申请", "退款申请", "坏账处理", "结算确认", "发票红冲", "NC异常", "组织人事", "改期转团", "合同作废",
    "产品经理", "产品总监", "销售顾问", "高级顾问", "顾问", "计调", "财务", "管理层", "门店店长", "审批管理员", "超管",
    "专业版", "旗舰版", "基础版", "组织账号", "权限安全", "AI模型", "系统配置", "审计只读", "产品文案生成", "行程生成", "话术建议", "财务异常分析", "客户洞察", "其他"
  ]);

  const metaTagPatterns = [
    /^(产品管理|自营|外采|代理|参团游|邮轮|专列|研学|自由行|单项服务|MICE)(产品|线路|团期)?$/,
    /^(普通|邮轮|专列|研学)(团期|航次|班期|营期)$/,
    /^(门店|小程序|官网|OTA|携程|飞猪|同程|代理|分销|直客|官网直客|银行流水|线下转账|手动认款|OTA认款|OTA结算)$/,
    /^(资源|产品中心|履约中心|销售中心|门店中心|渠道中心|营销中心|客户|财务|审批|AI|系统设置)$/,
    /^(产品发布|价格调整|渠道授权|成本差异|交通资源付款|超DL还位|损耗确认|付款申请|退款申请|坏账处理|结算确认|发票红冲|NC异常|组织人事|改期转团|合同作废)$/,
    /^(产品经理|产品总监|销售顾问|高级顾问|顾问|计调|财务|管理层|门店店长|审批管理员|超管)$/,
    /^(专业版|旗舰版|基础版|组织账号|权限安全|AI模型|系统配置|审计只读)$/,
    /^(欧洲|东南亚|国内|法国|德国|意大利|荷兰|比利时|日本|英国|全线路)$/,
    /^(产品文案生成|行程生成|话术建议|财务异常分析|客户洞察|其他)$/
  ];

  const plainTagPatterns = [
    /^[+-]?[¥￥]\s?[\d,]+(?:\.\d+)?/,
    /^(应收|已收|未收|合同|报价|预估|退|补差|尾款|预付款|毛利|成本|收入|销售额)[¥￥\d]/,
    /^(舱位|剩余|余位|铺位|房量|库存)\s*\d+/,
    /^\d+\s*(间|铺|人|个|单|项|条)$/
  ];

  function compactText(text) {
    return String(text || "").replace(/\s+/g, "");
  }

  function isStatusColumnTitle(title) {
    const text = compactText(title);
    return /状态|进度|结果|风险|预警|超时|超期|逾期|异常|是否|操作|审核状态|审批状态|处理状态|同步状态|付款状态|收款状态|开票状态|NC状态/.test(text);
  }

  function isPlainColumnTitle(title) {
    const text = compactText(title);
    if (!text || isStatusColumnTitle(text)) return false;
    return /金额|价格|收入|成本|应收|应付|合同|报价|库存|舱位|房量|铺位|名额|余位|数量|订单量|销售额|余额/.test(text);
  }

  function isMetaColumnTitle(title) {
    const text = compactText(title);
    if (!text || isStatusColumnTitle(text)) return false;
    return /审批事项|事项|来源模块|来源|模块|产品类型|业务类型|合同类型|客户类型|团期类型|资源类型|类型|渠道|平台|分类|标签|履约|对象|适用|付款方|认款方式|供应商|航司|船公司|运营商|目的地|出发地|城市|业务线|主题|结算方式|价格模型|团期形式|套餐|等级|端|模板|权限|角色|岗位|组织|部门|地区|区域/.test(text);
  }

  const tableColumnClassNames = [
    "list-col-select",
    "list-col-visual",
    "list-col-index",
    "list-col-action",
    "list-col-status",
    "list-col-id",
    "list-col-date",
    "list-col-money",
    "list-col-number",
    "list-col-person",
    "list-col-main",
    "list-col-desc",
    "list-col-meta",
    "list-col-default",
    "list-col-nowrap",
    "list-col-wrap"
  ];

  const tableColumnWidths = {
    select: 44,
    visual: 76,
    index: 56,
    action: 168,
    status: 108,
    id: 148,
    date: 126,
    money: 112,
    number: 88,
    person: 124,
    main: 232,
    desc: 240,
    meta: 116,
    default: 120
  };

  function columnTitleText(title) {
    return compactText(title).replace(/[（(].*?[）)]/g, "");
  }

  function hasCheckbox(cell) {
    return Boolean(cell && cell.querySelector('input[type="checkbox"]'));
  }

  function classifyTableColumn(title, index, headerCell) {
    const text = columnTitleText(title);

    if (hasCheckbox(headerCell) || (!text && index === 0)) return "select";
    if (/^(序号|编号)$/.test(text)) return "index";
    if (/^(操作|动作|管理)$|操作$/.test(text)) return "action";
    if (/图片|线路图|封面|头像|Logo|图标/.test(text)) return "visual";
    if (/线路\/|线路名称|线路\/|资源名称|供应商名称|客户\/渠道|客户\/联系人|项目\/客户|项目名称|公司名称|门店名称|商户名称|租户名称|组织名称|部门名称|角色名称|员工账号|船只名称|船名|船公司名称|酒店名称|餐厅名称|车型名称|套餐名称|模板名称|规则名称|策略名称|任务名称/.test(text)) return "main";
    if (/备注|说明|原因|提示|异常|建议|描述|内容|范围|规则摘要|规则命中|特殊需求|处理意见|处理建议|失败原因|错误信息|数据口径|业务边界|权限边界|日志/.test(text)) return "desc";
    if (/状态|进度|结果|风险|预警|超时|超期|逾期|异常|是否|开关|审核状态|审批状态|处理状态|同步状态|付款状态|收款状态|开票状态|NC状态/.test(text)) return "status";
    if (/单号|订单号|合同号|团号|编号|编码|证件号|流水号|凭证号|业务单据|关联订单|ID$|^ID$|No$/.test(text)) return "id";
    if (/日期|时间|有效期|截止|到期|出发日|回团日|下单|创建|更新|申请时间|执行时间|发送时间|付款时间|收款时间/.test(text)) return "date";
    if (/金额|价格|售价|起价|起售价|应收|已收|待收|未收|应付|已付|待付|未付|成本|收入|支出|毛利|佣金|余额|汇率|合计|小计|报价|合同额|退款|付款|收款|折扣|费率/.test(text)) return "money";
    if (/库存|数量|人数|成人|儿童|团期数|可售|已售|余量|名额|舱位|房量|铺位|订单量|点击|浏览|转化|评分|天数|晚数|时长|次数|比例/.test(text)) return "number";
    if (/负责人|负责计调|计调|申请人|处理人|审批人|顾问|联系人|客户|客人|游客|姓名|员工|领队|销售|账号|手机|电话/.test(text)) return "person";
    if (isMetaColumnTitle(text)) return "meta";
    return "default";
  }

  function tableColumnWidth(profile, table, columnIndex) {
    if (profile !== "action") return tableColumnWidths[profile] || tableColumnWidths.default;

    const actionCounts = Array.from(table.tBodies).flatMap((body) => (
      Array.from(body.rows).map((row) => {
        const cell = row.cells[columnIndex];
        if (!cell || cell.colSpan > 1) return 0;
        return cell.querySelectorAll(".table-action > a, .table-action > button, .table-action .table-more-toggle").length;
      })
    ));
    const maxActionCount = Math.max(0, ...actionCounts);
    return Math.min(320, Math.max(tableColumnWidths.action, maxActionCount * 38 + 40));
  }

  function applyTableColumnClass(cell, profile, width) {
    if (!cell) return;
    cell.classList.remove(...tableColumnClassNames);
    cell.classList.add("list-col", `list-col-${profile}`);
    cell.classList.add(profile === "desc" ? "list-col-wrap" : "list-col-nowrap");
    cell.style.setProperty("--list-col-width", `${width}px`);
    cell.dataset.columnSemantic = profile;
  }

  function enhanceTableColumnSemantics(table) {
    if (!table || !table.tHead || !table.closest(".table-wrap, .list-surface-table")) return;

    const headerRows = Array.from(table.tHead.rows);
    const headerCells = headerRows.length ? Array.from(headerRows[headerRows.length - 1].cells) : [];
    if (!headerCells.length) return;

    const profiles = headerCells.map((cell, index) => classifyTableColumn(cell.textContent, index, cell));
    const widths = profiles.map((profile, index) => tableColumnWidth(profile, table, index));
    const minWidth = Math.max(720, widths.reduce((sum, width) => sum + width, 0));

    table.classList.add("table-column-runtime");
    table.style.setProperty("--table-min-width", `${minWidth}px`);

    headerCells.forEach((cell, index) => applyTableColumnClass(cell, profiles[index], widths[index]));

    Array.from(table.tBodies).forEach((body) => {
      Array.from(body.rows).forEach((row) => {
        Array.from(row.cells).forEach((cell, index) => {
          if (cell.colSpan > 1 || !profiles[index]) return;
          applyTableColumnClass(cell, profiles[index], widths[index]);
        });
      });
    });
  }

  function shouldUseFinanceStickyActions() {
    const file = fileFromUrl(currentRouteUrl || new URL(window.location.href));
    return file.startsWith("finance/") && file !== "finance/finance-settlement-detail.html";
  }

  function markFinanceStickyActionTables(scope) {
    if (!scope || !shouldUseFinanceStickyActions()) return;

    scope.querySelectorAll(".list-surface-table table").forEach((table) => {
      if (!table.tHead) return;

      const headerRows = Array.from(table.tHead.rows);
      const headerCells = headerRows.length ? Array.from(headerRows[headerRows.length - 1].cells) : [];
      const lastHeader = headerCells[headerCells.length - 1];
      if (!lastHeader || columnTitleText(lastHeader.textContent) !== "操作") return;

      table.classList.add("finance-sticky-action-table");
      const tableWrap = table.closest(".list-surface-table");
      if (tableWrap) tableWrap.classList.add("finance-sticky-action-table-wrap");
    });
  }

  function tagText(tag) {
    return compactText(tag.textContent);
  }

  function shouldUsePlainTag(tag, columnTitle) {
    const text = tagText(tag);
    if (!text || isStatusColumnTitle(columnTitle)) return false;
    return isPlainColumnTitle(columnTitle) || plainTagPatterns.some((pattern) => pattern.test(text));
  }

  function shouldUseMetaTag(tag, columnTitle) {
    if (isStatusColumnTitle(columnTitle)) return false;
    const text = tagText(tag);
    return isMetaColumnTitle(columnTitle) || metaTagTexts.has(text) || metaTagPatterns.some((pattern) => pattern.test(text));
  }

  function markTag(tag, semantic) {
    tag.dataset.tagSemantic = semantic;
    if (semantic === "plain") {
      tag.classList.add("tag-plain-runtime");
      tag.classList.remove("tag-meta-runtime");
      return;
    }
    if (semantic === "meta") {
      tag.classList.add("tag-meta-runtime");
      tag.classList.remove("tag-plain-runtime");
    }
  }

  function normalizeTagBySemantics(tag, columnTitle) {
    if (!tag || tag.dataset.tagSemantic) return;

    if (tag.classList.contains("tag-meta") || tag.classList.contains("tag-meta-runtime")) {
      markTag(tag, "meta");
      return;
    }

    if (isStatusColumnTitle(columnTitle)) {
      tag.dataset.tagSemantic = "state";
      return;
    }

    if (shouldUsePlainTag(tag, columnTitle)) {
      markTag(tag, "plain");
      return;
    }

    if (shouldUseMetaTag(tag, columnTitle) || (tag.closest(".tag-group") && !isStatusColumnTitle(columnTitle))) {
      markTag(tag, "meta");
      return;
    }

    tag.dataset.tagSemantic = "state";
  }

  function normalizeTableTags(scope) {
    scope.querySelectorAll("table").forEach((table) => {
      enhanceTableColumnSemantics(table);

      const headerRows = table.tHead ? Array.from(table.tHead.rows) : [];
      const headerCells = headerRows.length ? Array.from(headerRows[headerRows.length - 1].cells) : [];
      const headers = headerCells.map((cell) => cell.textContent.trim());

      table.querySelectorAll("tbody tr").forEach((row) => {
        Array.from(row.cells).forEach((cell, index) => {
          const columnTitle = headers[index] || "";
          cell.querySelectorAll(".tag").forEach((tag) => normalizeTagBySemantics(tag, columnTitle));
        });
      });
    });
  }

  function normalizeListSurfaceTags(surface) {
    normalizeTableTags(surface);
    normalizeStandaloneMetaTags(surface);
  }

  function normalizeStandaloneMetaTags(scope) {
    normalizeTableTags(scope);
    scope.querySelectorAll(".tag").forEach((tag) => normalizeTagBySemantics(tag, ""));
  }

  function normalizeListAlert(alert) {
    if (!alert || alert.dataset.listAlertNormalized === "true") return;

    const children = Array.from(alert.children).filter((child) => child instanceof HTMLElement);
    children.forEach((child, index) => {
      child.classList.add(index === 0 ? "list-alert-main" : "list-alert-meta");
    });
    alert.querySelectorAll("button, .link-button").forEach((button) => {
      button.classList.add("list-alert-action");
    });
    alert.dataset.listAlertNormalized = "true";
  }

  function enhanceListFilter(panel, filter) {
    if (!filter || filter.dataset.listFilterEnhanced === "true") return;

    const pageHead = panel.querySelector(":scope > .list-page-head");
    const pageTitle = pageHead ? pageHead.querySelector(".page-title") : null;
    const pageActions = pageHead ? pageHead.querySelector(".list-page-actions, .page-actions") : null;
    const panelHead = filter.parentElement
      ? filter.parentElement.querySelector(":scope > .masterdata-panel-head, :scope > .panel-head")
      : null;
    const panelActions = !pageActions && panelHead ? panelHead.querySelector(".panel-actions") : null;

    if (pageTitle) pageTitle.classList.add("sr-only");

    const actionBar = document.createElement("div");
    actionBar.className = "filter-actions list-surface-filter-actions";

    filter.querySelectorAll(":scope > .list-surface-filter-actions").forEach((actions) => {
      moveChildren(actions, actionBar);
      actions.remove();
    });

    if (pageActions) {
      moveChildren(pageActions, actionBar);
      pageActions.remove();
    }

    if (panelActions) {
      moveChildren(panelActions, actionBar);
      panelActions.remove();
      if (!panelHead.textContent.trim()) panelHead.remove();
    }

    const layout = document.createElement("div");
    layout.className = "list-surface-filter-layout";

    const fields = document.createElement("div");
    fields.className = "list-surface-filter-fields";
    collectFilterControls(filter, fields);
    normalizePrimarySearchField(fields);
    normalizeFilterSubmitActions(fields, actionBar);

    layout.appendChild(fields);
    insertActionBar(layout, actionBar);

    filter.classList.add("list-surface-filter");
    filter.appendChild(layout);
    filter.dataset.listFilterEnhanced = "true";
  }

  function ensureListEmptyState(surface) {
    if (surface.querySelector(".list-empty-state, [data-list-empty]")) return;

    const table = surface.querySelector(".list-surface-table, :scope > .table-wrap");
    if (!table) return;

    const empty = document.createElement("div");
    empty.className = "list-empty-state";
    empty.hidden = true;
    empty.dataset.listEmpty = "true";
    empty.textContent = "暂无符合条件的数据";
    table.insertAdjacentElement("afterend", empty);
  }

  function attachPaginationToTable(pagination, tableWrap) {
    if (!pagination) return;
    const table = tableWrap || tableForPagination(pagination);
    pagination.classList.add("list-surface-pagination", "list-pagination-attached");
    if (table) table.classList.add("list-table-with-pagination");
  }

  function tableForPagination(pagination) {
    let previous = pagination.previousElementSibling;
    while (previous && previous.matches(".list-empty-state, [data-list-empty], .list-state-panel")) {
      previous = previous.previousElementSibling;
    }
    return previous && previous.matches(".table-wrap, .list-surface-table") ? previous : null;
  }

  function updateListSurfaceState(surface) {
    if (!surface) return;

    const rows = Array.from(surface.querySelectorAll("tbody tr"));
    const empty = surface.querySelector(".list-empty-state, [data-list-empty]");
    if (empty) {
      const visibleRows = rows.filter((row) => !row.hidden);
      empty.hidden = rows.length > 0 && visibleRows.length > 0;
    }
  }

  function prepareListSurface(surface) {
    if (!surface) return;

    surface.classList.add("list-surface");
    ensureListStatePanels(surface);

    surface.querySelectorAll(".filter-card").forEach((filter) => {
      enhanceListFilter(surface, filter);
    });

    surface.querySelectorAll(":scope > .alert, :scope > [class$='-warning'], :scope > [class*='-warning ']").forEach((alert) => {
      alert.classList.add("list-surface-alert");
      normalizeListAlert(alert);
    });

    surface.querySelectorAll(".tab-bar").forEach((tabBar) => {
      tabBar.classList.add("list-surface-tabs");
      tabBar.classList.toggle("list-filter-tabs", tabBar.hasAttribute("data-filter-tabs"));
      tabBar.classList.toggle("list-function-tabs", !tabBar.hasAttribute("data-filter-tabs"));
      tabBar.querySelectorAll(".tab-item").forEach(normalizeListTabButton);
    });

    surface.querySelectorAll(".table-wrap").forEach((table) => {
      table.classList.add("list-surface-table");
    });

    normalizeListSurfaceTags(surface);
    normalizeFilterSearchButtons(surface);
    markFinanceStickyActionTables(surface);

    surface.querySelectorAll(".pagination").forEach((pagination) => {
      attachPaginationToTable(pagination);
    });

    surface.querySelectorAll("tbody tr[data-href], tbody tr[data-nav-href], tbody tr[data-row-link]").forEach((row) => {
      row.classList.add("list-clickable-row");
      if (!row.hasAttribute("tabindex")) row.tabIndex = 0;
    });

    ensureListEmptyState(surface);
    updateListSurfaceState(surface);
  }

  function initListSurfaces(scope) {
    function enhanceHeaderOnlyListPanel(panel) {
      if (panel.querySelector(":scope > .filter-card, :scope > .table-wrap")) return false;

      const parts = [];
      let cursor = panel.nextElementSibling;
      let hasTable = false;

      while (cursor && (isListSurfacePart(cursor) || isTabbedListPanel(cursor))) {
        parts.push(cursor);
        hasTable = hasTable || cursor.matches(".table-wrap") || Boolean(cursor.querySelector(".table-wrap"));
        cursor = cursor.nextElementSibling;
      }

      if (!hasTable) return false;

      let actionRow = null;
      const pageActions = panel.querySelector(":scope > .list-page-head .list-page-actions, :scope > .list-page-head .page-actions");
      if (pageActions && hasChildren(pageActions)) {
        actionRow = document.createElement("div");
        moveChildren(pageActions, actionRow);
      }

      panel.classList.add("list-surface", "list-head-surface");
      parts.forEach((part) => panel.appendChild(part));
      if (actionRow) {
        const firstPart = parts[0] || null;
        if (firstPart && firstPart.matches(".tab-bar:not([data-filter-tabs])")) {
          const tabbarRow = document.createElement("div");
          tabbarRow.className = "list-surface-tabbar-row";
          panel.insertBefore(tabbarRow, firstPart);
          tabbarRow.appendChild(firstPart);
          actionRow.className = "list-surface-tabbar-actions";
          tabbarRow.appendChild(actionRow);
        } else {
          actionRow.className = "list-surface-head-actions";
          panel.insertBefore(actionRow, firstPart);
        }
      }
      panel.dataset.listSurfaceReady = "true";
      prepareListSurface(panel);
      return true;
    }

    function enhanceSplitListPagePanel(panel) {
      const filter = panel.querySelector(":scope > .filter-card");
      if (!filter) return false;

      const next = panel.nextElementSibling;
      const activePanel = next && next.matches(".masterdata-shell")
        ? next.querySelector(".masterdata-panel.active")
        : null;
      if (!activePanel) return false;

      const parts = Array.from(activePanel.children).filter(isListSurfacePart);
      if (!parts.some((part) => part.matches(".table-wrap"))) return false;

      panel.classList.add("list-surface");
      enhanceListFilter(panel, filter);
      parts.forEach((part) => panel.appendChild(part));
      panel.dataset.listSurfaceReady = "true";
      prepareListSurface(panel);
      return true;
    }

    function enhanceTabbedListGroups() {
      Array.from(scope.children).forEach((child) => {
        if (!child.matches(".tab-bar:not([data-filter-tabs])")) return;
        if (child.closest(".list-surface") || isExcludedListSurfaceNode(child)) return;

        const parts = [child];
        let cursor = child.nextElementSibling;
        let hasTable = false;

        while (isTabbedListPanel(cursor)) {
          parts.push(cursor);
          hasTable = hasTable || Boolean(cursor.querySelector(".table-wrap"));
          cursor = cursor.nextElementSibling;
        }

        if (!hasTable) return;

        const surface = document.createElement("section");
        surface.className = "list-surface list-surface-tabbed";
        child.parentNode.insertBefore(surface, child);
        parts.forEach((part) => surface.appendChild(part));
        surface.dataset.listSurfaceReady = "true";
        hideEmptyListPageShellBefore(surface);
        prepareListSurface(surface);
      });
    }

    function enhanceTabbedListContainers() {
      scope.querySelectorAll("section, div, main").forEach((container) => {
        if (container.matches(".content, .layout, .main-area")) return;
        if (container.closest(".list-surface") || isExcludedListSurfaceNode(container)) return;

        const children = Array.from(container.children);
        const tabBar = children.find((child) => child.matches(".tab-bar:not([data-filter-tabs])"));
        if (!tabBar) return;

        const panels = children.filter((child) => child !== tabBar && isTabbedListPanel(child));
        if (!panels.some((panel) => panel.querySelector(".table-wrap"))) return;

        container.classList.add("list-surface", "list-surface-tabbed");
        container.dataset.listSurfaceReady = "true";
        hideEmptyListPageShellBefore(container);
        prepareListSurface(container);
      });
    }

    function enhanceNestedListContainers() {
      scope.querySelectorAll("section, div, main").forEach((container) => {
        if (container.matches(".content, .layout, .main-area")) return;
        if (container.closest(".list-surface") || isExcludedListSurfaceNode(container)) return;

        const hasFilter = hasDirectListPart(container, ".filter-card");
        const hasTable = hasDirectListPart(container, ".table-wrap");
        const looksLikeListPanel = container.matches(".masterdata-panel, .finance-payment-panel, [class*='-panel'], [class*='-content']");

        if (!(hasTable && (hasFilter || looksLikeListPanel))) return;

        container.classList.add("list-surface");
        container.dataset.listSurfaceReady = "true";
        prepareListSurface(container);
      });
    }

    scope.querySelectorAll(".list-page-panel").forEach((panel) => {
      if (panel.dataset.listSurfaceReady === "true") {
        prepareListSurface(panel);
        return;
      }

      const filter = panel.querySelector(":scope > .filter-card");
      const parts = [];
      let next = panel.nextElementSibling;

      while (isListSurfacePart(next)) {
        parts.push(next);
        next = next.nextElementSibling;
      }

      const hasTable = parts.some((part) => part.matches(".table-wrap")) || panel.querySelector(":scope > .table-wrap");
      if (!filter || !hasTable) {
        if (enhanceHeaderOnlyListPanel(panel)) return;
        if (filter && !parts.length && !panel.querySelector(":scope > .table-wrap")) {
          panel.classList.add("list-surface", "list-filter-surface");
          enhanceListFilter(panel, filter);
          panel.dataset.listSurfaceReady = "true";
          prepareListSurface(panel);
          return;
        }
        enhanceSplitListPagePanel(panel);
        return;
      }

      panel.classList.add("list-surface");
      enhanceListFilter(panel, filter);
      parts.forEach((part) => panel.appendChild(part));
      panel.dataset.listSurfaceReady = "true";
      prepareListSurface(panel);
    });

    enhanceTabbedListGroups();
    enhanceTabbedListContainers();

    Array.from(scope.children).forEach((child) => {
      if (!child.matches(".filter-card, .alert")) return;
      if (child.closest(".list-surface, .list-page-panel")) return;

      const filter = child.matches(".filter-card") ? child : child.nextElementSibling;
      if (!filter || !filter.matches(".filter-card")) return;

      const parts = [];
      let cursor = child;
      let hasFilter = false;
      let hasTable = false;

      while (cursor && (cursor.matches(".alert, .filter-card") || isListSurfacePart(cursor))) {
        parts.push(cursor);
        hasFilter = hasFilter || cursor.matches(".filter-card");
        hasTable = hasTable || cursor.matches(".table-wrap");
        cursor = cursor.nextElementSibling;
      }

      if (!hasFilter || !hasTable) return;

      const surface = document.createElement("section");
      surface.className = "list-surface";
      child.parentNode.insertBefore(surface, child);
      parts.forEach((part) => surface.appendChild(part));
      enhanceListFilter(surface, filter);
      surface.dataset.listSurfaceReady = "true";
      prepareListSurface(surface);
    });

    enhanceNestedListContainers();

    scope.querySelectorAll("[data-list-surface], .list-surface").forEach((surface) => {
      prepareListSurface(surface);
    });

    scope.querySelectorAll(".list-page-panel").forEach((panel) => {
      if (isEmptyListPageShell(panel) && panel.nextElementSibling && panel.nextElementSibling.matches(".list-surface")) {
        panel.classList.add("list-page-panel-empty");
      }
    });

    normalizeFilterSearchButtons(scope);
    normalizeStandaloneMetaTags(scope);
  }

  function tabValue(button) {
    const label = button.querySelector(".list-tab-label");
    return button.dataset.filterValue || (label ? label.textContent.trim() : button.textContent.replace(/\(.*/, "").trim());
  }

  function rowValues(row) {
    if (row.dataset.tabStatus) {
      return row.dataset.tabStatus.split(/[\s,，|/]+/).filter(Boolean);
    }
    return Array.from(row.querySelectorAll(".tag")).map((tag) => tag.textContent.trim()).filter(Boolean);
  }

  function initFilterTabs(scope) {
    scope.querySelectorAll(".tab-bar[data-filter-tabs]").forEach((tabBar) => {
      if (tabBar.dataset.filterTabsReady === "true") return;
      tabBar.dataset.filterTabsReady = "true";

      const targetSelector = tabBar.dataset.filterTarget;
      const target = targetSelector ? scope.querySelector(targetSelector) : tabBar.nextElementSibling;
      const rows = target
        ? Array.from(target.matches("tbody")
          ? target.querySelectorAll("tr")
          : target.querySelectorAll("tbody tr, [data-tab-status]"))
        : [];
      const buttons = Array.from(tabBar.querySelectorAll(".tab-item"));
      buttons.forEach(normalizeListTabButton);
      const surface = tabBar.closest(".list-surface, [data-list-surface]");

      function applyFilter(button) {
        const value = tabValue(button);

        buttons.forEach((item) => item.classList.toggle("active", item === button));
        rows.forEach((row) => {
          const matched = value === "全部" || rowValues(row).includes(value);
          row.hidden = !matched;
        });
        updateListSurfaceState(surface);
      }

      buttons.forEach((button) => {
        button.addEventListener("click", () => {
          applyFilter(button);
        });
      });

      const activeButton = buttons.find((button) => button.classList.contains("active"));
      if (activeButton) applyFilter(activeButton);
    });
  }

  function initActionMenus(scope) {
    if (window.CaesarActionMenus) window.CaesarActionMenus.init(scope);
  }

  function initLayerSemantics(scope) {
    initDrawerTitleSemantics(scope);
    scope.querySelectorAll(".modal-overlay").forEach((layer) => {
      if (!layer.hasAttribute("aria-hidden")) {
        layer.setAttribute("aria-hidden", layer.classList.contains("show") ? "false" : "true");
      }
      layer.dataset.layerType = layer.classList.contains("drawer-overlay") ? "drawer" : "modal";

      const dialog = layer.querySelector(".modal, .drawer-modal");
      if (dialog) {
        if (!dialog.hasAttribute("role")) dialog.setAttribute("role", "dialog");
        if (!dialog.hasAttribute("aria-modal")) dialog.setAttribute("aria-modal", "true");
        if (layer.classList.contains("drawer-overlay")) dialog.classList.add("drawer-modal");
      }

      if (layer.dataset.layerCloseReady !== "true") {
        layer.dataset.layerCloseReady = "true";
        layer.addEventListener("click", (event) => {
          if (event.target === layer && layer.dataset.static !== "true") closeLayer(layer);
        });
      }

      layer.querySelectorAll(".modal-close, [data-close-modal], [data-close-drawer], [data-close-layer]").forEach((button) => {
        if (button.dataset.layerCloseReady === "true") return;
        button.dataset.layerCloseReady = "true";
        button.addEventListener("click", () => closeLayer(layer));
      });
    });

    if (document.documentElement.dataset.layerEscapeReady !== "true") {
      document.documentElement.dataset.layerEscapeReady = "true";
      document.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        const openLayers = Array.from(document.querySelectorAll(".modal-overlay.show"));
        const topLayer = openLayers[openLayers.length - 1];
        if (topLayer && topLayer.dataset.static !== "true") closeLayer(topLayer);
      });
    }
  }

  // 导航不再等待配置请求。默认全量菜单可立即使用，配置文件并行加载。
  if (!window.CAESAR_DEMO_CONFIG_LOADED) {
    const config = document.createElement("script");
    config.src = assetUrl("demo-config.js");
    config.dataset.caesarDemoConfig = "true";
    config.onload = () => { window.CAESAR_DEMO_CONFIG_LOADED = true; };
    document.head.append(config);
  }

  initNav();
  pageScope = startPageScope(true);
  warmRecent();
  if (document.readyState === "loading") {
    const initial = pageScope;
    mounting = new Promise(resolve => {
      document.addEventListener("DOMContentLoaded", () => setTimeout(() => {
        initial.finish();
        mounting = null;
        resolve();
      }, 0), {once:true});
    });
  } else pageScope.finish();
})();
