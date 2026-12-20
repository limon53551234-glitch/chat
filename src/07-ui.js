/* ============================================================
   SOTA · 07 · интерфейс в стиле Telegram
   Иконки — SVG (без эмодзи). Анимации настраиваются:
   полные / умеренные / выключены (+ prefers-reduced-motion)
   ============================================================ */
'use strict';

/* ---------------- иконки ---------------- */
const ICON = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m16.4 16.4 4 4"/>',
  pencil: '<path d="M4 20h4L18.2 9.8a2.6 2.6 0 0 0-3.6-3.6L4 16.4V20Z"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  dots: '<circle cx="12" cy="5.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="18.5" r="1.7" fill="currentColor" stroke="none"/>',
  chat: '<path d="M20.5 11.6a8.2 8.2 0 0 1-11.9 7.3L4 20l1.1-4.5a8.2 8.2 0 1 1 15.4-3.9Z"/>',
  hex: '<path d="M12 3 20 7.3v9.4L12 21l-8-4.3V7.3z"/>',
  team: '<path d="M12 3 20 7.3v9.4L12 21l-8-4.3V7.3z"/><circle cx="12" cy="12" r="2.6"/>',
  people: '<circle cx="9.2" cy="8.2" r="3.2"/><path d="M3.4 20c0-3.4 2.6-5.6 5.8-5.6s5.8 2.2 5.8 5.6"/><path d="M16.4 5.4a3.2 3.2 0 0 1 0 5.9"/><path d="M17.8 14.9c1.8.8 2.8 2.6 2.8 5.1"/>',
  user: '<circle cx="12" cy="8.2" r="3.4"/><path d="M5 20c0-3.6 3.1-6 7-6s7 2.4 7 6"/>',
  shield: '<path d="M12 3.2 19 6v6c0 4.2-2.9 7.6-7 8.9C7.9 19.6 5 16.2 5 12V6z"/><path d="m9.2 12.1 2.2 2.2 4.4-4.4"/>',
  net: '<path d="M12 20.5v-5"/><path d="M8.4 17.2a5.2 5.2 0 0 1 7.2 0"/><path d="M5.4 13.9a9.4 9.4 0 0 1 13.2 0"/><circle cx="12" cy="20.6" r="1.1" fill="currentColor" stroke="none"/>',
  rules: '<path d="M7 3.2h7l4 4v13.6H7z"/><path d="M14 3.2v4h4"/><path d="M10 12h6M10 15.8h6"/>',
  moon: '<path d="M20 14.6A8.6 8.6 0 0 1 9.4 4 8.6 8.6 0 1 0 20 14.6Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.4v2.2M12 19.4v2.2M2.4 12h2.2M19.4 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/>',
  logout: '<path d="M15 4.2h2.8a2 2 0 0 1 2 2v11.6a2 2 0 0 1-2 2H15"/><path d="m10 8-4 4 4 4"/><path d="M6 12h9"/>',
  check: '<path d="m5 12.8 4.2 4.2L19 7.2"/>',
  doublecheck: '<path d="m2 12.8 4.2 4.2L14 7.2"/><path d="m10 12.8 4.2 4.2L22 7.2"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.4 2"/>',
  star: '<path d="m12 3.6 2.7 5.5 6 .9-4.4 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.3 10l6-.9z"/>',
  diamond: '<path d="M12 3.4 20.6 12 12 20.6 3.4 12z"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4.8h11.2l-1.9 3.8 1.9 3.8H6"/>',
  sparkle: '<path d="M12 3.4 13.8 9l5.6 1.7-5.6 1.7L12 18l-1.8-5.6L4.6 10.7 10.2 9z"/>',
  camera: '<path d="M3.8 8.4h3.4l1.6-2.2h6.4l1.6 2.2h3.4v11H3.8z"/><circle cx="12" cy="13.6" r="3.3"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M5.2 15.2V5.2h10"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="4.6" y="10" width="14.8" height="10.4" rx="2.4"/><path d="M8.2 10V7.8a3.8 3.8 0 0 1 7.6 0V10"/>',
  chevron: '<path d="m9.5 5.5 7 6.5-7 6.5"/>',
  chevrondown: '<path d="m5.5 9.5 6.5 7 6.5-7"/>',
  bolt: '<path d="M13.4 2.6 5.8 14h5.1l-1.1 7.4L17.8 10h-5.1z"/>',
  key: '<circle cx="8" cy="12" r="3.4"/><path d="M11.4 12H21"/><path d="M17.2 12v3.2M20.2 12v2.4"/>',
  folder: '<path d="M3.8 7h6.4l2 2h8v10.2H3.8z"/>',
  upload: '<path d="M12 16.4V5.6"/><path d="m7.4 10.2 4.6-4.6 4.6 4.6"/><path d="M5 19.4h14"/>',
  download: '<path d="M12 4.6v10.8"/><path d="m7.4 11 4.6 4.6L16.6 11"/><path d="M5 19.4h14"/>',
  info: '<circle cx="12" cy="12" r="8.8"/><path d="M12 11.2v5"/><path d="M12 8.2h.01"/>',
  attach: '<path d="M20 11.4 12.7 18.7a4.6 4.6 0 0 1-6.5-6.5l7.9-7.9a3.1 3.1 0 0 1 4.4 4.4l-7.8 7.8a1.6 1.6 0 0 1-2.2-2.2l7.1-7.1"/>',
  send: '<path d="M3.6 20.4 21 12 3.6 3.6l.1 6.8L15 12 3.7 13.6z"/>',
  block: '<circle cx="12" cy="12" r="8.6"/><path d="m6.2 6.2 11.6 11.6"/>',
  minus: '<path d="M5 12h14"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.8 5.8l2.8 2.8M15.4 15.4l2.8 2.8M18.2 5.8l-2.8 2.8M8.6 15.4l-2.8 2.8"/>',
  wand: '<path d="M4 20 15.2 8.8"/><path d="m17.5 6.5 1.2-1.2"/><path d="M9.6 4.2 10 2.6M18.6 9.4l1.6-.4M14.6 3.4l1.2 1.2"/>',
  text: '<path d="M5 6h14M5 12h9M5 18h12"/>'
};
const FILLED = new Set(['send', 'star', 'bolt', 'diamond', 'sparkle', 'info', 'spark']);
function icon(name, size = 22) {
  const filled = FILLED.has(name);
  return `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}"
    fill="${filled ? 'currentColor' : 'none'}" stroke="${filled ? 'none' : 'currentColor'}"
    stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[name] || ''}</svg>`;
}

/* ---------------- палитра аватаров ---------------- */
const AV_COLORS = ['#e17076', '#eda86b', '#a695e7', '#7bc862', '#6ec9cb', '#65aadd', '#ee7aae', '#5ca6d6'];
function colorFor(seed) {
  let h = 0;
  for (let i = 0; i < String(seed || '').length; i++) h = (h * 31 + String(seed).charCodeAt(i)) | 0;
  return AV_COLORS[Math.abs(h) % AV_COLORS.length];
}

const FRAMES = [
  { id: 'none', name: 'Без рамки' }, { id: 'ring', name: 'Синяя' }, { id: 'gold', name: 'Золото' },
  { id: 'flame', name: 'Пламя' }, { id: 'ice', name: 'Лёд' }, { id: 'violet', name: 'Ультра' },
  { id: 'hex', name: 'Сота' }, { id: 'matrix', name: 'Пунктир' }
];
const BADGES = {
  founder: { n: 'Основатель', c: '#e0a90b', i: 'hex' },
  verified: { n: 'Верифицирован', c: '#3390ec', i: 'check' },
  star: { n: 'Звезда', c: '#e0a90b', i: 'star' },
  vip: { n: 'VIP', c: '#8f6bff', i: 'diamond' },
  mod: { n: 'Модератор', c: '#b26a00', i: 'flag' },
  pioneer: { n: 'Первопроходец', c: '#ee7aae', i: 'sparkle' }
};
const ANIM_MODES = [
  ['full', 'Полные', 'Плавные переходы, появление сообщений, анимация меню'],
  ['soft', 'Умеренные', 'Всё быстро и почти незаметно'],
  ['off', 'Выключены', 'Мгновенные переключения, без движения']
];

const UI = {
  q: '',
  authTab: 'login',
  drawerOpen: false,
  adminTab: 'users',
  admQ: '',
  rulesDraft: null,
  editDraft: null,
  _curChat: null,
  _seen: new Set(),
  _draftT: {},
  _incT: null,

  /* ================= настройки анимации ================= */
  animInit() {
    const pref = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    App.DB.settings = App.DB.settings || {};
    const m = App.DB.settings.anim || (pref ? 'soft' : 'full');
    App.DB.settings.anim = m;
    document.documentElement.dataset.anim = m;
  },
  animMode() { return document.documentElement.dataset.anim || 'full'; },
  setAnim(mode) {
    App.DB.settings.anim = mode;
    document.documentElement.dataset.anim = mode;
    App.save();
  },
  animLabel() {
    const m = ANIM_MODES.find(x => x[0] === UI.animMode());
    return m ? m[1] : 'Полные';
  },
  animModal() {
    modal('Анимации', `<div class="msg-menu">
      ${ANIM_MODES.map(([id, name, desc]) => `
        <div class="row" data-anim="${id}" style="min-height:56px">
          <div class="ic"><span class="rad${UI.animMode() === id ? ' on' : ''}"></span></div>
          <div class="grow"><div class="t">${name}</div><div class="s">${desc}</div></div>
        </div>`).join('')}
      </div>`, [{ label: 'Готово', cls: 'soft', fn: closeModal }], box => {
      box.querySelectorAll('[data-anim]').forEach(r => r.onclick = () => {
        UI.setAnim(r.dataset.anim);
        closeModal();
        UI.animModal();
        toast('Анимации: ' + UI.animLabel().toLowerCase());
      });
    });
  },

  /* ================= тема ================= */
  themeInit() {
    const t = (App.DB.settings && App.DB.settings.theme) || 'light';
    document.documentElement.dataset.theme = t;
  },
  toggleTheme() {
    const cur = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = cur;
    App.DB.settings.theme = cur;
    App.save();
    UI.render();
  },

  /* ================= аватары ================= */
  avHTML(u = {}, size = 46, extra = '') {
    const frame = u.frame && u.frame !== 'none' ? `fr-${u.frame}` : '';
    const nm = (u.name || u.uid || '?').trim();
    const ini = nm.split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
    const bg = colorFor(u.uid || nm);
    const img = u.avatar
      ? `<img src="${esc(u.avatar)}" alt="">`
      : `<div class="ini" style="--av-bg:${bg};font-size:${Math.round(size * 0.4)}px">${esc(ini)}</div>`;
    const b = (u.badges || [])[0];
    const bd = b && BADGES[b]
      ? `<span class="bdg" title="${esc(BADGES[b].n)}" style="color:${BADGES[b].c}">${icon(BADGES[b].i, 14)}</span>` : '';
    return `<div class="av ${frame} ${extra}" style="width:${size}px;height:${size}px">${img}${bd}</div>`;
  },
  nameOf(uid) {
    if (uid === 'sys') return 'Система';
    if (uid === BOT.uid) return BOT.name;
    const a = App.DB.accounts[uid]; if (a) return a.name;
    const c = App.me && App.me.contacts[uid]; if (c) return c.name;
    const d = App.me && App.me.dir[uid]; if (d) return d.name || uid;
    return uid;
  },
  userOf(uid) {
    if (uid === BOT.uid) return { uid, name: BOT.name, frame: 'hex' };
    return App.DB.accounts[uid] || (App.me && App.me.contacts[uid]) || { uid, name: uid };
  },
  badgeChips(list) {
    return (list || []).map(b => BADGES[b]
      ? `<span class="tag" style="background:${BADGES[b].c}18;color:${BADGES[b].c}">${icon(BADGES[b].i, 12)}<span>${esc(BADGES[b].n)}</span></span>`
      : '').join('');
  },

  /* ================= вход ================= */
  showAuth() {
    $('#app').classList.remove('on');
    $('#auth').classList.remove('hide');
    UI.renderAuth();
  },
  renderAuth() {
    const accs = App.accList();
    const isReg = UI.authTab === 'reg' || (UI.authTab !== 'login' && !accs.length);
    $('#auth').innerHTML = `<div class="authcard">
      <div class="auth-brand">
        <svg viewBox="0 0 100 100" width="64" height="64" fill="none">
          <path d="M50 5 89 27.5v45L50 95 11 72.5v-45z" stroke="#3390ec" stroke-width="5.5"/>
          <path d="M50 30.5 69.5 41.5v21L50 73.5 30.5 62.5v-21z" fill="#3390ec"/>
        </svg>
        <h1>SOTA</h1>
      </div>
      <p class="auth-sub">Зашифрованный мессенджер без серверов</p>
      <div class="seg">
        <button class="${!isReg ? 'on' : ''}" data-act="authtab:login">Вход</button>
        <button class="${isReg ? 'on' : ''}" data-act="authtab:reg">Регистрация</button>
      </div>
      ${isReg ? UI._regForm() : UI._loginForm(accs)}
      <div class="err" id="autherr"></div>
      <p class="hint">Пароль восстановить нельзя — сохраните копию в профиле.
      ${Store.backend === 'local' ? '' : '<br>Хранилище браузера недоступно: локальный кэш живёт до перезагрузки.'}
      <br>В предпросмотре внутри чата сеть отключена — реле подключатся в APK, EXE и на сайте.</p>
    </div>`;
  },
  _loginForm(accs) {
    // вход работает и без локальных аккаунтов: запись тянется с реле по ID
    const last = (App.DB.settings && App.DB.settings.lastUid) || (accs[0] && accs[0].uid) || '';
    return `<div class="field"><label>ID аккаунта</label>
        <input class="inp mono" id="lg-uid" placeholder="SOTA:AB12CD34EF56GH78" value="${esc(last)}" autocomplete="username" spellcheck="false">
        <div class="hint" style="margin:6px 0 0">Аккаунт хранится на реле в зашифрованном виде — можно войти с любого устройства, зная ID и пароль.</div>
      </div>
      <div class="field"><label>Пароль</label><input class="inp" id="lg-pass" type="password" placeholder="Пароль" autocomplete="current-password"></div>
      <button class="btn wide" data-act="dologin" id="lg-btn">Войти</button>
      ${accs.length ? `<div class="chips">${accs.map(a => `<button class="chip" data-act="filluid:${a.uid}">${esc(a.name)} · ${a.uid.slice(0, 6)}</button>`).join('')}</div>` : ''}`;
  },
  _regForm() {
    return `<div class="field"><label>Имя</label><input class="inp" id="rg-name" placeholder="Как вас зовут" maxlength="28"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div class="field"><label>Возраст</label><input class="inp" id="rg-age" placeholder="18" inputmode="numeric" maxlength="3"></div>
        <div class="field"><label>Пароль</label><input class="inp" id="rg-pass" type="password" placeholder="мин. 6 символов"></div>
      </div>
      <button class="btn wide" data-act="doreg">Создать аккаунт</button>`;
  },

  /* ================= каркас ================= */
  showApp() {
    $('#auth').classList.add('hide');
    $('#app').classList.add('on');
    const ok = ['chats', 'chat', 'teams', 'people', 'profile', 'edit', 'admin', 'net', 'about'];
    if (!ok.includes(App.route)) App.route = 'chats';
    UI.render();
  },

  render() {
    if (!App.me) return;
    const app = $('#app');
    if (!app) return;
    app.dataset.view = App.route === 'chats' ? 'list' : 'chat';
    UI.paintLeft();
    UI.paintMain();
    UI.paintDrawer();
    UI.paintStatus();
  },

  lastTs(chatId) {
    const m = (App.me && App.me.msgs[chatId]) || [];
    return m.length ? m[m.length - 1].ts : 0;
  },

  /* ---------- левая панель ---------- */
  paintLeft(force) {
    const left = $('#left');
    if (!left) return;
    if (force || !left.dataset.built) {
      left.innerHTML = `
        <div class="left-head">
          <button class="icon-btn" data-act="drawer" title="Меню (Ctrl+K — поиск)">${icon('menu')}</button>
          <label class="search">${icon('search', 18)}
            <input id="q" placeholder="Поиск" autocomplete="off" spellcheck="false">
            <button class="clear hide" id="qclear" data-act="clearsearch" title="Очистить">${icon('close', 14)}</button>
          </label>
          <button class="netdot" data-act="nav:net" id="netDot" title="Состояние сети">
            <span class="dot off" id="netBulb"></span><b id="netNum">0/0</b>
          </button>
        </div>
        <div class="chatlist" id="chatlist"></div>
        <button class="fab" data-act="newchat" title="Новый чат">${icon('pencil', 24)}</button>`;
      left.dataset.built = '1';
      const q = $('#q', left);
      q.value = UI.q;
      q.oninput = () => { UI.q = q.value; UI.paintChatList(); };
      q.onkeydown = e => { if (e.key === 'Escape') { q.value = ''; UI.q = ''; UI.paintChatList(); q.blur(); } };
    }
    UI.paintChatList();
  },

  paintChatList() {
    const box = $('#chatlist');
    if (!box || !App.me) return;
    const q = UI.q.trim().toLowerCase();
    $('#qclear')?.classList.toggle('hide', !q);

    let chats = Object.values(App.me.chats).sort((a, b) => UI.lastTs(b.id) - UI.lastTs(a.id));
    if (q) {
      chats = chats.filter(c => {
        const last = (App.me.msgs[c.id] || []).slice(-1)[0];
        const draft = App.getDraft(c.id);
        return (c.name || '').toLowerCase().includes(q)
          || (last && last.text.toLowerCase().includes(q))
          || (draft && draft.toLowerCase().includes(q));
      });
    }

    const firstPaint = !UI._listPainted;
    const rows = chats.map(c => {
      const msgs = App.me.msgs[c.id] || [];
      const last = msgs[msgs.length - 1];
      const peer = c.type === 'dm' ? UI.userOf(c.peerUid) : c;
      const on = c.type === 'dm' && App.isOnline(c.peerUid);
      const direct = c.type === 'dm' ? P2P.stateOf(c.peerUid) : 'relay';
      const draft = App.getDraft(c.id);
      const unread = App.unreadCount(c.id);
      const preview = draft
        ? `<span style="color:var(--accent)">Черновик:</span> ${esc(draft.slice(0, 70))}`
        : last
          ? esc((last.kind === 'sys' ? '' : (last.from === App.me.uid ? 'Вы: ' : (c.type !== 'dm' ? UI.nameOf(last.from) + ': ' : '')) + last.text).slice(0, 80))
          : '<span style="color:var(--sub2)">нет сообщений</span>';
      return `<div class="chatrow ${App.activeChat === c.id && App.route === 'chat' ? 'on' : ''} ${unread ? 'has-unread' : ''}" data-act="open:${c.id}">
        ${UI.avHTML(peer, 47)}
        <div class="grow">
          <div class="name">${esc(c.name)}${on ? ' <span class="dot"></span>' : ''}${c.type === 'channel' ? ' <span class="tag">канал</span>' : ''}</div>
          <div class="sub">${preview}</div>
        </div>
        <div class="tail">
          <div class="time">${last ? fmtDate(last.ts) : ''}</div>
          ${unread ? `<span class="unread">${unread > 99 ? '99+' : unread}</span>`
          : direct === 'open' ? `<span style="color:var(--accent)">${icon('bolt', 13)}</span>` : ''}
        </div>
      </div>`;
    }).join('');

    // контакты в результатах поиска
    let contactRows = '';
    if (q) {
      const found = Object.values(App.me.contacts)
        .filter(c => (c.name || '').toLowerCase().includes(q) && !App.me.chats[App.dmIdFor(c.uid)])
        .slice(0, 6);
      if (found.length) {
        contactRows = `<div class="sect" style="padding:8px 10px 2px">Контакты</div>` + found.map(c => `
          <div class="chatrow" data-act="opencontact:${c.uid}">
            ${UI.avHTML(c, 42)}
            <div class="grow"><div class="name">${esc(c.name)}</div>
              <div class="sub">${App.isOnline(c.uid) ? 'в сети' : 'не в сети'} · начать чат</div></div>
            <div class="tail"><span class="tag a">чат</span></div>
          </div>`).join('');
      }
    }

    if (!chats.length && !contactRows) {
      box.innerHTML = `<div class="list-empty">${q ? 'Ничего не найдено' : 'Пока нет чатов.<br>Меню → «Люди» → добавьте друга по ID.'}</div>`;
    } else {
      box.innerHTML = `<div class="${firstPaint ? 'rows-stagger' : ''}">${rows}${contactRows}</div>`;
    }
    UI._listPainted = true;
  },

  paintDrawer() {
    const d = $('#drawer');
    if (!d || !App.me) return;
    const items = [
      ['chats', 'Чаты', 'chat'],
      ['teams', 'Команды', 'team'],
      ['people', 'Люди', 'people'],
      ['profile', 'Профиль', 'user'],
      ['net', 'Сеть', 'net'],
      ['about', 'Правила', 'rules']
    ];
    if (App.isAdmin()) items.splice(4, 0, ['admin', 'Админ-панель', 'shield']);
    const dark = document.documentElement.dataset.theme === 'dark';
    const total = App.unreadTotal();
    d.innerHTML = `
      <div class="drawer-top">
        <div class="drawer-me">
          ${UI.avHTML(App.me, 54)}
          <div style="min-width:0">
            <div class="nm">${esc(App.me.name)}</div>
            <div class="id">${ROLES[App.me.role] || ''} · <span class="mono">${esc(App.me.uid)}</span></div>
          </div>
        </div>
      </div>
      <div class="drawer-menu">
        ${items.map(([r, n, i]) => `<button class="ditem ${App.route === r || (App.route === 'chat' && r === 'chats') || (App.route === 'edit' && r === 'profile') ? 'on' : ''}" data-act="nav:${r}">
          ${icon(i, 21)}<span>${n}</span>${r === 'chats' && total ? `<span class="unread" style="margin-left:auto">${total}</span>` : ''}${r === 'net' ? `<span class="cnt" id="netCount">${Net.status().up}/${Net.status().total}</span>` : ''}</button>`).join('')}
        <button class="ditem" data-act="theme">${icon(dark ? 'sun' : 'moon', 21)}<span>${dark ? 'Светлая тема' : 'Тёмная тема'}</span></button>
        <button class="ditem" data-act="animsettings">${icon('wand', 21)}<span>Анимации</span><span class="cnt">${UI.animLabel()}</span></button>
      </div>
      <div class="drawer-foot">
        <button class="ditem" data-act="logout">${icon('logout', 21)}<span>Выйти</span></button>
      </div>`;
  },

  paintStatus() {
    const num = $('#netNum'), bulb = $('#netBulb'), c = $('#netCount');
    if (!Net.brokers) return;
    const s = Net.status();
    if (num) num.textContent = s.up + '/' + s.total;
    if (bulb) { bulb.classList.toggle('off', s.up === 0); }
    if (c) c.textContent = s.up + '/' + s.total;
    const title = App.me ? (App.unreadTotal() ? `(${App.unreadTotal()}) SOTA` : 'SOTA') : 'SOTA';
    if (document.title !== title) document.title = title;
  },
  paintNav() { UI.paintLeft(); UI.paintDrawer(); UI.paintStatus(); },

  /** пришло входящее в неактивный чат */
  onIncoming(chatId) {
    clearTimeout(UI._incT);
    UI._incT = setTimeout(() => UI.paintNav(), 120);
  },

  openDrawer(on) {
    UI.drawerOpen = on;
    $('#drawer')?.classList.toggle('on', on);
    $('#scrim')?.classList.toggle('on', on);
  },

  /* ---------- правая область ---------- */
  paintMain() {
    const main = $('#main');
    if (!main || !App.me) return;
    if (App.route === 'chat') {
      const changed = UI._paintedRoute !== 'chat:' + App.activeChat;
      UI._paintedRoute = 'chat:' + App.activeChat;
      main.innerHTML = UI.screenChat();
      if (changed) UI._animateIn(main);
      UI.bindChat();
      return;
    }
    const map = {
      chats: ['Чаты', UI.screenWelcome],
      teams: ['Команды', UI.screenTeams],
      people: ['Люди', UI.screenPeople],
      profile: ['Профиль', UI.screenProfile],
      edit: ['Изменить профиль', UI.screenEditProfile],
      admin: ['Админ-панель', UI.screenAdmin],
      net: ['Сеть и реле', UI.screenNet],
      about: ['Правила', UI.screenAbout]
    };
    const [title, fn] = map[App.route] || map.chats;
    main.innerHTML = UI.shell(title, fn());
    // вход анимируем только когда действительно сменился экран,
    // а не при обновлении данных (иначе экран «моргает»)
    const changed = UI._paintedRoute !== App.route;
    UI._paintedRoute = App.route;
    if (changed) UI._animateIn(main);
    if (App.route === 'admin') UI.bindAdmin();
  },

  shell(title, bodyHTML) {
    return `<div class="screen">
      <div class="screen-head">
        <button class="icon-btn only-mobile" data-act="nav:chats">${icon('back')}</button>
        <div class="t">${esc(title)}</div>
        <button class="icon-btn" data-act="drawer" title="Меню">${icon('menu')}</button>
      </div>
      <div class="screen-body">${bodyHTML}</div>
    </div>`;
  },

  /* ================= чат ================= */
  screenChat() {
    const chat = App.me.chats[App.activeChat];
    if (!chat) return UI.shell('Чат', '<div class="empty">Чат не найден</div>');
    const peer = chat.type === 'dm' ? UI.userOf(chat.peerUid) : chat;
    const canWrite = App.canWrite(chat.id) && !App.isTimedOut();
    const draft = App.getDraft(chat.id);
    return `<div class="mhead">
      <button class="icon-btn only-mobile" data-act="nav:chats">${icon('back')}</button>
      ${UI.avHTML(peer, 40)}
      <div class="grow"><div class="t">${esc(chat.name)}</div><div class="s" id="chatSub">${UI.chatSub(chat)}</div></div>
      <button class="icon-btn" data-act="chatinfo:${chat.id}" title="Информация">${icon('dots')}</button>
    </div>
    <div class="mbody" id="mbody"><div class="msgs" id="msgs"></div></div>
    <button class="jump hide" id="jump" data-act="jump" title="Вниз">${icon('chevrondown', 22)}</button>
    ${App.isTimedOut() ? '<div class="notice">Действует таймаут: чтение разрешено, отправка нет</div>' : ''}
    <div class="composer">
      <div class="box">
        <button class="inner-btn" data-act="soon" title="Вложения">${icon('attach', 20)}</button>
        <textarea id="inp" rows="1" placeholder="${canWrite ? 'Сообщение' : 'Нет права писать'}"
          ${canWrite ? '' : 'disabled'}>${esc(draft)}</textarea>
      </div>
      <button class="send" data-act="send" ${canWrite ? '' : 'disabled'} title="Отправить">${icon('send', 21)}</button>
    </div>`;
  },
  chatSub(chat) {
    if (chat.type === 'dm') {
      const on = App.isOnline(chat.peerUid);
      const direct = P2P.stateOf(chat.peerUid) === 'open';
      return `${on ? 'в сети' : 'не в сети'}${direct ? ' · прямой туннель' : ' · через реле'}`;
    }
    const n = Object.keys(chat.members).length;
    return `${chat.type === 'channel' ? 'канал' : 'группа'} · ${n} участников`;
  },
  bindChat() {
    const ta = $('#inp');
    const body = $('#mbody');
    const chatId = App.activeChat;

    if (ta) {
      if (!ta.dataset.ready) {
        ta.dataset.ready = '1';
        ta.addEventListener('input', () => {
          ta.style.height = 'auto';
          ta.style.height = Math.min(ta.scrollHeight, 132) + 'px';
          const btn = $('.send');
          if (btn) btn.disabled = ta.value.trim().length === 0 && !App.isTimedOut();
          clearTimeout(UI._draftT[chatId]);
          UI._draftT[chatId] = setTimeout(() => {
            App.setDraft(chatId, ta.value);
            UI.paintChatList();
          }, 400);
        });
        ta.addEventListener('keydown', e => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); UI.act('send'); }
        });
      }
      if (window.innerWidth > 820) ta.focus();
    }

    if (body && !body.dataset.ready) {
      body.dataset.ready = '1';
      body.addEventListener('scroll', () => {
        const far = body.scrollHeight - body.scrollTop - body.clientHeight > 140;
        $('#jump')?.classList.toggle('hide', !far);
      });
      body.addEventListener('contextmenu', e => {
        const bub = e.target.closest('[data-msgid]');
        if (!bub) return;
        e.preventDefault();
        UI.messageMenu(bub.dataset.msgid, bub.dataset.from);
      });
    }

    UI.renderMessages();
    UI.scrollBottom(true);
  },

  isNearBottom() {
    const b = $('#mbody');
    if (!b) return true;
    return b.scrollHeight - b.scrollTop - b.clientHeight < 140;
  },
  scrollBottom(force) {
    const b = $('#mbody');
    if (!b) return;
    if (force || UI.isNearBottom()) b.scrollTop = b.scrollHeight;
    const far = b.scrollHeight - b.scrollTop - b.clientHeight > 140;
    $('#jump')?.classList.toggle('hide', !far);
    if (far) $('#jump')?.classList.remove('hide');
  },

  renderMessages() {
    const box = $('#msgs');
    if (!box) return;
    const chat = App.me.chats[App.activeChat];
    if (!chat) return;
    const msgs = App.me.msgs[App.activeChat] || [];

    const newChat = UI._curChat !== App.activeChat;
    if (newChat) { UI._curChat = App.activeChat; UI._seen = new Set(msgs.map(m => m.id)); }
    App.markRead(App.activeChat);

    if (!msgs.length) {
      box.innerHTML = `<div class="empty">Сообщений пока нет.<br>Напишите первым — конверт уйдёт на все доступные реле.</div>`;
      return;
    }

    const t = new Date();
    let out = '', lastDay = '', prevFrom = null, prevTs = 0;
    for (const m of msgs) {
      const d = new Date(m.ts);
      const day = d.toDateString();
      if (day !== lastDay) {
        lastDay = day;
        const lbl = day === t.toDateString() ? 'Сегодня'
          : new Date(t - 864e5).toDateString() === day ? 'Вчера'
            : d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
        out += `<div class="daydiv">${esc(lbl)}</div>`;
        prevFrom = null;
      }
      if (m.kind === 'sys') { out += `<div class="bub sys">${esc(m.text)}</div>`; prevFrom = null; continue; }

      const own = m.from === App.me.uid;
      const cont = prevFrom === m.from && (m.ts - prevTs) < 5 * 60e3;
      const animate = !UI._seen.has(m.id);
      if (animate) UI._seen.add(m.id);

      let tick = '';
      if (own) {
        tick = m.st === 'sending'
          ? `<span class="tick" title="Отправляется">${icon('clock', 11)}</span>`
          : `<span class="tick" style="color:var(--accent)" title="Доставлено">${icon('check', 11)}</span>`;
      }

      out += `<div class="bub ${own ? 'out' : ''} ${cont ? 'cont' : ''} ${animate ? 'popin' : ''}"
        data-msgid="${esc(m.id)}" data-from="${esc(m.from)}">
        ${!own && chat.type !== 'dm' && !cont ? `<div class="author" style="color:${colorFor(m.from)}">${esc(UI.nameOf(m.from))}</div>` : ''}
        <div class="txt">${esc(m.text)}<span class="stamp">${fmtTime(m.ts)}${tick}</span></div>
      </div>`;
      prevFrom = m.from; prevTs = m.ts;
    }
    box.innerHTML = out;
    const sub = $('#chatSub');
    if (sub) sub.textContent = UI.chatSub(chat);
  },

  messageMenu(msgId, from) {
    const chat = App.me.chats[App.activeChat];
    const msg = (App.me.msgs[App.activeChat] || []).find(m => m.id === msgId);
    if (!msg) return;
    modal('Сообщение', `<div class="msg-menu">
        <div class="row" data-mcopy="text"><div class="ic">${icon('text', 20)}</div>
          <div class="grow"><div class="t">Копировать текст</div></div></div>
        <div class="row" data-mcopy="all"><div class="ic">${icon('copy', 20)}</div>
          <div class="grow"><div class="t">Копировать с автором и временем</div></div></div>
        <div class="row static" style="cursor:default"><div class="ic">${icon('user', 20)}</div>
          <div class="grow"><div class="s">${esc(UI.nameOf(from))} · ${fmtDate(msg.ts)}</div></div></div>
      </div>`, [{ label: 'Закрыть', cls: 'soft', fn: closeModal }], box => {
      box.querySelectorAll('[data-mcopy]').forEach(r => r.onclick = () => {
        const txt = r.dataset.mcopy === 'text' ? msg.text
          : `${UI.nameOf(from)}, ${fmtDate(msg.ts)}: ${msg.text}`;
        copyText(txt); closeModal();
      });
    });
  },

  /* ================= экраны ================= */
  screenWelcome() {
    return `<div class="profile-hero" style="text-align:center">
      <svg viewBox="0 0 100 100" width="76" height="76" fill="none" style="margin-bottom:6px">
        <path d="M50 5 89 27.5v45L50 95 11 72.5v-45z" stroke="#3390ec" stroke-width="5"/>
        <path d="M50 30.5 69.5 41.5v21L50 73.5 30.5 62.5v-21z" fill="#3390ec"/>
      </svg>
      <div class="nm">SOTA</div>
      <div class="st">Выберите чат слева или начните новый</div>
      <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;justify-content:center">
        <button class="btn" data-act="newchat">${icon('pencil', 18)}Новый чат</button>
        <button class="btn soft" data-act="nav:people">Найти человека</button>
      </div>
      <div class="panel-note" style="margin-top:16px;max-width:420px">Сообщения шифруются на устройстве (AES-256-GCM)
      и уходят сразу на несколько независимых реле. Ни один узел не знает автора, чат и текст.</div>
    </div>`;
  },

  screenPeople() {
    const cs = Object.values(App.me.contacts).sort((a, b) => (App.isOnline(b.uid) ? 1 : 0) - (App.isOnline(a.uid) ? 1 : 0));
    const known = Object.values(App.me.dir).filter(d => !App.me.contacts[d.uid] && d.uid !== App.me.uid);
    const seen = c => {
      if (App.isOnline(c.uid)) return 'в сети';
      if (!c.lastSeen) return 'не в сети';
      return 'был(а) ' + ago(c.lastSeen);
    };
    return `<div class="panel">
        <div class="row" style="cursor:default;gap:8px">
          <input class="inp" id="addid" placeholder="ID друга, например 7F3K9QWZ2M1XAB4C" style="text-transform:uppercase">
          <button class="btn" data-act="addcontact">Добавить</button>
        </div>
        <div class="row static">
          <div class="grow"><div class="t">Мой ID</div><div class="s">передайте его другу</div></div>
          <div class="mono">${esc(App.me.uid)}</div>
          <button class="icon-btn" data-act="copyid" title="Скопировать">${icon('copy', 19)}</button>
        </div>
      </div>
      <div class="panel">
        ${cs.map(c => `<div class="row" data-act="opencontact:${c.uid}">
          ${UI.avHTML(c, 46)}
          <div class="grow">
            <div class="t">${esc(c.name)}</div>
            <div class="s">${seen(c)}${c.status === 'pending' ? ' · запрос отправлен' : ''}</div>
          </div>
          ${c.role === 'admin' || c.role === 'mod' ? `<span class="tag a">${ROLES[c.role]}</span>` : ''}
          ${P2P.stateOf(c.uid) === 'open' ? `<span class="tag ok">прямой</span>` : ''}
        </div>`).join('') || `<div class="empty">Контактов нет. Добавьте друга по ID.</div>`}
      </div>
      ${known.length ? `<div class="sect">Известные узлу</div><div class="panel">
        ${known.map(d => `<div class="row" data-act="opencontact:${d.uid}">
          ${UI.avHTML(d, 40)}<div class="grow"><div class="t">${esc(d.name || d.uid)}</div>
          <div class="s mono">${esc(d.uid)}</div></div></div>`).join('')}
      </div>` : ''}
      <div class="panel">
        <div class="row" data-act="addbot">
          <div class="av" style="width:46px;height:46px"><div class="ini" style="--av-bg:#3390ec;font-size:18px">С</div></div>
          <div class="grow"><div class="t">Сота · бот</div><div class="s">работает без сети, подскажет по функциям</div></div>
          <span class="tag">добавить</span>
        </div>
      </div>`;
  },

  screenTeams() {
    const teams = Object.values(App.me.teams);
    return `<div class="panel">
        <div class="row" data-act="newteam">
          <div class="ic" style="color:var(--accent)">${icon('plus', 22)}</div>
          <div class="grow"><div class="t">Создать команду</div><div class="s">внутри можно держать группы и каналы</div></div>
        </div>
      </div>
      ${teams.map(t => `<div class="panel">
        <div class="row static">
          <div class="av" style="width:44px;height:44px"><div class="ini" style="--av-bg:#3390ec;font-size:17px">${esc((t.name || 'К')[0].toUpperCase())}</div></div>
          <div class="grow"><div class="t">${esc(t.name)}</div><div class="s">${t.chatIds.length} комнат</div></div>
          <button class="btn soft" style="height:32px;font-size:13px" data-act="teamadd:${t.id}">Добавить комнату</button>
        </div>
        ${t.chatIds.map(cid => {
      const c = App.me.chats[cid];
      if (!c) return '';
      return `<div class="row" data-act="open:${cid}">
            <div class="ic" style="color:var(--sub)">${icon(c.type === 'channel' ? 'net' : 'team', 21)}</div>
            <div class="grow"><div class="t">${esc(c.name)}</div>
              <div class="s">${c.type === 'channel' ? 'канал · пишут админы' : 'группа'} · ${Object.keys(c.members).length} участников</div></div>
            <span class="tag ${c.type === 'channel' ? 'a' : ''}">${c.type === 'channel' ? 'канал' : 'группа'}</span>
          </div>`;
    }).join('') || `<div class="row static"><div class="grow"><div class="s">В команде пока нет комнат</div></div></div>`}
      </div>`).join('') || `<div class="empty">Команд пока нет</div>`}`;
  },

  screenProfile() {
    const me = App.me;
    const rules = App.DB.rules;
    return `<div class="profile-hero">
        <div class="avatarbig" data-act="edit">${UI.avHTML(me, 104)}</div>
        <div class="nm">${esc(me.name)}</div>
        <div class="st">${me.age ? esc(me.age) + ' лет · ' : ''}${ROLES[me.role] || ''}</div>
        ${me.bio ? `<div class="st" style="max-width:420px">${esc(me.bio)}</div>` : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:2px">
          ${UI.badgeChips(me.badges) || '<span class="tag">значков нет</span>'}
        </div>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;justify-content:center">
          <button class="btn" data-act="edit">Изменить профиль</button>
          <button class="btn soft" data-act="copyid">${icon('copy', 17)}Скопировать ID</button>
        </div>
      </div>
      <div class="panel">
        <div class="row static"><div class="ic">${icon('key', 20)}</div>
          <div class="grow"><div class="t">Мой ID</div><div class="s mono">${esc(me.uid)}</div></div></div>
        <div class="row static"><div class="ic">${icon('net', 20)}</div>
          <div class="grow"><div class="t">Тег для реле</div><div class="s mono">${esc(me.mailbox)}</div></div></div>
        <div class="row static"><div class="ic">${icon('lock', 20)}</div>
          <div class="grow"><div class="t">Шифрование</div><div class="s">ECDH P-256 + AES-256-GCM</div></div></div>
        <div class="row static"><div class="ic">${icon('shield', 20)}</div>
          <div class="grow"><div class="t">Подпись Ed25519</div><div class="s">${me.edPubHex ? 'включена' : 'недоступна на этом устройстве'}</div></div></div>
        <div class="row static"><div class="ic">${icon('folder', 20)}</div>
          <div class="grow"><div class="t">Локальная копия</div><div class="s">${Store.backend === 'local' ? 'на этом устройстве (кэш)' : 'в памяти (до перезагрузки)'}</div></div></div>
        <div class="row" data-act="publishacct"><div class="ic">${icon('upload', 20)}</div>
          <div class="grow"><div class="t">Аккаунт на реле</div>
          <div class="s">${me.accAt ? 'обновлён ' + ago(me.accAt) + ' · зашифрован паролем' : 'ещё не отправлен'}</div></div>
          <div class="v">${icon('chevron', 18)}</div></div>
      </div>
      <div class="panel">
        <div class="row" data-act="export"><div class="ic">${icon('download', 20)}</div>
          <div class="grow"><div class="t">Резервная копия</div><div class="s">файл с зашифрованными ключами</div></div></div>
        <div class="row" data-act="import"><div class="ic">${icon('upload', 20)}</div>
          <div class="grow"><div class="t">Импорт копии</div></div></div>
        <div class="row" data-act="logout"><div class="ic" style="color:var(--danger)">${icon('logout', 20)}</div>
          <div class="grow"><div class="t" style="color:var(--danger)">Выйти из аккаунта</div></div></div>
      </div>
      <div class="panel">
        <div class="row" data-act="nav:about"><div class="ic">${icon('rules', 20)}</div>
          <div class="grow"><div class="t">Правила приложения</div>
          <div class="s">${rules ? 'обновлены ' + ago(rules.updatedAt) : 'ещё не заданы'}</div></div>
          <div class="v">${icon('chevron', 18)}</div></div>
        <div class="row" data-act="animsettings"><div class="ic">${icon('wand', 20)}</div>
          <div class="grow"><div class="t">Анимации</div></div><div class="v">${UI.animLabel()}</div></div>
        <div class="row" data-act="theme"><div class="ic">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 20)}</div>
          <div class="grow"><div class="t">Тема</div></div>
          <div class="v">${document.documentElement.dataset.theme === 'dark' ? 'тёмная' : 'светлая'}</div></div>
      </div>`;
  },

  screenEditProfile() {
    const me = App.me;
    const d = UI.editDraft || {};
    return `<div class="panel" style="max-width:620px">
        <div style="display:flex;flex-direction:column;align-items:center;padding:22px 16px 8px">
          <div class="avatarbig" data-act="pickavatar" title="Сменить фото">
            ${UI.avHTML(me, 104)}
            <div class="overlay">${icon('camera', 26)}</div>
          </div>
          <button class="linkbtn" data-act="pickavatar" style="margin-top:10px">Сменить фото</button>
        </div>
        <div style="padding:4px 16px 16px">
          <div class="field"><label>Имя</label><input class="inp" id="ep-name" value="${esc(d.name != null ? d.name : me.name)}" maxlength="28"></div>
          <div class="field"><label>Возраст</label><input class="inp" id="ep-age" value="${esc(d.age != null ? d.age : me.age)}" maxlength="3" inputmode="numeric"></div>
          <div class="field"><label>О себе</label><textarea class="inp" id="ep-bio" rows="3" maxlength="160">${esc(d.bio != null ? d.bio : (me.bio || ''))}</textarea></div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">Рамка аватара</div>
        <div class="panel-note">Её увидят все, кому вы пишете.</div>
        <div class="framegrid">
          ${FRAMES.map(f => `<button class="frameopt ${me.frame === f.id ? 'on' : ''}" data-act="setframe:${f.id}">
            ${UI.avHTML({ name: me.name, avatar: me.avatar, frame: f.id, uid: me.uid }, 46)}
            <span>${f.name}</span></button>`).join('')}
        </div>
      </div>
      <div class="panel">
        <div class="panel-title">Значки</div>
        <div class="panel-note">Выдаёт администратор.</div>
        <div style="padding:0 16px 16px;display:flex;gap:6px;flex-wrap:wrap">
          ${UI.badgeChips(me.badges) || '<span class="tag">пока нет</span>'}
        </div>
      </div>
      <div style="display:flex;gap:10px;width:100%;max-width:620px;margin-top:2px">
        <button class="btn" style="flex:1" data-act="saveprofile">Сохранить</button>
        <button class="btn soft" style="flex:1" data-act="nav:profile">Отмена</button>
      </div>`;
  },

  screenAdmin() {
    if (!App.isAdmin()) return `<div class="empty">Доступ только для администраторов.</div>`;
    const users = App.accList();
    const t = now();
    const tab = UI.adminTab;
    const head = `<div class="seg-tabs">
        ${[['users', 'Пользователи'], ['rules', 'Правила'], ['log', 'Журнал']]
        .map(([id, n]) => `<button class="${tab === id ? 'on' : ''}" data-act="admintab:${id}">${n}</button>`).join('')}
      </div>`;

    if (tab === 'rules') {
      return `${head}
        <div class="panel">
          <div class="panel-note" style="padding:14px 16px 6px">Текст видят все пользователи: он публикуется на реле.</div>
          <div style="padding:0 16px 14px">
            <textarea class="inp" id="rulesBox" rows="7">${esc(UI.rulesDraft != null ? UI.rulesDraft : (App.DB.rules?.text || ''))}</textarea>
            <div style="display:flex;align-items:center;gap:12px;margin-top:10px;flex-wrap:wrap">
              <button class="btn" data-act="saverules">Сохранить и разослать</button>
              <span style="font-size:12.5px;color:var(--sub)">${App.DB.rules ? 'обновлено ' + ago(App.DB.rules.updatedAt) + ' · ' + esc(App.DB.rules.byName || '') : 'ещё не задавались'}</span>
            </div>
          </div>
        </div>`;
    }

    if (tab === 'log') {
      return `${head}
        <div class="panel">
          ${App.DB.audit.slice(0, 40).map(a => `<div class="row static" style="min-height:44px">
            <div class="grow"><div class="t" style="font-size:13.5px">${esc(a.note)}</div>
            <div class="s">${fmtDate(a.ts)} · ${esc(UI.nameOf(a.by))}</div></div></div>`).join('')
        || '<div class="empty" style="padding:18px">Пусто</div>'}
        </div>`;
    }

    const statusTag = u => u.status === 'blocked' ? '<span class="tag d">заблокирован</span>'
      : (u.status === 'timeout' && u.until > t) ? `<span class="tag w">таймаут ${fmtLeft(u.until)}</span>`
        : '<span class="tag ok">активен</span>';

    return `${head}
      <div class="stats">
        ${[['Пользователи', users.length], ['Чаты', Object.keys(App.me.chats).length],
        ['Команды', Object.keys(App.me.teams).length],
        ['Сообщения', Object.values(App.me.msgs).reduce((a, m) => a + m.length, 0)]]
        .map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('')}
      </div>
      <div class="panel" style="padding:8px 10px">
        <input class="inp" id="admFilter" placeholder="Найти пользователя по имени или ID" value="${esc(UI.admQ)}">
      </div>
      <div id="adminUsers" style="width:100%;max-width:620px;display:flex;flex-direction:column;gap:12px">
      ${users.map(u => `<div class="peer" data-name="${esc((u.name + ' ' + u.uid).toLowerCase())}">
        <div class="peer-head">
          ${UI.avHTML(u, 44)}
          <div class="grow" style="flex:1;min-width:0">
            <div class="t" style="font-weight:600">${esc(u.name)}</div>
            <div class="s" style="font-size:12.5px;color:var(--sub)">${ROLES[u.role]}${u.uid === App.me.uid ? ' · это вы' : ''}</div>
            ${u.reason ? `<div class="s" style="font-size:12px;color:var(--sub2)">${esc(u.reason)}</div>` : ''}
          </div>
          ${statusTag(u)}
        </div>
        <div class="peer-actions">
          <button class="chipbtn danger" data-act="block:${u.uid}">Блокировать</button>
          <button class="chipbtn" data-act="timeout:${u.uid}">Таймаут</button>
          <button class="chipbtn" data-act="unblock:${u.uid}">Снять</button>
          <button class="chipbtn" data-act="badge:${u.uid}">Значок</button>
          ${App.isOwner() && u.uid !== App.me.uid ? `<button class="chipbtn" data-act="role:${u.uid}">Роль</button>` : ''}
        </div>
      </div>`).join('')}
      </div>`;
  },

  bindAdmin() {
    const f = $('#admFilter');
    if (f) {
      const apply = () => {
        const q = f.value.trim().toLowerCase();
        $$('#adminUsers .peer').forEach(p => {
          p.style.display = (!q || (p.dataset.name || '').includes(q)) ? '' : 'none';
        });
      };
      f.oninput = () => { UI.admQ = f.value; apply(); };
      apply();
    }
    const rb = $('#rulesBox');
    if (rb) rb.oninput = () => { UI.rulesDraft = rb.value; };
  },

  // точечное обновление подзаголовка беседы (кто в сети) — без перерисовки экрана
  paintChatSub() {
    const chat = App.me && App.me.chats[App.activeChat];
    const sub = $('#chatSub');
    if (chat && sub) sub.textContent = UI.chatSub(chat);
  },

  // анимация входа на 0.5 с и снятие класса: повторные перерисовки уже не мигают
  _animateIn(main) {
    const body = main.querySelector('.screen-body');
    if (!body) return;
    body.classList.add('anim');
    clearTimeout(UI._animT);
    UI._animT = setTimeout(() => body.classList.remove('anim'), 520);
  },

  relayHTML() {
    const up = Net.brokers.filter(b => b.state === 'up').length;
    return `${Net.brokers.map(b => {
      const st = b.state === 'up' ? 'ok' : (b.state === 'connecting' ? '' : 'bad');
      const label = b.state === 'up' ? 'онлайн' : (b.state === 'connecting' ? 'подключаюсь' : 'ошибка');
      const reason = b.state === 'up' ? '' : (b.lastErr || (b.state === 'connecting' ? '' : 'нет связи'));
      return `<div class="row static">
        <span class="netdot ${st}"></span>
        <div class="grow"><div class="t">${esc(b.name)}</div>
          <div class="s mono" style="font-size:11.5px">${esc(b.url)}${reason ? ' · ' + esc(reason) : ''}</div></div>
        <span class="tag ${st}">${label}</span>
      </div>`;
    }).join('')}
    ${up === 0 && Net.brokers.length ? `<div class="panel-note" style="padding:6px 16px 12px;color:var(--danger)">
      Ни один узел не подключился. Обычно это закрытые порты 8084/8884 у провайдера: попробуйте другую сеть,
      VPN или добавьте свой узел ниже (порт 443 работает почти везде).</div>` : ''}
    <div class="row" style="cursor:default;gap:8px">
      <input class="inp" id="newbroker" placeholder="wss://свой-узел:8084/mqtt">
      <button class="btn" data-act="addbroker">Добавить</button>
    </div>`;
  },

  // обновляем только цифры и список узлов — без перерисовки всего экрана
  paintNet() {
    const s = Net.status();
    const upEl = $('#netUp'); if (upEl) upEl.textContent = s.up + ' из ' + s.total;
    const box = $('#relaybox'); if (box) { box.innerHTML = UI.relayHTML(); }
    const acct = $('#acctOn'); if (acct) acct.textContent = s.up ? 'на ' + s.up + ' узлах' : 'нет узлов';
    UI.paintStatus();
  },

  screenNet() {
    const s = Net.status();
    const down = Net.brokers.filter(b => b.state !== 'up');
    return `<div class="panel">
        <div class="row static"><div class="ic">${icon('net', 20)}</div>
          <div class="grow"><div class="t">Активных реле</div>
          <div class="s">${s.up ? 'конверты уходят на все доступные узлы' : 'ни один узел пока не ответил — включите Wi-Fi/VPN и нажмите «Проверить»'}</div></div>
          <div class="v" id="netUp">${s.up} из ${s.total}</div></div>
        <div class="row" data-act="netcheck"><div class="ic">${icon('bolt', 20)}</div>
          <div class="grow"><div class="t">Проверить узлы</div>
          <div class="s">переподключиться ко всем реле заново</div></div>
          <div class="v">${icon('chevron', 18)}</div></div>
        <div class="row static"><div class="ic">${icon('bolt', 20)}</div>
          <div class="grow"><div class="t">Прямых туннелей</div></div><div class="v">${s.direct}</div></div>
        <div class="row static"><div class="ic">${icon('upload', 20)}</div>
          <div class="grow"><div class="t">Отправлено конвертов</div></div><div class="v">${Net.stats.sent}</div></div>
        <div class="row static"><div class="ic">${icon('download', 20)}</div>
          <div class="grow"><div class="t">Получено</div></div><div class="v">${Net.stats.recv}</div></div>
        <div class="row static"><div class="ic">${icon('copy', 20)}</div>
          <div class="grow"><div class="t">Отброшено дубликатов</div></div><div class="v">${Net.stats.dup}</div></div>
        ${Object.keys(App.me.pending || {}).length ? `<div class="row static"><div class="ic">${icon('clock', 20)}</div>
          <div class="grow"><div class="t">Ждут подтверждения</div><div class="s">доставим, когда адресат появится</div></div>
          <div class="v">${Object.keys(App.me.pending).length}</div></div>` : ''}
      </div>

      <div class="sect">Публичные реле</div>
      <div class="panel" id="relaybox">
        <div class="panel-note" style="padding:14px 16px 4px">Каждый конверт уходит на все доступные узлы сразу.
        Ни один узел не знает автора, название чата и текст.</div>
        ${UI.relayHTML()}
      </div>

      <div class="sect">Аккаунт на реле</div>
      <div class="panel">
        <div class="row static"><div class="ic">${icon('shield', 20)}</div>
          <div class="grow"><div class="t">Зашифрованная запись профиля</div>
          <div class="s">${App.me.accAt ? 'обновлена ' + ago(App.me.accAt) : 'ещё не опубликована'} ·
          реле видят только шифротекст</div></div>
          <div class="v" id="acctOn">${s.up ? 'на ' + s.up + ' узлах' : 'нет узлов'}</div></div>
        <div class="row" data-act="publishacct"><div class="ic">${icon('upload', 20)}</div>
          <div class="grow"><div class="t">Отправить запись заново</div>
          <div class="s">пригодится после смены профиля или если запись потерялась</div></div></div>
      </div>

      <div class="sect">Прямой туннель</div>
      <div class="panel">
        <div class="row" data-act="togglep2p">
          <div class="ic">${icon('bolt', 20)}</div>
          <div class="grow"><div class="t">Разрешить прямые соединения</div>
          <div class="s">WebRTC между теми, кто в сети</div></div>
          <div class="sw ${P2P.enabled ? 'on' : ''}"></div>
        </div>
      </div>

      <div class="sect">Оформление</div>
      <div class="panel">
        <div class="row" data-act="animsettings"><div class="ic">${icon('wand', 20)}</div>
          <div class="grow"><div class="t">Анимации</div><div class="s">полные, умеренные или выключены</div></div>
          <div class="v">${UI.animLabel()}</div></div>
        <div class="row" data-act="theme"><div class="ic">${icon('moon', 20)}</div>
          <div class="grow"><div class="t">Тёмная тема</div></div>
          <div class="sw ${document.documentElement.dataset.theme === 'dark' ? 'on' : ''}"></div></div>
      </div>`;
  },

  screenAbout() {
    const r = App.DB.rules;
    return `<div class="panel">
        <div class="panel-title">Правила использования</div>
        <div class="panel-note" style="white-space:pre-wrap;font-size:14px;color:var(--text);line-height:1.6">${esc(r?.text || 'Администратор ещё не задал правила.')}</div>
        ${r ? `<div class="panel-note" style="padding-bottom:14px;font-size:12.5px;color:var(--sub2)">Обновлено ${fmtDate(r.updatedAt)} · ${esc(r.byName || '')}</div>` : ''}
      </div>
      <div class="panel">
        <div class="panel-title">Как это работает</div>
        <div class="panel-note">Сообщение шифруется на устройстве (ECDH P-256, AES-256-GCM) и уходит сразу
        на несколько независимых публичных реле. Узлы видят только набор байт и псевдоним получателя.
        Когда оба собеседника в сети, поднимается прямой туннель, и реле в передаче не участвуют.</div>
        <div class="row static"><div class="grow"><div class="t">Версия</div></div><div class="v">SOTA 1.3.1</div></div>
        <div class="row static"><div class="grow"><div class="t">Сборка</div></div><div class="v" id="buildinfo">web</div></div>
      </div>`;
  },

  blockedScreen(rec) {
    const main = $('#main');
    if (!main) return;
    main.innerHTML = `<div class="screen"><div class="screen-body" style="justify-content:center;align-items:center">
      <div class="panel" style="max-width:420px;text-align:center;padding:26px 20px">
        <div class="ic" style="color:var(--danger);justify-content:center;margin-bottom:10px">${icon('block', 40)}</div>
        <div style="font-size:18px;font-weight:600;margin-bottom:6px">Аккаунт заблокирован</div>
        <div class="panel-note" style="padding:0">Причина: ${esc(rec.reason || 'не указана')}</div>
        <div class="panel-note" style="padding:6px 0 0;font-size:12.5px;color:var(--sub2)">
          Решение вынес ${esc(UI.nameOf(rec.by))} · ${fmtDate(rec.ts || now())}</div>
        <button class="btn soft" style="margin-top:16px" data-act="logout">Выйти</button>
      </div></div></div>`;
  },

  /* ================= действия ================= */
  focusSearch() {
    const q = $('#q');
    if (!q) return;
    q.focus();
    q.select();
  },

  async act(a) {
    const cmd = a.split(':')[0], arg = a.slice(cmd.length + 1);
    try {
      switch (cmd) {
        case 'authtab': UI.authTab = arg; UI.renderAuth(); break;
        case 'dologin': {
          const btn = $('#lg-btn'), err = $('#autherr');
          if (btn) { btn.disabled = true; btn.textContent = 'Вход…'; }
          if (err) err.textContent = '';
          try {
            const r = await App.signIn($('#lg-uid').value, $('#lg-pass').value);
            UI.showApp();
            toast(r.src === 'relay' ? 'Аккаунт восстановлен с реле' : 'С возвращением, ' + (App.me.name || ''));
          } catch (e) {
            if (err) err.textContent = e.message;
            if (btn) { btn.disabled = false; btn.textContent = 'Войти'; }
          }
          break;
        }
        case 'filluid': { const i = $('#lg-uid'); if (i) { i.value = arg; i.focus(); $('#lg-pass')?.focus(); } break; }
        case 'netcheck': Net.check(); toast('Переподключаюсь ко всем узлам'); UI.render(); break;
        case 'publishacct': {
          const n = await App.publishAccount();
          toast(n ? 'Запись аккаунта отправлена на ' + n + ' узл(ов)' : 'Нет доступных узлов — попробуйте позже');
          UI.render();
          break;
        }
        case 'doreg': {
          try {
            await App.register({ name: $('#rg-name').value, age: $('#rg-age').value, password: $('#rg-pass').value });
            UI.showApp(); toast('Аккаунт создан. Вы владелец сети на этом устройстве');
          } catch (e) { $('#autherr').textContent = e.message; }
          break;
        }
        case 'drawer': UI.openDrawer(!UI.drawerOpen); break;
        case 'closescrim': UI.openDrawer(false); break;
        case 'theme': UI.toggleTheme(); break;
        case 'animsettings': UI.openDrawer(false); UI.animModal(); break;
        case 'clearsearch': { UI.q = ''; const q = $('#q'); if (q) { q.value = ''; q.focus(); } UI.paintChatList(); break; }
        case 'jump': UI.scrollBottom(true); break;
        case 'admintab': UI.adminTab = arg; UI.render(); break;
        case 'nav': {
          UI.openDrawer(false);
          if (arg === 'chats') { App.activeChat = null; }
          if (arg === 'admin') { UI.adminTab = 'users'; UI.admQ = ''; }
          App.route = arg;
          UI.render();
          break;
        }
        case 'open': UI.openDrawer(false); App.openChat(arg); break;
        case 'soon': toast('Вложения и голосовые — в следующей версии'); break;
        case 'send': {
          const ta = $('#inp');
          if (!ta) break;
          const v = ta.value; ta.value = ''; ta.style.height = 'auto';
          await App.sendMessage(App.activeChat, v);
          UI.scrollBottom(true);
          break;
        }
        case 'copyid': copyText(App.me.uid); break;
        case 'newchat': UI.openDrawer(false); UI.newChatModal(); break;
        case 'newteam': UI.newTeamModal(); break;
        case 'teamadd': UI.newRoomModal(arg); break;
        case 'chatinfo': UI.chatInfoModal(arg); break;
        case 'addcontact': {
          const v = $('#addid').value; $('#addid').value = '';
          await App.addContactByUid(v); UI.render();
          break;
        }
        case 'addbot': {
          App.me.contacts[BOT.uid] = { uid: BOT.uid, name: BOT.name, mailbox: 'bot', pub: null, addedAt: now(), status: 'accepted', frame: 'hex' };
          App.ensureDm(BOT.uid, BOT.name);
          App.save(); UI.render(); toast('Бот добавлен');
          break;
        }
        case 'opencontact': {
          const c = App.peerOf(arg);
          if (!c || !App.me.contacts[arg]) { toast('Сначала добавьте контакт'); break; }
          App.ensureDm(arg, c.name);
          App.openChat(App.dmIdFor(arg));
          break;
        }
        case 'edit': UI.editDraft = null; App.route = 'edit'; UI.render(); break;
        case 'setframe': {
          if (App.route === 'edit') {
            UI.editDraft = {
              name: $('#ep-name')?.value ?? '',
              age: $('#ep-age')?.value ?? '',
              bio: $('#ep-bio')?.value ?? ''
            };
          }
          App.me.frame = arg; App.publishKeycard(); App.save(); UI.render(); App.republishAccount();
          Object.keys(App.me.contacts).forEach(u =>
            App.sendObj(u, { k: 'profile', name: App.me.name, frame: arg }).catch(() => { }));
          break;
        }
        case 'pickavatar': UI.pickAvatar(); break;
        case 'saveprofile': {
          const n = ($('#ep-name')?.value || '').trim();
          if (n.length >= 2) App.me.name = n;
          App.me.age = ($('#ep-age')?.value || '').trim();
          App.me.bio = ($('#ep-bio')?.value || '').trim();
          UI.editDraft = null;
          App.save(); App.publishKeycard(); App.republishAccount();
          Object.keys(App.me.contacts).forEach(u =>
            App.sendObj(u, { k: 'profile', name: App.me.name, frame: App.me.frame, bio: App.me.bio }).catch(() => { }));
          App.route = 'profile'; UI.render(); toast('Профиль обновлён');
          break;
        }
        case 'export': {
          const data = App.exportBackup();
          const fname = 'sota-backup-' + App.me.uid + '.json';
          if (window.SotaHost && window.SotaHost.saveFile) toast('Сохранено: ' + window.SotaHost.saveFile(fname, data));
          else {
            const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
            const a2 = el('a', { href: url, download: fname });
            document.body.appendChild(a2); a2.click(); a2.remove();
            toast('Копия сохранена');
          }
          break;
        }
        case 'import': UI.importBackup(); break;
        case 'logout': closeModal(); App.logout(); break;
        case 'block': case 'timeout': UI.modModal(cmd, arg); break;
        case 'unblock':
          await App.moderate({ action: 'unblock', target: arg, reason: 'снято администратором' });
          UI.render(); toast('Ограничения сняты'); break;
        case 'badge': UI.badgeModal(arg); break;
        case 'role': UI.roleModal(arg); break;
        case 'saverules': {
          const text = ($('#rulesBox')?.value ?? UI.rulesDraft ?? '').trim();
          UI.rulesDraft = null;
          App.saveRules(text);
          toast('Правила разосланы на реле'); UI.render(); break;
        }
        case 'addbroker': {
          const url = $('#newbroker').value.trim();
          if (!/^wss?:\/\//.test(url)) { toast('Нужен адрес вида wss://…'); break; }
          const st = App.DB.settings;
          st.brokers = (st.brokers || DEFAULT_BROKERS).concat([{ url, name: new URL(url).host }]);
          App.save();
          const b = { url, name: new URL(url).host, state: 'idle', retry: 0 };
          Net.brokers.push(b); Net._connect(b);
          UI.render(); toast('Узел добавлен');
          break;
        }
        case 'togglep2p': P2P.enabled = !P2P.enabled; UI.render(); break;
      }
    } catch (e) { console.error(e); toast(e.message || 'Ошибка'); }
  },

  /* ================= модальные окна ================= */
  newChatModal() {
    const cs = Object.values(App.me.contacts);
    modal('Новый чат', `
      <div class="field"><label>Название группы</label><input class="inp" id="nc-name" placeholder="Например «Друзья»"></div>
      <div class="field"><label>Участники</label>
        <div class="scrollbox">
        ${cs.length ? cs.map(c => `<label class="checkrow">
          <input type="checkbox" value="${c.uid}" class="nc-cb">
          ${UI.avHTML(c, 30)}<span>${esc(c.name)}</span></label>`).join('')
        : '<div class="empty" style="padding:14px">Сначала добавьте контакты</div>'}
        </div></div>`,
      [{ label: 'Отмена', cls: 'soft', fn: closeModal }, {
        label: 'Создать', fn: async (box) => {
          const uids = $$('.nc-cb', box).filter(c => c.checked).map(c => c.value);
          const name = $('#nc-name', box).value.trim();
          closeModal();
          if (!uids.length) { toast('Выберите участника'); return; }
          if (uids.length === 1) {
            const c = App.peerOf(uids[0]);
            App.ensureDm(uids[0], c.name); App.openChat(App.dmIdFor(uids[0]));
          } else {
            const chat = await App.createChat({ type: 'group', name: name || 'Группа', memberUids: uids });
            App.openChat(chat.id);
          }
        }
      }]);
  },
  newTeamModal() {
    modal('Новая команда', `<div class="field"><label>Название</label>
        <input class="inp" id="nt-name" placeholder="Моя команда"></div>`,
      [{ label: 'Отмена', cls: 'soft', fn: closeModal }, {
        label: 'Создать', fn: (box) => {
          const t = App.createTeam($('#nt-name', box).value, '');
          closeModal(); App.route = 'teams'; UI.render(); toast('Команда «' + t.name + '» создана');
        }
      }]);
  },
  newRoomModal(teamId) {
    const cs = Object.values(App.me.contacts);
    modal('Новая комната', `
      <div class="field"><label>Название</label><input class="inp" id="nr-name" placeholder="Общий канал"></div>
      <div class="field"><label>Тип</label>
        <select class="inp" id="nr-type"><option value="group">Группа — пишут все</option><option value="channel">Канал — пишут админы</option></select></div>
      <div class="field"><label>Участники</label>
        <div class="scrollbox">${cs.map(c => `<label class="checkrow">
          <input type="checkbox" value="${c.uid}" class="nr-cb"><span>${esc(c.name)}</span></label>`).join('')
      || '<div class="empty" style="padding:10px">Нет контактов</div>'}</div></div>`,
      [{ label: 'Отмена', cls: 'soft', fn: closeModal }, {
        label: 'Создать', fn: async (box) => {
          const type = $('#nr-type', box).value;
          const name = $('#nr-name', box).value.trim() || (type === 'channel' ? 'Канал' : 'Группа');
          const uids = $$('.nr-cb', box).filter(c => c.checked).map(c => c.value);
          closeModal();
          const chat = await App.createChat({ type, name, memberUids: uids, teamId });
          App.teamAddChat(teamId, chat.id);
          App.openChat(chat.id);
        }
      }]);
  },
  chatInfoModal(chatId) {
    const chat = App.me.chats[chatId];
    if (!chat) return;
    const iAmOwner = chat.members[App.me.uid]?.role === 'owner' || App.isOwner();
    const box = modal('Информация о чате', `
      <div class="field"><label>Название</label><input class="inp" id="ci-name" value="${esc(chat.name)}"></div>
      <div class="field"><label>Участники · ${Object.keys(chat.members).length}</label>
        <div class="scrollbox" id="ci-members">
          ${Object.entries(chat.members).map(([uid, m]) => `<div class="row" style="min-height:44px;cursor:default">
            ${UI.avHTML(UI.userOf(uid), 32)}
            <div class="grow"><div class="t" style="font-size:14px">${esc(UI.nameOf(uid))}</div>
              <div class="s">${m.role === 'owner' ? 'владелец' : m.role === 'admin' ? 'админ' : 'участник'}</div></div>
            ${iAmOwner && uid !== App.me.uid && chat.type !== 'dm'
        ? `<button class="chipbtn" data-m="${uid}" data-p="role">Роль</button>
                 <button class="chipbtn danger" data-m="${uid}" data-p="kick">Убрать</button>` : ''}
          </div>`).join('')}
        </div></div>
      ${chat.type !== 'dm' ? `<button class="btn soft wide" id="ci-add" style="margin-top:10px">Добавить участника</button>` : ''}
      ${Object.keys(chat.members).filter(u => u !== App.me.uid).length ? `<div class="field" style="margin-top:14px"><label>Права</label>
        <div class="scrollbox">${Object.entries(chat.members).filter(([u]) => u !== App.me.uid).map(([uid, m]) => `
          <div class="row static" style="min-height:44px;cursor:default">
            <div class="grow"><div class="t" style="font-size:14px">${esc(UI.nameOf(uid))}</div>
              <div class="s">разрешить писать</div></div>
            <div class="sw ${m.perms?.write ? 'on' : ''}" data-perm="${uid}"></div>
          </div>`).join('')}</div></div>` : ''}`,
      [chat.type !== 'dm' ? {
        label: 'Удалить чат', cls: 'danger',
        fn: () => { delete App.me.chats[chatId]; App.save(); closeModal(); App.route = 'chats'; App.activeChat = null; UI.render(); }
      } : null,
      { label: 'Готово', cls: 'soft', fn: () => closeModal() }].filter(Boolean),
      b => {
        b.querySelectorAll('[data-p]').forEach(btn => btn.onclick = () => {
          const uid = btn.dataset.m;
          if (btn.dataset.p === 'kick') App.removeMember(chatId, uid);
          else App.setMemberRole(chatId, uid, chat.members[uid].role === 'member' ? 'admin' : 'member');
          closeModal(); UI.chatInfoModal(chatId);
        });
        b.querySelectorAll('[data-perm]').forEach(sw => sw.onclick = () => {
          App.togglePerm(chatId, sw.dataset.perm, 'write');
          sw.classList.toggle('on');
        });
        const add = $('#ci-add', b);
        if (add) add.onclick = () => { closeModal(); UI.addMemberModal(chatId); };
        const nm = $('#ci-name', b);
        nm.onchange = () => { chat.name = nm.value.trim() || chat.name; App.save(); UI.render(); };
      });
  },
  addMemberModal(chatId) {
    const cs = Object.values(App.me.contacts).filter(c => !App.me.chats[chatId].members[c.uid]);
    modal('Добавить участника', `<div class="scrollbox">${cs.map(c =>
      `<div class="row" data-add="${c.uid}" style="min-height:46px">${UI.avHTML(c, 32)}
        <div class="grow"><div class="t">${esc(c.name)}</div></div>
        <div class="ic" style="color:var(--accent)">${icon('plus', 18)}</div></div>`
    ).join('') || '<div class="empty" style="padding:14px">Все контакты уже внутри</div>'}</div>`,
      [{ label: 'Закрыть', cls: 'soft', fn: closeModal }], box => {
        box.querySelectorAll('[data-add]').forEach(r => r.onclick = async () => {
          await App.addMember(chatId, r.dataset.add);
          closeModal(); toast('Участник добавлен');
        });
      });
  },
  modModal(kind, uid) {
    const u = UI.userOf(uid);
    modal(kind === 'block' ? 'Заблокировать аккаунт' : 'Выдать таймаут', `
      <div class="row static" style="min-height:auto;padding:0 0 12px">
        ${UI.avHTML(u, 38)}
        <div class="grow"><div class="t">${esc(u.name)}</div><div class="s mono">${esc(uid.slice(0, 14))}</div></div>
      </div>
      <div class="field"><label>Причина</label><textarea class="inp" id="mm-reason" rows="3" placeholder="Что нарушено"></textarea></div>
      ${kind === 'timeout' ? `<div class="field"><label>Длительность</label>
        <select class="inp" id="mm-hours">
          <option value="1">1 час</option><option value="6">6 часов</option>
          <option value="24" selected>1 сутки</option><option value="72">3 суток</option><option value="168">7 суток</option>
        </select></div>` : ''}
      <div class="panel-note" style="padding:0;font-size:12.5px">Уведомление уйдёт аккаунту и всем известным узлу пользователям.</div>`,
      [{ label: 'Отмена', cls: 'soft', fn: closeModal }, {
        label: kind === 'block' ? 'Заблокировать' : 'Выдать', fn: async box => {
          const reason = $('#mm-reason', box).value.trim() || 'нарушение правил';
          const hours = kind === 'timeout' ? Number($('#mm-hours', box)?.value || 24) : 0;
          closeModal();
          await App.moderate({ action: kind, target: uid, reason, hours });
          UI.render(); toast(kind === 'block' ? 'Аккаунт заблокирован' : 'Таймаут выдан');
        }
      }]);
  },
  badgeModal(uid) {
    modal('Выдать значок', `<div class="scrollbox">${Object.entries(BADGES).map(([k, b]) =>
      `<div class="row" data-b="${k}" style="min-height:46px">
        <div class="ic" style="color:${b.c}">${icon(b.i, 20)}</div>
        <div class="grow"><div class="t">${b.n}</div></div></div>`).join('')}</div>`,
      [{ label: 'Закрыть', cls: 'soft', fn: closeModal }], box => {
        box.querySelectorAll('[data-b]').forEach(r => r.onclick = () => {
          App.issueBadge(uid, r.dataset.b); closeModal(); UI.render(); toast('Значок выдан');
        });
      });
  },
  roleModal(uid) {
    modal('Роль пользователя', `<div class="scrollbox">${['admin', 'mod', 'user'].map(r =>
      `<div class="row" data-r="${r}" style="min-height:46px"><div class="grow"><div class="t">${ROLES[r]}</div></div></div>`
    ).join('')}</div>`, [{ label: 'Закрыть', cls: 'soft', fn: closeModal }], box => {
      box.querySelectorAll('[data-r]').forEach(r => r.onclick = () => {
        try { App.setRole(uid, r.dataset.r); closeModal(); UI.render(); toast('Роль обновлена'); }
        catch (e) { toast(e.message); }
      });
    });
  },
  pickAvatar() {
    const inp = el('input', { type: 'file', accept: 'image/*' });
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      if (f.size > 2.4e6) { toast('Файл больше 2.4 МБ'); return; }
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const c = document.createElement('canvas'); c.width = c.height = 256;
          const s = Math.min(img.width, img.height);
          c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
          App.me.avatar = c.toDataURL('image/jpeg', 0.82);
          App.save(); UI.render(); toast('Фото обновлено');
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(f);
    };
    inp.click();
  },
  importBackup() {
    const inp = el('input', { type: 'file', accept: 'application/json' });
    inp.onchange = () => {
      const f = inp.files[0]; if (!f) return;
      const fr = new FileReader();
      fr.onload = () => {
        try { App.importBackup(fr.result); toast('Импортировано'); UI.renderAuth(); }
        catch (e) { toast('Ошибка: ' + e.message); }
      };
      fr.readAsText(f);
    };
    inp.click();
  }
};

/* ---------- глобальные обработчики ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  e.preventDefault();
  UI.act(b.dataset.act);
});
