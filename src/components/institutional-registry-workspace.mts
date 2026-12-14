import {
  esc,
  header,
  statusBadge,
  statusToneFor,
  techDetails,
  detailFacts,
  formatDatePtBr,
  formatDateTimePtBr,
  icon
} from './design-system.mjs';

export interface CourseCatalogOptionView {
  id: string;
  revision: number;
  name: string;
  shortName: string;
  institution: string;
  campus: string;
  academicUnit: string;
  level: string;
  active: boolean;
  eligibleForIngress: boolean;
  definedEligible: boolean;
  isPrimaryAffiliation: boolean;
  supportsDocumentaryIdentification?: boolean;
}

export interface ChannelView {
  id: string;
  purpose: string;
  type: string;
  label: string;
  value: string | null;
  redacted?: boolean;
  description: string;
  visibility: 'PUBLIC' | 'MEMBERS' | 'BOARD' | 'RESTRICTED';
  active: boolean;
  essential: boolean;
  order: number;
  showInPublic: boolean;
  showInMemberArea: boolean;
  showInCommunications: boolean;
  audienceTypes: string[];
  updatedAt?: number | null;
}

export interface CustomFieldView {
  id: string;
  key: string;
  label: string;
  type: string;
  value: string;
  scope: 'IDENTITY' | 'AFFILIATION';
  tier: string;
  visibility: 'PUBLIC' | 'MEMBERS' | 'BOARD';
  order: number;
  active: boolean;
  description: string;
}

export interface InstitutionalRegistryView {
  schemaVersion: 'institutional-registry-view-v1';
  configured: boolean;
  registryEnabled: boolean;
  publicationEnabled: boolean;
  revision: number;
  policyRevision: number;
  identity: {
    officialName: string;
    officialAcronym: string;
    foundedAt: string;
    institutionalNature: string;
    purposes: string;
    mission: string;
    vision: string;
    values: string;
    slogan: string;
    shortDescription: string;
    institutionalDescription: string;
    logoUrl: string;
    logoAlt: string;
    brandIdentity: {
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      darkColor: string;
      signatureText: string;
    };
  };
  affiliation: {
    university: string;
    universityAcronym: string;
    campus: string;
    institute: string;
    instituteAcronym: string;
    primaryCourseId: string | null;
    otherAffiliations: Array<{id: string; label: string; acronym: string; unitType: string; url: string; notes: string}>;
    municipality: string;
    stateCode: string;
    address: string;
    meetingPlace: string;
    institutionalLinks: Array<{id: string; label: string; url: string; unit: string}>;
    publicVisibility: {
      showAddress: boolean;
      showUniversity: boolean;
      showInstitute: boolean;
      showPrimaryCourse: boolean;
    };
  };
  channels: ChannelView[];
  customFields: CustomFieldView[];
  courses: CourseCatalogOptionView[];
  primaryCourseId: string | null;
  documentaryInstitutions?: string[];
  maskSyntaxHelp?: Record<string, string>;
  warnings?: Array<{code: string; message: string}>;
  history: Array<{
    operationId?: string | null;
    action: string;
    section: string;
    targetId: string;
    actorPersonId?: string;
    roleKey?: string;
    at: number;
    basis?: string;
  }>;
  editingPermissions: {
    canEditEditorialIdentity: boolean;
    canEditConstitutiveIdentity: boolean;
    canManageChannels: boolean;
    canManageBoardChannels: boolean;
    canEditAffiliation: boolean;
    canManageCourses: boolean;
    effectiveRoleKey: string | null;
    substitutionKind: string | null;
    substitutionRequiredHint: boolean;
  };
}

export type RegistryTab = 'identity' | 'channels' | 'affiliation' | 'courses';

export const REGISTRY_TABS: ReadonlyArray<readonly [RegistryTab, string, string]> = [
  ['identity', 'Identidade institucional', 'sprout'],
  ['channels', 'Contatos e canais', 'inbox'],
  ['affiliation', 'Vinculação institucional', 'layers'],
  ['courses', 'Catálogo Acadêmico', 'book']
];

const PURPOSE_LABELS: Record<string, string> = {
  PRINCIPAL_CONTACT: 'Contato institucional principal',
  PUBLIC_SOCIAL: 'Perfil público em rede social',
  WHATSAPP_GENERAL_GROUP: 'Grupo geral de WhatsApp',
  WHATSAPP_MEMBERS_GROUP: 'Grupo de WhatsApp dos membros',
  WHATSAPP_BOARD_GROUP: 'Grupo de WhatsApp da Diretoria',
  ADMISSION_SUPPORT: 'Canal de suporte ao ingresso',
  PUBLIC_SITE: 'Site / página institucional pública',
  PHYSICAL_ADDRESS: 'Endereço institucional físico',
  CUSTOM: 'Outro canal institucional'
};

const CHANNEL_TYPE_LABELS: Record<string, string> = {
  EMAIL: 'E-mail',
  PHONE: 'Telefone',
  WHATSAPP: 'WhatsApp (contato)',
  WHATSAPP_GROUP: 'Grupo de WhatsApp (link restrito)',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  LINKEDIN: 'LinkedIn',
  TIKTOK: 'TikTok',
  YOUTUBE: 'YouTube',
  WEBSITE: 'Site',
  ADDRESS: 'Endereço físico',
  CUSTOM: 'Personalizado'
};

const VISIBILITY_LABELS: Record<string, string> = {
  PUBLIC: 'Público',
  MEMBERS: 'Somente membros',
  BOARD: 'Somente Diretoria',
  RESTRICTED: 'Restrito'
};

const CUSTOM_FIELD_TYPE_LABELS: Record<string, string> = {
  TEXT: 'Texto curto',
  LONG_TEXT: 'Texto longo',
  URL: 'Link HTTPS',
  EMAIL: 'E-mail',
  PHONE: 'Telefone',
  DATE: 'Data',
  NUMBER: 'Número',
  ADDRESS: 'Endereço',
  INSTITUTIONAL_REF: 'Referência institucional'
};

const ROLE_LABELS: Record<string, string> = {
  PRESIDENTE: 'Presidência',
  DIRETOR_ADMINISTRATIVO: 'Diretoria Administrativa',
  VICE_PRESIDENTE: 'Vice-Presidência em exercício',
  DIRETOR_COMUNICACAO: 'Diretoria de Comunicação',
  DEV_ADMIN: 'Administração técnica DEV'
};

function competenceBanner(v: InstitutionalRegistryView): string {
  const p = v.editingPermissions;
  const roleLabel = p.effectiveRoleKey ? (ROLE_LABELS[p.effectiveRoleKey] || p.effectiveRoleKey) : 'Consulta somente leitura';
  const subInfo = p.substitutionKind === 'PRESIDENTIAL_VACANCY'
    ? ' · Exercício por vacância presidencial'
    : p.substitutionKind === 'EXPLICIT_SUBSTITUTION'
      ? ' · Exercício por substituição presidencial regular'
      : '';
  const items: string[] = [];
  if (p.canEditEditorialIdentity) items.push('Identidade editorial e campos personalizados');
  if (p.canEditConstitutiveIdentity) items.push('Correção constitutiva (com fundamento)');
  if (p.canManageChannels) items.push(p.canManageBoardChannels ? 'Canais (inclusive Diretoria)' : 'Canais públicos e de membros');
  if (p.canEditAffiliation) items.push('Vinculação institucional');
  if (p.canManageCourses) items.push('Catálogo acadêmico e máscaras');

  return `<div class="geapa-registry-competence">` +
    `<div>${statusBadge(roleLabel + subInfo, p.effectiveRoleKey ? 'info' : 'neutral')} ` +
    `<span class="geapa-registry-scope">${items.length ? esc(items.join(' · ')) : 'Sem competência de edição cadastral ativa nesta conta.'}</span></div>` +
    (p.substitutionRequiredHint
      ? '<p class="geapa-board-notice" role="status">A Vice-Presidência atua nesta área apenas durante vacância presidencial ou substituição regularmente constituída pelo Core.</p>'
      : '') +
    (!v.registryEnabled ? '<p class="geapa-board-notice" role="status">O editor canônico de identidade encontra-se em modo de consulta. Altere ou habilite o controle no Core antes de gravar alterações.</p>' : '') +
    `</div>`;
}

function renderCustomFieldsBlock(v: InstitutionalRegistryView, scope: 'IDENTITY' | 'AFFILIATION', canEdit: boolean): string {
  const fields = v.customFields.filter(f => f.scope === scope).sort((a, b) => a.order - b.order);
  const effectiveEdit = v.registryEnabled && canEdit && (scope === 'AFFILIATION' ? v.editingPermissions.canEditAffiliation : v.editingPermissions.canEditEditorialIdentity);

  const listHtml = fields.length
    ? `<div class="geapa-record-grid">${fields.map((f, idx) => `<article class="geapa-record" data-custom-field-id="${esc(f.id)}">` +
        `<header class="geapa-record-head"><h4>${esc(f.label)}</h4>${statusBadge(VISIBILITY_LABELS[f.visibility] || f.visibility, f.active ? 'info' : 'neutral')}</header>` +
        `<p class="geapa-record-subid"><code>${esc(f.key)}</code> · ${esc(CUSTOM_FIELD_TYPE_LABELS[f.type] || f.type)}${f.active ? '' : ' · Inativo'}</p>` +
        `<p>${esc(f.value)}</p>` +
        (f.description ? `<p class="geapa-detail-note">${esc(f.description)}</p>` : '') +
        (effectiveEdit
          ? `<footer class="geapa-record-foot"><div class="geapa-registry-row-actions">` +
            `<button type="button" class="secondary-button compact-button" data-registry-cf-edit="${esc(f.id)}">Editar</button>` +
            `<button type="button" class="secondary-button compact-button" data-registry-cf-move="${esc(f.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''} aria-label="Mover ${esc(f.label)} para cima">Subir</button>` +
            `<button type="button" class="secondary-button compact-button" data-registry-cf-move="${esc(f.id)}" data-dir="1" ${idx === fields.length - 1 ? 'disabled' : ''} aria-label="Mover ${esc(f.label)} para baixo">Descer</button>` +
            `<button type="button" class="secondary-button compact-button" data-registry-cf-remove="${esc(f.id)}">Remover</button>` +
            `</div></footer>`
          : '') +
        `</article>`).join('')}</div>`
    : '<p class="empty-state">Nenhum campo complementar cadastrado nesta seção.</p>';

  const addFormHtml = effectiveEdit
    ? `<details class="geapa-registry-builder" data-cf-builder="${esc(scope)}">` +
      `<summary>Adicionar ou atualizar campo personalizado</summary>` +
      `<form data-registry-cf-form data-cf-scope="${esc(scope)}">` +
      `<input type="hidden" name="id" value="">` +
      `<input type="hidden" name="scope" value="${esc(scope)}">` +
      `<div class="geapa-registry-grid-2">` +
      `<label><span>Rótulo de exibição</span><input name="label" maxlength="120" required></label>` +
      `<label><span>Chave técnica (a-z, 0-9, _)</span><input name="key" maxlength="64" pattern="[A-Za-z][A-Za-z0-9_]{1,63}" required placeholder="ex_horario_atendimento"></label>` +
      `<label><span>Tipo de dado</span><select name="type">${Object.entries(CUSTOM_FIELD_TYPE_LABELS).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></label>` +
      `<label><span>Visibilidade</span><select name="visibility"><option value="PUBLIC">Público</option><option value="MEMBERS">Somente membros</option><option value="BOARD">Somente Diretoria</option></select></label>` +
      `<label><span>Valor</span><input name="value" maxlength="500" required></label>` +
      `<label><span>Observação opcional</span><input name="description" maxlength="300"></label>` +
      `</div>` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="active" checked> Campo ativo</label>` +
      `<p class="geapa-detail-note">Campos personalizados ampliam o cadastro sem assumir autoridade de campos essenciais nem criar regras ou permissões.</p>` +
      `<div class="geapa-form-actions"><button type="submit" class="primary-button">Salvar campo</button><button type="button" class="secondary-button" data-registry-cf-reset>Limpar</button></div>` +
      `</form></details>`
    : '';

  return `<section class="geapa-card-section" aria-labelledby="cf-heading-${esc(scope)}">` +
    `<h3 id="cf-heading-${esc(scope)}">Campos personalizados (${scope === 'AFFILIATION' ? 'Vinculação' : 'Identidade'})</h3>` +
    listHtml + addFormHtml + `</section>`;
}

function renderIdentityTab(v: InstitutionalRegistryView): string {
  const id = v.identity;
  const p = v.editingPermissions;
  const disEd = !(v.registryEnabled && p.canEditEditorialIdentity);

  const editorialForm = `<section class="geapa-card-section" aria-labelledby="id-editorial-heading">` +
    `<div class="geapa-section-head"><h3 id="id-editorial-heading">Identidade editorial e marca institucional</h3>${statusBadge('Edição direta', 'info')}</div>` +
    `<p class="geapa-detail-note">Alterações editoriais dispensam conferência coletiva ou justificativa obrigatória. As cores da marca institucional referem-se apenas à representação oficial em e-mails e artefatos, sem alterar os tokens do Design System do Portal.</p>` +
    `<form data-registry-editorial-form class="geapa-registry-form">` +
    `<div class="geapa-registry-grid-2">` +
    `<label><span>Lema / slogan</span><input name="slogan" maxlength="300" ${disEd ? 'disabled' : ''} value="${esc(id.slogan)}"></label>` +
    `<label><span>Assinatura textual institucional</span><input name="signatureText" maxlength="300" ${disEd ? 'disabled' : ''} value="${esc(id.brandIdentity.signatureText)}"></label>` +
    `<label><span>URL pública do logotipo (HTTPS)</span><input name="logoUrl" type="url" maxlength="500" ${disEd ? 'disabled' : ''} value="${esc(id.logoUrl)}" placeholder="https://..."></label>` +
    `<label><span>Texto alternativo do logotipo</span><input name="logoAlt" maxlength="180" ${disEd ? 'disabled' : ''} value="${esc(id.logoAlt)}"></label>` +
    `</div>` +
    `<label><span>Descrição resumida (área pública)</span><textarea name="shortDescription" rows="2" maxlength="600" ${disEd ? 'disabled' : ''}>${esc(id.shortDescription)}</textarea></label>` +
    `<label><span>Descrição institucional</span><textarea name="institutionalDescription" rows="3" maxlength="4000" ${disEd ? 'disabled' : ''}>${esc(id.institutionalDescription)}</textarea></label>` +
    `<div class="geapa-registry-grid-3">` +
    `<label><span>Missão</span><textarea name="mission" rows="3" maxlength="1500" ${disEd ? 'disabled' : ''}>${esc(id.mission)}</textarea></label>` +
    `<label><span>Visão</span><textarea name="vision" rows="3" maxlength="1500" ${disEd ? 'disabled' : ''}>${esc(id.vision)}</textarea></label>` +
    `<label><span>Valores</span><textarea name="values" rows="3" maxlength="1500" ${disEd ? 'disabled' : ''}>${esc(id.values)}</textarea></label>` +
    `</div>` +
    `<fieldset class="geapa-registry-fieldset"><legend>Cores da marca institucional (hex #RRGGBB)</legend><div class="geapa-registry-grid-4">` +
    `<label><span>Primária</span><input name="primaryColor" pattern="^#[0-9a-fA-F]{6}$" ${disEd ? 'disabled' : ''} value="${esc(id.brandIdentity.primaryColor)}"></label>` +
    `<label><span>Secundária</span><input name="secondaryColor" pattern="^#[0-9a-fA-F]{6}$" ${disEd ? 'disabled' : ''} value="${esc(id.brandIdentity.secondaryColor)}"></label>` +
    `<label><span>Realce</span><input name="accentColor" pattern="^#[0-9a-fA-F]{6}$" ${disEd ? 'disabled' : ''} value="${esc(id.brandIdentity.accentColor)}"></label>` +
    `<label><span>Escura</span><input name="darkColor" pattern="^#[0-9a-fA-F]{6}$" ${disEd ? 'disabled' : ''} value="${esc(id.brandIdentity.darkColor)}"></label>` +
    `</div></fieldset>` +
    (!disEd ? `<div class="geapa-form-actions"><button type="submit" class="primary-button">Salvar identidade editorial</button></div>` : '') +
    `</form></section>`;

  const constitutiveSection = `<section class="geapa-card-section" aria-labelledby="id-constitutive-heading">` +
    `<div class="geapa-section-head"><h3 id="id-constitutive-heading">Dados constitutivos e históricos (proteção normativa)</h3>${statusBadge('Protegido por norma', 'earth')}</div>` +
    detailFacts([
      ['Nome oficial', id.officialName || '—'],
      ['Sigla oficial', id.officialAcronym || '—'],
      ['Data de fundação', id.foundedAt ? formatDatePtBr(id.foundedAt) : '—'],
      ['Natureza institucional', id.institutionalNature || '—'],
      ['Finalidades estatutárias/regimentais', id.purposes || '—']
    ]) +
    (v.registryEnabled && p.canEditConstitutiveIdentity
      ? `<details class="geapa-registry-builder" data-constitutive-editor>` +
        `<summary>Corrigir dado constitutivo (exige fundamento institucional)</summary>` +
        `<form data-registry-constitutive-form class="geapa-registry-form">` +
        `<div class="geapa-registry-grid-3">` +
        `<label><span>Nome oficial</span><input name="officialName" maxlength="200" required value="${esc(id.officialName)}"></label>` +
        `<label><span>Sigla oficial</span><input name="officialAcronym" maxlength="40" required value="${esc(id.officialAcronym)}"></label>` +
        `<label><span>Data de fundação</span><input name="foundedAt" type="date" value="${esc(id.foundedAt)}"></label>` +
        `</div>` +
        `<label><span>Natureza institucional</span><textarea name="institutionalNature" rows="2" maxlength="500">${esc(id.institutionalNature)}</textarea></label>` +
        `<label><span>Finalidades</span><textarea name="purposes" rows="3" maxlength="3000">${esc(id.purposes)}</textarea></label>` +
        `<label><span>Fundamentação documental (obrigatória, mín. 10 caracteres)</span><textarea name="basis" rows="2" minlength="10" maxlength="1000" required placeholder="Ex.: Alteração aprovada na AGE de 26/11/2026 / Regimento Interno art. ..."></textarea></label>` +
        `<label class="geapa-checkbox-row"><input type="checkbox" name="confirmBasis" required> Confirmo que esta alteração possui respaldo regimental ou documental válido.</label>` +
        `<div class="geapa-form-actions"><button type="submit" class="primary-button">Confirmar correção constitutiva</button></div>` +
        `</form></details>`
      : '<p class="geapa-detail-note">A alteração de dados constitutivos é reservada à Presidência (ou substituto regular) e à Diretoria Administrativa mediante fundamento documental.</p>') +
    `</section>`;

  return editorialForm + constitutiveSection + renderCustomFieldsBlock(v, 'IDENTITY', p.canEditEditorialIdentity);
}

function renderChannelsTab(v: InstitutionalRegistryView): string {
  const p = v.editingPermissions;
  const canEdit = v.registryEnabled && p.canManageChannels;
  const channels = [...v.channels].sort((a, b) => a.order - b.order);

  const cards = channels.length
    ? `<div class="geapa-record-grid">${channels.map((ch, idx) => {
        const restrictedForActor = ch.redacted === true || (!p.canManageBoardChannels && (ch.visibility === 'BOARD' || ch.visibility === 'RESTRICTED' || ch.purpose === 'WHATSAPP_BOARD_GROUP'));
        const badgeTone = statusToneFor(ch.active ? ch.visibility : 'INATIVO');
        const surfaceTags = [
          ch.showInPublic ? 'Área pública' : '',
          ch.showInMemberArea ? 'Área do membro' : '',
          ch.showInCommunications ? 'Comunicações (' + ch.audienceTypes.map(a => a === 'MEMBRO_EFETIVO' ? 'Efetivos' : 'Ingressantes').join(', ') + ')' : '',
          ch.essential ? 'Canal essencial' : ''
        ].filter(Boolean);
        return `<article class="geapa-record" data-channel-id="${esc(ch.id)}">` +
          `<header class="geapa-record-head"><h4>${esc(ch.label)}</h4>${statusBadge((VISIBILITY_LABELS[ch.visibility] || ch.visibility) + (ch.active ? '' : ' · Inativo'), badgeTone)}</header>` +
          `<p class="geapa-record-subid">${esc(PURPOSE_LABELS[ch.purpose] || ch.purpose)} · ${esc(CHANNEL_TYPE_LABELS[ch.type] || ch.type)}</p>` +
          `<p class="geapa-channel-value">${restrictedForActor ? '<em>Valor restrito ao escopo autorizado (protegido pelo Core)</em>' : `<code>${esc(ch.value || '')}</code>`}</p>` +
          (ch.description ? `<p class="geapa-detail-note">${esc(ch.description)}</p>` : '') +
          `<p class="geapa-detail-note">${surfaceTags.length ? esc(surfaceTags.join(' · ')) : 'Sem projeção externa ativa'}</p>` +
          (canEdit && !restrictedForActor
            ? `<footer class="geapa-record-foot"><div class="geapa-registry-row-actions">` +
              `<button type="button" class="secondary-button compact-button" data-registry-ch-edit="${esc(ch.id)}">Editar</button>` +
              `<button type="button" class="secondary-button compact-button" data-registry-ch-toggle="${esc(ch.id)}" data-next-active="${ch.active ? 'false' : 'true'}">${ch.active ? 'Desativar' : 'Ativar'}</button>` +
              `<button type="button" class="secondary-button compact-button" data-registry-ch-move="${esc(ch.id)}" data-dir="-1" ${idx === 0 ? 'disabled' : ''}>Subir</button>` +
              `<button type="button" class="secondary-button compact-button" data-registry-ch-move="${esc(ch.id)}" data-dir="1" ${idx === channels.length - 1 ? 'disabled' : ''}>Descer</button>` +
              (!ch.essential ? `<button type="button" class="secondary-button compact-button" data-registry-ch-remove="${esc(ch.id)}">Remover</button>` : '') +
              `</div></footer>`
            : '') +
          `</article>`;
      }).join('')}</div>`
    : '<p class="empty-state">Nenhum canal cadastrado.</p>';

  const formHtml = canEdit
    ? `<section class="geapa-card-section" aria-labelledby="ch-editor-heading">` +
      `<h3 id="ch-editor-heading">Adicionar ou editar canal de comunicação</h3>` +
      `<p class="geapa-detail-note">Alterações rotineiras em contatos e links não exigem justificativa. Links de convite de grupos de WhatsApp nunca podem receber visibilidade pública e nunca são incluídos em páginas ou bundles públicos.</p>` +
      `<form data-registry-channel-form class="geapa-registry-form">` +
      `<input type="hidden" name="id" value="">` +
      `<div class="geapa-registry-grid-3">` +
      `<label><span>Finalidade operacional</span><select name="purpose">${Object.entries(PURPOSE_LABELS).map(([k, l]) => (!p.canManageBoardChannels && k === 'WHATSAPP_BOARD_GROUP') ? '' : `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></label>` +
      `<label><span>Tipo de canal</span><select name="type">${Object.entries(CHANNEL_TYPE_LABELS).map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select></label>` +
      `<label><span>Visibilidade</span><select name="visibility"><option value="PUBLIC">Público</option><option value="MEMBERS">Somente membros</option>${p.canManageBoardChannels ? '<option value="BOARD">Somente Diretoria</option><option value="RESTRICTED">Restrito</option>' : ''}</select></label>` +
      `<label><span>Nome de exibição</span><input name="label" maxlength="120" required></label>` +
      `<label><span>Valor, endereço ou link</span><input name="value" maxlength="500" required></label>` +
      `<label><span>Descrição opcional</span><input name="description" maxlength="400"></label>` +
      `</div>` +
      `<div class="geapa-registry-checkbox-group">` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="active" checked> Canal ativo</label>` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="showInPublic"> Exibir na Área Pública</label>` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="showInMemberArea" checked> Exibir na Área do Membro</label>` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="showInCommunications" checked> Usar nas Comunicações / Boas-vindas</label>` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="audienceIngressante" checked> Membro Ingressante</label>` +
      `<label class="geapa-checkbox-row"><input type="checkbox" name="audienceEfetivo" checked> Membro Efetivo</label>` +
      `</div>` +
      `<div class="geapa-form-actions"><button type="submit" class="primary-button">Salvar canal</button><button type="button" class="secondary-button" data-registry-ch-reset>Novo canal</button></div>` +
      `</form></section>`
    : '';

  return `<section class="geapa-card-section" aria-labelledby="ch-list-heading"><div class="geapa-section-head"><h3 id="ch-list-heading">Canais e finalidades institucionais (${channels.length})</h3></div>${cards}</section>${formHtml}`;
}

function renderAffiliationTab(v: InstitutionalRegistryView): string {
  const a = v.affiliation;
  const canEdit = v.registryEnabled && v.editingPermissions.canEditAffiliation;
  const dis = !canEdit;
  const activeCourses = (v.courses || []).filter(c => c.active);
  const linksText = (a.institutionalLinks || []).map(l => l.unit ? `${l.label || ''} | ${l.url || ''} | ${l.unit}` : [l.label || '', l.url || ''].join(' | ')).join('\n');
  const otherText = (a.otherAffiliations || []).map(o => [o.label || '', o.acronym || '', o.unitType || '', o.url || ''].join(' | ')).join('\n');

  return `<section class="geapa-card-section" aria-labelledby="aff-heading">` +
    `<div class="geapa-section-head"><h3 id="aff-heading">Vinculação acadêmica e institucional</h3>${statusBadge(a.universityAcronym || 'UFMT', 'info')}</div>` +
    `<p class="geapa-detail-note">A vinculação institucional do grupo não se confunde com a elegibilidade de cursos para novos ingressos e não duplica funções dinâmicas mantidas em Governança e Diretorias (como o professor coordenador em exercício).</p>` +
    `<form data-registry-affiliation-form class="geapa-registry-form">` +
    `<div class="geapa-registry-grid-3">` +
    `<label><span>Universidade</span><input name="university" maxlength="200" ${dis ? 'disabled' : ''} value="${esc(a.university)}"></label>` +
    `<label><span>Sigla da universidade</span><input name="universityAcronym" maxlength="40" ${dis ? 'disabled' : ''} value="${esc(a.universityAcronym)}"></label>` +
    `<label><span>Câmpus</span><input name="campus" maxlength="180" ${dis ? 'disabled' : ''} value="${esc(a.campus)}"></label>` +
    `<label><span>Instituto / unidade</span><input name="institute" maxlength="200" ${dis ? 'disabled' : ''} value="${esc(a.institute)}"></label>` +
    `<label><span>Sigla do instituto</span><input name="instituteAcronym" maxlength="40" ${dis ? 'disabled' : ''} value="${esc(a.instituteAcronym)}"></label>` +
    `<label><span>Curso de vinculação principal</span><select name="primaryCourseId" ${dis ? 'disabled' : ''}><option value="">Nenhum selecionado</option>${activeCourses.map(c => `<option value="${esc(c.id)}" ${c.id === a.primaryCourseId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>` +
    `<label><span>Município</span><input name="municipality" maxlength="120" ${dis ? 'disabled' : ''} value="${esc(a.municipality)}"></label>` +
    `<label><span>UF</span><input name="stateCode" maxlength="2" ${dis ? 'disabled' : ''} value="${esc(a.stateCode)}"></label>` +
    `<label><span>Local de reuniões</span><input name="meetingPlace" maxlength="240" ${dis ? 'disabled' : ''} value="${esc(a.meetingPlace)}"></label>` +
    `</div>` +
    `<label><span>Endereço institucional oficial</span><input name="address" maxlength="400" ${dis ? 'disabled' : ''} value="${esc(a.address)}"></label>` +
    `<div class="geapa-registry-grid-2">` +
    `<label><span>Links oficiais das unidades (uma linha: Rótulo | URL HTTPS | Unidade)</span><textarea name="institutionalLinksRaw" rows="3" ${dis ? 'disabled' : ''}>${esc(linksText)}</textarea></label>` +
    `<label><span>Outras vinculações (uma linha: Nome | Sigla | Tipo | URL HTTPS)</span><textarea name="otherAffiliationsRaw" rows="3" ${dis ? 'disabled' : ''}>${esc(otherText)}</textarea></label>` +
    `</div>` +
    `<div class="geapa-registry-checkbox-group">` +
    `<label class="geapa-checkbox-row"><input type="checkbox" name="showUniversity" ${dis ? 'disabled' : ''} ${a.publicVisibility.showUniversity ? 'checked' : ''}> Exibir universidade na Área Pública</label>` +
    `<label class="geapa-checkbox-row"><input type="checkbox" name="showInstitute" ${dis ? 'disabled' : ''} ${a.publicVisibility.showInstitute ? 'checked' : ''}> Exibir instituto na Área Pública</label>` +
    `<label class="geapa-checkbox-row"><input type="checkbox" name="showAddress" ${dis ? 'disabled' : ''} ${a.publicVisibility.showAddress ? 'checked' : ''}> Exibir endereço na Área Pública</label>` +
    `<label class="geapa-checkbox-row"><input type="checkbox" name="showPrimaryCourse" ${dis ? 'disabled' : ''} ${a.publicVisibility.showPrimaryCourse ? 'checked' : ''}> Exibir curso principal na Área Pública</label>` +
    `</div>` +
    (!dis
      ? `<label><span>Fundamentação (obrigatória se alterar universidade, câmpus, instituto ou curso principal)</span><input name="basis" maxlength="1000" placeholder="Opcional para ajustes rotineiros de endereço ou links"></label>` +
        `<div class="geapa-form-actions"><button type="submit" class="primary-button">Salvar vinculação institucional</button></div>`
      : '') +
    `</form></section>${renderCustomFieldsBlock(v, 'AFFILIATION', v.editingPermissions.canEditAffiliation)}`;
}

function renderCoursesTab(): string {
  return `<section class="geapa-card-section" aria-labelledby="courses-list-heading">` +
    `<div class="geapa-section-head"><h3 id="courses-list-heading">Catálogo Acadêmico Institucional</h3></div>` +
    `<p class="geapa-detail-note">Gerenciado pela autoridade canônica de cursos e máscaras de RGA. Desativar um curso impede novos ingressos sem desligar membros existentes nem apagar vínculos históricos.</p>` +
    `<div data-registry-courses-mount><p class="geapa-detail-note">Carregando catálogo acadêmico canônico…</p></div>` +
    `</section>`;
}

export function renderRegistryWorkspace(
  v: InstitutionalRegistryView,
  activeTab: RegistryTab = 'identity',
  legacyItemsCount = 0
): string {
  const navTabs = `<nav class="geapa-module-tabs institutional-tabs" role="tablist" aria-label="Subáreas de Identidade e referências institucionais">` +
    REGISTRY_TABS.map(([id, label, iconName]) =>
      `<button type="button" role="tab" data-registry-tab="${id}" aria-selected="${id === activeTab ? 'true' : 'false'}">${icon(iconName, 16)} <span>${esc(label)}</span></button>`
    ).join('') + `</nav>`;

  const body = activeTab === 'identity'
    ? renderIdentityTab(v)
    : activeTab === 'channels'
      ? renderChannelsTab(v)
      : activeTab === 'affiliation'
        ? renderAffiliationTab(v)
        : renderCoursesTab();

  const historyPairs: Array<[string, string]> = v.history.slice(0, 15).map(ev => [
    `${ev.action} · ${ev.section} (${formatDateTimePtBr(ev.at)})`,
    `${ev.roleKey || ev.actorPersonId || 'Sistema'}${ev.basis ? ' — ' + ev.basis : ''}`
  ]);

  const historyDrawer = historyPairs.length
    ? techDetails(`Histórico recente de alterações (${v.history.length})`, historyPairs)
    : '';

  return `<div class="geapa-pattern geapa-pattern-list institutional-registry-workspace" data-registry-workspace data-registry-revision="${v.revision}" data-policy-revision="${v.policyRevision}">` +
    header(
      'Identidade e referências institucionais',
      `Fonte canônica do Core (revisão ${v.revision})${v.publicationEnabled ? ' · Projeção pública habilitada' : ' · Edição interna'}.`,
      '<button type="button" data-institutional-refresh>Atualizar consulta</button><button type="button" data-registry-recover>Consultar último envio</button>'
    ) +
    competenceBanner(v) +
    navTabs +
    `<div data-registry-feedback role="status" aria-live="polite"></div>` +
    body +
    historyDrawer +
    (legacyItemsCount > 0
      ? `<details class="geapa-tech-details"><summary>Referências documentais legadas importadas (${legacyItemsCount})</summary><p class="geapa-detail-note">Os itens legados das antigas planilhas foram mantidos apenas como referência documental histórica. O cadastro canônico acima é a única autoridade operacional.</p></details>`
      : '') +
    `</div>`;
}
