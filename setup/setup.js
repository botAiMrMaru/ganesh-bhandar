/* Fallback setup page for the shop owner. No secrets. */
(() => {
  const SITE = 'https://botaimrmaru.github.io/ganesh-bhandar/';
  const btn = document.getElementById('copy-url');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    let ok = false;
    try { if (navigator.clipboard) { await navigator.clipboard.writeText(SITE); ok = true; } } catch (e) {}
    if (!ok) {
      const ta = document.createElement('textarea'); ta.value = SITE; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(ta);
      ta.select(); try { ok = document.execCommand('copy'); } catch (e) {} ta.remove();
    }
    const prev = btn.textContent; btn.classList.toggle('ok', ok);
    btn.textContent = ok ? 'Copied' : 'Copy did not work — long-press the address and tap Copy';
    setTimeout(() => { btn.classList.remove('ok'); btn.textContent = prev; }, ok ? 2000 : 4000);
  });
})();
