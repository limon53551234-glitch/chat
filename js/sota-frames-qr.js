// ============================================================================
// SOTA VISUALS v3.0 — CRISP LINE SVG ICONS, 28 VECTOR AVATAR FRAMES & BADGES
// Pure minimalist Apple / Telegram iOS & Desktop vector aesthetic (zero emojis)
// ============================================================================
(function (global) {
  'use strict';

  const ICONS = {
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    chevronRight: '<path d="M9 18l6-6-6-6"/>',
    close: '<path d="M18 6L6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L19 4m-2 2l3 3m-5 0l2 2"/>',
    wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    upload: '<path d="M12 16V4m0 0l-4 4m4-4l4 4"/><path d="M4 20h16"/>',
    download: '<path d="M12 4v12m0 0l-4-4m4 4l4-4"/><path d="M4 20h16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    wand: '<path d="M15 4V2m0 14v-2M8 9h2m10 0h2m-4.2-4.2L19 3.5M3 21l9-9m1.2-6.2L12 4.5"/>',
    moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"/>',
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
    layers: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    chats: '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    teams: '<polygon points="12 2 20.66 7 20.66 17 12 22 3.34 17 3.34 7"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    admin: '<path d="M3 18h18M5 15l-2-9 5.5 4L12 4l3.5 6L21 6l-2 9z"/>',
    send: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    sotaComb: '<polygon points="12,8.4 15.1,10.2 15.1,13.8 12,15.6 8.9,13.8 8.9,10.2" fill="#FBBF24" stroke="#FFFFFF" stroke-width="1.6"/><polygon points="12,2.2 14.8,3.8 14.8,7.0 12,8.6 9.2,7.0 9.2,3.8"/><polygon points="12,15.4 14.8,17.0 14.8,20.2 12,21.8 9.2,20.2 9.2,17.0"/><polygon points="17.6,5.4 20.4,7.0 20.4,10.2 17.6,11.8 14.8,10.2 14.8,7.0"/><polygon points="17.6,12.2 20.4,13.8 20.4,17.0 17.6,18.6 14.8,17.0 14.8,13.8"/><polygon points="6.4,5.4 9.2,7.0 9.2,10.2 6.4,11.8 3.6,10.2 3.6,7.0"/><polygon points="6.4,12.2 9.2,13.8 9.2,17.0 6.4,18.6 3.6,17.0 3.6,13.8"/>',
    paperclip: '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
    mic: '<rect x="9" y="2" width="6" height="11" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3m-4 0h8"/>',
    micOff: '<line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23M12 19v3m-4 0h8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    checks: '<path d="M18 6L7 17l-5-5"/><path d="M22 10l-7.5 7.5L13 16"/>',
    hex: '<polygon points="12 2.5 20.2 7.25 20.2 16.75 12 21.5 3.8 16.75 3.8 7.25"/>',
    pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16h14v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1z"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    reply: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    hash: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>',
    volume: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
    heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
    phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>',
    phoneOff: '<path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/>',
    play: '<polygon points="6 4 20 12 6 20 6 4" fill="currentColor"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>',
    file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/>',
    poll: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 19h2M19 14v2"/>',
    forward: '<polyline points="15 17 20 12 15 7"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/>',
    shieldAlert: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="0.8" fill="currentColor"/>',
    moreVert: '<circle cx="12" cy="5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="19" r="1.4" fill="currentColor"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    bellOff: '<path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/>',
    ban: '<circle cx="12" cy="12" r="9"/><line x1="5.7" y1="5.7" x2="18.3" y2="18.3"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9.5" x2="9.01" y2="9.5"/><line x1="15" y1="9.5" x2="15.01" y2="9.5"/>',
    eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>'
  };

  function icon(name, size = 20, strokeWidth = 1.8) {
    const body = ICONS[name] || ICONS.hex;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;display:inline-block;vertical-align:middle">${body}</svg>`;
  }

  // 8 Clean Telegram Avatar Colors
  const AVATAR_COLORS = [
    { id: 'tg_sky', name: 'Небесный', bg: '#56A3E6' },
    { id: 'tg_blue', name: 'Сапфир', bg: 'linear-gradient(135deg,#3B82F6,#1D4ED8)' },
    { id: 'tg_teal', name: 'Изумруд', bg: 'linear-gradient(135deg,#10B981,#047857)' },
    { id: 'tg_violet', name: 'Индиго', bg: 'linear-gradient(135deg,#8B5CF6,#6D28D9)' },
    { id: 'tg_amber', name: 'Янтарь', bg: 'linear-gradient(135deg,#F59E0B,#D97706)' },
    { id: 'tg_rose', name: 'Коралл', bg: 'linear-gradient(135deg,#F43F5E,#BE123C)' },
    { id: 'tg_cyan', name: 'Лазурь', bg: 'linear-gradient(135deg,#06B6D4,#0369A1)' },
    { id: 'tg_slate', name: 'Графит', bg: 'linear-gradient(135deg,#475569,#1E293B)' }
  ];

  // 28 Minimalist & Premium Vector SVG Avatar Frames
  const AVATAR_FRAMES = [
    { id: 'none', name: 'Без рамки', svg: () => '' },
    {
      id: 'tg_azure', name: 'Лазурь TG',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46.5" fill="none" stroke="#2AABEE" stroke-width="3.6"/></svg>`
    },
    {
      id: 'tg_premium', name: 'TG Премиум',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#5B86E5"/><stop offset="50%" stop-color="#9B51E0"/><stop offset="100%" stop-color="#F257A0"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp1)" stroke-width="4.2"/><circle cx="83" cy="17" r="3.4" fill="#A855F7" stroke="#fff" stroke-width="1.2"/></svg>`
    },
    {
      id: 'sota_gold_hex', name: 'Золотая Сота',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FCD34D"/><stop offset="50%" stop-color="#F59E0B"/><stop offset="100%" stop-color="#B45309"/></linearGradient></defs><polygon points="50,3 92,26 92,74 50,97 8,74 8,26" fill="none" stroke="url(#fp2)" stroke-width="4.2"/></svg>`
    },
    {
      id: 'founder_halo', name: 'Ореол Основателя',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp3" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FDE68A"/><stop offset="100%" stop-color="#D97706"/></linearGradient></defs><circle cx="50" cy="50" r="45.5" fill="none" stroke="url(#fp3)" stroke-width="4.4"/><circle cx="50" cy="50" r="49" fill="none" stroke="#F59E0B" stroke-opacity="0.45" stroke-width="1.3" stroke-dasharray="6 4"/></svg>`
    },
    {
      id: 'cyber_pulse', name: 'Кибер-Импульс',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#06B6D4" stroke-width="3.6" stroke-dasharray="40 8 12 8"/><circle cx="50" cy="50" r="48.5" fill="none" stroke="#38BDF8" stroke-width="1.2" stroke-dasharray="12 16"/></svg>`
    },
    {
      id: 'aurora_silk', name: 'Северный Шёлк',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp6" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#10B981"/><stop offset="50%" stop-color="#06B6D4"/><stop offset="100%" stop-color="#6366F1"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp6)" stroke-width="4.5"/></svg>`
    },
    {
      id: 'crimson_ring', name: 'Рубиновый Контур',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp7" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FB7185"/><stop offset="100%" stop-color="#BE123C"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp7)" stroke-width="4"/><circle cx="50" cy="4" r="3" fill="#F43F5E"/><circle cx="50" cy="96" r="3" fill="#BE123C"/></svg>`
    },
    {
      id: 'emerald_octagon', name: 'Изумрудная Грань',
      svg: () => `<svg viewBox="0 0 100 100"><polygon points="50,3 83,17 97,50 83,83 50,97 17,83 3,50 17,17" fill="none" stroke="#10B981" stroke-width="3.8"/><circle cx="50" cy="50" r="43" fill="none" stroke="#6EE7B7" stroke-width="1.1"/></svg>`
    },
    {
      id: 'arctic_prism', name: 'Ледяная Призма',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp9" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#BAE6FD"/><stop offset="50%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs><circle cx="50" cy="50" r="45.5" fill="none" stroke="url(#fp9)" stroke-width="3.8"/><polygon points="50,1 54,8 50,12 46,8" fill="#38BDF8"/><polygon points="50,99 54,92 50,88 46,92" fill="#0284C7"/></svg>`
    },
    {
      id: 'violet_nebula', name: 'Туманность',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp10" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#8B5CF6"/><stop offset="50%" stop-color="#EC4899"/><stop offset="100%" stop-color="#F59E0B"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp10)" stroke-width="4.4"/></svg>`
    },
    {
      id: 'minimal_obsidian', name: 'Графит Люкс',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#334155" stroke-width="4"/><circle cx="50" cy="50" r="48.5" fill="none" stroke="#94A3B8" stroke-width="1"/></svg>`
    },
    {
      id: 'saturn_orbit', name: 'Орбита',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="none" stroke="#6366F1" stroke-width="3.4"/><ellipse cx="50" cy="50" rx="49" ry="15" fill="none" stroke="#818CF8" stroke-width="1.8" transform="rotate(-22 50 50)"/><circle cx="85" cy="35" r="3.5" fill="#4F46E5"/></svg>`
    },
    {
      id: 'sunset_coral', name: 'Южный Закат',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp13" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FBBF24"/><stop offset="50%" stop-color="#F97316"/><stop offset="100%" stop-color="#E11D48"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp13)" stroke-width="4.4"/></svg>`
    },
    {
      id: 'double_platinum', name: 'Двойная Платина',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44.5" fill="none" stroke="#64748B" stroke-width="2.2"/><circle cx="50" cy="50" r="48" fill="none" stroke="#94A3B8" stroke-width="1.8"/></svg>`
    },
    {
      id: 'radar_tech', name: 'Радар Сети',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#22C55E" stroke-width="3" stroke-dasharray="18 5"/><path d="M50,1v8M50,91v8M1,50h8M91,50h8" stroke="#16A34A" stroke-width="2.4"/></svg>`
    },
    {
      id: 'royal_crown', name: 'Корона Империи',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="52" r="44" fill="none" stroke="#D97706" stroke-width="3.8"/><path d="M33,11 L39,3 L45,9 L50,1 L55,9 L61,3 L67,11 Z" fill="#F59E0B"/></svg>`
    },
    {
      id: 'sakura_ring', name: 'Розовый Кварц',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp17" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F9A8D4"/><stop offset="100%" stop-color="#EC4899"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp17)" stroke-width="4"/><circle cx="20" cy="20" r="4" fill="#F472B6"/><circle cx="80" cy="80" r="4" fill="#EC4899"/></svg>`
    },
    {
      id: 'electric_cobalt', name: 'Кобальт',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#2563EB" stroke-width="4.2" stroke-dasharray="55 7"/><circle cx="50" cy="50" r="43" fill="none" stroke="#60A5FA" stroke-width="1"/></svg>`
    },
    {
      id: 'mint_breeze', name: 'Мятный Бриз',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp19" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#34D399"/><stop offset="100%" stop-color="#0D9488"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp19)" stroke-width="4"/><circle cx="50" cy="50" r="48.5" fill="none" stroke="#14B8A6" stroke-width="1" stroke-dasharray="4 6"/></svg>`
    },
    {
      id: 'amethyst_gem', name: 'Аметист',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp20" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#C084FC"/><stop offset="100%" stop-color="#7E22CE"/></linearGradient></defs><polygon points="50,2 86,16 98,50 86,84 50,98 14,84 2,50 14,16" fill="none" stroke="url(#fp20)" stroke-width="3.8"/></svg>`
    },
    {
      id: 'magma_pulse', name: 'Вулкан',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#EA580C" stroke-width="4.5" stroke-dasharray="16 5 6 5"/><circle cx="50" cy="50" r="46" fill="none" stroke="#FACC15" stroke-width="1.4" stroke-dasharray="5 18"/></svg>`
    },
    {
      id: 'diamond_star', name: 'Северная Звезда',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="45.5" fill="none" stroke="#0EA5E9" stroke-width="3.4"/><path d="M50,0 L53,7 L60,10 L53,13 L50,20 L47,13 L40,10 L47,7 Z" fill="#0284C7"/></svg>`
    },
    {
      id: 'glitch_duotone', name: 'Неон-Дуэт',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="49" cy="50" r="45.5" fill="none" stroke="#06B6D4" stroke-width="3" stroke-dasharray="44 14"/><circle cx="51" cy="50" r="45.5" fill="none" stroke="#F43F5E" stroke-width="3" stroke-dasharray="22 18 32 10"/></svg>`
    },
    {
      id: 'honeycomb_cyan', name: 'Кибер-Сота',
      svg: () => `<svg viewBox="0 0 100 100"><polygon points="50,3 92,26 92,74 50,97 8,74 8,26" fill="none" stroke="#0EA5E9" stroke-width="3.8"/><polygon points="50,7 88,28 88,72 50,93 12,72 12,28" fill="none" stroke="#38BDF8" stroke-width="1.1" stroke-dasharray="6 4"/></svg>`
    },
    {
      id: 'olive_tactical', name: 'Тактик',
      svg: () => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="#65A30D" stroke-width="4" stroke-dasharray="28 6"/><circle cx="18" cy="20" r="3" fill="#84CC16"/><circle cx="82" cy="80" r="3" fill="#84CC16"/></svg>`
    },
    {
      id: 'crimson_hex', name: 'Багровая Сота',
      svg: () => `<svg viewBox="0 0 100 100"><polygon points="50,3 92,26 92,74 50,97 8,74 8,26" fill="none" stroke="#E11D48" stroke-width="4"/></svg>`
    },
    {
      id: 'infinity_blue', name: 'Глубокий Океан',
      svg: () => `<svg viewBox="0 0 100 100"><defs><linearGradient id="fp27" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#38BDF8"/><stop offset="50%" stop-color="#2563EB"/><stop offset="100%" stop-color="#4F46E5"/></linearGradient></defs><circle cx="50" cy="50" r="46" fill="none" stroke="url(#fp27)" stroke-width="4.6"/><circle cx="50" cy="50" r="42" fill="none" stroke="#93C5FD" stroke-width="1"/></svg>`
    }
  ];

  const ADMIN_BADGES = [
    { id: 'founder', label: 'Основатель', color: '#B7791F', bg: '#FFF8E6' },
    { id: 'verified', label: 'Верифицирован', color: '#1D6FD8', bg: '#E8F2FF' },
    { id: 'guardian', label: 'Страж сети', color: '#15803D', bg: '#E6F7ED' },
    { id: 'premium', label: 'Премиум', color: '#7E22CE', bg: '#F3E8FF' },
    { id: 'voice_lead', label: 'Голос эфира', color: '#BE185D', bg: '#FCE7F3' },
    { id: 'architect', label: 'Архитектор', color: '#0369A1', bg: '#E0F2FE' },
    { id: 'pioneer', label: 'Первопроходец', color: '#C2410C', bg: '#FFEDD5' },
    { id: 'legend', label: 'Легенда SOTA', color: '#4338CA', bg: '#E0E7FF' }
  ];

  function renderAvatarHTML(user, sizePx = 48, opts = {}) {
    const u = user || {};
    const frameObj = AVATAR_FRAMES.find(f => f.id === u.frameId) || AVATAR_FRAMES[0];
    const colorObj = AVATAR_COLORS.find(c => c.id === u.avatarPreset) || AVATAR_COLORS[0];
    const hasFrame = frameObj.id !== 'none';
    const innerSize = hasFrame ? Math.round(sizePx * 0.80) : sizePx;
    const offset = Math.round((sizePx - innerSize) / 2);
    const initial = ((u.displayName || u.username || 'U').trim().charAt(0) || 'U').toUpperCase();

    let coreHtml;
    if (u.avatarDataUrl && u.avatarDataUrl.startsWith('data:image/')) {
      coreHtml = `<img src="${u.avatarDataUrl}" alt="" style="width:${innerSize}px;height:${innerSize}px;border-radius:50%;object-fit:cover;position:absolute;top:${offset}px;left:${offset}px;"/>`;
    } else {
      const fontSz = Math.round(innerSize * 0.44);
      coreHtml = `<div style="width:${innerSize}px;height:${innerSize}px;border-radius:50%;background:${colorObj.bg};color:#fff;font-weight:600;position:absolute;top:${offset}px;left:${offset}px;display:flex;align-items:center;justify-content:center;font-size:${fontSz}px;user-select:none;letter-spacing:.01em">${initial}</div>`;
    }

    let cornerHtml = '';
    if (opts.isOwner) {
      const bSz = Math.max(18, Math.round(sizePx * 0.28));
      cornerHtml = `<span class="av-hex-corner" style="width:${bSz}px;height:${bSz}px"><svg viewBox="0 0 24 24" width="${Math.round(bSz * 0.62)}" height="${Math.round(bSz * 0.62)}" fill="none" stroke="#D97706" stroke-width="2.4"><polygon points="12 2.5 20.2 7.25 20.2 16.75 12 21.5 3.8 16.75 3.8 7.25"/></svg></span>`;
    } else if (u.onlineStatus === 'online' && !opts.hideOnline) {
      const dSz = Math.max(10, Math.round(sizePx * 0.23));
      cornerHtml = `<span class="sota-status-dot status-online" style="width:${dSz}px;height:${dSz}px"></span>`;
    }

    const spinIds = new Set(['tg_premium', 'founder_halo', 'cyber_pulse', 'aurora_silk', 'violet_nebula', 'saturn_orbit', 'sunset_coral', 'radar_tech', 'electric_cobalt', 'mint_breeze', 'magma_pulse', 'glitch_duotone', 'olive_tactical', 'infinity_blue']);
    const animCls = spinIds.has(frameObj.id) ? 'sota-frame-live sota-frame-spin' : 'sota-frame-live sota-frame-breath';

    return `<div class="sota-avatar-wrap" style="width:${sizePx}px;height:${sizePx}px;position:relative;flex-shrink:0;display:inline-block">
      ${coreHtml}
      ${hasFrame ? `<div class="${animCls}" style="position:absolute;inset:0;pointer-events:none">${frameObj.svg()}</div>` : ''}
      ${cornerHtml}
    </div>`;
  }

  function renderBadgesHTML(badgeIds, compact = false) {
    if (!Array.isArray(badgeIds) || !badgeIds.length) return '';
    return badgeIds.map(id => {
      const b = ADMIN_BADGES.find(x => x.id === id);
      if (!b) return '';
      const hexSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.3" style="flex-shrink:0"><polygon points="12 2.5 20.2 7.25 20.2 16.75 12 21.5 3.8 16.75 3.8 7.25"/></svg>`;
      return compact
        ? `<span class="sota-badge-tag" title="${b.label}" style="color:${b.color};background:${b.bg}">${hexSvg}</span>`
        : `<span class="sota-badge-tag" style="color:${b.color};background:${b.bg}">${hexSvg}<span>${b.label}</span></span>`;
    }).join('');
  }

  // =========================================================================
  // ISO/IEC 18004 Offline SVG QR-Code Generator (Versions 1..9 Level L, Byte Mode)
  // =========================================================================
  const QR_VERSIONS_L = [
    null,
    { v: 1, total: 26,  data: 19,  blocks: 1, ec: 7,  align: [] },
    { v: 2, total: 44,  data: 34,  blocks: 1, ec: 10, align: [6, 18] },
    { v: 3, total: 70,  data: 55,  blocks: 1, ec: 15, align: [6, 22] },
    { v: 4, total: 100, data: 80,  blocks: 1, ec: 20, align: [6, 26] },
    { v: 5, total: 134, data: 108, blocks: 1, ec: 26, align: [6, 30] },
    { v: 6, total: 172, data: 136, blocks: 2, ec: 18, align: [6, 34] },
    { v: 7, total: 196, data: 156, blocks: 2, ec: 20, align: [6, 22, 38] },
    { v: 8, total: 242, data: 194, blocks: 2, ec: 24, align: [6, 24, 42] },
    { v: 9, total: 292, data: 232, blocks: 2, ec: 30, align: [6, 26, 46] }
  ];

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGF() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11D;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsComputeEC(dataBytes, ecLen) {
    let gen = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(gen.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= gfMul(gen[j], factor);
      }
      gen = next;
    }
    const rem = new Uint8Array(ecLen);
    for (let i = 0; i < dataBytes.length; i++) {
      const lead = dataBytes[i] ^ rem[0];
      for (let j = 0; j < ecLen - 1; j++) rem[j] = rem[j + 1];
      rem[ecLen - 1] = 0;
      if (lead !== 0) {
        for (let j = 0; j < ecLen; j++) rem[j] ^= gfMul(gen[j + 1], lead);
      }
    }
    return rem;
  }

  function renderQrSVG(text, sizePx = 210) {
    const bytes = new TextEncoder().encode(String(text || ''));
    let spec = null;
    for (let v = 1; v <= 9; v++) {
      if (bytes.length + 2 <= QR_VERSIONS_L[v].data) { spec = QR_VERSIONS_L[v]; break; }
    }
    if (!spec) spec = QR_VERSIONS_L[9];
    const maxLen = Math.min(bytes.length, spec.data - 2);
    const payload = bytes.slice(0, maxLen);

    // Build bit stream: Mode 0100 (4 bits) + len (8 bits) + payload + terminator
    const bits = [];
    const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);
    const totalDataBits = spec.data * 8;
    const term = Math.min(4, totalDataBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCodewords = new Uint8Array(spec.data);
    for (let i = 0; i < bits.length / 8; i++) {
      let b = 0;
      for (let k = 0; k < 8; k++) b = (b << 1) | bits[i * 8 + k];
      dataCodewords[i] = b;
    }
    const pads = [0xEC, 0x11];
    for (let i = bits.length / 8, p = 0; i < spec.data; i++, p ^= 1) {
      dataCodewords[i] = pads[p];
    }

    // Split into RS blocks & interleave
    const blockDataLen = spec.data / spec.blocks;
    const dBlocks = [];
    const eBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const slice = dataCodewords.slice(b * blockDataLen, (b + 1) * blockDataLen);
      dBlocks.push(slice);
      eBlocks.push(rsComputeEC(slice, spec.ec));
    }
    const finalBytes = [];
    for (let i = 0; i < blockDataLen; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(dBlocks[b][i]);
    }
    for (let i = 0; i < spec.ec; i++) {
      for (let b = 0; b < spec.blocks; b++) finalBytes.push(eBlocks[b][i]);
    }

    // Matrix construction
    const N = spec.v * 4 + 17;
    const grid = Array.from({ length: N }, () => new Uint8Array(N));
    const isFunc = Array.from({ length: N }, () => new Uint8Array(N));
    const setFunc = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      grid[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    };

    const drawFinder = (tr, tc) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFunc(tr + dr, tc + dc, inOuter && (isBorder || isCore));
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, N - 7);
    drawFinder(N - 7, 0);

    // Alignment patterns
    for (let i = 0; i < spec.align.length; i++) {
      for (let j = 0; j < spec.align.length; j++) {
        const ar = spec.align[i], ac = spec.align[j];
        if ((ar < 9 && ac < 9) || (ar < 9 && ac > N - 10) || (ar > N - 10 && ac < 9)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setFunc(ar + dr, ac + dc, dark);
          }
        }
      }
    }

    // Timing patterns + Dark module
    for (let i = 8; i < N - 8; i++) {
      if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
    }
    setFunc(4 * spec.v + 9, 8, true);

    // Reserve format info & version info areas
    for (let i = 0; i <= 8; i++) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][N - 1 - i]) setFunc(8, N - 1 - i, false);
      if (!isFunc[N - 1 - i][8]) setFunc(N - 1 - i, 8, false);
    }
    if (spec.v >= 7) {
      let rem = spec.v;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      const vBits = (spec.v << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >>> i) & 1) === 1;
        const a = N - 11 + (i % 3), b = Math.floor(i / 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    // Place data + EC bits upward/downward zigzag
    let bitIdx = 0;
    const totalBits = finalBytes.length * 8;
    let upward = true;
    for (let right = N - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < N; vert++) {
        const r = upward ? (N - 1 - vert) : vert;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (!isFunc[r][c]) {
            let dark = false;
            if (bitIdx < totalBits) {
              dark = ((finalBytes[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
              bitIdx++;
            }
            // Apply Mask 0: (r + c) % 2 === 0
            if ((r + c) % 2 === 0) dark = !dark;
            grid[r][c] = dark ? 1 : 0;
          }
        }
      }
      upward = !upward;
    }

    // Format Info for Level L (01) + Mask 0 (000) -> data = 0b01000 = 8
    let fRem = 0b01000;
    for (let i = 0; i < 10; i++) fRem = (fRem << 1) ^ ((fRem >>> 9) * 0x537);
    const fBits = ((0b01000 << 10) | fRem) ^ 0x5412;
    const fBit = (i) => ((fBits >>> i) & 1) === 1;

    for (let i = 0; i <= 5; i++) setFunc(8, i, fBit(i));
    setFunc(8, 7, fBit(6));
    setFunc(8, 8, fBit(7));
    setFunc(7, 8, fBit(8));
    for (let i = 9; i < 15; i++) setFunc(14 - i, 8, fBit(i));

    for (let i = 0; i < 8; i++) setFunc(8, N - 1 - i, fBit(i));
    for (let i = 8; i < 15; i++) setFunc(N - 15 + i, 8, fBit(i));

    // Render crisp SVG path with 4-module quiet zone
    const quiet = 4;
    const dim = N + quiet * 2;
    let d = '';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c]) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
    return `<svg viewBox="0 0 ${dim} ${dim}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" style="border-radius:16px;background:#FFFFFF;box-shadow:0 4px 18px rgba(0,0,0,0.08);display:block;margin:0 auto">
      <rect width="${dim}" height="${dim}" fill="#FFFFFF"/>
      <path d="${d}" fill="#111318"/>
    </svg>`;
  }


  // Original small vector status stickers. Decorative only: never grant admin/verified roles.
  const NAME_STICKERS = [
    {id:'honey',name:'Сота',bg:'#FFF2C6',ink:'#BD7100',art:'<path d="M16 4 26 10v12l-10 6L6 22V10Z" fill="#FFC847"/><path d="m16 10 5 3v6l-5 3-5-3v-6Z" fill="#FFF8D7"/><path d="m16 4 10 6v12l-10 6L6 22V10Z" fill="none" stroke="#BD7100" stroke-width="1.7"/><path d="m8 7 1-3m15 21 2 2" stroke="#BD7100" stroke-width="1.6"/>'},
    {id:'rocket',name:'Ракета',bg:'#DFECFF',ink:'#4366D9',art:'<path d="m11 18-5 1 2-7 7-1" fill="#7B8CF5"/><path d="m14 21-1 5 7-2 1-7" fill="#7B8CF5"/><path d="M10 18C13 9 20 5 27 5c0 8-4 14-13 17Z" fill="#F7FBFF" stroke="#4366D9" stroke-width="1.6"/><circle cx="21" cy="11" r="3" fill="#67C8FF" stroke="#4366D9" stroke-width="1.5"/><path d="m10 22-5 5 2-6Z" fill="#FFB443"/>'},
    {id:'coffee',name:'Кофе',bg:'#F9EADB',ink:'#96624B',art:'<path d="M23 12h2a4 4 0 0 1 0 8h-2" fill="none" stroke="#96624B" stroke-width="2.6"/><path d="M7 11h16v9a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z" fill="#FFF9EE" stroke="#96624B" stroke-width="1.7"/><path d="M5 27h21M12 8c-3-3 3-3 0-6m7 6c-3-3 3-3 0-6" fill="none" stroke="#C68A67" stroke-width="1.6" stroke-linecap="round"/><path d="M11 15h8v4h-8Z" fill="#E5BE99"/>'},
    {id:'moon',name:'Не беспокоить',bg:'#EBE5FF',ink:'#7358B5',art:'<path d="M21 5a10 10 0 1 0 7 16A10 10 0 0 1 21 5Z" fill="#B69BEF" stroke="#7358B5" stroke-width="1.6"/><path d="m25 4 1 3 3 1-3 1-1 3-1-3-3-1 3-1ZM11 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1Z" fill="#FFDC7D"/>'},
    {id:'leaf',name:'На природе',bg:'#DFF5E8',ink:'#338766',art:'<path d="M7 23C1 11 15 6 27 5c-1 13-7 25-20 18Z" fill="#6BD5A3" stroke="#338766" stroke-width="1.7"/><path d="M6 27 23 10M12 21v-7m5 2h7" stroke="#338766" stroke-width="1.8" fill="none" stroke-linecap="round"/>'},
    {id:'music',name:'В наушниках',bg:'#DFEFF8',ink:'#31769A',art:'<path d="M6 18v-3a10 10 0 0 1 20 0v3" fill="none" stroke="#31769A" stroke-width="3"/><rect x="4" y="15" width="7" height="12" rx="3.5" fill="#7BC7E9" stroke="#31769A" stroke-width="1.6"/><rect x="21" y="15" width="7" height="12" rx="3.5" fill="#7BC7E9" stroke="#31769A" stroke-width="1.6"/><path d="M11 15v12m10-12v12" stroke="#E8F8FF" stroke-width="1.5"/>'}
  ];
  function renderNameSticker(id, size = 22) {
    const sticker = NAME_STICKERS.find(item => item.id === id);
    if (!sticker) return '';
    const px = Math.max(16, Math.min(80, Number(size) || 22));
    return `<span class="name-sticker" title="${sticker.name}" aria-label="Статус: ${sticker.name}" role="img" data-sticker="${sticker.id}"><svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 36 36" aria-hidden="true"><rect x="1" y="1" width="34" height="34" rx="12" fill="white"/><rect x="2.5" y="2.5" width="31" height="31" rx="10.5" fill="${sticker.bg}"/><g transform="translate(2 2)">${sticker.art}</g></svg></span>`;
  }

  global.SotaVisuals = {
    NAME_STICKERS, renderNameSticker,
    icon,
    AVATAR_COLORS,
    AVATAR_FRAMES,
    ADMIN_BADGES,
    renderAvatarHTML,
    renderBadgesHTML,
    renderQrSVG
  };
})(window);
