/* 按所选航次的已确认订单核对 Excel 分团。确认导入前不改动原名单。 */
(function (root) {
  'use strict';
  const M = root.CaesarCruiseRooms;
  const F = root.CaesarCruiseFulfillment;
  const headers = ['订单号', '客人姓名', '团期编号', '客人编号'];
  const resultColumns = ['分团名称', '每团最大人数'];
  const clean = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ');
  const nameKey = name => clean(name).toLocaleLowerCase('zh-CN');
  const key = (order, name) => JSON.stringify([clean(order), nameKey(name)]);

  function roster(state, voyage) {
    const copy = M.clone(state);
    const eligible = F.sources(copy, voyage).filter(source => source.eligible);
    const orders = new Set(eligible.map(source => source.no));
    const errors = [];
    for (const source of eligible) {
      const guests = source.rooms.flatMap(room => room.people);
      if (!guests.length || source.rooms.some(room => !room.people.length) || !source.schedule) {
        errors.push(source.no + ' · 订单团期或入住名单待补');
        continue;
      }
      const received = copy.groups.filter(group => group.voyage === voyage && group.order === source.no);
      const ids = received.flatMap(group => group.members);
      if (source.accepted && (ids.length !== guests.length || received.length !== source.rooms.length)) {
        errors.push(source.no + ' · 订单人数或间数有变更，需核对已接收名单');
        continue;
      }
      const rosterPeople = source.accepted ? ids.map(id => copy.people.find(person => person.id === id)) : guests;
      const missing = rosterPeople.filter(person => !clean(person?.name)).length;
      if (missing) errors.push(source.no + ' · ' + missing + ' 位游客缺少姓名');
      if (!source.accepted) F.accept(copy, source);
    }
    const rows = M.guests(copy, voyage).flatMap(person => {
      const group = M.groupOf(copy, voyage, person);
      return orders.has(group.order) ? [{id:person.id, order:group.order, name:clean(person.name), schedule:group.schedule}] : [];
    });
    if (!rows.length && !errors.length) errors.push('本航次暂无可分团的已确认订单');
    return {copy, rows, errors};
  }

  function grid(rosterRows) {
    return [headers, ...rosterRows.map(row => [row.order, row.name, row.schedule, row.id])];
  }

  function currentGroups(state, voyage, rows) {
    return [[...headers, ...resultColumns], ...rows.map(row => {
      const group = M.teamFor(state, voyage, 'tour', row.id);
      return [row.order, row.name, row.schedule, row.id, group?.name || '', group?.capacity || ''];
    })];
  }

  function preview(snapshot, spreadsheet) {
    const [title = [], ...body] = spreadsheet;
    const headings = title.map(clean);
    const columns = ['订单号', '客人姓名', ...resultColumns];
    const errors = [...snapshot.errors];
    if (!headings.includes('客人姓名') && headings.includes('姓名')) headings[headings.indexOf('姓名')] = '客人姓名';
    const absent = columns.filter(name => !headings.includes(name));
    if (absent.length) errors.push('表格缺少列：' + absent.join('、'));
    const repeated = columns.concat('客人编号').filter(name => headings.filter(value => value === name).length > 1);
    if (repeated.length) errors.push('表格有重复表头：' + repeated.join('、'));
    if (absent.length || repeated.length) return {errors, rows:[], groups:[], omissions:[]};

    const directory = new Map();
    snapshot.rows.forEach(person => {
      const match = key(person.order, person.name);
      if (!directory.has(match)) directory.set(match, []);
      directory.get(match).push(person);
    });
    const seen = new Set();
    const groups = new Map();
    const rows = body.flatMap((line, index) => {
      if (!line.some(clean)) return [];
      const get = column => clean(line[headings.indexOf(column)]);
      const row = {number:index + 2, order:get('订单号'), name:get('客人姓名'), id:get('客人编号'),
        group:get('分团名称'), capacity:Number(get('每团最大人数')), issues:[]};
      const candidates = row.name && row.order ? directory.get(key(row.order, row.name)) || [] : [];
      const person = row.id ? candidates.find(candidate => candidate.id === row.id) : candidates.length === 1 ? candidates[0] : undefined;
      if (!person) row.issues.push(!row.id && candidates.length > 1 ? '同一订单内有同名客人，请保留导出表中的客人编号' : '订单号与客人姓名未匹配');
      else if (seen.has(person.id)) row.issues.push('同一客人重复');
      else {
        row.person = person;
        seen.add(person.id);
      }
      if (!row.group) row.issues.push('请填写分团名称');
      if (!Number.isSafeInteger(row.capacity) || row.capacity < 1) row.issues.push('每团最大人数须为正整数');
      if (!row.group || row.issues.length) return [row];
      const label = nameKey(row.group);
      if (!groups.has(label)) groups.set(label, {name:row.group, capacity:row.capacity, members:[], rows:[], issue:''});
      const team = groups.get(label);
      if (team.capacity !== row.capacity) team.issue = '同一分团的每团最大人数不一致';
      team.rows.push(row);
      team.members.push(person.id);
      return [row];
    });
    groups.forEach(team => {
      if (!team.issue && team.members.length > team.capacity) team.issue = `超出 ${team.members.length - team.capacity} 人`;
      if (team.issue) team.rows.forEach(row => row.issues.push(team.issue));
    });
    const omissions = snapshot.rows.filter(person => !seen.has(person.id));
    if (omissions.length) errors.push('表格遗漏 ' + omissions.length + ' 位游客，请补齐全量名单');
    if (!rows.length) errors.push('表格暂无分团名单');
    return {errors, rows, groups:[...groups.values()], omissions};
  }

  function apply(state, voyage, spreadsheet) {
    const snapshot = roster(state, voyage);
    const checked = preview(snapshot, spreadsheet);
    if (checked.errors.length || checked.rows.some(row => row.issues.length)) throw Error('分团名单仍有待修正记录，请核对后重新上传');
    const existing = new Map(snapshot.copy.teams.filter(team => team.voyage === voyage && team.kind === 'tour').map(team => [nameKey(team.name), team]));
    const updated = new Set(checked.groups.map(team => nameKey(team.name)));
    snapshot.copy.teams = snapshot.copy.teams.filter(team => team.voyage !== voyage || team.kind !== 'tour' || updated.has(nameKey(team.name)));
    checked.groups.forEach(team => {
      const prior = existing.get(nameKey(team.name));
      M.saveTeam(snapshot.copy, {id:prior?.id || '', kind:'tour', voyage, name:team.name, place:prior?.place || '',
        capacity:team.capacity, members:team.members, basis:'Excel 分团名单'});
    });
    M.log(snapshot.copy, voyage, 'Excel 分团', `确认 ${checked.groups.length} 团、${checked.rows.length} 位游客`);
    return {state:snapshot.copy, count:checked.rows.length, groups:checked.groups.length};
  }

  root.CaesarCruiseGroupImport = {roster, grid, currentGroups, preview, apply};
})(window);
