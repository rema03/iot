let token = localStorage.getItem('token') || '';
let username = '';
let accountsUrl = 'http://accounts.localhost';

const elements = {
  username: document.getElementById('displayUsername'),
  logout: document.getElementById('logoutBtn'),
  toast: document.getElementById('toast'),
  click: document.getElementById('clickBtn'),
  clickbotStatus: document.getElementById('clickbotStatus'),
  brokerStatus: document.getElementById('brokerStatus'),
  lastUpdate: document.getElementById('lastUpdate'),
  logList: document.getElementById('logList'),
  logCount: document.getElementById('logCount'),
  targetTopic: document.getElementById('targetTopic'),
};

elements.logout.addEventListener('click', logout);
elements.click.addEventListener('click', sendClick);

function logout() {
  localStorage.clear();
  window.location.href = accountsUrl + '/logout?callbackUrl=' + encodeURIComponent(window.location.origin + '/login.html');
}

function showToast(message, type = 'success') {
  elements.toast.textContent = message;
  elements.toast.className = 'toast show ' + type;
  window.setTimeout(() => elements.toast.classList.remove('show'), 3000);
}

async function fetchJson(url, options = {}) {
  options.credentials = 'include';
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    window.location.replace('login.html');
    return null;
  }
  if (!response.ok) {
    throw new Error(data.message || '요청 처리 중 오류가 발생했습니다.');
  }
  return data;
}

async function sendClick() {
  elements.click.disabled = true;

  try {
    await fetchJson('/api/click', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
    });
    showToast('CLICK 신호를 전송했습니다.');
  } catch (error) {
    showToast(error.message, 'error');
  } finally {
    elements.click.disabled = false;
  }
}

function renderClickbotStatus(status) {
  const labels = {
    ACTIVE: ['ACTIVE', 'var(--success)'],
    IDLE: ['IDLE', 'var(--ink)'],
    UNKNOWN: ['UNKNOWN', 'var(--warning)'],
  };
  const [label, color] = labels[status] || labels.UNKNOWN;
  elements.clickbotStatus.textContent = label;
  elements.clickbotStatus.style.color = color;
}

function renderBrokerStatus(connected) {
  elements.brokerStatus.innerHTML = connected
    ? '<span class="dot online"></span>MQTT 연결됨'
    : '<span class="dot offline"></span>MQTT 연결 끊김';
}

function renderLogs(logs) {
  elements.logCount.textContent = logs.length + '개';
  elements.logList.replaceChildren();

  if (logs.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-log';
    empty.textContent = '로그가 없습니다.';
    elements.logList.appendChild(empty);
    return;
  }

  [...logs].reverse().forEach((log) => {
    const item = document.createElement('li');
    const title = document.createElement('strong');
    const meta = document.createElement('span');

    item.className = 'log-item';
    title.textContent = log.actor + ' 님 CLICK 요청';
    meta.textContent = log.displayTime + ' | ' + log.sourceIp;

    item.append(title, meta);
    elements.logList.appendChild(item);
  });
}

function renderState(state) {
  elements.targetTopic.textContent = state.controlTopicSuffix
    ? username + state.controlTopicSuffix
    : '...';
  elements.lastUpdate.textContent = state.lastStatusDisplay || '-';
  renderClickbotStatus(state.clickbotStatus);
  renderBrokerStatus(state.mqttConnected);
  renderLogs(state.logs || []);
}

function connectEvents() {
  const events = new EventSource('/events?token=' + encodeURIComponent(token));

  events.onmessage = (event) => {
    renderState(JSON.parse(event.data));
  };

  events.onerror = () => {
    renderBrokerStatus(false);
  };
}

async function init() {
  try {
    const authStatus = await fetchJson('/api/auth/status', { method: 'GET' });
    if (!authStatus || !authStatus.isAuthenticated) {
      window.location.replace('login.html');
      return;
    }
    username = authStatus.user.username;
    if (authStatus.accountsUrl) {
      accountsUrl = authStatus.accountsUrl;
    }
    elements.username.textContent = (authStatus.user.name || username) + ' 님';

    const state = await fetchJson('/api/state', {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    });
    if (!state) return;
    renderState(state);
    connectEvents();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

init();
