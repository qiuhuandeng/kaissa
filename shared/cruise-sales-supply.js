/* Existing booking and schedule pages use the voyage's shared cabin inventory and approved fares. */
(function (root) {
  'use strict';

  const M = root.CaesarCruiseInventory;
  const R = root.CaesarCruiseResources;
  const code = spec => String(spec).trim().split(/\s+/).at(-1);
  const cancelledOrder = /^(草稿|已取消|已作废|已退订|已退款|已终止|已退团|已关闭)$/;
  const isOffered = stock => !stock.inactive && stock.plannedQuantity !== 0;

  function context(input = {}, state = M.read()) {
    const product = M.products.find(row => row.id === input.product)
      || M.products.find(row => row.schedule === input.schedule)
      || (input.product ? {id:input.product, name:input.productName || '产品待关联', origin:''} : M.products[0]);
    const date = input.date || String(input.schedule || '').replace(/^CZ(\d{4})(\d{2})(\d{2}).*$/, '$1-$2-$3');
    const matching = state.voyages.filter(v => v.date === date && (!input.ship || v.ship === input.ship));
    const voyage = input.voyage ? state.voyages.find(v => v.id === input.voyage)
      : matching.find(v => v.products.includes(product.id)) || matching.find(v => v.ship === (input.ship || 'ideal'));
    const channel = input.channel === '分销' ? 'B2B' : input.channel === '同业' ? '同业' : 'B2C';
    const priceChannel = 'B2C零售价';
    return {
      s:state, v:voyage, p:product, channel, priceChannel, origin:product.origin, product:product.id,
      schedule:input.schedule||voyage?.productSchedules?.[product.id]||product.schedule||'',
      stocks:voyage ? state.stocks.filter(stock => stock.voyage === voyage.id && isOffered(stock)) : [],
      linked:Boolean(voyage?.products.includes(product.id))
    };
  }

  function cabin(c, spec) {
    return c.stocks.find(stock => stock.code === code(spec));
  }

  function name(stock) {
    const vessel = stock.voyage?.slice(3, -9).toLowerCase();
    const cabinType = R?.ships.find(ship => ship.id === vessel)?.cabins.find(row => row.code === stock.code);
    const categories = {BA:'阳台舱', BC:'阳台舱', OV:'海景', IC:'内舱', IR:'内舱', SU:'套房'};
    const label = stock.category || cabinType?.category || categories[stock.code] || '舱型';
    return (label === '阳台' ? '阳台舱' : label) + ' ' + stock.code;
  }

  function rates(c, spec) {
    const stock = cabin(c, spec);
    if (!stock || (stock.priceReady && !stock.priceReady[c.priceChannel])) return null;
    const price = stock.prices[c.priceChannel];
    if (!price) return null;
    const maximum = R?.ships.find(x => x.id === c.v.ship)?.cabins.find(x => x.code === stock.code)?.maximum
      || (stock.code === 'BC' ? 2 : stock.code === 'SU' ? 3 : 4);
    const schedule=root.CaesarCruiseScheduleAddons?.schedule(c.schedule,c.v.id,c.product);
    const changes=schedule?.id===c.schedule&&schedule.voyage===c.v.id&&schedule.product===c.product?schedule.publicFares?.[stock.code]:null;
    const includedFees=price.pricingVersion!==2&&price.feeMode==='已含';
    const fare=changes?M.normalizePrice({...M.normalizePrice(price),...(includedFees?{port:null,service:null}:{}),...changes}):price;
    return {...fare, portTax:fare.port, maximum, source:changes?'团期价格':'航次价格', stock:stock.id, priceChannel:c.priceChannel};
  }

  function allowance(c, spec) {
    const stock = cabin(c, spec);
    if (!stock) return {physical:0, available:0, capacity:0, reason:'舱位待确认'};
    const amount = M.availability(c.s, stock, c);
    if (!c.linked) return {...amount, available:0, reason:'该产品尚未关联航次'};
    if (!['预售','在售'].includes(c.v.status)) return {...amount, available:0, reason:'航次已停止销售'};
    return amount;
  }

  function orderedPeople(c) {
    if (!c.v) return 0;
    let orders;
    try { orders = JSON.parse(root.localStorage.getItem('caesarOrderFinanceEvents') || '{}').orders; }
    catch (error) { return 0; }
    return Object.entries(orders || {}).reduce((total, [number, order]) => {
      const source = order.cruiseBookingDetails?.supply;
      if (source?.voyage !== c.v.id || source.product !== c.product || cancelledOrder.test(order.orderStatus || '')) return total;
      if (['占位','预留'].includes(order.orderStatus)) {
        const positions = c.s.positions.filter(row => row.order === (order.orderNo || number) && row.stock.startsWith(c.v.id + '|'));
        if (positions.length && positions.every(row => ['已释放','已取消'].includes(row.status))) return total;
      }
      const people = Number(order.salesSnapshot?.peopleCount) || (order.cruiseBookingDetails.rooms || [])
        .flatMap(spec => spec.rooms || []).reduce((n, room) => n + (room.people?.length || 0), 0);
      return total + people;
    }, 0);
  }

  function passengerLimits(c) {
    const configured = c.v?.productLimits?.[c.product] || {};
    return {
      registration:Object.hasOwn(configured, 'registration') ? configured.registration : c.p.seatLimit ?? null,
      flights:configured.flights ?? null,
      registered:orderedPeople(c)
    };
  }

  function savePassengerLimits(voyage, product, fields) {
    const state = M.read();
    const row = state.voyages.find(v => v.id === voyage);
    if (!row?.products.includes(product)) throw Error('请先关联产品与航次');
    const config = {};
    for (const key of ['registration','flights']) {
      const value = fields[key];
      if (value == null || String(value).trim() === '') { config[key] = null; continue; }
      if (!Number.isInteger(Number(value)) || Number(value) < 0) throw Error('请输入有效的人数上限');
      config[key] = Number(value);
    }
    row.productLimits = {...row.productLimits, [product]:config};
    M.write(state);
    return config;
  }

  function passengerIssues(c, people) {
    const limits = passengerLimits(c);
    if (limits.registration != null && limits.registered + people > limits.registration) {
      return ['本产品报名上限为 ' + limits.registration + ' 人，当前剩余 ' + Math.max(0, limits.registration - limits.registered) + ' 人'];
    }
    if (limits.flights != null && limits.registered + people > limits.flights) {
      return ['本产品机票人数上限为 ' + limits.flights + ' 人，当前剩余 ' + Math.max(0, limits.flights - limits.registered) + ' 人'];
    }
    return [];
  }

  function requestedCabins(rows) {
    const quantities = new Map();
    for (const row of rows) {
      const key = code(row.spec);
      quantities.set(key, (quantities.get(key) ?? 0) + Number(row.cabinCount));
    }
    return quantities;
  }

  function issues(c, rows) {
    if (!c.v || !c.linked) return ['该产品尚未关联可售航次'];
    if (!['预售','在售'].includes(c.v.status)) return ['航次已停止销售'];
    if (!rows.length) return ['请先选择舱型及间数'];
    if (rows.some(row => !Number.isInteger(Number(row.cabinCount)) || Number(row.cabinCount) <= 0)) return ['各舱型间数须为正整数'];
    const errors = [];
    for (const [spec, quantity] of requestedCabins(rows)) {
      const available = allowance(c, spec).available;
      const price = rates(c, spec);
      if (quantity > available) errors.push(spec + ' 本航次共享舱位余量不足，当前可用 ' + available + ' 间');
      if (!price) errors.push(spec + '售价待确认');
      else if (price.currency !== 'CNY') errors.push(spec + '为' + price.currency + '报价，请先确认本单人民币报价');
    }
    return errors;
  }

  function shortage(c, rows) {
    let missing = 0;
    for (const [spec, quantity] of requestedCabins(rows)) missing += Math.max(0, quantity - allowance(c, spec).available);
    return missing;
  }

  function stockRows(productId = 'BJ', ship) {
    const c = context({product:productId});
    return c.s.voyages.filter(v => (!ship || v.ship === ship) && v.products.includes(productId) && ['预售','在售','截止'].includes(v.status)).map(v => {
      const stocks = c.s.stocks.filter(stock => stock.voyage === v.id && isOffered(stock));
      const available = stocks.reduce((n, stock) => n + M.count(c.s, stock).available, 0);
      const price = stocks.find(stock => !stock.priceReady || stock.priceReady['B2C零售价'])?.prices['B2C零售价'];
      return [v.date, v.id, '航次余' + available + '间', price?.first || 0, v.status === '截止' ? '已关闭' : v.status, 'tag tag-blue'];
    });
  }

  function summary(c, rows, people) {
    const limits = passengerLimits(c);
    const productCounts = [limits.registration == null ? '' : '报名上限 ' + limits.registration + ' 人',
      limits.flights == null ? '' : '机票上限 ' + limits.flights + ' 人'].filter(Boolean);
    let text = c.v ? c.v.id + ' · ' + c.p.name + ' · 航次共享舱位' : '尚未关联船方航次';
    if (productCounts.length) text += ' · ' + productCounts.join('／') + ' · 已报名 ' + limits.registered + ' 人 · 本单 ' + people + ' 人';
    const allocations = requestedCabins(rows);
    const body = [...allocations.entries()].map(([spec, quantity]) => {
      const a = allowance(c, spec);
      const missing = Math.max(0, quantity - a.available);
      const label = rows.find(row => code(row.spec) === spec)?.spec || spec;
      return '<tr><td>' + M.esc(label) + '</td><td>' + a.physical + ' 间</td><td>' + quantity + ' 间</td><td>'
        + (missing ? '<span class="tag tag-orange">缺 ' + missing + ' 间</span>' : '—') + '</td></tr>';
    }).join('');
    return '<div class="cruise-booking-note">' + M.esc(text) + '</div><div class="table-wrap"><table><thead><tr>'
      + '<th>舱型</th><th>航次共享余量</th><th>本单间数</th><th>舱位缺口</th></tr></thead><tbody>' + body + '</tbody></table></div>';
  }

  function record(c, rows, order, customer, expires, mode, people) {
    if (mode === 'draft') return {positions:[], locked:0};
    const state = M.read();
    const live = context({voyage:c.v?.id, product:c.product, schedule:c.schedule, channel:c.channel === 'B2B' ? '分销' : c.channel === '同业' ? '同业' : '直客'}, state);
    const errors = issues(live, rows).concat(passengerIssues(live, people ?? 0));
    if (errors.length) throw Error(errors.join('；'));
    const temporary = ['hold','reserve'].includes(mode);
    const at = new Date(expires).getTime();
    if (temporary && (!Number.isFinite(at) || at <= Date.now() || at > Date.now() + state.rules.minutes * 60000 + 60000)) {
      throw Error('请按当前锁位规则重新核对保舱到期时间');
    }
    if (state.positions.some(p => p.order === order)) throw Error('该订单已有占用，请查看原记录');
    const positions = [];
    let locked = 0;
    const status = temporary ? '临时锁定' : '订单占用';
    const text = temporary ? '临时保舱' : '占用舱位';
    for (const [spec, quantity] of requestedCabins(rows)) {
      const stock = cabin(live, spec);
      const timestamp = M.stamp();
      const position = {id:'SD-' + (++state.serial), stock:stock.id, quantity, status, kind:status, order, customer,
        product:c.product, origin:c.origin, channel:c.channel, created:Date.now(),
        demand:stock.code, reason:'销售预订' + text, history:[{at:timestamp, text:'原销售预订 ' + order + ' ' + text + ' ' + quantity + '间'}]};
      if (temporary) position.expires = at;
      state.positions.push(position);
      positions.push(position);
      locked += quantity;
      state.logs.unshift({id:'JL-' + (++state.serial), at:timestamp, user:'当前用户', type:text, object:stock.id, text:order + ' ' + text + ' ' + quantity + '间'});
    }
    if (positions.length) M.write(state);
    return {positions, locked};
  }

  function hold(c, rows, order, customer, expires) {
    return record(c, rows, order, customer, expires, 'hold').positions;
  }

  function discard(order) {
    const state = M.read();
    state.positions = state.positions.filter(row => row.order !== order);
    state.logs = state.logs.filter(row => !row.text.startsWith(order + ' '));
    M.write(state);
  }

  root.CaesarCruiseSalesSupply = {
    context, code, cabin, name, rates, allowance, issues, shortage, stockRows, summary,
    hold, record, discard, passengerLimits, passengerIssues, savePassengerLimits, isOffered
  };
})(typeof window === 'undefined' ? globalThis : window);
