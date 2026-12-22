// ============================================================================
// SOTA MESSENGER v4.4.1 — TELEGRAM UI + DUAL-TRANSPORT :443 E2EE MESH CONTROLLER
// Features: Saved Vault, Any-File Chunked E2EE, Edit/Forward/Typing/Receipts,
// Voice Notes, 1-on-1 DM Calls, Custom Relays, Offline QR, Polls & Admin Security
// ============================================================================
(function (global) {
  'use strict';

  const GLOBAL_HUB_SEED = 'sota-network-global-directory-v3';
  const FOUNDER_SECRET_CODE = 'SOTA-7749';
  const STORAGE_KEY = 'sota_state_v3';
  const SAVED_CHAT_ID = 'chat_saved_me';
  const APP_VERSION = '4.4.1';
  const nameSticker = (u, size = 22) => SotaVisuals.renderNameSticker(u?.nameStickerId, size);

  const diskStore = {
    durableKey(key) { return key.startsWith('sota_critical_v1:') || ['sota_last_session_v3', 'sota_theme_v3', 'sota_anim_v3'].includes(key); },
    getItem(key) {
      if (this.durableKey(key) && global.SotaAndroid?.readPersistent) {
        try { const value = global.SotaAndroid.readPersistent(key); if (value) return value; } catch (_) {}
      }
      try { return localStorage.getItem(key); } catch (_) { return null; }
    },
    setItem(key, value) {
      let mirrored = false;
      if (this.durableKey(key) && global.SotaAndroid?.writePersistent) {
        try { mirrored = global.SotaAndroid.writePersistent(key, String(value)) === true; } catch (_) {}
      }
      try { localStorage.setItem(key, value); } catch (error) { if (!mirrored) throw error; }
    },
    removeItem(key) {
      if (this.durableKey(key) && global.SotaAndroid?.removePersistent) global.SotaAndroid.removePersistent(key);
      try { localStorage.removeItem(key); } catch (_) {}
    }
  };
  let profileEditDraft = null;
  let storageWarningShown = false;
  function warnStorageFailure() {
    if (storageWarningShown) return;
    storageWarningShown = true;
    showToast('Не удалось сохранить все данные: хранилище заполнено или недоступно. Экспортируйте резервную копию в профиле.');
  }
  function readStoredJson(key) {
    try { const raw = diskStore.getItem(key); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }


  const DEFAULT_PERMS = {
    sendMessages: true,
    sendMedia: true,
    connectVoice: true,
    pinMessages: false,
    deleteMessages: false,
    inviteUsers: true,
    manageRoles: false
  };

  const ic = (name, sz = 20) => SotaVisuals.icon(name, sz);
  let mesh = new SotaCrypto.SotaMeshNode();
  let founderGenesisPubHex = null;
  let heartbeatTimer = null;
  let lastWhoisReplyTs = 0;
  let lastTypingSentTs = 0;
  let lastMyMsgSentTs = 0;

  // Ephemeral runtime state (not bloated into localStorage)
  const typingMap = {};         // streamKey -> { pubHex: { name, until } }
  const incomingFileBufs = {};  // transferId -> { meta, chunks: [], received: 0 }
  const memoryFileBlobs = {};   // msgId -> objectUrl / dataUrl
  const msgBurstTracker = {};   // pubHex -> [timestamps]
  const nameChangeTracker = {}; // pubHex -> { lastName, timestamps: [] }

  // Voice Note Recorder & Player state
  let voiceRecorder = null;
  let voiceRecStream = null;
  let voiceRecChunks = [];
  let voiceRecStartTs = 0;
  let voiceRecTimer = null;
  let voiceAnalyserCtx = null;
  let voiceWaveSamples = [];
  let activeVoiceAudio = null;
  let activeVoiceMsgId = null;
  let voicePlaybackRate = 1;

  // 1-on-1 Direct Call state & Zero-Flicker Route Tracker
  let directCall = null; // { callId, chatId, peerPub, state, startedAt, voiceSeed, minimized, muted, speakerBoost, keyEmojis }
  let ringAudioCtx = null;
  let callLevelCtx = null;
  let lastRenderedRouteKey = '';

  const QUICK_REACTIONS = ['❤️', '🔥', '👍', '😂', '👀', '🎉'];

  const CALL_EMOJIS = [
    '🦊','🚀','💎','🔥','⚡','🌊','🍀','🌙','🦁','🎯','🛡️','🐝','🌟','🎸','🏔️','🐬',
    '🍒','🔮','🧭','🪐','🦋','👑','❄️','🌻','🐳','🎲','🔑','🌈','🦅','🏆','🍋','🛸'
  ];

  function setHtmlIfChanged(el, nextHtml) {
    if (!el) return false;
    if (el._cachedHtml === nextHtml) return false;
    el._cachedHtml = nextHtml;
    el.innerHTML = nextHtml;
    return true;
  }

  let state = {
    authMode: 'register',
    me: null,
    lastRelayVaultSyncTs: 0,
    users: {},
    readReceipts: {}, // streamKey -> maxPeerReadTs
    myReadUpTo: {},   // streamKey -> myLastReadTs
    leftSpaces: {},   // spaceId -> timestamp (prevents re-adding left groups/teams)
    pinnedSpaces: {}, // spaceId -> timestamp
    mutedSpaces: {},  // spaceId -> true
    blockedPeers: {}, // pubHex -> true
    drafts: {},       // streamKey -> text
    moderation: {
      ownerPub: null,
      ownerUser: null,
      ownerClaimedAt: 0,
      ownerProofSig: null,
      coAdmins: {},
      bans: {},
      timeouts: {},
      badges: {},
      securityPolicy: {
        quarantineNewAccounts: false,
        slowmodeSec: 0,
        lockdownVerifiedOnly: false,
        updatedAt: 0
      },
      securityEvents: [], // { id, ts, severity, pubHex, actorName, reason }
      rules: '1. Уважайте участников сети SOTA и не нарушайте приватность собеседников.\n2. Строго запрещён спам, фишинг, мошенничество и вредоносные файлы.\n3. Соблюдайте тематику групповых чатов и топиков внутри Команд.\n4. Пользователь самостоятельно отвечает за сохранность своего пароля и ключей E2EE.',
      rulesUpdatedAt: Date.now(),
      journal: []
    },
    chats: {},
    teams: {},
    messages: {},
    ui: {
      stageView: 'chat',       // 'chat' | 'team' | 'profile' | 'network' | 'admin' | 'contacts' | 'rules'
      adminTab: 'users',       // 'users' | 'security' | 'rules' | 'journal'
      adminSearch: '',
      folder: 'all',           // 'all' | 'dms' | 'groups' | 'teams'
      viewingTeamTopics: null,
      activeChatId: null,
      activeTeamId: null,
      activeChannelId: null,
      replyTo: null,
      editingMsg: null,
      chatSearchOpen: false,
      chatSearchQuery: '',
      chatSearchIdx: 0,
      openReactMsgId: null,
      recordingVoice: false,
      fileUploadProgress: null, // string label while chunking
      voiceRoomKey: null,
      micMuted: false,
      theme: diskStore.getItem('sota_theme_v3') || 'light',
      anim: diskStore.getItem('sota_anim_v3') || 'full'
    }
  };

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function showToast(text) {
    let el = document.getElementById('sotaToastEl');
    if (!el) {
      el = document.createElement('div');
      el.id = 'sotaToastEl';
      el.style.cssText = 'position:fixed;bottom:26px;left:50%;transform:translate3d(-50%,12px,0);z-index:2600;background:rgba(15,23,42,0.92);backdrop-filter:blur(10px);color:#fff;padding:10px 18px;border-radius:99px;font-size:13.5px;font-weight:600;box-shadow:0 10px 28px rgba(0,0,0,0.28);pointer-events:none;opacity:0;transition:opacity .22s cubic-bezier(.22,1,.36,1),transform .22s cubic-bezier(.22,1,.36,1)';
      document.body.appendChild(el);
    }
    el.textContent = text;
    requestAnimationFrame(() => {
      el.style.opacity = '1';
      el.style.transform = 'translate3d(-50%,0,0)';
    });
    clearTimeout(el._tid);
    el._tid = setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translate3d(-50%,10px,0)';
    }, 2500);
  }

  function copyTextSafe(txt, label = 'Скопировано') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => showToast(label)).catch(() => fallbackCopy(txt, label));
    } else {
      fallbackCopy(txt, label);
    }
  }

  function fallbackCopy(txt, label) {
    const ta = document.createElement('textarea');
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (_) {}
    ta.remove();
    showToast(label);
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' Б';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' КБ';
    return (n / 1048576).toFixed(2) + ' МБ';
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r < 10 ? '0' + r : r}`;
  }

  function relTime(ts) {
    if (!ts) return 'только что';
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 45) return 'только что';
    if (diff < 3600) return `${Math.floor(diff / 60)} мин назад`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} ч назад`;
    return new Date(ts).toLocaleDateString('ru-RU');
  }

  function isUserOwner(pubHex) {
    return !!(pubHex && state.moderation.ownerPub && state.moderation.ownerPub === pubHex);
  }

  function isUserAdmin(pubHex) {
    if (!pubHex) return false;
    if (isUserOwner(pubHex)) return true;
    return !!(state.moderation.coAdmins && state.moderation.coAdmins[pubHex]);
  }

  function isUserVerified(pubHex) {
    if (isUserAdmin(pubHex)) return true;
    const b = state.moderation.badges && state.moderation.badges[pubHex];
    return Array.isArray(b) && b.length > 0;
  }

  function amIAdmin() {
    return !!(state.me && isUserAdmin(state.me.pubHex));
  }

  function applyAppearance() {
    document.documentElement.setAttribute('data-theme', state.ui.theme);
    document.documentElement.setAttribute('data-anim', state.ui.anim);
    diskStore.setItem('sota_theme_v3', state.ui.theme);
    diskStore.setItem('sota_anim_v3', state.ui.anim);
    const thBtn = document.getElementById('drawerThemeBtn');
    if (thBtn) thBtn.innerHTML = ic(state.ui.theme === 'light' ? 'moon' : 'sun', 20);
    if (global.SotaAndroid && typeof global.SotaAndroid.setDarkTheme === 'function') {
      try { global.SotaAndroid.setDarkTheme(state.ui.theme === 'dark'); } catch (_) {}
    }
  }

  function cycleTheme() {
    state.ui.theme = state.ui.theme === 'light' ? 'dark' : 'light';
    applyAppearance();
    if (state.ui.stageView === 'profile') renderStage();
  }

  function toggleAnimations() {
    const order = ['full', 'soft', 'off'];
    state.ui.anim = order[(order.indexOf(state.ui.anim) + 1) % order.length];
    applyAppearance();
    if (state.ui.stageView === 'profile') renderStage();
  }

  function addJournalEntry(text) {
    touchModeration();
    state.moderation.journal = state.moderation.journal || [];
    state.moderation.journal.unshift({
      id: 'j_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      ts: Date.now(),
      actor: state.me ? state.me.displayName : 'Система',
      text
    });
    if (state.moderation.journal.length > 80) state.moderation.journal.length = 80;
  }

  function recordSecurityEvent(severity, pubHex, reason) {
    state.moderation.securityEvents = state.moderation.securityEvents || [];
    const u = pubHex ? state.users[pubHex] : null;
    const actorName = u ? `${u.displayName} (@${u.username})` : (pubHex ? pubHex.slice(0, 12) + '…' : 'Неизвестный узел');
    // Deduplicate identical reason + pubHex within 20s
    const recent = state.moderation.securityEvents.find(
      e => e.pubHex === pubHex && e.reason === reason && (Date.now() - e.ts) < 20000
    );
    if (recent) {
      recent.ts = Date.now();
      return;
    }
    state.moderation.securityEvents.unshift({
      id: 'sec_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      ts: Date.now(),
      severity: severity || 'warn',
      pubHex: pubHex || '',
      actorName,
      reason
    });
    if (state.moderation.securityEvents.length > 80) state.moderation.securityEvents.length = 80;
    saveLocal();
    if (state.ui.stageView === 'admin') renderStage();
  }

  function getAccountsCreatedWithin(msWindow) {
    const now = Date.now();
    return Object.values(state.users).filter(u => {
      const born = u.createdAt || u.firstSeenAt || 0;
      return born > 0 && (now - born) <= msWindow;
    });
  }

  function saveLocal() {
    if (!state.me) return false;
    // Save small, essential records FIRST; media/history quota must not erase bans/settings.
    const critical = {
      me: state.me, moderation: state.moderation,
      leftSpaces: state.leftSpaces, pinnedSpaces: state.pinnedSpaces,
      mutedSpaces: state.mutedSpaces, blockedPeers: state.blockedPeers,
      drafts: state.drafts, preferencesUpdatedAt: state.preferencesUpdatedAt || 0,
      profileUpdatedAt: state.profileUpdatedAt || 0, chats: state.chats, teams: state.teams
    };
    let ok = true;
    for (const [key, value] of [
      ['sota_critical_v1:moderation', { moderation: state.moderation }],
      ['sota_critical_v1:' + state.me.username, critical]
    ]) {
      try { diskStore.setItem(key, JSON.stringify(value)); } catch (_) { ok = false; warnStorageFailure(); }
    }
    try {
      diskStore.setItem(STORAGE_KEY + ':' + state.me.username, JSON.stringify({
        ...critical, users: state.users, readReceipts: state.readReceipts,
        myReadUpTo: state.myReadUpTo, messages: state.messages
      }));
      diskStore.setItem(STORAGE_KEY + ':shared_net', JSON.stringify({ users: state.users, moderation: state.moderation }));
    } catch (_) { ok = false; warnStorageFailure(); }
    return ok;
  }

  function loadLocal(username) {
    const net = readStoredJson(STORAGE_KEY + ':shared_net');
    const full = readStoredJson(STORAGE_KEY + ':' + username);
    const small = readStoredJson('sota_critical_v1:' + username);
    if (net?.users) Object.assign(state.users, net.users);
    if (full?.users) Object.assign(state.users, full.users);
    // Moderation snapshots are ordered by revision, never by arrival order.
    for (const source of [net, full, small, readStoredJson('sota_critical_v1:moderation')]) {
      if (source?.moderation) mergeModerationState(source.moderation);
    }
    const d = small || full;
    if (!d) return null;
    for (const k of ['leftSpaces','pinnedSpaces','mutedSpaces','blockedPeers','drafts','chats','teams']) state[k] = d[k] || {};
    state.preferencesUpdatedAt = d.preferencesUpdatedAt || 0;
    state.profileUpdatedAt = d.profileUpdatedAt || 0;
    if (full?.readReceipts) state.readReceipts = full.readReceipts;
    if (full?.myReadUpTo) state.myReadUpTo = full.myReadUpTo;
    state.messages = full?.messages || {};
    return d.me || null;
  }

  function moderationRevision(m) {
    if (Number(m.updatedAt) > 0) return Number(m.updatedAt);
    // Migrate old snapshots using their last actual operation, not default rules date.
    return Math.max(0, ...Object.values(m.bans || {}).map(b => Number(b.ts) || 0),
      ...(m.journal || []).map(j => Number(j.ts) || 0));
  }
  function touchModeration() {
    state.moderation.updatedAt = Math.max(Date.now(), moderationRevision(state.moderation) + 1);
    state.moderation.updatedBy = state.me?.pubHex || '';
  }

  function mergeModerationState(inc) {
    if (!inc) return false;
    const incomingRev = moderationRevision(inc);
    const currentRev = moderationRevision(state.moderation);
    if (incomingRev < currentRev) return false;
    if (incomingRev === currentRev && (state.moderation.updatedAt || 0) > 0 &&
        String(inc.updatedBy || '') <= String(state.moderation.updatedBy || '')) return false;
    if (inc.ownerPub && inc.ownerProofSig) {
      if (!state.moderation.ownerPub || (inc.ownerClaimedAt > 0 && inc.ownerClaimedAt < state.moderation.ownerClaimedAt)) {
        state.moderation.ownerPub = inc.ownerPub;
        state.moderation.ownerUser = inc.ownerUser || '';
        state.moderation.ownerClaimedAt = inc.ownerClaimedAt || Date.now();
        state.moderation.ownerProofSig = inc.ownerProofSig;
      }
    }
    if (inc.coAdmins) state.moderation.coAdmins = { ...inc.coAdmins };
    if (inc.bans) state.moderation.bans = { ...inc.bans };
    if (inc.timeouts) state.moderation.timeouts = { ...inc.timeouts };
    if (inc.badges) state.moderation.badges = { ...inc.badges };
    if (inc.securityPolicy) {
      const curUp = (state.moderation.securityPolicy && state.moderation.securityPolicy.updatedAt) || 0;
      if (!curUp || (inc.securityPolicy.updatedAt || 0) >= curUp) {
        state.moderation.securityPolicy = {
          quarantineNewAccounts: !!inc.securityPolicy.quarantineNewAccounts,
          slowmodeSec: Number(inc.securityPolicy.slowmodeSec) || 0,
          lockdownVerifiedOnly: !!inc.securityPolicy.lockdownVerifiedOnly,
          updatedAt: inc.securityPolicy.updatedAt || Date.now()
        };
      }
    }
    if (Array.isArray(inc.securityEvents)) state.moderation.securityEvents = inc.securityEvents.slice(0, 80);
    if (typeof inc.rules === 'string') state.moderation.rules = inc.rules;
    if (inc.rulesUpdatedAt) state.moderation.rulesUpdatedAt = inc.rulesUpdatedAt;
    if (Array.isArray(inc.journal)) state.moderation.journal = inc.journal.slice(0, 80);
    state.moderation.updatedAt = incomingRev;
    state.moderation.updatedBy = inc.updatedBy || '';
    return true;
  }

  // --- Boot & Auth ---
  async function init() {
    applyAppearance();
    document.getElementById('authLogoSlot').innerHTML = ic('sotaComb', 38);
    document.getElementById('banIconSlot').innerHTML = ic('shield', 44);
    document.getElementById('btnOpenDrawer').innerHTML = ic('menu', 22);
    document.getElementById('searchIconSlot').innerHTML = ic('search', 17);
    document.getElementById('fabMainBtn').innerHTML = ic('edit', 21);
    document.getElementById('fabMenu').innerHTML = `
      <button onclick="SotaApp.toggleFab(false);SotaApp.openChat('${SAVED_CHAT_ID}')">${ic('bookmark', 18)}<span>Избранное (личное облако)</span></button>
      <button onclick="SotaApp.toggleFab(false);SotaApp.openPage('contacts')">${ic('user', 18)}<span>Найти человека по ID / @логину</span></button>
      <button onclick="SotaApp.toggleFab(false);SotaApp.openCreateChatModal()">${ic('chats', 18)}<span>Создать групповой чат</span></button>
      <button onclick="SotaApp.toggleFab(false);SotaApp.openCreateTeamModal()">${ic('teams', 18)}<span>Создать Команду с топиками</span></button>
      <button onclick="SotaApp.toggleFab(false);SotaApp.openJoinModal()">${ic('qr', 18)}<span>Войти по коду / QR</span></button>
    `;

    const genKp = await SotaCrypto.deriveAccountKeypair('__sota_founder_genesis_v3__', FOUNDER_SECRET_CODE);
    founderGenesisPubHex = genKp.pubHex;

    let networkUiTimer441=null;
    mesh.onStatusChange = () => {if(networkUiTimer441)return;networkUiTimer441=setTimeout(()=>{networkUiTimer441=null;renderDrawer();if(state.ui.stageView==='network')renderStage();},directCall||voiceRoom44?1000:250);};
    mesh.onPacket = handleIncomingPacket;
    // Only the dedicated media connection may play audio in 4.4+ calls.
    mesh.onRemoteVoiceStream = () => {};
    mesh.onSecurityAnomaly = (reason, senderPub) => {
      recordSecurityEvent('crit', senderPub, reason || 'Отклонён пакет с недействительной подписью Schnorr');
    };
    mesh.onNodeConnected = () => {
      if (state.me) {
        broadcastMyProfile();
        requestNetworkWhois();
        if (amIAdmin()) publishModerationState();
      }
    };

    // Global Keyboard Shortcuts (Ctrl+F in-chat search, Esc closes popovers/lightbox) + Paste & Drag-Drop
    document.addEventListener('keydown', (e) => {
      if (!state.me) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        if (state.ui.stageView === 'chat' || state.ui.stageView === 'team') {
          e.preventDefault();
          toggleChatSearch(true);
        }
      } else if (e.key === 'Escape') {
        const lb = document.getElementById('photoLightbox');
        if (lb && !lb.classList.contains('hidden')) { closePhotoLightbox(); return; }
        if (state.ui.openReactMsgId) { state.ui.openReactMsgId = null; renderStage(); return; }
        if (state.ui.chatSearchOpen) { toggleChatSearch(false); }
      }
    });

    document.addEventListener('click', (e) => {
      if (state.ui.openReactMsgId && !e.target.closest('.react-picker-wrap')) {
        state.ui.openReactMsgId = null;
        renderStage();
      }
    });

    document.addEventListener('paste', (e) => {
      if (!state.me) return;
      if (state.ui.stageView !== 'chat' && state.ui.stageView !== 'team') return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.kind === 'file' && it.type.startsWith('image/')) {
          const blob = it.getAsFile();
          if (blob) {
            e.preventDefault();
            compressAndSendImageFile(blob);
            return;
          }
        }
      }
    });

    document.addEventListener('dragover', (e) => {
      if (!state.me || (state.ui.stageView !== 'chat' && state.ui.stageView !== 'team')) return;
      const canvas = document.querySelector('.chat-canvas');
      if (canvas && e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
        canvas.classList.add('drag-over');
      }
    });
    document.addEventListener('dragleave', (e) => {
      const canvas = document.querySelector('.chat-canvas');
      if (canvas && (!e.relatedTarget || !canvas.contains(e.relatedTarget))) {
        canvas.classList.remove('drag-over');
      }
    });
    document.addEventListener('drop', (e) => {
      const canvas = document.querySelector('.chat-canvas');
      if (canvas) canvas.classList.remove('drag-over');
      if (!state.me || (state.ui.stageView !== 'chat' && state.ui.stageView !== 'team')) return;
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      e.preventDefault();
      if (file.type && file.type.startsWith('image/') && file.size < 4 * 1024 * 1024) {
        compressAndSendImageFile(file);
      } else {
        sendRawFileObject(file);
      }
    });

    const criticalModeration = readStoredJson('sota_critical_v1:moderation');
    if (criticalModeration?.moderation) mergeModerationState(criticalModeration.moderation);

    // Pre-load shared network rules if available so pre-auth Rules Modal shows live rules
    try {
      const netRaw = diskStore.getItem(STORAGE_KEY + ':shared_net');
      if (netRaw) {
        const nd = JSON.parse(netRaw);
        if (nd.moderation) mergeModerationState(nd.moderation);
      }
    } catch (_) {}

    const lastSession = sessionStorage.getItem('sota_active_session_v3') || diskStore.getItem('sota_last_session_v3');
    if (lastSession) {
      try {
        const sess = JSON.parse(lastSession);
        if (sess.username && sess.password) {
          document.getElementById('authUser').value = sess.username;
          document.getElementById('authPass').value = sess.password;
          switchAuthTab('login');
          await submitAuth(true);
        }
      } catch (_) {}
    }

    setInterval(() => {
      checkMyBanAndTimeoutUI();
      cleanupExpiredTyping();
    }, 1000);
  }

  function cleanupExpiredTyping() {
    let changed = false;
    const now = Date.now();
    for (const sk of Object.keys(typingMap)) {
      for (const pub of Object.keys(typingMap[sk])) {
        if (typingMap[sk][pub].until <= now) {
          delete typingMap[sk][pub];
          changed = true;
        }
      }
    }
    if (changed && state.me) {
      renderSidebar();
      const subEl = document.getElementById('chatHeaderSubEl');
      if (subEl) subEl.textContent = computeActiveChatSubtitle();
    }
  }

  function switchAuthTab(mode) {
    state.authMode = mode;
    document.getElementById('tabLogin').classList.toggle('active', mode === 'login');
    document.getElementById('tabReg').classList.toggle('active', mode === 'register');
    document.getElementById('regExtraFields').style.display = mode === 'register' ? 'block' : 'none';
  }

  async function submitAuth(silent = false) {
    const errEl = document.getElementById('authError');
    errEl.style.display = 'none';
    if (!silent && state.authMode === 'register' && !document.getElementById('authAcceptRules').checked) {
      errEl.textContent = 'Для регистрации прочитайте и примите Правила мессенджера SOTA.';
      errEl.style.display = 'block';
      const row = document.getElementById('rulesConsentRow');
      row.classList.remove('shake-err'); void row.offsetWidth; row.classList.add('shake-err');
      document.getElementById('authAcceptRules').focus();
      return;
    }
    const rawUser = document.getElementById('authUser').value.trim().toLowerCase().replace(/^@/, '');
    const pass = document.getElementById('authPass').value;
    if (rawUser.length < 2 || !/^[a-z0-9_а-яё.-]+$/i.test(rawUser)) {
      errEl.textContent = 'Введите корректный логин (минимум 2 символа).';
      errEl.style.display = 'block';
      return;
    }
    if (!pass || pass.length < 4) {
      errEl.textContent = 'Пароль должен быть не короче 4 символов.';
      errEl.style.display = 'block';
      return;
    }

    const kp = await SotaCrypto.deriveAccountKeypair(rawUser, pass);
    const savedMe = loadLocal(rawUser);

    const dispName = document.getElementById('authName').value.trim() || (savedMe && savedMe.displayName) || rawUser;
    const enteredAge = Number(document.getElementById('authAge').value);
    const ageVal = validProfileAge(savedMe?.age) ? Number(savedMe.age) : (validProfileAge(enteredAge) ? enteredAge : 18);
    const existingKnown = state.users[kp.pubHex];
    const createdAt = (savedMe && savedMe.createdAt) || (existingKnown && existingKnown.createdAt) || Date.now();

    state.me = {
      username: rawUser,
      userId: kp.userId,
      relayTag: kp.relayTag,
      pubHex: kp.pubHex,
      privHex: kp.privHex,
      fingerprint: kp.fingerprint,
      createdAt,
      rulesAcceptedAt: (savedMe && savedMe.rulesAcceptedAt) || (!silent && state.authMode === 'register' ? Date.now() : 0),
      rulesAcceptedVersion: (savedMe && savedMe.rulesAcceptedVersion) || (!silent && state.authMode === 'register' ? state.moderation.rulesUpdatedAt : 0),
      displayName: state.authMode === 'register' ? dispName : ((savedMe && savedMe.displayName) || dispName),
      age: ageVal,
      bio: typeof savedMe?.bio === 'string' ? savedMe.bio : 'Участник сети SOTA',
      avatarPreset: (savedMe && savedMe.avatarPreset) || 'tg_sky',
      avatarDataUrl: (savedMe && savedMe.avatarDataUrl) || '',
      frameId: (savedMe && savedMe.frameId) || 'tg_azure',
      nameStickerId: SotaVisuals.NAME_STICKERS.some(st => st.id === savedMe?.nameStickerId) ? savedMe.nameStickerId : '',
      onlineStatus: 'online'
    };

    state.users[state.me.pubHex] = { ...publicProfileOf(state.me), firstSeenAt: createdAt, lastSeen: Date.now() };
    ensureDefaultSpaces();

    const sessStr = JSON.stringify({ username: rawUser, password: pass });
    sessionStorage.setItem('sota_active_session_v3', sessStr);
    diskStore.setItem('sota_last_session_v3', sessStr);
    saveLocal();

    document.getElementById('authScreen').style.display = 'none';
    const shell = document.getElementById('appShell');
    shell.classList.remove('hidden');
    shell.style.display = '';
    if (window.innerWidth > 900) shell.classList.add('stage-open');

    mesh.start(kp);
    await mesh.subscribeSeed(GLOBAL_HUB_SEED);
    await mesh.subscribeSeed('sota-inbox:' + state.me.pubHex);
    await mesh.subscribeSeed('sota-vault:' + state.me.privHex.slice(0, 32));
    for (const c of Object.values(state.chats)) await mesh.subscribeSeed(c.seed);
    for (const t of Object.values(state.teams)) await mesh.subscribeSeed(t.seed);

    await broadcastMyProfile();
    await syncAccountVaultToRelay(true);
    await requestNetworkWhois();
    if (amIAdmin()) await publishModerationState();

    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      if (state.me) broadcastMyProfile();
    }, 15000);

    handleUrlInviteHash();
    markActiveStreamRead();
    renderAll();

    if (!silent && global.SotaAndroid && typeof global.SotaAndroid.vibrate === 'function') {
      global.SotaAndroid.vibrate(20);
    }
  }

  function logout() {
    if(directCall)hangupDirectCall();if(state.ui.voiceRoomKey)leaveVoiceRoom();fileTransfer44?.close();
    flushPersistentState();
    sessionStorage.removeItem('sota_active_session_v3');
    diskStore.removeItem('sota_last_session_v3');
    location.reload();
  }

  function publicProfileOf(u) {
    return {
      username: u.username,
      userId: u.userId,
      pubHex: u.pubHex,
      fingerprint: u.fingerprint,
      createdAt: u.createdAt || Date.now(),
      displayName: u.displayName,
      age: u.age,
      nameStickerId: u.nameStickerId || '',
      bio: u.bio,
      avatarPreset: u.avatarPreset,
      avatarDataUrl: u.avatarDataUrl,
      frameId: u.frameId,
      onlineStatus: u.onlineStatus || 'online'
    };
  }

  function ensureDefaultSpaces() {
    // 1. Pinned Personal E2EE Saved Messages (`Избранное`)
    const savedSeed = 'sota-saved-vault-v4:' + state.me.privHex.slice(0, 44);
    if (!state.chats[SAVED_CHAT_ID]) {
      state.chats[SAVED_CHAT_ID] = {
        id: SAVED_CHAT_ID,
        seed: savedSeed,
        type: 'saved',
        title: 'Избранное',
        ownerPub: state.me.pubHex,
        members: [state.me.pubHex],
        roles: createDefaultRoles(),
        memberRoles: { [state.me.pubHex]: 'admin' },
        pinnedText: 'Личное зашифрованное хранилище SOTA: заметки, файлы, фото и голосовые синхронизируются между вашим телефоном и ПК.'
      };
    } else {
      state.chats[SAVED_CHAT_ID].seed = savedSeed;
      state.chats[SAVED_CHAT_ID].type = 'saved';
      state.chats[SAVED_CHAT_ID].title = 'Избранное';
    }

    // 2. Public Lobby Chat
    const lobbyId = 'chat_sota_lobby';
    if (!state.chats[lobbyId] && !(state.leftSpaces[lobbyId] > 0)) {
      state.chats[lobbyId] = {
        id: lobbyId,
        seed: 'sota-public-lobby-chat-v3',
        type: 'group',
        title: 'Общий чат SOTA',
        ownerPub: null,
        members: [state.me.pubHex],
        roles: createDefaultRoles(),
        memberRoles: {},
        pinnedText: 'Добро пожаловать в SOTA v4.2! Все сообщения, файлы, опросы и звонки защищены сквозным шифрованием AES-256-GCM.'
      };
    }
    if (!state.ui.activeChatId || !state.chats[state.ui.activeChatId]) {
      state.ui.activeChatId = state.chats[lobbyId] ? lobbyId : SAVED_CHAT_ID;
    }

    // 3. Default Team with Subgroups & Voice Rooms
    if (!state.teams.team_sota_hq && !(state.leftSpaces.team_sota_hq > 0)) {
      const teamId = 'team_sota_hq';
      state.teams[teamId] = {
        id: teamId,
        seed: 'sota-public-team-hq-v3',
        title: 'Штаб SOTA',
        ownerPub: null,
        members: [state.me.pubHex],
        roles: createDefaultRoles(),
        memberRoles: {},
        subgroups: [
          {
            id: 'sg_main',
            title: 'Основные топики',
            channels: [
              { id: 'ch_news', title: 'объявления', kind: 'text' },
              { id: 'ch_general', title: 'общий-чат', kind: 'text' }
            ]
          },
          {
            id: 'sg_voice',
            title: 'Голосовые каналы',
            channels: [
              { id: 'ch_coord', title: 'координация', kind: 'text' },
              { id: 'ch_v1', title: 'Голосовой эфир #1', kind: 'voice' },
              { id: 'ch_ptt', title: 'Оперативная рация', kind: 'voice' }
            ]
          }
        ]
      };
    }
  }

  function createDefaultRoles() {
    return {
      admin: {
        id: 'admin', name: 'Админ', color: '#2A8BF2',
        perms: { sendMessages: true, sendMedia: true, connectVoice: true, pinMessages: true, deleteMessages: true, inviteUsers: true, manageRoles: true }
      },
      moderator: {
        id: 'moderator', name: 'Модератор', color: '#10B981',
        perms: { sendMessages: true, sendMedia: true, connectVoice: true, pinMessages: true, deleteMessages: true, inviteUsers: true, manageRoles: false }
      },
      member: {
        id: 'member', name: 'Участник', color: '#64748B',
        perms: { ...DEFAULT_PERMS }
      },
      readonly: {
        id: 'readonly', name: 'Только чтение', color: '#94A3B8',
        perms: { sendMessages: false, sendMedia: false, connectVoice: true, pinMessages: false, deleteMessages: false, inviteUsers: false, manageRoles: false }
      }
    };
  }

  // --- Encrypted Account Vault on Relays & File Backup/Import ---
  async function syncAccountVaultToRelay(silent = false) {
    if (!state.me) return;
    state.lastRelayVaultSyncTs = Date.now();
    await mesh.publish('sota-vault:' + state.me.privHex.slice(0, 32), {
      type: 'ACCOUNT_VAULT',
      body: {
        profile: publicProfileOf(state.me),
        profileUpdatedAt: state.profileUpdatedAt || 0,
        chats: state.chats,
        teams: state.teams,
        leftSpaces: state.leftSpaces,
        pinnedSpaces: state.pinnedSpaces,
        mutedSpaces: state.mutedSpaces,
        blockedPeers: state.blockedPeers,
        preferencesUpdatedAt: state.preferencesUpdatedAt || 0
      }
    }, { retainSubkey: 'vault' });
    if (!silent) {
      if (state.ui.stageView === 'profile') renderStage();
      showToast('Зашифрованная копия аккаунта обновлена на реле');
    }
  }

  async function exportBackupFile() {
    if (!state.me) return;
    const backup = {
      version: 'sota-backup-v4',
      exportedAt: Date.now(),
      leftSpaces: state.leftSpaces,
      pinnedSpaces: state.pinnedSpaces,
      mutedSpaces: state.mutedSpaces,
      blockedPeers: state.blockedPeers,
      drafts: state.drafts,
      me: state.me,
      chats: state.chats,
      teams: state.teams,
      messages: state.messages
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `SOTA-Backup-${state.me.username}.sota.json`;
    a.click();
  }

  function triggerImportBackup() {
    document.getElementById('backupFileInput').click();
  }

  function handleImportBackupFile(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = async () => {
      try {
        const d = JSON.parse(r.result);
        if (!d.me || !d.me.pubHex || !d.me.privHex) throw new Error('Некорректный файл копии');
        state.me = d.me;
        for (const k of ['leftSpaces', 'pinnedSpaces', 'mutedSpaces', 'blockedPeers', 'drafts']) state[k] = d[k] || {};
        if (d.chats) state.chats = d.chats;
        if (d.teams) state.teams = d.teams;
        if (d.messages) state.messages = d.messages;
        ensureDefaultSpaces();
        saveLocal();
        for (const c of Object.values(state.chats)) await mesh.subscribeSeed(c.seed);
        for (const t of Object.values(state.teams)) await mesh.subscribeSeed(t.seed);
        await broadcastMyProfile();
        renderAll();
        showToast('Резервная копия успешно импортирована');
      } catch (e) {
        alert('Ошибка импорта: ' + e.message);
      }
    };
    r.readAsText(f);
    ev.target.value = '';
  }

  // --- Single-Owner Claim (`SOTA-7749`) ---
  function openFounderClaimPrompt() {
    if (state.moderation.ownerPub && state.moderation.ownerPub !== state.me.pubHex) {
      alert(`Права Владельца уже закреплены за @${state.moderation.ownerUser}! Повторная активация невозможна.`);
      return;
    }
    showModal(`
      <h3 style="font-size:17px;margin-bottom:8px">Активация статуса Владельца</h3>
      <p style="font-size:13.5px;color:var(--muted);margin-bottom:14px">Введите секретный код Основателя. Статус Главного Администратора навсегда привяжется только к вашему текущему аккаунту <b>@${esc(state.me.username)}</b>.</p>
      <div class="field">
        <label>Код Основателя</label>
        <input id="founderCodeInp" class="input" type="password" placeholder="Введите секретный код"/>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.claimFounderOwnership(document.getElementById('founderCodeInp').value)">Активировать</button>
      </div>
    `);
  }

  async function claimFounderOwnership(enteredCode) {
    if (!enteredCode) return;
    if (state.moderation.ownerPub && state.moderation.ownerPub !== state.me.pubHex) {
      alert(`Владелец уже закреплён за @${state.moderation.ownerUser}!`);
      return;
    }
    const candidateGen = await SotaCrypto.deriveAccountKeypair('__sota_founder_genesis_v3__', enteredCode.trim());
    if (candidateGen.pubHex !== founderGenesisPubHex) {
      alert('Неверный код Основателя.');
      return;
    }

    const claimedAt = state.moderation.ownerClaimedAt || Date.now();
    const msgToSign = `OWNER:${state.me.pubHex}:${state.me.username}:${claimedAt}`;
    const msgHash = SotaCrypto.bytesToHex(await SotaCrypto.sha256Bytes(msgToSign));
    const proofSig = await SotaCrypto.schnorrSign(msgHash, candidateGen.privHex);

    state.moderation.ownerPub = state.me.pubHex;
    state.moderation.ownerUser = state.me.username;
    state.moderation.ownerClaimedAt = claimedAt;
    state.moderation.ownerProofSig = proofSig;
    state.me.frameId = 'founder_halo';

    const curBadges = state.moderation.badges[state.me.pubHex] || [];
    if (!curBadges.includes('founder')) curBadges.push('founder');
    state.moderation.badges[state.me.pubHex] = curBadges;

    addJournalEntry(`Аккаунт @${state.me.username} активировал права Владельца сети`);
    saveLocal();
    await broadcastMyProfile();
    await publishModerationState();
    closeModal();
    renderAll();
    showToast('Права Владельца активированы!');
  }

  async function verifyOwnerProof(ownerPub, ownerUser, claimedAt, proofSig) {
    if (!ownerPub || !claimedAt || !proofSig || !founderGenesisPubHex) return false;
    const msgToSign = `OWNER:${ownerPub}:${ownerUser}:${claimedAt}`;
    const msgHash = SotaCrypto.bytesToHex(await SotaCrypto.sha256Bytes(msgToSign));
    return SotaCrypto.schnorrVerify(msgHash, proofSig, founderGenesisPubHex);
  }

  // --- P2P Sync ---
  async function broadcastMyProfile() {
    if (!state.me) return;
    const prev = state.users[state.me.pubHex];
    state.users[state.me.pubHex] = {
      ...publicProfileOf(state.me),
      firstSeenAt: (prev && prev.firstSeenAt) || state.me.createdAt || Date.now(),
      lastSeen: Date.now()
    };
    await mesh.publish(GLOBAL_HUB_SEED, {
      type: 'USER_PROFILE',
      body: { profile: publicProfileOf(state.me) }
    }, { retainSubkey: 'u_' + state.me.pubHex.slice(0, 24) });
  }

  async function requestNetworkWhois() {
    if (!state.me) return;
    await mesh.publish(GLOBAL_HUB_SEED, {
      type: 'WHOIS_PING',
      body: { requester: state.me.pubHex }
    }, { ephemeral: true });
  }

  async function publishModerationState() {
    if (!amIAdmin()) return;
    await mesh.publish(GLOBAL_HUB_SEED, {
      type: 'MODERATION_STATE',
      body: { moderation: JSON.parse(JSON.stringify(state.moderation)) }
    }, { retainSubkey: 'admin_moderation_v3' });
  }

  // Enforce global security policy on incoming/outgoing public/group messages
  function checkSenderAllowedBySecurityPolicy(senderPub, space, pktTs) {
    if (!senderPub || isUserAdmin(senderPub)) return { ok: true };
    if (space && (space.type === 'saved' || space.type === 'dm')) return { ok: true };
    const pol = state.moderation.securityPolicy || {};
    if (pol.lockdownVerifiedOnly && !isUserVerified(senderPub)) {
      return { ok: false, reason: 'Включён режим «Щит»: писать могут только проверенные участники и админы' };
    }
    if (pol.quarantineNewAccounts) {
      const u = state.users[senderPub];
      const born = (u && (u.createdAt || u.firstSeenAt)) || Date.now();
      if (Date.now() - born < 3600000 && !isUserVerified(senderPub)) {
        return { ok: false, reason: 'Карантин новых аккаунтов (< 1 часа)' };
      }
    }
    return { ok: true };
  }

  async function handleIncomingPacket(seed, pkt) {
    if (pkt.type !== 'MODERATION_STATE' && state.moderation.bans[pkt.senderPub]) {
      recordSecurityEvent('warn', pkt.senderPub, 'Отброшен пакет от заблокированного аккаунта');
      return;
    }
    const b = pkt.body || {};
    if (state.blockedPeers[pkt.senderPub] && pkt.senderPub !== state.me?.pubHex) return;

    if (pkt.type === 'ACCOUNT_VAULT' && state.me && pkt.senderPub === state.me.pubHex) {
      if (b.profile && Number(b.profileUpdatedAt || 0) > Number(state.profileUpdatedAt || 0)) {
        state.profileUpdatedAt = Number(b.profileUpdatedAt);
        Object.assign(state.me, b.profile);
        state.users[state.me.pubHex] = { ...publicProfileOf(state.me), lastSeen: Date.now() };
      }
      if (b.leftSpaces) {
        for (const [id, ts] of Object.entries(b.leftSpaces)) {
          if (Math.abs(Number(ts)) > Math.abs(Number(state.leftSpaces[id] || 0))) state.leftSpaces[id] = Number(ts);
        }
      }
      if ((b.preferencesUpdatedAt || 0) > (state.preferencesUpdatedAt || 0)) {
        for (const k of ['pinnedSpaces', 'mutedSpaces', 'blockedPeers']) if (b[k]) state[k] = b[k];
        state.preferencesUpdatedAt = b.preferencesUpdatedAt;
      }
      if (b.chats) for (const [id, sp] of Object.entries(b.chats)) if (!(state.leftSpaces[id] > 0) && (!state.chats[id] || (sp.updatedAt || 0) > (state.chats[id].updatedAt || 0))) state.chats[id] = sp;
      if (b.teams) for (const [id, sp] of Object.entries(b.teams)) if (!(state.leftSpaces[id] > 0) && (!state.teams[id] || (sp.updatedAt || 0) > (state.teams[id].updatedAt || 0))) state.teams[id] = sp;
      for (const [id, ts] of Object.entries(state.leftSpaces)) if (ts > 0) removeSpaceLocal(id);
      for (const sp of [...Object.values(state.chats), ...Object.values(state.teams)]) mesh.subscribeSeed(sp.seed);

      ensureDefaultSpaces();
      saveLocal();
      renderAll();
      return;
    }

    if (pkt.type === 'WHOIS_PING') {
      if (state.me && pkt.senderPub !== state.me.pubHex && Date.now() - lastWhoisReplyTs > 2500) {
        lastWhoisReplyTs = Date.now();
        broadcastMyProfile();
        if (amIAdmin()) publishModerationState();
      }
      return;
    }

    if (pkt.type === 'USER_PROFILE' && b.profile) {
      const prev = state.users[pkt.senderPub];
      const incomingTs = pkt.ts || Date.now();
      const firstSeenAt = (prev && prev.firstSeenAt) || b.profile.createdAt || incomingTs;

      // Detect rapid displayName switching anomaly
      if (prev && prev.displayName && b.profile.displayName && prev.displayName !== b.profile.displayName) {
        const nt = nameChangeTracker[pkt.senderPub] || (nameChangeTracker[pkt.senderPub] = { lastName: prev.displayName, ts: [] });
        nt.ts = nt.ts.filter(t => Date.now() - t < 300000);
        nt.ts.push(Date.now());
        if (nt.ts.length >= 3) {
          recordSecurityEvent('warn', pkt.senderPub, 'Подозрительно частая смена отображаемого имени профиля');
        }
      }

      const isBrandNewDiscovery = !prev;
      if (!prev || incomingTs >= (prev.lastSeen || 0)) {
        state.users[pkt.senderPub] = {
          ...b.profile,
          pubHex: pkt.senderPub,
          createdAt: b.profile.createdAt || firstSeenAt,
          firstSeenAt,
          lastSeen: incomingTs
        };

        // Detect rapid registration burst (>= 4 accounts created within 15 minutes)
        if (isBrandNewDiscovery) {
          const recent15m = getAccountsCreatedWithin(15 * 60 * 1000);
          if (recent15m.length >= 4) {
            recordSecurityEvent('crit', pkt.senderPub, `Всплеск регистраций: ${recent15m.length} новых аккаунтов за 15 минут`);
          }
        }

        saveLocal();
        renderSidebar();
        if (state.ui.stageView === 'admin' || state.ui.stageView === 'contacts') renderStage();
      }
      return;
    }

    if (pkt.type === 'MODERATION_STATE' && b.moderation) {
      const inc = b.moderation;
      const validOwner = await verifyOwnerProof(inc.ownerPub, inc.ownerUser, inc.ownerClaimedAt, inc.ownerProofSig);
      if (!validOwner) return;
      const senderAuthorized = (pkt.senderPub === inc.ownerPub) ||
        (state.moderation.ownerPub === inc.ownerPub && state.moderation.coAdmins && state.moderation.coAdmins[pkt.senderPub]);
      if (!senderAuthorized) return;
      if (pkt.senderPub !== inc.ownerPub) inc.coAdmins = state.moderation.coAdmins;

      mergeModerationState(inc);
      saveLocal();
      if (!amIAdmin() && state.ui.stageView === 'admin') state.ui.stageView = 'chat';
      checkMyBanAndTimeoutUI();
      renderAll();
      return;
    }

    if (pkt.type === 'PURGE_BANNED_MSGS') {
      if (isUserAdmin(pkt.senderPub)) {
        purgeBannedMessagesLocal();
        saveLocal();
        renderAll();
      }
      return;
    }

    if (pkt.type === 'DIRECT_INVITE' && b.spaceData) {
      const sp = b.spaceData;
      if (state.leftSpaces[sp.id] > 0) return;
      if (b.spaceKind === 'chat') {
        if (!state.chats[sp.id] || (sp.updatedAt || 0) > (state.chats[sp.id].updatedAt || 0)) state.chats[sp.id] = sp;
        await mesh.subscribeSeed(sp.seed);
      } else if (b.spaceKind === 'team') {
        if (!state.teams[sp.id] || (sp.updatedAt || 0) > (state.teams[sp.id].updatedAt || 0)) state.teams[sp.id] = sp;
        await mesh.subscribeSeed(sp.seed);
      }
      saveLocal();
      renderAll();
      notifyNative('Новое приглашение', `Вас добавили в «${sp.title}»`);
      return;
    }

    if (pkt.type === 'LEAVE_SPACE' && b.spaceId) {
      const sp = state.chats[b.spaceId] || state.teams[b.spaceId];
      if (!sp || sp.seed !== seed || sp.type === 'saved') return;
      sp.members = (sp.members || []).filter(pub => pub !== pkt.senderPub);
      if (sp.memberRoles) delete sp.memberRoles[pkt.senderPub];
      if (sp.ownerPub === pkt.senderPub) {
        sp.ownerPub = [...sp.members].sort()[0] || null;
        if (sp.ownerPub) { sp.memberRoles = sp.memberRoles || {}; sp.memberRoles[sp.ownerPub] = 'admin'; }
      }
      saveLocal(); renderAll(); return;
    }

    if (pkt.type === 'SPACE_SYNC' && b.space) {
      const sp = b.space;
      const localSpace = state.chats[sp.id] || state.teams[sp.id];
      if (!localSpace || localSpace.seed !== seed || (sp.updatedAt || 0) <= (localSpace.updatedAt || 0)) return;
      if (b.spaceKind === 'chat' && state.chats[sp.id]) {
        if (hasPerm(state.chats[sp.id], pkt.senderPub, 'manageRoles')) state.chats[sp.id] = sp;
      } else if (b.spaceKind === 'team' && state.teams[sp.id]) {
        if (hasPerm(state.teams[sp.id], pkt.senderPub, 'manageRoles')) state.teams[sp.id] = sp;
      }
      saveLocal();
      renderAll();
      return;
    }

    if (b.streamKey) {
      const packetSpace = findSpaceByStreamKey(b.streamKey);
      if (!packetSpace || packetSpace.seed !== seed) return;
    }

    // Typing indicator
    if (pkt.type === 'TYPING_PING' && b.streamKey && pkt.senderPub !== state.me?.pubHex) {
      const m = typingMap[b.streamKey] || (typingMap[b.streamKey] = {});
      m[pkt.senderPub] = { name: b.userName || 'Участник', until: Date.now() + 4200 };
      renderSidebar();
      const subEl = document.getElementById('chatHeaderSubEl');
      if (b.streamKey === getActiveStreamKey() && subEl) subEl.textContent = computeActiveChatSubtitle();
      return;
    }

    // Read receipt
    if (pkt.type === 'READ_RECEIPT' && b.streamKey && b.upToTs) {
      if (pkt.senderPub !== state.me?.pubHex) {
        const cur = state.readReceipts[b.streamKey] || 0;
        if (b.upToTs > cur) {
          state.readReceipts[b.streamKey] = b.upToTs;
          saveLocal();
          if (b.streamKey === getActiveStreamKey()) renderStage();
        }
      }
      return;
    }

    if(pkt.type==='FILE44'&&fileTransfer44){try{await fileTransfer44.packet(seed,pkt.senderPub,b);}catch(e){showToast('Передача файла: '+e.message);}return;}
    if(pkt.type==='CALL_MEDIA44'){const c=directCall;if(!c||pkt.senderPub!==c.peerPub||b.callId!==c.callId||b.target!==state.me?.pubHex||seed!==c.voiceSeed)return;if(c.media)await c.media.receive(b);else{c.pendingMedia=c.pendingMedia||[];if(c.pendingMedia.length<128)c.pendingMedia.push(b);}return;}
    if(pkt.type==='CALL_SCREEN44'){if(directCall&&pkt.senderPub===directCall.peerPub&&b.callId===directCall.callId&&b.target===state.me?.pubHex&&!b.active)showRemoteScreen44(pkt.senderPub,null);return;}
    if(pkt.type==='VOICE44'){if(voiceRoom44&&seed===mesh.activeVoiceSeed)await voiceRoom44.packet(pkt.senderPub,b);return;}

    // Direct 1-on-1 Audio Call Signaling
    if (pkt.type === 'CALL_SIGNAL' && b.callId) {
      try{await handleIncomingCallSignal(seed,pkt.senderPub,b);}catch(e){showToast('Не удалось настроить звонок: '+e.message);if(directCall?.peerPub===pkt.senderPub)hangupDirectCall();}
      return;
    }

    // Chunked E2EE File Transfer Reassembly
    if (pkt.type === 'FILE_CHUNK' && b.transferId) {
      if(typeof b.transferId!=='string'||b.transferId.length>120||!Number.isInteger(b.totalChunks)||b.totalChunks<1||b.totalChunks>100||!Number.isInteger(b.idx)||b.idx<0||b.idx>=b.totalChunks||typeof b.data!=='string'||b.data.length>32000)return;
      const legacyKey=pkt.senderPub+':'+b.transferId;
      for(const[k,e]of Object.entries(incomingFileBufs))if(Date.now()-e.at>180000)delete incomingFileBufs[k];
      if(Object.keys(incomingFileBufs).length>=5&&!incomingFileBufs[legacyKey])return;
      let entry = incomingFileBufs[legacyKey];
      if (!entry) {
        entry = incomingFileBufs[legacyKey] = {
          at:Date.now(),
          total: b.totalChunks || 1,
          chunks: new Array(b.totalChunks || 1),
          received: 0,
          meta: b.meta || null,
          streamKey: b.streamKey || '',
          senderProfile: b.senderProfile || null
        };
      }
      if(entry.total!==b.totalChunks)return;
      if (b.meta) entry.meta = b.meta;
      if (b.streamKey) entry.streamKey = b.streamKey;
      if (b.senderProfile) entry.senderProfile = b.senderProfile;
      if (typeof b.idx === 'number' && !entry.chunks[b.idx]) {
        entry.chunks[b.idx] = b.data || '';
        entry.received++;
      }
      if (entry.received >= entry.total && entry.meta && entry.streamKey) {
        const fullDataUrl = entry.chunks.join('');
        delete incomingFileBufs[legacyKey];
        if(!fileTransfer44?.o.allowed(seed,entry.streamKey,pkt.senderPub)||!Number.isInteger(entry.meta.fileSize)||entry.meta.fileSize<0||entry.meta.fileSize>2*1024*1024||!/^data:[^,]{0,200};base64,[A-Za-z0-9+/]*={0,2}$/.test(fullDataUrl))return;
        try{await attachmentStore?.put(state.me.pubHex,pkt.senderPub+':'+entry.meta.msgId,fullDataUrl,{name:entry.meta.fileName,size:entry.meta.fileSize});}catch(_){}
        memoryFileBlobs[entry.meta.msgId] = fullDataUrl;
        const msgObj = {
          id: entry.meta.msgId,
          authorPub: pkt.senderPub,
          authorName: entry.meta.authorName,
          authorUser: entry.meta.authorUser,
          text: entry.meta.caption || '',
          file: {
            name: entry.meta.fileName,
            size: entry.meta.fileSize,
            mime: entry.meta.mimeType,
            inlineData: fullDataUrl.length <= 220000 ? fullDataUrl : null
          },
          reactions: {},
          ts: entry.meta.ts || pkt.ts || Date.now()
        };
        deliverIncomingChatMessage(entry.streamKey, pkt.senderPub, msgObj, entry.senderProfile);
      }
      return;
    }

    if (pkt.type === 'CHAT_MSG' && b.streamKey && b.msg) {
      // Flood / Spam burst detector (> 5 messages within 8 seconds)
      if (pkt.senderPub !== state.me?.pubHex) {
        const arr = msgBurstTracker[pkt.senderPub] || (msgBurstTracker[pkt.senderPub] = []);
        const now = Date.now();
        const recent = arr.filter(t => now - t < 8000);
        recent.push(now);
        msgBurstTracker[pkt.senderPub] = recent;
        if (recent.length >= 6) {
          recordSecurityEvent('crit', pkt.senderPub, `Флуд-атака: ${recent.length} сообщений за 8 секунд`);
          if (!isUserAdmin(pkt.senderPub) && recent.length >= 9) return;
        }
      }

      const to = state.moderation.timeouts[pkt.senderPub];
      if (to && to.untilTs > pkt.ts) return;

      const spaceForStream = findSpaceByStreamKey(b.streamKey);
      const secCheck = checkSenderAllowedBySecurityPolicy(pkt.senderPub, spaceForStream, pkt.ts);
      if (!secCheck.ok) {
        recordSecurityEvent('warn', pkt.senderPub, `Отклонено политикой безопасности (${secCheck.reason})`);
        return;
      }

      deliverIncomingChatMessage(b.streamKey, pkt.senderPub, b.msg, b.senderProfile);
      return;
    }

    if (pkt.type === 'MSG_ACTION' && b.streamKey && b.msgId) {
      const list = state.messages[b.streamKey] || [];
      const target = list.find(m => m.id === b.msgId);
      if (!target) return;
      const sp = findSpaceByStreamKey(b.streamKey) || getCurrentSpace();
      if (b.action === 'react' && b.emoji) {
        target.reactions = target.reactions || {};
        const arr = target.reactions[b.emoji] || (target.reactions[b.emoji] = []);
        const idx = arr.indexOf(pkt.senderPub);
        if (idx >= 0) arr.splice(idx, 1); else arr.push(pkt.senderPub);
      } else if (b.action === 'edit' && typeof b.newText === 'string') {
        if (pkt.senderPub === target.authorPub) {
          target.text = b.newText;
          target.edited = true;
        }
      } else if (b.action === 'vote_poll' && typeof b.optIdx === 'number' && target.poll) {
        target.poll.votes = target.poll.votes || {};
        if (target.poll.votes[pkt.senderPub] === b.optIdx) {
          delete target.poll.votes[pkt.senderPub];
        } else {
          target.poll.votes[pkt.senderPub] = b.optIdx;
        }
      } else if (b.action === 'delete') {
        if (pkt.senderPub === target.authorPub || hasPerm(sp, pkt.senderPub, 'deleteMessages')) {
          state.messages[b.streamKey] = list.filter(m => m.id !== b.msgId);
        }
      } else if (b.action === 'pin') {
        if (sp && hasPerm(sp, pkt.senderPub, 'pinMessages')) {
          sp.pinnedText = target.text || (target.poll ? 'Опрос: ' + target.poll.q : 'Вложение');
        }
      }
      saveLocal();
      if (b.streamKey === getActiveStreamKey()) renderStage();
      renderSidebar();
    }
  }

  function deliverIncomingChatMessage(streamKey, senderPub, msg, senderProfile) {
    const space = findSpaceByStreamKey(streamKey);
    if (!space || state.leftSpaces[space.id] > 0 || state.blockedPeers[senderPub]) return;
    if (typingMap[streamKey] && typingMap[streamKey][senderPub]) {
      delete typingMap[streamKey][senderPub];
    }
    if (senderProfile) {
      const prev = state.users[senderPub];
      state.users[senderPub] = {
        ...senderProfile,
        pubHex: senderPub,
        firstSeenAt: (prev && prev.firstSeenAt) || senderProfile.createdAt || msg.ts,
        lastSeen: Math.max(msg.ts, prev?.lastSeen || 0)
      };
    }
    const list = state.messages[streamKey] || (state.messages[streamKey] = []);
    if (!list.find(m => m.id === msg.id)) {
      list.push(msg);
      list.sort((a, c) => a.ts - c.ts);
      if (streamKey === getActiveStreamKey() && document.getElementById('appShell')?.classList.contains('stage-open')) {
        markStreamRead(streamKey);
      }
      saveLocal();
      renderSidebar();
      if (streamKey === getActiveStreamKey() || state.ui.stageView === 'admin') renderStage();
      if (senderPub !== state.me?.pubHex) {
        const previewTxt = maskSpoilerPreview(msg.text) || (msg.voice ? 'Голосовое сообщение' : (msg.file ? 'Файл: ' + msg.file.name : (msg.poll ? 'Опрос: ' + msg.poll.q : 'Фотография')));
        if (!state.mutedSpaces[space.id]) notifyNative(msg.authorName || 'SOTA', previewTxt);
      }
    }
  }

  function findSpaceByStreamKey(streamKey) {
    if (!streamKey) return null;
    if (streamKey.startsWith('chat:')) return state.chats[streamKey.slice(5)] || null;
    if (streamKey.startsWith('team:')) {
      const parts = streamKey.split(':');
      return state.teams[parts[1]] || null;
    }
    return null;
  }

  function markActiveStreamRead() {
    const sk = getActiveStreamKey();
    if (sk) markStreamRead(sk);
  }

  function markStreamRead(streamKey) {
    if (!state.me || !streamKey) return;
    const list = state.messages[streamKey] || [];
    if (!list.length) return;
    const maxTs = list[list.length - 1].ts || Date.now();
    const prevMy = state.myReadUpTo[streamKey] || 0;
    state.myReadUpTo[streamKey] = Math.max(prevMy, maxTs);
    const hasUnreadFromPeer = list.some(m => m.authorPub !== state.me.pubHex && m.ts > prevMy);
    if (hasUnreadFromPeer) {
      const sp = findSpaceByStreamKey(streamKey);
      if (sp && sp.type !== 'saved') {
        mesh.publish(sp.seed, {
          type: 'READ_RECEIPT',
          body: { streamKey, upToTs: maxTs }
        }, { ephemeral: true });
      }
    }
  }

  function checkMyBanAndTimeoutUI() {
    if (!state.me) return;
    const ban = state.moderation.bans[state.me.pubHex];
    const banEl = document.getElementById('banScreen');
    if (ban && !isUserOwner(state.me.pubHex)) {
      document.getElementById('banReasonText').textContent = ban.reason || 'Нарушение правил сообщества SOTA';
      banEl.classList.add('active');
    } else {
      banEl.classList.remove('active');
    }
  }

  function notifyNative(title, body) {
    if (global.SotaAndroid && typeof global.SotaAndroid.showNotification === 'function') {
      try { global.SotaAndroid.showNotification(title, body); } catch (_) {}
    }
  }

  // --- Permissions & Active Space ---
  function getCurrentSpace() {
    if (state.ui.stageView === 'chat') return state.chats[state.ui.activeChatId] || null;
    if (state.ui.stageView === 'team') return state.teams[state.ui.activeTeamId] || null;
    return null;
  }

  function getActiveStreamKey() {
    if (state.ui.stageView === 'chat' && state.ui.activeChatId) return 'chat:' + state.ui.activeChatId;
    if (state.ui.stageView === 'team' && state.ui.activeTeamId && state.ui.activeChannelId) {
      return `team:${state.ui.activeTeamId}:${state.ui.activeChannelId}`;
    }
    return null;
  }

  function hasPerm(space, pubHex, permName) {
    if (!space || !pubHex) return false;
    if (isUserAdmin(pubHex)) return true;
    if (space.ownerPub && space.ownerPub === pubHex) return true;
    if (space.type === 'dm' || space.type === 'saved') return true;
    const roleId = (space.memberRoles && space.memberRoles[pubHex]) || 'member';
    const role = (space.roles && space.roles[roleId]) || { perms: DEFAULT_PERMS };
    return !!(role.perms && role.perms[permName]);
  }

  // --- Navigation ---
  function toggleDrawer(open) {
    document.getElementById('drawerPanel').classList.toggle('open', open);
    document.getElementById('drawerMask').classList.toggle('open', open);
  }

  function toggleFab(force) {
    const el = document.getElementById('fabMenu');
    const btn = document.getElementById('fabMainBtn');
    const next = typeof force === 'boolean' ? force : el.classList.contains('hidden');
    el.classList.toggle('hidden', !next);
    if (btn) btn.classList.toggle('open', next);
  }

  function handleAndroidBack() {
    if (directCall && !directCall.minimized && directCall.state !== 'incoming') {
      setDirectCallMinimized(true);
      return true;
    }
    const modal = document.getElementById('modalMask');
    if (modal && modal.classList.contains('open')) { closeModal(); return true; }
    const drw = document.getElementById('drawerPanel');
    if (drw && drw.classList.contains('open')) { toggleDrawer(false); return true; }
    const fab = document.getElementById('fabMenu');
    if (fab && !fab.classList.contains('hidden')) { toggleFab(false); return true; }
    const shell = document.getElementById('appShell');
    if (shell && window.innerWidth <= 900 && shell.classList.contains('stage-open')) { backToList(); return true; }
    if (state.ui.viewingTeamTopics) { exitTeamTopics(); return true; }
    return false;
  }

  function selectFolder(folder) {
    state.ui.folder = folder;
    state.ui.viewingTeamTopics = null;
    renderAll();
  }

  function openPage(pageName) {
    if (pageName === 'admin' && !amIAdmin()) return;
    persistDraft();
    state.ui.stageView = pageName;
    if (pageName === 'admin' || pageName === 'contacts') requestNetworkWhois();
    document.getElementById('appShell').classList.add('stage-open');
    renderAll();
  }

  function backToList() {
    if (window.innerWidth <= 900) {
      document.getElementById('appShell').classList.remove('stage-open');
      renderBottomTabs();
    } else {
      state.ui.stageView = 'chat';
      renderAll();
    }
  }

  function openChat(chatId) {
    if (!state.chats[chatId]) return;
    persistDraft(); resetChatTools();
    state.ui.stageView = 'chat';
    state.ui.activeChatId = chatId;
    state.ui.editingMsg = null;
    document.getElementById('appShell').classList.add('stage-open');
    markActiveStreamRead();
    saveLocal();
    renderAll();
  }

  function openTeam(teamId) {
    if (!state.teams[teamId]) return;
    persistDraft(); resetChatTools();
    state.ui.viewingTeamTopics = teamId;
    state.ui.activeTeamId = teamId;
    state.ui.stageView = 'team';
    state.ui.editingMsg = null;
    const t = state.teams[teamId];
    if (t && !t.subgroups.flatMap(g => g.channels).some(c => c.id === state.ui.activeChannelId && c.kind === 'text')) {
      const firstTxt = t.subgroups.flatMap(g => g.channels).find(c => c.kind === 'text');
      if (firstTxt) state.ui.activeChannelId = firstTxt.id;
    }
    if (window.innerWidth > 900) document.getElementById('appShell').classList.add('stage-open');
    markActiveStreamRead();
    saveLocal();
    renderAll();
  }

  function clickTeamChannel(teamId, chanId, kind) {
    const team = state.teams[teamId];
    if (!team) return;
    const ch = team.subgroups.flatMap(g => g.channels).find(c => c.id === chanId);
    if (!ch) return;
    if (kind === 'voice') {
      joinVoiceChannel(teamId, ch);
    } else {
      persistDraft(); resetChatTools();
      state.ui.stageView = 'team';
      state.ui.activeTeamId = teamId;
      state.ui.activeChannelId = chanId;
      state.ui.editingMsg = null;
      document.getElementById('appShell').classList.add('stage-open');
      markActiveStreamRead();
      saveLocal();
      renderAll();
    }
  }

  // --- Render All ---
  function renderAll() {
    if (!state.me) return;
    renderDrawer();
    renderBottomTabs();
    renderSidebar();
    renderStage();
    renderDirectCallOverlay();
  }

  function renderDrawer() {
    if (!state.me) return;
    const net = mesh.getNetworkStats();
    const secCount = (state.moderation.securityEvents || []).length;
    setHtmlIfChanged(document.getElementById('drawerAvatarSlot'), SotaVisuals.renderAvatarHTML(state.me, 64, { isOwner: isUserOwner(state.me.pubHex) }));
    setHtmlIfChanged(document.getElementById('drawerNameSlot'), `${esc(state.me.displayName)} ${nameSticker(state.me)} ${SotaVisuals.renderBadgesHTML(state.moderation.badges[state.me.pubHex], true)}`);
    const idSlot = document.getElementById('drawerIdSlot');
    const idTxt = `@${state.me.username} · ${state.me.userId}`;
    if (idSlot && idSlot.textContent !== idTxt) idSlot.textContent = idTxt;

    setHtmlIfChanged(document.getElementById('drawerNavList'), `
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.openChat('${SAVED_CHAT_ID}')">
        <span class="di-icon" style="color:var(--accent)">${ic('bookmark', 20)}</span><span>Избранное</span>
      </button>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.selectFolder('all');SotaApp.backToList()">
        <span class="di-icon">${ic('chats', 20)}</span><span>Чаты и диалоги</span>
      </button>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.selectFolder('teams');SotaApp.backToList()">
        <span class="di-icon">${ic('teams', 20)}</span><span>Команды и топики</span>
      </button>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.openPage('contacts')">
        <span class="di-icon">${ic('users', 20)}</span><span>Контакты и звонки</span>
      </button>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.openJoinModal()">
        <span class="di-icon">${ic('qr', 20)}</span><span>Войти по коду / QR</span>
      </button>
      <div style="height:1px;background:var(--border);margin:6px 8px"></div>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.openPage('profile')">
        <span class="di-icon">${ic('user', 20)}</span><span>Профиль и 28 рамок</span>
      </button>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.openPage('network')">
        <span class="di-icon">${ic('wifi', 20)}</span>
        <span style="flex:1">Сеть и реле (:443)</span>
        <span class="status-pill-green" style="font-size:11.5px;padding:2px 8px">${net.relaysOnline} из ${net.relaysTotal}</span>
      </button>
      <button class="drawer-item" onclick="SotaApp.toggleDrawer(false);SotaApp.openPage('rules')">
        <span class="di-icon">${ic('doc', 20)}</span><span>Правила приложения</span>
      </button>
      ${amIAdmin() ? `
        <button class="drawer-item" style="color:var(--accent);font-weight:600" onclick="SotaApp.toggleDrawer(false);SotaApp.openPage('admin')">
          <span class="di-icon" style="color:var(--accent)">${ic('admin', 20)}</span>
          <span style="flex:1">Админ-панель</span>
          ${secCount ? `<span class="status-pill-red" style="font-size:11px;padding:2px 7px">${secCount}</span>` : ''}
        </button>
      ` : ''}
    `);
  }

  function renderBottomTabs() {
    const bt = document.getElementById('bottomTabs');
    const inStage = document.getElementById('appShell').classList.contains('stage-open');
    setHtmlIfChanged(bt, `
      <button class="tg-btab ${!inStage && state.ui.folder !== 'teams' ? 'active' : ''}" onclick="SotaApp.selectFolder('all');SotaApp.backToList()">
        ${ic('chats', 21)}<span>Чаты</span>
      </button>
      <button class="tg-btab ${!inStage && state.ui.folder === 'teams' ? 'active' : ''}" onclick="SotaApp.selectFolder('teams');SotaApp.backToList()">
        ${ic('teams', 21)}<span>Команды</span>
      </button>
      <button class="tg-btab ${inStage && state.ui.stageView === 'network' ? 'active' : ''}" onclick="SotaApp.openPage('network')">
        ${ic('wifi', 21)}<span>Сеть</span>
      </button>
      <button class="tg-btab ${inStage && state.ui.stageView === 'profile' ? 'active' : ''}" onclick="SotaApp.openPage('profile')">
        ${ic('user', 21)}<span>Профиль</span>
      </button>
    `);
  }

  function getMsgSummaryText(m) {
    if (!m) return '';
    if (m.voice) return '🎤 Голосовое сообщение';
    if (m.file) return '📎 ' + m.file.name;
    if (m.poll) return '📊 ' + m.poll.q;
    if (m.image && !m.text) return '📷 Фотография';
    return maskSpoilerPreview(m.text) || 'Вложение';
  }

  function getStreamTypingLabel(streamKey) {
    const map = typingMap[streamKey];
    if (!map) return '';
    const now = Date.now();
    const names = Object.entries(map)
      .filter(([pub, v]) => pub !== state.me?.pubHex && v.until > now)
      .map(([, v]) => v.name);
    if (!names.length) return '';
    return names.length === 1 ? `${names[0]} печатает...` : `печатают (${names.length})...`;
  }

  function renderSidebar() {
    document.querySelectorAll('.tg-folder').forEach(b => b.classList.toggle('active', b.dataset.f === state.ui.folder));
    const listEl = document.getElementById('dialogsList');
    const q = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();

    if (state.ui.viewingTeamTopics && state.teams[state.ui.viewingTeamTopics]) {
      const team = state.teams[state.ui.viewingTeamTopics];
      const canManage = hasPerm(team, state.me.pubHex, 'manageRoles');
      setHtmlIfChanged(listEl, `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 6px 10px;border-bottom:1px solid var(--border);margin-bottom:8px">
          <button class="icon-btn" onclick="SotaApp.exitTeamTopics()">${ic('back', 20)}</button>
          <div style="flex:1;min-width:0;font-weight:700;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(team.title)}</div>
          <button class="icon-btn" title="Покинуть команду" onclick="SotaApp.confirmLeaveSpace('team','${team.id}')">${ic('logout', 18)}</button>
          ${canManage ? `<button class="btn-pill-gray" style="padding:6px 10px;font-size:12px" onclick="SotaApp.openAddSubgroupModal()">+ Группа</button>` : ''}
        </div>
        ${(team.subgroups || []).map(sg => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px 4px;font-size:12px;font-weight:700;color:var(--accent)">
            <span>${esc(sg.title)}</span>
            ${canManage ? `<button class="icon-btn" style="width:26px;height:26px;color:var(--accent)" onclick="SotaApp.openAddChannelModal('${sg.id}')">${ic('plus', 16)}</button>` : ''}
          </div>
          ${(sg.channels || []).map(ch => `
            <button class="tg-dlg ${state.ui.stageView === 'team' && state.ui.activeTeamId === team.id && ch.kind === 'text' && state.ui.activeChannelId === ch.id ? 'active' : ''}"
                    style="padding:8px 12px" onclick="SotaApp.clickTeamChannel('${team.id}','${ch.id}','${ch.kind}')">
              <span style="color:var(--muted)">${ic(ch.kind === 'voice' ? 'volume' : 'hash', 18)}</span>
              <span style="flex:1;font-weight:500;font-size:14px">${esc(ch.title)}</span>
              ${ch.kind === 'voice' ? `<span class="status-pill-green" style="font-size:11px;padding:2px 8px">голос</span>` : ''}
            </button>
          `).join('')}
        `).join('')}
      `);
      return;
    }

    const rows = [];
    if (state.ui.folder === 'all' || state.ui.folder === 'dms' || state.ui.folder === 'groups') {
      for (const c of Object.values(state.chats)) {
        if (state.ui.folder === 'dms' && c.type !== 'dm' && c.type !== 'saved') continue;
        if (state.ui.folder === 'groups' && c.type !== 'group') continue;
        if (q && !c.title.toLowerCase().includes(q)) continue;

        const sk = 'chat:' + c.id;
        const msgs = state.messages[sk] || [];
        const last = msgs[msgs.length - 1];
        const timeStr = last ? new Date(last.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
        const typingLbl = getStreamTypingLabel(sk);
        const myRead = state.myReadUpTo[sk] || 0;
        const unreadCnt = msgs.filter(m => m.authorPub !== state.me.pubHex && m.ts > myRead).length;

        let preview = '';
        if (state.drafts[sk]) {
          preview = 'Черновик: ' + state.drafts[sk];
        } else if (typingLbl) {
          preview = typingLbl;
        } else if (last) {
          const prefix = c.type === 'saved' ? '' : (last.authorPub === state.me.pubHex ? 'Вы: ' : (last.authorName + ': '));
          preview = prefix + getMsgSummaryText(last);
        } else {
          preview = c.type === 'saved' ? 'Заметки, файлы и закладки E2EE' : (c.type === 'dm' ? 'Личный зашифрованный диалог' : 'Групповой чат');
        }

        let avHtml, displayTitle = c.title;
        if (c.type === 'saved') {
          avHtml = `<div class="saved-av" style="width:50px;height:50px">${ic('bookmark', 23)}</div>`;
        } else if (c.type === 'dm') {
          const otherPub = (c.members || []).find(p => p !== state.me.pubHex);
          const otherU = state.users[otherPub] || { displayName: c.title, avatarPreset: 'tg_sky', frameId: 'none' };
          displayTitle = otherU.displayName || c.title;
          avHtml = SotaVisuals.renderAvatarHTML(otherU, 50, { isOwner: isUserOwner(otherPub) });
        } else {
          avHtml = SotaVisuals.renderAvatarHTML({ displayName: c.title, avatarPreset: 'tg_blue', frameId: 'none' }, 50, { hideOnline: true });
        }

        rows.push({
          ts: c.type === 'saved' ? 9e15 : (state.pinnedSpaces[c.id] ? 8e15 + state.pinnedSpaces[c.id] : (last ? last.ts : 1)),
          html: `
            <button class="tg-dlg ${state.ui.stageView === 'chat' && state.ui.activeChatId === c.id ? 'active' : ''}" onclick="SotaApp.openChat('${c.id}')">
              ${avHtml}
              <div class="tg-dlg-main">
                <div class="tg-dlg-r1">
                  <span class="tg-dlg-name">${state.pinnedSpaces[c.id] ? ic('pin', 12) : ''}${state.mutedSpaces[c.id] ? ic('bellOff', 12) : ''}${esc(displayTitle)}${c.type === 'dm' ? nameSticker(state.users[(c.members || []).find(p => p !== state.me.pubHex)],20) : ''}</span>
                  <span class="tg-dlg-time">${c.type === 'saved' && !timeStr ? ic('pin', 13) : timeStr}</span>
                </div>
                <div class="tg-dlg-r2">
                  <span class="tg-dlg-preview" style="${typingLbl ? 'color:var(--accent);font-weight:500' : ''}">${esc(preview)}</span>
                  ${unreadCnt > 0 ? `<span class="tg-unread-badge">${unreadCnt}</span>` : ''}
                </div>
              </div>
            </button>`
        });
      }
    }

    if (state.ui.folder === 'all' || state.ui.folder === 'teams') {
      for (const t of Object.values(state.teams)) {
        if (q && !t.title.toLowerCase().includes(q)) continue;
        const chCount = (t.subgroups || []).reduce((s, g) => s + (g.channels || []).length, 0);
        rows.push({
          ts: state.pinnedSpaces[t.id] ? 8e15 + state.pinnedSpaces[t.id] : 2,
          html: `
            <button class="tg-dlg ${state.ui.stageView === 'team' && state.ui.activeTeamId === t.id ? 'active' : ''}" onclick="SotaApp.openTeam('${t.id}')">
              ${SotaVisuals.renderAvatarHTML({ displayName: t.title, avatarPreset: 'tg_amber', frameId: 'sota_gold_hex' }, 50, { hideOnline: true })}
              <div class="tg-dlg-main">
                <div class="tg-dlg-r1">
                  <span class="tg-dlg-name">${state.pinnedSpaces[t.id] ? ic('pin', 12) : ''}${state.mutedSpaces[t.id] ? ic('bellOff', 12) : ''}${esc(t.title)}</span>
                  <span class="tg-dlg-time" style="color:var(--accent)">Топики</span>
                </div>
                <div class="tg-dlg-r2">
                  <span class="tg-dlg-preview">Команда · ${(t.subgroups || []).length} групп · ${chCount} каналов</span>
                </div>
              </div>
            </button>`
        });
      }
    }

    if (q) {
      for (const u of Object.values(state.users)) {
        if (u.pubHex === state.me.pubHex) continue;
        if (
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.userId || '').toLowerCase().includes(q)
        ) {
          rows.push({
            ts: 0,
            html: `
              <button class="tg-dlg" onclick="SotaApp.startDmWithPub('${u.pubHex}')">
                ${SotaVisuals.renderAvatarHTML(u, 48, { isOwner: isUserOwner(u.pubHex) })}
                <div class="tg-dlg-main">
                  <div class="tg-dlg-r1"><span class="tg-dlg-name">${esc(u.displayName)}</span></div>
                  <div class="tg-dlg-r2"><span class="tg-dlg-preview">@${esc(u.username)} · ${esc(u.userId || '')}</span></div>
                </div>
              </button>`
          });
        }
      }
    }

    rows.sort((a, b) => b.ts - a.ts);
    const prevScroll = listEl.scrollTop;
    const nextHtml = rows.length
      ? rows.map(r => r.html).join('')
      : `<div style="padding:36px 16px;text-align:center;color:var(--muted);font-size:13.5px">Ничего не найдено</div>`;
    if (setHtmlIfChanged(listEl, nextHtml)) {
      listEl.scrollTop = prevScroll;
    }
  }

  function exitTeamTopics() {
    state.ui.viewingTeamTopics = null;
    renderSidebar();
  }

  // --- Stage Dispatcher (Zero-Flicker Differential Renderer + One-Shot GPU Transitions) ---
  function renderTopBar(titleText) {
    return `
      <header class="top-nav-bar">
        <div style="display:flex;align-items:center;gap:8px">
          <button class="icon-btn" onclick="SotaApp.backToList()" title="Назад">${ic('back', 22)}</button>
          <span class="top-nav-title">${esc(titleText)}</span>
        </div>
        <button class="icon-btn" onclick="SotaApp.toggleDrawer(true)" title="Меню">${ic('menu', 22)}</button>
      </header>
    `;
  }

  function computeCurrentRouteKey() {
    const v = state.ui.stageView;
    if (v === 'profile' || v === 'network' || v === 'contacts' || v === 'rules') return 'page:' + v;
    if (v === 'admin' && amIAdmin()) return 'page:admin:' + state.ui.adminTab;
    if (v === 'team') return `team:${state.ui.activeTeamId}:${state.ui.activeChannelId}`;
    return `chat:${state.ui.activeChatId}`;
  }

  function buildSubpageFullHTML(v) {
    if (v === 'profile') return renderProfilePageHTML();
    if (v === 'network') return renderNetworkPageHTML();
    if (v === 'admin' && amIAdmin()) return renderAdminPageHTML();
    if (v === 'contacts') return renderContactsPageHTML();
    if (v === 'rules') return renderRulesPageHTML();
    return null;
  }

  function renderStage() {
    const stage = document.getElementById('mainStage');
    if (!stage) return;
    const v = state.ui.stageView;
    const routeKey = computeCurrentRouteKey();
    const isRouteChange = routeKey !== lastRenderedRouteKey;
    const isSubpage = (v === 'profile' || v === 'network' || (v === 'admin' && amIAdmin()) || v === 'contacts' || v === 'rules');

    if (isSubpage) {
      if (isRouteChange) {
        lastRenderedRouteKey = routeKey;
        const html = buildSubpageFullHTML(v);
        stage._cachedHtml = html;
        stage.innerHTML = html;
        stage.classList.remove('anim-route-enter');
        void stage.offsetWidth;
        stage.classList.add('anim-route-enter');
        clearTimeout(stage._animTid);
        stage._animTid = setTimeout(() => stage.classList.remove('anim-route-enter'), 380);
        return;
      }

      // Same subpage route: update in-place WITHOUT blinking or losing input focus!
      const activeEl = document.activeElement;
      if (activeEl && stage.contains(activeEl) && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT')) {
        if (v === 'admin' && state.ui.adminTab === 'users') {
          const usersSlot = document.getElementById('adminUsersListSlot');
          if (usersSlot) setHtmlIfChanged(usersSlot, renderAdminUsersCardsHTML());
        }
        return;
      }

      const existingContainer = stage.querySelector('.page-container');
      const existingScroll = stage.querySelector('.page-scroll');
      const fullHtml = buildSubpageFullHTML(v);
      if (existingContainer && existingScroll) {
        const tmp = document.createElement('div');
        tmp.innerHTML = fullHtml;
        const nextContainer = tmp.querySelector('.page-container');
        if (nextContainer) {
          const prevTop = existingScroll.scrollTop;
          stage.classList.remove('anim-route-enter');
          if (setHtmlIfChanged(existingContainer, nextContainer.innerHTML)) {
            existingScroll.scrollTop = prevTop;
          }
          return;
        }
      }
      setHtmlIfChanged(stage, fullHtml);
      return;
    }

    // Chat / Team Channel Stage
    if (isRouteChange || !document.getElementById('msgsScrollBox')) {
      lastRenderedRouteKey = routeKey;
      stage.classList.remove('anim-route-enter');
      stage.innerHTML = renderChatStageHTML();
      const canvas = stage.querySelector('.chat-canvas');
      if (canvas) {
        canvas.classList.add('anim-chat-enter');
        setTimeout(() => canvas.classList.remove('anim-chat-enter'), 260);
      }
      const sc = document.getElementById('msgsScrollBox');
      if (sc) {
        const sk = getActiveStreamKey();
        const mMap = {};
        for (const m of (sk ? (state.messages[sk] || []) : [])) mMap[m.id] = m;
        sc.querySelectorAll('.msg-row[data-mid]').forEach(r => {
          const mm = mMap[r.getAttribute('data-mid')];
          if (mm) r._msig = computeMsgRenderSig(sk, getCurrentSpace(), mm);
        });
        sc.scrollTop = sc.scrollHeight;
      }
      return;
    }

    // Same Chat/Team Channel: Surgical Differential Patch (ZERO Flicker, Keeps Input & Scroll!)
    patchActiveChatDOM();
  }

  // --- 1. ПРОФИЛЬ PAGE ---
  function renderProfilePageHTML() {
    const u = state.me;
    setTimeout(()=>refreshSteam44(u.pubHex),0);
    const iAmOwner = isUserOwner(u.pubHex);
    const roleLabel = iAmOwner ? 'Владелец' : (amIAdmin() ? 'Администратор' : 'Участник');
    const badgesHtml = SotaVisuals.renderBadgesHTML(state.moderation.badges[u.pubHex], false);
    const canClaimOwner = !state.moderation.ownerPub;

    return `
      ${renderTopBar('Профиль')}
      <div class="build-label">SOTA ${APP_VERSION}${global.SotaAndroid ? ' · Android' : ''}</div>
      <div class="page-scroll">
        <div class="page-container">

          <div class="surface-card" style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px 20px">
            ${SotaVisuals.renderAvatarHTML(u, 96, { isOwner: iAmOwner, hideOnline: true })}
            <div style="font-size:21px;font-weight:700;margin-top:12px">${esc(u.displayName)} ${nameSticker(u)}</div>
            <div id="profileAgeLabel" style="font-size:13.5px;color:var(--muted);margin-top:3px">${validProfileAge(u.age) ? formatProfileAge(u.age) : 'Возраст не указан'} · ${roleLabel}</div>
            <div id="profileBioLabel" style="font-size:14px;margin-top:10px;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;line-height:1.55;color:var(--muted)">${typeof u.bio === 'string' && u.bio ? esc(u.bio) : 'Описание не указано'}</div>
            ${badgesHtml ? `<div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:center;margin-top:10px">${badgesHtml}</div>` : ''}
            <div style="display:flex;flex-direction:column;gap:8px;width:100%;max-width:250px;margin-top:16px">
              <button class="btn-primary" onclick="SotaApp.openEditProfileModal()">Изменить профиль</button>
              <div style="display:flex;gap:8px">
                <button class="btn-pill-gray" style="flex:1" onclick="SotaApp.copyMyId()">
                  ${ic('copy', 16)}<span>Мой ID</span>
                </button>
                <button class="btn-pill-gray" style="flex:1" onclick="SotaApp.openMyProfileQrModal()">
                  ${ic('qr', 16)}<span>QR-код</span>
                </button>
              </div>
            </div>
          </div>

          ${steamCardHTML(u.pubHex,true)}
          <div class="list-group">
            <button class="list-row clickable" onclick="SotaApp.openChat('${SAVED_CHAT_ID}')">
              <span class="lr-icon" style="color:var(--accent)">${ic('bookmark', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Избранное</div>
                <div class="lr-sub">личные заметки, файлы и фото между устройствами</div>
              </div>
              <span class="lr-right">${ic('chevronRight', 18)}</span>
            </button>
            <div class="list-row">
              <span class="lr-icon">${ic('key', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Мой ID</div>
                <div class="lr-sub" style="font-family:monospace">${esc(u.userId)} (@${esc(u.username)})</div>
              </div>
            </div>
            <div class="list-row">
              <span class="lr-icon">${ic('lock', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Шифрование и ЭЦП</div>
                <div class="lr-sub">ECDH secp256k1 + AES-256-GCM · Schnorr BIP-340</div>
              </div>
            </div>
            <button class="list-row clickable" onclick="SotaApp.syncAccountVaultToRelay(false)">
              <span class="lr-icon">${ic('upload', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Аккаунт на реле</div>
                <div class="lr-sub">обновлён ${relTime(state.lastRelayVaultSyncTs)} · зашифрован паролем</div>
              </div>
              <span class="lr-right">${ic('chevronRight', 18)}</span>
            </button>
            ${canClaimOwner ? `
              <button class="list-row clickable" onclick="SotaApp.openFounderClaimPrompt()">
                <span class="lr-icon" style="color:var(--amber-fg)">${ic('admin', 20)}</span>
                <div class="lr-body">
                  <div class="lr-title">Код Основателя</div>
                  <div class="lr-sub">привязать статус Владельца к этому аккаунту</div>
                </div>
                <span class="lr-right">${ic('chevronRight', 18)}</span>
              </button>
            ` : ''}
          </div>

          <div class="list-group">
            <button class="list-row clickable" onclick="SotaApp.exportBackupFile()">
              <span class="lr-icon">${ic('download', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Резервная копия</div>
                <div class="lr-sub">файл с зашифрованными ключами</div>
              </div>
            </button>
            <button class="list-row clickable" onclick="SotaApp.triggerImportBackup()">
              <span class="lr-icon">${ic('upload', 20)}</span>
              <div class="lr-body"><div class="lr-title">Импорт копии</div></div>
            </button>
            <button class="list-row clickable" onclick="SotaApp.logout()">
              <span class="lr-icon" style="color:var(--red-fg)">${ic('logout', 20)}</span>
              <div class="lr-body"><div class="lr-title" style="color:var(--red-fg)">Выйти из аккаунта</div></div>
            </button>
          </div>

          <div class="list-group">
            <button class="list-row clickable" onclick="SotaApp.openPage('rules')">
              <span class="lr-icon">${ic('doc', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Правила приложения</div>
                <div class="lr-sub">обновлены ${relTime(state.moderation.rulesUpdatedAt)}</div>
              </div>
              <span class="lr-right">${ic('chevronRight', 18)}</span>
            </button>
            <button class="list-row clickable" onclick="SotaApp.toggleAnimations()">
              <span class="lr-icon">${ic('wand', 20)}</span>
              <div class="lr-body"><div class="lr-title">Анимации</div></div>
              <span class="lr-right">${state.ui.anim === 'full' ? 'Полные' : (state.ui.anim === 'soft' ? 'Мягкие' : 'Выкл')}</span>
            </button>
            <button class="list-row clickable" onclick="SotaApp.cycleTheme()">
              <span class="lr-icon">${ic('moon', 20)}</span>
              <div class="lr-body"><div class="lr-title">Тема</div></div>
              <span class="lr-right">${state.ui.theme === 'light' ? 'светлая' : 'тёмная'}</span>
            </button>
          </div>

        </div>
      </div>
    `;
  }

  function copyMyId() {
    if (state.me) copyTextSafe(state.me.userId, 'ID скопирован: ' + state.me.userId);
  }

  function openMyProfileQrModal() {
    if (!state.me) return;
    const code = `SOTA4-USER:${state.me.pubHex}:${encodeURIComponent(state.me.username)}:${encodeURIComponent(state.me.displayName.slice(0, 28))}`;
    showModal(`
      <div style="text-align:center">
        <h3 style="font-size:18px;margin-bottom:6px">QR-код профиля</h3>
        <p style="font-size:13px;color:var(--muted);margin-bottom:14px">Покажите экран собеседнику или отправьте код для мгновенного личного чата</p>
        ${SotaVisuals.renderQrSVG(code, 215)}
        <div style="font-weight:700;margin-top:12px">@${esc(state.me.username)}</div>
        <div style="font-size:12px;color:var(--muted);font-family:monospace;margin-bottom:12px">${esc(state.me.userId)}</div>
        <div class="field"><input id="myQrRawInp" class="input" readonly value="${esc(code)}" onclick="this.select()"/></div>
        <div style="display:flex;gap:8px;justify-content:center;margin-top:10px">
          <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>
          <button class="btn-primary" onclick="SotaApp.copyMyQrCode()">${ic('copy', 16)}<span>Скопировать код</span></button>
        </div>
      </div>
    `);
  }

  function copyMyQrCode() {
    const el = document.getElementById('myQrRawInp');
    if (el) copyTextSafe(el.value, 'QR-код профиля скопирован');
  }

  // --- 2. СЕТЬ И РЕЛЕ PAGE (Port-443 Firewall Bypass + Custom Relays) ---
  function renderNetworkPageHTML() {
    const s = mesh.getNetworkStats();
    return `
      ${renderTopBar('Сеть и реле')}
      <div class="page-scroll">
        <div class="page-container">

          <button class="list-row clickable surface-card" onclick="SotaApp.openServicesSettings()"><span class="lr-body"><span class="lr-title">Steam и звонки между сетями</span><span class="lr-sub">Сервер интеграций · TURN · игровая активность</span></span></button>
          <div class="list-group">
            <div class="list-row">
              <span class="lr-icon">${ic('wifi', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Активных реле (MQTT + Nostr :443)</div>
                <div class="lr-sub">узлы на порту :443 обходят школьные и корп. фаерволы</div>
              </div>
              <span class="lr-right">${s.relaysOnline} из ${s.relaysTotal}</span>
            </div>
            <button class="list-row clickable" onclick="SotaApp.reconnectRelaysNow()">
              <span class="lr-icon">${ic('bolt', 20)}</span>
              <div class="lr-body">
                <div class="lr-title">Проверить узлы</div>
                <div class="lr-sub">переподключиться ко всем реле заново</div>
              </div>
              <span class="lr-right">${ic('chevronRight', 18)}</span>
            </button>
            <button class="list-row clickable" onclick="SotaApp.openAddCustomRelayModal()">
              <span class="lr-icon" style="color:var(--accent)">${ic('plus', 20)}</span>
              <div class="lr-body">
                <div class="lr-title" style="color:var(--accent)">Добавить своё WSS-реле</div>
                <div class="lr-sub">подключить личный или публичный узел MQTT / Nostr</div>
              </div>
              <span class="lr-right">${ic('chevronRight', 18)}</span>
            </button>
            <div class="list-row">
              <span class="lr-icon">${ic('bolt', 20)}</span>
              <div class="lr-body"><div class="lr-title">Прямых WebRTC-туннелей</div></div>
              <span class="lr-right">${s.directTunnels}</span>
            </div>
            <div class="list-row">
              <span class="lr-icon">${ic('upload', 20)}</span>
              <div class="lr-body"><div class="lr-title">Отправлено конвертов</div></div>
              <span class="lr-right">${s.envelopesSent}</span>
            </div>
            <div class="list-row">
              <span class="lr-icon">${ic('download', 20)}</span>
              <div class="lr-body"><div class="lr-title">Получено / Дубликаты</div></div>
              <span class="lr-right">${s.envelopesReceived} / ${s.duplicatesDropped}</span>
            </div>
          </div>

          <div class="section-label">Узлы ретрансляции (${s.relaysTotal})</div>
          <div class="list-group">
            ${s.relays.map(r => {
              const is443 = r.url.includes(':443') || r.kind === 'nostr';
              return `
                <div class="list-row">
                  <span class="${r.online ? 'relay-dot-online' : ''}" style="width:16px;height:16px;border-radius:50%;background:${r.online ? 'var(--green-bg)' : 'var(--bg-subtle)'};display:grid;place-items:center;flex-shrink:0">
                    <span style="width:8px;height:8px;border-radius:50%;background:${r.online ? '#22C55E' : '#94A3B8'}"></span>
                  </span>
                  <div class="lr-body">
                    <div class="lr-title" style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                      <span>${esc(r.title)}</span>
                      ${is443 ? `<span style="font-size:10.5px;padding:1px 6px;border-radius:99px;background:var(--accent-soft);color:var(--accent);font-weight:700">:443 HTTPS</span>` : ''}
                    </div>
                    <div class="lr-sub" style="font-family:monospace;font-size:12px">${esc(r.url)}</div>
                  </div>
                  <div style="display:flex;align-items:center;gap:6px">
                    <span class="${r.online ? 'status-pill-green' : 'btn-pill-gray'}" style="font-size:12px;padding:3px 10px">
                      ${r.online ? 'онлайн' : 'подкл...'}
                    </span>
                    ${r.custom ? `<button class="icon-btn" style="width:28px;height:28px;color:var(--red-fg)" onclick="SotaApp.removeCustomRelayUI('${esc(r.id)}')" title="Удалить">${ic('trash', 15)}</button>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

        </div>
      </div>
    `;
  }

  function reconnectRelaysNow() {
    mesh.reconnectAll();
    requestNetworkWhois();
    renderStage();
    showToast('Переподключение ко всем узлам...');
  }

  function openAddCustomRelayModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:8px">Добавить WSS-реле</h3>
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px">Для школьных и офисных сетей (study.mos и др.) выбирайте узлы на порту <b>443</b> (Nostr WSS или MQTT over WSS).</p>
      <div class="field">
        <label>Название узла</label>
        <input id="crTitleInp" class="input" placeholder="Например: Damus :443"/>
      </div>
      <div class="field">
        <label>Адрес WebSocket (wss://...)</label>
        <input id="crUrlInp" class="input" placeholder="wss://relay.damus.io"/>
      </div>
      <div class="field">
        <label>Протокол транспорта</label>
        <select id="crKindSel" class="input">
          <option value="nostr">Nostr Relay WSS (порт 443, без логина)</option>
          <option value="mqtt">MQTT over WebSocket (WSS)</option>
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmAddCustomRelay()">Подключить</button>
      </div>
    `);
  }

  function confirmAddCustomRelay() {
    const title = document.getElementById('crTitleInp')?.value.trim() || 'Своё реле';
    const url = document.getElementById('crUrlInp')?.value.trim() || '';
    const kind = document.getElementById('crKindSel')?.value || 'nostr';
    if (!url.startsWith('wss://') && !url.startsWith('ws://')) {
      alert('Укажите корректный адрес, начинающийся с wss://');
      return;
    }
    mesh.addCustomRelay(title, url, kind);
    closeModal();
    renderAll();
    showToast('Реле добавлено и подключается');
  }

  function removeCustomRelayUI(id) {
    mesh.removeCustomRelay(id);
    renderAll();
    showToast('Пользовательское реле удалено');
  }

  function renderAdminUsersCardsHTML() {
    const users = Object.values(state.users).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
    const iAmRootOwner = isUserOwner(state.me.pubHex);
    const sq = (state.ui.adminSearch || '').trim().toLowerCase();
    const filteredUsers = users.filter(u =>
      !sq ||
      (u.displayName || '').toLowerCase().includes(sq) ||
      (u.username || '').toLowerCase().includes(sq) ||
      (u.userId || '').toLowerCase().includes(sq)
    );

    return filteredUsers.map(u => {
      const isMe = u.pubHex === state.me.pubHex;
      const targetOwner = isUserOwner(u.pubHex);
      const targetCoAdmin = !!(state.moderation.coAdmins && state.moderation.coAdmins[u.pubHex]);
      const ban = state.moderation.bans[u.pubHex];
      const to = state.moderation.timeouts[u.pubHex];
      const timedOut = to && to.untilTs > Date.now();
      const badgesHtml = SotaVisuals.renderBadgesHTML(state.moderation.badges[u.pubHex], false);
      const isNew1h = (Date.now() - (u.createdAt || u.firstSeenAt || 0)) <= 3600000;

      let subText = `@${u.username} · ${u.age || 18} лет · ${u.userId || ''}`;
      if (targetOwner) subText = `Владелец${isMe ? ' · это вы' : ''}`;
      else if (targetCoAdmin) subText = `Администратор${isMe ? ' · это вы' : ''}`;
      else if (isMe) subText += ' · это вы';

      let pillHtml = `<span class="status-pill-green">${isNew1h && !targetOwner ? 'новый (<1ч)' : 'активен'}</span>`;
      if (ban && !targetOwner) pillHtml = `<span class="status-pill-red">блок: ${esc(ban.reason)}</span>`;
      else if (timedOut && !targetOwner) pillHtml = `<span class="status-pill-amber">таймаут</span>`;

      return `
        <div class="surface-card" style="padding:16px">
          <div style="display:flex;align-items:center;gap:12px">
            ${SotaVisuals.renderAvatarHTML(u, 52, { isOwner: targetOwner })}
            <div style="flex:1;min-width:0">
              <div style="font-size:16px;font-weight:700">${esc(u.displayName)} ${nameSticker(u)}</div>
              <div style="font-size:13px;color:var(--muted);margin-top:2px">${esc(subText)}</div>
            </div>
            ${pillHtml}
          </div>
          ${badgesHtml ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${badgesHtml}</div>` : ''}
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:13px">
            <button class="btn-pill-red" ${targetOwner ? 'disabled style="opacity:.45;cursor:default"' : `onclick="SotaApp.openBanModal('${u.pubHex}')"`}>Блокировать</button>
            <button class="btn-pill-gray" ${targetOwner ? 'disabled style="opacity:.45;cursor:default"' : `onclick="SotaApp.openTimeoutModal('${u.pubHex}')"`}>Таймаут</button>
            <button class="btn-pill-gray" onclick="SotaApp.adminClearRestrictions('${u.pubHex}')">Снять</button>
            <button class="btn-pill-gray" onclick="SotaApp.openBadgesModal('${u.pubHex}')">Значок</button>
            ${iAmRootOwner && !targetOwner ? `
              <button class="btn-pill-gray" style="color:var(--accent)" onclick="SotaApp.toggleCoAdmin('${u.pubHex}')">
                ${targetCoAdmin ? 'Снять админку' : 'Дать админку'}
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  // --- 3. АДМИН-ПАНЕЛЬ PAGE (Пользователи | Безопасность | Правила | Журнал) ---
  function renderAdminPageHTML() {
    const tab = state.ui.adminTab;
    const users = Object.values(state.users).sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
    const totalMsgs = Object.values(state.messages).reduce((sum, arr) => sum + (arr ? arr.length : 0), 0);
    const customChatsCount = Object.values(state.chats).filter(c => c.type !== 'saved').length;
    const customTeamsCount = Object.values(state.teams).length;

    const createdLast1h = getAccountsCreatedWithin(3600 * 1000);
    const createdLast24h = getAccountsCreatedWithin(24 * 3600 * 1000);
    const secEvents = state.moderation.securityEvents || [];
    const pol = state.moderation.securityPolicy || { quarantineNewAccounts: false, slowmodeSec: 0, lockdownVerifiedOnly: false };
    const netStats = mesh.getNetworkStats();

    let bodyHtml = '';
    if (tab === 'users') {
      bodyHtml = `
        <!-- Quick Security Status Row right inside Admin -->
        <div class="list-group">
          <button class="list-row clickable" onclick="SotaApp.setAdminTab('security')">
            <span class="lr-icon" style="color:${secEvents.length ? 'var(--red-fg)' : 'var(--green-fg)'}">${ic('shieldAlert', 21)}</span>
            <div class="lr-body">
              <div class="lr-title">Безопасность сети</div>
              <div class="lr-sub">Создано за 1 час: <b>${createdLast1h.length} акк.</b> · Подозрительных действий: <b>${secEvents.length}</b></div>
            </div>
            <span class="${secEvents.length ? 'status-pill-red' : 'status-pill-green'}">${secEvents.length ? 'проверить' : 'штатно'}</span>
          </button>
        </div>

        <div class="stats-grid-2x2">
          <div class="stat-card">
            <div class="stat-num">${users.length}</div>
            <div class="stat-lbl">Пользователи</div>
          </div>
          <div class="stat-card">
            <div class="stat-num">${customChatsCount}</div>
            <div class="stat-lbl">Чаты</div>
          </div>
          <div class="stat-card">
            <div class="stat-num">${customTeamsCount}</div>
            <div class="stat-lbl">Команды</div>
          </div>
          <div class="stat-card">
            <div class="stat-num">${totalMsgs}</div>
            <div class="stat-lbl">Сообщения</div>
          </div>
        </div>

        <div class="surface-card" style="padding:10px">
          <input id="adminSearchInp" class="input" style="background:var(--bg-card);border-color:var(--border)"
                 placeholder="Найти пользователя по имени или ID"
                 value="${esc(state.ui.adminSearch)}"
                 oninput="SotaApp.setAdminSearch(this.value)"/>
        </div>

        <div id="adminUsersListSlot" style="display:flex;flex-direction:column;gap:14px">
          ${renderAdminUsersCardsHTML()}
        </div>
      `;
    } else if (tab === 'security') {
      const critCount = secEvents.filter(e => e.severity === 'crit').length;
      const levelClass = (critCount > 0 || createdLast1h.length >= 5) ? 'crit' : ((secEvents.length > 0 || createdLast1h.length >= 3) ? 'warn' : 'ok');
      const levelTitle = levelClass === 'crit'
        ? 'Высокий уровень угрозы (обнаружен всплеск / спам)'
        : (levelClass === 'warn' ? 'Повышенная активность в сети' : 'Штатный режим безопасности');
      const levelSub = levelClass === 'ok'
        ? 'Подписи Schnorr BIP-340 валидны, аномальных спам-рейдов не зафиксировано.'
        : 'Рекомендуется включить карантин новых аккаунтов или выдать массовый таймаут.';

      bodyHtml = `
        <div class="sec-alert-banner ${levelClass}">
          <div>${ic('shieldAlert', 28)}</div>
          <div style="flex:1">
            <div style="font-weight:700;font-size:15px">${levelTitle}</div>
            <div style="font-size:12.5px;opacity:0.9;margin-top:2px">${levelSub}</div>
          </div>
        </div>

        <div class="stats-grid-2x2">
          <div class="stat-card">
            <div class="stat-num" style="color:var(--accent)">${createdLast1h.length}</div>
            <div class="stat-lbl">Создано аккаунтов за 1 час</div>
          </div>
          <div class="stat-card">
            <div class="stat-num">${createdLast24h.length}</div>
            <div class="stat-lbl">Аккаунтов за 24 часа</div>
          </div>
          <div class="stat-card">
            <div class="stat-num" style="color:${secEvents.length ? 'var(--red-fg)' : 'var(--text)'}">${secEvents.length}</div>
            <div class="stat-lbl">Подозрительных действий</div>
          </div>
          <div class="stat-card">
            <div class="stat-num">${netStats.badSigCount || 0}</div>
            <div class="stat-lbl">Отбито подделок ЭЦП</div>
          </div>
        </div>

        <div class="section-label">Активные меры защиты (синхронизируются по всей сети)</div>
        <div class="list-group">
          <button class="list-row clickable" onclick="SotaApp.toggleSecurityPolicyFlag('quarantineNewAccounts')">
            <span class="lr-icon">${ic('shield', 20)}</span>
            <div class="lr-body">
              <div class="lr-title">Карантин новых аккаунтов (&lt; 1 часа)</div>
              <div class="lr-sub">аккаунты младше 1 часа не могут писать в общие чаты без значка</div>
            </div>
            <div class="sec-switch ${pol.quarantineNewAccounts ? 'on' : ''}"></div>
          </button>

          <button class="list-row clickable" onclick="SotaApp.toggleSecurityPolicyFlag('lockdownVerifiedOnly')">
            <span class="lr-icon" style="color:var(--red-fg)">${ic('lock', 20)}</span>
            <div class="lr-body">
              <div class="lr-title">Режим «Щит / Анти-рейд»</div>
              <div class="lr-sub">разрешить сообщения только администраторам и участникам со значками</div>
            </div>
            <div class="sec-switch ${pol.lockdownVerifiedOnly ? 'on' : ''}"></div>
          </button>

          <div class="list-row">
            <span class="lr-icon">${ic('wand', 20)}</span>
            <div class="lr-body">
              <div class="lr-title">Медленный режим (Slowmode)</div>
              <div class="lr-sub">пауза между сообщениями для обычных участников</div>
            </div>
            <select class="input" style="width:auto;padding:6px 10px;font-size:13px" onchange="SotaApp.setGlobalSlowmode(this.value)">
              <option value="0" ${!pol.slowmodeSec ? 'selected' : ''}>Выкл</option>
              <option value="5" ${pol.slowmodeSec === 5 ? 'selected' : ''}>5 сек</option>
              <option value="15" ${pol.slowmodeSec === 15 ? 'selected' : ''}>15 сек</option>
              <option value="60" ${pol.slowmodeSec === 60 ? 'selected' : ''}>60 сек</option>
            </select>
          </div>
        </div>

        <div class="surface-card" style="display:flex;flex-direction:column;gap:9px">
          <div style="font-weight:700;font-size:14.5px;margin-bottom:2px">Экстренные действия администратора</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-pill-gray" onclick="SotaApp.adminTimeoutLastHourAccounts()">
              ${ic('shieldAlert', 16)}<span>Таймаут 30 мин всем новым за 1 час (${createdLast1h.filter(u => !isUserAdmin(u.pubHex)).length})</span>
            </button>
            <button class="btn-pill-red" onclick="SotaApp.adminPurgeBannedMessages()">
              ${ic('trash', 16)}<span>Очистить спам заблокированных</span>
            </button>
          </div>
        </div>

        <div class="section-label">Созданные за последний час (${createdLast1h.length})</div>
        <div class="list-group">
          ${createdLast1h.length ? createdLast1h.map(u => `
            <div class="list-row">
              ${SotaVisuals.renderAvatarHTML(u, 38, { isOwner: isUserOwner(u.pubHex) })}
              <div class="lr-body">
                <div class="lr-title">${esc(u.displayName)} <span style="font-weight:400;color:var(--muted)">@${esc(u.username)}</span></div>
                <div class="lr-sub">создан ${relTime(u.createdAt || u.firstSeenAt)} · ${esc(u.userId || '')}</div>
              </div>
              ${!isUserOwner(u.pubHex) ? `
                <div style="display:flex;gap:6px">
                  <button class="btn-pill-gray" style="padding:5px 10px;font-size:12px" onclick="SotaApp.quickTimeoutUser('${u.pubHex}', 30)">Мут 30м</button>
                  <button class="btn-pill-red" style="padding:5px 10px;font-size:12px" onclick="SotaApp.openBanModal('${u.pubHex}')">Бан</button>
                </div>
              ` : `<span class="status-pill-green">Владелец</span>`}
            </div>
          `).join('') : `<div style="padding:20px;text-align:center;color:var(--muted);font-size:13.5px">За последний час новых аккаунтов не создавалось</div>`}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between">
          <div class="section-label">Подозрительные действия (${secEvents.length})</div>
          ${secEvents.length ? `<button class="btn-pill-gray" style="padding:4px 10px;font-size:12px" onclick="SotaApp.clearSecurityEvents()">Очистить</button>` : ''}
        </div>
        <div class="list-group">
          ${secEvents.length ? secEvents.map(ev => `
            <div class="list-row">
              <span class="lr-icon" style="color:${ev.severity === 'crit' ? 'var(--red-fg)' : 'var(--amber-fg)'}">${ic('shieldAlert', 19)}</span>
              <div class="lr-body">
                <div class="lr-title" style="font-size:14px">${esc(ev.reason)}</div>
                <div class="lr-sub" style="white-space:normal">${esc(ev.actorName)} · ${relTime(ev.ts)}</div>
              </div>
              ${ev.pubHex && !isUserOwner(ev.pubHex) ? `
                <div style="display:flex;gap:5px;flex-shrink:0">
                  <button class="btn-pill-gray" style="padding:5px 9px;font-size:12px" onclick="SotaApp.quickTimeoutUser('${ev.pubHex}', 30)">Мут</button>
                  <button class="btn-pill-red" style="padding:5px 9px;font-size:12px" onclick="SotaApp.openBanModal('${ev.pubHex}')">Бан</button>
                </div>
              ` : ''}
            </div>
          `).join('') : `<div style="padding:24px;text-align:center;color:var(--muted);font-size:13.5px">Подозрительных действий не зафиксировано</div>`}
        </div>
      `;
    } else if (tab === 'rules') {
      bodyHtml = `
        <div class="surface-card">
          <div style="font-weight:700;font-size:16px;margin-bottom:6px">Общие правила приложения</div>
          <div style="font-size:13px;color:var(--muted);margin-bottom:12px">Подписываются вашей ЭЦП и автоматически рассылаются всем устройствам.</div>
          <textarea id="adminRulesInp" class="input" rows="7" style="line-height:1.5">${esc(state.moderation.rules)}</textarea>
          <div style="display:flex;justify-content:flex-end;margin-top:12px">
            <button class="btn-primary" onclick="SotaApp.saveAndBroadcastRules()">Сохранить и разослать</button>
          </div>
        </div>
      `;
    } else {
      const log = state.moderation.journal || [];
      bodyHtml = `
        <div class="list-group">
          ${log.length ? log.map(j => `
            <div class="list-row">
              <span class="lr-icon">${ic('doc', 18)}</span>
              <div class="lr-body">
                <div class="lr-title" style="font-size:14px">${esc(j.text)}</div>
                <div class="lr-sub">${esc(j.actor)} · ${relTime(j.ts)}</div>
              </div>
            </div>
          `).join('') : `<div style="padding:28px;text-align:center;color:var(--muted)">Журнал действий пока пуст</div>`}
        </div>
      `;
    }

    return `
      ${renderTopBar('Админ-панель')}
      <div class="page-scroll">
        <div class="page-container">
          <div class="seg-bar">
            <button class="seg-btn ${tab === 'users' ? 'active' : ''}" onclick="SotaApp.setAdminTab('users')">Пользователи</button>
            <button class="seg-btn ${tab === 'security' ? 'active' : ''}" onclick="SotaApp.setAdminTab('security')">
              Безопасность${secEvents.length ? ` (${secEvents.length})` : ''}
            </button>
            <button class="seg-btn ${tab === 'rules' ? 'active' : ''}" onclick="SotaApp.setAdminTab('rules')">Правила</button>
            <button class="seg-btn ${tab === 'journal' ? 'active' : ''}" onclick="SotaApp.setAdminTab('journal')">Журнал</button>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;
  }

  function setAdminTab(t) { state.ui.adminTab = t; renderStage(); }
  function setAdminSearch(val) {
    state.ui.adminSearch = val;
    const usersSlot = document.getElementById('adminUsersListSlot');
    if (usersSlot) {
      setHtmlIfChanged(usersSlot, renderAdminUsersCardsHTML());
    } else {
      renderStage();
    }
  }

  async function toggleSecurityPolicyFlag(key) {
    if (!amIAdmin()) return;
    state.moderation.securityPolicy = state.moderation.securityPolicy || { quarantineNewAccounts: false, slowmodeSec: 0, lockdownVerifiedOnly: false };
    state.moderation.securityPolicy[key] = !state.moderation.securityPolicy[key];
    state.moderation.securityPolicy.updatedAt = Date.now();
    const label = key === 'quarantineNewAccounts' ? 'Карантин новых аккаунтов' : 'Режим «Щит / Анти-рейд»';
    addJournalEntry(`${label}: ${state.moderation.securityPolicy[key] ? 'ВКЛ' : 'ВЫКЛ'}`);
    saveLocal();
    renderAll();
    await publishModerationState();
    showToast(`${label}: ${state.moderation.securityPolicy[key] ? 'включён' : 'выключен'}`);
  }

  async function setGlobalSlowmode(secVal) {
    if (!amIAdmin()) return;
    const sec = parseInt(secVal, 10) || 0;
    state.moderation.securityPolicy = state.moderation.securityPolicy || {};
    state.moderation.securityPolicy.slowmodeSec = sec;
    state.moderation.securityPolicy.updatedAt = Date.now();
    addJournalEntry(`Установлен глобальный Slowmode: ${sec ? sec + ' сек' : 'Выкл'}`);
    saveLocal();
    renderAll();
    await publishModerationState();
    showToast(`Медленный режим: ${sec ? sec + ' сек' : 'выключен'}`);
  }

  async function quickTimeoutUser(pubHex, mins = 30) {
    if (!amIAdmin() || isUserOwner(pubHex)) return;
    const u = state.users[pubHex];
    state.moderation.timeouts[pubHex] = { untilTs: Date.now() + mins * 60000, reason: 'Меры безопасности' };
    addJournalEntry(`Таймаут ${mins} мин для @${u ? u.username : pubHex.slice(0, 8)} (Безопасность)`);
    saveLocal();
    renderAll();
    await publishModerationState();
    showToast(`Выдан таймаут на ${mins} мин`);
  }

  async function adminTimeoutLastHourAccounts() {
    if (!amIAdmin()) return;
    const targets = getAccountsCreatedWithin(3600 * 1000).filter(u => !isUserAdmin(u.pubHex));
    if (!targets.length) {
      showToast('Нет обычных аккаунтов, созданных за последний час');
      return;
    }
    const untilTs = Date.now() + 30 * 60000;
    for (const u of targets) {
      state.moderation.timeouts[u.pubHex] = { untilTs, reason: 'Массовый карантин новых аккаунтов' };
    }
    addJournalEntry(`Массовый таймаут (30 мин) выдан ${targets.length} новым аккаунтам за последний час`);
    saveLocal();
    renderAll();
    await publishModerationState();
    showToast(`Таймаут выдан ${targets.length} новым аккаунтам`);
  }

  function purgeBannedMessagesLocal() {
    const bannedPubs = Object.keys(state.moderation.bans || {});
    if (!bannedPubs.length) return 0;
    let removed = 0;
    for (const sk of Object.keys(state.messages)) {
      const before = state.messages[sk].length;
      state.messages[sk] = state.messages[sk].filter(m => !bannedPubs.includes(m.authorPub));
      removed += (before - state.messages[sk].length);
    }
    return removed;
  }

  async function adminPurgeBannedMessages() {
    if (!amIAdmin()) return;
    const removed = purgeBannedMessagesLocal();
    addJournalEntry(`Очищены сообщения заблокированных пользователей (${removed} шт.)`);
    saveLocal();
    renderAll();
    await mesh.publish(GLOBAL_HUB_SEED, { type: 'PURGE_BANNED_MSGS', body: {} }, { ephemeral: true });
    showToast(`Удалено сообщений заблокированных: ${removed}`);
  }

  async function clearSecurityEvents() {
    if (!amIAdmin()) return;
    state.moderation.securityEvents = [];
    touchModeration();
    saveLocal();
    renderStage();
    await publishModerationState();
  }

  // --- 4. КОНТАКТЫ & ПРАВИЛА PAGES ---
  function renderContactsPageHTML() {
    const others = Object.values(state.users).filter(u => u.pubHex !== state.me.pubHex);
    return `
      ${renderTopBar('Контакты и звонки')}
      <div class="page-scroll">
        <div class="page-container">
          <div class="surface-card">
            <div class="field">
              <label>Найти собеседника по @username, ID (IP_...) или QR-коду</label>
              <input id="contactLookupInp" class="input" placeholder="Например: @alex, IP_... или SOTA4-USER:..."/>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-primary" style="flex:1" onclick="SotaApp.lookupAndStartDm()">Открыть диалог</button>
              <button class="btn-pill-gray" onclick="SotaApp.openMyProfileQrModal()">${ic('qr', 18)}<span>Мой QR</span></button>
            </div>
          </div>

          <div class="section-label">Участники сети SOTA (${others.length})</div>
          <div class="list-group">
            ${others.length ? others.map(u => `
              <div class="list-row">
                <div style="cursor:pointer" onclick="SotaApp.startDmWithPub('${u.pubHex}')">
                  ${SotaVisuals.renderAvatarHTML(u, 44, { isOwner: isUserOwner(u.pubHex) })}
                </div>
                <div class="lr-body" style="cursor:pointer" onclick="SotaApp.startDmWithPub('${u.pubHex}')">
                  <div class="lr-title">${esc(u.displayName)} ${nameSticker(u)}</div>
                  <div class="lr-sub">@${esc(u.username)} · ${esc(u.userId || '')}</div>
                </div>
                <div style="display:flex;align-items:center;gap:4px">
                  <button class="icon-btn" style="color:var(--accent)" onclick="SotaApp.startDirectCallWithPub('${u.pubHex}')" title="Позвонить по E2EE">${ic('phone', 19)}</button>
                  <button class="icon-btn" onclick="SotaApp.startDmWithPub('${u.pubHex}')" title="Написать">${ic('chats', 19)}</button>
                </div>
              </div>
            `).join('') : `<div style="padding:24px;text-align:center;color:var(--muted);font-size:13.5px">Пока нет других участников на реле</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function renderRulesPageHTML() {
    return `
      ${renderTopBar('Правила приложения')}
      <div class="page-scroll">
        <div class="page-container">
          <div class="surface-card">
            <div style="font-size:12.5px;color:var(--muted);margin-bottom:10px">Обновлены ${relTime(state.moderation.rulesUpdatedAt)}</div>
            <div style="white-space:pre-wrap;line-height:1.6;font-size:14.5px">${esc(state.moderation.rules)}</div>
          </div>
        </div>
      </div>
    `;
  }

  // --- 5. TELEGRAM CHAT STAGE ---
  function computeActiveChatSubtitle() {
    const sp = getCurrentSpace();
    const sk = getActiveStreamKey();
    if (!sp) return '';
    const typingLbl = getStreamTypingLabel(sk);
    if (typingLbl) return typingLbl;
    if (sp.type === 'saved') return 'личное облако E2EE · синхронизация устройств';
    if (state.ui.stageView === 'chat' && sp.type === 'dm') {
      const otherPub = (sp.members || []).find(p => p !== state.me.pubHex);
      const otherU = state.users[otherPub];
      const online = otherU && (Date.now() - (otherU.lastSeen || 0)) < 45000;
      return `@${(otherU && otherU.username) || 'user'} · ${online ? 'в сети' : 'зашифрованный чат'}`;
    }
    const onlineCount = Object.values(state.users).filter(u => (Date.now() - (u.lastSeen || 0)) < 45000 || u.pubHex === state.me.pubHex).length;
    return `${Object.keys(state.users).length} участников · ${onlineCount} в сети`;
  }

  function buildVoiceBannerHTML() {
    if (!state.ui.voiceRoomKey) return '';
    return `
      <div class="voice-banner">
        <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:13.5px">
          ${ic('volume', 18)}<span>Голосовой канал активен</span>
        </div>
        <div style="display:flex;gap:6px">
          <button class="btn-pill-gray" style="padding:6px 12px" onclick="SotaApp.toggleMic()">${state.ui.micMuted ? 'Микрофон выкл' : 'Микрофон вкл'}</button>
          <button class="btn-pill-gray" style="padding:6px 12px" onmousedown="SotaApp.pttStart()" onmouseup="SotaApp.pttStop()" ontouchstart="SotaApp.pttStart()" ontouchend="SotaApp.pttStop()">Рация</button>
          <button class="btn-pill-gray" onclick="SotaApp.toggleScreenSharing()">Экран</button><button class="btn-pill-gray" onclick="SotaApp.resumeCallAudio()">Звук</button>
          <button class="btn-pill-red" style="padding:6px 12px" onclick="SotaApp.leaveVoiceRoom()">Выйти</button>
        </div>
      </div>
    `;
  }

  function buildPinBannerHTML(sp) {
    if (!sp || !sp.pinnedText) return '';
    return `
      <div class="pin-banner">
        <span style="color:var(--accent)">${ic('pin', 16)}</span>
        <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(sp.pinnedText)}</span>
      </div>
    `;
  }

  function buildEmptyChatPlaceholderHTML(sp) {
    return `
      <div id="emptyChatCard" style="margin:56px auto;text-align:center;background:var(--bg-card);padding:22px 26px;border-radius:18px;border:1px solid var(--border);max-width:320px;box-shadow:var(--shadow-sm)">
        <div style="color:var(--accent);margin-bottom:8px">${ic(sp.type === 'saved' ? 'bookmark' : 'lock', 28)}</div>
        <div style="font-weight:700;margin-bottom:4px">${sp.type === 'saved' ? 'Ваше личное облако Избранное' : 'Сообщений пока нет'}</div>
        <div style="font-size:13px;color:var(--muted)">${sp.type === 'saved' ? 'Сохраняйте заметки, документы, фото и голосовые — они зашифрованы вашим ключом.' : 'Сквозное шифрование AES-256-GCM активно. Напишите первое сообщение!'}</div>
      </div>
    `;
  }

  function buildComposerMetaHTML() {
    return `
      ${state.ui.fileUploadProgress ? `
        <div style="padding:4px 10px 8px;font-size:12.5px;color:var(--accent);font-weight:600">${esc(state.ui.fileUploadProgress)}</div>
      ` : ''}
      ${state.ui.editingMsg ? `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 10px 8px;font-size:12.5px;color:var(--accent)">
          <span>✏️ Редактирование: ${esc((state.ui.editingMsg.text || '').slice(0, 52))}</span>
          <button onclick="SotaApp.cancelEditOrReply()" style="color:var(--muted)">${ic('close', 16)}</button>
        </div>
      ` : (state.ui.replyTo ? `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:4px 10px 8px;font-size:12.5px;color:var(--accent)">
          <span>В ответ ${esc(state.ui.replyTo.authorName)}: ${esc(getMsgSummaryText(state.ui.replyTo).slice(0, 50))}</span>
          <button onclick="SotaApp.cancelEditOrReply()" style="color:var(--muted)">${ic('close', 16)}</button>
        </div>
      ` : '')}
    `;
  }

  function buildComposerActionHTML(sp) {
    const to = state.moderation.timeouts[state.me.pubHex];
    const timedOut = to && to.untilTs > Date.now() && !isUserOwner(state.me.pubHex) && sp.type !== 'saved';
    if (timedOut) {
      return `
        <div style="text-align:center;padding:8px;font-size:13px;color:var(--amber-fg)">
          Вам выдан временный таймаут (${esc(to.reason || 'ограничение')})
        </div>
      `;
    }
    if (state.ui.recordingVoice) {
      return `
        <div class="composer-row">
          <div class="rec-bar">
            <div style="display:flex;align-items:center;gap:8px">
              <span class="rec-dot"></span>
              <span id="voiceRecTimerLbl">Запись 0:00</span>
            </div>
            <button class="btn-pill-gray" style="padding:5px 12px;font-size:12.5px" onclick="SotaApp.cancelVoiceNoteRecording()">Отмена</button>
          </div>
          <button class="send-btn" onclick="SotaApp.finishVoiceNoteRecording()" title="Отправить голосовое">${ic('send', 19)}</button>
        </div>
      `;
    }
    return `
      <div class="composer-row">
        <div class="composer-pill">
          <button class="icon-btn" style="width:32px;height:32px" onclick="SotaApp.openAttachSheetModal()" title="Вложение / Файл / Опрос">
            ${ic('paperclip', 19)}
          </button>
          <input id="msgInput" type="text" placeholder="Сообщение..."
                 value="${state.ui.editingMsg ? esc(state.ui.editingMsg.text) : esc(state.drafts[getActiveStreamKey()] || '')}"
                 oninput="SotaApp.onComposerInput()"
                 onkeydown="if(event.key==='Enter')SotaApp.sendMessage()"/>
          <button class="icon-btn" style="width:28px;height:32px" onclick="SotaApp.insertSpoiler()" title="Спойлер: скрытый текст">${ic('eyeOff', 17)}</button>
          <button class="icon-btn" style="width:32px;height:32px" onclick="SotaApp.openCreatePollModal()" title="Создать опрос">
            ${ic('poll', 18)}
          </button>
          <button class="icon-btn" style="width:32px;height:32px" onclick="SotaApp.startVoiceNoteRecording()" title="Записать голосовое сообщение">
            ${ic('mic', 19)}
          </button>
        </div>
        <button id="composerSendBtn" class="send-btn" onclick="SotaApp.sendMessage()" title="Отправить">${ic(state.ui.editingMsg ? 'check' : 'send', 19)}</button>
      </div>
    `;
  }

  function computeComposerModeKey(sp) {
    const to = state.moderation.timeouts[state.me.pubHex];
    const timedOut = !!(to && to.untilTs > Date.now() && !isUserOwner(state.me.pubHex) && sp.type !== 'saved');
    return `${timedOut ? 1 : 0}:${state.ui.recordingVoice ? 1 : 0}`;
  }

  function renderChatStageHTML() {
    const sp = getCurrentSpace();
    if (!sp) return `${renderTopBar('Чаты')}<div style="margin:auto;color:var(--muted)">Выберите чат слева</div>`;

    const streamKey = getActiveStreamKey();
    const list = (streamKey && state.messages[streamKey]) || [];
    const typingLbl = getStreamTypingLabel(streamKey);

    let title = sp.title;
    let subtitle = computeActiveChatSubtitle();
    let avHtml;
    if (sp.type === 'saved') {
      avHtml = `<div class="saved-av" style="width:38px;height:38px">${ic('bookmark', 19)}</div>`;
    } else if (state.ui.stageView === 'chat' && sp.type === 'dm') {
      const otherPub = (sp.members || []).find(p => p !== state.me.pubHex);
      const otherU = state.users[otherPub] || { displayName: sp.title, avatarPreset: 'tg_sky', frameId: 'none' };
      title = otherU.displayName || sp.title;
      avHtml = SotaVisuals.renderAvatarHTML(otherU, 38, { isOwner: isUserOwner(otherPub) });
    } else if (state.ui.stageView === 'team') {
      const ch = sp.subgroups.flatMap(g => g.channels).find(c => c.id === state.ui.activeChannelId);
      title = `${sp.title} · #${ch ? ch.title : 'топик'}`;
      avHtml = SotaVisuals.renderAvatarHTML({ displayName: sp.title, avatarPreset: 'tg_amber', frameId: 'sota_gold_hex' }, 38, { hideOnline: true });
    } else {
      avHtml = SotaVisuals.renderAvatarHTML({ displayName: sp.title, avatarPreset: 'tg_blue', frameId: 'none' }, 38, { hideOnline: true });
    }

    const modeKey = computeComposerModeKey(sp);

    return `
      <header class="top-nav-bar">
        <div style="display:flex;align-items:center;gap:10px;min-width:0">
          <button class="icon-btn" onclick="SotaApp.backToList()">${ic('back', 22)}</button>
          <div id="chatHeaderAvatarSlot">${avHtml}</div>
          <div style="min-width:0">
            <div id="chatHeaderTitleEl" onclick="SotaApp.openSpaceMenuModal()" role="button" tabindex="0" onkeydown="if(event.key==='Enter')SotaApp.openSpaceMenuModal()" style="cursor:pointer;font-weight:700;font-size:15.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(title)}<span id="chatHeaderNameSticker">${sp.type === 'dm' ? nameSticker(state.users[(sp.members || []).find(p => p !== state.me.pubHex)]) : ''}</span></div>
            <div id="chatHeaderSubEl" style="font-size:12px;color:${typingLbl ? 'var(--accent)' : 'var(--muted)'};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(subtitle)}</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:2px;flex-shrink:0">
          ${sp.type === 'dm' ? `<button class="icon-btn" style="color:var(--accent)" onclick="SotaApp.startDirectCall()" title="Аудиозвонок E2EE">${ic('phone', 19)}</button>` : ''}
          ${sp.type !== 'saved' ? `<button class="icon-btn" onclick="SotaApp.openInviteCurrentModal()" title="Инвайт / QR">${ic('qr', 19)}</button>` : ''}
          ${sp.type !== 'saved' && sp.type !== 'dm' ? `<button class="icon-btn" onclick="SotaApp.openRolesModal()" title="Роли и права">${ic('shield', 19)}</button>` : ''}
          <button class="icon-btn" onclick="SotaApp.toggleChatSearch()" title="Поиск в переписке (Ctrl+F)">${ic('search', 19)}</button>
          <button class="icon-btn" onclick="SotaApp.openSpaceMenuModal()" title="Управление чатом">${ic('moreVert', 21)}</button>
        </div>
      </header>

      <div id="chatSearchSlot"></div>
      <div id="chatVoiceBannerSlot">${buildVoiceBannerHTML()}</div>
      <div id="chatPinBannerSlot">${buildPinBannerHTML(sp)}</div>

      <div class="chat-canvas">
        <div id="msgsScrollBox" class="msgs-scroll">
          <div id="msgsInnerBox" class="msgs-inner">
            ${list.length ? list.map(m => renderBubbleHTML(sp, streamKey, m, false)).join('') : buildEmptyChatPlaceholderHTML(sp)}
          </div>
        </div>

        <div class="composer-dock">
          <div class="composer-inner">
            <div id="composerMetaSlot">${buildComposerMetaHTML()}</div>
            <div id="composerActionSlot" data-mode="${modeKey}">${buildComposerActionHTML(sp)}</div>
          </div>
        </div>
      </div>
    `;
  }

  function computeMsgRenderSig(streamKey, sp, m) {
    const isRead = sp.type === 'saved' || (state.readReceipts[streamKey] || 0) >= m.ts;
    const isPlaying = activeVoiceMsgId === m.id && activeVoiceAudio && !activeVoiceAudio.paused;
    const badges = (state.moderation.badges && state.moderation.badges[m.authorPub]) || [];
    const authorU = state.users[m.authorPub];
    return [
      m.text || '',
      m.edited ? 1 : 0,
      isRead ? 1 : 0,
      isPlaying ? 1 : 0,
      voicePlaybackRate,
      authorU ? (authorU.displayName + ':' + (authorU.nameStickerId || '') + ':' + authorU.frameId + ':' + authorU.avatarPreset + ':' + (authorU.avatarDataUrl ? authorU.avatarDataUrl.length : 0)) : '',
      badges.join(','),
      state.ui.openReactMsgId === m.id ? 1 : 0,
      JSON.stringify(m.reactions || {}),
      m.poll ? JSON.stringify(m.poll.votes || {}) : ''
    ].join('|');
  }

  function patchActiveChatDOM() {
    const sp = getCurrentSpace();
    const streamKey = getActiveStreamKey();
    const innerBox = document.getElementById('msgsInnerBox');
    const scrollBox = document.getElementById('msgsScrollBox');
    if (!sp || !streamKey || !innerBox || !scrollBox) return;

    // 1. Update header & banners without touching messages or input
    const typingLbl = getStreamTypingLabel(streamKey);
    const subEl = document.getElementById('chatHeaderSubEl');
    if (subEl) {
      const nextSub = computeActiveChatSubtitle();
      if (subEl.textContent !== nextSub) subEl.textContent = nextSub;
      subEl.style.color = typingLbl ? 'var(--accent)' : 'var(--muted)';
    }
    if (sp.type === 'dm') {
      const otherPub = (sp.members || []).find(p => p !== state.me.pubHex);
      const otherU = state.users[otherPub];
      if (otherU) {
        const titleEl = document.getElementById('chatHeaderTitleEl');
        if (titleEl) setHtmlIfChanged(titleEl, esc(otherU.displayName || sp.title) + nameSticker(otherU));
        setHtmlIfChanged(document.getElementById('chatHeaderAvatarSlot'), SotaVisuals.renderAvatarHTML(otherU, 38, { isOwner: isUserOwner(otherPub) }));
      }
    }

    setHtmlIfChanged(document.getElementById('chatVoiceBannerSlot'), buildVoiceBannerHTML());
    setHtmlIfChanged(document.getElementById('chatPinBannerSlot'), buildPinBannerHTML(sp));
    setHtmlIfChanged(document.getElementById('composerMetaSlot'), buildComposerMetaHTML());

    // 2. Only swap composer action row if mode (normal <-> recording <-> timeout) changed!
    const actSlot = document.getElementById('composerActionSlot');
    const modeKey = computeComposerModeKey(sp);
    if (actSlot && actSlot.getAttribute('data-mode') !== modeKey) {
      actSlot.setAttribute('data-mode', modeKey);
      actSlot.innerHTML = buildComposerActionHTML(sp);
    } else {
      const sendBtn = document.getElementById('composerSendBtn');
      if (sendBtn) setHtmlIfChanged(sendBtn, ic(state.ui.editingMsg ? 'check' : 'send', 19));
    }

    // 3. Reconcile messages list surgically by data-mid
    const list = state.messages[streamKey] || [];
    const wasNearBottom = (scrollBox.scrollHeight - scrollBox.scrollTop - scrollBox.clientHeight) < 140;

    if (!list.length) {
      if (!document.getElementById('emptyChatCard')) {
        innerBox.innerHTML = buildEmptyChatPlaceholderHTML(sp);
      }
      return;
    }

    const emptyCard = document.getElementById('emptyChatCard');
    if (emptyCard) emptyCard.remove();

    const validIds = new Set(list.map(m => m.id));
    // Animate out deleted messages
    innerBox.querySelectorAll('.msg-row[data-mid]').forEach(rowEl => {
      const mid = rowEl.getAttribute('data-mid');
      if (!validIds.has(mid) && !rowEl.classList.contains('is-deleting')) {
        rowEl.classList.add('is-deleting');
        setTimeout(() => rowEl.remove(), 210);
      }
    });

    let appendedNew = false;
    for (const m of list) {
      const sig = computeMsgRenderSig(streamKey, sp, m);
      let existing = innerBox.querySelector(`.msg-row[data-mid="${m.id}"]`);
      if (!existing) {
        const wrap = document.createElement('div');
        wrap.innerHTML = renderBubbleHTML(sp, streamKey, m, true).trim();
        const newEl = wrap.firstElementChild;
        if (newEl) {
          newEl._msig = sig;
          newEl.addEventListener('animationend', () => newEl.classList.remove('is-new'), { once: true });
          innerBox.appendChild(newEl);
          appendedNew = true;
        }
      } else if (existing._msig !== sig) {
        existing._msig = sig;
        const wrap = document.createElement('div');
        wrap.innerHTML = renderBubbleHTML(sp, streamKey, m, false).trim();
        const fresh = wrap.firstElementChild;
        if (fresh) {
          // If it's a poll update, smoothly animate width in-place when possible
          const oldOpts = existing.querySelectorAll('.poll-opt');
          const newOpts = fresh.querySelectorAll('.poll-opt');
          if (m.poll && oldOpts.length === newOpts.length && oldOpts.length > 0) {
            const oldSub = existing.querySelector('.poll-sub');
            const newSub = fresh.querySelector('.poll-sub');
            if (oldSub && newSub) oldSub.textContent = newSub.textContent;
            oldOpts.forEach((oBtn, i) => {
              oBtn.className = newOpts[i].className;
              const oFill = oBtn.querySelector('.poll-opt-fill');
              const nFill = newOpts[i].querySelector('.poll-opt-fill');
              if (oFill && nFill) oFill.style.width = nFill.style.width;
              const oLbl = oBtn.querySelector('.poll-opt-lbl');
              const nLbl = newOpts[i].querySelector('.poll-opt-lbl');
              if (oLbl && nLbl) oLbl.textContent = nLbl.textContent;
              const oPct = oBtn.querySelector('.poll-opt-pct');
              const nPct = newOpts[i].querySelector('.poll-opt-pct');
              if (oPct && nPct) oPct.textContent = nPct.textContent;
            });
            const oldFoot = existing.querySelector('.msg-foot');
            const newFoot = fresh.querySelector('.msg-foot');
            if (oldFoot && newFoot) setHtmlIfChanged(oldFoot, newFoot.innerHTML);
          } else {
            existing.innerHTML = fresh.innerHTML;
          }
        }
      }
    }

    if (appendedNew && wasNearBottom) {
      requestAnimationFrame(() => {
        scrollBox.scrollTo({ top: scrollBox.scrollHeight, behavior: state.ui.anim === 'off' ? 'auto' : 'smooth' });
      });
    }
  }

  function renderBubbleHTML(sp, streamKey, m, isNew = false) {
    const isMine = m.authorPub === state.me.pubHex;
    const author = state.users[m.authorPub] || { displayName: m.authorName, username: m.authorUser, avatarPreset: 'tg_sky', frameId: 'none' };
    const timeStr = new Date(m.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    const canDel = isMine || hasPerm(sp, state.me.pubHex, 'deleteMessages');
    const canPin = hasPerm(sp, state.me.pubHex, 'pinMessages');
    const isRead = sp.type === 'saved' || (state.readReceipts[streamKey] || 0) >= m.ts;

    const reacts = Object.entries(m.reactions || {}).filter(([, arr]) => arr.length > 0).map(([emo, arr]) => `
      <button class="react-chip ${arr.includes(state.me.pubHex) ? 'mine' : ''}" onclick="SotaApp.msgAction('${m.id}','react','${emo}')">${emo} ${arr.length}</button>
    `).join('');

    let voiceHtml = '';
    if (m.voice && m.voice.audio) {
      const bars = Array.isArray(m.voice.bars) && m.voice.bars.length ? m.voice.bars : new Array(28).fill(35);
      const isPlaying = activeVoiceMsgId === m.id && activeVoiceAudio && !activeVoiceAudio.paused;
      voiceHtml = `
        <div class="voice-msg-box" id="vbox_${m.id}">
          <button class="voice-play-btn" onclick="SotaApp.togglePlayVoiceNote('${m.id}')">
            ${ic(isPlaying ? 'pause' : 'play', 17)}
          </button>
          <div style="flex:1;min-width:0">
            <div class="voice-bars" onclick="SotaApp.togglePlayVoiceNote('${m.id}')">
              ${bars.map((h, idx) => `<span class="voice-bar" data-bidx="${idx}" style="height:${Math.max(16, Math.min(100, h))}%"></span>`).join('')}
            </div>
            <div style="font-size:11px;color:var(--muted);margin-top:2px" id="vdur_${m.id}">${formatDuration(m.voice.duration)}</div>
          </div>
          <button class="voice-speed-pill" onclick="SotaApp.cycleVoiceSpeed('${m.id}')">${voicePlaybackRate}x</button>
        </div>
      `;
    }

    let fileHtml = '';
    if (m.file) {
      const hasData = !!(memoryFileBlobs[m.id] || m.file.inlineData || m.file.ready);
      fileHtml = `
        <div class="file-card" onclick="SotaApp.downloadFileAttachment('${m.id}')">
          <div class="file-icon-box">${ic('file', 20)}</div>
          <div style="min-width:0;flex:1">
            <div class="file-meta-title">${esc(m.file.name)}</div>
            <div class="file-meta-sub">${formatBytes(m.file.size)} · ${hasData ? 'Сохранить файл' : (m.file.protocol===44?'Получение / нажмите для повтора':'Нужна повторная отправка')}</div>
          </div>
          <span style="color:var(--accent)">${ic('download', 17)}</span>
        </div>
      `;
    }

    let pollHtml = '';
    if (m.poll && Array.isArray(m.poll.opts)) {
      const votes = m.poll.votes || {};
      const totalVotes = Object.keys(votes).length;
      const myChoice = votes[state.me.pubHex];
      pollHtml = `
        <div class="poll-box">
          <div class="poll-q">${esc(m.poll.q)}</div>
          <div class="poll-sub">Анонимный опрос · голосов: ${totalVotes}</div>
          ${m.poll.opts.map((optText, idx) => {
            const cnt = Object.values(votes).filter(v => v === idx).length;
            const pct = totalVotes ? Math.round((cnt * 100) / totalVotes) : 0;
            const isPicked = myChoice === idx;
            return `
              <button class="poll-opt ${isPicked ? 'voted' : ''}" onclick="SotaApp.votePoll('${m.id}', ${idx})">
                <span class="poll-opt-fill" style="width:${pct}%"></span>
                <span class="poll-opt-lbl">${isPicked ? '✓ ' : ''}${esc(optText)}</span>
                <span class="poll-opt-pct">${pct}% (${cnt})</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="msg-row ${isMine ? 'out' : 'in'}${isNew ? ' is-new' : ''}" data-mid="${m.id}">
        ${!isMine ? `<div style="cursor:pointer" onclick="SotaApp.inspectUserModal('${m.authorPub}')">${SotaVisuals.renderAvatarHTML(author, 34, { isOwner: isUserOwner(m.authorPub), hideOnline: true })}</div>` : ''}
        <div class="msg-bubble">
          ${!isMine && sp.type !== 'dm' ? `<div class="msg-author-line" onclick="SotaApp.inspectUserModal('${m.authorPub}')"><span>${esc(author.displayName || m.authorName)}</span>${nameSticker(author,20)}${SotaVisuals.renderBadgesHTML(state.moderation.badges[m.authorPub], true)}</div>` : ''}
          ${m.fwdFrom ? `<div class="fwd-line">${ic('forward', 13)}<span>Переслано от ${esc(m.fwdFrom)}</span></div>` : ''}
          ${m.replyTo ? `<div class="msg-quote"><b>${esc(m.replyTo.author)}</b><div>${esc(m.replyTo.text)}</div></div>` : ''}
          ${voiceHtml}
          ${fileHtml}
          ${pollHtml}
          ${m.text ? `<div class="msg-text">${formatMessageText(m.text)}</div>` : ''}
          ${m.image ? `<img src="${esc(m.image)}" class="msg-photo" alt="Фотография" onclick="SotaApp.openPhotoLightbox('${m.id}')" style="cursor:zoom-in"/>` : ''}
          <div class="msg-foot">
            <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap">
              ${reacts}
              <div class="msg-acts">
                <span class="react-picker-wrap"><button onclick="event.stopPropagation();SotaApp.toggleReactions('${m.id}')" title="Выбрать реакцию">${ic('smile', 13)}</button>${state.ui.openReactMsgId === m.id ? `<span class="react-picker-pop">${QUICK_REACTIONS.map(emo => `<button onclick="event.stopPropagation();SotaApp.chooseReaction('${m.id}','${emo}')">${emo}</button>`).join('')}</span>` : ''}</span>
                <button onclick="SotaApp.startReply('${m.id}')" title="Ответить">${ic('reply', 13)}</button>
                <button onclick="SotaApp.openForwardModal('${m.id}')" title="Переслать">${ic('forward', 13)}</button>
                ${m.text ? `<button onclick="SotaApp.copyMessageText('${m.id}')" title="Скопировать">${ic('copy', 13)}</button>` : ''}
                ${isMine && m.text ? `<button onclick="SotaApp.startEditMessage('${m.id}')" title="Изменить">${ic('edit', 13)}</button>` : ''}
                ${canPin ? `<button onclick="SotaApp.msgAction('${m.id}','pin')" title="Закрепить">${ic('pin', 13)}</button>` : ''}
                ${canDel ? `<button onclick="SotaApp.msgAction('${m.id}','delete')" title="Удалить">${ic('trash', 13)}</button>` : ''}
              </div>
            </div>
            <span class="msg-time">${m.edited ? 'изм. ' : ''}${timeStr}${isMine ? `<span style="color:${isRead ? 'var(--accent)' : 'inherit'};display:inline-flex">${ic(isRead ? 'checks' : 'check', 13)}</span>` : ''}</span>
          </div>
        </div>
      </div>
    `;
  }

  // --- Messaging, Edit, Forward, Typing, Files, Polls & Voice Notes ---
  function onComposerInput() {
    if (!state.me) return;
    persistDraft();
    const sp = getCurrentSpace();
    const streamKey = getActiveStreamKey();
    if (!sp || !streamKey || sp.type === 'saved') return;
    if (Date.now() - lastTypingSentTs > 2500) {
      lastTypingSentTs = Date.now();
      mesh.publish(sp.seed, {
        type: 'TYPING_PING',
        body: { streamKey, userName: state.me.displayName }
      }, { ephemeral: true });
    }
  }

  async function sendMessage(extraPayload = null) {
    if (!state.me) return;
    const sp = getCurrentSpace();
    const streamKey = getActiveStreamKey();
    if (!sp || !streamKey) return;

    const inp = document.getElementById('msgInput');
    const text = inp ? inp.value.trim() : '';

    // Handle message edit submission
    if (state.ui.editingMsg && !extraPayload) {
      if (!text) return;
      const msgId = state.ui.editingMsg.id;
      state.ui.editingMsg = null;
      if (inp) inp.value = state.drafts[streamKey] || '';
      handleIncomingPacket(sp.seed, {
        id: 'local_edit_' + Date.now(),
        type: 'MSG_ACTION',
        senderPub: state.me.pubHex,
        ts: Date.now(),
        body: { streamKey, msgId, action: 'edit', newText: text }
      });
      await mesh.publish(sp.seed, {
        type: 'MSG_ACTION',
        body: { streamKey, msgId, action: 'edit', newText: text }
      });
      return;
    }

    const isMedia = !!(extraPayload && (extraPayload.image || extraPayload.voice || extraPayload.file));
    if (!hasPerm(sp, state.me.pubHex, isMedia ? 'sendMedia' : 'sendMessages')) {
      showToast('Недостаточно прав для отправки в этом канале');
      return;
    }

    // Check active security policies for non-admins in public/group spaces
    const secCheck = checkSenderAllowedBySecurityPolicy(state.me.pubHex, sp, Date.now());
    if (!secCheck.ok) {
      showToast(secCheck.reason);
      return;
    }
    const slowSec = (state.moderation.securityPolicy && state.moderation.securityPolicy.slowmodeSec) || 0;
    if (slowSec > 0 && !amIAdmin() && sp.type !== 'saved' && sp.type !== 'dm') {
      const waitLeft = Math.ceil((lastMyMsgSentTs + slowSec * 1000 - Date.now()) / 1000);
      if (waitLeft > 0) {
        showToast(`Медленный режим: подождите ${waitLeft} сек`);
        return;
      }
    }

    if (!text && !extraPayload) return;
    lastMyMsgSentTs = Date.now();

    const msg = {
      id: 'm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
      authorPub: state.me.pubHex,
      authorName: state.me.displayName,
      authorUser: state.me.username,
      text: extraPayload && typeof extraPayload.overrideText === 'string' ? extraPayload.overrideText : text,
      image: (extraPayload && extraPayload.image) || null,
      voice: (extraPayload && extraPayload.voice) || null,
      file: (extraPayload && extraPayload.file) || null,
      poll: (extraPayload && extraPayload.poll) || null,
      fwdFrom: (extraPayload && extraPayload.fwdFrom) || null,
      replyTo: state.ui.replyTo ? { author: state.ui.replyTo.authorName, text: getMsgSummaryText(state.ui.replyTo) } : null,
      reactions: {},
      ts: Date.now()
    };

    if (inp && (!extraPayload || !extraPayload.keepInput)) { inp.value = ''; delete state.drafts[streamKey]; }
    state.ui.replyTo = null;
    const list = state.messages[streamKey] || (state.messages[streamKey] = []);
    list.push(msg);
    state.myReadUpTo[streamKey] = msg.ts;
    saveLocal();
    renderSidebar();
    renderStage();
    const nextInp = document.getElementById('msgInput');
    if (nextInp) nextInp.focus();

    await mesh.publish(sp.seed, {
      type: 'CHAT_MSG',
      body: { streamKey, msg, senderProfile: publicProfileOf(state.me) }
    });
  }

  function openAttachSheetModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Прикрепить к сообщению</h3>
      <div class="list-group" style="box-shadow:none">
        <label class="list-row clickable" style="cursor:pointer">
          <span class="lr-icon" style="color:var(--accent)">${ic('camera', 20)}</span>
          <div class="lr-body">
            <div class="lr-title">Фотография</div>
            <div class="lr-sub">быстрое превью с E2EE-шифрованием</div>
          </div>
          <input type="file" accept="image/*" style="display:none" onchange="SotaApp.closeModal();SotaApp.sendImageAttachment(event)"/>
        </label>
        <button class="list-row clickable" onclick="SotaApp.closeModal();document.getElementById('anyFileInput').click()">
          <span class="lr-icon" style="color:var(--accent)">${ic('file', 20)}</span>
          <div class="lr-body">
            <div class="lr-title">Файл или документ</div>
            <div class="lr-sub">любой формат, включая ZIP · до 25 МБ · чанками E2EE</div>
          </div>
        </button>
        <button class="list-row clickable" onclick="SotaApp.openCreatePollModal()">
          <span class="lr-icon" style="color:var(--accent)">${ic('poll', 20)}</span>
          <div class="lr-body">
            <div class="lr-title">Опрос / Голосование</div>
            <div class="lr-sub">живая шкала ответов участников чата</div>
          </div>
        </button>
      </div>
      <div style="text-align:right;margin-top:12px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
      </div>
    `);
  }

  function compressAndSendImageFile(file) {
    sendImageAttachment({ target: { files: [file], value: '' } });
  }
  function sendRawFileObject(file) {
    handleSendAnyFile({ target: { files: [file], value: '' } });
  }

  function sendImageAttachment(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) { showToast('Для фото выберите изображение до 15 МБ'); return; }
    const targetStream = getActiveStreamKey();
    const reader = new FileReader();
    reader.onload = () => {
      if (getActiveStreamKey() !== targetStream) { showToast('Отправка фото отменена: открыт другой чат'); return; }
      const img = new Image();
      img.onerror = () => showToast('Не удалось открыть изображение');
      img.onload = () => {
        if (getActiveStreamKey() !== targetStream) return;
        const canvas = document.createElement('canvas');
        const maxDim = 560;
        let w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        sendMessage({ image: canvas.toDataURL('image/jpeg', 0.78) });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    ev.target.value = '';
  }

  // Chunked E2EE Any-File Transfer
  function handleSendAnyFile(ev){return handleSendAnyFile44(ev);}
  function downloadFileAttachment(id){return downloadFileAttachment44(id);}

  // --- Polls ---
  function openCreatePollModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Создать опрос</h3>
      <div class="field">
        <label>Вопрос</label>
        <input id="pollQInp" class="input" placeholder="Например: Во сколько созвон в SOTA?"/>
      </div>
      <div class="field">
        <label>Варианты ответа (минимум 2)</label>
        <div style="display:flex;flex-direction:column;gap:7px">
          <input class="input poll-opt-inp" placeholder="Вариант 1"/>
          <input class="input poll-opt-inp" placeholder="Вариант 2"/>
          <input class="input poll-opt-inp" placeholder="Вариант 3 (необязательно)"/>
          <input class="input poll-opt-inp" placeholder="Вариант 4 (необязательно)"/>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmCreatePoll()">Отправить опрос</button>
      </div>
    `);
  }

  function confirmCreatePoll() {
    const q = document.getElementById('pollQInp')?.value.trim() || '';
    const opts = Array.from(document.querySelectorAll('.poll-opt-inp')).map(el => el.value.trim()).filter(Boolean);
    if (!q || opts.length < 2) {
      alert('Введите вопрос и минимум 2 варианта ответа.');
      return;
    }
    closeModal();
    sendMessage({ overrideText: '', keepInput: true, poll: { q, opts, votes: {} } });
  }

  async function votePoll(msgId, optIdx) {
    const sp = getCurrentSpace();
    const streamKey = getActiveStreamKey();
    if (!sp || !streamKey) return;
    handleIncomingPacket(sp.seed, {
      id: 'local_vote_' + Date.now(),
      type: 'MSG_ACTION',
      senderPub: state.me.pubHex,
      ts: Date.now(),
      body: { streamKey, msgId, action: 'vote_poll', optIdx }
    });
    await mesh.publish(sp.seed, {
      type: 'MSG_ACTION',
      body: { streamKey, msgId, action: 'vote_poll', optIdx }
    });
  }

  // --- Voice Messages (Strictly On-Demand Mic!) ---
  async function startVoiceNoteRecording() {
    if (state.ui.recordingVoice) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:global.SotaMedia.AUDIO_CONSTRAINTS,video:false});
      voiceRecStream = stream;
      voiceRecChunks = [];
      voiceWaveSamples = [];
      voiceRecStartTs = Date.now();

      try {
        const AC = global.AudioContext || global.webkitAudioContext;
        voiceAnalyserCtx = new AC();
        const src = voiceAnalyserCtx.createMediaStreamSource(stream);
        const analyser = voiceAnalyserCtx.createAnalyser();
        analyser.fftSize = 128;
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        voiceAnalyserCtx._sampleFn = () => {
          analyser.getByteFrequencyData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) sum += buf[i];
          const avg = sum / buf.length;
          voiceWaveSamples.push(Math.max(18, Math.min(100, Math.round((avg / 140) * 100))));
        };
      } catch (_) {}

      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
      voiceRecorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 });
      voiceRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) voiceRecChunks.push(e.data); };
      voiceRecorder.start(200);

      state.ui.recordingVoice = true;
      renderStage();

      clearInterval(voiceRecTimer);
      voiceRecTimer = setInterval(() => {
        if (voiceAnalyserCtx && voiceAnalyserCtx._sampleFn) voiceAnalyserCtx._sampleFn();
        const sec = Math.floor((Date.now() - voiceRecStartTs) / 1000);
        const lbl = document.getElementById('voiceRecTimerLbl');
        if (lbl) lbl.textContent = `Запись ${formatDuration(sec)}`;
        if (sec >= 60) finishVoiceNoteRecording();
      }, 220);
    } catch (e) {
      alert('Для записи голосового сообщения нужен доступ к микрофону: ' + e.message);
    }
  }

  function cleanupVoiceRecHardware() {
    clearInterval(voiceRecTimer);
    voiceRecTimer = null;
    if (voiceRecStream) {
      for (const t of voiceRecStream.getTracks()) t.stop();
      voiceRecStream = null;
    }
    if (voiceAnalyserCtx) {
      try { voiceAnalyserCtx.close(); } catch (_) {}
      voiceAnalyserCtx = null;
    }
    state.ui.recordingVoice = false;
  }

  function cancelVoiceNoteRecording() {
    if (voiceRecorder && voiceRecorder.state !== 'inactive') {
      voiceRecorder.onstop = null;
      try { voiceRecorder.stop(); } catch (_) {}
    }
    voiceRecorder = null;
    cleanupVoiceRecHardware();
    renderStage();
  }

  function finishVoiceNoteRecording() {
    if (!voiceRecorder) { cleanupVoiceRecHardware(); renderStage(); return; }
    const duration = Math.max(1, Math.round((Date.now() - voiceRecStartTs) / 1000));
    const rawSamples = voiceWaveSamples.slice();
    voiceRecorder.onstop = () => {
      const blob = new Blob(voiceRecChunks, { type: voiceRecorder?.mimeType || 'audio/webm' });
      voiceRecorder = null;
      cleanupVoiceRecHardware();
      const bars = [];
      for (let i = 0; i < 28; i++) {
        if (!rawSamples.length) bars.push(28 + ((i * 17) % 55));
        else bars.push(rawSamples[Math.floor((i * rawSamples.length) / 28)] || 30);
      }
      const reader = new FileReader();
      reader.onload = () => {
        sendMessage({ overrideText: '', keepInput: true, voice: { audio: reader.result, duration, bars } });
      };
      reader.readAsDataURL(blob);
    };
    try { voiceRecorder.stop(); } catch (_) { cleanupVoiceRecHardware(); renderStage(); }
  }

  function togglePlayVoiceNote(msgId) {
    const sk = getActiveStreamKey();
    const list = (sk && state.messages[sk]) || [];
    const m = list.find(x => x.id === msgId);
    if (!m || !m.voice || !m.voice.audio) return;

    if (activeVoiceMsgId === msgId && activeVoiceAudio) {
      if (activeVoiceAudio.paused) {
        activeVoiceAudio.playbackRate = voicePlaybackRate;
        activeVoiceAudio.play();
      } else {
        activeVoiceAudio.pause();
      }
      renderStage();
      return;
    }

    if (activeVoiceAudio) {
      try { activeVoiceAudio.pause(); } catch (_) {}
    }
    activeVoiceMsgId = msgId;
    activeVoiceAudio = new Audio(m.voice.audio);
    activeVoiceAudio.playbackRate = voicePlaybackRate;
    activeVoiceAudio.ontimeupdate = () => {
      const box = document.getElementById('vbox_' + msgId);
      if (!box || !activeVoiceAudio.duration) return;
      const ratio = activeVoiceAudio.currentTime / activeVoiceAudio.duration;
      box.querySelectorAll('.voice-bar').forEach((el, idx, arr) => {
        el.classList.toggle('played', idx / arr.length <= ratio);
      });
      const dl = document.getElementById('vdur_' + msgId);
      if (dl) dl.textContent = formatDuration(activeVoiceAudio.currentTime);
    };
    activeVoiceAudio.onended = () => {
      activeVoiceMsgId = null;
      renderStage();
    };
    activeVoiceAudio.play().catch(() => {});
    renderStage();
  }

  function cycleVoiceSpeed(msgId) {
    const order = [1, 1.5, 2];
    voicePlaybackRate = order[(order.indexOf(voicePlaybackRate) + 1) % order.length];
    if (activeVoiceAudio) activeVoiceAudio.playbackRate = voicePlaybackRate;
    renderStage();
  }

  // --- Message Edit, Copy, Reply & Forward ---
  async function msgAction(msgId, action, emoji = '') {
    const sp = getCurrentSpace();
    const streamKey = getActiveStreamKey();
    if (!sp || !streamKey) return;
    handleIncomingPacket(sp.seed, {
      id: 'local_' + Math.random(),
      type: 'MSG_ACTION',
      senderPub: state.me.pubHex,
      ts: Date.now(),
      body: { streamKey, msgId, action, emoji }
    });
    await mesh.publish(sp.seed, {
      type: 'MSG_ACTION',
      body: { streamKey, msgId, action, emoji }
    });
  }

  function copyMessageText(msgId) {
    const list = state.messages[getActiveStreamKey()] || [];
    const m = list.find(x => x.id === msgId);
    if (m && m.text) copyTextSafe(m.text, 'Текст скопирован');
  }

  function startEditMessage(msgId) {
    const list = state.messages[getActiveStreamKey()] || [];
    const m = list.find(x => x.id === msgId);
    if (!m || m.authorPub !== state.me.pubHex) return;
    persistDraft();
    state.ui.editingMsg = m;
    state.ui.replyTo = null;
    renderStage();
    const inp = document.getElementById('msgInput');
    if (inp) {
      inp.value = m.text || '';
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }

  function startReply(msgId) {
    const list = state.messages[getActiveStreamKey()] || [];
    const m = list.find(x => x.id === msgId);
    if (!m) return;
    state.ui.replyTo = m;
    state.ui.editingMsg = null;
    renderStage();
    const inp = document.getElementById('msgInput');
    if (inp) inp.focus();
  }

  function cancelEditOrReply() {
    const wasEditing = !!state.ui.editingMsg;
    state.ui.replyTo = null;
    state.ui.editingMsg = null;
    const inp = document.getElementById('msgInput');
    if (wasEditing && inp) inp.value = state.drafts[getActiveStreamKey()] || '';
    renderStage();
  }

  function openForwardModal(msgId) {
    const list = state.messages[getActiveStreamKey()] || [];
    const m = list.find(x => x.id === msgId);
    if (!m) return;
    const chatTargets = Object.values(state.chats);
    showModal(`
      <h3 style="font-size:17px;margin-bottom:10px">Переслать сообщение</h3>
      <div class="list-group" style="max-height:320px;overflow-y:auto;box-shadow:none">
        ${chatTargets.map(c => {
          let label = c.title;
          if (c.type === 'dm') {
            const otherPub = (c.members || []).find(p => p !== state.me.pubHex);
            if (state.users[otherPub]) label = state.users[otherPub].displayName;
          }
          return `
            <button class="list-row clickable" onclick="SotaApp.confirmForwardToChat('${m.id}','${c.id}')">
              <span class="lr-icon" style="color:var(--accent)">${ic(c.type === 'saved' ? 'bookmark' : 'chats', 19)}</span>
              <div class="lr-body"><div class="lr-title">${esc(label)}</div></div>
              <span class="lr-right">${ic('forward', 16)}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div style="text-align:right;margin-top:12px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
      </div>
    `);
  }

  async function confirmForwardToChat(msgId, targetChatId) {
    const srcList = state.messages[getActiveStreamKey()] || [];
    const m = srcList.find(x => x.id === msgId);
    const targetChat = state.chats[targetChatId];
    if (!m || !targetChat) return;
    if(m.file){await forwardFile44(m,targetChat);return;}
    closeModal();
    openChat(targetChatId);
    await sendMessage({
      overrideText: m.text || '',
      keepInput: true,
      image: m.image || null,
      voice: m.voice || null,
      file: m.file || null,
      poll: m.poll ? { q: m.poll.q, opts: [...m.poll.opts], votes: {} } : null,
      fwdFrom: m.fwdFrom || m.authorName || 'SOTA'
    });
    showToast('Сообщение переслано');
  }

  // --- Full-Screen Telegram E2EE Audio Calls + Minimized Top Call Bar ---
  async function computeCallKeyEmojis(pubA, pubB, callId) {
    try {
      const pair = [String(pubA || ''), String(pubB || '')].sort().join(':');
      const digest = await SotaCrypto.sha256Bytes(`sota-call-sas-v4:${pair}:${callId}`);
      return [
        CALL_EMOJIS[digest[0] & 31],
        CALL_EMOJIS[digest[1] & 31],
        CALL_EMOJIS[digest[2] & 31],
        CALL_EMOJIS[digest[3] & 31]
      ].join(' ');
    } catch (_) {
      return '🛡️ 🐝 🚀 💎';
    }
  }

  function startRingtoneBeep(isOutgoing = false) {
    stopRingtoneBeep();
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      ringAudioCtx = new AC();
      const chime = () => {
        if (!ringAudioCtx) return;
        const osc = ringAudioCtx.createOscillator();
        const g = ringAudioCtx.createGain();
        osc.type = 'sine';
        if (isOutgoing) {
          osc.frequency.setValueAtTime(425, ringAudioCtx.currentTime);
          g.gain.setValueAtTime(0.045, ringAudioCtx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.001, ringAudioCtx.currentTime + 0.65);
          osc.connect(g); g.connect(ringAudioCtx.destination);
          osc.start(); osc.stop(ringAudioCtx.currentTime + 0.66);
        } else {
          osc.frequency.setValueAtTime(523.25, ringAudioCtx.currentTime);
          osc.frequency.setValueAtTime(659.25, ringAudioCtx.currentTime + 0.16);
          osc.frequency.setValueAtTime(783.99, ringAudioCtx.currentTime + 0.32);
          g.gain.setValueAtTime(0.075, ringAudioCtx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.001, ringAudioCtx.currentTime + 0.56);
          osc.connect(g); g.connect(ringAudioCtx.destination);
          osc.start(); osc.stop(ringAudioCtx.currentTime + 0.58);
        }
      };
      chime();
      ringAudioCtx._iv = setInterval(chime, isOutgoing ? 2800 : 2100);
    } catch (_) {}
  }

  function stopRingtoneBeep() {
    if (ringAudioCtx) {
      clearInterval(ringAudioCtx._iv);
      try { ringAudioCtx.close(); } catch (_) {}
      ringAudioCtx = null;
    }
  }

  function startCallVoiceMeter(stream) {
    stopCallVoiceMeter();
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      callLevelCtx = new AC();
      const src = callLevelCtx.createMediaStreamSource(stream);
      const an = callLevelCtx.createAnalyser();
      an.fftSize = 64;
      src.connect(an);
      const data = new Uint8Array(an.frequencyBinCount);
      callLevelCtx._iv = setInterval(() => {
        const halo = document.getElementById('callVoiceHaloEl');
        if (!halo || !directCall || directCall.muted) {
          if (halo) halo.style.setProperty('--voice-scale', '1');
          return;
        }
        an.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const sc = (1 + Math.min(0.42, (sum / data.length) / 180)).toFixed(3);
        halo.style.setProperty('--voice-scale', sc);
      }, 95);
    } catch (_) {}
  }

  function stopCallVoiceMeter() {
    if (callLevelCtx) {
      clearInterval(callLevelCtx._iv);
      try { callLevelCtx.close(); } catch (_) {}
      callLevelCtx = null;
    }
  }

  async function publishCallSignalToPeer(peerPub, dmSeed, body) {
    const pkt = { type: 'CALL_SIGNAL', body };
    await Promise.all([
      mesh.publish('sota-inbox:' + peerPub, pkt, { ephemeral: true }),
      dmSeed ? mesh.publish(dmSeed, pkt, { ephemeral: true }) : Promise.resolve()
    ]);
  }

  async function startDirectCall() {
    const sp = getCurrentSpace();
    if (!sp || sp.type !== 'dm') return;
    const peerPub = (sp.members || []).find(p => p !== state.me.pubHex);
    if (peerPub) await startDirectCallWithPub(peerPub);
  }

  async function startDirectCallWithPub(peerPub) {
    if (!state.me || !peerPub || peerPub === state.me.pubHex) return;
    if (directCall) {
      directCall.minimized = false;
      renderDirectCallOverlay();
      return;
    }
    closeModal();
    if(state.ui.voiceRoomKey)leaveVoiceRoom();

    // Ensure DM exists so both chat & call link smoothly
    const pair = [state.me.pubHex, peerPub].sort();
    const dmId = 'dm_' + pair[0].slice(0, 10) + '_' + pair[1].slice(0, 10);
    const dmSeed = 'sota-dm-v3:' + pair.join(':');
    if (!state.chats[dmId]) {
      const u = state.users[peerPub] || { pubHex: peerPub, username: 'peer', displayName: 'Собеседник' };
      state.chats[dmId] = {
        id: dmId, seed: dmSeed, type: 'dm',
        title: u.displayName || u.username,
        ownerPub: state.me.pubHex,
        members: pair, roles: createDefaultRoles(), memberRoles: {}
      };
      await mesh.subscribeSeed(dmSeed);
      saveLocal();
      renderSidebar();
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:global.SotaMedia.AUDIO_CONSTRAINTS,video:false});
      if(directCall){stream.getTracks().forEach(t=>t.stop());return;}
      const callId = 'call_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const voiceSeed = dmSeed + ':call:' + callId;
      const keyEmojis = await computeCallKeyEmojis(state.me.pubHex, peerPub, callId);

      directCall = {
        callId,
        chatId: dmId,
        seed: dmSeed,
        peerPub,
        voiceSeed,
        keyEmojis,
        localStream: stream,
        state: 'outgoing',
        startedAt: 0,
        minimized: false,
        muted: false,
        speakerBoost: true
      };
      await mesh.subscribeSeed(voiceSeed);
      startRingtoneBeep(true);
      startCallVoiceMeter(stream);
      if (global.SotaAndroid && typeof global.SotaAndroid.setVoiceActive === 'function') {
        global.SotaAndroid.setVoiceActive(true, state.users[peerPub]?.displayName || 'Звонок SOTA');
      }
      renderDirectCallOverlay();

      const ringPayload = {
        act: 'ring',
        mediaVersion:44,
        callId,
        voiceSeed,
        chatId: dmId,
        dmSeed,
        callerProfile: publicProfileOf(state.me)
      };
      await publishCallSignalToPeer(peerPub, dmSeed, ringPayload);

      // Re-broadcast ring every 3.5s so relays/reconnects never drop the call setup, auto-timeout at 35s
      directCall._ringLoop = setInterval(() => {
        if (!directCall || directCall.state !== 'outgoing' || directCall.callId !== callId) return;
        publishCallSignalToPeer(peerPub, dmSeed, ringPayload);
      }, 3500);
      directCall._ringTimeout = setTimeout(() => {
        if (directCall && directCall.state === 'outgoing' && directCall.callId === callId) {
          hangupDirectCall();
          showToast('Абонент не отвечает');
        }
      }, 35000);
    } catch (e) {
      alert('Для аудиозвонка нужен доступ к микрофону: ' + e.message);
    }
  }

  async function handleIncomingCallSignal(seed, senderPub, b) {
    if (!state.me || senderPub === state.me.pubHex) return;
    if(b.act!=='ring'&&directCall&&senderPub!==directCall.peerPub)return;
    if (b.callerProfile) {
      const prev = state.users[senderPub];
      state.users[senderPub] = {
        ...b.callerProfile,
        pubHex: senderPub,
        firstSeenAt: (prev && prev.firstSeenAt) || b.callerProfile.createdAt || Date.now(),
        lastSeen: Date.now()
      };
    }
    if (b.act === 'ring') {
      if(b.mediaVersion!==44){showToast('Для звонка обновите SOTA до 4.4 на обоих устройствах');await publishCallSignalToPeer(senderPub,b.dmSeed,{act:'reject',callId:b.callId,reason:'update_required'});return;}
      if (directCall) {
        // Ignore duplicate ring pulses for the same callId
        if (directCall.callId === b.callId) return;
        return;
      }
      const pair = [state.me.pubHex, senderPub].sort();
      const dmId = 'dm_' + pair[0].slice(0, 10) + '_' + pair[1].slice(0, 10);
      const dmSeed = 'sota-dm-v3:' + pair.join(':');
      if(typeof b.callId!=='string'||b.callId.length>120||b.voiceSeed!==dmSeed+':call:'+b.callId)return;
      if(state.ui.voiceRoomKey){await publishCallSignalToPeer(senderPub,dmSeed,{act:'reject',callId:b.callId});return;}
      if (!state.chats[dmId]) {
        const u = state.users[senderPub] || { displayName: 'Собеседник', username: 'user' };
        state.chats[dmId] = {
          id: dmId, seed: dmSeed, type: 'dm',
          title: u.displayName || u.username,
          ownerPub: senderPub, members: pair, roles: createDefaultRoles(), memberRoles: {}
        };
        mesh.subscribeSeed(dmSeed).catch(e=>console.warn(e));
        saveLocal();
        renderSidebar();
      }
      const keyEmojis = '🛡️ 🐝 🚀 💎';
      directCall = {
        callId: b.callId,
        chatId: dmId,
        seed: dmSeed,
        peerPub: senderPub,
        voiceSeed: b.voiceSeed,
        keyEmojis,
        localStream: null,
        state: 'incoming',
        startedAt: 0,
        minimized: false,
        muted: false,
        speakerBoost: true
      };
      const incoming=directCall;incoming.keyEmojis=await computeCallKeyEmojis(state.me.pubHex,senderPub,b.callId);if(directCall!==incoming)return;incoming._ringTimeout=setTimeout(()=>{if(directCall===incoming&&incoming.state==='incoming')endDirectCallCleanup();},45000);
      startRingtoneBeep(false);
      if (global.SotaAndroid && typeof global.SotaAndroid.vibrate === 'function') {
        try { global.SotaAndroid.vibrate(180); } catch (_) {}
      }
      notifyNative('Входящий звонок SOTA', (state.users[senderPub]?.displayName || 'Собеседник') + ' звонит вам по E2EE');
      renderDirectCallOverlay();
    } else if (b.act === 'accept' && directCall && directCall.callId === b.callId && directCall.state === 'outgoing') {
      stopRingtoneBeep();
      clearInterval(directCall._ringLoop);
      clearTimeout(directCall._ringTimeout);
      if(b.mediaVersion!==44){showToast('Собеседнику нужно обновить SOTA до 4.4');hangupDirectCall();return;}
      const call=directCall;call.state='connecting';
      await beginCallMedia44(call,true);
      renderDirectCallOverlay();
    } else if ((b.act === 'reject' || b.act === 'hangup') && directCall && directCall.callId === b.callId) {
      endDirectCallCleanup();
      showToast(b.act === 'reject' ? 'Абонент занят' : 'Звонок завершён');
    }
  }

  async function acceptDirectCall(){const call=directCall;if(!call||call.state!=='incoming')return;call.state='connecting';stopRingtoneBeep();renderDirectCallOverlay();try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:global.SotaMedia.AUDIO_CONSTRAINTS,video:false});
    if(directCall!==call){stream.getTracks().forEach(t=>t.stop());return;}call.localStream=stream;startCallVoiceMeter(stream);
    if(global.SotaAndroid?.setVoiceActive)global.SotaAndroid.setVoiceActive(true,state.users[call.peerPub]?.displayName||'Звонок SOTA');
    await mesh.subscribeSeed(call.voiceSeed);await beginCallMedia44(call,false);
    if(directCall!==call)return;await publishCallSignalToPeer(call.peerPub,call.seed,{act:'accept',callId:call.callId,mediaVersion:44});renderDirectCallOverlay();
  }catch(e){showToast('Не удалось соединить звонок: '+e.message);if(directCall===call)hangupDirectCall();}}

  function startDirectCallTimer() {
    if (!directCall) return;
    clearInterval(directCall._timer);
    directCall._timer = setInterval(() => {
      if (!directCall || !directCall.startedAt) return;
      const dur = formatDuration((Date.now() - directCall.startedAt) / 1000);
      const el = document.getElementById('directCallTimerLbl');
      if (el) el.textContent = `${dur} · HD Opus E2EE`;
      const miniEl = document.getElementById('callMiniTimerLbl');
      if (miniEl) miniEl.textContent = dur;
    }, 1000);
  }

  function toggleDirectCallMute() {
    if (!directCall) return;
    directCall.muted = !directCall.muted;
    if (directCall.localStream) {
      for (const t of directCall.localStream.getAudioTracks()) t.enabled = !directCall.muted;
    }
    renderDirectCallOverlay();
  }

  function toggleDirectCallSpeaker() {
    if (!directCall) return;
    directCall.speakerBoost = !directCall.speakerBoost;
    global.SotaAndroid?.setSpeaker?.(directCall.speakerBoost);
    document.querySelectorAll('#remoteAudioContainer audio').forEach(a => {
      a.volume = directCall.speakerBoost ? 1.0 : 0.45;
    });
    renderDirectCallOverlay();
    showToast(directCall.speakerBoost ? 'Громкая связь включена' : 'Тихий режим динамика');
  }

  function setDirectCallMinimized(min) {
    if (!directCall) return;
    directCall.minimized = !!min;
    renderDirectCallOverlay();
  }

  function openCallChat() {
    if (!directCall) return;
    const chatId = directCall.chatId;
    const peerPub = directCall.peerPub;
    if (directCall.state === 'incoming') {
      hangupDirectCall();
      startDmWithPub(peerPub);
      return;
    }
    directCall.minimized = true;
    renderDirectCallOverlay();
    if (chatId && state.chats[chatId]) openChat(chatId);
    else startDmWithPub(peerPub);
  }

  function explainCallEmojis() {
    if (!directCall) return;
    showToast('Звук и экран защищены стандартным WebRTC DTLS-SRTP. Эмодзи обозначают звонок, но не являются проверкой ключа или личности.');
  }

  async function hangupDirectCall() {
    if (!directCall) return;
    const { peerPub, seed, callId, state: st } = directCall;
    endDirectCallCleanup();
    await publishCallSignalToPeer(peerPub, seed, {
      act: st === 'incoming' ? 'reject' : 'hangup',
      callId
    });
  }

  function endDirectCallCleanup() {
    stopRingtoneBeep();
    stopCallVoiceMeter();
    if (directCall) {
      clearInterval(directCall._timer);
      clearInterval(directCall._ringLoop);
      clearTimeout(directCall._ringTimeout);
      clearTimeout(directCall._connectTimeout);
      stopScreenSharing(false);directCall.media?.close();showRemoteScreen44(directCall.peerPub,null);
      document.querySelectorAll('#remoteAudioContainer audio[id^="aud_call_"]').forEach(a=>{a.pause();a.srcObject=null;a.remove();});
      mesh.unsubscribeSeed(directCall.voiceSeed);
      if (directCall.localStream) {
        for (const t of directCall.localStream.getTracks()) t.stop();
      }
      directCall = null;
    }
    mesh.detachVoiceStream();
    if (global.SotaAndroid && typeof global.SotaAndroid.setVoiceActive === 'function') {
      global.SotaAndroid.setVoiceActive(false, '');
    }
    renderDirectCallOverlay();
  }

  function renderDirectCallOverlay() {
    const fullBox = document.getElementById('directCallOverlay');
    const miniBox = document.getElementById('callMiniBar');
    if (!fullBox || !miniBox) return;

    if (!directCall) {
      fullBox.classList.add('hidden');
      fullBox._cachedHtml = '';
      fullBox.innerHTML = '';
      miniBox.classList.add('hidden');
      miniBox._cachedHtml = '';
      miniBox.innerHTML = '';
      return;
    }

    const peer = state.users[directCall.peerPub] || { displayName: 'Собеседник', username: 'user', avatarPreset: 'tg_sky', frameId: 'tg_azure' };
    const dur = directCall.startedAt ? formatDuration((Date.now() - directCall.startedAt) / 1000) : '0:00';

    // Minimized Dynamic Call Bar mode
    if (directCall.minimized) {
      fullBox.classList.add('hidden');
      miniBox.classList.remove('hidden');
      setHtmlIfChanged(miniBox, `
        <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0" onclick="SotaApp.setDirectCallMinimized(false)">
          ${ic('phone', 17)}
          <span style="font-weight:700;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(peer.displayName)}</span>
          <span id="callMiniTimerLbl" style="font-size:12.5px;opacity:0.92">${directCall.state === 'connected' ? dur : 'вызов...'}</span>
          <span style="font-size:12px;opacity:0.8">${directCall.keyEmojis || ''}</span>
        </div>
        <button class="call-mini-end" onclick="event.stopPropagation();SotaApp.hangupDirectCall()">
          ${ic('phoneOff', 14)}<span>Завершить</span>
        </button>
      `);
      return;
    }

    // Full-Screen Telegram Call Screen mode
    miniBox.classList.add('hidden');
    fullBox.classList.remove('hidden');

    const statusTxt = ['connecting','reconnecting'].includes(directCall.state)?'Соединяем звук…':(directCall.state==='failed'?'Нет медиасоединения — проверьте TURN':directCall.state === 'incoming'
      ? 'Входящий аудиозвонок SOTA...'
      : (directCall.state === 'outgoing' ? 'Вызов абонента · ждём ответа...' : `${dur} · HD Opus E2EE`));

    const isRinging = directCall.state === 'incoming' || directCall.state === 'outgoing';

    setHtmlIfChanged(fullBox, `
      <div class="call-top-row">
        <button class="call-e2ee-pill" onclick="SotaApp.explainCallEmojis()" title="О защите соединения">
          ${ic('lock', 15)}
          <span>E2EE</span>
          <span class="call-e2ee-emojis">${directCall.keyEmojis || '🛡️ 🐝 🚀 💎'}</span>
        </button>
        <button class="call-min-btn" onclick="SotaApp.setDirectCallMinimized(true)" title="Свернуть звонок в чат">
          ${ic('back', 20)}
        </button>
      </div>

      <div class="call-media-tools">
        <button class="btn-pill-gray" onclick="SotaApp.resumeCallAudio()">${directCall.audioBlocked?'Нажмите, чтобы включить звук':'Включить звук'}</button>
        <button class="btn-pill-gray" onclick="SotaApp.toggleScreenSharing()">${screenStream44?'Остановить экран':'Поделиться экраном'}</button>
        <button class="btn-pill-gray" onclick="SotaApp.showCallDiagnostics()">Диагностика</button>
      </div>
      <div class="call-center-stage">
        <div class="call-avatar-rings ${isRinging ? 'pulsing' : ''}">
          <div id="callVoiceHaloEl" class="call-voice-halo"></div>
          ${SotaVisuals.renderAvatarHTML(peer, 118, { isOwner: isUserOwner(directCall.peerPub), hideOnline: true })}
        </div>
        <div class="call-peer-name">${esc(peer.displayName)}</div>
        <div class="call-status-line">
          ${directCall.state === 'connected' ? `
            <span class="call-quality-bars">
              <span style="height:4px"></span><span style="height:7px"></span><span style="height:10px"></span><span style="height:13px"></span>
            </span>
          ` : ''}
          <span id="directCallTimerLbl">${esc(statusTxt)}</span>
        </div>
        <div id="callLatencyLabel" style="font-size:11px;opacity:.75;margin-top:8px">${esc(latencyText441(directCall.lastStats))}</div>
      </div>

      ${directCall.state === 'incoming' ? `
        <div class="call-controls-dock">
          <div class="call-ctrl-item">
            <button class="call-circle-btn hangup" onclick="SotaApp.hangupDirectCall()">${ic('phoneOff', 26)}</button>
            <span class="call-ctrl-lbl">Отклонить</span>
          </div>
          <div class="call-ctrl-item">
            <button class="call-circle-btn" onclick="SotaApp.openCallChat()">${ic('chats', 22)}</button>
            <span class="call-ctrl-lbl">Ответить в чат</span>
          </div>
          <div class="call-ctrl-item">
            <button class="call-circle-btn accept" onclick="SotaApp.acceptDirectCall()">${ic('phone', 26)}</button>
            <span class="call-ctrl-lbl">Принять</span>
          </div>
        </div>
      ` : `
        <div class="call-controls-dock">
          <div class="call-ctrl-item">
            <button class="call-circle-btn ${directCall.speakerBoost ? 'toggled' : ''}" onclick="SotaApp.toggleDirectCallSpeaker()">
              ${ic('volume', 23)}
            </button>
            <span class="call-ctrl-lbl">Громкая</span>
          </div>
          <div class="call-ctrl-item">
            <button class="call-circle-btn ${directCall.muted ? 'toggled' : ''}" onclick="SotaApp.toggleDirectCallMute()">
              ${ic('mic', 23)}
            </button>
            <span class="call-ctrl-lbl">${directCall.muted ? 'Микр. выкл' : 'Микрофон'}</span>
          </div>
          <div class="call-ctrl-item">
            <button class="call-circle-btn" onclick="SotaApp.openCallChat()">
              ${ic('chats', 22)}
            </button>
            <span class="call-ctrl-lbl">В чат</span>
          </div>
          <div class="call-ctrl-item">
            <button class="call-circle-btn hangup" onclick="SotaApp.hangupDirectCall()">
              ${ic('phoneOff', 25)}
            </button>
            <span class="call-ctrl-lbl">Завершить</span>
          </div>
        </div>
      `}
    `);
  }

  // --- Team Voice Rooms ---
  async function joinVoiceChannel(teamId, chan) {
    const team = state.teams[teamId];
    if (!team) return;
    if (!hasPerm(team, state.me.pubHex, 'connectVoice')) {
      showToast('Нет доступа к голосовым каналам');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:global.SotaMedia.AUDIO_CONSTRAINTS,video:false});
      state.ui.micMuted = false;
      if(directCall){stream.getTracks().forEach(t=>t.stop());throw Error('Сначала завершите личный звонок');}
      if(voiceRoom44)leaveVoiceRoom();
      state.ui.voiceRoomKey=`${teamId}:${chan.id}`;mesh.localAudioStream=stream;mesh.activeVoiceSeed=team.seed+':vroom:'+chan.id;
      await mesh.subscribeSeed(mesh.activeVoiceSeed);const voiceSeed=mesh.activeVoiceSeed;
      voiceRoom44=new global.SotaMedia.VoiceRoom({pub:state.me.pubHex,room:state.ui.voiceRoomKey,iceServers:services?await services.ice():global.SotaMedia.DEFAULT_ICE,
       allowed:pub=>hasPerm(team,pub,'connectVoice'),send:p=>mesh.publish(voiceSeed,p,{ephemeral:true}),
       onAudio:(pub,s)=>attachRemoteAudio('room_'+pub,s),onVideo:showRemoteScreen44,onStats:()=>refreshDiagnostics441(),onLeave:pub=>{document.getElementById('aud_room_'+pub)?.remove();showRemoteScreen44(pub,null);},onError:e=>console.warn('Voice room:',e)});
      await voiceRoom44.start(stream);
      if (global.SotaAndroid && typeof global.SotaAndroid.setVoiceActive === 'function') {
        global.SotaAndroid.setVoiceActive(true, chan.title);
      }
      renderStage();
    } catch (e) {
      if(voiceRoom44||mesh.localAudioStream)leaveVoiceRoom();
      alert('Микрофон недоступен: ' + e.message);
    }
  }

  function toggleMic() {
    if (!mesh.localAudioStream) return;
    state.ui.micMuted = !state.ui.micMuted;
    for (const t of mesh.localAudioStream.getAudioTracks()) t.enabled = !state.ui.micMuted;
    renderStage();
  }
  function pttStart() { if (mesh.localAudioStream) for (const t of mesh.localAudioStream.getAudioTracks()) t.enabled = true; }
  function pttStop() { if (mesh.localAudioStream && state.ui.micMuted) for (const t of mesh.localAudioStream.getAudioTracks()) t.enabled = false; }
  function leaveVoiceRoom() {
    const voiceSeed = mesh.activeVoiceSeed;
    stopScreenSharing();voiceRoom44?.close();voiceRoom44=null;
    mesh.detachVoiceStream();
    if (voiceSeed) mesh.unsubscribeSeed(voiceSeed);
    document.querySelectorAll('#remoteAudioContainer audio').forEach(audio => { audio.pause(); audio.srcObject = null; audio.remove(); });
    state.ui.voiceRoomKey = null;
    if (global.SotaAndroid && typeof global.SotaAndroid.setVoiceActive === 'function') global.SotaAndroid.setVoiceActive(false, '');
    renderStage();
  }
  function attachRemoteAudio(remotePub, stream) {
    let el = document.getElementById('aud_' + remotePub);
    if (!el) {
      el = document.createElement('audio');
      el.id = 'aud_' + remotePub;
      el.autoplay = true;
      document.getElementById('remoteAudioContainer').appendChild(el);
    }
    if(el.srcObject!==stream)el.srcObject=stream;el.playbackRate=1;el.autoplay=true;el.muted=false;el.playsInline=true;el.setAttribute('playsinline','');el.volume=directCall?.speakerBoost===false?0.45:1;
    Promise.resolve(el.play()).catch(()=>{if(directCall){directCall.audioBlocked=true;renderDirectCallOverlay();}showToast('Нажмите «Включить звук» в звонке: браузер заблокировал воспроизведение.');});
  }

  // --- Edit Profile Modal (28 Vector Avatar Frames + Photo + Colors) ---
  function validProfileAge(age) {
    return age !== '' && age != null && Number.isInteger(Number(age)) && Number(age) >= 10 && Number(age) <= 120;
  }
  function formatProfileAge(age) {
    const n = Number(age);
    const ending = n % 100 >= 11 && n % 100 <= 14 ? 'лет' : (n % 10 === 1 ? 'год' : (n % 10 >= 2 && n % 10 <= 4 ? 'года' : 'лет'));
    return n + ' ' + ending;
  }

  function openEditProfileModal() {
    if (!state.me) return;
    if (!profileEditDraft) profileEditDraft = { ...state.me };
    const draft = profileEditDraft;
    const u = draft;
    showModal(`
      <form id="profileEditForm" novalidate onsubmit="event.preventDefault();SotaApp.saveEditedProfile()">
      <div class="profile-edit-heading">
        <h3 style="font-size:18px">Изменить профиль</h3>
        <button type="button" class="btn-primary profile-save-btn" onclick="event.preventDefault();SotaApp.saveEditedProfile()">Сохранить</button>
      </div>
      <div class="build-label">SOTA ${APP_VERSION}</div>
      <p style="font-size:12.5px;color:var(--muted);margin:8px 0 14px">Возраст и описание изменятся после нажатия «Сохранить».</p>
      <div style="display:flex;align-items:center;gap:16px;margin-bottom:16px">
        <div>${SotaVisuals.renderAvatarHTML(u, 80, { isOwner: isUserOwner(u.pubHex), hideOnline: true })}</div>
        <div style="flex:1">
          <label class="btn-pill-gray" style="cursor:pointer;margin-bottom:8px">
            ${ic('camera', 16)}<span>Загрузить фото</span>
            <input type="file" accept="image/*" style="display:none" onchange="SotaApp.uploadAvatarFile(event)"/>
          </label>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${SotaVisuals.AVATAR_COLORS.map(c => `
              <button type="button" onclick="SotaApp.pickAvatarColor('${c.id}')" title="${esc(c.name)}"
                      style="width:24px;height:24px;border-radius:50%;background:${c.bg};border:2px solid ${!u.avatarDataUrl && u.avatarPreset === c.id ? 'var(--text)' : 'transparent'}"></button>
            `).join('')}
          </div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px">
        <div class="field"><label for="epName">Имя</label><input id="epName" class="input" value="${esc(u.displayName)}"/></div>
        <div class="field"><label for="epAge">Возраст</label><input id="epAge" class="input" type="number" min="10" max="120" step="1" required inputmode="numeric" value="${validProfileAge(u.age) ? Number(u.age) : 18}"/></div>
      </div>

      <div class="field"><label for="epBio">О себе</label><textarea id="epBio" class="input" rows="3" style="resize:vertical;min-height:76px" placeholder="Расскажите о себе">${esc(u.bio ?? '')}</textarea></div>

      <div id="profileSaveError" role="alert" style="color:var(--red-fg);font-size:13px;margin-bottom:10px"></div>

      <div class="field">
        <label>Стикер рядом с именем</label>
        <div class="status-sticker-picker">
          <button type="button" class="status-sticker-option ${!u.nameStickerId ? 'selected' : ''}" onclick="SotaApp.pickNameSticker('')"><span class="status-empty">—</span><span>Без стикера</span></button>
          ${SotaVisuals.NAME_STICKERS.map(st => `<button type="button" class="status-sticker-option ${u.nameStickerId === st.id ? 'selected' : ''}" onclick="SotaApp.pickNameSticker('${st.id}')">${SotaVisuals.renderNameSticker(st.id,38)}<span>${st.name}</span></button>`).join('')}
        </div>
        <p style="font-size:12px;color:var(--muted);margin-top:6px">Личный статус, не значок администратора или проверки аккаунта.</p>
      </div>
      <div class="field">
        <label>Рамка аватарки (${SotaVisuals.AVATAR_FRAMES.length} вариантов)</label>
        <div class="frames-grid">
          ${SotaVisuals.AVATAR_FRAMES.map(f => `
            <button type="button" class="frame-item ${u.frameId === f.id ? 'selected' : ''}" onclick="SotaApp.pickAvatarFrame('${f.id}')">
              ${SotaVisuals.renderAvatarHTML({ ...u, frameId: f.id }, 50, { hideOnline: true })}
              <span>${esc(f.name)}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button type="button" class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button type="button" class="btn-primary profile-save-btn" onclick="event.preventDefault();SotaApp.saveEditedProfile()">Сохранить</button>
      </div>
      </form>
    `);
    profileEditDraft = draft;
  }

  function syncDraftProfileFields() {
    if (!profileEditDraft) return;
    const n = document.getElementById('epName');
    const a = document.getElementById('epAge');
    const b = document.getElementById('epBio');
    if (n) profileEditDraft.displayName = n.value.trim() || state.me.username;
    if (a) profileEditDraft.age = a.value;
    if (b) profileEditDraft.bio = b.value;
  }

  function pickNameSticker(id) {
    if (!profileEditDraft) return;
    if (id && !SotaVisuals.NAME_STICKERS.some(st => st.id === id)) return;
    syncDraftProfileFields(); profileEditDraft.nameStickerId = id;
    const sc = document.getElementById('modalCard'); const top = sc.scrollTop;
    openEditProfileModal(); sc.scrollTop = top;
  }

  function pickAvatarColor(cid) {
    syncDraftProfileFields();
    profileEditDraft.avatarDataUrl = '';
    profileEditDraft.avatarPreset = cid;
    openEditProfileModal();
  }

  function pickAvatarFrame(fid) {
    syncDraftProfileFields();
    profileEditDraft.frameId = fid;
    openEditProfileModal();
  }

  function uploadAvatarFile(ev) {
    syncDraftProfileFields();
    const f = ev.target.files && ev.target.files[0];
    if (!f || !profileEditDraft) return;
    const editSession = profileEditDraft;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = 180; c.height = 180;
        const s = Math.min(img.width, img.height);
        c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 180, 180);
        if (profileEditDraft !== editSession) return;
        syncDraftProfileFields();
        profileEditDraft.avatarDataUrl = c.toDataURL('image/jpeg', 0.84);
        openEditProfileModal();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(f);
  }

  async function saveEditedProfile() {
    const form = document.getElementById('profileEditForm');
    const errorEl = document.getElementById('profileSaveError');
    const report = (message) => {
      if (errorEl) { errorEl.textContent = message; errorEl.scrollIntoView({ block: 'nearest' }); }
      else showToast(message);
    };
    if (!state.me || !form) { report('Не удалось открыть данные профиля. Закройте окно и откройте его снова.'); return; }
    if (form.dataset.saving === 'true') return;
    if (!profileEditDraft) profileEditDraft = { ...state.me };
    syncDraftProfileFields();
    if (!validProfileAge(profileEditDraft.age)) {
      report('Введите целый возраст от 10 до 120 лет.');
      document.getElementById('epAge').focus(); return;
    }
    form.dataset.saving = 'true';
    const buttons = form.querySelectorAll('.profile-save-btn');
    buttons.forEach(btn => { btn.disabled = true; btn.textContent = 'Сохраняю…'; });
    try {
      const active = document.activeElement; if (active && form.contains(active)) active.blur();
      syncDraftProfileFields();
      const savedDraft = { ...profileEditDraft, age: Number(profileEditDraft.age) };
      for (const key of ['displayName','bio','age','avatarPreset','avatarDataUrl','frameId','nameStickerId']) state.me[key] = savedDraft[key];
      state.profileUpdatedAt = Math.max(Date.now(), (state.profileUpdatedAt || 0) + 1);
      state.users[state.me.pubHex] = { ...publicProfileOf(state.me), firstSeenAt: state.me.createdAt, lastSeen: Date.now() };
      saveLocal();
      // Verify the small record, not the optional large history write.
      const persisted = readStoredJson('sota_critical_v1:' + state.me.username);
      if (!persisted || persisted.profileUpdatedAt !== state.profileUpdatedAt ||
          persisted.me?.age !== savedDraft.age || persisted.me?.bio !== savedDraft.bio ||
          persisted.me?.nameStickerId !== savedDraft.nameStickerId) {
        report('Не удалось подтвердить запись профиля. Проверьте свободное место. Ваш ввод оставлен в этом окне.');
        return;
      }
      closeModal();
      if (state.ui.stageView === 'profile') {
        // Explicit user save: force patch even when Android keeps focus after closing its keyboard.
        const container = document.querySelector('#mainStage .page-container');
        if (container) container._cachedHtml = null;
      }
      renderAll();
      showToast('Профиль сохранён · SOTA ' + APP_VERSION);
      Promise.resolve().then(async () => { await broadcastMyProfile(); await syncAccountVaultToRelay(true); })
        .catch(() => showToast('Профиль записан на устройстве. Реле сейчас недоступны.'));
    } catch (_) {
      report('Ошибка сохранения профиля. Ваш ввод оставлен в окне. Сборка ' + APP_VERSION + '.');
    } finally {
      form.dataset.saving = 'false';
      buttons.forEach(btn => { btn.disabled = false; btn.textContent = 'Сохранить'; });
    }
  }

  // --- Admin Actions ---
  function openBanModal(pubHex) {
    const u = state.users[pubHex];
    if (isUserOwner(pubHex)) return;
    showModal(`
      <h3 style="font-size:17px;margin-bottom:10px">Блокировка ${esc(u ? u.displayName : pubHex.slice(0, 10))}</h3>
      <div class="field">
        <label>Причина блокировки</label>
        <input id="banReasonInp" class="input" placeholder="Нарушение правил приложения"/>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-pill-red" onclick="SotaApp.confirmBan('${pubHex}')">Блокировать</button>
      </div>
    `);
  }

  async function confirmBan(pubHex) {
    if (!amIAdmin() || isUserOwner(pubHex)) return;
    const u = state.users[pubHex];
    const reason = document.getElementById('banReasonInp').value.trim() || 'Нарушение правил SOTA';
    state.moderation.bans[pubHex] = { reason, ts: Date.now() };
    addJournalEntry(`Блокировка @${u ? u.username : pubHex.slice(0, 8)} (${reason})`);
    saveLocal();
    closeModal();
    renderAll();
    await publishModerationState();
    showToast('Аккаунт заблокирован');
  }

  function openTimeoutModal(pubHex) {
    const u = state.users[pubHex];
    if (!u || isUserOwner(pubHex)) return;
    showModal(`
      <h3 style="font-size:17px;margin-bottom:10px">Таймаут для ${esc(u.displayName)}</h3>
      <div class="field">
        <label>Срок ограничения</label>
        <select id="toMinsSel" class="input">
          <option value="5">5 минут</option>
          <option value="30">30 минут</option>
          <option value="60">1 час</option>
          <option value="1440">24 часа</option>
        </select>
      </div>
      <div class="field">
        <label>Причина</label>
        <input id="toReasonInp" class="input" placeholder="Флуд / спам"/>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmTimeout('${pubHex}')">Выдать таймаут</button>
      </div>
    `);
  }

  async function confirmTimeout(pubHex) {
    if (!amIAdmin() || isUserOwner(pubHex)) return;
    const u = state.users[pubHex];
    const mins = parseInt(document.getElementById('toMinsSel').value, 10) || 5;
    const reason = document.getElementById('toReasonInp').value.trim() || 'Таймаут';
    state.moderation.timeouts[pubHex] = { untilTs: Date.now() + mins * 60000, reason };
    addJournalEntry(`Таймаут ${mins} мин для @${u ? u.username : pubHex.slice(0, 8)} (${reason})`);
    saveLocal();
    closeModal();
    renderAll();
    await publishModerationState();
    showToast('Таймаут выдан');
  }

  async function adminClearRestrictions(pubHex) {
    if (!amIAdmin()) return;
    const u = state.users[pubHex];
    delete state.moderation.bans[pubHex];
    delete state.moderation.timeouts[pubHex];
    addJournalEntry(`Сняты ограничения с @${u ? u.username : pubHex.slice(0, 8)}`);
    saveLocal();
    renderAll();
    await publishModerationState();
    showToast('Ограничения сняты');
  }

  function openBadgesModal(pubHex) {
    const u = state.users[pubHex];
    if (!u) return;
    const cur = state.moderation.badges[pubHex] || [];
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Значки: ${esc(u.displayName)}</h3>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
        ${SotaVisuals.ADMIN_BADGES.map(b => `
          <button class="btn-pill-gray" style="justify-content:space-between;background:${cur.includes(b.id) ? b.bg : ''};color:${cur.includes(b.id) ? b.color : ''}"
                  onclick="SotaApp.toggleBadge('${pubHex}','${b.id}')">
            <span>${esc(b.label)}</span>
            <span>${cur.includes(b.id) ? '✓' : '+'}</span>
          </button>
        `).join('')}
      </div>
      <div style="text-align:right;margin-top:14px">
        <button class="btn-primary" onclick="SotaApp.closeModal()">Готово</button>
      </div>
    `);
  }

  async function toggleBadge(pubHex, badgeId) {
    if (!amIAdmin()) return;
    const u = state.users[pubHex];
    const cur = state.moderation.badges[pubHex] || [];
    const idx = cur.indexOf(badgeId);
    if (idx >= 0) cur.splice(idx, 1); else cur.push(badgeId);
    state.moderation.badges[pubHex] = cur;
    addJournalEntry(`Обновлены значки @${u ? u.username : pubHex.slice(0, 8)}`);
    saveLocal();
    renderAll();
    await publishModerationState();
    openBadgesModal(pubHex);
  }

  async function toggleCoAdmin(pubHex) {
    if (!isUserOwner(state.me.pubHex)) return;
    const u = state.users[pubHex];
    state.moderation.coAdmins = state.moderation.coAdmins || {};
    if (state.moderation.coAdmins[pubHex]) {
      delete state.moderation.coAdmins[pubHex];
      addJournalEntry(`Сняты права администратора с @${u ? u.username : pubHex.slice(0, 8)}`);
    } else {
      state.moderation.coAdmins[pubHex] = true;
      addJournalEntry(`Назначен администратор @${u ? u.username : pubHex.slice(0, 8)}`);
    }
    saveLocal();
    renderAll();
    await publishModerationState();
  }

  async function saveAndBroadcastRules() {
    if (!amIAdmin()) return;
    const inp = document.getElementById('adminRulesInp');
    if (!inp) return;
    state.moderation.rules = inp.value.trim();
    state.moderation.rulesUpdatedAt = Date.now();
    addJournalEntry('Обновлены общие правила приложения');
    saveLocal();
    renderAll();
    await publishModerationState();
    showToast('Правила сохранены и отправлены всем узлам');
  }

  // --- Chats, Teams, Roles & Invites + QR ---
  function lookupAndStartDm() {
    const raw = (document.getElementById('contactLookupInp')?.value || '').trim();
    if (!raw) return;
    if (raw.startsWith('SOTA4-USER:') || raw.startsWith('SOTA4-INV:') || raw.startsWith('SOTA3-')) {
      applyInviteCode(raw);
      return;
    }
    const val = raw.toLowerCase().replace(/^@/, '');
    const found = Object.values(state.users).find(u =>
      (u.username || '').toLowerCase() === val ||
      (u.userId || '').toLowerCase() === val ||
      (u.displayName || '').toLowerCase() === val
    );
    if (!found) {
      alert('Пользователь не найден на реле. Проверьте @логин, ID или вставьте его QR-код.');
      return;
    }
    startDmWithPub(found.pubHex);
  }

  async function startDmWithPub(otherPub) {
    if (!otherPub || otherPub === state.me.pubHex) return;
    const u = state.users[otherPub] || { pubHex: otherPub, username: 'peer', displayName: 'Собеседник' };
    const pair = [state.me.pubHex, otherPub].sort();
    const dmId = 'dm_' + pair[0].slice(0, 10) + '_' + pair[1].slice(0, 10);
    const seed = 'sota-dm-v3:' + pair.join(':');
    if (!state.chats[dmId]) {
      const dmObj = {
        id: dmId, seed, type: 'dm',
        title: u.displayName || u.username,
        ownerPub: state.me.pubHex,
        members: pair, roles: createDefaultRoles(), memberRoles: {}
      };
      state.chats[dmId] = dmObj;
      await mesh.subscribeSeed(seed);
      await mesh.publish('sota-inbox:' + otherPub, {
        type: 'DIRECT_INVITE',
        body: { spaceKind: 'chat', spaceData: { ...dmObj, title: state.me.displayName } }
      });
      await syncAccountVaultToRelay(true);
    }
    saveLocal();
    closeModal();
    state.leftSpaces[dmId] = -Date.now();
    saveLocal();
    openChat(dmId);
    syncAccountVaultToRelay(true);
  }

  function openCreateChatModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Новый групповой чат</h3>
      <div class="field"><label>Название чата</label><input id="ncTitle" class="input" placeholder="Например: Проект SOTA"/></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmCreateChat()">Создать</button>
      </div>
    `);
  }

  async function confirmCreateChat() {
    const title = document.getElementById('ncTitle').value.trim() || 'Новая группа';
    const id = 'chat_' + Date.now().toString(36);
    const seed = 'sota-chat-v3:' + id + ':' + Math.random().toString(36).slice(2, 12);
    state.chats[id] = {
      id, seed, type: 'group', title,
      ownerPub: state.me.pubHex, members: [state.me.pubHex],
      roles: createDefaultRoles(), memberRoles: { [state.me.pubHex]: 'admin' }, pinnedText: ''
    };
    await mesh.subscribeSeed(seed);
    saveLocal();
    closeModal();
    openChat(id);
    await syncAccountVaultToRelay(true);
  }

  function openCreateTeamModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Новая Команда</h3>
      <div class="field"><label>Название Команды</label><input id="ntTitle" class="input" placeholder="Например: Разработка"/></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmCreateTeam()">Создать</button>
      </div>
    `);
  }

  async function confirmCreateTeam() {
    const title = document.getElementById('ntTitle').value.trim() || 'Новая Команда';
    const id = 'team_' + Date.now().toString(36);
    const seed = 'sota-team-v3:' + id + ':' + Math.random().toString(36).slice(2, 12);
    const chId = 'ch_' + Date.now().toString(36);
    state.teams[id] = {
      id, seed, title, ownerPub: state.me.pubHex, members: [state.me.pubHex],
      roles: createDefaultRoles(), memberRoles: { [state.me.pubHex]: 'admin' },
      subgroups: [{
        id: 'sg_' + Date.now().toString(36),
        title: 'Основные топики',
        channels: [
          { id: chId, title: 'общий', kind: 'text' },
          { id: 'ch_v_' + Date.now().toString(36), title: 'Голосовой канал', kind: 'voice' }
        ]
      }]
    };
    state.ui.activeChannelId = chId;
    await mesh.subscribeSeed(seed);
    saveLocal();
    closeModal();
    openTeam(id);
    await syncAccountVaultToRelay(true);
  }

  function openAddSubgroupModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Новая подгруппа в Команде</h3>
      <div class="field"><label>Название подгруппы</label><input id="nsgTitle" class="input" placeholder="Например: Отдел дизайна"/></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmAddSubgroup()">Добавить</button>
      </div>
    `);
  }

  async function confirmAddSubgroup() {
    const team = state.teams[state.ui.activeTeamId];
    if (!team) return;
    const title = document.getElementById('nsgTitle').value.trim() || 'Подгруппа';
    team.subgroups.push({
      id: 'sg_' + Date.now().toString(36), title,
      channels: [{ id: 'ch_' + Date.now().toString(36), title: 'топик', kind: 'text' }]
    });
    team.updatedAt = Math.max(Date.now(), (team.updatedAt || 0) + 1);
    saveLocal(); closeModal(); renderAll();
    await mesh.publish(team.seed, { type: 'SPACE_SYNC', body: { spaceKind: 'team', space: team } });
  }

  function openAddChannelModal(sgId) {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:12px">Новый канал</h3>
      <div class="field"><label>Название</label><input id="nchTitle" class="input" placeholder="например: обсуждение"/></div>
      <div class="field">
        <label>Тип канала</label>
        <select id="nchKind" class="input">
          <option value="text">Текстовый топик</option>
          <option value="voice">Голосовой канал (WebRTC)</option>
        </select>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.confirmAddChannel('${sgId}')">Создать</button>
      </div>
    `);
  }

  async function confirmAddChannel(sgId) {
    const team = state.teams[state.ui.activeTeamId];
    if (!team) return;
    const sg = team.subgroups.find(g => g.id === sgId);
    if (!sg) return;
    const title = document.getElementById('nchTitle').value.trim() || 'канал';
    const kind = document.getElementById('nchKind').value;
    const chId = 'ch_' + Date.now().toString(36);
    sg.channels.push({ id: chId, title, kind });
    if (kind === 'text') state.ui.activeChannelId = chId;
    team.updatedAt = Math.max(Date.now(), (team.updatedAt || 0) + 1);
    saveLocal(); closeModal(); renderAll();
    await mesh.publish(team.seed, { type: 'SPACE_SYNC', body: { spaceKind: 'team', space: team } });
  }

  function openRolesModal() {
    const sp = getCurrentSpace();
    if (!sp) return;
    const canEdit = hasPerm(sp, state.me.pubHex, 'manageRoles');
    const roles = sp.roles || (sp.roles = createDefaultRoles());
    const permLabels = [
      ['sendMessages', 'Отправка сообщений'],
      ['sendMedia', 'Отправка медиа и файлов'],
      ['connectVoice', 'Голосовые каналы'],
      ['pinMessages', 'Закрепление сообщений'],
      ['deleteMessages', 'Удаление чужих сообщений'],
      ['inviteUsers', 'Приглашение людей'],
      ['manageRoles', 'Управление ролями']
    ];
    showModal(`
      <h3 style="font-size:17px;margin-bottom:10px">Роли и права: ${esc(sp.title)}</h3>
      ${Object.values(roles).map(r => `
        <div style="background:var(--bg-subtle);padding:12px;border-radius:14px;margin-bottom:8px">
          <div style="font-weight:700;color:${r.color};margin-bottom:6px">${esc(r.name)}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12.5px">
            ${permLabels.map(([pk, pl]) => `
              <label style="display:flex;align-items:center;gap:6px">
                <input type="checkbox" ${r.perms[pk] ? 'checked' : ''} ${canEdit ? '' : 'disabled'}
                       onchange="SotaApp.toggleRolePerm('${r.id}','${pk}',this.checked)"/>
                <span>${pl}</span>
              </label>
            `).join('')}
          </div>
        </div>
      `).join('')}
      <div style="font-weight:600;font-size:13.5px;margin:12px 0 6px">Назначение ролей:</div>
      <div style="display:flex;flex-direction:column;gap:6px">
        ${Object.values(state.users).map(u => {
          const curRole = (sp.memberRoles && sp.memberRoles[u.pubHex]) || 'member';
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg-subtle);padding:7px 12px;border-radius:11px">
              <span style="font-size:13px"><b>${esc(u.displayName)}</b> (@${esc(u.username)})</span>
              <select class="input" style="width:auto;padding:5px 10px" ${canEdit ? '' : 'disabled'} onchange="SotaApp.assignMemberRole('${u.pubHex}',this.value)">
                ${Object.values(roles).map(r => `<option value="${r.id}" ${curRole === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}
              </select>
            </div>
          `;
        }).join('')}
      </div>
      <div style="text-align:right;margin-top:14px"><button class="btn-primary" onclick="SotaApp.closeModal()">Готово</button></div>
    `);
  }

  async function toggleRolePerm(roleId, permKey, val) {
    const sp = getCurrentSpace();
    if (!sp || !hasPerm(sp, state.me.pubHex, 'manageRoles')) return;
    sp.roles[roleId].perms[permKey] = val;
    sp.updatedAt = Math.max(Date.now(), (sp.updatedAt || 0) + 1);
    saveLocal();
    await mesh.publish(sp.seed, { type: 'SPACE_SYNC', body: { spaceKind: state.ui.stageView === 'chat' ? 'chat' : 'team', space: sp } });
  }

  async function assignMemberRole(pubHex, roleId) {
    const sp = getCurrentSpace();
    if (!sp || !hasPerm(sp, state.me.pubHex, 'manageRoles')) return;
    sp.memberRoles = sp.memberRoles || {};
    sp.memberRoles[pubHex] = roleId;
    sp.updatedAt = Math.max(Date.now(), (sp.updatedAt || 0) + 1);
    saveLocal();
    await mesh.publish(sp.seed, { type: 'SPACE_SYNC', body: { spaceKind: state.ui.stageView === 'chat' ? 'chat' : 'team', space: sp } });
  }

  function openInviteCurrentModal() {
    const sp = getCurrentSpace();
    if (!sp || sp.type === 'saved') return;
    const kind = state.ui.stageView === 'chat' ? 'chat' : 'team';
    const compactQrCode = `SOTA4-INV:${kind}:${sp.id}:${sp.seed}:${encodeURIComponent(sp.title.slice(0, 26))}`;
    const fullCode = 'SOTA3-' + btoa(unescape(encodeURIComponent(JSON.stringify({ kind, space: sp }))));
    showModal(`
      <div style="text-align:center">
        <h3 style="font-size:17px;margin-bottom:6px">Пригласить в «${esc(sp.title)}»</h3>
        <p style="font-size:13px;color:var(--muted);margin-bottom:12px">Отсканируйте офлайн QR-код или отправьте инвайт-строку собеседнику:</p>
        ${SotaVisuals.renderQrSVG(compactQrCode, 205)}
        <div class="field" style="margin-top:14px;text-align:left">
          <label>Полный инвайт-код</label>
          <input id="invBox" class="input" readonly value="${esc(fullCode)}" onclick="this.select()"/>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
          <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>
          <button class="btn-primary" onclick="SotaApp.copyInviteBox()">${ic('copy', 16)}<span>Скопировать код</span></button>
        </div>
      </div>
    `);
  }

  function copyInviteBox() {
    const el = document.getElementById('invBox');
    if (el) copyTextSafe(el.value, 'Инвайт-код скопирован');
  }

  function openJoinModal() {
    showModal(`
      <h3 style="font-size:17px;margin-bottom:8px">Войти по инвайт-коду или QR</h3>
      ${state.leftSpaces.chat_sota_lobby > 0 ? `<button class="btn-pill-gray" style="margin-bottom:10px" onclick="SotaApp.rejoinDefault('chat_sota_lobby')">Вернуться в Общий чат SOTA</button>` : ''}
      ${state.leftSpaces.team_sota_hq > 0 ? `<button class="btn-pill-gray" style="margin-bottom:10px" onclick="SotaApp.rejoinDefault('team_sota_hq')">Вернуться в Штаб SOTA</button>` : ''}
      <p style="font-size:13px;color:var(--muted);margin-bottom:12px">Вставьте инвайт-код чата/Команды (<code>SOTA3-...</code> / <code>SOTA4-INV:...</code>) или QR-строку профиля (<code>SOTA4-USER:...</code>):</p>
      <div class="field"><input id="joinCodeInp" class="input" placeholder="SOTA4-... или SOTA3-..."/></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
        <button class="btn-primary" onclick="SotaApp.applyInviteCode(document.getElementById('joinCodeInp').value)">Открыть</button>
      </div>
    `);
  }

  async function applyInviteCode(rawCode) {
    try {
      const clean = String(rawCode || '').trim().replace(/^.*#join=/, '');
      if (clean.startsWith('SOTA4-USER:')) {
        const parts = clean.split(':');
        const pubHex = parts[1];
        const username = decodeURIComponent(parts[2] || 'user');
        const displayName = decodeURIComponent(parts[3] || username);
        if (!state.users[pubHex]) {
          state.users[pubHex] = { pubHex, username, displayName, avatarPreset: 'tg_sky', frameId: 'none', lastSeen: Date.now(), firstSeenAt: Date.now() };
        }
        await startDmWithPub(pubHex);
        return;
      }
      if (clean.startsWith('SOTA4-INV:')) {
        const parts = clean.split(':');
        const kind = parts[1];
        const id = parts[2];
        const seed = parts[3];
        const title = decodeURIComponent(parts.slice(4).join(':') || 'Чат SOTA');
        state.leftSpaces[id] = -Date.now();
        if (kind === 'chat') {
          state.chats[id] = state.chats[id] || { id, seed, type: 'group', title, members: [state.me.pubHex], roles: createDefaultRoles(), memberRoles: {} };
          await mesh.subscribeSeed(seed);
          saveLocal(); closeModal(); openChat(id); syncAccountVaultToRelay(true);
        } else if (kind === 'team') {
          state.teams[id] = state.teams[id] || {
            id, seed, title, members: [state.me.pubHex], roles: createDefaultRoles(), memberRoles: {},
            subgroups: [{ id: 'sg_main', title: 'Топики', channels: [{ id: 'ch_general', title: 'общий', kind: 'text' }] }]
          };
          await mesh.subscribeSeed(seed);
          saveLocal(); closeModal(); openTeam(id); syncAccountVaultToRelay(true);
        }
        return;
      }
      const decStr = decodeURIComponent(clean);
      const b64 = decStr.replace(/^SOTA[13]-/, '');
      const data = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (data.space && data.space.id) state.leftSpaces[data.space.id] = -Date.now();
      if (data.kind === 'chat' && data.space) {
        state.chats[data.space.id] = data.space;
        await mesh.subscribeSeed(data.space.seed);
        saveLocal(); closeModal(); openChat(data.space.id); syncAccountVaultToRelay(true);
      } else if (data.kind === 'team' && data.space) {
        state.teams[data.space.id] = data.space;
        await mesh.subscribeSeed(data.space.seed);
        saveLocal(); closeModal(); openTeam(data.space.id); syncAccountVaultToRelay(true);
      }
    } catch (e) {
      alert('Некорректный код приглашения.');
    }
  }

  function handleUrlInviteHash() {
    if (location.hash && location.hash.startsWith('#join=')) {
      const code = location.hash.slice(6);
      history.replaceState(null, '', location.pathname);
      applyInviteCode(code);
    }
  }

  function inspectUserModal(pubHex) {
    setTimeout(()=>refreshSteam44(pubHex),0);
    const u = state.users[pubHex];
    if (!u) return;
    showModal(`
      <div style="display:flex;flex-direction:column;align-items:center;text-align:center;padding:8px 0">
        ${SotaVisuals.renderAvatarHTML(u, 84, { isOwner: isUserOwner(pubHex), hideOnline: true })}
        <div style="font-size:19px;font-weight:700;margin-top:10px">${esc(u.displayName)} ${nameSticker(u)}</div>
        <div style="font-size:13.5px;color:var(--muted);margin-top:2px">@${esc(u.username)} · ${u.age || 18} лет</div>
        <div style="margin-top:6px">${SotaVisuals.renderBadgesHTML(state.moderation.badges[pubHex], false)}</div>
        ${u.bio ? `<div style="font-size:13.5px;margin-top:8px">${esc(u.bio)}</div>` : ''}
        ${steamCardHTML(pubHex,false)}
        <div style="font-size:12px;color:var(--muted);font-family:monospace;margin-top:10px">${esc(u.userId || '')}</div>
        <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap;justify-content:center">
          ${pubHex !== state.me.pubHex ? `
            <button class="btn-pill-gray" onclick="SotaApp.toggleBlockedPeer('${pubHex}')">${state.blockedPeers[pubHex] ? 'Разблокировать' : 'Заблокировать'}</button>
            <button class="btn-primary" onclick="SotaApp.startDmWithPub('${pubHex}')">${ic('chats', 17)}<span>Написать</span></button>
            <button class="btn-pill-gray" style="color:var(--accent)" onclick="SotaApp.startDirectCallWithPub('${pubHex}')">${ic('phone', 17)}<span>Позвонить</span></button>
          ` : ''}
          <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>
        </div>
      </div>
    `);
  }

  function showModal(html) {
    profileEditDraft = null;
    document.getElementById('modalCard').innerHTML = html;
    document.getElementById('modalMask').classList.add('open');
  }
  function closeModal() { profileEditDraft = null; document.getElementById('modalMask').classList.remove('open'); }

  // --- v4.2: consent, membership and everyday conversation tools ---
  function openAuthRulesModal() {
    showModal(`<h3 style="margin-bottom:12px">Правила мессенджера SOTA</h3>
      <div style="white-space:pre-wrap;line-height:1.65;font-size:14px">${esc(state.moderation.rules)}</div>
      <p style="font-size:12px;color:var(--muted);margin-top:12px">Согласие необходимо только при регистрации. Галочка не установлена заранее.</p>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px;flex-wrap:wrap">
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>
        <button class="btn-primary" onclick="SotaApp.acceptAuthRules()">Принять правила и закрыть</button>
      </div>`);
  }

  function acceptAuthRules() {
    document.getElementById('authAcceptRules').checked = true;
    document.getElementById('rulesConsentRow').classList.remove('shake-err');
    document.getElementById('authError').style.display = 'none';
    closeModal();
  }

  function resetChatTools() {
    state.ui.chatSearchOpen = false;
    state.ui.chatSearchQuery = '';
    state.ui.chatSearchIdx = 0;
    state.ui.openReactMsgId = null;
    state.ui.replyTo = null;
  }

  let draftSaveTimer = null;
  function persistDraft() {
    if (!state.me || state.ui.editingMsg) return;
    if (state.ui.stageView !== 'chat' && state.ui.stageView !== 'team') return;
    const inp = document.getElementById('msgInput');
    const sk = getActiveStreamKey();
    if (!inp || !sk) return;
    if (inp.value) state.drafts[sk] = inp.value;
    else delete state.drafts[sk];
    clearTimeout(draftSaveTimer);
    draftSaveTimer = setTimeout(() => { saveLocal(); renderSidebar(); }, 220);
  }

  function commitPreferences() {
    state.preferencesUpdatedAt = Date.now();
    saveLocal(); renderAll();
    syncAccountVaultToRelay(true).catch(() => showToast('Изменение сохранено на этом устройстве'));
  }

  function openSpaceMenuModal() {
    const sp = getCurrentSpace();
    if (!sp) return;
    const kind = state.ui.stageView === 'team' ? 'team' : 'chat';
    const peer = sp.type === 'dm' ? (sp.members || []).find(p => p !== state.me.pubHex) : null;
    showModal(`<h3 style="margin-bottom:6px">${esc(sp.title)}</h3>
      <p style="color:var(--muted);font-size:13px;margin-bottom:16px">Настройки этого диалога</p>
      <div style="display:grid;gap:8px">
        <button class="btn-pill-gray" onclick="SotaApp.toggleSpacePin()">${ic('pin',18)} ${state.pinnedSpaces[sp.id] ? 'Открепить из начала списка' : 'Закрепить в начале списка'}</button>
        ${sp.type !== 'saved' ? `<button class="btn-pill-gray" onclick="SotaApp.toggleSpaceMute()">${ic(state.mutedSpaces[sp.id] ? 'bell' : 'bellOff',18)} ${state.mutedSpaces[sp.id] ? 'Включить уведомления' : 'Выключить уведомления'}</button>` : ''}
        <button class="btn-pill-gray" onclick="SotaApp.closeModal();SotaApp.toggleChatSearch(true)">${ic('search',18)} Поиск по переписке</button>
        ${peer ? `<button class="btn-pill-gray" onclick="SotaApp.toggleBlockedPeer('${peer}')">${ic('ban',18)} ${state.blockedPeers[peer] ? 'Разблокировать собеседника' : 'Заблокировать собеседника'}</button>` : ''}
        ${sp.type !== 'saved' ? `<button class="btn-pill-red" onclick="SotaApp.confirmLeaveSpace('${kind}','${sp.id}')">${ic('logout',18)} ${sp.type === 'dm' ? 'Удалить диалог у меня' : (kind === 'team' ? 'Покинуть команду' : 'Покинуть чат')}</button>` : ''}
        <button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>
      </div>`);
  }

  function toggleSpacePin() {
    const sp = getCurrentSpace(); if (!sp) return;
    if (state.pinnedSpaces[sp.id]) delete state.pinnedSpaces[sp.id];
    else state.pinnedSpaces[sp.id] = Date.now();
    commitPreferences(); openSpaceMenuModal();
  }
  function toggleSpaceMute() {
    const sp = getCurrentSpace(); if (!sp) return;
    if (state.mutedSpaces[sp.id]) delete state.mutedSpaces[sp.id];
    else state.mutedSpaces[sp.id] = true;
    commitPreferences(); openSpaceMenuModal();
  }
  function toggleBlockedPeer(pub) {
    if (!pub || pub === state.me?.pubHex) return;
    const block = !state.blockedPeers[pub];
    if (block) state.blockedPeers[pub] = true;
    else delete state.blockedPeers[pub];
    commitPreferences();
    closeModal(); showToast(block ? 'Сообщения и звонки этого пользователя заблокированы на вашей стороне' : 'Пользователь разблокирован');
  }

  function confirmLeaveSpace(kind, id) {
    const sp = (kind === 'team' ? state.teams : state.chats)[id];
    if (!sp || sp.type === 'saved') return;
    const dm = sp.type === 'dm';
    showModal(`<h3 style="margin-bottom:12px">${dm ? 'Удалить диалог?' : (kind === 'team' ? 'Покинуть команду?' : 'Покинуть чат?')}</h3>
      <p style="line-height:1.6">${esc(sp.title)}</p>
      <p style="line-height:1.6;color:var(--muted);font-size:13px;margin:10px 0 16px">${dm ? 'Переписка и черновик будут удалены у вас. У собеседника история останется. Вернуться можно через профиль собеседника.' : 'Локальная история и черновики будут удалены, уведомления прекратятся. У других участников чат останется. Для возвращения понадобится приглашение.'}</p>
      ${sp.ownerPub === state.me.pubHex && !dm ? '<p style="font-size:13px;color:var(--amber-fg);margin-bottom:16px">Права владельца перейдут одному из оставшихся участников, если они есть.</p>' : ''}
      <div style="display:flex;justify-content:flex-end;gap:8px"><button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>
      <button class="btn-pill-red" onclick="SotaApp.leaveSpace('${kind}','${id}')">${dm ? 'Удалить у меня' : 'Выйти'}</button></div>`);
  }

  function removeSpaceLocal(id) {
    const sp = state.chats[id] || state.teams[id];
    if (id === SAVED_CHAT_ID) return;
    if (directCall && directCall.chatId === id) hangupDirectCall();
    if (state.ui.voiceRoomKey && state.ui.voiceRoomKey.startsWith(id + ':')) leaveVoiceRoom();
    if (sp) {
      mesh.unsubscribeSeed(sp.seed);
      if (sp.subgroups) for (const sg of sp.subgroups) for (const ch of (sg.channels || [])) if (ch.kind === 'voice') mesh.unsubscribeSeed(sp.seed + ':vroom:' + ch.id);
    }
    delete state.chats[id]; delete state.teams[id];
    delete state.pinnedSpaces[id]; delete state.mutedSpaces[id];
    const belongs = sk => sk === 'chat:' + id || sk.startsWith('team:' + id + ':');
    for (const sk of Object.keys(state.messages)) if (belongs(sk)) {
      for (const m of state.messages[sk]) {
        delete memoryFileBlobs[m.id];
        if (activeVoiceMsgId === m.id && activeVoiceAudio) { activeVoiceAudio.pause(); activeVoiceMsgId = null; }
      }
      delete state.messages[sk];
    }
    for (const store of [state.drafts, state.myReadUpTo, state.readReceipts, typingMap]) {
      for (const sk of Object.keys(store)) if (belongs(sk)) delete store[sk];
    }
    for (const [key, buf] of Object.entries(incomingFileBufs)) if (buf.streamKey && belongs(buf.streamKey)) delete incomingFileBufs[key];
    if (state.ui.viewingTeamTopics === id) state.ui.viewingTeamTopics = null;
    if (state.ui.activeTeamId === id) { state.ui.activeTeamId = null; state.ui.activeChannelId = null; }
    if (state.ui.activeChatId === id || (state.ui.stageView === 'team' && !state.ui.activeTeamId)) {
      state.ui.activeChatId = SAVED_CHAT_ID; state.ui.stageView = 'chat';
      state.ui.editingMsg = null; resetChatTools();
    }
  }

  async function leaveSpace(kind, id) {
    const sp = (kind === 'team' ? state.teams : state.chats)[id];
    if (!sp || sp.type === 'saved') return;
    // Persist the tombstone before network I/O; old retained snapshots cannot re-add this space.
    state.leftSpaces[id] = Date.now();
    const publishExit = sp.type !== 'dm' ? mesh.publish(sp.seed, { type: 'LEAVE_SPACE', body: { spaceId: id, spaceKind: kind } }, { ephemeral: true }).catch(() => {}) : Promise.resolve();
    closeModal(); removeSpaceLocal(id); saveLocal(); renderAll();
    showToast(sp.type === 'dm' ? 'Диалог удалён у вас' : 'Вы вышли из «' + sp.title + '»');
    await publishExit;
    await syncAccountVaultToRelay(true).catch(() => {});
  }

  async function rejoinDefault(id) {
    if (!['chat_sota_lobby', 'team_sota_hq'].includes(id)) return;
    state.leftSpaces[id] = -Date.now();
    ensureDefaultSpaces();
    const sp = state.chats[id] || state.teams[id];
    await mesh.subscribeSeed(sp.seed);
    saveLocal(); closeModal();
    if (state.teams[id]) openTeam(id); else openChat(id);
    await syncAccountVaultToRelay(true);
  }

  function toggleChatSearch(force) {
    const slot = document.getElementById('chatSearchSlot'); if (!slot) return;
    state.ui.chatSearchOpen = typeof force === 'boolean' ? force : !state.ui.chatSearchOpen;
    if (!state.ui.chatSearchOpen) {
      slot.innerHTML = ''; state.ui.chatSearchQuery = '';
      document.querySelectorAll('.search-hit').forEach(el => el.classList.remove('search-hit'));
      return;
    }
    if (!document.getElementById('chatSearchInput')) {
      slot.innerHTML = `<div class="chat-search-bar"><input id="chatSearchInput" placeholder="Поиск по загруженной переписке" aria-label="Поиск в чате" oninput="SotaApp.searchChat(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();SotaApp.stepChatSearch(event.shiftKey?-1:1)}"/><span id="chatSearchCount" style="font-size:12px;white-space:nowrap;color:var(--muted)">0 / 0</span><button class="icon-btn" title="Предыдущее" onclick="SotaApp.stepChatSearch(-1)">↑</button><button class="icon-btn" title="Следующее" onclick="SotaApp.stepChatSearch(1)">↓</button><button class="icon-btn" title="Закрыть поиск" onclick="SotaApp.toggleChatSearch(false)">${ic('close',16)}</button></div>`;
    }
    document.getElementById('chatSearchInput').focus();
  }
  function searchChat(query) {
    state.ui.chatSearchQuery = String(query || '').trim().toLocaleLowerCase('ru');
    state.ui.chatSearchIdx = 0; focusChatSearchHit();
  }
  function getSearchHits() {
    const query = state.ui.chatSearchQuery;
    return !query ? [] : (state.messages[getActiveStreamKey()] || []).filter(m => [m.text, m.file?.name, m.poll?.q, m.authorName].filter(Boolean).join(' ').toLocaleLowerCase('ru').includes(query));
  }
  function stepChatSearch(delta) {
    const hits = getSearchHits();
    if (hits.length) state.ui.chatSearchIdx = (state.ui.chatSearchIdx + delta + hits.length) % hits.length;
    focusChatSearchHit();
  }
  function focusChatSearchHit() {
    const hits = getSearchHits();
    state.ui.chatSearchIdx = Math.min(state.ui.chatSearchIdx, Math.max(0, hits.length - 1));
    const counter = document.getElementById('chatSearchCount');
    if (counter) counter.textContent = (hits.length ? state.ui.chatSearchIdx + 1 : 0) + ' / ' + hits.length;
    document.querySelectorAll('.search-hit').forEach(el => el.classList.remove('search-hit'));
    const hit = hits[state.ui.chatSearchIdx];
    if (!hit) return;
    const row = [...document.querySelectorAll('.msg-row')].find(el => el.dataset.mid === hit.id);
    if (row) { void row.offsetWidth; row.classList.add('search-hit'); row.scrollIntoView({ block: 'center', behavior: state.ui.anim === 'off' ? 'auto' : 'smooth' }); }
  }

  function toggleReactions(id) { state.ui.openReactMsgId = state.ui.openReactMsgId === id ? null : id; renderStage(); }
  function chooseReaction(id, emoji) { state.ui.openReactMsgId = null; msgAction(id, 'react', emoji); renderStage(); }
  function maskSpoilerPreview(text) { return String(text || '').replace(/\|\|[\s\S]+?\|\|/g, 'Скрытый текст'); }
  function formatMessageText(text) {
    return String(text).split(/(\|\|[\s\S]+?\|\|)/g).map(part => part.startsWith('||') && part.endsWith('||') ? `<span class="spoiler-span" tabindex="0" role="button" title="Показать скрытый текст" onclick="this.classList.toggle('revealed')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.classList.toggle('revealed')}">${esc(part.slice(2,-2))}</span>` : esc(part)).join('');
  }
  function insertSpoiler() {
    const inp = document.getElementById('msgInput'); if (!inp) return;
    const start = inp.selectionStart, end = inp.selectionEnd;
    const selected = inp.value.slice(start, end) || 'скрытый текст';
    inp.setRangeText('||' + selected + '||', start, end, 'select');
    inp.focus(); onComposerInput();
  }

  function openPhotoLightbox(id) {
    const msg = (state.messages[getActiveStreamKey()] || []).find(m => m.id === id);
    if (!msg?.image || !/^data:image\/(jpeg|png|webp|gif);base64,/i.test(msg.image)) return;
    const box = document.getElementById('photoLightbox');
    box.dataset.mid = id;
    box.innerHTML = `<div style="display:flex;justify-content:space-between;width:100%;color:white;gap:10px"><span style="padding:8px">Фотография · нажмите для увеличения</span><div style="display:flex;gap:8px"><button class="btn-pill-gray" onclick="SotaApp.downloadPhoto()">${ic('download',18)} Скачать</button><button class="btn-pill-gray" onclick="SotaApp.closePhotoLightbox()">${ic('close',18)} Закрыть</button></div></div><img src="${esc(msg.image)}" alt="Фотография" onclick="this.classList.toggle('zoomed')"/><div></div>`;
    box.classList.remove('hidden');
  }
  function closePhotoLightbox() {
    const box = document.getElementById('photoLightbox'); box.classList.add('hidden'); box.innerHTML = '';
  }
  function downloadPhoto() {
    const box = document.getElementById('photoLightbox'); const img = box.querySelector('img'); if (!img) return;
    const a = document.createElement('a'); a.href = img.src; a.download = 'SOTA-photo-' + box.dataset.mid + '.jpg'; a.click();
  }

  // v4.4 platform integrations; these never alter key derivation or cryptographic primitives.
  const services = global.SotaServices ? new global.SotaServices(() => state.me) : null;
  const attachmentStore = global.SotaFiles ? new global.SotaFiles.Store() : null;
  let voiceRoom44=null, screenStream44=null, nativeCanvas44=null, nativeScreenPending44=false, screenEpoch44=0, remoteScreenPub44=null, steamRefresh44=null;
  const fileTransfer44 = global.SotaFiles ? new global.SotaFiles.Transfer({
    store:attachmentStore,pub:()=>state.me?.pubHex,
    send:(seed,p)=>mesh.publish(seed,p),
    allowed:(seed,sk,pub)=>{const sp=findSpaceByStreamKey(sk);if(!sp||sp.seed!==seed||state.leftSpaces[sp.id]>0||state.blockedPeers[pub])return false;if(state.moderation.timeouts[pub]?.untilTs>Date.now())return false;if(!hasPerm(sp,pub,'sendMedia'))return false;if(sp.type==='saved')return pub===state.me?.pubHex;if(sp.type==='dm'&&!(sp.members||[]).includes(pub))return false;return checkSenderAllowedBySecurityPolicy(pub,sp,Date.now()).ok;},
    progress:label=>{state.ui.fileUploadProgress=label;if(['chat','team'].includes(state.ui.stageView))renderStage();},error:showToast,
    message:(sk,pub,meta,ready)=>{const list=state.messages[sk]||(state.messages[sk]=[]);let m=list.find(x=>x.id===meta.id);if(m&&m.authorPub!==pub)return;if(!m){const u=pub===state.me?.pubHex?state.me:(state.users[pub]||{});m={id:meta.id,authorPub:pub,authorName:u.displayName||'Собеседник',authorUser:u.username||'',text:meta.caption||'',fwdFrom:meta.fwdFrom||null,file:{name:meta.name,size:meta.size,mime:meta.mime,protocol:44,ready:!!ready},reactions:{},ts:meta.ts||Date.now()};deliverIncomingChatMessage(sk,pub,m,null);}else if(ready)m.file.ready=true;saveLocal();renderSidebar();if(sk===getActiveStreamKey())renderStage();}
  }) : null;

  async function handleSendAnyFile44(ev){const file=ev.target?.files?.[0];if(ev.target)ev.target.value='';if(!file||!state.me||!fileTransfer44)return;const sp=getCurrentSpace(),sk=getActiveStreamKey();if(!sp||!sk)return;const policy=checkSenderAllowedBySecurityPolicy(state.me.pubHex,sp,Date.now());if(!policy.ok){showToast(policy.reason);return;}if(!hasPerm(sp,state.me.pubHex,'sendMedia')){showToast('Нет разрешения на отправку файлов');return;}const input=document.getElementById('msgInput'),caption=input?.value.trim()||'';try{await fileTransfer44.upload(file,{seed:sp.seed,streamKey:sk,caption});if(getActiveStreamKey()===sk&&input?.value.trim()===caption){input.value='';delete state.drafts[sk];}showToast('Файл сохранён на устройстве и передан в сеть. Получение зависит от соединения собеседника.');}catch(e){showToast(e.message||'Не удалось отправить файл');}}
  async function downloadFileAttachment44(id){const sk=getActiveStreamKey(),m=(state.messages[sk]||[]).find(x=>x.id===id);if(!m?.file)return;try{
    const saved=attachmentStore?await attachmentStore.get(state.me.pubHex,m.authorPub+':'+id):null;const src=saved?.dataUrl||memoryFileBlobs[id]||m.file.inlineData;
    if(!src){const sp=findSpaceByStreamKey(sk);if(m.file.protocol===44&&sp){await mesh.publish(sp.seed,{type:'FILE44',body:{act:'retry',id,streamKey:sk,target:m.authorPub,missing:Array.from({length:Math.min(256,Math.ceil((m.file.size*4/3+256)/18000))},(_,i)=>i)}});showToast('Запрошены части файла. Отправитель должен быть в сети; нажмите снова после получения.');}else showToast('Старое вложение не сохранилось. Попросите отправить его заново.');return;}
    const base=src.slice(src.indexOf(',')+1),mime=m.file.mime||'application/octet-stream';
    if(global.SotaAndroid?.beginFileSave){const saveId='export_'+Date.now().toString(36);if(!global.SotaAndroid.beginFileSave(saveId,m.file.name,mime,m.file.size))throw Error('Не удалось начать сохранение. Завершите предыдущее сохранение файла.');for(let i=0;i<base.length;i+=48000){if(!global.SotaAndroid.appendFileSave(saveId,base.slice(i,i+48000)))throw Error('Не удалось записать файл');if(i%480000===0)await new Promise(r=>setTimeout(r,0));}if(!global.SotaAndroid.finishFileSave(saveId))throw Error('Размер файла не совпал. Сохранение отменено.');showToast('Выберите папку в системном окне Android');return;}
    const bin=atob(base),bytes=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);const url=URL.createObjectURL(new Blob([bytes],{type:mime})),a=document.createElement('a');a.href=url;a.download=m.file.name||'SOTA-file';a.rel='noopener';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){showToast(e.message||'Не удалось сохранить вложение');}}
  async function forwardFile44(m,target){try{if(!hasPerm(target,state.me.pubHex,'sendMedia'))throw Error('Нет разрешения на отправку файлов');const policy=checkSenderAllowedBySecurityPolicy(state.me.pubHex,target,Date.now());if(!policy.ok)throw Error(policy.reason);const saved=await attachmentStore.get(state.me.pubHex,m.authorPub+':'+m.id),data=saved?.dataUrl||m.file.inlineData||memoryFileBlobs[m.id];if(!data)throw Error('Сначала получите исходное вложение, затем повторите пересылку');const raw=atob(data.slice(data.indexOf(',')+1)),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);const file=new File([bytes],global.SotaFiles.safeName(m.file.name),{type:m.file.mime||'application/octet-stream'});closeModal();openChat(target.id);await fileTransfer44.upload(file,{seed:target.seed,streamKey:'chat:'+target.id,caption:m.text||'',fwdFrom:m.fwdFrom||m.authorName||'SOTA'});showToast('Вложение переслано');}catch(e){showToast(e.message||'Не удалось переслать вложение');}}
  function onNativeFileResult(message){showToast(String(message||'').slice(0,300));}

  async function beginCallMedia44(call,initiator){
    if(directCall!==call)return;const ice=services?await services.ice():global.SotaMedia.DEFAULT_ICE;if(directCall!==call)return;
    call.media=new global.SotaMedia.MediaCall({initiator,polite:state.me.pubHex>call.peerPub,iceServers:ice,
      send:b=>mesh.publish(call.voiceSeed,{type:'CALL_MEDIA44',body:{...b,callId:call.callId,target:call.peerPub}},{ephemeral:true}),
      onAudio:s=>attachRemoteAudio('call_'+call.peerPub,s),onVideo:s=>showRemoteScreen44(call.peerPub,s),
      onStats:s=>onCallStats441(call,s),
      onState:s=>{if(directCall!==call)return;if(s==='connected'){call.state='connected';call.startedAt=call.startedAt||Date.now();clearTimeout(call._connectTimeout);startDirectCallTimer();}else if(s==='failed'){call.state='failed';showToast('Медиа не соединяется. Для разных сетей настройте TURN в «Сеть и реле».');}else if(s==='disconnected')call.state='reconnecting';renderDirectCallOverlay();},
      onError:e=>{console.warn('SOTA media:',e);if(directCall===call)showToast('Ошибка медиасоединения: '+e.message);}});
    await call.media.start(call.localStream);for(const b of(call.pendingMedia||[]))await call.media.receive(b);call.pendingMedia=[];
    call._connectTimeout=setTimeout(()=>{if(directCall===call&&call.state!=='connected'){showToast('Нет медиасоединения. Проверьте сеть и TURN-сервер.');hangupDirectCall();}},30000);
  }
  function resumeCallAudio(){document.querySelectorAll('#remoteAudioContainer audio').forEach(a=>{a.muted=false;Promise.resolve(a.play()).catch(()=>showToast('Браузер блокирует звук. Проверьте разрешения воспроизведения.'));});if(directCall){directCall.audioBlocked=false;renderDirectCallOverlay();}}
  async function toggleScreenSharing(){if(screenStream44||nativeScreenPending44){stopScreenSharing();return;}if(!directCall?.media&&!voiceRoom44){showToast('Сначала соединитесь со звонком или голосовым каналом');return;}try{
    if(global.SotaAndroid?.requestScreenShare){const canvas=document.createElement('canvas');if(typeof canvas.captureStream!=='function')throw Error('Обновите Android System WebView: захват canvas недоступен');nativeScreenPending44=true;global.SotaAndroid.requestScreenShare();return;}
    if(!navigator.mediaDevices?.getDisplayMedia)throw Error('Демонстрация экрана недоступна в этом браузере. На телефоне используйте обновлённый APK SOTA.');
    const stream=await navigator.mediaDevices.getDisplayMedia(global.SotaMedia.SCREEN_CONSTRAINTS);await installScreen44(stream);
  }catch(e){nativeScreenPending44=false;if(screenStream44)stopScreenSharing();showToast(e.name==='NotAllowedError'?'Демонстрация отменена':e.message);}}
  async function installScreen44(stream){if(!directCall?.media&&!voiceRoom44){stream.getTracks().forEach(t=>t.stop());global.SotaAndroid?.stopScreenShare?.();return;}screenStream44=stream;const track=stream.getVideoTracks()[0];track.onended=()=>stopScreenSharing();if(directCall?.media)await directCall.media.setScreen(stream);if(voiceRoom44)await voiceRoom44.setScreen(stream);const local=document.getElementById('localScreenVideo');if(local){local.srcObject=stream;local.play().catch(()=>{});}document.getElementById('screenSharePanel')?.classList.remove('hidden');document.getElementById('localScreenBox')?.classList.remove('hidden');renderDirectCallOverlay();if(state.ui.voiceRoomKey)renderStage();}
  function stopScreenSharing(notify=true){screenEpoch44++;cancelNativeFrame441();nativeScreenPending44=false;if(screenStream44){const s=screenStream44;screenStream44=null;s.getTracks().forEach(t=>{t.onended=null;t.stop();});}if(nativeCanvas44){nativeCanvas44.remove();nativeCanvas44=null;}global.SotaAndroid?.stopScreenShare?.();if(notify&&directCall?.media){directCall.media.setScreen(null).catch(()=>{});mesh.publish(directCall.voiceSeed,{type:'CALL_SCREEN44',body:{callId:directCall.callId,target:directCall.peerPub,active:false}},{ephemeral:true}).catch(()=>{});}if(notify&&voiceRoom44)voiceRoom44.setScreen(null).catch(()=>{});document.getElementById('localScreenBox')?.classList.add('hidden');if(!remoteScreenPub44)document.getElementById('screenSharePanel')?.classList.add('hidden');if(directCall)renderDirectCallOverlay();if(state.ui.voiceRoomKey)renderStage();}
  let nativeDecodeToken441=null;
  const nativeCaptureInfo441={decoded:0,dropped:0,lastFrameAgeMs:null,decodeMs:null};
  function cancelNativeFrame441(){nativeDecodeToken441?.cancel?.();nativeDecodeToken441=null;}
  function onAndroidScreenFrame(jpeg,w,h,sequence,nativeAgeMs=0){
    const ack=()=>{try{if(sequence!=null)global.SotaAndroid?.screenFrameConsumed?.(sequence);}catch(_){}};
    if((!nativeScreenPending44&&!screenStream44)||nativeDecodeToken441||typeof jpeg!=='string'||jpeg.length>2000000||!Number.isInteger(w)||!Number.isInteger(h)||w<2||h<2||w>1280||h>1280||!Number.isFinite(nativeAgeMs)||nativeAgeMs<0||nativeAgeMs>350){nativeCaptureInfo441.dropped++;ack();return false;}
    const at=performance.now(),epoch=screenEpoch44,image=new Image(),token={};nativeDecodeToken441=token;
    let finished=false,timer;
    const done=()=>{if(finished)return;finished=true;clearTimeout(timer);image.onload=image.onerror=null;if(nativeDecodeToken441===token)nativeDecodeToken441=null;ack();};
    token.cancel=()=>{nativeCaptureInfo441.dropped++;done();image.src='';};
    timer=setTimeout(token.cancel,400);
    image.onload=async()=>{try{
      const age=nativeAgeMs+performance.now()-at;nativeCaptureInfo441.lastFrameAgeMs=Math.round(age);nativeCaptureInfo441.decodeMs=Math.round(performance.now()-at);
      if(finished||nativeDecodeToken441!==token||epoch!==screenEpoch44||(!nativeScreenPending44&&!screenStream44)||age>350){nativeCaptureInfo441.dropped++;return;}
      let stream=null;
      if(!nativeCanvas44){nativeCanvas44=document.createElement('canvas');nativeCanvas44.width=w;nativeCanvas44.height=h;nativeCanvas44.style.cssText='position:fixed;left:-2000px;top:0;pointer-events:none';document.body.appendChild(nativeCanvas44);}
      if(nativeCanvas44.width!==w||nativeCanvas44.height!==h){nativeCanvas44.width=w;nativeCanvas44.height=h;}
      nativeCanvas44.getContext('2d').drawImage(image,0,0,w,h);
      if(nativeScreenPending44){stream=nativeCanvas44.captureStream(0);if(!stream.getVideoTracks()[0]?.requestFrame){stream.getTracks().forEach(t=>t.stop());stream=nativeCanvas44.captureStream(8);}nativeScreenPending44=false;await installScreen44(stream);}
      if(!finished&&epoch===screenEpoch44){screenStream44?.getVideoTracks()[0]?.requestFrame?.();nativeCaptureInfo441.decoded++;}
    }catch(e){onAndroidScreenStopped(e.message);}finally{done();}};
    image.onerror=()=>{nativeCaptureInfo441.dropped++;done();};image.src='data:image/jpeg;base64,'+jpeg;return true;
  }
  function latencyText441(s){const fmt=v=>Number.isFinite(v)?Math.round(v)+' мс':'—';return 'Сеть RTT: '+fmt(s?.rttMs)+' · Буфер звука: '+fmt(s?.audio?.[0]?.bufferMs);}
  function onCallStats441(call,s){if(directCall!==call)return;call.lastStats=s;const label=document.getElementById('callLatencyLabel');if(label)label.textContent=latencyText441(s);refreshDiagnostics441();const late=(s.audio||[]).some(x=>x.bufferMs>1000)||(s.video||[]).some(x=>x.bufferMs>1000);call.lateWindows=late?(call.lateWindows||0)+1:0;if(call.lateWindows===3&&Date.now()-(call.lastLateToast||0)>30000){call.lastLateToast=Date.now();showToast('Накапливается задержка медиа. Откройте «Диагностика»: там отдельно видны RTT, буферы и обработка.');}}
  function refreshDiagnostics441(){const pre=document.getElementById('callDiagnostics441');if(!pre)return;let native=null;try{if(global.SotaAndroid?.getScreenCaptureStats)native=JSON.parse(global.SotaAndroid.getScreenCaptureStats());}catch(_){}const calls=[];if(directCall?.lastStats)calls.push(directCall.lastStats);if(voiceRoom44)for(const[p,e]of voiceRoom44.peers)if(e.call.lastStats)calls.push({peer:p.slice(0,10),...e.call.lastStats});pre.textContent=JSON.stringify({units:'milliseconds for *Ms; kbps for *Kbps. These are components, not end-to-end mouth-to-ear latency.',calls,androidCapture:native?{...native,...nativeCaptureInfo441}:null},null,2);}
  function copyCallDiagnostics441(){refreshDiagnostics441();const current=document.getElementById('callDiagnostics441')?.textContent||'';copyTextSafe(JSON.stringify({version:APP_VERSION,current,history:directCall?.media?.history||[]},null,2),'Отчёт задержки скопирован');}
  async function showCallDiagnostics(){if(directCall?.media)directCall.lastStats=await directCall.media.stats();if(voiceRoom44)for(const e of voiceRoom44.peers.values())await e.call.stats();showModal('<h3>Задержка звука и экрана</h3><p style="font-size:12px;color:var(--muted)">Обновление раз в секунду. RTT — путь туда и обратно. bufferMs — среднее ожидание в приёмном буфере за последний интервал, не за весь звонок. decodeMs / encodeMs — обработка кадра. Эти значения не равны полной задержке до динамика.</p><pre id="callDiagnostics441" style="white-space:pre-wrap;font-size:11px;max-height:48vh;overflow:auto"></pre><button class="btn-pill-gray" onclick="SotaApp.copyCallDiagnostics441()">Скопировать отчёт</button><button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>');refreshDiagnostics441();}
  function onAndroidScreenStopped(reason){if(screenStream44||nativeScreenPending44)stopScreenSharing();if(reason)showToast(reason);}
  function showRemoteScreen44(pub,stream){const panel=document.getElementById('screenSharePanel'),box=document.getElementById('remoteScreenBox'),video=document.getElementById('remoteScreenVideo');if(!panel||!box||!video)return;if(!stream){if(remoteScreenPub44!==pub)return;video.srcObject=null;remoteScreenPub44=null;box.classList.add('hidden');if(!screenStream44)panel.classList.add('hidden');return;}remoteScreenPub44=pub;if(video.srcObject!==stream)video.srcObject=stream;video.muted=true;video.play().catch(()=>{});document.getElementById('remoteScreenName').textContent=(state.users[pub]?.displayName||'Собеседник')+' — экран';box.classList.remove('hidden');panel.classList.remove('hidden');}
  function minimizeScreenPanel(){document.getElementById('screenSharePanel')?.classList.toggle('screen-collapsed');}

  function steamCardHTML(pub,own=false){const c=services?.cache.get(pub),p=c?.value,fresh=c&&Date.now()-c.at<90000;let line=c?'Steam не привязан':(services?.config().base?'Проверяем привязку Steam…':'Сервер Steam не настроен');if(p?.linked)line=p.game&&fresh?'Играет в '+p.game.title:(!fresh?'Статус устарел':(p.shareActivity?'Сейчас не играет или данные скрыты Steam':'Игровая активность скрыта'));
    return `<div class="steam-card" data-steam-pub="${esc(pub)}"><div style="font-weight:700">Steam${p?.linked?' · привязан':''}</div><div data-steam-status style="margin-top:5px;color:var(--muted)">${esc(line)}</div>${p?.steamId?`<a href="https://steamcommunity.com/profiles/${esc(p.steamId)}/" target="_blank" rel="noopener noreferrer">${esc(p.name||'Профиль Steam')}</a>`:''}${own?'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn-pill-gray" onclick="SotaApp.openSteamSettings()">Привязка и приватность</button></div>':''}</div>`;
  }
  async function refreshSteam44(pub){if(!services?.config().base||!pub)return;try{await services.presence(pub);document.querySelectorAll('[data-steam-pub]').forEach(el=>{if(el.dataset.steamPub===pub){const html=steamCardHTML(pub,pub===state.me?.pubHex);if(el.dataset.snapshot!==html){const box=document.createElement('div');box.innerHTML=html;box.firstElementChild.dataset.snapshot=html;el.replaceWith(box.firstElementChild);}}});}catch(_){document.querySelectorAll('[data-steam-pub]').forEach(el=>{if(el.dataset.steamPub===pub){const status=el.querySelector('[data-steam-status]');if(status)status.textContent='Steam временно недоступен — статус не подтверждён';}});}}
  function openServicesSettings(){const c=services?.config()||{};showModal(`<h3>Steam и связь между сетями</h3><p style="font-size:13px;color:var(--muted)">Нужен ваш сервер интеграций. Ключ Steam Web API и TURN shared secret хранятся только на сервере, не в APK.</p><div class="field"><label>HTTPS-адрес сервера интеграций</label><input id="svcBase" class="input" value="${esc(c.base||'')}" placeholder="https://sota.example.org"/></div><details><summary>Свой TURN без сервера интеграций</summary><div class="field"><label>turn: / turns: URL</label><input id="svcTurn" class="input" value="${esc(c.turn||'')}"/></div><div class="field"><label>Имя пользователя TURN</label><input id="svcUser" class="input" value="${esc(c.username||'')}"/></div><div class="field"><label>Пароль TURN (только локально)</label><input id="svcPass" class="input" type="password" value="${esc(c.credential||'')}"/></div></details><button class="btn-primary" onclick="SotaApp.saveServicesSettings()">Сохранить</button><button class="btn-pill-gray" onclick="SotaApp.closeModal()">Отмена</button>`);}
  function saveServicesSettings(){try{services.configure({base:document.getElementById('svcBase').value,turn:document.getElementById('svcTurn').value,username:document.getElementById('svcUser').value,credential:document.getElementById('svcPass').value});closeModal();showToast('Настройки сервера сохранены');}catch(e){showToast(e.message);}}
  async function openSteamSettings(){if(!services?.config().base){openServicesSettings();return;}try{const me=await services.private('/v1/steam/me');showModal(`<h3>Привязка Steam</h3><p>Вход откроется только на steamcommunity.com. SOTA не запрашивает пароль Steam. Связь Steam и ID SOTA станет видна в вашем профиле.</p><p>${me.linked?'Привязан SteamID: '+esc(me.steamId):'Аккаунт ещё не привязан'}</p><label style="display:flex;gap:8px;margin:16px 0"><input id="steamShareCheck" type="checkbox" ${me.shareActivity?'checked':''}/>Показывать другим, что я играю и во что</label><p style="font-size:12px;color:var(--muted)">Steam → Приватность → Доступ к игровой информации должен быть открыт. Обновление примерно раз в 30 секунд, не мгновенное.</p>${me.linked?'<button class="btn-primary" onclick="SotaApp.saveSteamVisibility()">Сохранить приватность</button><button class="btn-pill-red" onclick="SotaApp.unlinkSteamAccount()">Отвязать</button>':'<button class="btn-primary" onclick="SotaApp.linkSteamAccount()">Войти через Steam и привязать</button>'}<button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>`);}catch(e){showToast(e.message);}}
  async function linkSteamAccount(){try{const share=!!document.getElementById('steamShareCheck')?.checked,r=await services.private('/v1/steam/link',{shareActivity:share});const u=new URL(r.url);if(u.origin!=='https://steamcommunity.com')throw Error('Некорректный адрес авторизации Steam');showModal('<h3>Вход в Steam</h3><p>Откройте Steam, завершите вход и вернитесь в SOTA.</p><a class="btn-primary" href="'+esc(r.url)+'" '+(global.SotaAndroid?'':'target="_blank"')+' rel="noopener noreferrer">Открыть steamcommunity.com</a><button class="btn-pill-gray" onclick="SotaApp.closeModal()">Закрыть</button>');let tries=0;const timer=setInterval(async()=>{if(++tries>60){clearInterval(timer);return;}try{const m=await services.private('/v1/steam/me');if(m.linked){clearInterval(timer);services.cache.delete(state.me.pubHex);refreshSteam44(state.me.pubHex);showToast('Steam привязан');}}catch(_){}},5000);}catch(e){showToast(e.message);}}
  async function saveSteamVisibility(){try{await services.private('/v1/steam/settings',{shareActivity:!!document.getElementById('steamShareCheck')?.checked});services.cache.clear();closeModal();refreshSteam44(state.me.pubHex);showToast('Приватность Steam сохранена');}catch(e){showToast(e.message);}}
  async function unlinkSteamAccount(){if(!confirm('Отвязать Steam и скрыть игровую активность в SOTA?'))return;try{await services.private('/v1/steam/unlink',{});services.cache.clear();closeModal();refreshSteam44(state.me.pubHex);}catch(e){showToast(e.message);}}

  setInterval(()=>{if(!state.me)return;document.querySelectorAll('[data-steam-pub]').forEach(el=>refreshSteam44(el.dataset.steamPub));},30000);

  global.SotaApp = {
    copyCallDiagnostics441, onNativeFileResult, toggleScreenSharing, stopScreenSharing, onAndroidScreenFrame, onAndroidScreenStopped, minimizeScreenPanel, resumeCallAudio, showCallDiagnostics,
    openServicesSettings, saveServicesSettings, openSteamSettings, linkSteamAccount, saveSteamVisibility, unlinkSteamAccount,
    flushPersistentState, openAuthRulesModal, acceptAuthRules, openSpaceMenuModal, confirmLeaveSpace, leaveSpace, rejoinDefault,
    toggleSpacePin, toggleSpaceMute, toggleBlockedPeer, toggleChatSearch, searchChat, stepChatSearch,
    toggleReactions, chooseReaction, insertSpoiler, openPhotoLightbox, closePhotoLightbox, downloadPhoto,
    switchAuthTab, submitAuth, logout, cycleTheme, toggleAnimations, handleAndroidBack,
    toggleDrawer, toggleFab, selectFolder, openPage, backToList, openChat, openTeam, exitTeamTopics, clickTeamChannel, renderSidebar,
    onComposerInput, sendMessage, openAttachSheetModal, sendImageAttachment, handleSendAnyFile, downloadFileAttachment,
    openCreatePollModal, confirmCreatePoll, votePoll,
    startVoiceNoteRecording, cancelVoiceNoteRecording, finishVoiceNoteRecording, togglePlayVoiceNote, cycleVoiceSpeed,
    msgAction, copyMessageText, startEditMessage, startReply, cancelEditOrReply, openForwardModal, confirmForwardToChat,
    startDirectCall, startDirectCallWithPub, acceptDirectCall, toggleDirectCallMute, toggleDirectCallSpeaker, setDirectCallMinimized, openCallChat, explainCallEmojis, hangupDirectCall,
    toggleMic, pttStart, pttStop, leaveVoiceRoom,
    copyMyId, openMyProfileQrModal, copyMyQrCode,
    pickNameSticker, openEditProfileModal, pickAvatarColor, pickAvatarFrame, uploadAvatarFile, saveEditedProfile,
    syncAccountVaultToRelay, exportBackupFile, triggerImportBackup, handleImportBackupFile,
    reconnectRelaysNow, openAddCustomRelayModal, confirmAddCustomRelay, removeCustomRelayUI,
    openFounderClaimPrompt, claimFounderOwnership,
    setAdminTab, setAdminSearch, toggleSecurityPolicyFlag, setGlobalSlowmode, quickTimeoutUser, adminTimeoutLastHourAccounts, adminPurgeBannedMessages, clearSecurityEvents,
    openBanModal, confirmBan, openTimeoutModal, confirmTimeout, adminClearRestrictions, openBadgesModal, toggleBadge, toggleCoAdmin, saveAndBroadcastRules,
    lookupAndStartDm, startDmWithPub, openCreateChatModal, confirmCreateChat, openCreateTeamModal, confirmCreateTeam,
    openAddSubgroupModal, confirmAddSubgroup, openAddChannelModal, confirmAddChannel,
    openRolesModal, toggleRolePerm, assignMemberRole,
    openInviteCurrentModal, copyInviteBox, openJoinModal, applyInviteCode, inspectUserModal, closeModal
  };

  function flushPersistentState() {
    persistDraft();
    clearTimeout(draftSaveTimer);
    return saveLocal();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPersistentState();
  });
  window.addEventListener('pagehide', flushPersistentState);
  window.addEventListener('beforeunload', flushPersistentState);
  window.addEventListener('DOMContentLoaded', init);
})(window);
