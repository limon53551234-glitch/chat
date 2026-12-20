/* ============================================================
   SOTA · 03 · минимальный MQTT 3.1.1 клиент поверх WebSocket
   (~4 КБ вместо 330 КБ библиотеки, полный контроль над трафиком)
   ============================================================ */
'use strict';

const MqttWire = {
  str(s) {
    const b = enc.encode(s), out = new Uint8Array(2 + b.length);
    out[0] = b.length >> 8; out[1] = b.length & 255; out.set(b, 2);
    return out;
  },
  concat(chunks) {
    let n = 0; for (const c of chunks) n += c.length;
    const out = new Uint8Array(n); let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  },
  varint(n) {
    const out = [];
    do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; out.push(b); } while (n > 0);
    return new Uint8Array(out);
  },
  packet(type, flags, parts) {
    const body = MqttWire.concat(parts);
    return MqttWire.concat([new Uint8Array([(type << 4) | flags]), MqttWire.varint(body.length), body]);
  },
  u16(n) { return new Uint8Array([n >> 8 & 255, n & 255]); }
};

class MqttClient {
  constructor(url, opts = {}) {
    this.url = url;
    this.clientId = opts.clientId || ('sota-' + uid8());
    this.keepalive = opts.keepalive || 45;
    this.timeout = opts.timeout || 12000;
    this.clean = opts.clean !== false;
    this.will = opts.will || null;
    this.username = opts.username || null;
    this.password = opts.password || null;
    this.onMessage = opts.onMessage || (() => { });
    this.onState = opts.onState || (() => { });
    this.pid = 1;
    this.subs = new Map();
    this.alive = false;
    this.buf = new Uint8Array(0);
    this.pingTimer = null;
    this.lastRx = 0;
  }
  _nextPid() { this.pid = (this.pid % 65000) + 1; return this.pid; }
  _send(bytes) {
    try {
      if (!this.ws || this.ws.readyState !== 1) return false;
      this.ws.send(bytes); return true;
    } catch (e) { return false; }
  }

  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try { ws = new WebSocket(this.url, 'mqtt'); }
      catch (e) { return reject(new Error('ws open failed: ' + e.message)); }
      this.ws = ws;
      ws.binaryType = 'arraybuffer';
      const fail = (msg) => { if (!settled) { settled = true; reject(new Error(msg)); } this.onState('down', this, msg); };
      const timer = setTimeout(() => fail('timeout'), this.timeout || 12000);

      ws.onopen = () => {
        try { ws.send(this._connectPacket()); } catch (e) { fail('send connect fail'); }
      };
      ws.onerror = () => fail('ws error');
      ws.onclose = () => { clearTimeout(timer); this.alive = false; clearInterval(this.pingTimer); this.onState('down', this, 'closed'); };
      ws.onmessage = ev => {
        const data = new Uint8Array(ev.data);
        this.lastRx = now();
        this.buf = MqttWire.concat([this.buf, data]);
        let guard = 0;
        while (this.buf.length >= 2 && guard++ < 200) {
          // parse remaining length
          let mult = 1, len = 0, i = 1, ok = false;
          while (i < this.buf.length) {
            const b = this.buf[i]; len += (b & 127) * mult; mult *= 128; i++;
            if (!(b & 128)) { ok = true; break; }
            if (i > 4) break;
          }
          if (!ok) return;
          const total = i + len;
          if (this.buf.length < total) return;
          const pkt = this.buf.slice(0, total);
          this.buf = this.buf.slice(total);
          const type = pkt[0] >> 4, flags = pkt[0] & 15;
          const body = pkt.slice(i);
          if (type === 2) { // CONNACK
            const rc = body[1];
            if (rc === 0) {
              this.alive = true; clearTimeout(timer);
              if (!settled) { settled = true; resolve(this); }
              this.onState('up', this);
              clearInterval(this.pingTimer);
              this.pingTimer = setInterval(() => this._ping(), this.keepalive * 500);
              for (const [t, q] of this.subs) this._subscribe(t, q); // re-subscribe после реконнекта
            } else fail('connack rc=' + rc);
          } else if (type === 3) { // PUBLISH
            const qos = (flags >> 1) & 3;
            let p = 0;
            const tl = (body[0] << 8) | body[1]; p = 2;
            const topic = dec.decode(body.slice(p, p + tl)); p += tl;
            let pktId = 0;
            if (qos > 0) { pktId = (body[p] << 8) | body[p + 1]; p += 2; }
            const payload = body.slice(p);
            const retain = !!(flags & 1);
            if (qos === 1 && pktId) { this._send(MqttWire.packet(4, 0, [MqttWire.u16(pktId)])); }
            try { this.onMessage(topic, payload, { retain, qos }); } catch (e) { console.warn('mqtt handler', e); }
          } else if (type === 6) { // PUBREL
            const pktId = (body[0] << 8) | body[1];
            this._send(MqttWire.packet(7, 0, [MqttWire.u16(pktId)]));
          } else if (type === 9) { /* SUBACK */ }
          else if (type === 13) { /* PINGRESP */ }
        }
      };
    });
  }

  _connectPacket() {
    const flags = this.clean ? 0x02 : 0x00; // cleanSession
    const parts = [MqttWire.str('MQTT'), new Uint8Array([4, flags]), MqttWire.u16(this.keepalive), MqttWire.str(this.clientId)];
    // will flag
    let f = 0x02;
    if (this.will) f |= 0x04 | 0x20 | (1 << 3); // willFlag | willRetain | willQos=1
    if (this.username) f |= 0x80;
    if (this.password) f |= 0x40;
    parts[1] = new Uint8Array([4, f]);
    if (this.will) { parts.push(MqttWire.str(this.will.topic), MqttWire.str(this.will.payload || '')); }
    if (this.username) parts.push(MqttWire.str(this.username));
    if (this.password) parts.push(MqttWire.str(this.password));
    return MqttWire.packet(1, 0, parts);
  }

  subscribe(topic, qos = 1) {
    this.subs.set(topic, qos);
    if (this.alive) this._subscribe(topic, qos);
  }
  unsubscribe(topic) {
    this.subs.delete(topic);
    if (this.alive) {
      const pid = this._nextPid();
      this._send(MqttWire.packet(10, 2, [MqttWire.u16(pid), MqttWire.str(topic)]));
    }
  }
  _subscribe(topic, qos) {
    const pid = this._nextPid();
    this._send(MqttWire.packet(8, 2, [MqttWire.u16(pid), MqttWire.str(topic), new Uint8Array([qos])]));
  }
  publish(topic, payload, { qos = 1, retain = false } = {}) {
    if (!this.alive || !this.ws || this.ws.readyState !== 1) return false;
    const bytes = typeof payload === 'string' ? enc.encode(payload) : payload;
    const parts = [MqttWire.str(topic)];
    let flags = (qos << 1) | (retain ? 1 : 0);
    if (qos > 0) parts.push(MqttWire.u16(this._nextPid()));
    parts.push(bytes);
    return this._send(MqttWire.packet(3, flags, parts));
  }
  _ping() {
    if (!this.alive) return;
    if (now() - this.lastRx > this.keepalive * 2200) { this.close(); return; }
    if (!this._send(new Uint8Array([0xC0, 0x00]))) this.close();
  }
  close() {
    this.alive = false;
    clearInterval(this.pingTimer);
    this._send(new Uint8Array([0xE0, 0x00]));
    try { this.ws.close(); } catch (e) { }
    this.onState('down', this, 'manual');
  }
}
