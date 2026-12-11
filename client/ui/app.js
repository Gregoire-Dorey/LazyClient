let config = {};
let selectedId = null;
let instances = [];
let launching = false;
let activeTab = 'mods';
let detail = null;
/** @type {Record<string, { online: boolean, latencyMs?: number, checking?: boolean }>} */
let serverStatusById = {};
let serverPingTimer = null;
/** @type {any} */
let friendsSnapshot = null;
let friendsTimer = null;
let chatFriendUuid = null;
let chatPollTimer = null;
let myUuid = null;
/** @type {any} */
let pendingUpdate = null;
let updatingLauncher = false;
let activeView = 'play';
let defaultBackground = '';
/** @type {any[]} */
let newsPosts = [];

const LOADER_LABELS = {
  vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt',
};

const CHAT_READ_KEY = 'lazycity-chat-read';

function loadChatRead() {
  try {
    return JSON.parse(localStorage.getItem(CHAT_READ_KEY) || '{}');
  } catch {
    return {};
  }
}

function markChatRead(uuid, iso) {
  const map = loadChatRead();
  map[uuid] = iso || new Date().toISOString();
  localStorage.setItem(CHAT_READ_KEY, JSON.stringify(map));
}

function friendHasUnread(friend) {
  if (!friend?.lastMessageAt) return false;
  if (chatFriendUuid === friend.uuid) return false;
  const seen = loadChatRead()[friend.uuid];
  return !seen || friend.lastMessageAt > seen;
}

function unreadMessageCount() {
  return (friendsSnapshot?.friends || []).filter(friendHasUnread).length;
}

function applyLiveBanner() {
  const el = document.getElementById('liveBanner');
  if (!el) return;
  const text = (config.banner?.text || '').trim();
  if (config.banner?.enabled && text) {
    el.textContent = text;
    el.classList.remove('hidden');
  } else {
    el.textContent = '';
    el.classList.add('hidden');
  }
}

function setLaunchProgress(info) {
  const wrap = document.getElementById('launchProgress');
  const label = document.getElementById('launchProgressLabel');
  const bar = document.getElementById('launchProgressBar');
  if (!wrap || !label || !bar) return;
  wrap.classList.remove('hidden', 'error');
  if (info.step === 'error') wrap.classList.add('error');
  label.textContent = info.label || '';
  bar.style.width = `${Math.max(0, Math.min(100, info.percent || 0))}%`;
  if (info.step === 'done') {
    setTimeout(hideLaunchProgress, 1200);
  }
}

function hideLaunchProgress() {
  document.getElementById('launchProgress')?.classList.add('hidden');
}

const PRESENCE_LABELS = {
  offline: 'Hors ligne',
  launcher: 'En ligne',
  in_game: 'En jeu',
};

async function init() {
  config = await window.launcher.getLauncherConfig();

  document.documentElement.style.setProperty('--accent', config.branding?.accentColor || '#22c55e');
  document.documentElement.style.setProperty('--accent-hover', config.branding?.accentHover || '#4ade80');
  document.title = config.name || 'Launcher';

  defaultBackground = config.branding?.background || '';
  applyBackground(defaultBackground, true);

  document.getElementById('loginLogo').src = config.branding?.logo || '';
  document.getElementById('loginTitle').textContent = config.name || 'Launcher';
  document.getElementById('loginTagline').textContent = config.tagline || '';
  document.getElementById('headerLogo').src = config.branding?.logo || '';
  document.getElementById('headerTitle').textContent = config.name || 'Launcher';
  document.getElementById('headerTagline').textContent = config.tagline || '';
  applyLiveBanner();
  renderHeaderLinks();

  document.getElementById('loginBtn').addEventListener('click', microsoftLogin);
  document.getElementById('logoutBtn').addEventListener('click', logout);
  document.getElementById('launchBtn').addEventListener('click', launchGame);
  document.getElementById('syncBtn').addEventListener('click', syncSelected);
  document.getElementById('friendAddForm').addEventListener('submit', onAddFriend);
  document.getElementById('friendsChatBack').addEventListener('click', closeFriendsChat);
  document.getElementById('friendsChatForm').addEventListener('submit', onSendChat);
  document.getElementById('friendsInviteBtn').addEventListener('click', onInviteFriend);
  document.getElementById('friendsRemoveBtn').addEventListener('click', onRemoveFriend);
  document.getElementById('updateLaterBtn').addEventListener('click', dismissUpdate);
  document.getElementById('updateInstallBtn').addEventListener('click', installUpdate);

  document.getElementById('mainNav').addEventListener('click', (e) => {
    const btn = e.target.closest('.nav-tab');
    if (!btn) return;
    setMainView(btn.dataset.view);
  });
  window.launcher.onUpdateProgress(info => {
    const el = document.getElementById('updateProgress');
    el.classList.remove('hidden');
    if (info.phase === 'install') el.textContent = 'Installation…';
    else el.textContent = `${info.percent || 0}%`;
  });

  document.getElementById('detailTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    activeTab = btn.dataset.tab;
    document.querySelectorAll('#detailTabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === activeTab));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== `tab-${activeTab}`));
  });

  window.launcher.onLaunchLog(log => {
    const el = document.getElementById('log');
    el.classList.add('open');
    el.textContent += log;
    el.scrollTop = el.scrollHeight;
  });

  window.launcher.onLaunchProgress(info => {
    setLaunchProgress(info);
  });

  window.launcher.onLaunchExit(code => {
    launching = false;
    document.getElementById('launchBtn').disabled = !selectedId;
    hideLaunchProgress();
    setStatus(`Jeu fermé (code ${code})`);
  });

  const session = await window.launcher.getAuth();
  if (session) {
    showMain(session);
  } else {
    document.getElementById('loginScreen').classList.remove('hidden');
  }

  checkForUpdate();
}

async function checkForUpdate() {
  try {
    const result = await window.launcher.checkLauncherUpdate();
    if (!result?.success || !result.data) return;
    pendingUpdate = result.data;
    const banner = document.getElementById('updateBanner');
    document.getElementById('updateTitle').textContent =
      `Mise à jour ${result.data.version} disponible`;
    document.getElementById('updateNotes').textContent =
      result.data.notes || `Vous avez la ${result.data.currentVersion}`;
    banner.classList.remove('hidden');
  } catch {
    /* ignore */
  }
}

function dismissUpdate() {
  document.getElementById('updateBanner').classList.add('hidden');
}

async function installUpdate() {
  if (!pendingUpdate || updatingLauncher) return;
  updatingLauncher = true;
  const btn = document.getElementById('updateInstallBtn');
  const later = document.getElementById('updateLaterBtn');
  btn.disabled = true;
  later.disabled = true;
  btn.textContent = 'Téléchargement…';
  document.getElementById('updateProgress').classList.remove('hidden');

  const result = await window.launcher.installLauncherUpdate(pendingUpdate);
  if (!result?.success) {
    updatingLauncher = false;
    btn.disabled = false;
    later.disabled = false;
    btn.textContent = 'Mettre à jour';
    setStatus(result?.error || 'Échec de la mise à jour');
  }
}

function showMain(session) {
  document.getElementById('loginScreen').classList.add('hidden');
  document.getElementById('mainScreen').classList.remove('hidden');
  document.getElementById('userName').textContent = session.username;
  document.getElementById('userSkin').src = session.skinUrl || '';
  document.getElementById('userSkin').onerror = function () {
    this.src = `https://mc-heads.net/avatar/${encodeURIComponent(session.username)}/128`;
  };
  myUuid = (session.uuid || '').replace(/-/g, '').toLowerCase();
  loadInstances();
  loadNews();
  startFriendsLoop();
}

function renderHeaderLinks() {
  const el = document.getElementById('headerLinks');
  if (!el) return;
  el.innerHTML = '';
  const links = [];
  if (config.links?.discord) links.push({ label: 'Discord', url: config.links.discord });
  if (config.links?.website) links.push({ label: 'Site', url: config.links.website });
  for (const link of links) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'header-link';
    btn.textContent = link.label;
    btn.addEventListener('click', () => window.launcher.openExternal(link.url));
    el.appendChild(btn);
  }
}

function setMainView(view) {
  activeView = view || 'play';
  document.querySelectorAll('#mainNav .nav-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.view === activeView);
  });
  document.getElementById('view-play').classList.toggle('hidden', activeView !== 'play');
  document.getElementById('view-news').classList.toggle('hidden', activeView !== 'news');
  document.getElementById('view-social').classList.toggle('hidden', activeView !== 'social');
  document.getElementById('playFooter').classList.toggle('hidden', activeView !== 'play');
  if (activeView === 'news') renderNewsFeed();
  if (activeView === 'social') renderFriends();
}

function applyBackground(url, instant = false) {
  const bg = document.getElementById('bg');
  const fade = document.getElementById('bgFade');
  const next = url || defaultBackground || '';
  if (!next) {
    bg.style.backgroundImage = '';
    return;
  }
  const cssUrl = `url('${next}')`;
  if (instant || !bg.style.backgroundImage) {
    bg.style.backgroundImage = cssUrl;
    fade.classList.remove('show');
    fade.style.backgroundImage = '';
    return;
  }
  if (bg.style.backgroundImage === cssUrl) return;
  fade.style.backgroundImage = cssUrl;
  fade.classList.add('show');
  setTimeout(() => {
    bg.style.backgroundImage = cssUrl;
    fade.classList.remove('show');
    fade.style.backgroundImage = '';
  }, 450);
}

function applySelectedBackground() {
  const inst = instances.find(i => i.id === selectedId);
  if (inst?.hasBackground && inst.backgroundUrl) {
    applyBackground(inst.backgroundUrl);
  } else {
    applyBackground(defaultBackground);
  }
}

async function loadNews() {
  const list = document.getElementById('newsList');
  const empty = document.getElementById('newsEmpty');
  const badge = document.getElementById('newsNavBadge');
  if (!list) return;
  try {
    const result = await window.launcher.getNews();
    newsPosts = result?.success ? (result.data || []) : [];
  } catch {
    newsPosts = [];
  }
  if (badge) {
    if (newsPosts.length > 0) {
      badge.textContent = String(Math.min(newsPosts.length, 9));
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }
  if (activeView === 'news') renderNewsFeed();
}

function renderNewsFeed() {
  const list = document.getElementById('newsList');
  const empty = document.getElementById('newsEmpty');
  if (!list || !empty) return;
  list.innerHTML = '';
  if (!newsPosts.length) {
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  for (const post of newsPosts) {
    const item = document.createElement('article');
    item.className = 'news-card';
    const img = post.imageUrl
      ? `<img class="news-image" src="${escapeHtml(post.imageUrl)}" alt="" />`
      : '';
    item.innerHTML = `
      <h3>${escapeHtml(post.title || '')}</h3>
      <div class="news-date">${post.createdAt ? new Date(post.createdAt).toLocaleString('fr-FR') : ''}</div>
      ${img}
      <p>${escapeHtml(post.body || '')}</p>
    `;
    list.appendChild(item);
  }
}

async function microsoftLogin() {
  const btn = document.getElementById('loginBtn');
  const err = document.getElementById('loginError');
  btn.disabled = true;
  err.textContent = '';
  setStatus('');

  const result = await window.launcher.microsoftLogin();
  btn.disabled = false;

  if (!result.success) {
    err.textContent = result.error;
    return;
  }

  showMain(result.data);
}

async function logout() {
  stopFriendsLoop();
  closeFriendsChat();
  await window.launcher.logout();
  selectedId = null;
  detail = null;
  friendsSnapshot = null;
  myUuid = null;
  document.getElementById('mainScreen').classList.add('hidden');
  document.getElementById('loginScreen').classList.remove('hidden');
  document.getElementById('loginError').textContent = '';
}

async function loadInstances() {
  setStatus('Chargement...');
  const result = await window.launcher.getInstances();

  if (!result.success) {
    setStatus('Erreur: ' + result.error);
    document.getElementById('instances').innerHTML =
      `<div class="empty"><h3>Impossible de se connecter au serveur</h3><p>Vérifiez l'URL dans launcher.config.json</p></div>`;
    return;
  }

  instances = result.data || [];
  renderInstances();
  startServerPingLoop();

  if (instances.length > 0) {
    const stillExists = selectedId && instances.some(i => i.id === selectedId);
    await selectInstance(stillExists ? selectedId : instances[0].id);
  } else {
    selectedId = null;
    detail = null;
    document.getElementById('detailEmpty').classList.remove('hidden');
    document.getElementById('detailBody').classList.add('hidden');
    document.getElementById('launchBtn').disabled = true;
    document.getElementById('syncBtn').disabled = true;
  }

  setStatus(`${instances.length} instance(s)`);
}

function instanceIcon(inst) {
  if (inst.iconUrl) return inst.iconUrl;
  const apiUrl = (config.apiUrl || '').replace(/\/$/, '');
  return `${apiUrl}/api/instances/${inst.id}/icon`;
}

function renderInstances() {
  const container = document.getElementById('instances');

  if (instances.length === 0) {
    container.innerHTML = '<div class="empty">Aucune instance<br/>Créez-en depuis le panneau web admin</div>';
    return;
  }

  container.innerHTML = '';
  for (const inst of instances) {
    const host = (inst.serverHost || '').trim();
    const status = serverStatusById[inst.id];
    let serverPill = '';
    if (host) {
      const cls = status?.checking ? '' : status?.online ? 'online' : status ? 'offline' : '';
      const label = status?.checking
        ? 'Vérification...'
        : status?.online
          ? 'En ligne'
          : status
            ? 'Hors ligne'
            : 'Serveur';
      serverPill = `<span class="server-pill ${cls}"><span class="dot"></span>${label}</span>`;
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `instance-card ${selectedId === inst.id ? 'selected' : ''}`;
    btn.innerHTML = `
      <img class="instance-icon" src="${instanceIcon(inst)}" alt="" />
      <div>
        <h3>${escapeHtml(inst.name)}</h3>
        <p class="meta">Minecraft ${escapeHtml(inst.minecraftVersion)}</p>
        <span class="loader">${LOADER_LABELS[inst.modLoader] || inst.modLoader}</span>
        ${serverPill}
        ${inst.whatsNew ? `<p class="whats-new">${escapeHtml(inst.whatsNew)}</p>` : ''}
      </div>
    `;
    const img = btn.querySelector('img');
    img.onerror = () => { img.src = config.branding?.logo || ''; };
    btn.addEventListener('click', () => selectInstance(inst.id));
    container.appendChild(btn);
  }
}

async function selectInstance(id) {
  selectedId = id;
  renderInstances();
  applySelectedBackground();
  document.getElementById('launchBtn').disabled = false;
  document.getElementById('syncBtn').disabled = false;
  document.getElementById('detailEmpty').classList.add('hidden');
  document.getElementById('detailBody').classList.remove('hidden');
  if (activeView !== 'play') setMainView('play');
  await loadDetail();
}

async function loadDetail() {
  if (!selectedId) return;
  const result = await window.launcher.listInstanceContent(selectedId);
  if (!result.success) {
    setStatus('Erreur: ' + result.error);
    return;
  }
  detail = result.data;
  renderDetail();
}

function renderDetail() {
  if (!detail) return;
  const inst = detail.instance;

  document.getElementById('detailIcon').src = instanceIcon(inst);
  document.getElementById('detailName').textContent = inst.name;
  document.getElementById('detailMeta').textContent =
    `Minecraft ${inst.minecraftVersion} · ${LOADER_LABELS[inst.modLoader] || inst.modLoader}` +
    (inst.modLoaderVersion ? ` ${inst.modLoaderVersion}` : '');

  const whats = document.getElementById('detailWhatsNew');
  const note = (inst.whatsNew || '').trim();
  if (note) {
    whats.textContent = note;
    whats.classList.remove('hidden');
  } else {
    whats.textContent = '';
    whats.classList.add('hidden');
  }

  renderServerStatus();
  renderMods();
  renderContentList('packs', detail.packs || []);
  renderContentList('shaders', detail.shaders || []);
  renderSettings();
}

function renderServerChip(status, host) {
  const chip = document.getElementById('serverChip');
  if (!chip) return;
  chip.classList.remove('hidden', 'online', 'offline', 'checking');
  if (!host) {
    chip.classList.add('hidden');
    chip.textContent = '';
    return;
  }
  if (!status || status.checking) {
    chip.classList.add('checking');
    chip.innerHTML = `<span class="dot"></span>Serveur…`;
    return;
  }
  if (status.online) {
    const count = (status.playersOnline != null && status.playersMax != null)
      ? `${status.playersOnline}/${status.playersMax}`
      : 'En ligne';
    chip.classList.add('online');
    chip.innerHTML = `<span class="dot"></span>${count}`;
  } else {
    chip.classList.add('offline');
    chip.innerHTML = `<span class="dot"></span>Hors ligne`;
  }
}

function renderServerStatus() {
  const el = document.getElementById('detailServer');
  if (!detail) {
    el.classList.add('hidden');
    renderServerChip(null, '');
    return;
  }

  const inst = detail.instance;
  const host = (inst.serverHost || '').trim();
  if (!host) {
    el.classList.add('hidden');
    el.textContent = '';
    renderServerChip(null, '');
    return;
  }

  const status = serverStatusById[inst.id];
  el.classList.remove('hidden', 'online', 'offline', 'checking');
  renderServerChip(status, host);

  if (!status || status.checking) {
    el.classList.add('checking');
    el.innerHTML = `<span class="dot"></span>Serveur — vérification...`;
    return;
  }

  if (status.online) {
    const latency = status.latencyMs != null ? ` · ${status.latencyMs} ms` : '';
    const players = (status.playersOnline != null && status.playersMax != null)
      ? ` · ${status.playersOnline}/${status.playersMax}`
      : '';
    const motd = status.motd
      ? `<span class="motd">${escapeHtml(status.motd)}</span>`
      : '';
    el.classList.add('online');
    el.innerHTML = `<span class="dot"></span>En ligne${players}${latency}${motd ? `<br/>${motd}` : ''}`;
  } else {
    el.classList.add('offline');
    el.innerHTML = `<span class="dot"></span>Serveur hors ligne`;
  }
}

async function pingInstanceServer(inst) {
  const host = (inst.serverHost || '').trim();
  if (!host) return;

  serverStatusById[inst.id] = { ...(serverStatusById[inst.id] || {}), checking: true, online: false };
  renderInstances();
  if (selectedId === inst.id) renderServerStatus();

  const result = await window.launcher.pingServer(host, inst.serverPort || 25565);
  const data = result?.data || { online: false };
  serverStatusById[inst.id] = {
    online: !!data.online,
    latencyMs: data.latencyMs,
    motd: data.motd,
    playersOnline: data.playersOnline,
    playersMax: data.playersMax,
    version: data.version,
    checking: false,
  };
  renderInstances();
  if (selectedId === inst.id) renderServerStatus();
}

async function refreshAllServerPings() {
  const withServer = instances.filter(i => (i.serverHost || '').trim());
  await Promise.all(withServer.map(pingInstanceServer));
}

function startServerPingLoop() {
  if (serverPingTimer) clearInterval(serverPingTimer);
  refreshAllServerPings();
  serverPingTimer = setInterval(refreshAllServerPings, 30000);
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function renderMods() {
  const panel = document.getElementById('tab-mods');
  const mods = detail.mods || [];
  const required = mods.filter(m => m.required);
  const optional = mods.filter(m => !m.required);

  panel.innerHTML = `
    <div class="panel-toolbar">
      <p>${required.length} obligatoire(s) · ${optional.filter(m => m.enabled).length}/${optional.length} optionnel(s) actif(s)</p>
    </div>
    <h3 class="section-title" style="margin-top:4px">Mods obligatoires</h3>
    <div class="file-list" id="requiredModsList"></div>
    <h3 class="section-title" style="margin-top:16px">Mods optionnels</h3>
    <div class="file-list" id="optionalModsList"></div>
  `;

  const reqList = panel.querySelector('#requiredModsList');
  const optList = panel.querySelector('#optionalModsList');

  if (required.length === 0) {
    reqList.innerHTML = '<div class="empty">Aucun mod obligatoire</div>';
  } else {
    for (const mod of required) {
      reqList.appendChild(createRequiredModRow(mod));
    }
  }

  if (optional.length === 0) {
    optList.innerHTML = '<div class="empty">Aucun mod optionnel</div>';
  } else {
    for (const mod of optional) {
      optList.appendChild(createToggleRow(mod, 'mods', 'Optionnel'));
    }
  }
}

function createRequiredModRow(mod) {
  const row = document.createElement('div');
  row.className = 'file-row';
  row.innerHTML = `
    <div class="info">
      <strong>${escapeHtml(mod.displayName)}</strong>
      <span>${escapeHtml(mod.filename)} · ${formatSize(mod.size || 0)}</span>
    </div>
    <span class="badge local">Obligatoire</span>
  `;
  return row;
}

function renderContentList(kind, items) {
  const panel = document.getElementById(`tab-${kind}`);
  const label = kind === 'packs' ? 'resource pack' : 'shader';
  const active = items.filter(i => i.enabled).length;

  panel.innerHTML = `
    <div class="panel-toolbar">
      <p>${active} ${label}(s) actif(s) sur ${items.length}</p>
      <button type="button" class="btn-secondary" id="add-${kind}">+ Ajouter</button>
    </div>
    <div class="file-list" id="${kind}List"></div>
  `;

  panel.querySelector(`#add-${kind}`).addEventListener('click', () => addLocalContent(kind));

  const list = panel.querySelector(`#${kind}List`);
  if (items.length === 0) {
    list.innerHTML = `<div class="empty">Aucun ${label}. Ajoutez-en localement ou via le panneau admin.</div>`;
    return;
  }

  for (const item of items) {
    if (item.source === 'admin') {
      list.appendChild(createToggleRow(item, kind));
    } else {
      list.appendChild(createLocalRow(item, kind));
    }
  }
}

function createToggleRow(item, kind, badgeLabel = 'Admin') {
  const row = document.createElement('div');
  row.className = `file-row ${item.enabled ? '' : 'disabled'}`;
  row.innerHTML = `
    <button type="button" class="toggle ${item.enabled ? 'on' : ''}" title="Activer / désactiver"><span></span></button>
    <div class="info">
      <strong>${escapeHtml(item.displayName)}</strong>
      <span>${escapeHtml(item.filename)} · ${formatSize(item.size || 0)}</span>
    </div>
    <span class="badge">${escapeHtml(badgeLabel)}</span>
  `;
  row.querySelector('.toggle').addEventListener('click', async () => {
    const result = await window.launcher.setContentOverride(selectedId, kind, item.id, !item.enabled);
    if (!result.success) {
      setStatus('Erreur: ' + result.error);
      return;
    }
    await loadDetail();
    setStatus(item.enabled ? 'Désactivé localement' : 'Activé localement');
  });
  return row;
}

function createLocalRow(item, kind) {
  const row = document.createElement('div');
  row.className = 'file-row';
  row.innerHTML = `
    <div class="info">
      <strong>${escapeHtml(item.displayName)}</strong>
      <span>${escapeHtml(item.filename)} · ${formatSize(item.size || 0)}</span>
    </div>
    <span class="badge local">Local</span>
    <button type="button" class="btn-danger">Retirer</button>
  `;
  row.querySelector('.btn-danger').addEventListener('click', async () => {
    if (!confirm('Retirer ce fichier local ?')) return;
    const result = await window.launcher.removeLocalContent(selectedId, kind, item.filename);
    if (!result.success) {
      setStatus('Erreur: ' + result.error);
      return;
    }
    await loadDetail();
    setStatus('Fichier local retiré');
  });
  return row;
}

function renderSettings() {
  const panel = document.getElementById('tab-settings');
  const local = detail.settings || {};
  const defaults = {
    minRam: detail.instance.minRam,
    maxRam: detail.instance.maxRam,
  };

  panel.innerHTML = `
    <form class="settings-form" id="settingsForm">
      <label>
        RAM min (Mo)
        <input type="number" id="setMinRam" min="512" step="256" value="${local.minRam ?? defaults.minRam}" />
      </label>
      <label>
        RAM max (Mo)
        <input type="number" id="setMaxRam" min="1024" step="256" value="${local.maxRam ?? defaults.maxRam}" />
      </label>
      <label>
        Chemin Java
        <input type="text" id="setJavaPath" placeholder="Auto (Java ${escapeHtml(detail.instance.javaVersion)})" value="${escapeHtml(local.javaPath || '')}" />
      </label>
      <div class="settings-actions">
        <button type="button" class="btn-secondary" id="pickJavaBtn">Parcourir...</button>
        <button type="submit" class="btn-primary">Sauvegarder</button>
        <button type="button" class="btn-secondary" id="resetSettingsBtn">Réinitialiser RAM/Java</button>
      </div>
      <p class="meta">Valeurs admin par défaut : ${defaults.minRam}–${defaults.maxRam} Mo · Java ${escapeHtml(detail.instance.javaVersion)}</p>
    </form>
  `;

  panel.querySelector('#pickJavaBtn').addEventListener('click', async () => {
    const result = await window.launcher.pickJavaPath();
    if (result.success && result.data) {
      panel.querySelector('#setJavaPath').value = result.data;
    }
  });

  panel.querySelector('#resetSettingsBtn').addEventListener('click', async () => {
    const result = await window.launcher.resetInstanceSettings(selectedId);
    if (!result.success) {
      setStatus('Erreur: ' + result.error);
      return;
    }
    await loadDetail();
    setStatus('RAM / Java réinitialisés');
  });

  panel.querySelector('#settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const minRam = parseInt(panel.querySelector('#setMinRam').value, 10);
    const maxRam = parseInt(panel.querySelector('#setMaxRam').value, 10);
    const javaPath = panel.querySelector('#setJavaPath').value.trim();

    const result = await window.launcher.saveInstanceSettings(selectedId, {
      minRam,
      maxRam,
      javaPath: javaPath || undefined,
    });

    if (!result.success) {
      setStatus('Erreur: ' + result.error);
      return;
    }
    await loadDetail();
    setStatus('Paramètres sauvegardés');
  });
}

async function addLocalContent(kind) {
  const result = await window.launcher.addLocalContent(selectedId, kind);
  if (!result.success) {
    setStatus('Erreur: ' + result.error);
    return;
  }
  if (!result.data) return;
  await loadDetail();
  setStatus(kind === 'packs' ? 'Resource pack ajouté' : 'Shader ajouté');
}

async function launchGame() {
  if (!selectedId || launching) return;
  launching = true;
  document.getElementById('launchBtn').disabled = true;
  document.getElementById('log').textContent = '';
  setStatus('Synchronisation et lancement...');

  const result = await window.launcher.launch(selectedId);
  if (!result.success) {
    launching = false;
    document.getElementById('launchBtn').disabled = false;
    setStatus('Erreur: ' + result.error);
  } else {
    setStatus('Minecraft lancé !');
  }
}

async function syncSelected() {
  if (!selectedId) return;
  setStatus('Synchronisation...');
  const result = await window.launcher.syncInstance(selectedId);
  if (result.success) {
    await loadDetail();
    setStatus('Synchronisation terminée');
  } else {
    setStatus('Erreur: ' + result.error);
  }
}

function setStatus(text) {
  document.getElementById('status').textContent = text;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text == null ? '' : String(text);
  return div.innerHTML;
}

function startFriendsLoop() {
  stopFriendsLoop();
  refreshFriends();
  friendsTimer = setInterval(refreshFriends, 15000);
}

function stopFriendsLoop() {
  if (friendsTimer) {
    clearInterval(friendsTimer);
    friendsTimer = null;
  }
  if (chatPollTimer) {
    clearInterval(chatPollTimer);
    chatPollTimer = null;
  }
}

async function refreshFriends() {
  const result = await window.launcher.friendsSnapshot();
  if (!result.success) {
    document.getElementById('friendsList').innerHTML =
      `<div class="empty" style="font-size:12px;padding:8px">${escapeHtml(result.error || 'Amis indisponibles')}</div>`;
    return;
  }
  friendsSnapshot = result.data;
  renderFriends();
}

function renderFriends() {
  const list = document.getElementById('friendsList');
  const chat = document.getElementById('friendsChat');
  const empty = document.getElementById('friendsChatEmpty');
  if (!list) return;

  if (chatFriendUuid) {
    chat?.classList.remove('hidden');
    empty?.classList.add('hidden');
  } else {
    chat?.classList.add('hidden');
    empty?.classList.remove('hidden');
  }

  if (!friendsSnapshot) {
    list.innerHTML = '';
    return;
  }

  const badgeCount =
    (friendsSnapshot.incomingRequests?.length || 0) +
    (friendsSnapshot.invites?.length || 0) +
    unreadMessageCount();
  const badge = document.getElementById('friendsBadge');
  if (badgeCount > 0) {
    badge.textContent = String(badgeCount);
    badge.classList.remove('hidden');
  } else {
    badge.classList.add('hidden');
  }

  list.innerHTML = '';

  for (const invite of friendsSnapshot.invites || []) {
    const row = document.createElement('div');
    row.className = 'friend-invite-row';
    row.innerHTML = `
      <img class="friend-skin" src="${escapeHtml(invite.from.skinUrl)}" alt="" />
      <div class="friend-meta">
        <strong>${escapeHtml(invite.from.username)}</strong>
        <span>Invite · ${escapeHtml(invite.instanceName)}</span>
      </div>
      <div class="friend-invite-actions">
        <button type="button" class="btn-primary btn-sm" data-act="accept-invite">OK</button>
        <button type="button" class="btn-secondary btn-sm" data-act="decline-invite">Non</button>
      </div>
    `;
    row.querySelector('[data-act="accept-invite"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!selectedId) {
        setStatus('Sélectionnez une instance avant d\'accepter l\'invitation');
        return;
      }
      setStatus('Acceptation invitation...');
      const res = await window.launcher.friendsAcceptInvite(invite.id, selectedId);
      if (!res.success) setStatus('Erreur: ' + res.error);
      else {
        launching = true;
        setStatus('Lancement via invitation...');
      }
      await refreshFriends();
    });
    row.querySelector('[data-act="decline-invite"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.launcher.friendsDeclineInvite(invite.id);
      await refreshFriends();
    });
    list.appendChild(row);
  }

  for (const req of friendsSnapshot.incomingRequests || []) {
    const row = document.createElement('div');
    row.className = 'friend-request-row';
    row.innerHTML = `
      <img class="friend-skin" src="${escapeHtml(req.from.skinUrl)}" alt="" />
      <div class="friend-meta">
        <strong>${escapeHtml(req.from.username)}</strong>
        <span>Demande d'ami</span>
      </div>
      <div class="friend-request-actions">
        <button type="button" class="btn-primary btn-sm" data-act="accept">OK</button>
        <button type="button" class="btn-secondary btn-sm" data-act="decline">Non</button>
      </div>
    `;
    row.querySelector('[data-act="accept"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.launcher.friendsAccept(req.id);
      await refreshFriends();
    });
    row.querySelector('[data-act="decline"]').addEventListener('click', async (e) => {
      e.stopPropagation();
      await window.launcher.friendsDecline(req.id);
      await refreshFriends();
    });
    list.appendChild(row);
  }

  for (const req of friendsSnapshot.outgoingRequests || []) {
    const row = document.createElement('div');
    row.className = 'friend-request-row';
    row.innerHTML = `
      <img class="friend-skin" src="${escapeHtml(req.to.skinUrl)}" alt="" />
      <div class="friend-meta">
        <strong>${escapeHtml(req.to.username)}</strong>
        <span>En attente...</span>
      </div>
    `;
    list.appendChild(row);
  }

  const friends = friendsSnapshot.friends || [];
  if (
    friends.length === 0 &&
    !(friendsSnapshot.incomingRequests || []).length &&
    !(friendsSnapshot.outgoingRequests || []).length &&
    !(friendsSnapshot.invites || []).length
  ) {
    list.innerHTML = '<div class="empty" style="font-size:12px;padding:8px">Aucun ami pour le moment</div>';
    return;
  }

  for (const friend of friends) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const unread = friendHasUnread(friend);
    btn.className = `friend-row${chatFriendUuid === friend.uuid ? ' active' : ''}${unread ? ' unread' : ''}`;
    btn.dataset.uuid = friend.uuid;
    btn.innerHTML = `
      <span class="presence-dot ${escapeHtml(friend.presence)}"></span>
      <img class="friend-skin" src="${escapeHtml(friend.skinUrl)}" alt="" />
      <div class="friend-meta">
        <strong>${escapeHtml(friend.username)}</strong>
        <span>${PRESENCE_LABELS[friend.presence] || friend.presence}</span>
      </div>
      ${unread ? '<span class="unread-dot" aria-label="Message non lu"></span>' : ''}
    `;
    btn.addEventListener('click', () => openFriendsChat(friend));
    list.appendChild(btn);
  }
}

async function onAddFriend(e) {
  e.preventDefault();
  const input = document.getElementById('friendAddInput');
  const username = input.value.trim();
  if (!username) return;
  const res = await window.launcher.friendsRequest(username);
  if (!res.success) {
    setStatus('Erreur: ' + res.error);
    return;
  }
  input.value = '';
  setStatus(`Demande envoyée à ${username}`);
  await refreshFriends();
}

function openFriendsChat(friend) {
  chatFriendUuid = friend.uuid;
  document.getElementById('friendsChatEmpty')?.classList.add('hidden');
  document.getElementById('friendsChat').classList.remove('hidden');
  document.getElementById('friendsChatName').textContent = friend.username;
  document.getElementById('friendsChatSkin').src = friend.skinUrl || '';
  document.getElementById('friendsChatMessages').innerHTML = '';
  document.querySelectorAll('.friend-row').forEach(r => {
    r.classList.toggle('active', r.dataset.uuid === friend.uuid);
  });
  loadChatMessages();
  if (chatPollTimer) clearInterval(chatPollTimer);
  chatPollTimer = setInterval(loadChatMessages, 4000);
}

function closeFriendsChat() {
  chatFriendUuid = null;
  if (chatPollTimer) {
    clearInterval(chatPollTimer);
    chatPollTimer = null;
  }
  document.getElementById('friendsChat').classList.add('hidden');
  document.getElementById('friendsChatEmpty')?.classList.remove('hidden');
  document.querySelectorAll('.friend-row').forEach(r => r.classList.remove('active'));
  renderFriends();
}

async function loadChatMessages() {
  if (!chatFriendUuid) return;
  const res = await window.launcher.friendsMessages(chatFriendUuid);
  if (!res.success) return;
  const box = document.getElementById('friendsChatMessages');
  const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 20;
  box.innerHTML = '';
  let newest = '';
  for (const msg of res.data || []) {
    const el = document.createElement('div');
    el.className = `chat-bubble ${msg.fromUuid === myUuid ? 'mine' : ''}`;
    const body = document.createElement('span');
    body.textContent = msg.body;
    const time = document.createElement('time');
    time.className = 'chat-time';
    time.dateTime = msg.createdAt || '';
    time.textContent = msg.createdAt
      ? new Date(msg.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
      : '';
    el.append(body, time);
    box.appendChild(el);
    if (msg.createdAt && msg.createdAt > newest) newest = msg.createdAt;
  }
  if (newest) markChatRead(chatFriendUuid, newest);
  if (atBottom) box.scrollTop = box.scrollHeight;
  renderFriends();
}

async function onSendChat(e) {
  e.preventDefault();
  if (!chatFriendUuid) return;
  const input = document.getElementById('friendsChatInput');
  const body = input.value.trim();
  if (!body) return;
  input.value = '';
  const res = await window.launcher.friendsSendMessage(chatFriendUuid, body);
  if (!res.success) {
    setStatus('Erreur: ' + res.error);
    return;
  }
  await loadChatMessages();
}

async function onInviteFriend() {
  if (!chatFriendUuid) return;
  if (!selectedId) {
    setStatus('Sélectionnez une instance avec un serveur configuré');
    return;
  }
  const res = await window.launcher.friendsInvite(chatFriendUuid, selectedId);
  if (!res.success) setStatus('Erreur: ' + res.error);
  else setStatus('Invitation envoyée');
}

async function onRemoveFriend() {
  if (!chatFriendUuid) return;
  if (!confirm('Retirer cet ami ?')) return;
  const res = await window.launcher.friendsRemove(chatFriendUuid);
  if (!res.success) {
    setStatus('Erreur: ' + res.error);
    return;
  }
  closeFriendsChat();
  await refreshFriends();
}

init();
