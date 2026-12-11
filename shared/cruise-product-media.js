(function () {
  'use strict';

  const groups = ['船舶', '行程', '销售海报'];
  const objectUrls = new Map();
  const previews = new WeakMap();

  function context(input = {}) {
    const params = new URLSearchParams(location.search);
    const id = input.id || params.get('productId') || params.get('id') || params.get('routeCode') || params.get('cruiseProduct') || '';
    const name = input.name || params.get('productName') || params.get('product') || '';
    const terms = name.trim();
    const alias = ['mediterranean-cruise','CR-MED-001'].includes(id) ? 'ideal' : id;
    return {id, name:terms, key:alias || (/^理想号地中海(?:邮轮|西线)/.test(terms) ? 'ideal' : terms || 'ideal')};
  }

  function exchange(mode, operate) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('caissaCruiseProductMedia', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', {keyPath:'id', autoIncrement:true});
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const transaction = db.transaction('files', mode);
        const operation = operate(transaction.objectStore('files'));
        transaction.oncomplete = () => { resolve(operation.result); db.close(); };
        transaction.onabort = () => { reject(transaction.error); db.close(); };
      };
    });
  }

  function all() { return exchange('readonly', store => store.getAll()); }
  function save(row) { return exchange('readwrite', store => row.id ? store.put(row) : store.add(row)); }
  function remove(id) { return exchange('readwrite', store => store.delete(id)); }

  function matches(record, product) {
    if (record.product === product.key) return true;
    if (product.name && record.productName === product.name) return true;
    return (product.key === 'ideal' || ['BJ', 'SH', 'GZ'].includes(product.id)) && record.product === 'ideal';
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function urlFor(row) {
    if (!objectUrls.has(row.id)) objectUrls.set(row.id, URL.createObjectURL(row.file));
    return objectUrls.get(row.id);
  }

  function fileLink(row) {
    const link = element('a', 'table-link', row.file.name);
    link.href = urlFor(row);
    link.target = '_blank';
    link.rel = 'noopener';
    link.download = row.file.name;
    return link;
  }

  function photoCard(row) {
    const card = element('figure', 'route-media-item');
    const image = document.createElement('img');
    image.src = urlFor(row);
    image.alt = row.file.name;
    card.append(image, element('figcaption', '', row.file.name));
    return card;
  }

  function mount(page) {
    const section = page.querySelector('[data-route-media-panel] .route-form-section, [data-legacy-cruise-media]');
    if (!section || section.querySelector('[data-cruise-product-media]')) return;
    const name = () => page.querySelector('#lineName')?.value || '';
    const product = context({name:name()});
    const host = document.createElement('div');
    host.dataset.cruiseProductMedia = '';
    host.className = 'route-media-grid route-media-grid-rich';
    host.innerHTML = [
      '<section class="route-media-panel"><div class="route-media-panel-head"><strong>图片库与海报</strong></div>',
      '<div class="route-field-grid"><label class="form-label">图片组<select class="form-control" aria-label="筛选图片组" data-cruise-image-filter></select></label>',
      '<label class="form-label">上传到图片组<input class="form-control" data-cruise-image-group value="销售海报" list="cruiseMediaGroups"></label><datalist id="cruiseMediaGroups"></datalist>',
      '<label class="form-label route-field-full">上传图片或海报<input type="file" accept="image/*" multiple data-cruise-image-upload></label></div>',
      '<div class="route-media-grid" data-cruise-image-list></div></section>',
      '<section class="route-media-panel"><div class="route-media-panel-head"><strong>行程附件</strong></div>',
      '<label class="form-label">上传行程附件<input multiple type="file" accept=".pdf,.doc,.docx" data-cruise-file-upload></label>',
      '<div class="route-file-list" data-cruise-file-list></div></section><p class="form-hint" role="status" data-cruise-media-message></p>'
    ].join('');
    section.querySelector('.route-media-grid-rich')?.remove();
    section.insertBefore(host, section.matches('[data-legacy-cruise-media]') ? section.querySelector('.route-day-list') : section.querySelector('.route-tab-actions'));
    const filter = host.querySelector('[data-cruise-image-filter]');
    const mediaMessage = host.querySelector('[data-cruise-media-message]');
    let files = [];

    function editButton(text, task) {
      const button = element('button', 'table-link', text);
      button.type = 'button';
      button.addEventListener('click', () => task().catch(reportError));
      return button;
    }

    function reportError() { mediaMessage.textContent = '浏览器暂时无法保存素材，请重试'; }

    function render() {
      const applied = filter.value;
      const groupNames = [...new Set([...groups, ...files.filter(row => row.type === 'image').map(row => row.group)])];
      filter.replaceChildren(new Option('全部图片组', ''), ...groupNames.map(group => new Option(group)));
      if (groupNames.includes(applied)) filter.value = applied;
      host.querySelector('#cruiseMediaGroups').replaceChildren(...groupNames.map(group => new Option(group)));
      const images = files.filter(row => row.type === 'image' && (!filter.value || row.group === filter.value));
      host.querySelector('[data-cruise-image-list]').replaceChildren(...images.map(row => {
        const card = photoCard(row);
        const actions = element('div', 'route-media-actions');
        actions.append(element('span', 'text-muted', row.group));
        actions.append(editButton(row.cover ? '主海报' : '设为主海报', async () => {
          for (const file of files.filter(file => file.type === 'image' && (file.id === row.id || file.cover))) {
            await save({...file, cover:file.id === row.id});
          }
          await refresh();
        }), editButton('删除', async () => { await remove(row.id); await refresh(); }));
        card.append(actions);
        return card;
      }));
      const docFiles = files.filter(row => row.type === 'file');
      host.querySelector('[data-cruise-file-list]').replaceChildren(...docFiles.map(row => {
        const item = element('div', 'route-file-item');
        item.append(fileLink(row), editButton('删除', async () => { await remove(row.id); await refresh(); }));
        return item;
      }));
    }

    async function refresh() {
      files = (await all()).filter(row => matches(row, product));
      render();
    }

    async function addFiles(selected, type, group = '') {
      if (!selected.length) return;
      for (const [i, file] of Array.from(selected).entries()) {
        await save({file, type, group, product:product.key, productName:name(),
          cover:type === 'image' && i === 0 && !files.some(row => row.type === 'image' && row.cover)});
      }
      await refresh();
      mediaMessage.textContent = '已添加 ' + selected.length + ' 项素材';
    }

    filter.addEventListener('change', render);
    host.addEventListener('change', async event => {
      const field = event.target;
      if (!field.matches('[data-cruise-image-upload], [data-cruise-file-upload]')) return;
      const image = field.matches('[data-cruise-image-upload]');
      const selected = Array.from(field.files);
      field.value = '';
      try { await addFiles(selected, image ? 'image' : 'file', image ? host.querySelector('[data-cruise-image-group]').value.trim() || '销售海报' : ''); }
      catch (error) { reportError(); }
    });
    refresh().catch(reportError);
    return {addItinerary(file) {
      return refresh().then(() => {
        if (!files.some(row => row.type === 'file' && row.file.name === file.name && row.file.size === file.size)) return addFiles([file], 'file');
      });
    }};
  }

  async function renderPublished(host, input) {
    if (!host) return;
    const product = context(input);
    const identity = product.key+'|'+product.name;
    if (previews.get(host)?.identity === identity) return;
    const preview = {identity};
    previews.set(host, preview);
    host.hidden = true;
    host.replaceChildren();
    try {
      const records = await all();
      if (previews.get(host) !== preview) return;
      const matching = records.filter(row => row.product === product.key || (product.name && row.productName === product.name));
      const files = matching.length ? matching : records.filter(row => matches(row, product));
      const cover = files.find(row => row.cover) || files.find(row => row.type === 'image');
      const docs = files.filter(row => row.type === 'file');
      if (!cover && !docs.length) return;
      const section = element('section', 'cruise-product-media-preview');
      if (cover && input.imageTarget) {
        input.imageTarget.src = urlFor(cover);
        input.imageTarget.alt = '产品海报';
      } else if (cover) {
        const img = document.createElement('img');
        img.src = urlFor(cover);
        img.alt = '产品海报';
        img.style.cssText = 'width:min(100%, 420px);max-height:260px;object-fit:cover;border-radius:8px';
        section.append(img);
      }
      if (docs.length) {
        section.append(element('h3', '', '行程附件'));
        const list = document.createElement('ul');
        docs.forEach(row => { const li = document.createElement('li'); li.append(fileLink(row)); list.append(li); });
        section.append(list);
      }
      host.replaceChildren(section);
      host.hidden = !section.childElementCount;
    } catch (error) { if (previews.get(host) === preview) previews.delete(host); }
  }

  function clearPublished(host) {
    if (!host) return;
    previews.delete(host);
    host.hidden = true;
    host.replaceChildren();
  }

  window.addEventListener('pagehide', event => {
    if (!event.persisted) objectUrls.forEach(url => URL.revokeObjectURL(url));
  });
  window.CaesarCruiseProductMedia = {mount, renderPublished, clearPublished};
})();
