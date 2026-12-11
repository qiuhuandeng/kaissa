(function () {
  'use strict';

  const resources = window.CaesarCruiseResources;
  const purchase = window.CaesarCruisePurchase;
  const inventory = window.CaesarCruiseInventory;
  if (!resources || !purchase || !inventory) return;
  const escape = resources.escape;

  function mount(page) {
    if (page.cruiseProductSource) return page.cruiseProductSource;
    const form = page.querySelector('[data-route-basic-extra] .route-field-grid') ||
      page.querySelector('[data-route-panel] .route-field-grid');
    const lineGrid = page.querySelector('#lineBasicSection .route-field-grid');
    if (!form || !lineGrid) return;
    const params = new URLSearchParams(location.search);
    const key = 'caissa.cruise.product-source.' + (params.get('productId') || params.get('id') || params.get('productName') || params.get('routeCode') || 'ideal');

    if (!page.querySelector('#departCity')) form.insertAdjacentHTML('beforeend',
      '<label class="form-group"><span class="form-label">出发地</span><input id="departCity" class="form-control" value="北京"></label>');
    form.insertAdjacentHTML('beforeend', [
      '<label class="form-group"><span class="form-label">目的地</span><input id="cruiseDestination" class="form-control" value="西地中海"></label>',
      '<label class="form-group"><span class="form-label">采购合同（选填）</span><select id="cruisePurchaseContract" class="form-control"></select></label>',
      '<div class="form-group route-field-full" data-cruise-product-source hidden></div>'
    ].join(''));
    lineGrid.insertAdjacentHTML('afterbegin',
      '<div class="form-group route-field-full" data-cruise-common-endpoints><span class="form-label">产品统一出发地 / 目的地</span><output></output></div>');

    const departure = page.querySelector('#departCity');
    const destination = page.querySelector('#cruiseDestination');
    const output = page.querySelector('[data-cruise-common-endpoints] output');
    const select = page.querySelector('#cruisePurchaseContract');
    const details = page.querySelector('[data-cruise-product-source]');
    const cabinSection = page.querySelector('#lineTrafficSection');
    const cabinEditor = cabinSection?.querySelector('.table-wrap');
    const addCabin = cabinSection?.querySelector('[data-add-row="#cabinMatrix"]');
    const hint = document.createElement('p');
    hint.className = 'form-hint';
    hint.textContent = '舱型与间数随关联采购合同的航次展示。';
    hint.hidden = true;
    cabinSection?.append(hint);

    function setDeparture(value) {
      if (!value) return;
      if (departure.tagName === 'SELECT' && !Array.from(departure.options).some(option => option.value === value)) departure.add(new Option(value));
      departure.value = value;
    }

    let restored = {};
    try { restored = JSON.parse(sessionStorage.getItem(key) || '{}'); } catch (error) {}
    let departureSet = restored.departureSet || false;
    let destinationSet = restored.destinationSet || false;
    setDeparture(restored.departure);
    if (restored.destination) destination.value = restored.destination;
    function showEndpoints() {
      output.textContent = [departure.value, destination.value].filter(Boolean).join(' / ');
    }

    function renderContracts() {
      const selected = select.value || restored.contract || params.get('contractId') || '';
      const contracts = purchase.read().contracts.filter(row => !purchase.activeContract(row)?.archivedAgency);
      select.replaceChildren(new Option('暂不关联', ''), ...contracts.map(row => new Option(row.id + ' · ' + row.title + ' · ' + row.status, row.id)));
      if (contracts.some(row => row.id === selected)) select.value = selected;
    }

    function renderVoyages() {
      const contractId = select.value;
      const linked = Boolean(contractId);
      function show(node, visible) {
        if (!node) return;
        node.hidden = !visible;
        node.style.display = visible ? '' : 'none';
      }
      show(cabinEditor, !linked);
      if (cabinEditor) cabinEditor.inert = linked;
      show(addCabin, !linked);
      show(hint, linked);
      show(details, linked);
      if (!linked) return;
      const state = inventory.read();
      const receiptIds = new Set(purchase.read().receipts.filter(row => row.contractId === contractId && row.status === '已入库').map(row => row.id));
      const voyageIds = new Set(state.stocks.filter(row => row.receipts?.some(id => receiptIds.has(id))).map(row => row.voyage));
      const voyages = state.voyages.filter(row => row.contractId === contractId || voyageIds.has(row.id));
      const rows = voyages.map(voyage => {
        const ship = resources.ships.find(item => item.id === voyage.ship);
        const cabins = state.stocks.filter(row => row.voyage === voyage.id && !row.inactive && row.total > 0);
        const roomNames = cabins.map(row => {
          const cabin = ship?.cabins.find(item => item.code === row.code);
          return [cabin?.category, row.code, row.total + '间'].filter(Boolean).join(' ');
        });
        const detail = '../cruise/procurement-orders.html?id=' + encodeURIComponent(voyage.id);
        return '<tr><td><a class="table-link" href="' + detail + '">' + escape(voyage.id) + '</a></td>' +
          '<td>' + escape(voyage.date) + ' 至 ' + escape(voyage.back) + '</td><td>' + escape(roomNames.join(' / ') || '待维护') + '</td></tr>';
      });
      details.innerHTML = '<strong>合同关联航次与舱房</strong>' + (rows.length ?
        '<div class="table-wrap"><table><thead><tr><th>航次</th><th>出发 / 返航</th><th>舱型及总间数</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>' :
        '<p class="form-hint">该合同暂无关联航次。<a class="table-link" href="../cruise/procurement-orders.html">查看航次管理</a></p>');
    }

    function save() {
      try { sessionStorage.setItem(key, JSON.stringify({departure:departure.value, destination:destination.value, departureSet, destinationSet, contract:select.value})); }
      catch (error) {}
    }

    function apply(data) {
      const canonical = value => String(value).normalize('NFKC').replace(/\s/g, '');
      const differentDeparture = data.departure && departureSet && canonical(data.departure) !== canonical(departure.value);
      const differentDestination = data.destination && destinationSet && canonical(data.destination) !== canonical(destination.value);
      if (differentDeparture || differentDestination) {
        window.caesarUI?.toast('文件中的出发地或目的地与本产品不一致。请核对产品基础信息，或为不同出发地、目的地另建产品。');
        return false;
      }
      if (data.departure) { setDeparture(data.departure); departureSet = true; }
      if (data.destination) { destination.value = data.destination; destinationSet = true; }
      showEndpoints();
      return true;
    }

    departure.addEventListener('change', () => { departureSet = true; showEndpoints(); });
    destination.addEventListener('input', () => { destinationSet = true; showEndpoints(); });
    select.addEventListener('change', renderVoyages);
    renderContracts();
    renderVoyages();
    showEndpoints();
    page.cruiseProductSource = {apply, save};
    return page.cruiseProductSource;
  }

  window.CaesarCruiseProductSource = {mount};
})();
