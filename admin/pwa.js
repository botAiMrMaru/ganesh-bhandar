/* Register the back-office service worker and hide the PC-app download once already installed. */
'use strict';
(function () {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {});
  }
  try {
    const standalone = window.matchMedia('(display-mode: standalone)').matches
      || window.navigator.standalone === true
      || /GaneshBhandarBackOffice/.test(navigator.userAgent) || /GaneshBhandarAdminApp/.test(navigator.userAgent);
    if (standalone) {
      const wrap = document.getElementById('pcAppWrap');
      if (wrap) wrap.hidden = true;
    }
  } catch (e) {}
})();
