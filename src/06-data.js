/* ============================================================
   SOTA · 06 · модель данных: аккаунты, контакты, чаты,
   команды, сообщения, модерация (права админа), аудит
   ============================================================ */
'use strict';

const BOT = { uid: 'SOTABOT', name: 'Сота · бот', mailbox: 'bot' };
const ROLES = { owner: 'Владелец', admin: 'Админ', mod: 'Модератор', user: 'Пользователь' };
const PERM_DEF = { write: true, invite: true, pin: false, manage: false };

const App = {
  DB: null,
  me: null,          // объект аккаунта
  master: null,      // ключ, выведенный из пароля
  priv: null,        // CryptoKey ECDH private
  pub: null,         // jwk public
  edPriv: null,      // pkcs8 b64 (может быть null)
  route: 'chats',
  activeChat: null,
  online: {},        // uid -> ts последнего присутствия
  _flushT: {},
  unsub: null,

  /* ================= boot / persistence ================= */
  init() {
    App.DB = Store.read() || { v: 1, accounts: {}, settings: {}, rules: null, audit: [], bots: {} };
    App.DB.accounts = App.DB.accounts || {};
    App.DB.settings = App.DB.settings || {};
    App.DB.audit = App.DB.audit || [];
    if (!App.DB.settings.device) App.DB.settings.device = uid8().slice(0, 4);
    App.save();
  },
  save() { Store.write(App.DB); },

  acct(uid) { return App.DB.accounts[uid]; },
  accList() { return Object.values(App.DB.accounts); },
  isAdmin(uid) {
    const a = App.DB.accounts[uid || (App.me && App.me.uid)];
    if (a && (a.role === 'owner' || a.role === 'admin' || a.role === 'mod')) return true;
    const c = App.me && App.me.contacts[uid];
    return !!(c && (c.role === 'admin' || c.role === 'mod'));
  },
  isOwner(uid) {
    const a = App.DB.accounts[uid || (App.me && App.me.uid)];
    return !!a && a.role === 'owner';
  },

  /* ================= регистрация / вход ================= */
  async register({ name, age, bio, password, frame, avatar }) {
    if (!Crypto.ok) throw new Error('WebCrypto недоступен — нужен https или WebView');
    name = (name || '').trim();
    if (name.length < 2) throw new Error('Имя слишком короткое');
    if ((password || '').length < 6) throw new Error('Пароль минимум 6 символов');
    await Crypto.probeEd();

    const salt = b64u.enc(rnd(16));
    const master = await Crypto.pbkdf2(password, salt);
    const kp = await Crypto.newIdentity();
    const pub = await Crypto.exportPub(kp);
    const uid = await Crypto.uidFromPub(pub);
    if (App.DB.accounts[uid]) throw new Error('Такой аккаунт уже есть на устройстве');
    const mailbox = await Crypto.mailboxFromPub(pub);
    const privEnc = await Crypto.sealText(master, await Crypto.exportPriv(kp));
    const check = await Crypto.sealText(master, 'sota-ok');
    const ed = await Crypto.newEd();

    const first = Object.keys(App.DB.accounts).length === 0;
    const acc = {
      uid, name, age: age || '', bio: bio || '', avatar: avatar || '', frame: frame || 'ring',
      badges: first ? ['founder'] : [], role: first ? 'owner' : 'user',
      createdAt: now(), lastSeen: now(), status: 'active', reason: '', until: 0,
      pub, mailbox, salt, privEnc, check,
      edPubHex: ed ? ed.pubHex : null, edPrivEnc: ed ? await Crypto.sealText(master, ed.pkcs8) : null,
      contacts: {}, chats: {}, teams: {}, msgs: {}, mods: {}, dir: {}
    };
    acc.dir[uid] = { uid, name, pub, mailbox, frame: acc.frame, seen: now() };
    App.DB.accounts[uid] = acc;
    App._audit('register', uid, 'создан аккаунт «' + name + '»', uid);
    App.save();
    const out = await App.activate(uid, password);
    setTimeout(() => App.publishAccount().catch(() => { }), 1500);
    return out;
  },

  normUid(raw) {
    let u = String(raw || '').trim().replace(/^sota:/i, '').replace(/\s+/g, '').toUpperCase();
    if (!u) throw new Error('Введите ваш ID, например SOTA:AB12CD34EF56GH78');
    if (!/^[A-Z0-9_-]{8,24}$/.test(u)) throw new Error('ID должен быть вида SOTA:AB12CD34EF56GH78');
    return u;
  },

  /* ---------- аккаунт на реле ---------- */
  ACC_ITERS: 150000,

  // зашифрованная запись: профиль + ключи. Реле видят только шифротекст.
  async accountRecord() {
    if (!App.me || !App.accKey || !App.accSalt) return null;
    const m = App.me;
    const inner = {
      v: 1, uid: m.uid, name: m.name, age: m.age || '', bio: m.bio || '', avatar: m.avatar || '',
      frame: m.frame || 'ring', badges: m.badges || [], role: m.role || 'user',
      status: m.status || 'active', reason: m.reason || '', until: m.until || 0,
      createdAt: m.createdAt, lastSeen: now(),
      pub: m.pub, mailbox: m.mailbox, salt: m.salt, privEnc: m.privEnc, check: m.check,
      edPubHex: m.edPubHex || null, edPrivEnc: m.edPrivEnc || null,
      updatedAt: now()
    };
    return {
      v: 1, k: 'acct', uid: m.uid, salt: App.accSalt, iter: App.ACC_ITERS,
      ct: await Crypto.sealJSON(App.accKey, inner), ts: now()
    };
  },

  async publishAccount() {
    const rec = await App.accountRecord();
    if (!rec) return 0;
    const n = Net.publishAccount(rec);
    App.me.accAt = now();
    App.save();
    return n;
  },

  // восстановление аккаунта из записи (другое устройство / после очистки)
  async importAccount(rec, password) {
    if (!rec || !rec.ct) throw new Error('Запись аккаунта не найдена');
    const key = await Crypto.pbkdf2(password, rec.salt, rec.iter || App.ACC_ITERS);
    let inner;
    try { inner = await Crypto.openJSON(key, rec.ct); }
    catch (e) { throw new Error('Неверный пароль для этого ID'); }
    const acc = {
      uid: inner.uid, name: inner.name, age: inner.age || '', bio: inner.bio || '',
      avatar: inner.avatar || '', frame: inner.frame || 'ring', badges: inner.badges || [],
      role: inner.role || 'user', createdAt: inner.createdAt || now(), lastSeen: now(),
      status: inner.status || 'active', reason: inner.reason || '', until: inner.until || 0,
      pub: inner.pub, mailbox: inner.mailbox, salt: inner.salt, privEnc: inner.privEnc, check: inner.check,
      edPubHex: inner.edPubHex || null, edPrivEnc: inner.edPrivEnc || null,
      contacts: {}, chats: {}, teams: {}, msgs: {}, mods: {}, dir: {}, accAt: rec.ts || now()
    };
    if (!acc.pub || !acc.privEnc || !acc.salt) throw new Error('В записи нет ключей — аккаунт повреждён');
    acc.dir[acc.uid] = { uid: acc.uid, name: acc.name, pub: acc.pub, mailbox: acc.mailbox, frame: acc.frame, seen: now() };
    App.DB.accounts[acc.uid] = acc;
    App.save();
    await App.activate(acc.uid, password);
    return acc;
  },

  // вход: сначала локально, потом с реле
  async signIn(rawUid, password) {
    const uid = App.normUid(rawUid);
    if ((password || '').length < 6) throw new Error('Пароль минимум 6 символов');
    const local = App.DB.accounts[uid];
    if (local) { await App.login(uid, password); return { src: 'local', uid }; }
    if (!Net.brokers.length) Net.brokers = DEFAULT_BROKERS.map(b => ({ ...b, state: 'idle', client: null, retry: 0, lastErr: '' }));
    toast('Ищу аккаунт ' + uid + ' на реле…');
    const rec = await Net.fetch(uid, 10000);
    if (!rec) throw new Error('Аккаунт ' + uid + ' не найден ни на одном реле. Проверьте ID, пароль не нужен для поиска. Если аккаунт регистрировали здесь — войдите с устройства, где он был создан.');
    await App.importAccount(rec, password);
    return { src: 'relay', uid };
  },

  async login(uid, password) {
    const acc = App.DB.accounts[uid];
    if (!acc) throw new Error('Аккаунт не найден на этом устройстве');
    if (acc.status === 'blocked') throw new Error('Аккаунт заблокирован: ' + (acc.reason || 'без причины'));
    await App.activate(uid, password);
    if (acc.status === 'timeout' && acc.until > now()) {
      toast('Действует таймаут до ' + fmtDate(acc.until) + ': только чтение');
    }
    return acc;
  },

  async activate(uid, password) {
    // чистим всё от предыдущего аккаунта
    if (App.unsub) { try { App.unsub(); } catch (e) { } App.unsub = null; }
    try { Net.stop(); } catch (e) { }
    P2P.peers.clear();
    App.groupKeyOf = {};
    App.online = {};
    const acc = App.DB.accounts[uid];
    const master = await Crypto.pbkdf2(password, acc.salt);
    let ok = false;
    try { ok = (await Crypto.openText(master, acc.check)) === 'sota-ok'; } catch (e) { ok = false; }
    if (!ok) throw new Error('Неверный пароль');
    App.master = master;
    App.me = acc;
    App.priv = await Crypto.importPriv(await Crypto.openText(master, acc.privEnc));
    App.pub = acc.pub;
    App.edPriv = acc.edPrivEnc ? await Crypto.openText(master, acc.edPrivEnc) : null;
    acc.lastSeen = now();
    App.DB.settings.lastUid = uid;
    // ключ для зашифрованной записи аккаунта на реле (в памяти только на сессию)
    App.accSalt = b64u.enc(rnd(16));
    try { App.accKey = await Crypto.pbkdf2(password, App.accSalt, App.ACC_ITERS); } catch (e) { App.accKey = null; }
    App.save();

    P2P.init({
      handler: (peerUid, env) => App.onDirect(peerUid, env),
      signaler: async (peerUid, obj) => { await App.sendRaw(peerUid, { ct: await App.sealFor(peerUid, obj) }); }
    });

    Net.keycardFn = () => App.keycard();
    Net.accountFn = () => App.publishAccount().catch(() => { });
    await Net.start({ uid, mailbox: acc.mailbox, pub: acc.pub, name: acc.name });
    App.unsub = Net.on((data, type) => {
      if (type === 'envelope') App.onEnvelope(data);
      else if (type === 'presence') App.onPresence(data);
      else if (type === 'rules') App.onRules(data);
      else if (type === 'keycard') App.onKeycard(data);
      else if (type === 'state') {
        if (App.route === 'net') UI.paintNet();
        UI.paintStatus();
        const s2 = Net.status();
        if (s2.up > 0 && App._lastUp !== s2.up) {
          App._lastUp = s2.up;
          setTimeout(() => { App.flushPending().catch(() => { }); }, 2500);
        }
      }
    });
    App.watchAllPresence();
    App.publishKeycard();
    Net.presence('on');
    // публикуем запись аккаунта, когда появятся узлы
    setTimeout(() => App.publishAccount().catch(() => { }), 2500);
    return acc;
  },

  logout() {
    if (App.unsub) App.unsub();
    Net.presence('off');
    Net.stop();
    App.me = null; App.master = null; App.priv = null; App.pub = null;
    App.accKey = null; App.accSalt = null;
    App.activeChat = null;
    UI.showAuth();
  },

  /* ================= ключи и конверты ================= */
  peerOf(uid) {
    if (uid === BOT.uid) return BOT;
    const c = (App.me.contacts || {})[uid] || (App.me.dir || {})[uid];
    return c || null;
  },

  async pairKeyWith(peer, purpose) {
    const pub = await Crypto.importPub(peer.pub);
    const a = [App.me.uid, peer.uid].sort().join('|');
    return Crypto.pairKey(App.priv, pub, purpose + ':' + a);
  },

  async sealFor(peerUid, obj) {
    const peer = App.peerOf(peerUid);
    if (!peer || !peer.pub) throw new Error('нет ключа собеседника');
    const key = await App.pairKeyWith(peer, 'dm');
    return await Crypto.sealJSON(key, obj);
  },

  async openFrom(peerUid, ct) {
    const peer = App.peerOf(peerUid);
    if (!peer || !peer.pub) return null;
    try { const key = await App.pairKeyWith(peer, 'dm'); return await Crypto.openJSON(key, ct); }
    catch (e) { return null; }
  },

  /* отправка уже зашифрованного конверта (напрямую или через реле) */
  async sendRaw(peerUid, env) {
    const peer = App.peerOf(peerUid);
    if (!peer) return 0;
    if (peerUid === BOT.uid) return 0;
    if (P2P.send(peerUid, env)) return 1;
    const wrapped = { ...env, to: peer.mailbox, from: App.me.uid, fp: App.pubXY(App.me.pub) };
    let n = await Net.send(peer.mailbox, wrapped);
    if (n === 0) setTimeout(() => { Net.send(peer.mailbox, wrapped); }, 3500); // повтор, если реле ещё поднимались
    return n;
  },

  async sendObj(peerUid, obj, envId) {
    if (peerUid === BOT.uid) return App.botReply(obj);
    const ct = await App.sealFor(peerUid, obj);
    return App.sendRaw(peerUid, envId ? { ct, id: envId } : { ct });
  },

  acks: new Set(),

  /** сообщения, на которые не пришло подтверждение — досылаем, когда адресат появится в сети */
  addPending(peerUid, obj, id) {
    if (!App.me) return;
    App.me.pending = App.me.pending || {};
    App.me.pending[id] = { to: peerUid, obj, ts: now() };
    const keys = Object.keys(App.me.pending);
    if (keys.length > 300) keys.sort((a, b) => App.me.pending[a].ts - App.me.pending[b].ts)
      .slice(0, keys.length - 300).forEach(k => delete App.me.pending[k]);
    App.save();
  },
  dropPending(id) {
    if (!App.me || !App.me.pending || !App.me.pending[id]) return;
    delete App.me.pending[id];
    App.save();
  },
  async flushPending(peerUid) {
    if (!App.me || !App.me.pending) return 0;
    const items = Object.entries(App.me.pending)
      .filter(([, p]) => (!peerUid || p.to === peerUid) && now() - p.ts < 3 * 86400e3)
      .slice(0, 40);
    for (const [id, p] of items) {
      try { await App.sendObj(p.to, p.obj, id); } catch (e) { }
    }
    return items.length;
  },

  /** повторяем отправку, пока не пришло подтверждение доставки */
  retrySend(peerUid, obj, envId, delays = [6000, 16000]) {
    delays.forEach(d => setTimeout(async () => {
      if (App.acks.has(envId) || !App.me) return;
      try { await App.sendObj(peerUid, obj, envId); } catch (e) { }
    }, d));
  },

  /* ================= приём ================= */
  async onEnvelope(env) {
    let obj = null, fromUid = env.from || null;
    if (window.SOTA_DEBUG) console.log('[env]', env.id, 'from', fromUid, 'ct', (env.ct || '').length);

    // 1) отправитель известен по псевдониму — берём его ключ
    if (fromUid) {
      let peer = App.peerOf(fromUid);
      if ((!peer || !peer.pub) && env.fp) {
        // ключ пришёл прямо в конверте — расшифровка не зависит от поиска карточки
        const mb = await Crypto.mailboxFromPub(env.fp);
        peer = { uid: fromUid, name: App.me.dir[fromUid]?.name || fromUid, pub: env.fp, mailbox: mb };
        App.me.dir[fromUid] = { uid: fromUid, name: peer.name, pub: env.fp, mailbox: mb, seen: now() };
        Net.watchPresence(mb);
        App.save();
      }
      if ((!peer || !peer.pub)) {
        const card = App.me.dir[fromUid] || await Net.lookupKeycard(fromUid, 8000);
        if (card && card.pub) { App.me.dir[fromUid] = card; peer = card; }
      }
      if (peer && peer.pub) {
        obj = await App.openFrom(fromUid, env.ct);
        if (!obj) {
          // возможно это групповое сообщение
          for (const chatId in App.me.chats) {
            const chat = App.me.chats[chatId];
            if (chat.type === 'dm' || !chat.members[fromUid]) continue;
            const gk = await App.groupKey(chatId, false);
            if (!gk) continue;
            try {
              const o = await Crypto.openJSON(gk, env.ct);
              if (o && o.k === 'msg') { await App.onGroupMessage(chatId, o, env); return; }
            } catch (e) { }
          }
          return;
        }
      }
    }

    // 2) анонимный конверт: перебор ключей контактов (реле не знает автора)
    if (!obj) {
      for (const uid of Object.keys(App.me.contacts || {}).slice(0, 60)) {
        obj = await App.openFrom(uid, env.ct);
        if (obj) { fromUid = uid; break; }
      }
    }
    if (!obj) {
      for (const chatId in App.me.chats) {
        const chat = App.me.chats[chatId];
        if (chat.type === 'dm') continue;
        const gk = await App.groupKey(chatId, false);
        if (!gk) continue;
        try {
          const o = await Crypto.openJSON(gk, env.ct);
          if (o && o.k === 'msg') { await App.onGroupMessage(chatId, o, env); return; }
        } catch (e) { }
      }
      return;
    }
    if (window.SOTA_DEBUG) console.log('[env] open ok, k=', obj.k, 'from', fromUid);
    App.handleEnvelope({ from: fromUid, obj, direct: false });
  },

  async handleEnvelope({ from, obj }) {
    if (!obj || !obj.k) return;
    const peer = App.peerOf(from);
    if (!peer) return;

    if (obj.k === 'rtc') { await P2P.onSignal(from, obj); return; }
    if (obj.k === 'ack') { App.markDelivered(obj.id); return; }
    if (obj.k === 'msg') {
      App.pushMsg(obj.chatId, { id: obj.id || uid8(), from, ts: obj.ts || now(), text: obj.text, kind: obj.kind || 'text' });
      App.sendObj(from, { k: 'ack', id: obj.id }).catch(() => { });
      if (obj.chatId && !App.me.chats[obj.chatId]) {
        App.ensureDm(from, peer.name || from);
      }
      App.touchContact(from);
      if (App.activeChat === obj.chatId && App.route === 'chat') UI.renderMessages();
      App.save(); UI.paintNav(); return;
    }
    if (obj.k === 'contact') {
      const mailbox = peer.mailbox || await Crypto.mailboxFromPub(peer.pub);
      App.me.contacts[from] = {
        uid: from, name: obj.name || peer.name, pub: peer.pub, mailbox,
        addedAt: now(), status: 'accepted', frame: obj.frame || 'ring'
      };
      App.me.dir[from] = { uid: from, name: obj.name || peer.name, pub: peer.pub, frame: obj.frame || 'ring', seen: now() };
      Net.watchPresence(mailbox);
      App.touchContact(from, obj);
      App.save(); UI.paintNav(); toast(`Вас добавил ${obj.name || from}`);
      await App.sendObj(from, { k: 'contact-ok', name: App.me.name, frame: App.me.frame });
      return;
    }
    if (obj.k === 'contact-ok') { App.touchContact(from, obj); return; }
    if (obj.k === 'profile') {
      App.touchContact(from, obj);
      const c = App.me.contacts[from];
      if (c) { c.name = obj.name || c.name; c.frame = obj.frame || c.frame; c.bio = obj.bio; App.save(); }
      return;
    }
    if (obj.k === 'key') {
      // приглашение в чат/команду: расшифровываем групповой ключ
      try {
        const me = { uid: from, pub: peer.pub };
        const pk = await Crypto.pairKey(App.priv, await Crypto.importPub(peer.pub), 'wrap:' + obj.chatId);
        const raw = await Crypto.open(pk, obj.w);
        const gk = await Crypto.importRaw(raw);
        const chat = {
          id: obj.chatId, type: obj.type || 'group', name: obj.name || 'Чат',
          members: obj.members || {}, createdAt: now(), teamId: obj.teamId || null,
          gkEnc: await Crypto.sealText(App.master, b64u.enc(await Crypto.exportRaw(gk)))
        };
        App.me.chats[obj.chatId] = chat;
        if (!App.me.msgs[obj.chatId]) App.me.msgs[obj.chatId] = [];
        App.pushMsg(obj.chatId, { id: uid8(), from: 'sys', ts: now(), text: `Вас пригласили в «${chat.name}» (${peer.name || from})`, kind: 'sys' });
        App.save(); UI.paintNav(); toast('Приглашение в «' + chat.name + '»');
      } catch (e) { console.warn('key unpack', e); }
      return;
    }
    if (obj.k === 'mod') {
      App.applyModeration(obj, from);
      return;
    }
  },

  async onGroupMessage(chatId, obj, env) {
    App.pushMsg(chatId, { id: obj.id || uid8(), from: obj.from, ts: obj.ts || now(), text: obj.text, kind: obj.kind || 'text' });
    if (obj.from && obj.id) App.sendObj(obj.from, { k: 'ack', id: obj.id }).catch(() => { });
    if (App.activeChat === chatId && App.route === 'chat') UI.renderMessages();
    App.save(); UI.paintNav();
  },

  /** конверт, пришедший по прямому туннелю — расшифровываем на месте */
  async onDirect(peerUid, env) {
    if (!env || !env.ct) return;
    try {
      const obj = await App.openFrom(peerUid, env.ct);
      if (obj) App.handleEnvelope({ from: peerUid, obj, direct: true });
    } catch (e) { }
  },

  /* ================= контакты ================= */
  touchContact(uid, info) {
    const c = App.me.contacts[uid];
    if (!c) return;
    c.lastSeen = now();
    if (info && info.name) c.name = info.name;
    App.online[uid] = info && info.presence === false ? 0 : now();
    App.save();
  },

  async addContactByUid(rawUid) {
    const uid = String(rawUid || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (uid.length < 8) throw new Error('ID слишком короткий');
    if (uid === App.me.uid) throw new Error('Это ваш собственный ID');
    const card = App.me.dir[uid] || await Net.lookupKeycard(uid, 7000);
    if (!card || !card.pub) throw new Error('Узел не знает такой ID. Проверьте ID и соединение с реле.');
    App.me.dir[uid] = card;
    const mailbox = await Crypto.mailboxFromPub(card.pub);
    App.me.contacts[uid] = {
      uid, name: card.name || ('SOTA ' + uid.slice(0, 5)), pub: card.pub, mailbox,
      addedAt: now(), status: 'pending', frame: card.frame || 'ring', bio: ''
    };
    App.save();
    await App.sendObj(uid, { k: 'contact', name: App.me.name, frame: App.me.frame });
    Net.watchPresence(mailbox);
    setTimeout(async () => {
      const c = App.me && App.me.contacts[uid];
      if (c && c.status === 'pending') {
        await App.sendObj(uid, { k: 'contact', name: App.me.name, frame: App.me.frame }).catch(() => { });
      }
    }, 9000);
    toast('Запрос отправлен: ' + (card.name || uid));
    UI.paintNav();
    return App.me.contacts[uid];
  },

  pubXY(pub) { return pub ? { kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y } : null; },

  keycard() {
    return {
      uid: App.me.uid, name: App.me.name, pub: App.me.pub,
      frame: App.me.frame, ed: App.me.edPubHex, t: now()
    };
  },

  publishKeycard() { Net.publishKeycard(App.keycard()); },

  republishAccount() { Promise.resolve(App.publishAccount()).catch(() => { }); },

  onKeycard(card) {
    if (!card || !card.uid || !card.pub) return;
    App.me.dir[card.uid] = { uid: card.uid, name: card.name, pub: card.pub, frame: card.frame, seen: now() };
    App.save();
  },

  watchAllPresence() {
    Object.values(App.me.contacts || {}).forEach(c => c.mailbox && Net.watchPresence(c.mailbox));
  },

  onPresence(p) {
    if (!p || !p.uid) return;
    const was = App.online[p.uid];
    App.online[p.uid] = p.s === 'on' ? now() : 0;
    if (p.s === 'on' && (!was || now() - was > 90000)) {
      clearTimeout(App._flushT[p.uid]);
      App._flushT[p.uid] = setTimeout(() => { App.flushPending(p.uid).catch(() => { }); }, 1800);
    }
    // не перерисовываем беседу целиком из-за присутствия — только подпись «в сети»
    if (App.route === 'people') UI.render();
    else if (App.route === 'chat') { UI.paintChatSub(); UI.paintLeft(); }
  },

  isOnline(uid) {
    if (uid === BOT.uid) return true;
    const t = App.online[uid];
    return !!t && now() - t < 70000;
  },

  /* ================= чаты ================= */
  ensureDm(peerUid, name) {
    const id = 'dm_' + [App.me.uid, peerUid].sort().join('_');
    if (!App.me.chats[id]) {
      const peer = App.peerOf(peerUid) || {};
      App.me.chats[id] = {
        id, type: 'dm', name: name || peer.name || peerUid, peerUid, createdAt: now(),
        members: { [App.me.uid]: { role: 'owner', perms: { ...PERM_DEF } }, [peerUid]: { role: 'member', perms: { ...PERM_DEF } } }
      };
      App.me.msgs[id] = App.me.msgs[id] || [];
      App.save();
    }
    return App.me.chats[id];
  },

  dmIdFor(peerUid) { return 'dm_' + [App.me.uid, peerUid].sort().join('_'); },

  openChat(chatId) {
    App.activeChat = chatId; App.route = 'chat';
    App.me.msgs[chatId] = App.me.msgs[chatId] || [];
    App.markRead(chatId);
    // лениво поднимаем прямой туннель
    const chat = App.me.chats[chatId];
    if (chat && chat.type === 'dm' && chat.peerUid && chat.peerUid !== BOT.uid) P2P.open(chat.peerUid).catch(() => { });
    if (chat && chat.type !== 'dm') {
      Object.keys(chat.members || {}).forEach(u => { if (u !== App.me.uid && u !== BOT.uid) P2P.open(u).catch(() => { }); });
    }
    UI.render(); UI.scrollBottom();
  },

  groupKeyOf: {},
  async groupKey(chatId, create) {
    if (App.groupKeyOf[chatId]) return App.groupKeyOf[chatId];
    const chat = App.me.chats[chatId];
    if (!chat) return null;
    if (chat.gkEnc) {
      try {
        const raw = b64u.dec(await Crypto.openText(App.master, chat.gkEnc));
        const gk = await Crypto.importRaw(raw);
        App.groupKeyOf[chatId] = gk; return gk;
      } catch (e) { }
    }
    if (!create) return null;
    const gk = await Crypto.newGroupKey();
    chat.gkEnc = await Crypto.sealText(App.master, b64u.enc(await Crypto.exportRaw(gk)));
    App.groupKeyOf[chatId] = gk;
    App.save();
    return gk;
  },

  async createChat({ type, name, memberUids, teamId }) {
    const chatId = (type === 'dm' ? 'dm_' : 'g_') + uid8();
    const chat = {
      id: chatId, type, name: name || 'Новый чат', createdAt: now(), teamId: teamId || null,
      members: { [App.me.uid]: { role: 'owner', perms: { write: true, invite: true, pin: true, manage: true } } }
    };
    (memberUids || []).forEach(u => {
      chat.members[u] = { role: 'member', perms: { ...PERM_DEF } };
    });
    App.me.chats[chatId] = chat;
    App.me.msgs[chatId] = [];
    await App.groupKey(chatId, true);
    App.save();
    for (const u of (memberUids || [])) await App.sendKey(chatId, u);
    return chat;
  },

  async sendKey(chatId, uid) {
    const chat = App.me.chats[chatId];
    const peer = App.peerOf(uid);
    if (!peer || !peer.pub) return;
    const gk = await App.groupKey(chatId, true);
    const pk = await Crypto.pairKey(App.priv, await Crypto.importPub(peer.pub), 'wrap:' + chatId);
    const w = await Crypto.seal(pk, await Crypto.exportRaw(gk));
    await App.sendObj(uid, {
      k: 'key', chatId, type: chat.type, name: chat.name, teamId: chat.teamId,
      members: chat.members, w
    });
  },

  async addMember(chatId, uid) {
    const chat = App.me.chats[chatId];
    const myRole = chat.members[App.me.uid];
    const canInvite = myRole.perms && myRole.perms.invite || ['owner', 'admin'].includes(myRole.role);
    if (!canInvite) throw new Error('Нет права приглашать');
    const peer = App.peerOf(uid);
    if (!peer) throw new Error('Нет такого контакта');
    chat.members[uid] = { role: 'member', perms: { ...PERM_DEF } };
    App.save();
    await App.sendKey(chatId, uid);
    App.pushMsg(chatId, { id: uid8(), from: 'sys', ts: now(), text: `Добавлен участник ${peer.name || uid}`, kind: 'sys' });
    App.save(); UI.render();
  },

  removeMember(chatId, uid) {
    const chat = App.me.chats[chatId];
    if (!chat) return;
    delete chat.members[uid];
    App.pushMsg(chatId, { id: uid8(), from: 'sys', ts: now(), text: `Участник ${uid} удалён`, kind: 'sys' });
    App.save(); UI.render();
  },

  setMemberRole(chatId, uid, role) {
    const chat = App.me.chats[chatId];
    if (!chat || !chat.members[uid]) return;
    chat.members[uid].role = role;
    chat.members[uid].perms = role === 'admin'
      ? { write: true, invite: true, pin: true, manage: true }
      : role === 'member' ? { ...PERM_DEF } : { write: false, invite: false, pin: false, manage: false };
    App.save(); UI.render();
  },

  togglePerm(chatId, uid, perm) {
    const chat = App.me.chats[chatId];
    if (!chat || !chat.members[uid]) return;
    chat.members[uid].perms[perm] = !chat.members[uid].perms[perm];
    App.save(); UI.render();
  },

  canWrite(chatId) {
    const chat = App.me.chats[chatId];
    if (!chat) return false;
    if (chat.type === 'channel') { const m = chat.members[App.me.uid]; return m && ['owner', 'admin'].includes(m.role); }
    const m = chat.members[App.me.uid];
    return !!(m && m.perms.write);
  },

  /* ================= сообщения ================= */
  pushMsg(chatId, msg) {
    App.me.msgs[chatId] = App.me.msgs[chatId] || [];
    if (msg.id && App.me.msgs[chatId].some(m => m.id === msg.id)) return;
    App.me.msgs[chatId].push(msg);
    if (App.me.msgs[chatId].length > 800) App.me.msgs[chatId] = App.me.msgs[chatId].slice(-600);

    const active = App.activeChat === chatId && App.route === 'chat' && document.visibilityState === 'visible';
    if (!active && msg.from !== App.me.uid && msg.kind !== 'sys') {
      App.me.unread = App.me.unread || {};
      App.me.unread[chatId] = (App.me.unread[chatId] || 0) + 1;
      try { UI.onIncoming(chatId); } catch (e) { }
    }
  },

  unreadCount(chatId) { return (App.me && App.me.unread && App.me.unread[chatId]) || 0; },
  unreadTotal() {
    if (!App.me || !App.me.unread) return 0;
    return Object.values(App.me.unread).reduce((a, b) => a + b, 0);
  },
  markRead(chatId) {
    if (!App.me || !App.me.unread || !App.me.unread[chatId]) return;
    delete App.me.unread[chatId];
    App.save();
    try { UI.paintNav(); } catch (e) { }
  },

  setDraft(chatId, text) {
    if (!App.me) return;
    App.me.drafts = App.me.drafts || {};
    if (text && text.trim()) App.me.drafts[chatId] = text;
    else delete App.me.drafts[chatId];
    App.save();
  },
  getDraft(chatId) { return (App.me && App.me.drafts && App.me.drafts[chatId]) || ''; },

  markDelivered(id) {
    if (!App.me || !id) return;
    App.acks.add(id);
    App.dropPending(id);
    for (const cid in App.me.msgs) {
      const m = App.me.msgs[cid].find(x => x.id === id);
      if (m && m.st !== 'delivered') {
        m.st = 'delivered';
        App.save();
        if (App.activeChat === cid && App.route === 'chat') UI.renderMessages();
        return;
      }
    }
  },

  async sendMessage(chatId, text) {
    text = (text || '').trim();
    if (!text) return;
    const chat = App.me.chats[chatId];
    if (!chat) return;
    if (!App.canWrite(chatId)) { toast('У вас нет права писать в этом чате'); return; }
    if (App.isTimedOut()) { toast('Таймаут: отправка сообщений недоступна'); return; }

    const msg = { id: uid8(), from: App.me.uid, ts: now(), text, kind: 'text', st: 'sending' };
    App.pushMsg(chatId, msg);
    App.setDraft(chatId, '');
    App.save(); UI.renderMessages(); UI.scrollBottom(true);

    const payload = { k: 'msg', id: msg.id, chatId, text, ts: msg.ts, from: App.me.uid, name: App.me.name };
    if (chat.type === 'dm') {
      const peerUid = chat.peerUid;
      if (peerUid === BOT.uid) { msg.st = 'delivered'; App.save(); App.botReply({ k: 'msg', text, chatId }); return; }
      await App.sendObj(peerUid, payload, msg.id);
      App.addPending(peerUid, payload, msg.id);
      App.retrySend(peerUid, payload, msg.id);
    } else {
      const gk = await App.groupKey(chatId, true);
      const ct = await Crypto.sealJSON(gk, payload);
      for (const uid of Object.keys(chat.members)) {
        if (uid === App.me.uid || uid === BOT.uid) continue;
        if (!chat.members[uid].perms) continue;
        await App.sendRaw(uid, { ct, id: msg.id + '_' + uid.slice(0, 4) });
      }
    }
  },

  botReply(obj) {
    const chatId = obj.chatId || App.dmIdFor(BOT.uid);
    const replies = [
      'Привет! Я локальный бот Соты — работаю даже без сети. Напиши «меню», чтобы увидеть подсказки.',
      'Сота — это P2P-мессенджер: сообщения шифруются на устройстве (AES-256-GCM) и летят на 4–5 независимых публичных реле. Реле видят только набор байт.',
      'Проверь вкладку «Сеть»: там видно, к каким узлам ты подключён и сколько туннелей открыто напрямую.',
      'Правила приложения задаёт админ: «Админ-панель → Правила». Они разлетаются на реле и видны всем.',
      'Меню: «ID» — как тебя найти, «сеть» — состояние реле, «правила» — правила, «рамки» — рамки аватара.'
    ];
    const t = (obj.text || '').toLowerCase();
    let answer;
    if (t.includes('id')) answer = 'Твой ID: ' + App.me.uid + '. Друг вводит его в «Люди → Добавить по ID».';
    else if (t.includes('сеть') || t.includes('реле')) answer = 'Реле: ' + Net.status().up + '/' + Net.status().total + ' онлайн, прямых туннелей: ' + P2P.openCount() + '.';
    else if (t.includes('правил')) answer = App.DB.rules && App.DB.rules.text ? App.DB.rules.text : 'Правила пока не заданы. Админ задаёт их в админ-панели.';
    else answer = replies[Math.floor(Math.random() * replies.length)];
    setTimeout(() => {
      App.pushMsg(chatId, { id: uid8(), from: BOT.uid, ts: now(), text: answer, kind: 'text' });
      App.save();
      if (App.activeChat === chatId) { UI.renderMessages(); UI.scrollBottom(); }
    }, 380);
  },

  /* ================= команды ================= */
  createTeam(name, icon) {
    const id = 'team_' + uid8();
    App.me.teams[id] = { id, name: name || 'Команда', icon: icon || '', createdAt: now(), chatIds: [] };
    App.save();
    return App.me.teams[id];
  },
  teamAddChat(teamId, chatId) {
    const t = App.me.teams[teamId];
    if (!t) return;
    if (!t.chatIds.includes(chatId)) t.chatIds.push(chatId);
    App.me.chats[chatId].teamId = teamId;
    App.save();
  },

  /* ================= админ: модерация ================= */
  isTimedOut(uid) {
    const a = App.DB.accounts[uid || App.me.uid];
    if (a) return a.status === 'timeout' && a.until > now();
    const m = App.me.mods[uid || App.me.uid];
    return !!(m && m.status === 'timeout' && m.until > now());
  },
  amBlocked() {
    const m = App.me.mods[App.me.uid];
    if (m && m.status === 'blocked') return m;
    return null;
  },

  async moderate({ action, target, reason, hours }) {
    if (!App.isAdmin()) throw new Error('Нужны права администратора');
    const acc = App.DB.accounts[target];
    const until = action === 'timeout' ? now() + (hours || 1) * 3600e3 : 0;
    const newStatus = action === 'unblock' ? 'active' : action === 'block' ? 'blocked' : 'timeout';
    if (acc) {
      acc.status = newStatus;
      acc.reason = reason || '';
      acc.until = until;
    }
    const payload = {
      k: 'mod', id: uid8(), action, target, reason: reason || '', until,
      by: App.me.uid, byName: App.me.name, ts: now()
    };
    const sig = App.edPriv ? await Crypto.signWith(App.edPriv, JSON.stringify([action, target, reason || '', until, now()])) : null;
    payload.sig = sig;
    // уведомить всех известных узлу пользователей
    const targets = new Set([...Object.keys(App.me.contacts || {}), ...Object.keys(App.me.dir || {})]);
    for (const u of targets) { if (u === App.me.uid) continue; await App.sendObj(u, payload).catch(() => { }); }
    if (target !== App.me.uid) await App.sendObj(target, payload).catch(() => { });
    App.applyModeration({ ...payload, verified: !!sig }, App.me.uid);
    const txt = action === 'unblock' ? 'разблокировка' : action === 'timeout' ? 'таймаут' : 'блокировка';
    App._audit(action, target, `${txt} · причина: ${reason || '—'}`, App.me.uid);
    App.save();
  },

  applyModeration(mod, fromUid) {
    if (!mod || !mod.target) return;
    const allowed = fromUid === App.me.uid || App.isAdmin(fromUid) || App.me.contacts[fromUid]?.role === 'admin';
    if (!allowed) return;
    const rec = { status: mod.action === 'unblock' ? 'active' : mod.action === 'block' ? 'blocked' : mod.action === 'timeout' ? 'timeout' : mod.action, reason: mod.reason, until: mod.until || 0, by: fromUid, ts: mod.ts || now() };
    if (mod.target === App.me.uid) {
      App.me.mods[App.me.uid] = rec;
      App.save();
      if (rec.status === 'blocked') UI.blockedScreen(rec);
      return;
    }
    const acc = App.DB.accounts[mod.target];
    if (acc) { acc.status = rec.status; acc.reason = rec.reason; acc.until = rec.until; }
    const c = App.me.contacts[mod.target];
    if (c) c.mod = rec;
    App.save();
    App._audit('mod-in', mod.target, (rec.status === 'blocked' ? 'блокировка' : rec.status === 'timeout' ? 'таймаут' : 'разблокировка') + ' от ' + (mod.byName || fromUid), fromUid);
  },

  setRole(uid, role) {
    if (!App.isOwner()) throw new Error('Только владелец может менять роли');
    const a = App.DB.accounts[uid];
    if (!a) throw new Error('Нет такого аккаунта на устройстве');
    if (a.uid === App.me.uid) throw new Error('Нельзя менять свою роль');
    a.role = role;
    App._audit('role', uid, 'роль → ' + ROLES[role], App.me.uid);
    App.save();
  },

  issueBadge(uid, badge) {
    if (!App.isAdmin()) throw new Error('Нужны права администратора');
    const a = App.DB.accounts[uid];
    if (a) { a.badges = a.badges || []; if (!a.badges.includes(badge)) a.badges.push(badge); }
    const c = App.me.contacts[uid];
    if (c) { c.badges = c.badges || []; if (!c.badges.includes(badge)) c.badges.push(badge); }
    App._audit('badge', uid, 'выдан значок ' + badge, App.me.uid);
    App.save();
  },

  revokeBadge(uid, badge) {
    if (!App.isAdmin()) return;
    const a = App.DB.accounts[uid];
    if (a && a.badges) a.badges = a.badges.filter(b => b !== badge);
    App.save();
  },

  saveRules(text) {
    if (!App.isAdmin()) throw new Error('Нужны права администратора');
    const obj = { text, updatedAt: now(), by: App.me.uid, byName: App.me.name, v: 1 };
    App.DB.rules = obj;
    App.save();
    Net.publishRules(obj);
    App._audit('rules', 'global', 'обновлены правила (' + text.length + ' симв.)', App.me.uid);
    return obj;
  },

  onRules(obj) {
    if (!obj || typeof obj.text !== 'string') return;
    if (App.DB.rules && App.DB.rules.updatedAt > obj.updatedAt) return;
    App.DB.rules = obj;
    App.save();
    if (App.route === 'admin' || App.route === 'about') UI.render();
  },

  _audit(action, target, note, by) {
    App.DB.audit.unshift({ ts: now(), action, target, note, by: by || (App.me && App.me.uid) });
    if (App.DB.audit.length > 300) App.DB.audit.length = 300;
  },

  /* ================= обслуживание ================= */
  exportBackup() {
    const data = { exportedAt: now(), me: App.me.uid, accounts: {} };
    for (const uid in App.DB.accounts) {
      const a = App.DB.accounts[uid];
      data.accounts[uid] = a; // ключи внутри зашифрованы паролем — безопасно
    }
    return JSON.stringify(data, null, 1);
  },
  importBackup(json) {
    const d = JSON.parse(json);
    if (!d.accounts) throw new Error('Неверный формат файла');
    Object.assign(App.DB.accounts, d.accounts);
    App.save();
  }
};
