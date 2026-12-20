/* ============================================================
   SOTA · 05 · прямой туннель (WebRTC DataChannel)
   Когда оба собеседника в сети — сообщения идут напрямую,
   реле используются только для рукопожатия (signaling).
   ============================================================ */
'use strict';

const ICE = {
  iceServers: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    { urls: ['stun:global.stun.twilio.com:3478'] },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ],
  iceCandidatePoolSize: 4
};

const P2P = {
  peers: new Map(),          // uid -> { pc, dc, state, t, retries }
  handler: null,             // (envObj) => void — приходит от App
  signaler: null,            // (peerUid, obj) => Promise — шифрует и шлёт через реле
  enabled: true,

  openCount() { let n = 0; this.peers.forEach(p => { if (p.state === 'open') n++; }); return n; },
  stateOf(uid) { const p = this.peers.get(uid); return p ? p.state : 'relay'; },

  init({ handler, signaler }) { this.handler = handler; this.signaler = signaler; },

  _room(uid) {
    let p = this.peers.get(uid);
    if (!p) { p = { uid, pc: null, dc: null, state: 'idle', t: now(), retries: 0 }; this.peers.set(uid, p); }
    return p;
  },

  _pc(uid) {
    const p = this._room(uid);
    if (p.pc) return p;
    try {
      const pc = new RTCPeerConnection(ICE);
      p.pc = pc;
      // ICE-кандидаты НЕ гоним по одному через реле: собираем всё в SDP
      pc.onicecandidate = null;
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) { p.state = 'relay'; P2P._emit(); }
      };
      pc.ondatachannel = ev => P2P._bind(uid, ev.channel);
      p.t = now();
    } catch (e) { p.pc = null; }
    return p;
  },

  _bind(uid, dc) {
    const p = this._room(uid);
    p.dc = dc;
    dc.onopen = () => { p.state = 'open'; p.t = now(); P2P._emit(); };
    dc.onclose = () => { p.state = 'relay'; P2P._emit(); };
    dc.onmessage = ev => {
      try {
        const obj = JSON.parse(ev.data);
        if (P2P.handler) P2P.handler(uid, obj);
        p.t = now();
      } catch (e) { }
    };
  },

  /* ждём завершения сбора кандидатов, чтобы уложиться в один конверт */
  _gather(pc, ms = 3000) {
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const t = setTimeout(res, ms);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); }
      });
    });
  },

  /* инициатор: поднять канал */
  async open(uid) {
    if (!this.enabled || !window.RTCPeerConnection || !this.signaler) return false;
    const p = this._pc(uid);
    if (p.state === 'open') return true;
    if (p.tryAt && now() - p.tryAt < 60000) return false;  // не чаще раза в минуту
    p.tryAt = now();
    try {
      const dc = p.pc.createDataChannel('sota', { ordered: true });
      this._bind(uid, dc);
      const offer = await p.pc.createOffer();
      await p.pc.setLocalDescription(offer);
      await this._gather(p.pc);
      await this.signaler(uid, { k: 'rtc', s: 'offer', sdp: p.pc.localDescription.sdp });
      p.state = 'connecting';
      this._emit();
      return true;
    } catch (e) { p.state = 'relay'; return false; }
  },

  /* приём сигналов */
  async onSignal(uid, msg) {
    if (!this.enabled || !window.RTCPeerConnection) return;
    const p = this._pc(uid);
    try {
      if (msg.s === 'offer') {
        if (p.pc.signalingState !== 'stable') { try { await p.pc.setLocalDescription({ type: 'rollback' }); } catch (e) { } }
        await p.pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
        const ans = await p.pc.createAnswer();
        await p.pc.setLocalDescription(ans);
        await this._gather(p.pc);
        await this.signaler(uid, { k: 'rtc', s: 'answer', sdp: p.pc.localDescription.sdp });
        p.state = 'connecting'; this._emit();
      } else if (msg.s === 'answer') {
        if (p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
      } else if (msg.s === 'ice' && msg.c) {
        try { await p.pc.addIceCandidate(msg.c); } catch (e) { }
      }
    } catch (e) { /* тихо уходим на реле */ }
  },

  /* отправить напрямую: true — ушло по туннелю */
  send(uid, env) {
    const p = this.peers.get(uid);
    if (p && p.state === 'open' && p.dc && p.dc.readyState === 'open') {
      try { p.dc.send(JSON.stringify(env)); p.t = now(); return true; } catch (e) { }
    }
    return false;
  },

  tick() {
    const t = now();
    this.peers.forEach((p, uid) => {
      if (p.state === 'open' && t - p.t > 180000) { try { p.pc.close(); } catch (e) { } p.state = 'relay'; p.pc = null; p.dc = null; }
      if (p.state === 'relay' && p.pc) { try { p.pc.close(); } catch (e) { } p.pc = null; p.dc = null; }
    });
    this._emit();
  },

  _emit() { try { Net._emitState(); } catch (e) { } }
};
