/* ============================================================
   SOTA · 04 · слой сети: «слепые» распределённые реле
   Один и тот же шифротекст летит на 4–5 независимых публичных
   MQTT-узлов. Узлы видят только случайный mailbox-тег и байты.
   ============================================================ */
'use strict';

const DEFAULT_BROKERS = [
  { url: 'wss://broker.emqx.io:8084/mqtt', name: 'EMQX · Франкфурт' },
  { url: 'wss://broker.hivemq.com:8884/mqtt', name: 'HiveMQ · Амстердам' },
  { url: 'wss://public.cloud.shiftr.io:443', name: 'Shiftr · 443, обходит блокировки', user: 'public', pass: 'public' },
  { url: 'wss://broker-cn.emqx.io:8084/mqtt', name: 'EMQX · Азия' },
  { url: 'wss://test.mosquitto.org:8081/mqtt', name: 'Mosquitto · Лондон', slow: true }
];

// дополнительных публичных узлов с валидным сертификатом, кроме списка выше, нет:
// вместо них при нуле подключений приложение само переподключается заново
const EXTRA_BROKERS = [];

const Net = {
  brokers: [],
  me: null,
  handlers: new Set(),
  watching: new Set(),
  localBus: null,
  started: false,
  lastInbound: 0,
  rulesObj: null,
  keycardFn: null,
  stats: { sent: 0, recv: 0, dup: 0 },
  seen: new Set(),

  topic: {
    inbox: mb => `sota/v1/i/${mb}`,
    presence: mb => `sota/v1/p/${mb}`,
    keycard: uid => `sota/v1/k/${uid}`,
    rules: () => `sota/v1/rules`,
    account: uid => `sota/v1/a/${uid}`
  },

  /* ---------- lifecycle ---------- */
  async start(me, opts = {}) {
    Net.me = me;
    Net.started = true;
    const saved = Store.read();
    const list = (saved && saved.settings && saved.settings.brokers) || DEFAULT_BROKERS;
    Net.brokers = list.map(b => ({ ...b, state: 'idle', client: null, retry: 0, lastErr: '' }));
    Net.brokers.forEach(b => Net._connect(b));
    Net._initLocal();
    Net._presenceLoop();
    Net.requestRules();
    clearTimeout(Net._fallbackT);
    Net._fallbackT = setTimeout(() => {
      if (!Net.started) return;
      if (Net.brokers.some(x => x.state === 'up')) return;
      // ни один узел не поднялся — вторая волна подключений «с чистого листа»
      Net.brokers.forEach(b => { b.retry = 0; });
      Net.check();
      Net._escalated = (Net._escalated || 0) + 1;
    }, 9000);
    Net._emitState(true);
  },

  stop() {
    Net.handlers.clear ? Net.handlers.clear() : null;
    Net.seen = new Set(); Net.watching = new Set();
    Net.brokers.forEach(b => { try { b.client && b.client.close(); } catch (e) { } });
    Net.brokers = [];
    Net.started = false;
    clearInterval(Net._pT);
    clearTimeout(Net._fallbackT);
  },

  status() {
    const up = Net.brokers.filter(b => b.state === 'up').length;
    return { up, total: Net.brokers.length, direct: P2P.openCount() };
  },

  _connect(b) {
    if (!Crypto.ok || !Net.me) return;
    b.state = 'connecting';
    b.tries = (b.tries || 0) + 1;
    const c = new MqttClient(b.url, {
      timeout: 8000,
      // стабильный clientId = стабильная MQTT-сессия: пока сессия жива на узле,
      // QoS1-сообщения копятся для офлайн-получателя и выдаются при подключении
      clientId: 'sota-' + Net.me.uid + '-' + ((Store.read()?.settings?.device) || 'dev0'),
      keepalive: 45,
      clean: false,
      username: b.user || null,
      password: b.pass || null,
      will: {
        topic: Net.topic.presence(Net.me.mailbox),
        payload: JSON.stringify({ s: 'off', t: now(), uid: Net.me.uid })
      },
      onState: (s, _c, msg) => {
          b.state = s === 'up' ? 'up' : 'down';
        if (window.SOTA_DEBUG) console.log('[relay]', b.name, s, msg || '');
        if (s === 'up') {
          b.retry = 0;
          b.client.subscribe(Net.topic.inbox(Net.me.mailbox), 1);
          b.client.subscribe(Net.topic.rules(), 0);
          if (Net.me) b.client.subscribe(Net.topic.account(Net.me.uid), 0);
          Net.watching.forEach(mb => b.client.subscribe(Net.topic.presence(mb), 0));
          if (Net.me && Net.keycardFn) {
            b.client.publish(Net.topic.keycard(Net.me.uid), JSON.stringify(Net.keycardFn()), { qos: 1, retain: true });
            if (Net.rulesObj) b.client.publish(Net.topic.rules(), JSON.stringify(Net.rulesObj), { qos: 1, retain: true });
          }
          Net.presence('on');
          Net.requestRules();
        } else if (msg === 'manual') {
          b.state = 'down';
        } else {
          b.state = 'down';
          const RU = { timeout: 'нет ответа 8 с', closed: 'узел закрыл соединение', 'ws error': 'сеть недоступна', 'send connect fail': 'не отправился CONNECT' };
          b.lastErr = RU[msg] || (msg || 'ошибка');
          b.downAt = now();
          Net._scheduleRetry(b);
        }
        Net._emitState();
      },
      onMessage: (topic, payload) => Net._onWire(topic, payload, b)
    });
    b.client = c;
    c.connect().catch(e => {
      b.state = 'down'; b.lastErr = (e && e.message) || 'ошибка';
      Net._scheduleRetry(b); Net._emitState();
    });
  },

  check() {
    Net.brokers.forEach(b => {
      try { b.client && b.client.close(); } catch (e) { }
      b.state = 'idle'; b.lastErr = '';
      Net._connect(b);
    });
    Net._sig = '';
    Net._emitState(true);
  },

  // одно событие изменения состояния (без «моргания» при каждой попытке)
  _sig: '',
  _emitState(force) {
    const sig = Net.brokers.map(b => b.state + (b.lastErr ? '!' : '')).join('|') + '#' + Net.status().up + '/' + Net.brokers.length;
    if (!force && sig === Net._sig) return;
    Net._sig = sig;
    Net.emit('state', Net.status());
  },

  _scheduleRetry(b) {
    if (!Net.started) return;
    b.retry = Math.min(b.retry + 1, 8);
    const delay = Math.min(900 * Math.pow(1.55, b.retry), 12000);
    setTimeout(() => { if (Net.started) Net._connect(b); }, delay);
  },

  /* ---------- локальная шина (демо на одном устройстве / вкладки) ---------- */
  _initLocal() {
    try { Net.localBus = new BroadcastChannel('sota-relay'); Net.localBus.onmessage = ev => Net._onEnvelope(ev.data); }
    catch (e) { Net.localBus = null; }
  },

  /* ---------- приём ---------- */
  _onWire(topic, payload) {
    if (window.SOTA_DEBUG) console.log('[wire]', topic, payload.byteLength);
    let txt;
    try { txt = dec.decode(payload); } catch (e) { return; }
    if (!txt || txt[0] !== '{') return;
    let obj; try { obj = JSON.parse(txt); } catch (e) { return; }

    if (topic === Net.topic.rules()) { Net.emit('rules', obj); return; }
    if (topic.startsWith('sota/v1/k/')) { Net.emit('keycard', obj); return; }
    if (topic.startsWith('sota/v1/i/')) {
      if (!obj.id || Net.seen.has(obj.id)) { Net.stats.dup++; return; }
      Net.seen.add(obj.id);
      if (Net.seen.size > 4000) Net.seen = new Set([...Net.seen].slice(-2000));
      Net.lastInbound = now();
      Net.stats.recv++;
      Net._onEnvelope(obj);
      return;
    }
    if (topic.startsWith('sota/v1/a/')) {
      if (obj.want) {
        // кто-то ищет запись — если это мой uid, переопубликуем
        if (Net.me && Net.accountFn && topic === Net.topic.account(Net.me.uid)) Net.accountFn();
        return;
      }
      if (obj.ct) { Net.emit('account', obj); return; }
      return;
    }
    if (topic.startsWith('sota/v1/p/')) { Net.emit('presence', obj); return; }
  },

  _onEnvelope(env) {
    // env = { id, to, from?, ts, ct }  — ct нельзя прочитать реле
    if (env.to !== Net.me.mailbox) return;
    Net.emit('envelope', env);
  },

  /* ---------- отправка ---------- */
  _budget: 0, _budgetTs: 0,
  _allow() {
    const t = now();
    if (t - Net._budgetTs > 1000) { Net._budgetTs = t; Net._budget = 0; }
    Net._budget++;
    return Net._budget <= 12;   // защита от лимитов публичных брокеров
  },

  async send(toMailbox, env, { retain = false } = {}) {
    env.id = env.id || uid8();
    env.to = toMailbox;
    env.ts = env.ts || now();
    const wire = JSON.stringify(env);
    let ok = 0;
    if (!Net._allow()) {                     // превысили бюджет пакетов — придержим
      await new Promise(r => setTimeout(r, 900));
    }
    for (const b of Net.brokers) {
      if (b.state === 'up' && b.client) { if (b.client.publish(Net.topic.inbox(toMailbox), wire, { qos: 1, retain })) ok++; }
    }
    if (Net.localBus) { try { Net.localBus.postMessage(env); ok++; } catch (e) { } }
    Net.stats.sent++;
    Net._emitState();
    return ok;
  },

  publishKeycard(card) {
    const wire = JSON.stringify(card);
    Net.brokers.forEach(b => b.state === 'up' && b.client && b.client.publish(Net.topic.keycard(card.uid), wire, { qos: 1, retain: true }));
  },

  publishRules(rulesObj) {
    Net.rulesObj = rulesObj;
    const wire = JSON.stringify(rulesObj);
    Net.brokers.forEach(b => b.state === 'up' && b.client && b.client.publish(Net.topic.rules(), wire, { qos: 1, retain: true }));
  },

  requestRules() {
    Net.brokers.forEach(b => b.state === 'up' && b.client && b.client.publish(Net.topic.rules(), JSON.stringify({ want: 1 }), { qos: 0 }));
  },

  /* ---------- аккаунт на реле (зашифрованная запись) ---------- */
  publishAccount(rec) {
    const wire = JSON.stringify(rec);
    let n = 0;
    Net.brokers.forEach(b => {
      if (b.state === 'up' && b.client && b.client.publish(Net.topic.account(rec.uid), wire, { qos: 1, retain: true })) n++;
    });
    return n;
  },

  // достаём запись аккаунта ДО входа: отдельные лёгкие подключения
  async fetch(uid, timeout = 9000) {
    const topic = Net.topic.account(uid);
    return new Promise(resolve => {
      let done = false;
      const clients = [];
      const finish = r => {
        if (done) return; done = true;
        clearTimeout(timer);
        clients.forEach(c => { try { c.close(); } catch (e) { } });
        resolve(r);
      };
      const timer = setTimeout(() => finish(null), timeout);
      const list = Net.brokers.length ? Net.brokers : DEFAULT_BROKERS;
      for (const b of list) {
        const c = new MqttClient(b.url, {
          clientId: 'sota-lookup-' + uid8(),
          keepalive: 30, clean: true, timeout: 7000,
          username: b.user || null, password: b.pass || null,
          onState: (st) => {
            if (st === 'up') {
              c.subscribe(topic, 0);
              c.publish(topic, JSON.stringify({ want: 1 }), { qos: 0 });
            }
          },
          onMessage: (t, payload) => {
            if (t !== topic) return;
            let o; try { o = JSON.parse(dec.decode(payload)); } catch (e) { return; }
            if (o && o.ct) finish(o);
          }
        });
        clients.push(c);
        c.connect().catch(() => { });
      }
    });
  },

  /* ---------- присутствие ---------- */
  presence(state) {
    if (!Net.me) return;
    const msg = JSON.stringify({ s: state, t: now(), uid: Net.me.uid, ed: Crypto.ed.ok ? Crypto.ed.pubHex : null });
    Net.brokers.forEach(b => b.state === 'up' && b.client && b.client.publish(Net.topic.presence(Net.me.mailbox), msg, { qos: 0, retain: true }));
  },

  _presenceLoop() {
    clearInterval(Net._pT);
    Net._pT = setInterval(() => {
      if (!Net.started) return;
      Net.presence('on');
      P2P.tick();
    }, 24000);
  },

  /* ---------- поиск карточки ключа по uid ---------- */
  lookupKeycard(uid, timeout = 6000) {
    return new Promise(resolve => {
      let done = false;
      const h = obj => { if (obj && obj.uid === uid) { done = true; Net.handlers.delete(h); resolve(obj); } };
      Net.handlers.add(h);
      Net.brokers.forEach(b => {
        if (b.state !== 'up' || !b.client) return;
        b.client.subscribe(Net.topic.keycard(uid), 0);
        b.client.publish(Net.topic.keycard(uid), JSON.stringify({ want: 1 }), { qos: 0 });
      });
      setTimeout(() => { if (!done) { Net.handlers.delete(h); resolve(null); } }, timeout);
    });
  },

  /* ---------- наблюдение за присутствием контактов ---------- */
  watchPresence(mailbox) {
    if (!mailbox || Net.watching.has(mailbox)) return;
    Net.watching.add(mailbox);
    Net.brokers.forEach(b => { if (b.state === 'up' && b.client) b.client.subscribe(Net.topic.presence(mailbox), 0); });
  },
  clearWatching() { Net.watching = new Set(); },

  /* ---------- шина событий ---------- */
  emit(type, data) { Net.handlers.forEach(h => { try { h(data, type); } catch (e) { } }); },
  on(fn) { Net.handlers.add(fn); return () => Net.handlers.delete(fn); }
};
