# 销售移动工作台

销售顾问从集团门户的「销售移动工作台」进入，也可以直接打开本目录的 [index.html](index.html)。登录页默认填入演示员工孙鹏的手机号和验证码，点击「进入工作台」即可。

工作台有四个入口：工作台、产品、客户、订单。在「产品」选择线路和团期后可以推荐给客户。客户打开推荐链接提交咨询，销售在工作台接待，核对出行需求后预订。游客页 [guest.html](guest.html) 使用推荐或订单生成的链接。

## 本地预览

在项目根目录运行 `node scripts/serve-sales-workbench.cjs`，打开 [销售工作台](http://127.0.0.1:4182/sales/index.html)。也可以在本目录运行 `npm start`，打开 [销售端独立预览](http://127.0.0.1:4178/)。

演示记录保存在当前浏览器。体验销售推荐和游客咨询时，在同一浏览器内使用同一预览地址。

## 维护与验收

本端的交互、业务规则和样式分别位于 `shared/sales-workbench.js`、`shared/sales-workbench-model.js` 和 `shared/sales-workbench.css`。在项目根目录运行 `node --test tests/sales-workbench.test.cjs` 可核对金额和状态规则。[首条销售业务流程验收记录](../docs/销售移动小程序首条业务原型实施验收-20260928.md)
