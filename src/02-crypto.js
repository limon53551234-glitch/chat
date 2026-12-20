/* ============================================================
   SOTA · 02 · crypto core
   ECDH P-256 + HKDF-SHA256 + AES-256-GCM
   Ключи никогда не покидают устройство в открытом виде.
   ============================================================ */
'use strict';

const SUB = window.crypto && window.crypto.subtle;
const Crypto = {
  ok: !!SUB,
  PBKDF2_ITERS: 150000,
  AAD: enc.encode('sota/v1'),

  /* ---------- hashing / kdf ---------- */
  async sha256(bytes) { return new Uint8Array(await SUB.digest('SHA-256', bytes)); },

  async pbkdf2(password, saltB64, iters = Crypto.PBKDF2_ITERS) {
    const base = await SUB.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey', 'deriveBits']);
    return SUB.deriveKey(
      { name: 'PBKDF2', salt: b64u.dec(saltB64), iterations: iters, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },

  async hkdf(ikm, infoStr, salt = 'sota-hkdf-v1') {
    const bits = new Uint8Array(await SUB.digest('SHA-256', enc.encode(salt)));
    const base = await SUB.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
    return SUB.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: bits, info: enc.encode(infoStr) },
      base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  },

  /* ---------- AEAD ---------- */
  async seal(key, bytes) {
    const iv = rnd(12);
    const ct = new Uint8Array(await SUB.encrypt({ name: 'AES-GCM', iv, additionalData: Crypto.AAD }, key, bytes));
    const out = new Uint8Array(iv.length + ct.length);
    out.set(iv); out.set(ct, iv.length);
    return b64u.enc(out);
  },
  async open(key, packed) {
    const all = b64u.dec(packed);
    const iv = all.slice(0, 12), ct = all.slice(12);
    const pt = await SUB.decrypt({ name: 'AES-GCM', iv, additionalData: Crypto.AAD }, key, ct);
    return new Uint8Array(pt);
  },
  async sealJSON(key, obj) { return Crypto.seal(key, enc.encode(JSON.stringify(obj))); },
  async openJSON(key, packed) { return JSON.parse(dec.decode(await Crypto.open(key, packed))); },
  async sealText(key, s) { return Crypto.seal(key, enc.encode(s)); },
  async openText(key, packed) { return dec.decode(await Crypto.open(key, packed)); },

  /* ---------- identity keys (ECDH P-256) ---------- */
  async newIdentity() {
    const kp = await SUB.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    return kp;
  },
  async exportPriv(kp) { return JSON.stringify(await SUB.exportKey('jwk', kp.privateKey)); },
  async exportPub(kp) { return await SUB.exportKey('jwk', kp.publicKey); },
  async importPriv(jwkStr) { return SUB.importKey('jwk', JSON.parse(jwkStr), { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); },
  async importPub(jwk) { return SUB.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, []); },

  /* ---------- handles ---------- */
  async uidFromPub(pubJwk) {
    const raw = b64u.dec(pubJwk.x) + '' + b64u.dec(pubJwk.y); // строка x||y
    const h = await Crypto.sha256(enc.encode(raw));
    return b64u.enc(h).slice(0, 16).toUpperCase();
  },
  async mailboxFromPub(pubJwk) {
    const raw = b64u.dec(pubJwk.x) + '' + b64u.dec(pubJwk.y);
    const h = await Crypto.sha256(enc.encode('mb:' + raw));
    return b64u.enc(h).slice(0, 22);
  },

  /* ---------- pair / group keys ---------- */
  _pairCache: new Map(),
  async pairKey(myPriv, theirPub, info) {
    const ck = info + '|' + (theirPub.x || '').slice(0, 12) + '|' + (theirPub.y || '').slice(-12);
    if (Crypto._pairCache.has(ck)) return Crypto._pairCache.get(ck);
    const bits = new Uint8Array(await SUB.deriveBits({ name: 'ECDH', public: theirPub }, myPriv, 256));
    const k = await Crypto.hkdf(bits, info);
    Crypto._pairCache.set(ck, k);
    return k;
  },
  async newGroupKey() {
    const raw = rnd(32);
    return SUB.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']);
  },
  async exportRaw(key) { return new Uint8Array(await SUB.exportKey('raw', key)); },
  async importRaw(raw) { return SUB.importKey('raw', raw, 'AES-GCM', true, ['encrypt', 'decrypt']); },

  /* ---------- Ed25519: подписи профиля и модерации ---------- */
  ed: { ok: false },
  async probeEd() {
    try { await SUB.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']); Crypto.ed.ok = true; }
    catch (e) { Crypto.ed.ok = false; }
    return Crypto.ed.ok;
  },
  async newEd() {
    if (!Crypto.ed.ok) return null;
    const kp = await SUB.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const pubHex = hex(await SUB.exportKey('raw', kp.publicKey));
    const pkcs8 = b64u.enc(new Uint8Array(await SUB.exportKey('pkcs8', kp.privateKey)));
    return { pubHex, pkcs8 };
  },
  async importEd(pkcs8B64) {
    return SUB.importKey('pkcs8', b64u.dec(pkcs8B64), { name: 'Ed25519' }, false, ['sign']);
  },
  async signWith(pkcs8B64, str) {
    try {
      const k = await Crypto.importEd(pkcs8B64);
      return b64u.enc(new Uint8Array(await SUB.sign({ name: 'Ed25519' }, k, enc.encode(str))));
    } catch (e) { return null; }
  },
  async verifyWith(pubHex, str, sigB64) {
    try {
      const pub = await SUB.importKey('raw', b64u.dec(pubHex), { name: 'Ed25519' }, true, ['verify']);
      return await SUB.verify({ name: 'Ed25519' }, pub, b64u.dec(sigB64), enc.encode(str));
    } catch (e) { return false; }
  }
};
