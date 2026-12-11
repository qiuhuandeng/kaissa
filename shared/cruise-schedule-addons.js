/* Cruise sales schedules retain land dates and service prices by schedule number. */
(function (root) {
  'use strict';
  const key = 'caissa.cruise.sales-schedules.v1';
  let memory = {};
  const clone = value => JSON.parse(JSON.stringify(value));

  function read() {
    try {
      const saved = root.localStorage?.getItem(key);
      return saved ? JSON.parse(saved) : clone(memory);
    } catch {
      return clone(memory);
    }
  }

  function write(data) {
    memory = clone(data);
    try { root.localStorage?.setItem(key, JSON.stringify(data)); } catch {}
  }

  function scope(id, voyage, product) {
    const records = read();
    if (id && records[id]) return records[id].id;
    if (!voyage) return id || '';
    const matches = Object.values(records).filter(row =>
      row.departure && row.voyage === voyage && (!product || row.product === product));
    return matches.length === 1 ? matches[0].id : id || '';
  }

  function schedule(id, voyage, product) {
    const current = read()[scope(id, voyage, product)];
    return current?.departure ? current : null;
  }

  function schedules() { return Object.values(read()).filter(row => row.departure); }

  function saveSchedule(id, fields) {
    const data = read();
    if (!id || !fields.departure || !fields.returnDate) return null;
    data[id] = { ...data[id], ...fields, id };
    write(data);
    return data[id];
  }

  function rules(id, voyage, product) {
    return (read()[scope(id, voyage, product)]?.addons || []).filter(row => row.active !== false);
  }

  function activeOrders(id, excludeOrder) {
    let orders;
    try { orders = JSON.parse(root.localStorage?.getItem('caesarOrderFinanceEvents') || '{}').orders; }
    catch { return []; }
    return Object.values(orders || {}).filter(order => {
      const roster = order.cruiseRosterServices;
      return roster && (roster.scheduleId || order.sourceNo) === id && order.orderNo !== excludeOrder &&
        !/^(草稿|已取消|已作废|已退订|已退款|已终止|已退团|已关闭)$/.test(order.orderStatus || '');
    });
  }

  function used(id, addonId, excludeOrder) {
    return activeOrders(id,excludeOrder).reduce((total, order) =>
      total + (order.cruiseRosterServices.lines || []).filter(line => line.addonId === addonId).length, 0);
  }

  function participants(id, addonId) {
    const manifest=new Map((root.CaesarCruiseRooms?.read()?.people||[]).map(person=>[person.id,person]));
    return activeOrders(id).flatMap(order=>{
      const people=[];
      (order.cruiseBookingDetails?.rooms||[]).flatMap(row=>row.rooms||[]).forEach((room,roomIndex)=>{
        (room.people||[]).forEach((person,personIndex)=>{
          const accepted=manifest.get('P-'+order.orderNo+'-'+roomIndex+'-'+personIndex);
          people.push(accepted?.name||person.name);
        });
      });
      if(!people.length)people.push(...(order.cruiseOrderFlow?.people||[]).map(person=>person.name));
      const peopleById=new Map(people.map((name,index)=>[order.orderNo+'-T'+(index+1),name]));
      return (order.cruiseRosterServices.lines||[]).filter(line=>!addonId||line.addonId===addonId).map(line=>({
        ...line,scheduleId:id,orderNo:order.orderNo,personName:peopleById.get(line.personId)||'姓名待补'
      }));
    });
  }

  function withAddonLock(action) {
    const locks=root.navigator?.locks;
    return locks ? locks.request('caissa.cruise.schedule-addon-bookings',action) : action();
  }

  function saveAddon(id, input) {
    const data = read();
    const scheduleRow = data[id] || {id};
    const addons = scheduleRow.addons || [];
    const number = value => String(value ?? '').trim() === '' ? null : Number(value);
    const name = String(input.name || '').trim();
    const salePrice = number(input.salePrice), settlementPrice = number(input.settlementPrice);
    const capacity = number(input.capacity);
    const old = addons.find(row => row.id === input.id);
    if (!id || !name) throw Error('请填写附加费名称');
    if ([salePrice, settlementPrice].some(value => value == null || !Number.isFinite(value) || value < 0)) {
      throw Error('请同时填写外卖价和结算价，免费项目可填 0');
    }
    if (capacity != null && (!Number.isInteger(capacity) || capacity < 0)) throw Error('名额请输入非负整数');
    if (old && capacity != null && capacity < used(id, old.id)) throw Error('名额不能少于已选数量');
    scheduleRow.addonSerial = (scheduleRow.addonSerial || 0) + Number(!old);
    const row = {id:old?.id || 'AF-' + scheduleRow.addonSerial, name, salePrice, settlementPrice, capacity,
      note:String(input.note??old?.note??'').trim(), active:true};
    scheduleRow.addons = old ? addons.map(item => item.id === old.id ? row : item) : [...addons, row];
    data[id] = scheduleRow;
    write(data);
    return row;
  }

  root.CaesarCruiseScheduleAddons = {scope, schedule, schedules, saveSchedule, rules, used, participants, withAddonLock, saveAddon};
})(typeof window === 'undefined' ? globalThis : window);
