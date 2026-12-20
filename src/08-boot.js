/* ============================================================
   SOTA · 08 · запуск
   ============================================================ */
'use strict';

(function boot() {
  App.init();

  if (!Crypto.ok) {
    document.body.innerHTML = `<div style="display:grid;place-items:center;height:100vh;padding:24px;text-align:center;font-family:system-ui">
      <div><svg viewBox="0 0 24 24" width="44" height="44" fill="none" stroke="#707579" stroke-width="1.6"
        stroke-linecap="round" style="margin:0 auto"><rect x="4.6" y="10" width="14.8" height="10.4" rx="2.4"/>
        <path d="M8.2 10V7.8a3.8 3.8 0 0 1 7.6 0V10"/></svg>
      <h2 style="margin:12px 0 6px">Нужен защищённый контекст</h2>
      <p style="color:#707579;max-width:420px">WebCrypto доступен только на https или внутри приложения.
      Откройте сайт по https либо установите APK.</p></div></div>`;
    return;
  }

  UI.themeInit();
  UI.animInit();
  UI.showAuth();

  // повторная публикация карточки при возврате в приложение
  document.addEventListener('visibilitychange', () => {
    if (!App.me) return;
    if (document.hidden) Net.presence('off');
    else { Net.presence('on'); App.publishKeycard(); }
  });

  window.addEventListener('online', () => { if (App.me) Net.presence('on'); });

  // раз в 15 с освежаем живые данные — без полной перерисовки экрана
  setInterval(() => {
    if (!App.me) return;
    if (App.route === 'net') UI.paintNet();
    else if (App.route === 'people' || App.route === 'admin') UI.paintStatus();
    UI.paintStatus();
  }, 15000);

  document.getElementById('scrim')?.addEventListener('click', () => UI.openDrawer(false));
  document.addEventListener('keydown', e => {
    // Ctrl/Cmd+K — поиск по чатам
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
      if (!App.me) return;
      e.preventDefault();
      UI.focusSearch();
      return;
    }
    if (e.key !== 'Escape') return;
    const m = document.getElementById('modal');
    if (m && m.classList.contains('on')) { closeModal(); return; }
    if (UI.drawerOpen) UI.openDrawer(false);
  });

  // системная кнопка «назад» в APK
  window.SOTA_BACK = function () {
    const m = document.getElementById('modal');
    if (m && m.classList.contains('on')) { closeModal(); return true; }
    if (UI.drawerOpen) { UI.openDrawer(false); return true; }
    if (App.me && App.route !== 'chats') { App.route = 'chats'; App.activeChat = null; UI.render(); return true; }
    return false;
  };

  const b = document.getElementById('buildinfo');
  if (b) b.textContent = window.SotaHost ? (window.SOTA_BUILD + ' · Android') : (window.SOTA_BUILD || 'web');
  console.log('%cSOTA 1.0', 'color:#25e6a5;font-weight:bold', 'хранилище:', Store.backend, '· webcrypto:', Crypto.ok);
})();
