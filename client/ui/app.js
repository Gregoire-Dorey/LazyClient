let config = {};
let selectedId = null;
let instances = [];
let launching = false;

const LOADER_LABELS = {
  vanilla: 'Vanilla', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt',
};

async function init() {
  config = await window.launcher.getLauncherConfig();

  document.documentElement.style.setProperty('--accent', config.branding?.accentColor || '#22c55e');
  document.documentElement.style.setProperty('--accent-hover', config.branding?.accentHover || '#4ade80');
  document.title = config.name || 'Launcher';

  const bg = document.getElementById('bg');
  if (config.branding?.background) bg.style.backgroundImage = `url('${config.branding.background}')`;

  document.getElementById('loginLogo').src = config.branding?.logo || '';
  document.getElementById('loginTitle').textContent = config.name || 'Launcher';
  document.getElementById('loginTagline').textContent = config.tagline || '';
  document.getElementById('headerLogo').src = config.branding?.logo || '';
  document.getElementById('headerTitle').textContent = config.name || 'Launcher';
  document.getElementById('headerTagline').textContent = config.tagline || '';

  window.launcher.onLaunchLog(log => {
    const el = document.getElementById('log');
    el.classList.add('open');
    el.textContent += log;
    el.scrollTop = el.scrollHeight;
  });

  window.launcher.onLaunchExit(code => {
    launching = false;
    document.getElementById('launchBtn').disabled = false;
    setStatus(`Jeu fermé (code ${code})`);
  });

  const session = await window.launcher.getAuth();
  if (session) {
    showMain(session);
  } else {
    document.getElementById('loginScreen').classList.remove('hidden');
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
  loadInstances();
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
  await window.launcher.logout();
  selectedId = null;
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

  instances = result.data;
  renderInstances();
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
    container.innerHTML = '<div class="empty"><h3>Aucune instance</h3><p>Créez des instances depuis le panneau web admin</p></div>';
    return;
  }

  container.innerHTML = instances.map(inst => `
    <div class="instance-card ${selectedId === inst.id ? 'selected' : ''}" onclick="selectInstance('${inst.id}')">
      <img class="instance-icon" src="${instanceIcon(inst)}" alt="" onerror="this.src='${config.branding?.logo || ''}'" />
      <div>
        <h3>${escapeHtml(inst.name)}</h3>
        <p class="meta">Minecraft ${inst.minecraftVersion}</p>
        <span class="loader">${LOADER_LABELS[inst.modLoader] || inst.modLoader}</span>
        <p class="meta" style="margin-top:6px">${inst.mods.filter(m => m.enabled).length} mod(s) actif(s)</p>
      </div>
    </div>
  `).join('');
}

function selectInstance(id) {
  selectedId = id;
  renderInstances();
  document.getElementById('launchBtn').disabled = false;
  document.getElementById('syncBtn').disabled = false;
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
  setStatus(result.success ? 'Synchronisation terminée' : 'Erreur: ' + result.error);
}

function setStatus(text) {
  document.getElementById('status').textContent = text;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

init();
