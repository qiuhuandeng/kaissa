/* 邮轮内部供货算例，双方按独立核算场景协同办理。金额以分保存。 */
(function (root, make) {
  'use strict';
  const api = make(root);
  if (typeof module !== 'undefined') module.exports = api;
  else root.CruiseInternalSettlement = api;
})(typeof window === 'undefined' ? globalThis : window, function (root) {
  'use strict';

  const KEY = 'caissa.cruise.internal-supply.v1';
  const source = {
    id: 'IC-CRU-20261112-001',
    schedule: 'CZ-CRU-IC-20261112',
    voyage: 'HC-IDEAL-20261112',
    product: '理想号海陆延伸团（内部供货演示）',
    item: '青岛接送与地面服务',
    basis: 'IC-COST-CRU-20261112-01',
    payer: 'sd-demo',
    payee: 'qd-demo',
    currency: 'CNY',
    total: 2000000
  };
  const companies = {'sd-demo':'山东分（演示）','qd-demo':'青岛分（演示）'};
  const roles = ['销售','计调','财务'];
  const currency = cents => '¥' + (cents / 100).toLocaleString('zh-CN',{minimumFractionDigits:2, maximumFractionDigits:2});
  const documentNo = (kind, number) => kind + '-IC-CRU-20261112-' + String(number).padStart(3,'0');

  function seed() {
    return {id:source.id, confirmed:{}, payments:[], history:[]};
  }

  function read() {
    try {
      const saved = JSON.parse(root.localStorage?.getItem(KEY) || 'null');
      if (saved?.id === source.id && Array.isArray(saved.payments)) return saved;
    } catch (_) {}
    return seed();
  }

  function perspective(company, role) {
    return {
      company: Object.hasOwn(companies, company) ? company : source.payer,
      role: roles.includes(role) ? role : '计调'
    };
  }

  function ledger(state) {
    const confirmed = !!state.confirmed[source.payer] && !!state.confirmed[source.payee];
    const paid = state.payments.filter(payment => payment.bankReference).reduce((total, payment) => total + payment.amount, 0);
    const received = state.payments.filter(payment => payment.receiptReference).reduce((total, payment) => total + payment.amount, 0);
    const reserved = state.payments.filter(payment => !payment.bankReference).reduce((total, payment) => total + payment.amount, 0);
    return {
      confirmed,
      paid, received, reserved,
      payerBalance:source.total-paid,
      payeeBalance:source.total-received,
      inTransit:paid-received,
      available:confirmed ? source.total-paid-reserved : 0,
      payable:confirmed ? documentNo('YF',1) : '',
      receivable:confirmed ? documentNo('YS',1) : ''
    };
  }

  function captureAmount(value) {
    const text = String(value ?? '').trim();
    if (!/^\d+(\.\d{1,2})?$/.test(text)) throw Error('请输入大于零、最多两位小数的付款金额');
    const [yuan, fen = ''] = text.split('.');
    const total = Number(yuan)*100 + Number(fen.padEnd(2,'0'));
    if (!Number.isSafeInteger(total) || total <= 0) throw Error('请输入大于零、最多两位小数的付款金额');
    return total;
  }

  function record(state, actor, action, reference) {
    state.history.unshift({company:actor.company,role:actor.role,operator:root.caesarCurrentUser?.()||'张三',
      action,reference,date:new Date().toISOString()});
  }

  function apply(state, actor, action, input = {}) {
    if (!Object.hasOwn(companies, actor.company) || !roles.includes(actor.role)) throw Error('请先选择本单办理主体与岗位');
    if (action === 'confirm') {
      if (state.confirmed[actor.company]) throw Error('我方已确认，无需重复办理');
      state.confirmed[actor.company] = true;
      record(state,actor,'确认本方对账金额',source.basis);
      return state;
    }
    if (!ledger(state).confirmed) throw Error('请先完成双方对账确认');
    if (actor.company !== (action === 'receive' ? source.payee : source.payer)) {
      throw Error('请切换至本单办理主体');
    }
    if (action === 'request') {
      const amount = captureAmount(input.amount);
      if (amount > ledger(state).available) throw Error('申请金额超过本单可申请金额');
      const index = state.payments.length + 1;
      const request = documentNo('FKSQ',index);
      state.payments.push({request,amount,approved:false});
      record(state,actor,'提交付款申请',request);
      return state;
    }
    const payment = state.payments.find(item => item.request === input.request);
    if (!payment) throw Error('未找到本笔付款申请');
    if (action === 'approve') {
      if (payment.approved) throw Error('本笔申请已复核');
      payment.approved = true;
      payment.payment = documentNo('FK',state.payments.indexOf(payment)+1);
      record(state,actor,'付款申请复核通过',payment.payment);
    } else if (action === 'pay') {
      if (!payment.approved || payment.bankReference) throw Error('仅已复核且尚未支付的付款单可登记付款');
      const bankReference = String(input.reference || '').trim();
      if (!bankReference) throw Error('请填写付款回单号');
      if (state.payments.some(item => item.bankReference?.toLowerCase() === bankReference.toLowerCase())) throw Error('付款回单已使用');
      payment.bankReference = bankReference;
      payment.paidAt = new Date().toISOString();
      record(state,actor,'登记实际付款',payment.payment + ' / ' + bankReference);
    } else if (action === 'receive') {
      if (!payment.bankReference || payment.receiptReference) throw Error('仅已付款且未认款的记录可确认到账');
      const receiptReference = String(input.reference || '').trim();
      if (!receiptReference) throw Error('请填写收款公司实际到账流水号');
      if (state.payments.some(item => item.receiptReference?.toLowerCase() === receiptReference.toLowerCase())) throw Error('到账流水已认领');
      payment.receiptReference = receiptReference;
      payment.receipt = documentNo('RK',state.payments.indexOf(payment)+1);
      payment.receivedAt = new Date().toISOString();
      record(state,actor,'确认到账并核销内部应收',payment.receipt + ' / ' + receiptReference);
    } else throw Error('无法识别本次办理动作');
    return state;
  }

  function commit(actor, action, input) {
    const result = apply(read(),actor,action,input);
    root.localStorage.setItem(KEY,JSON.stringify(result));
    return result;
  }

  function url(page, actor) {
    const query = new URLSearchParams({cruiseInternal:source.id});
    if (actor) {
      query.set('workCompany',actor.company);
      query.set('workRole',actor.role);
    }
    return '../finance/' + page + '.html?' + query;
  }

  const scheduleUrl = '../tour/fulfillment-cost.html?scheduleNo=' + encodeURIComponent(source.schedule);
  return {KEY,source,companies,roles,currency,seed,read,perspective,ledger,apply,commit,url,scheduleUrl};
});
