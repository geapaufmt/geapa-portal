'use strict';
// Local synthetic demo fixture backed by the real compiled geapa-core CAMP-10 runtime.
// Loopback-only; zero Firebase remote access, zero real personal data.
Object.assign(process.env, {
  GEAPA_RUNTIME: process.env.GEAPA_RUNTIME || 'EMULATOR',
  GEAPA_PILOT_MODE: process.env.GEAPA_PILOT_MODE || 'SHARED_DEV',
  GCLOUD_PROJECT: process.env.GCLOUD_PROJECT || 'demo-geapa-functions-local',
  FUNCTIONS_EMULATOR: 'true',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8187',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9197'
});

const path = require('node:path');
const coreFixturePath = path.resolve(
  __dirname,
  '../../../geapa-core-camp10-comunicacoes/backend/functions-node/test/fixtures/communications-camp10.cjs'
);
const { createCamp10Fixture, op } = require(coreFixturePath);

const PROFILES = [
  { key: 'dir_com', uid: 'UID_DIR_COM', personId: 'P_DIR_COM', label: 'Diretor de Comunicação' },
  { key: 'advisor', uid: 'UID_ASS_COM', personId: 'P_ASS_COM', label: 'Assessor Delegado' },
  { key: 'dir_adm', uid: 'UID_DIR_ADM', personId: 'P_DIR_ADM', label: 'Diretor Administrativo' },
  { key: 'pres', uid: 'UID_PRES', personId: 'P_PRES', label: 'Presidência' },
  { key: 'pub_ed', uid: 'UID_PUB_ED', personId: 'P_PUB_ED', label: 'Editor de Páginas Públicas' },
  { key: 'member', uid: 'UID_MEM_BOTH', personId: 'P_MEM_BOTH', label: 'Membro Destinatário' }
];

const PROFILE_BY_KEY = new Map(PROFILES.map((p) => [p.key, p]));

async function createDemoState() {
  const f = createCamp10Fixture();
  const now = f.now;

  // 1) Pre-seed a completed institutional welcome bulletin for realistic history
  const histInput = {
    category: 'INSTITUTIONAL_NEWS',
    audiences: ['ALL_ACTIVE_MEMBERS'],
    content: {
      title: 'Boletim Institucional · Abertura do Ciclo',
      body: 'Sejam bem-vindos ao ciclo acadêmico do GEAPA. Confira os canais oficiais e mantenha suas preferências atualizadas no portal.',
      template: 'GEAPA_CLASSICO',
      channels: ['PORTAL', 'EMAIL']
    }
  };
  const histPrev = await f.queryAs('UID_DIR_COM', { action: 'PREVIEW', input: histInput });
  await f.cmdAs('UID_DIR_COM', {
    action: 'SEND',
    id: op(),
    expectedRevision: 0,
    operationId: op(),
    input: histInput,
    digest: histPrev.digest
  });

  // 2) Pre-seed an assigned field-day draft delegated to the advisor
  const draftId = op();
  await f.cmdAs('UID_DIR_COM', {
    action: 'SAVE',
    id: draftId,
    expectedRevision: 0,
    operationId: op(),
    input: {
      category: 'ACADEMIC_EVENTS',
      audiences: ['ALL_ACTIVE_MEMBERS', 'INCOMING_ONLY'],
      content: {
        title: 'Convite: Dia de Campo na Fazenda Experimental',
        body: 'Convidamos membros efetivos e ingressantes para o Dia de Campo técnico na Fazenda Experimental da UFMT. Tragam protetor solar e garrafa de água.',
        template: 'GEAPA_COMEMORATIVO',
        channels: ['PORTAL', 'EMAIL']
      }
    }
  });
  f.makeAdvisorGrant('GRANT_DEMO_1', draftId);
  await f.cmdAs('UID_DIR_COM', {
    action: 'ASSIGN_DRAFT',
    id: draftId,
    expectedRevision: 1,
    operationId: op(),
    advisorPersonId: f.actors.advisor.personId,
    grantId: 'GRANT_DEMO_1'
  });

  // 3) Pre-seed a scheduled communication ready to be executed via demo "Executar runDue"
  const schedInput = {
    category: 'OPPORTUNITIES_AND_PARTNERSHIPS',
    audiences: ['ALL_ACTIVE_MEMBERS'],
    content: {
      title: 'Edital Aberto · Bolsa de Extensão Rural',
      body: 'Estão abertas as inscrições para a bolsa de extensão em sistemas integrados. Consulte a coordenação para mais informações.',
      template: 'GEAPA_OPERACIONAL',
      channels: ['PORTAL']
    }
  };
  const schedPrev = await f.queryAs('UID_DIR_COM', { action: 'PREVIEW', input: schedInput });
  const schedId = op();
  await f.cmdAs('UID_DIR_COM', {
    action: 'SCHEDULE',
    id: schedId,
    expectedRevision: 0,
    operationId: op(),
    input: schedInput,
    digest: schedPrev.digest,
    scheduledFor: now + 3600 * 1000
  });

  // Helper to return bell notifications for a person directly from the synthetic store
  function getBell(profileKey) {
    const p = PROFILE_BY_KEY.get(profileKey) || PROFILE_BY_KEY.get('member');
    const ix = f.docs['memberNotificationIndexes/' + p.personId] || {
      schemaVersion: 'member-notification-index-v2',
      revision: 0,
      unreadCount: 0,
      notificationIds: []
    };
    const items = (ix.notificationIds || [])
      .map((id) => f.docs['memberNotifications/' + id])
      .filter(Boolean)
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return {
      personId: p.personId,
      schemaVersion: ix.schemaVersion,
      revision: ix.revision || 0,
      unreadCount: ix.unreadCount || 0,
      items
    };
  }

  function markBellRead(profileKey, notificationId) {
    const p = PROFILE_BY_KEY.get(profileKey) || PROFILE_BY_KEY.get('member');
    const ixPath = 'memberNotificationIndexes/' + p.personId;
    const ix = f.docs[ixPath];
    if (!ix) return getBell(profileKey);
    const ts = Date.now();
    if (notificationId === 'ALL') {
      for (const id of ix.notificationIds || []) {
        const doc = f.docs['memberNotifications/' + id];
        if (doc && !doc.read) {
          doc.read = true;
          doc.readAt = ts;
          doc.revision = (doc.revision || 1) + 1;
        }
      }
      ix.unreadCount = 0;
      ix.revision = (ix.revision || 0) + 1;
      ix.updatedAt = ts;
    } else {
      const doc = f.docs['memberNotifications/' + notificationId];
      if (doc && doc.personId === p.personId && !doc.read) {
        doc.read = true;
        doc.readAt = ts;
        doc.revision = (doc.revision || 1) + 1;
        ix.unreadCount = Math.max(0, (ix.unreadCount || 0) - 1);
        ix.revision = (ix.revision || 0) + 1;
        ix.updatedAt = ts;
      }
    }
    return getBell(profileKey);
  }

  function getPrefs(profileKey) {
    const p = PROFILE_BY_KEY.get(profileKey) || PROFILE_BY_KEY.get('member');
    return f.docs['memberCommunicationPreferences/' + p.personId] || null;
  }

  function savePrefs(profileKey, patch) {
    const p = PROFILE_BY_KEY.get(profileKey) || PROFILE_BY_KEY.get('member');
    const key = 'memberCommunicationPreferences/' + p.personId;
    const cur = f.docs[key];
    if (!cur) return null;
    if (typeof patch.optionalEnabled === 'boolean') cur.optionalEnabled = patch.optionalEnabled;
    if (patch.categories && typeof patch.categories === 'object') {
      for (const k of ['ACADEMIC_EVENTS', 'OPPORTUNITIES_AND_PARTNERSHIPS', 'INSTITUTIONAL_NEWS', 'ALUMNI_AND_RECOGNITION']) {
        if (typeof patch.categories[k] === 'boolean') cur.categories[k] = patch.categories[k];
      }
    }
    if (patch.channels && typeof patch.channels === 'object') {
      for (const k of ['portal', 'email']) {
        if (typeof patch.channels[k] === 'boolean') cur.channels[k] = patch.channels[k];
      }
    }
    cur.revision = (cur.revision || 1) + 1;
    cur.updatedAt = Date.now();
    return cur;
  }

  function status() {
    const ctl = f.docs['communicationsControl/current'];
    const pendingDue = Object.values(f.docs).filter(
      (d) => d && d.schemaVersion === 'communication-announcement-v2' && ['SCHEDULED', 'IN_PROGRESS', 'PAUSED_CONTROL_DISABLED'].includes(d.state)
    ).length;
    return {
      controlEnabled: ctl.enabled === true,
      mode: ctl.mode,
      pendingSchedules: pendingDue,
      profiles: PROFILES,
      draftId,
      schedId
    };
  }

  async function runDemoDue() {
    // Advance any future scheduled announcements so demo button demonstrates immediate tick execution
    for (const [p, doc] of Object.entries(f.docs)) {
      if (p.startsWith('communicationAnnouncements/') && doc && doc.state === 'SCHEDULED' && doc.communicationDue > Date.now()) {
        doc.communicationDue = Date.now() - 1000;
      }
    }
    const tick = await f.runDue();
    return { tick, status: status() };
  }

  function toggleControl(enabled) {
    const ctl = f.docs['communicationsControl/current'];
    ctl.enabled = Boolean(enabled);
    ctl.revision = (ctl.revision || 1) + 1;
    return status();
  }

  return {
    profiles: PROFILES,
    status,
    query: async (profileKey, req) => {
      const p = PROFILE_BY_KEY.get(profileKey);
      if (!p) throw Object.assign(new Error('PROFILE_NOT_FOUND'), { code: 'PROFILE_NOT_FOUND' });
      return f.queryAs(p.uid, req);
    },
    command: async (profileKey, req) => {
      const p = PROFILE_BY_KEY.get(profileKey);
      if (!p) throw Object.assign(new Error('PROFILE_NOT_FOUND'), { code: 'PROFILE_NOT_FOUND' });
      return f.cmdAs(p.uid, req);
    },
    getBell,
    markBellRead,
    getPrefs,
    savePrefs,
    runDemoDue,
    toggleControl
  };
}

module.exports = { createDemoState, PROFILES };
