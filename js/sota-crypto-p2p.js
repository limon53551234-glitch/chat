// ============================================================================
// SOTA CRYPTO & P2P MESH ENGINE v4.0
// - 5 MQTT-over-WSS Relays + 3 Port-443 Nostr Relays + Custom User Relays
// - Retained State + Outbox Queue + Direct WebRTC Data & 1-on-1 / Room Audio
// ============================================================================
(function (global) {
  'use strict';

  const P = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEFFFFFC2Fn;
  const N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141n;
  const GX = 0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798n;
  const GY = 0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8n;

  function mod(a, b = P) { const r = a % b; return r >= 0n ? r : b + r; }
  function powMod(base, exp, m = P) {
    let res = 1n, b = mod(base, m), e = exp;
    while (e > 0n) { if (e & 1n) res = (res * b) % m; b = (b * b) % m; e >>= 1n; }
    return res;
  }
  function invMod(a, m = P) { return powMod(a, m - 2n, m); }

  class Point {
    constructor(x, y) { this.x = x; this.y = y; }
    static get ZERO() { return new Point(null, null); }
    isZero() { return this.x === null; }
    double() {
      if (this.isZero() || this.y === 0n) return Point.ZERO;
      const s = mod(3n * this.x * this.x * invMod(2n * this.y));
      const nx = mod(s * s - 2n * this.x);
      return new Point(nx, mod(s * (this.x - nx) - this.y));
    }
    add(o) {
      if (this.isZero()) return o;
      if (o.isZero()) return this;
      if (this.x === o.x) return this.y === o.y ? this.double() : Point.ZERO;
      const s = mod((o.y - this.y) * invMod(o.x - this.x));
      const nx = mod(s * s - this.x - o.x);
      return new Point(nx, mod(s * (this.x - nx) - this.y));
    }
    mul(k) {
      let n = mod(k, N), res = Point.ZERO, cur = this;
      while (n > 0n) { if (n & 1n) res = res.add(cur); cur = cur.double(); n >>= 1n; }
      return res;
    }
  }
  const G = new Point(GX, GY);

  const enc = new TextEncoder();
  const dec = new TextDecoder();

  function bytesToHex(u8) { return Array.from(u8, b => b.toString(16).padStart(2, '0')).join(''); }
  function hexToBytes(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
    return out;
  }
  function bytesToBigInt(u8) { return BigInt('0x' + (bytesToHex(u8) || '0')); }
  function bigIntTo32Bytes(num) { return hexToBytes(num.toString(16).padStart(64, '0')); }
  function concatBytes(...arrs) {
    const len = arrs.reduce((s, a) => s + a.length, 0);
    const out = new Uint8Array(len);
    let off = 0;
    for (const a of arrs) { out.set(a, off); off += a.length; }
    return out;
  }
  function toUrlBase64(u8) {
    let bin = '';
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function pubToUserId(pubHex) {
    const alph = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const b = hexToBytes(pubHex);
    let out = 'IP_';
    for (let i = 0; i < 13; i++) out += alph[b[i] % alph.length];
    return out;
  }

  async function sha256Bytes(data) {
    const buf = data instanceof Uint8Array ? data : enc.encode(String(data));
    return new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  }

  async function taggedHash(tag, msgBytes) {
    const th = await sha256Bytes(tag);
    return sha256Bytes(concatBytes(th, th, msgBytes));
  }

  async function deriveAccountKeypair(username, password) {
    const cleanUser = username.trim().toLowerCase().replace(/^@/, '');
    const saltStr = 'sota-mesh-account-v1:' + cleanUser;
    let privBytes = null;
    if (global.SotaAndroid && typeof global.SotaAndroid.deriveKeyHex === 'function') {
      try {
        const hex = global.SotaAndroid.deriveKeyHex(password, saltStr);
        if (hex && hex.length === 64) privBytes = hexToBytes(hex);
      } catch (_) {}
    }
    if (!privBytes) {
      const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', salt: enc.encode(saltStr), iterations: 60000, hash: 'SHA-256' },
        baseKey, 256
      );
      privBytes = new Uint8Array(bits);
      privBytes[0] &= 0x7f;
      privBytes[31] |= 0x01;
    }
    const d0 = bytesToBigInt(privBytes);
    const Ppt = G.mul(d0);
    const pubHex = bigIntTo32Bytes(Ppt.x).reduce((s, b) => s + b.toString(16).padStart(2, '0'), '');
    const fpHash = await sha256Bytes(hexToBytes(pubHex));
    const relayTag = toUrlBase64(fpHash.slice(0, 16));
    return {
      username: cleanUser,
      privHex: bytesToHex(privBytes),
      pubHex,
      userId: pubToUserId(pubHex),
      relayTag,
      fingerprint: bytesToHex(fpHash.slice(0, 6)).toUpperCase().match(/.{1,4}/g).join('-')
    };
  }

  function liftX(xBig) {
    if (xBig <= 0n || xBig >= P) return null;
    const c = mod(powMod(xBig, 3n) + 7n);
    const y = powMod(c, (P + 1n) / 4n);
    if (mod(y * y) !== c) return null;
    return new Point(xBig, (y & 1n) === 0n ? y : P - y);
  }

  async function schnorrSign(msgHex32, privHex) {
    const d0 = bytesToBigInt(hexToBytes(privHex));
    const Ppt = G.mul(d0);
    const d = (Ppt.y & 1n) === 0n ? d0 : N - d0;
    const px = bigIntTo32Bytes(Ppt.x);
    const m = hexToBytes(msgHex32);
    const aux = crypto.getRandomValues(new Uint8Array(32));
    const dBytes = bigIntTo32Bytes(d);
    const auxHash = await taggedHash('BIP0340/aux', aux);
    const t = new Uint8Array(32);
    for (let i = 0; i < 32; i++) t[i] = dBytes[i] ^ auxHash[i];
    const rand = await taggedHash('BIP0340/nonce', concatBytes(t, px, m));
    const k0 = mod(bytesToBigInt(rand), N);
    const R = G.mul(k0);
    const k = (R.y & 1n) === 0n ? k0 : N - k0;
    const rx = bigIntTo32Bytes(R.x);
    const eHash = await taggedHash('BIP0340/challenge', concatBytes(rx, px, m));
    const e = mod(bytesToBigInt(eHash), N);
    const s = mod(k + e * d, N);
    return bytesToHex(concatBytes(rx, bigIntTo32Bytes(s)));
  }

  async function schnorrVerify(msgHex32, sigHex, pubHex) {
    try {
      if (!sigHex || sigHex.length !== 128 || !pubHex || pubHex.length !== 64) return false;
      const Ppt = liftX(bytesToBigInt(hexToBytes(pubHex)));
      if (!Ppt) return false;
      const sig = hexToBytes(sigHex);
      const r = bytesToBigInt(sig.slice(0, 32));
      const s = bytesToBigInt(sig.slice(32, 64));
      if (r >= P || s >= N) return false;
      const eHash = await taggedHash('BIP0340/challenge', concatBytes(sig.slice(0, 32), hexToBytes(pubHex), hexToBytes(msgHex32)));
      const e = mod(bytesToBigInt(eHash), N);
      const R = G.mul(s).add(new Point(Ppt.x, P - Ppt.y).mul(e));
      if (R.isZero() || (R.y & 1n) !== 0n || R.x !== r) return false;
      return true;
    } catch (_) { return false; }
  }

  async function deriveRoomAesKey(roomSeed) {
    const raw = await sha256Bytes('sota-e2ee-key-v2:' + roomSeed);
    return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }

  async function deriveRoomTopicTag(roomSeed) {
    const raw = await sha256Bytes('sota-blind-topic-v2:' + roomSeed);
    return toUrlBase64(raw.slice(0, 16));
  }

  async function encryptPayload(aesKey, plainObj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const pt = enc.encode(JSON.stringify(plainObj));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, pt));
    const combined = concatBytes(iv, ct);
    let bin = '';
    for (let i = 0; i < combined.length; i++) bin += String.fromCharCode(combined[i]);
    return btoa(bin);
  }

  async function decryptPayload(aesKey, b64) {
    const bin = atob(b64);
    const data = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
    const iv = data.slice(0, 12);
    const ct = data.slice(12);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ct);
    return JSON.parse(dec.decode(pt));
  }

  // --- Binary MQTT 3.1.1 over WSS ---
  function encodeMqttVarLen(len) {
    const out = [];
    do {
      let d = len % 128;
      len = Math.floor(len / 128);
      if (len > 0) d |= 0x80;
      out.push(d);
    } while (len > 0);
    return new Uint8Array(out);
  }
  function encodeMqttUtf8(str) {
    const b = enc.encode(str);
    return concatBytes(new Uint8Array([(b.length >> 8) & 0xff, b.length & 0xff]), b);
  }

  class MqttWsClient {
    constructor(meta, onMessage, onConnectChange) {
      this.meta = meta;
      this.url = meta.url;
      this.onMessage = onMessage;
      this.onConnectChange = onConnectChange;
      this.ws = null;
      this.connected = false;
      this.rxBuf = new Uint8Array(0);
      this.subs = new Set();
      this.pktId = 1;
      this.pingTimer = null;
      this.reconnectTimer = null;
      this.closed = false;
    }
    connect() {
      if (this.closed) return;
      clearTimeout(this.reconnectTimer);
      try {
        if (this.ws) { try { this.ws.close(); } catch (_) {} }
        const ws = new WebSocket(this.url, 'mqtt');
        ws.binaryType = 'arraybuffer';
        this.ws = ws;
        ws.onopen = () => { this._sendConnect(); };
        ws.onmessage = (ev) => {
          this.rxBuf = concatBytes(this.rxBuf, new Uint8Array(ev.data));
          this._drainPackets();
        };
        ws.onerror = () => {};
        ws.onclose = () => {
          const was = this.connected;
          this.connected = false;
          clearInterval(this.pingTimer);
          if (was) this.onConnectChange(false);
          if (!this.closed) this.reconnectTimer = setTimeout(() => this.connect(), 4500);
        };
      } catch (_) {
        if (!this.closed) this.reconnectTimer = setTimeout(() => this.connect(), 5500);
      }
    }
    forceReconnect() { this.connected = false; this.connect(); }
    destroy() {
      this.closed = true;
      clearTimeout(this.reconnectTimer);
      clearInterval(this.pingTimer);
      if (this.ws) { try { this.ws.close(); } catch (_) {} }
    }
    _sendConnect() {
      const cid = 'sota_' + Math.random().toString(36).slice(2, 11);
      let flags = 0x02;
      const parts = [encodeMqttUtf8(cid)];
      if (this.meta.user && this.meta.pass) {
        flags |= 0xC0;
        parts.push(encodeMqttUtf8(this.meta.user), encodeMqttUtf8(this.meta.pass));
      }
      const vh = new Uint8Array([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, flags, 0x00, 0x28]);
      const body = concatBytes(vh, ...parts);
      this._sendRaw(concatBytes(new Uint8Array([0x10]), encodeMqttVarLen(body.length), body));
    }
    _drainPackets() {
      while (this.rxBuf.length >= 2) {
        const header = this.rxBuf[0];
        const type = header >> 4;
        let mul = 1, val = 0, idx = 1;
        while (true) {
          if (idx >= this.rxBuf.length) return;
          const b = this.rxBuf[idx++];
          val += (b & 127) * mul;
          mul *= 128;
          if ((b & 128) === 0) break;
        }
        if (this.rxBuf.length < idx + val) return;
        const pktBody = this.rxBuf.slice(idx, idx + val);
        this.rxBuf = this.rxBuf.slice(idx + val);
        if (type === 2 && pktBody[1] === 0) {
          this.connected = true;
          this.onConnectChange(true);
          for (const f of this.subs) this._sendSubscribe(f);
          clearInterval(this.pingTimer);
          this.pingTimer = setInterval(() => {
            if (this.connected) this._sendRaw(new Uint8Array([0xC0, 0x00]));
          }, 25000);
        } else if (type === 3) {
          const qos = (header >> 1) & 0x03;
          const tLen = (pktBody[0] << 8) | pktBody[1];
          const topic = dec.decode(pktBody.slice(2, 2 + tLen));
          const pStart = 2 + tLen + (qos > 0 ? 2 : 0);
          this.onMessage(topic, dec.decode(pktBody.slice(pStart)));
        }
      }
    }
    subscribe(topicFilter) {
      this.subs.add(topicFilter);
      if (this.connected) this._sendSubscribe(topicFilter);
    }
    unsubscribe(topicFilter) {
      this.subs.delete(topicFilter);
      if (this.connected) {
        const id = (this.pktId++ & 0x7fff) || 1;
        const body = concatBytes(new Uint8Array([(id >> 8) & 0xff, id & 0xff]), encodeMqttUtf8(topicFilter));
        this._sendRaw(concatBytes(new Uint8Array([0xA2]), encodeMqttVarLen(body.length), body));
      }
    }
    _sendSubscribe(topicFilter) {
      const id = (this.pktId++ & 0x7fff) || 1;
      const body = concatBytes(new Uint8Array([(id >> 8) & 0xff, id & 0xff]), encodeMqttUtf8(topicFilter), new Uint8Array([0x00]));
      this._sendRaw(concatBytes(new Uint8Array([0x82]), encodeMqttVarLen(body.length), body));
    }
    publish(topic, strPayload, retain = false) {
      if (!this.connected) return false;
      const flags = retain ? 0x31 : 0x30;
      const body = concatBytes(encodeMqttUtf8(topic), enc.encode(strPayload));
      return this._sendRaw(concatBytes(new Uint8Array([flags]), encodeMqttVarLen(body.length), body));
    }
    _sendRaw(bytes) {
      if (!this.ws || this.ws.readyState !== 1) return false;
      try { this.ws.send(bytes); return true; } catch (_) { return false; }
    }
  }

  // --- Port-443 Nostr Blind WSS Client (Bypass School/Corporate Port Blocks!) ---
  class NostrWsClient {
    constructor(meta, onEnvelope, onConnectChange) {
      this.meta = meta;
      this.url = meta.url;
      this.onEnvelope = onEnvelope;
      this.onConnectChange = onConnectChange;
      this.ws = null;
      this.connected = false;
      this.tags = new Set();
      this.reconnectTimer = null;
      this.closed = false;
    }
    connect() {
      if (this.closed) return;
      clearTimeout(this.reconnectTimer);
      try {
        if (this.ws) { try { this.ws.close(); } catch (_) {} }
        const ws = new WebSocket(this.url);
        this.ws = ws;
        ws.onopen = () => {
          this.connected = true;
          this.onConnectChange(true);
          this._syncReq();
        };
        ws.onmessage = (ev) => {
          try {
            const m = JSON.parse(ev.data);
            if (Array.isArray(m) && m[0] === 'EVENT' && m[2] && m[2].content) {
              const tTag = (m[2].tags || []).find(t => t[0] === 't');
              if (tTag && tTag[1]) this.onEnvelope(tTag[1], m[2].content);
            }
          } catch (_) {}
        };
        ws.onerror = () => {};
        ws.onclose = () => {
          const was = this.connected;
          this.connected = false;
          if (was) this.onConnectChange(false);
          if (!this.closed) this.reconnectTimer = setTimeout(() => this.connect(), 5000);
        };
      } catch (_) {
        if (!this.closed) this.reconnectTimer = setTimeout(() => this.connect(), 6000);
      }
    }
    forceReconnect() { this.connected = false; this.connect(); }
    destroy() {
      this.closed = true;
      clearTimeout(this.reconnectTimer);
      if (this.ws) { try { this.ws.close(); } catch (_) {} }
    }
    subscribeTag(topicTag) {
      this.tags.add('sota3_' + topicTag);
      if (this.connected) this._syncReq();
    }
    unsubscribeTag(topicTag) {
      this.tags.delete('sota3_' + topicTag);
      if (this.connected) this._syncReq();
    }
    _syncReq() {
      if (!this.connected) return;
      if (!this.tags.size) {
        try { this.ws.send(JSON.stringify(['CLOSE', 'sota_sub'])); } catch (_) {}
        return;
      }
      const since = Math.floor(Date.now() / 1000) - 86400 * 3;
      const frame = JSON.stringify(['REQ', 'sota_sub', { kinds: [24242, 1], '#t': Array.from(this.tags), since, limit: 200 }]);
      try { this.ws.send(frame); } catch (_) {}
    }
    publishEvent(signedNostrEv) {
      if (!this.connected || !this.ws || this.ws.readyState !== 1) return false;
      try { this.ws.send(JSON.stringify(['EVENT', signedNostrEv])); return true; } catch (_) { return false; }
    }
  }

  const BUILTIN_RELAYS = [
    { id: 'shiftr_443', kind: 'mqtt', title: 'Shiftr · Порт 443 (обход блокировок)', url: 'wss://public.cloud.shiftr.io:443/mqtt', user: 'public', pass: 'public' },
    { id: 'nos_443', kind: 'nostr', title: 'Nos.lol · Порт 443 (HTTPS резерв)', url: 'wss://nos.lol' },
    { id: 'primal_443', kind: 'nostr', title: 'Primal · Порт 443 (HTTPS резерв)', url: 'wss://relay.primal.net' },
    { id: 'emqx_eu', kind: 'mqtt', title: 'EMQX · Франкфурт', url: 'wss://broker.emqx.io:8084/mqtt' },
    { id: 'hivemq_eu', kind: 'mqtt', title: 'HiveMQ · Амстердам', url: 'wss://broker.hivemq.com:8884/mqtt' },
    { id: 'emqx_asia', kind: 'mqtt', title: 'EMQX · Азия', url: 'wss://broker-cn.emqx.io:8084/mqtt' },
    { id: 'mosquitto_uk', kind: 'mqtt', title: 'Mosquitto · Лондон', url: 'wss://test.mosquitto.org:8081/mqtt' }
  ];

  const CUSTOM_RELAYS_KEY = 'sota_custom_relays_v4';
  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ];

  class SotaMeshNode {
    constructor() {
      this.me = null;
      this.mqttBrokers = [];
      this.nostrRelays = [];
      this.rooms = new Map();
      this.tagToSeed = new Map();
      this.seenIds = new Set();
      this.outboxQueue = [];
      this.nostrOutbox = [];
      this.peers = new Map();
      this.localAudioStream = null;
      this.activeVoiceSeed = null;

      this.stats = { envelopesSent: 0, envelopesReceived: 0, duplicatesDropped: 0, badSigCount: 0 };
      this.onPacket = null;
      this.onStatusChange = null;
      this.onRemoteVoiceStream = null;
      this.onNodeConnected = null;
      this.onSecurityAnomaly = null;
    }

    getCustomRelays() {
      try { return JSON.parse(localStorage.getItem(CUSTOM_RELAYS_KEY) || '[]'); } catch (_) { return []; }
    }

    addCustomRelay(title, url, kind = 'auto') {
      const cleanUrl = String(url || '').trim();
      if (!cleanUrl.startsWith('wss://') && !cleanUrl.startsWith('ws://')) return false;
      const detectedKind = kind === 'auto' ? (cleanUrl.includes('/mqtt') || cleanUrl.match(/:808|:888/) ? 'mqtt' : 'nostr') : kind;
      const item = {
        id: 'cust_' + Date.now().toString(36),
        kind: detectedKind,
        title: (title || cleanUrl.replace(/^wss?:\/\//, '')).trim(),
        url: cleanUrl,
        custom: true
      };
      const list = this.getCustomRelays();
      list.push(item);
      localStorage.setItem(CUSTOM_RELAYS_KEY, JSON.stringify(list));
      this._spawnRelayClient(item);
      this._emitStatus();
      return true;
    }

    removeCustomRelay(id) {
      const list = this.getCustomRelays().filter(r => r.id !== id);
      localStorage.setItem(CUSTOM_RELAYS_KEY, JSON.stringify(list));
      this.mqttBrokers = this.mqttBrokers.filter(c => {
        if (c.meta.id === id) { c.destroy(); return false; }
        return true;
      });
      this.nostrRelays = this.nostrRelays.filter(c => {
        if (c.meta.id === id) { c.destroy(); return false; }
        return true;
      });
      this._emitStatus();
    }

    _spawnRelayClient(meta) {
      if (meta.kind === 'mqtt') {
        const client = new MqttWsClient(
          meta,
          (topic, payload) => this._onMqttMessage(topic, payload),
          (isUp) => {
            this._emitStatus();
            if (isUp) {
              for (const item of this.outboxQueue) client.publish(item.mqttTopic, item.cipherB64, item.retain);
              if (this.onNodeConnected) this.onNodeConnected();
            }
          }
        );
        for (const [, ctx] of this.rooms) client.subscribe(`sota/v3/${ctx.topicTag}/#`);
        this.mqttBrokers.push(client);
        client.connect();
      } else {
        const client = new NostrWsClient(
          meta,
          (tVal, content) => {
            const topicTag = tVal.replace(/^sota3_/, '');
            const seed = this.tagToSeed.get(topicTag);
            if (seed && content) {
              this.stats.envelopesReceived++;
              this._ingestEncrypted(seed, content);
            }
          },
          (isUp) => {
            this._emitStatus();
            if (isUp) {
              for (const ev of this.nostrOutbox) client.publishEvent(ev);
              if (this.onNodeConnected) this.onNodeConnected();
            }
          }
        );
        for (const [, ctx] of this.rooms) client.subscribeTag(ctx.topicTag);
        this.nostrRelays.push(client);
        client.connect();
      }
    }

    start(accountKeypair) {
      this.me = accountKeypair;
      if (this.mqttBrokers.length === 0 && this.nostrRelays.length === 0) {
        const all = [...BUILTIN_RELAYS, ...this.getCustomRelays()];
        for (const meta of all) this._spawnRelayClient(meta);
      }
      this._emitStatus();
    }

    reconnectAll() {
      for (const c of this.mqttBrokers) c.forceReconnect();
      for (const c of this.nostrRelays) c.forceReconnect();
      this._emitStatus();
    }

    _onMqttMessage(topic, payloadStr) {
      const parts = topic.split('/');
      if (parts.length >= 4 && parts[0] === 'sota' && parts[1] === 'v3') {
        const seed = this.tagToSeed.get(parts[2]);
        if (seed && payloadStr) {
          this.stats.envelopesReceived++;
          this._ingestEncrypted(seed, payloadStr);
        }
      }
    }

    async subscribeSeed(roomSeed) {
      if (this.rooms.has(roomSeed)) return this.rooms.get(roomSeed);
      const aesKey = await deriveRoomAesKey(roomSeed);
      const topicTag = await deriveRoomTopicTag(roomSeed);
      const ctx = { seed: roomSeed, aesKey, topicTag };
      this.rooms.set(roomSeed, ctx);
      this.tagToSeed.set(topicTag, roomSeed);
      const filter = `sota/v3/${topicTag}/#`;
      for (const c of this.mqttBrokers) c.subscribe(filter);
      for (const n of this.nostrRelays) n.subscribeTag(topicTag);
      return ctx;
    }

    unsubscribeSeed(roomSeed) {
      const ctx = this.rooms.get(roomSeed);
      if (!ctx) return;
      this.rooms.delete(roomSeed);
      this.tagToSeed.delete(ctx.topicTag);
      this.outboxQueue = this.outboxQueue.filter(q => !q.mqttTopic.startsWith('sota/v3/' + ctx.topicTag + '/'));
      this.nostrOutbox = this.nostrOutbox.filter(ev => !(ev.tags || []).some(t => t[0] === 't' && t[1] === 'sota3_' + ctx.topicTag));
      const filter = `sota/v3/${ctx.topicTag}/#`;
      for (const c of this.mqttBrokers) c.unsubscribe(filter);
      for (const n of this.nostrRelays) n.unsubscribeTag(ctx.topicTag);
    }

    async _buildNostrEvent(topicTag, cipherB64, ephemeral) {
      const kind = ephemeral ? 24242 : 1;
      const created_at = Math.floor(Date.now() / 1000);
      const tags = [['t', 'sota3_' + topicTag]];
      const ser = JSON.stringify([0, this.me.pubHex, created_at, kind, tags, cipherB64]);
      const id = bytesToHex(await sha256Bytes(ser));
      const sig = await schnorrSign(id, this.me.privHex);
      return { id, pubkey: this.me.pubHex, created_at, kind, tags, content: cipherB64, sig };
    }

    async publish(roomSeed, packetObj, options = {}) {
      if (!this.me) return;
      const ctx = await this.subscribeSeed(roomSeed);
      const pktId = packetObj.id || ('pkt_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8));
      this.seenIds.add(pktId);

      const fullPacket = {
        id: pktId,
        type: packetObj.type,
        senderPub: this.me.pubHex,
        senderUser: this.me.username,
        ts: packetObj.ts || Date.now(),
        body: packetObj.body
      };

      const msgHashHex = bytesToHex(await sha256Bytes(
        `${fullPacket.id}|${fullPacket.type}|${fullPacket.senderPub}|${fullPacket.ts}|${JSON.stringify(fullPacket.body)}`
      ));
      fullPacket.sig = await schnorrSign(msgHashHex, this.me.privHex);

      const cipherB64 = await encryptPayload(ctx.aesKey, fullPacket);
      this.stats.envelopesSent++;

      if (!options.skipDirectP2P) {
        const wireStr = JSON.stringify({ seed: roomSeed, cipherB64 });
        for (const [, p] of this.peers) {
          if (p.dc && p.dc.readyState === 'open') {
            try { p.dc.send(wireStr); } catch (_) {}
          }
        }
      }

      const retainKey = options.retainSubkey || '';
      const mqttTopic = retainKey ? `sota/v3/${ctx.topicTag}/ret/${retainKey}` : `sota/v3/${ctx.topicTag}/live`;

      if (!options.ephemeral) {
        if (retainKey) this.outboxQueue = this.outboxQueue.filter(q => q.mqttTopic !== mqttTopic);
        this.outboxQueue.push({ mqttTopic, cipherB64, retain: !!retainKey });
        if (this.outboxQueue.length > 90) this.outboxQueue.shift();
      }

      for (const c of this.mqttBrokers) {
        if (c.connected) c.publish(mqttTopic, cipherB64, !!retainKey);
      }

      // Also publish over Port-443 Nostr blind relays (for packets <= 48 KB)
      if (cipherB64.length <= 65000) {
        const nEv = await this._buildNostrEvent(ctx.topicTag, cipherB64, !!options.ephemeral);
        if (!options.ephemeral) {
          this.nostrOutbox.push(nEv);
          if (this.nostrOutbox.length > 40) this.nostrOutbox.shift();
        }
        for (const n of this.nostrRelays) n.publishEvent(nEv);
      }

      this._emitStatus();
    }

    async _ingestEncrypted(roomSeed, cipherB64) {
      const ctx = this.rooms.get(roomSeed);
      if (!ctx) return;
      let pkt;
      try { pkt = await decryptPayload(ctx.aesKey, cipherB64); } catch (_) { return; }
      if (!pkt || !pkt.id || !pkt.senderPub || !pkt.sig) return;

      if (pkt.type !== 'WEBRTC_SIGNAL') {
        if (this.seenIds.has(pkt.id)) {
          this.stats.duplicatesDropped++;
          this._emitStatus();
          return;
        }
        this.seenIds.add(pkt.id);
      }

      const msgHashHex = bytesToHex(await sha256Bytes(
        `${pkt.id}|${pkt.type}|${pkt.senderPub}|${pkt.ts}|${JSON.stringify(pkt.body)}`
      ));
      const valid = await schnorrVerify(msgHashHex, pkt.sig, pkt.senderPub);
      if (!valid) {
        this.stats.badSigCount++;
        if (this.onSecurityAnomaly) this.onSecurityAnomaly('Подделка ЭЦП пакета отклонена', pkt.senderPub);
        return;
      }

      if (this.rooms.get(roomSeed) !== ctx) return; // Room may have been left while awaiting verification.
      if (pkt.senderPub !== this.me?.pubHex) {
        if (pkt.type === 'WEBRTC_SIGNAL') {
          await this._handleWebRtcSignal(roomSeed, pkt);
          return;
        }
        this._maybeInitiateWebRtc(roomSeed, pkt.senderPub);
      }

      this._emitStatus();
      if (this.onPacket) this.onPacket(roomSeed, pkt);
    }

    _maybeInitiateWebRtc(roomSeed, remotePub) {
      if (!this.me || remotePub === this.me.pubHex || this.peers.has(remotePub)) return;
      if (this.me.pubHex < remotePub) this._createPeerConnection(roomSeed, remotePub, true);
    }

    async _createPeerConnection(signalSeed, remotePub, isInitiator) {
      if (this.peers.has(remotePub)) return this.peers.get(remotePub);
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const entry = { pc, dc: null, state: 'connecting', rttMs: null };
      this.peers.set(remotePub, entry);

      if (this.localAudioStream) {
        for (const track of this.localAudioStream.getTracks()) pc.addTrack(track, this.localAudioStream);
      }
      pc.ontrack = (ev) => {
        if (this.onRemoteVoiceStream && ev.streams && ev.streams[0]) {
          this.onRemoteVoiceStream(remotePub, ev.streams[0]);
        }
      };

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          this.publish(signalSeed, {
            type: 'WEBRTC_SIGNAL',
            body: { targetPub: remotePub, kind: 'ice', candidate: ev.candidate }
          }, { skipDirectP2P: true, ephemeral: true });
        }
      };

      pc.onconnectionstatechange = () => {
        entry.state = pc.connectionState;
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed' || pc.connectionState === 'disconnected') {
          this.peers.delete(remotePub);
        }
        this._emitStatus();
      };

      const wireDataChannel = (dc) => {
        entry.dc = dc;
        dc.onopen = () => {
          entry.state = 'connected';
          this._emitStatus();
          dc.send(JSON.stringify({ pingTs: Date.now() }));
        };
        dc.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.pingTs) { dc.send(JSON.stringify({ pongTs: msg.pingTs })); return; }
            if (msg.pongTs) { entry.rttMs = Date.now() - msg.pongTs; this._emitStatus(); return; }
            if (msg.seed && msg.cipherB64) {
              this.stats.envelopesReceived++;
              this._ingestEncrypted(msg.seed, msg.cipherB64);
            }
          } catch (_) {}
        };
      };

      if (isInitiator) {
        const dc = pc.createDataChannel('sota-e2ee-p2p', { ordered: true });
        wireDataChannel(dc);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await this.publish(signalSeed, {
          type: 'WEBRTC_SIGNAL',
          body: { targetPub: remotePub, kind: 'offer', sdp: pc.localDescription }
        }, { skipDirectP2P: true, ephemeral: true });
      } else {
        pc.ondatachannel = (ev) => wireDataChannel(ev.channel);
      }
      return entry;
    }

    async _handleWebRtcSignal(roomSeed, pkt) {
      const b = pkt.body || {};
      if (!this.me || b.targetPub !== this.me.pubHex) return;
      const remotePub = pkt.senderPub;
      try {
        if (b.kind === 'offer') {
          const entry = await this._createPeerConnection(roomSeed, remotePub, false);
          await entry.pc.setRemoteDescription(new RTCSessionDescription(b.sdp));
          const answer = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(answer);
          await this.publish(roomSeed, {
            type: 'WEBRTC_SIGNAL',
            body: { targetPub: remotePub, kind: 'answer', sdp: entry.pc.localDescription }
          }, { skipDirectP2P: true, ephemeral: true });
        } else if (b.kind === 'answer') {
          const entry = this.peers.get(remotePub);
          if (entry) await entry.pc.setRemoteDescription(new RTCSessionDescription(b.sdp));
        } else if (b.kind === 'ice' && b.candidate) {
          const entry = this.peers.get(remotePub);
          if (entry && entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(b.candidate));
          }
        }
      } catch (_) {}
    }

    async attachVoiceStream(stream, voiceSeed, specificPeerPub = null) {
      this.localAudioStream = stream;
      this.activeVoiceSeed = voiceSeed;
      if (specificPeerPub && !this.peers.has(specificPeerPub)) {
        await this._createPeerConnection(voiceSeed, specificPeerPub, true);
      }
      for (const [remotePub, entry] of this.peers) {
        if (specificPeerPub && remotePub !== specificPeerPub) continue;
        const senders = entry.pc.getSenders();
        for (const track of stream.getTracks()) {
          if (!senders.find(s => s.track === track)) entry.pc.addTrack(track, stream);
        }
        const offer = await entry.pc.createOffer();
        await entry.pc.setLocalDescription(offer);
        await this.publish(voiceSeed, {
          type: 'WEBRTC_SIGNAL',
          body: { targetPub: remotePub, kind: 'offer', sdp: entry.pc.localDescription }
        }, { skipDirectP2P: true, ephemeral: true });
      }
    }

    detachVoiceStream() {
      if (this.localAudioStream) {
        for (const t of this.localAudioStream.getTracks()) t.stop();
        this.localAudioStream = null;
      }
      this.activeVoiceSeed = null;
    }

    getNetworkStats() {
      const relays = [
        ...this.mqttBrokers.map(c => ({ id: c.meta.id, title: c.meta.title, url: c.meta.url, online: c.connected, custom: !!c.meta.custom })),
        ...this.nostrRelays.map(c => ({ id: c.meta.id, title: c.meta.title, url: c.meta.url, online: c.connected, custom: !!c.meta.custom }))
      ];
      const relaysOnline = relays.filter(r => r.online).length;
      let directTunnels = 0;
      for (const [, p] of this.peers) {
        if (p.dc && p.dc.readyState === 'open') directTunnels++;
      }
      return {
        relays,
        relaysOnline,
        relaysTotal: relays.length,
        directTunnels,
        envelopesSent: this.stats.envelopesSent,
        envelopesReceived: this.stats.envelopesReceived,
        duplicatesDropped: this.stats.duplicatesDropped
      };
    }

    _emitStatus() {
      if (this.onStatusChange) this.onStatusChange(this.getNetworkStats());
    }
  }

  global.SotaCrypto = {
    deriveAccountKeypair,
    schnorrSign,
    schnorrVerify,
    sha256Bytes,
    bytesToHex,
    deriveRoomAesKey,
    encryptPayload,
    decryptPayload,
    SotaMeshNode
  };
})(window);
