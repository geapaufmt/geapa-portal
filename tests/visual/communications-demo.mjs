import { installDialogRuntime } from '/assets/act-ui/ds-dialogs.mjs';
import { mountCommunications } from '/assets/act-ui/communications.mjs';
import { esc, formatDateTimePtBr } from '/assets/act-ui/design-system.mjs';

installDialogRuntime();

const profileSelect = document.getElementById('demo-profile');
const themeBtn = document.getElementById('demo-theme');
const runDueBtn = document.getElementById('demo-run-due');
const controlBtn = document.getElementById('demo-toggle-control');
const statusPill = document.getElementById('demo-status-pill');
const feedbackEl = document.getElementById('demo-feedback');
const mountEl = document.getElementById('communications-mount');

let currentProfile = 'dir_com';
let controlEnabled = true;
let disposeCurrent = null;

function showFeedback(text) {
  feedbackEl.textContent = text;
  feedbackEl.hidden = !text;
}

function getEffectiveTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function syncThemeButton() {
  const dark = getEffectiveTheme() === 'dark';
  themeBtn.textContent = dark ? 'Tema: Escuro' : 'Tema: Claro';
  themeBtn.setAttribute('aria-pressed', String(dark));
}

function setTheme(theme) {
  const api = window.GeapaTheme || window.PortalGeapaTheme;
  if (api && typeof api.setPreference === 'function') {
    api.setPreference(theme);
  } else {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('geapa.ui.theme', theme); } catch {}
  }
  syncThemeButton();
}

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts
  });
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.message || json.code || `HTTP ${res.status}`);
  }
  return json.data;
}

function updateStatusUI(st) {
  controlEnabled = Boolean(st.controlEnabled);
  statusPill.textContent = `Controle: ${controlEnabled ? 'ON' : 'OFF'} · ${st.mode} · Pendentes: ${st.pendingSchedules}`;
  controlBtn.textContent = controlEnabled ? 'Desligar controle' : 'Ligar controle';
}

async function refreshStatus() {
  const st = await fetchJson('/api/demo/status');
  updateStatusUI(st);
  return st;
}

async function renderMemberView() {
  mountEl.replaceChildren();
  const [bell, prefs] = await Promise.all([
    fetchJson(`/api/demo/bell?profile=${encodeURIComponent(currentProfile)}`),
    fetchJson(`/api/demo/prefs?profile=${encodeURIComponent(currentProfile)}`)
  ]);

  const wrapper = document.createElement('section');
  wrapper.className = 'demo-member-grid';
  wrapper.innerHTML = `
    <article class="demo-card">
      <h2>Sininho único de notificações</h2>
      <p>Visão individual do membro (${esc(bell.personId)}) · Não lidas: <strong>${bell.unreadCount}</strong> · Schema: <code>${esc(bell.schemaVersion)}</code></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-bell-action="mark-all">Marcar todas como lidas</button>
        <button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-bell-action="refresh">Atualizar sininho</button>
      </div>
      <ul class="demo-bell-list">
        ${bell.items.length
          ? bell.items.map((item) => `
            <li class="demo-bell-item" data-read="${Boolean(item.read)}">
              <div class="demo-bell-item__head">
                <strong>${esc(item.title)}</strong>
                <span class="demo-note">${item.read ? 'Lida' : 'Não lida'}</span>
              </div>
              <p>${esc(item.body)}</p>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <span class="demo-note">${esc(formatDateTimePtBr(item.createdAt))}</span>
                ${item.read ? '' : `<button type="button" class="geapa-comm-btn geapa-comm-btn-secondary" data-bell-read="${esc(item.id)}">Marcar lida</button>`}
              </div>
            </li>
          `).join('')
          : '<li class="demo-bell-item">Nenhuma notificação entregue ainda para este perfil.</li>'}
      </ul>
    </article>

    <article class="demo-card">
      <h2>Preferências de comunicação (único local)</h2>
      <p>Espelha <code>memberCommunicationPreferences</code> no Core (<code>#/configuracoes/notificacoes</code>).</p>
      <form id="demo-prefs-form">
        <label class="demo-pref-row"><input type="checkbox" name="optionalEnabled" ${prefs?.optionalEnabled ? 'checked' : ''}> Aceitar comunicados opcionais</label>
        <label class="demo-pref-row"><input type="checkbox" name="ch_portal" ${prefs?.channels?.portal ? 'checked' : ''}> Receber no sininho do Portal</label>
        <label class="demo-pref-row"><input type="checkbox" name="ch_email" ${prefs?.channels?.email ? 'checked' : ''}> Receber por e-mail (DRY_RUN na demo)</label>
        <label class="demo-pref-row"><input type="checkbox" name="cat_ACADEMIC_EVENTS" ${prefs?.categories?.ACADEMIC_EVENTS ? 'checked' : ''}> Eventos acadêmicos</label>
        <label class="demo-pref-row"><input type="checkbox" name="cat_OPPORTUNITIES_AND_PARTNERSHIPS" ${prefs?.categories?.OPPORTUNITIES_AND_PARTNERSHIPS ? 'checked' : ''}> Oportunidades e parcerias</label>
        <label class="demo-pref-row"><input type="checkbox" name="cat_INSTITUTIONAL_NEWS" ${prefs?.categories?.INSTITUTIONAL_NEWS ? 'checked' : ''}> Novidades institucionais</label>
        <label class="demo-pref-row"><input type="checkbox" name="cat_ALUMNI_AND_RECOGNITION" ${prefs?.categories?.ALUMNI_AND_RECOGNITION ? 'checked' : ''}> Egressos e reconhecimentos</label>
        <div style="margin-top:12px">
          <button type="submit" class="geapa-comm-btn geapa-comm-btn-primary">Salvar preferências</button>
        </div>
      </form>
      <p class="demo-note">Comunicações essenciais permanecem protegidas e não dependem do controle opcional.</p>
    </article>
  `;

  wrapper.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button');
    if (!btn) return;
    if (btn.dataset.bellAction === 'mark-all') {
      await fetchJson('/api/demo/bell/read', {
        method: 'POST',
        body: JSON.stringify({ profile: currentProfile, notificationId: 'ALL' })
      });
      showFeedback('Todas as notificações foram marcadas como lidas.');
      await renderMemberView();
    } else if (btn.dataset.bellAction === 'refresh') {
      await renderMemberView();
    } else if (btn.dataset.bellRead) {
      await fetchJson('/api/demo/bell/read', {
        method: 'POST',
        body: JSON.stringify({ profile: currentProfile, notificationId: btn.dataset.bellRead })
      });
      showFeedback('Notificação marcada como lida.');
      await renderMemberView();
    }
  });

  wrapper.querySelector('#demo-prefs-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const patch = {
      optionalEnabled: form.optionalEnabled.checked,
      channels: {
        portal: form.ch_portal.checked,
        email: form.ch_email.checked
      },
      categories: {
        ACADEMIC_EVENTS: form.cat_ACADEMIC_EVENTS.checked,
        OPPORTUNITIES_AND_PARTNERSHIPS: form.cat_OPPORTUNITIES_AND_PARTNERSHIPS.checked,
        INSTITUTIONAL_NEWS: form.cat_INSTITUTIONAL_NEWS.checked,
        ALUMNI_AND_RECOGNITION: form.cat_ALUMNI_AND_RECOGNITION.checked
      }
    };
    await fetchJson('/api/demo/prefs', {
      method: 'POST',
      body: JSON.stringify({ profile: currentProfile, patch })
    });
    showFeedback('Preferências de comunicação salvas no Core sintético.');
    await renderMemberView();
  });

  mountEl.replaceChildren(wrapper);
}

async function mountCurrentProfile() {
  if (disposeCurrent) {
    disposeCurrent();
    disposeCurrent = null;
  }
  showFeedback('');
  await refreshStatus();

  if (currentProfile === 'member') {
    await renderMemberView();
    return;
  }

  const host = Object.assign(window, {
    PortalGeapaApi: {
      apiGet: async (route, request) => {
        if (route !== '/admin/comunicacoes') throw new Error('Rota não suportada na demo');
        const data = await fetchJson('/api/demo/query', {
          method: 'POST',
          body: JSON.stringify({ profile: currentProfile, request })
        });
        return { ok: true, data };
      },
      apiPost: async (route, request) => {
        if (route !== '/admin/comunicacoes/executar') throw new Error('Rota não suportada na demo');
        const data = await fetchJson('/api/demo/command', {
          method: 'POST',
          body: JSON.stringify({ profile: currentProfile, request })
        });
        await refreshStatus();
        return { ok: true, data };
      }
    }
  });

  const panel = document.createElement('div');
  mountEl.replaceChildren(panel);
  disposeCurrent = mountCommunications(panel, host);
}

async function boot() {
  const st = await refreshStatus();
  profileSelect.innerHTML = st.profiles
    .map((p) => `<option value="${esc(p.key)}">${esc(p.label)}</option>`)
    .join('');
  profileSelect.value = currentProfile;
  syncThemeButton();

  profileSelect.addEventListener('change', () => {
    currentProfile = profileSelect.value;
    void mountCurrentProfile();
  });

  themeBtn.addEventListener('click', () => {
    setTheme(getEffectiveTheme() === 'dark' ? 'light' : 'dark');
  });

  runDueBtn.addEventListener('click', async () => {
    try {
      const out = await fetchJson('/api/demo/run-due', { method: 'POST' });
      updateStatusUI(out.status);
      showFeedback(`runDue executado: ${out.tick.length} item(ns) processado(s).`);
      if (currentProfile === 'member') await renderMemberView();
      else await mountCurrentProfile();
      showFeedback(`runDue executado: ${out.tick.length} item(ns) processado(s).`);
    } catch (err) {
      showFeedback(`Erro ao executar runDue: ${err.message}`);
    }
  });

  controlBtn.addEventListener('click', async () => {
    try {
      const next = await fetchJson('/api/demo/control', {
        method: 'POST',
        body: JSON.stringify({ enabled: !controlEnabled })
      });
      updateStatusUI(next);
      showFeedback(`Controle communicationsControl/current alterado para ${next.controlEnabled ? 'ON' : 'OFF'}.`);
      await mountCurrentProfile();
      showFeedback(`Controle communicationsControl/current alterado para ${next.controlEnabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      showFeedback(`Erro ao alternar controle: ${err.message}`);
    }
  });

  await mountCurrentProfile();
}

void boot().catch((err) => {
  mountEl.textContent = `Falha ao iniciar demo sintética: ${err.message}`;
});
