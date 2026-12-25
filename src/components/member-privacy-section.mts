import {
  esc,
  icon,
  callout,
  statusBadge,
  statusToneFor,
  confirmAdministrative,
  emptyState,
  detailFacts,
  techDetails,
  formatDatePtBr,
  formatDateTimePtBr
} from './design-system.mjs';
import {
  downloadPrivacyExportJson,
  executePrivacyWriteWithJournal,
  type PrivacySelfSummary
} from './privacy-self-client.mjs';
import type {
  PrivacyGovernanceSelfResponse,
  TitularRequestRecord,
  TitularRequestType
} from './privacy-governance-client.mjs';

const CATEGORY_LABELS: Array<{ key: keyof PrivacySelfSummary['communicationPreferences']['categories']; label: string }> = [
  { key: 'ACADEMIC_EVENTS', label: 'Eventos acadêmicos, simpósios e palestras' },
  { key: 'OPPORTUNITIES_AND_PARTNERSHIPS', label: 'Oportunidades, estágios e parcerias' },
  { key: 'INSTITUTIONAL_NEWS', label: 'Boletins e comunicados institucionais gerais' },
  { key: 'ALUMNI_AND_RECOGNITION', label: 'Relacionamento e notícias para egressos' }
];

const CHANNEL_LABELS: Array<{ key: keyof PrivacySelfSummary['communicationPreferences']['channels']; label: string }> = [
  { key: 'email', label: 'E-mail de contato' },
  { key: 'portal', label: 'Avisos no Portal GEAPA' },
  { key: 'phoneWhatsapp', label: 'Telefone / WhatsApp' }
];

function imageStatusLabel(state: PrivacySelfSummary['imageAuthorization']['effectiveState']): string {
  switch (state) {
    case 'GRANTED':
      return 'Autorizado pelo titular';
    case 'DECLINED':
      return 'Não autorizado';
    case 'REVOKED':
      return 'Revogado pelo titular';
    default:
      return 'Sem manifestação registrada';
  }
}

function presentationStatusLabel(status: PrivacySelfSummary['presentationAuthorizations'][number]['effectiveStatus']): string {
  switch (status) {
    case 'AUTHORIZED':
      return 'Disponibilização autorizada';
    case 'REVOKED':
      return 'Revogada pelo titular';
    case 'DECLINED':
      return 'Não autorizada';
    default:
      return 'Não aplicável';
  }
}

const TITULAR_REQUEST_LABELS: Record<TitularRequestType, string> = {
  ACCESS: 'Acesso ou confirmação de tratamento (Art. 18, I e II)',
  CORRECTION: 'Correção de dados (reaproveita fluxo de correção quando aplicável)',
  OPPOSITION: 'Oposição ao tratamento (Art. 18, §2º)',
  REVOCATION: 'Revogação de consentimento (Art. 18, IX)',
  TREATMENT_INFO: 'Informação sobre tratamento e compartilhamento',
  BLOCK_OR_ANONYMIZATION: 'Bloqueio ou anonimização de dados',
  ELIMINATION: 'Solicitação de eliminação (sujeita à retenção legal/RET-01..08)',
  PORTABILITY_EXPORT: 'Portabilidade / exportação estruturada',
  OTHER_LGPD: 'Outro direito do titular (LGPD)'
};

const TITULAR_STATUS_LABELS: Record<string, string> = {
  RECEBIDA: 'Recebida',
  EM_TRIAGEM: 'Em triagem',
  EM_ANALISE: 'Em análise',
  AGUARDANDO_COMPLEMENTO: 'Aguardando complemento',
  ENCAMINHADA_FLUXO_EXISTENTE: 'Encaminhada a fluxo existente',
  RESPONDIDA: 'Respondida',
  ENCERRADA: 'Encerrada'
};

const TITULAR_OUTCOME_LABELS: Record<string, string> = {
  PENDENTE: 'Em análise',
  DEFERIDA: 'Deferida',
  PARCIALMENTE_DEFERIDA: 'Parcialmente deferida',
  INDEFERIDA_FUNDAMENTADA: 'Indeferida fundamentadamente',
  REDIRECIONADA_AUTOGESTAO: 'Redirecionada para autogestão',
  ARQUIVADA_SEM_IDENTIFICACAO: 'Arquivada por identificação insuficiente'
};

export type PrivacySettingsScope = 'all' | 'communications' | 'privacy' | 'my-data';

interface PrivacySelfCacheEntry {
  sessionKey: string;
  summary: PrivacySelfSummary;
  requestsState: { data?: PrivacyGovernanceSelfResponse | null; errorCode?: string | undefined; message?: string | undefined };
  fetchedAt: number;
}

let privacyCacheGeneration = 0;
let privacySelfCache: PrivacySelfCacheEntry | null = null;
let privacyInFlight: { generation: number; sessionKey: string; promise: Promise<{ summaryAnswer: { ok: boolean; data?: unknown; message?: string; errorCode?: string }; requestsState: PrivacySelfCacheEntry['requestsState'] }> } | null = null;

/** Limpa imediatamente o cache de privacidade e descarta respostas em voo de sessões anteriores. */
export function clearPrivacySelfCache(): void {
  privacyCacheGeneration += 1;
  privacySelfCache = null;
  privacyInFlight = null;
}

function renderRequestsBlock(
  reqState: { data?: PrivacyGovernanceSelfResponse | null; errorCode?: string | undefined; message?: string | undefined } = {}
): string {
  if (reqState.errorCode === 'PILOT_DISABLED') {
    return `
      <article class="geapa-profile-card privacy-self-card privacy-self-card--wide" data-privacy-block="requests">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('clipboard', 16)} Solicitações formais ao titular (LGPD, art. 18)</h4>
            <p class="section-note">Protocolo interno ainda em ativação controlada neste ambiente.</p>
          </div>
          ${statusBadge('Canal institucional oficial', statusToneFor('OPEN', 'common'))}
        </div>
        ${callout({
          tone: statusToneFor('OPEN', 'common'),
          title: 'Atendimento via canal institucional',
          message: 'Para protocolar solicitações de direitos do titular (acesso, correção, oposição, bloqueio ou eliminação), utilize secretaria.geapaufmt@gmail.com ou as ferramentas de autogestão já disponíveis neste painel.'
        })}
      </article>
    `;
  }
  const reqData = reqState.data;
  if (!reqData) {
    return `
      <article class="geapa-profile-card privacy-self-card privacy-self-card--wide" data-privacy-block="requests">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('clipboard', 16)} Solicitações formais ao titular (LGPD, art. 18)</h4>
            <p class="section-note">${esc(reqState.message || 'Consulte suas solicitações ou acione secretaria.geapaufmt@gmail.com.')}</p>
          </div>
        </div>
      </article>
    `;
  }
  const requests = Array.isArray(reqData.requests) ? reqData.requests : [];
  return `
    <article class="geapa-profile-card privacy-self-card privacy-self-card--wide" data-privacy-block="requests">
      <div class="privacy-self-card-head">
        <div>
          <h4>${icon('clipboard', 16)} Minhas solicitações LGPD e protocolo administrativo</h4>
          <p class="section-note">Utilize este protocolo quando a demanda exigir análise administrativa. Correções cadastrais ordinárias e preferências continuam disponíveis nos fluxos próprios.</p>
        </div>
        ${statusBadge(`${requests.length} protocolo(s)`, statusToneFor(requests.length ? 'RECEBIDA' : 'NOT_APPLICABLE', 'privacy'))}
      </div>
      ${callout({
        tone: statusToneFor('OPEN', 'common'),
        title: 'Reaproveitamento dos fluxos já existentes',
        message: `${reqData.existingFlows?.profileCorrectionHint || 'Correções cadastrais possuem fluxo próprio neste perfil.'} ${reqData.existingFlows?.privacySelfHint || ''} Pedidos de eliminação são analisados individualmente conforme critérios de retenção (sem exclusão física automática).`
      })}
      <form class="privacy-gov-form" data-privacy-request-form>
        <div class="privacy-gov-form-grid">
          <label>Tipo de solicitação (Art. 18)
            <select name="requestType" required>
              ${(Object.keys(TITULAR_REQUEST_LABELS) as TitularRequestType[]).map(k => `<option value="${k}">${esc(TITULAR_REQUEST_LABELS[k])}</option>`).join('')}
            </select>
          </label>
          <label>Formato / prazo (Art. 19)
            <select name="deadlineMode">
              <option value="COMPLETE_15_DAYS">Declaração completa (até 15 dias)</option>
              <option value="SIMPLIFIED_IMMEDIATE">Formato simplificado imediato (acesso/informação)</option>
              <option value="OTHER_RIGHT_15_DAYS">Demais direitos (referência 15 dias)</option>
            </select>
          </label>
          <label>Fluxo relacionado
            <select name="reusedExistingFlow">
              <option value="NONE">Atendimento administrativo específico</option>
              <option value="PRIVACY_SELF_HUB">Complemento de autogestão em Configurações</option>
              <option value="PROFILE_CORRECTION">Relacionada à Correção Cadastral</option>
              <option value="DOCUMENT_MANIFESTATION">Relacionada a Manifestação Documental</option>
            </select>
          </label>
          <label>Canal preferencial de resposta (opcional)
            <input type="text" name="preferredChannel" maxlength="140" placeholder="Seu e-mail de cadastro ou secretaria.geapaufmt@gmail.com" />
          </label>
          <label>Referência prévia (opcional)
            <input type="text" name="linkedFlowRef" maxlength="120" placeholder="Ex.: protocolo ou solicitação anterior" />
          </label>
        </div>
        <label>Descrição objetiva da solicitação (não insira CPF completo nem documentos anexos)
          <textarea name="subjectSummary" rows="2" required minlength="10" maxlength="1000" placeholder="Descreva o pedido de exercício de direitos nos termos da LGPD."></textarea>
        </label>
        <div class="privacy-self-actions">
          <button type="submit" class="primary-button compact-button" data-privacy-req-submit>${icon('fileCheck', 15)} Registrar solicitação (Art. 18)</button>
        </div>
      </form>
      ${requests.length ? `
        <div class="privacy-legal-bases">
          <p class="privacy-subheading">Histórico dos seus protocolos</p>
          <ul class="privacy-history-list">
            ${requests.map((r: TitularRequestRecord) => `
              <li>
                <strong>${esc(r.protocolCode)}</strong> — ${esc(TITULAR_REQUEST_LABELS[r.requestType] || r.requestType)}
                · ${statusBadge(TITULAR_STATUS_LABELS[r.status] || r.status, statusToneFor(r.status, 'privacy'))}
                <br><small>Recebida em ${esc(formatDatePtBr(r.receivedAt))} · Prazo previsto: ${esc(formatDatePtBr(r.deadlineAt))}</small>
                ${r.decisionOutcome && r.decisionOutcome !== 'PENDENTE' ? `<br><small>Desfecho: ${esc(TITULAR_OUTCOME_LABELS[r.decisionOutcome] || r.decisionOutcome)}${r.responseSummary ? ` — ${esc(r.responseSummary)}` : ''}</small>` : ''}
              </li>
            `).join('')}
          </ul>
        </div>
      ` : '<p class="section-note">Nenhuma solicitação administrativa protocolada por sua conta até o momento.</p>'}
    </article>
  `;
}

export function renderMemberPrivacyHtml(
  data: PrivacySelfSummary,
  focusSection = '',
  requestsState: { data?: PrivacyGovernanceSelfResponse | null; errorCode?: string | undefined; message?: string | undefined } = {},
  options: { scope?: PrivacySettingsScope; showHeader?: boolean; heading?: string } = {}
): string {
  const scope: PrivacySettingsScope = options.scope || 'all';
  const showHeader = options.showHeader !== false;
  const headingText = options.heading || 'Privacidade e Meus Dados';
  const dir = data.directoryPreferences;
  const img = data.imageAuthorization;
  const comm = data.communicationPreferences;
  const trans = data.transparency;
  const isEgress = data.subject?.state === 'EGRESSO';

  const dirBadge = dir.hidden
    ? statusBadge('Oculto pelo titular', statusToneFor('HIDDEN', 'privacy'))
    : dir.publicListed
      ? statusBadge('Visível no diretório público', statusToneFor('VISIBLE', 'privacy'))
      : dir.eligibleForPublicDirectory
        ? statusBadge('Visível quando publicado', statusToneFor('ELIGIBLE', 'privacy'))
        : statusBadge('Não projetado neste vínculo', statusToneFor('NOT_PROJECTED', 'privacy'));

  const imgBadge = statusBadge(imageStatusLabel(img.effectiveState), statusToneFor(img.effectiveState, 'privacy'));
  const phoneBlocked = comm.phonePresent && !comm.canUsePhoneWhatsapp;
  const includedList = Array.isArray(trans?.exportCoverage?.included) ? trans.exportCoverage.included : [];
  const adminList = Array.isArray(trans?.exportCoverage?.administrativeHandlingRequired) ? trans.exportCoverage.administrativeHandlingRequired : [];
  const retentionList = Array.isArray(trans?.retentionSummary) ? trans.retentionSummary : [];

  const includePrivacy = scope === 'all' || scope === 'privacy';
  const includeComms = scope === 'all' || scope === 'communications';
  const includeMyData = scope === 'all' || scope === 'my-data';

  const headerHtml = showHeader
    ? `<div class="privacy-self-header">
        <div>
          <h3 class="profile-section-title" id="privacy-my-data-heading">${icon('shield', 18)} ${esc(headingText)}</h3>
          <p class="section-note">Autogestão de visibilidade, consentimentos específicos, comunicações facultativas e direitos do titular (LGPD, art. 18).</p>
        </div>
        ${isEgress ? statusBadge('Consulta de egresso (somente leitura cadastral)', statusToneFor('EGRESSO', 'membership')) : ''}
      </div>`
    : (isEgress ? `<div class="privacy-self-header">${statusBadge('Consulta de egresso (somente leitura cadastral)', statusToneFor('EGRESSO', 'membership'))}</div>` : '');

  const egressCallout = isEgress
    ? callout({ tone: statusToneFor('OPEN', 'common'), title: 'Acesso de membro egresso', message: 'Seu vínculo atual é de Egresso. A edição cadastral ordinária de membro ativo não está habilitada, mas você mantém acesso integral aos seus dados pessoais, revogações, preferências de comunicação e exportação conforme a LGPD.' })
    : '';

  const directoryBlockHtml = includePrivacy ? `
      <article class="geapa-profile-card privacy-self-card" data-privacy-block="directory">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('users', 16)} Visibilidade no diretório público</h4>
            <p class="section-note">Controle se seu perfil institucional e foto podem constar nas páginas públicas autorizadas.</p>
          </div>
          ${dirBadge}
        </div>
        <div class="privacy-self-controls">
          <label class="privacy-check-row">
            <input type="checkbox" data-privacy-dir-hidden ${dir.hidden ? 'checked' : ''} />
            <span>Ocultar meu perfil da área pública (Membros / Diretoria)</span>
          </label>
          <label class="privacy-check-row">
            <input type="checkbox" data-privacy-dir-photo-revoked ${dir.photoRevoked ? 'checked' : ''} />
            <span>Não divulgar minha fotografia institucional no diretório público</span>
          </label>
        </div>
        <div class="privacy-self-actions">
          <button type="button" class="primary-button compact-button" data-privacy-dir-save>Salvar visibilidade no diretório</button>
        </div>
        ${techDetails('Detalhes técnicos do diretório', [
          ['Esquema', dir.schemaVersion || 'Não configurado'],
          ['Revisão', dir.revision],
          ['Elegível neste vínculo', dir.eligibleForPublicDirectory ? 'Sim' : 'Não']
        ])}
      </article>

      <article class="geapa-profile-card privacy-self-card" data-privacy-block="image">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('camera', 16)} Autorização de uso de imagem</h4>
            <p class="section-note">Manifestação facultativa distinta do ingresso. Alterações posteriores registram novo histórico sem apagar o termo de ingresso.</p>
          </div>
          ${imgBadge}
        </div>
        ${img.onboardingHistory.length ? `
          <div class="privacy-history-block">
            <p class="privacy-subheading">Registro histórico no ingresso (preservado)</p>
            <ul class="privacy-history-list">
              ${img.onboardingHistory.map(h => `
                <li>
                  <strong>${esc(h.state === 'GRANTED' ? 'Autorizado no ingresso' : 'Não autorizado no ingresso')}</strong>
                  · ${esc(formatDateTimePtBr(h.at, 'Data não informada'))}
                  ${h.termVersion ? ` · Versão ${esc(h.termVersion)}` : ''}
                </li>
              `).join('')}
            </ul>
          </div>
        ` : '<p class="section-note">Nenhum registro de imagem coletado no ingresso para esta conta.</p>'}
        ${img.postOnboardingHistory.length ? `
          <div class="privacy-history-block">
            <p class="privacy-subheading">Histórico posterior de manifestações</p>
            <ul class="privacy-history-list">
              ${img.postOnboardingHistory.slice(0, 5).map(h => `
                <li>
                  <strong>${esc(imageStatusLabel(h.decision))}</strong>
                  · ${esc(formatDateTimePtBr(h.at, 'Data não informada'))}
                </li>
              `).join('')}
            </ul>
          </div>
        ` : ''}
        <div class="privacy-self-actions">
          ${img.canRevoke ? `<button type="button" class="secondary-button compact-button" data-privacy-img-decision="REVOKED">${icon('xCircle', 15)} Revogar autorização de imagem</button>` : ''}
          ${img.canGrant ? `<button type="button" class="secondary-button compact-button" data-privacy-img-decision="GRANTED">${icon('checkCircle', 15)} Autorizar uso de imagem</button>` : ''}
          ${img.canDecline ? `<button type="button" class="secondary-button compact-button" data-privacy-img-decision="DECLINED">Registrar recusa</button>` : ''}
        </div>
      </article>

      <article class="geapa-profile-card privacy-self-card privacy-self-card--wide" data-privacy-block="presentations">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('fileCheck', 16)} Disponibilização pública de apresentações</h4>
            <p class="section-note">Revogar a disponibilização pública de uma apresentação remove sua projeção pública imediatamente, sem afetar outras apresentações suas.</p>
          </div>
        </div>
        ${data.presentationAuthorizationsTruncated ? callout({ tone: statusToneFor('OPEN', 'common'), title: 'Listagem resumida de apresentações', message: 'Foram carregadas apenas as submissões dentro do limite de leitura da sessão. Para histórico completo de apresentações, contate secretaria.geapaufmt@gmail.com.' }) : ''}
        ${data.presentationAuthorizations.length ? `
          <div class="privacy-pres-list">
            ${data.presentationAuthorizations.map(p => {
              const subStateLabel = p.isPublishedSubmission
                ? 'Submissão publicada'
                : p.isCurrentSubmission === false
                  ? 'Submissão anterior'
                  : 'Submissão atual';
              return `
                <div class="privacy-pres-item" data-submission-id="${esc(p.submissionId)}">
                  <div class="privacy-pres-main">
                    <div>
                      <strong>${esc(p.title)}</strong>
                      <p class="section-note">Ciclo ${esc(p.cycleId)} · Manifestação em ${esc(formatDateTimePtBr(p.recordedAt, 'Data não informada'))}${p.versionNumber ? ` · Versão ${esc(p.versionNumber)}` : ''} · ${esc(subStateLabel)}</p>
                      ${p.revokedAt ? `<p class="section-note">Revogada em ${esc(formatDateTimePtBr(p.revokedAt))}${p.revocationId ? ` · Registro ${esc(p.revocationId.slice(0, 8))}` : ''}</p>` : ''}
                    </div>
                    ${statusBadge(presentationStatusLabel(p.effectiveStatus), statusToneFor(p.effectiveStatus, 'privacy'))}
                  </div>
                  ${p.canRevoke ? `
                    <div class="privacy-self-actions">
                      <button type="button" class="secondary-button compact-button" data-privacy-pres-revoke="${esc(p.submissionId)}" data-presentation-id="${esc(p.presentationId)}" data-presentation-title="${esc(p.title)}">
                        ${icon('xCircle', 15)} Revogar disponibilização pública
                      </button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        ` : emptyState({ title: 'Nenhuma submissão aplicável encontrada', description: 'Nenhuma submissão de apresentação com manifestação de disponibilização pública foi registrada.', iconName: 'fileText' })}
      </article>
  ` : '';

  const commsBlockHtml = includeComms ? `
      <article class="geapa-profile-card privacy-self-card privacy-self-card--wide ${focusSection === 'privacidade' ? 'is-focused' : ''}" data-privacy-block="communications">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('bell', 16)} Preferências de comunicações facultativas</h4>
            <p class="section-note">${esc(comm.essentialNotice)}</p>
          </div>
          ${statusBadge(comm.optionalEnabled ? 'Facultativas ativas' : 'Somente essenciais', statusToneFor(comm.optionalEnabled ? 'OPT_IN' : 'ESSENTIAL_ONLY', 'privacy'))}
        </div>

        ${phoneBlocked ? callout({ tone: statusToneFor('HISTORICAL_UNCONFIRMED', 'privacy'), title: 'Telefone aguardando confirmação do titular', message: `O telefone cadastrado (${esc(data.subject.phone || 'não informado')}) está bloqueado para comunicações facultativas até confirmação explícita.` }) : ''}
        ${phoneBlocked && data.subject.phone ? `
          <div class="privacy-self-actions">
            <button type="button" class="secondary-button compact-button" data-privacy-phone-confirm>${icon('checkCircle', 15)} Confirmar ${esc(data.subject.phone)} para comunicações</button>
          </div>
        ` : ''}

        <div class="privacy-self-controls">
          <label class="privacy-check-row privacy-check-master">
            <input type="checkbox" data-privacy-comm-master ${comm.optionalEnabled ? 'checked' : ''} />
            <span>Desejo receber comunicações facultativas do GEAPA (posso alterar ou revogar a qualquer momento)</span>
          </label>
          <div class="privacy-comm-columns">
            <fieldset class="privacy-fieldset">
              <legend>Categorias facultativas</legend>
              ${CATEGORY_LABELS.map(c => `
                <label class="privacy-check-row">
                  <input type="checkbox" data-privacy-comm-cat="${esc(c.key)}" ${comm.categories[c.key] ? 'checked' : ''} ${!comm.optionalEnabled ? 'disabled' : ''} />
                  <span>${esc(c.label)}</span>
                </label>
              `).join('')}
            </fieldset>
            <fieldset class="privacy-fieldset">
              <legend>Canais permitidos</legend>
              ${CHANNEL_LABELS.map(ch => {
                const blockedPhone = ch.key === 'phoneWhatsapp' && !comm.canUsePhoneWhatsapp;
                return `
                  <label class="privacy-check-row ${blockedPhone ? 'is-locked' : ''}">
                    <input type="checkbox" data-privacy-comm-chan="${esc(ch.key)}" ${comm.channels[ch.key] ? 'checked' : ''} ${(!comm.optionalEnabled || blockedPhone) ? 'disabled' : ''} />
                    <span>${esc(ch.label)}${blockedPhone ? ' (bloqueado até confirmação do número)' : ''}</span>
                  </label>
                `;
              }).join('')}
            </fieldset>
          </div>
        </div>
        <div class="privacy-self-actions">
          <button type="button" class="primary-button compact-button" data-privacy-comm-save>Salvar preferências de comunicação</button>
        </div>
      </article>
  ` : '';

  const myDataBlockHtml = includeMyData ? `
      <article class="geapa-profile-card privacy-self-card privacy-self-card--wide" data-privacy-block="transparency">
        <div class="privacy-self-card-head">
          <div>
            <h4>${icon('lock', 16)} Transparência e Direitos do Titular (LGPD, art. 18)</h4>
            <p class="section-note">Controlador: ${esc(trans.controller)} · Canal oficial de atendimento: ${esc(trans.officialChannel)}</p>
          </div>
        </div>
        ${detailFacts([
          ['Exportação estruturada imediata', `${includedList.length} categorias de registros próprios (JSON)`],
          ['Demandas administrativas (e-mail oficial)', trans.officialChannel],
          ['Prazo legal (LGPD, art. 19)', trans.legalResponseNotice]
        ])}
        <div class="privacy-coverage-grid">
          <div class="privacy-coverage-box">
            <p class="privacy-subheading">${icon('checkCircle', 15)} Cobertura na autogestão e exportação JSON</p>
            <ul class="privacy-plain-list">
              ${includedList.map(item => `<li>${esc(item)}</li>`).join('')}
            </ul>
          </div>
          <div class="privacy-coverage-box">
            <p class="privacy-subheading">${icon('info', 15)} Atendimento administrativo pelo canal oficial</p>
            <ul class="privacy-plain-list">
              ${adminList.map(item => `<li>${esc(item)}</li>`).join('')}
            </ul>
            <p class="section-note">${esc(trans.autoDeletionNotice)}</p>
          </div>
        </div>
        <div class="privacy-legal-bases">
          <p class="privacy-subheading">Critérios de retenção e eliminação institucional</p>
          <ul class="privacy-plain-list">
            ${retentionList.map(r => `<li><strong>${esc(r.code)} — ${esc(r.label)}:</strong> ${esc(r.policy)}</li>`).join('')}
          </ul>
        </div>
        <div class="privacy-self-actions">
          <button type="button" class="primary-button compact-button" data-privacy-export>${icon('fileText', 16)} Exportar meus dados (JSON)</button>
        </div>
      </article>
      ${renderRequestsBlock(requestsState)}
  ` : '';

  return `
    ${headerHtml}
    ${egressCallout}
    <div class="privacy-self-feedback" role="status" aria-live="polite" data-privacy-feedback></div>
    <div class="privacy-self-grid">
      ${directoryBlockHtml}
      ${commsBlockHtml}
      ${myDataBlockHtml}
    </div>
  `;
}

export function mountMemberPrivacyCategory(
  target: HTMLElement | null,
  options: {
    scope: PrivacySettingsScope;
    isCurrent?: () => boolean;
    focusSection?: string;
    onProfileSync?: () => Promise<void> | void;
    getSessionKey?: () => string;
    showHeader?: boolean;
    heading?: string;
  }
): () => void {
  return mountMemberPrivacySection(target, options);
}

export function mountMemberPrivacySection(
  target: HTMLElement | null,
  options: {
    scope?: PrivacySettingsScope;
    isCurrent?: () => boolean;
    focusSection?: string;
    onProfileSync?: () => Promise<void> | void;
    getSessionKey?: () => string;
    showHeader?: boolean;
    heading?: string;
  } = {}
): () => void {
  if (!target) return () => {};
  const scope: PrivacySettingsScope = options.scope || 'all';
  const showHeader = options.showHeader !== false;
  const headingText = options.heading || 'Privacidade e Meus Dados';
  const isCurrent = options.isCurrent || (() => true);
  const startGen = privacyCacheGeneration;
  let liveGen = startGen;
  let active = true;
  let loading = false;
  let latestData: PrivacySelfSummary | null = null;
  let latestRequestsState: { data?: PrivacyGovernanceSelfResponse | null; errorCode?: string | undefined; message?: string | undefined } = {};
  let focusPending = options.focusSection === 'privacidade';

  const section = document.createElement('section');
  section.className = showHeader ? 'geapa-profile-card privacy-self-host' : 'privacy-self-host privacy-self-host--bare';
  section.id = scope === 'all' ? 'privacy-my-data-section' : `privacy-settings-${scope}`;
  section.setAttribute('aria-label', headingText);
  const titleHtml = showHeader ? `<h3 class="profile-section-title">${icon('shield', 18)} ${esc(headingText)}</h3>` : '';
  section.innerHTML = `${titleHtml}<p class="section-note">Carregando controles…</p>`;
  target.append(section);

  const valid = () => active && liveGen === privacyCacheGeneration && isCurrent() && target.contains(section);
  const host = globalThis as unknown as {
    PortalDevContext?: { identityScope?: string | null };
    PortalGeapaConfig?: { firebase?: { projectId?: string } };
    PortalGeapaApi?: {
      apiGet: (r: string, p?: Record<string, unknown>) => Promise<{ ok: boolean; data?: unknown; message?: string; errorCode?: string }>;
      apiPost: (r: string, p?: Record<string, unknown>) => Promise<{ ok: boolean; data?: unknown; message?: string; errorCode?: string }>;
    };
  };
  const currentSessionKey = () =>
    options.getSessionKey?.() ||
    latestData?.subject?.idPessoa ||
    host.PortalDevContext?.identityScope ||
    'session';

  function runWrite(slot: string, route: string, intentBody: Record<string, unknown>) {
    const projectScope =
      host.PortalGeapaConfig?.firebase?.projectId ||
      (typeof location !== 'undefined' && location.host ? location.host : 'portal');
    const personScope = latestData?.subject?.idPessoa;
    const scopeKey = personScope
      ? `${projectScope}:${personScope}`
      : host.PortalDevContext?.identityScope || 'session';
    return executePrivacyWriteWithJournal({
      scopeKey,
      slot,
      route,
      intentBody,
      invoke: (targetRoute, body) =>
        host.PortalGeapaApi!.apiPost(targetRoute, { payload: JSON.stringify(body) })
    });
  }

  function setFeedback(text: string, isError = false): void {
    const fb = section.querySelector<HTMLElement>('[data-privacy-feedback]');
    if (!fb) return;
    fb.textContent = text;
    fb.dataset.state = isError ? 'error' : 'ready';
  }

  function bindHandlers(): void {
    if (!latestData) return;
    const data = latestData;

    const dirSave = section.querySelector<HTMLButtonElement>('[data-privacy-dir-save]');
    dirSave?.addEventListener('click', async () => {
      const hiddenEl = section.querySelector<HTMLInputElement>('[data-privacy-dir-hidden]');
      const photoRevEl = section.querySelector<HTMLInputElement>('[data-privacy-dir-photo-revoked]');
      if (!hiddenEl || !photoRevEl || !host.PortalGeapaApi) return;
      dirSave.disabled = true;
      setFeedback('Salvando preferências de visibilidade no diretório…');
      try {
        const answer = await runWrite('directory', '/privacidade/preferencias', {
          directoryPreferences: {
            expectedRevision: data.directoryPreferences.revision,
            hidden: hiddenEl.checked,
            photoRevoked: photoRevEl.checked
          }
        });
        if (!valid()) return;
        if (!answer?.ok) {
          setFeedback(answer?.message || 'Não foi possível salvar a visibilidade do diretório.', true);
          dirSave.disabled = false;
          return;
        }
        document.dispatchEvent(new CustomEvent('portal:privacy-self-updated', { detail: { scope: 'directory', data: answer.data } }));
        await load(answer.reconciledPrior ? 'Operação pendente anterior confirmada e diretório atualizado.' : 'Preferências do diretório atualizadas.', true);
        await options.onProfileSync?.();
      } catch {
        if (valid()) {
          setFeedback('Não foi possível salvar as preferências do diretório. Tente novamente.', true);
          dirSave.disabled = false;
        }
      }
    });

    section.querySelectorAll<HTMLButtonElement>('[data-privacy-img-decision]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const decision = btn.dataset.privacyImgDecision as 'GRANTED' | 'DECLINED' | 'REVOKED' | undefined;
        if (!decision || !host.PortalGeapaApi) return;
        if (decision === 'REVOKED') {
          const ok = await confirmAdministrative({
            title: 'Revogar autorização de uso de imagem',
            message: 'Você deseja revogar a autorização facultativa de uso de imagem? O registro de ingresso será preservado para fins históricos, passando a vigorar sua revogação a partir deste momento.',
            confirmLabel: 'Confirmar revogação',
            cancelLabel: 'Manter autorização'
          });
          if (!ok || !valid()) return;
        }
        btn.disabled = true;
        setFeedback('Registrando manifestação sobre uso de imagem…');
        try {
          const answer = await runWrite('image', '/privacidade/imagem', {
            decision,
            expectedRevision: data.imageAuthorization.revision
          });
          if (!valid()) return;
          if (!answer?.ok) {
            setFeedback(answer?.message || 'Não foi possível registrar a manifestação.', true);
            btn.disabled = false;
            return;
          }
          document.dispatchEvent(new CustomEvent('portal:privacy-self-updated', { detail: { scope: 'image', data: answer.data } }));
          await load(answer.reconciledPrior ? 'Operação pendente anterior confirmada e histórico atualizado.' : 'Manifestação de uso de imagem registrada.', true);
        } catch {
          if (valid()) {
            setFeedback('Não foi possível registrar a manifestação de imagem. Tente novamente.', true);
            btn.disabled = false;
          }
        }
      });
    });

    section.querySelectorAll<HTMLButtonElement>('[data-privacy-pres-revoke]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const submissionId = btn.dataset.privacyPresRevoke || '';
        const presentationId = btn.dataset.presentationId || '';
        const title = btn.dataset.presentationTitle || 'Apresentação';
        if (!submissionId || !presentationId || !host.PortalGeapaApi) return;
        const ok = await confirmAdministrative({
          title: 'Revogar disponibilização pública de material',
          message: `Deseja revogar a disponibilização pública do material de "${title}"? Os materiais publicados dessa apresentação serão retirados da projeção pública sem afetar suas demais apresentações.`,
          confirmLabel: 'Confirmar revogação',
          cancelLabel: 'Cancelar'
        });
        if (!ok || !valid()) return;
        btn.disabled = true;
        setFeedback('Revogando disponibilização pública da apresentação…');
        try {
          const answer = await runWrite(`presentation:${presentationId}:${submissionId}`, '/privacidade/apresentacoes/revogar', {
            presentationId,
            submissionId
          });
          if (!valid()) return;
          if (!answer?.ok) {
            setFeedback(answer?.message || 'Não foi possível revogar a disponibilização pública.', true);
            btn.disabled = false;
            return;
          }
          document.dispatchEvent(new CustomEvent('portal:privacy-self-updated', { detail: { scope: 'presentation', presentationId, submissionId } }));
          await load(answer.reconciledPrior ? 'Revogação pendente confirmada.' : 'Disponibilização pública da apresentação revogada.', true);
        } catch {
          if (valid()) {
            setFeedback('Não foi possível concluir a revogação. Tente novamente.', true);
            btn.disabled = false;
          }
        }
      });
    });

    const masterEl = section.querySelector<HTMLInputElement>('[data-privacy-comm-master]');
    masterEl?.addEventListener('change', () => {
      const enabled = masterEl.checked;
      section.querySelectorAll<HTMLInputElement>('[data-privacy-comm-cat]').forEach(el => {
        el.disabled = !enabled;
      });
      section.querySelectorAll<HTMLInputElement>('[data-privacy-comm-chan]').forEach(el => {
        const key = el.dataset.privacyCommChan;
        el.disabled = !enabled || (key === 'phoneWhatsapp' && !data.communicationPreferences.canUsePhoneWhatsapp);
      });
    });

    const confirmPhoneBtn = section.querySelector<HTMLButtonElement>('[data-privacy-phone-confirm]');
    confirmPhoneBtn?.addEventListener('click', async () => {
      const expectedPhone = String(data.subject.phone || '').trim();
      const expectedProfileRevision = Number(data.communicationPreferences.profileRevision || 0);
      if (!host.PortalGeapaApi || !expectedPhone) return;
      confirmPhoneBtn.disabled = true;
      setFeedback('Confirmando telefone cadastral…');
      try {
        const answer = await runWrite('phone-confirm', '/privacidade/preferencias', {
          confirmPhone: {
            expectedPhone,
            expectedProfileRevision
          }
        });
        if (!valid()) return;
        if (!answer?.ok) {
          setFeedback(answer?.message || 'Não foi possível confirmar o telefone.', true);
          confirmPhoneBtn.disabled = false;
          return;
        }
        const feedbackText = answer.reconciledPrior ? 'Confirmação pendente reconciliada.' : 'Telefone confirmado pelo titular.';
        latestData = {
          ...data,
          subject: { ...data.subject, phoneConfirmationStatus: 'CONFIRMED' },
          communicationPreferences: { ...data.communicationPreferences, canUsePhoneWhatsapp: true }
        };
        section.innerHTML = renderMemberPrivacyHtml(latestData, focusPending ? 'privacidade' : '', latestRequestsState, { scope, showHeader, heading: headingText });
        bindHandlers();
        setFeedback(feedbackText);
        clearPrivacySelfCache();
        liveGen = privacyCacheGeneration;
        document.dispatchEvent(new CustomEvent('portal:privacy-self-updated', { detail: { scope: 'phone', data: answer.data } }));
        await load(feedbackText, true);
        await options.onProfileSync?.();
      } catch {
        if (valid()) {
          setFeedback('Não foi possível confirmar o telefone agora. Tente novamente.', true);
          confirmPhoneBtn.disabled = false;
        }
      }
    });

    const commSaveBtn = section.querySelector<HTMLButtonElement>('[data-privacy-comm-save]');
    commSaveBtn?.addEventListener('click', async () => {
      if (!masterEl || !host.PortalGeapaApi) return;
      const categories: Record<string, boolean> = {};
      section.querySelectorAll<HTMLInputElement>('[data-privacy-comm-cat]').forEach(el => {
        if (el.dataset.privacyCommCat) categories[el.dataset.privacyCommCat] = el.checked;
      });
      const channels: Record<string, boolean> = {};
      section.querySelectorAll<HTMLInputElement>('[data-privacy-comm-chan]').forEach(el => {
        if (el.dataset.privacyCommChan) channels[el.dataset.privacyCommChan] = el.checked;
      });
      commSaveBtn.disabled = true;
      setFeedback('Salvando preferências de comunicação…');
      try {
        const answer = await runWrite('communications', '/privacidade/preferencias', {
          communicationPreferences: {
            expectedRevision: data.communicationPreferences.revision,
            optionalEnabled: masterEl.checked,
            categories,
            channels
          }
        });
        if (!valid()) return;
        if (!answer?.ok) {
          setFeedback(answer?.message || 'Não foi possível salvar as preferências de comunicação.', true);
          commSaveBtn.disabled = false;
          return;
        }
        document.dispatchEvent(new CustomEvent('portal:privacy-self-updated', { detail: { scope: 'communications', data: answer.data } }));
        await load(answer.reconciledPrior ? 'Preferências pendentes reconciliadas e atualizadas.' : 'Preferências de comunicação atualizadas.', true);
        await options.onProfileSync?.();
      } catch {
        if (valid()) {
          setFeedback('Não foi possível salvar as preferências de comunicação. Tente novamente.', true);
          commSaveBtn.disabled = false;
        }
      }
    });

    const exportBtn = section.querySelector<HTMLButtonElement>('[data-privacy-export]');
    exportBtn?.addEventListener('click', async () => {
      if (!host.PortalGeapaApi || !valid()) return;
      const exportGen = privacyCacheGeneration;
      exportBtn.disabled = true;
      setFeedback('Gerando exportação segura dos seus dados (JSON)…');
      try {
        const answer = await host.PortalGeapaApi.apiGet('/privacidade/exportar', {});
        if (!valid() || exportGen !== privacyCacheGeneration) return;
        if (!answer?.ok || !answer.data) {
          setFeedback(answer?.message || 'Não foi possível gerar a exportação dos dados.', true);
          return;
        }
        const file = downloadPrivacyExportJson(answer.data as Record<string, unknown>);
        setFeedback(`Exportação gerada (${file}) sem segredos técnicos ou dados de terceiros.`);
      } catch {
        if (valid() && exportGen === privacyCacheGeneration) {
          setFeedback('Não foi possível concluir a exportação dos seus dados. Tente novamente.', true);
        }
      } finally {
        if (valid() && exportGen === privacyCacheGeneration) exportBtn.disabled = false;
      }
    });

    const reqForm = section.querySelector<HTMLFormElement>('[data-privacy-request-form]');
    reqForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!host.PortalGeapaApi) return;
      const fd = new FormData(reqForm);
      const submitBtn = reqForm.querySelector<HTMLButtonElement>('[data-privacy-req-submit]');
      if (submitBtn) submitBtn.disabled = true;
      setFeedback('Registrando solicitação formal de direitos do titular (Art. 18)…');
      try {
        const reqType = String(fd.get('requestType') || 'ACCESS');
        const rawMode = String(fd.get('deadlineMode') || '');
        const deadlineMode = rawMode === 'SIMPLIFIED_IMMEDIATE' && ['ACCESS', 'TREATMENT_INFO'].includes(reqType)
          ? 'SIMPLIFIED_IMMEDIATE'
          : (rawMode === 'COMPLETE_15_DAYS' || rawMode === 'OTHER_RIGHT_15_DAYS' ? rawMode : (reqType === 'ACCESS' ? 'COMPLETE_15_DAYS' : 'OTHER_RIGHT_15_DAYS'));
        const answer = await runWrite('titular-request', '/privacidade/solicitacoes', {
          requestType: reqType,
          deadlineMode,
          subjectSummary: String(fd.get('subjectSummary') || '').trim(),
          preferredChannel: String(fd.get('preferredChannel') || '').trim(),
          reusedExistingFlow: String(fd.get('reusedExistingFlow') || 'NONE'),
          linkedFlowRef: String(fd.get('linkedFlowRef') || '').trim()
        });
        if (!valid()) return;
        if (!answer?.ok) {
          setFeedback(answer?.message || 'Não foi possível registrar a solicitação.', true);
          if (submitBtn) submitBtn.disabled = false;
          return;
        }
        const proto = (answer.data as { request?: TitularRequestRecord } | undefined)?.request?.protocolCode || '';
        const msg = answer.reconciledPrior
          ? (proto ? `Solicitação anterior reconciliada (protocolo ${proto}).` : 'Solicitação pendente anterior reconciliada.')
          : (proto ? `Solicitação registrada com o protocolo ${proto}.` : 'Solicitação registrada com sucesso.');
        await load(msg, true);
      } catch {
        if (valid()) {
          setFeedback('Não foi possível registrar a solicitação. Tente novamente ou acione secretaria.geapaufmt@gmail.com.', true);
          if (submitBtn) submitBtn.disabled = false;
        }
      }
    });
  }

  async function fetchPayload(sessionKey: string, forceRefresh: boolean) {
    const reqGen = privacyCacheGeneration;
    if (!forceRefresh && privacySelfCache && privacySelfCache.sessionKey === sessionKey) {
      return { summaryAnswer: { ok: true, data: privacySelfCache.summary }, requestsState: privacySelfCache.requestsState };
    }
    if (!forceRefresh && privacyInFlight && privacyInFlight.generation === reqGen && privacyInFlight.sessionKey === sessionKey) {
      return privacyInFlight.promise;
    }
    const promise = (async () => {
      const summaryAnswer = await host.PortalGeapaApi!.apiGet('/privacidade/resumo', {});
      let requestsState: PrivacySelfCacheEntry['requestsState'] = {};
      if (summaryAnswer?.ok && summaryAnswer.data && reqGen === privacyCacheGeneration) {
        try {
          const reqAnswer = await host.PortalGeapaApi!.apiGet('/privacidade/solicitacoes', {});
          requestsState = reqAnswer?.ok && reqAnswer.data
            ? { data: reqAnswer.data as PrivacyGovernanceSelfResponse }
            : { errorCode: reqAnswer?.errorCode, message: reqAnswer?.message };
        } catch {
          requestsState = { message: 'Consulta aos protocolos temporariamente indisponível.' };
        }
        if (reqGen === privacyCacheGeneration) {
          privacySelfCache = {
            sessionKey,
            summary: summaryAnswer.data as PrivacySelfSummary,
            requestsState,
            fetchedAt: Date.now()
          };
        }
      }
      return { summaryAnswer, requestsState };
    })();
    privacyInFlight = { generation: reqGen, sessionKey, promise };
    try {
      return await promise;
    } finally {
      if (privacyInFlight?.promise === promise) privacyInFlight = null;
    }
  }

  let queuedRefresh = false;

  async function load(statusMessage = '', forceRefresh = false): Promise<void> {
    if (loading || !valid()) return;
    if (!host.PortalGeapaApi?.apiGet) {
      section.innerHTML = `${titleHtml}<p class="section-note">Controles de privacidade disponíveis após inicialização completa da sessão.</p>`;
      return;
    }
    loading = true;
    const reqGen = privacyCacheGeneration;
    const isReqValid = () => active && reqGen === privacyCacheGeneration && isCurrent() && target!.contains(section);
    const sessionKey = currentSessionKey();
    try {
      const { summaryAnswer: answer, requestsState } = await fetchPayload(sessionKey, forceRefresh);
      if (!isReqValid()) return;
      if (!answer?.ok || !answer.data) {
        if (answer?.errorCode === 'PILOT_DISABLED') {
          section.innerHTML = `${titleHtml}${callout({ tone: statusToneFor('OPEN', 'common'), title: 'Autogestão de privacidade desativada neste ambiente', message: 'Os controles autônomos de privacidade ainda não estão habilitados neste ambiente. Para solicitações de direitos do titular (LGPD, art. 18), entre em contato pelo canal oficial secretaria.geapaufmt@gmail.com.' })}`;
          return;
        }
        section.innerHTML = `${titleHtml}<p class="section-note">${esc(answer?.message || 'Controles de privacidade temporariamente indisponíveis.')}</p>`;
        return;
      }
      latestData = answer.data as PrivacySelfSummary;
      latestRequestsState = requestsState;
      section.innerHTML = renderMemberPrivacyHtml(latestData, focusPending ? 'privacidade' : '', latestRequestsState, { scope, showHeader, heading: headingText });
      bindHandlers();
      if (statusMessage) setFeedback(statusMessage);
      if (focusPending) {
        focusPending = false;
        const targetEl = section.querySelector<HTMLElement>('[data-privacy-block="communications"]') || section;
        targetEl.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }
    } catch {
      if (isReqValid()) {
        section.innerHTML = `${titleHtml}<p class="section-note">Consulta aos controles de privacidade temporariamente indisponível.</p>`;
      }
    } finally {
      loading = false;
      if (queuedRefresh && active && isCurrent() && target!.contains(section)) {
        queuedRefresh = false;
        void mountRefresh();
      }
    }
  }

  const onRefreshEvent = () => {
    clearPrivacySelfCache();
    if (!active || !isCurrent() || !target!.contains(section)) return;
    liveGen = privacyCacheGeneration;
    if (loading) {
      queuedRefresh = true;
      return;
    }
    void mountRefresh();
  };
  async function mountRefresh() {
    if (!active || !isCurrent() || !target!.contains(section) || !host.PortalGeapaApi?.apiGet) return;
    if (loading) {
      queuedRefresh = true;
      return;
    }
    loading = true;
    const reqGen = privacyCacheGeneration;
    liveGen = reqGen;
    const isReqValid = () => active && reqGen === privacyCacheGeneration && isCurrent() && target!.contains(section);
    try {
      const { summaryAnswer: answer, requestsState } = await fetchPayload(currentSessionKey(), true);
      if (!isReqValid()) return;
      if (answer?.ok && answer.data) {
        latestData = answer.data as PrivacySelfSummary;
        latestRequestsState = requestsState;
        section.innerHTML = renderMemberPrivacyHtml(latestData, focusPending ? 'privacidade' : '', latestRequestsState, { scope, showHeader, heading: headingText });
        bindHandlers();
      }
    } finally {
      loading = false;
      if (queuedRefresh && active && isCurrent() && target!.contains(section)) {
        queuedRefresh = false;
        void mountRefresh();
      }
    }
  }
  document.addEventListener('portal:document-manifestations-updated', onRefreshEvent);
  document.addEventListener('portal:profile-updated', onRefreshEvent);
  void load('', false);

  return () => {
    active = false;
    document.removeEventListener('portal:document-manifestations-updated', onRefreshEvent);
    document.removeEventListener('portal:profile-updated', onRefreshEvent);
    section.remove();
  };
}

if (typeof globalThis !== 'undefined') {
  const g = globalThis as unknown as {
    PortalPrivacySelf?: Record<string, unknown>;
  };
  g.PortalPrivacySelf = {
    ...(g.PortalPrivacySelf || {}),
    mountMemberPrivacySection,
    mountMemberPrivacyCategory,
    clearPrivacySelfCache
  };
}
