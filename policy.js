'use strict';
fetch('shop.json', { credentials: 'omit' }).then(r => r.json()).then(s => {
  document.querySelectorAll('[data-shop]').forEach(el => {
    const v = s[el.dataset.shop];
    el.textContent = (!v || /^FILL_/.test(String(v))) ? '[to be added by the shop]' : String(v);
  });
}).catch(() => {});
