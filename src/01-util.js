/* ============================================================
   SOTA · 01 · utilities, storage, tiny DOM helpers
   ============================================================ */
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, props = {}, html) => {
  const n = document.createElement(tag);
  for (const k in props) {
    if (k === 'class') n.className = props[k];
    else if (k === 'style') n.setAttribute('style', props[k]);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2).toLowerCase(), props[k]);
    else if (k === 'html') n.innerHTML = props[k];
    else n.setAttribute(k, props[k]);
  }
  if (html != null) n.innerHTML = html;
  return n;
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => Date.now();
const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
const uid8 = () => [...rnd(8)].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------- encoding ---------- */
const b64u = {
  enc(buf) {
    const b = new Uint8Array(buf); let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str) {
    const s = atob(String(str).replace(/-/g, '+').replace(/_/g, '/'));
    const b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }
};
const enc = new TextEncoder(), dec = new TextDecoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

/* ---------- storage (localStorage with in-memory fallback) ---------- */
const Store = (() => {
  let backend = 'memory';
  let mem = new Map();
  try {
    localStorage.setItem('__sota_probe', '1');
    localStorage.removeItem('__sota_probe');
    backend = 'local';
  } catch (e) { backend = 'memory'; }
  const KEY = 'sota.v1';
  return {
    backend,
    read() {
      try {
        const raw = backend === 'local' ? localStorage.getItem(KEY) : mem.get(KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    write(obj) {
      const s = JSON.stringify(obj);
      try { backend === 'local' ? localStorage.setItem(KEY, s) : mem.set(KEY, s); }
      catch (e) { mem.set(KEY, s); backend = 'memory'; }
    },
    wipe() { try { localStorage.removeItem(KEY); } catch (e) { } mem.delete(KEY); }
  };
})();

/* ---------- time ---------- */
const fmtTime = ts => new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const fmtDate = ts => {
  const d = new Date(ts), t = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, t)) return fmtTime(ts);
  const y = new Date(t.getTime() - 864e5);
  if (same(d, y)) return 'вчера ' + fmtTime(ts);
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + fmtTime(ts);
};
const ago = ts => {
  const s = Math.floor((now() - ts) / 1000);
  if (s < 60) return 'только что';
  if (s < 3600) return Math.floor(s / 60) + ' мин назад';
  if (s < 86400) return Math.floor(s / 3600) + ' ч назад';
  return Math.floor(s / 86400) + ' дн назад';
};
const fmtLeft = ts => {
  const s = Math.max(0, Math.floor((ts - now()) / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} ч ${m} мин` : `${m} мин`;
};

/* ---------- toast ---------- */
let toastT;
function toast(msg) {
  let t = $('#toast');
  if (!t) { t = el('div', { id: 'toast', class: 'toast' }); document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}

/* ---------- modal ---------- */
function modal(title, bodyHTML, actions = [], onMount) {
  const host = $('#modal');
  host.innerHTML = '';
  const box = el('div', { class: 'modal' });
  box.innerHTML = `<h3>${esc(title)}</h3><div class="mbody"></div>`;
  box.querySelector('.mbody').innerHTML = bodyHTML;
  const acts = el('div', { class: 'acts' });
  actions.forEach(a => {
    acts.appendChild(el('button', { class: 'btn ' + (a.cls || 'ghost'), onclick: () => a.fn && a.fn(box) }), null);
    acts.lastChild.textContent = a.label;
  });
  if (actions.length) box.appendChild(acts);
  host.appendChild(box);
  host.classList.add('on');
  host.onclick = e => { if (e.target === host) closeModal(); };
  if (onMount) onMount(box);
  return box;
}
const closeModal = () => { const h = $('#modal'); h.classList.remove('on'); h.innerHTML = ''; };

/* ---------- clipboard ---------- */
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Скопировано'); }
  catch (e) {
    const ta = el('textarea'); ta.value = t; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('Скопировано'); } catch (_) { toast('Не удалось скопировать'); }
    ta.remove();
  }
}
