import {
  esc,
  icon,
  header,
  metrics,
  callout,
  emptyState,
  detailFacts,
  detailSection,
  timelineList,
  dataTable,
  techDetails,
  patternList,
  skeleton,
  statusBadge,
  statusToneFor,
  formatDatePtBr,
  formatDateTimePtBr,
  openDetailDialog,
  closeDetailDialog
} from './design-system.mjs';
import { executePrivacyWriteWithJournal } from './privacy-self-client.mjs';
import type {
  PrivacyGovernanceAdminSummary,
  TitularRequestRecord,
  SecurityIncidentRecord,
  TitularRequestType,
  TitularRequestStatus,
  DecisionOutcome,
  RoutedAuthority,
  IncidentSeverity,
  IncidentStatus,
  IncidentRisk,
  CommunicationDecision
} from './privacy-governance-client.mjs';

type ApiResult<T = Record<string, unknown>> = {
  ok: boolean;
  data?: T;
  message?: string;
  errorCode?: string;
  code?: string;
};

type Host = Window & {
  PortalDevContext?: { authenticated?: boolean; accessPending?: boolean; identityScope?: string | null };
  PortalGeapaConfig?: { firebase?: { projectId?: string } };
  PortalGeapaApi?: {
    apiGet: (route: string, params?: Record<string, unknown>) => Promise<ApiResult>;
    apiPost: (route: string, params?: Record<string, unknown>) => Promise<ApiResult>;
  };
  PortalGeapaNavigation?: { getRotaAtual?: () => string; getRequestedRoute?: () => string };
};

const REQUEST_TYPE_LABELS: Record<TitularRequestType, string> = {
  ACCESS: 'Acesso / Confirmação (Art. 18, I e II)',
  CORRECTION: 'Correção de dados (Art. 18, III)',
  OPPOSITION: 'Oposição ao tratamento (Art. 18, §2º)',
  REVOCATION: 'Revogação de consentimento (Art. 18, IX)',
  TREATMENT_INFO: 'Informação sobre tratamento / compartilhamento',
  BLOCK_OR_ANONYMIZATION: 'Bloqueio ou anonimização',
  ELIMINATION: 'Eliminação (sujeita à retenção legal / RET-01..08)',
  PORTABILITY_EXPORT: 'Exportação estruturada',
  OTHER_LGPD: 'Outro direito do titular (LGPD)'
};

const REQUEST_STATUS_LABELS: Record<TitularRequestStatus, string> = {
  RECEBIDA: 'Recebida',
  EM_TRIAGEM: 'Em triagem',
  EM_ANALISE: 'Em análise',
  AGUARDANDO_COMPLEMENTO: 'Aguardando complemento',
  ENCAMINHADA_FLUXO_EXISTENTE: 'Encaminhada a fluxo existente',
  RESPONDIDA: 'Respondida',
  ENCERRADA: 'Encerrada'
};

const OUTCOME_LABELS: Record<DecisionOutcome, string> = {
  PENDENTE: 'Pendente',
  DEFERIDA: 'Deferida',
  PARCIALMENTE_DEFERIDA: 'Parcialmente deferida',
  INDEFERIDA_FUNDAMENTADA: 'Indeferida fundamentadamente',
  REDIRECIONADA_AUTOGESTAO: 'Redirecionada para autogestão',
  ARQUIVADA_SEM_IDENTIFICACAO: 'Arquivada sem identificação suficiente'
};

const AUTHORITY_LABELS: Record<RoutedAuthority, string> = {
  DIRETOR_ADMINISTRATIVO: 'Diretoria Administrativa',
  DIRETOR_RECURSOS_HUMANOS: 'Diretoria de Recursos Humanos',
  PRESIDENCIA: 'Presidência',
  DIRETORIA_COLEGIADA: 'Diretoria Colegiada'
};

const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  DETECTADO: 'Detectado',
  EM_CONTENCAO: 'Em contenção',
  EM_AVALIACAO: 'Em avaliação',
  COMUNICACAO_DECIDIDA: 'Comunicação decidida',
  ACOMPANHAMENTO: 'Em acompanhamento',
  ENCERRADO: 'Encerrado'
};

const COMM_DECISION_LABELS: Record<CommunicationDecision, string> = {
  PENDENTE: 'Pendente de avaliação',
  DISPENSADA_FUNDAMENTADA: 'Dispensada fundamentadamente (sem risco/dano relevante)',
  COMUNICACAO_ANPD_E_TITULARES: 'Comunicação necessária à ANPD e aos titulares',
  COMUNICACAO_INTERNA_DIRETORIA: 'Registro interno apenas (ciência da Diretoria)'
};

async function apiPostAdmin<T>(slot: string, route: string, payload: Record<string, unknown>): Promise<T> {
  const host = window as Host;
  const api = host.PortalGeapaApi;
  if (!api?.apiPost) throw Object.assign(new Error('Sessão de API indisponível.'), { code: 'SERVICE_UNAVAILABLE' });
  const projectScope =
    host.PortalGeapaConfig?.firebase?.projectId ||
    (typeof location !== 'undefined' && location.host ? location.host : 'portal');
  const scopeKey = `${projectScope}:${host.PortalDevContext?.identityScope || 'admin'}`;
  const answer = await executePrivacyWriteWithJournal({
    scopeKey,
    slot,
    route,
    intentBody: payload,
    invoke: (targetRoute, body) => api.apiPost(targetRoute, { payload: JSON.stringify(body) })
  });
  if (!answer?.ok || !answer.data) {
    throw Object.assign(new Error(answer?.message || 'Não foi possível concluir a operação.'), {
      code: answer?.errorCode || 'SERVICE_UNAVAILABLE'
    });
  }
  return answer.data as T;
}

async function apiGetAdmin<T>(route: string): Promise<T> {
  const api = (window as Host).PortalGeapaApi;
  if (!api?.apiGet) throw Object.assign(new Error('Sessão de API indisponível.'), { code: 'SERVICE_UNAVAILABLE' });
  const answer = await api.apiGet(route, {});
  if (!answer?.ok || !answer.data) {
    throw Object.assign(new Error(answer?.message || 'Não foi possível consultar a governança de privacidade.'), {
      code: answer?.errorCode || answer?.code || 'SERVICE_UNAVAILABLE'
    });
  }
  return answer.data as T;
}
function isoDateTimeLocalFromMs(ms: number): string {
  const d = new Date(ms - 4 * 3600000);
  return d.toISOString().slice(0, 16);
}

function msFromCuiabaInput(val: string): number {
  if (!val) return Date.now();
  const parsed = Date.parse(val + '-04:00');
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function mountAdminPrivacyGovernance(): () => void {
  let active = true;
  let tab: 'requests' | 'incidents' = 'requests';
  let requestStatusFilter = '';
  let loading = false;
  let summary: PrivacyGovernanceAdminSummary | null = null;
  let errorCode = '';
  let errorMsg = '';
  let feedback = { text: '', error: false };
  let modalEl: HTMLElement | null = null;

  function closeModal() {
    const el = modalEl;
    if (!el) return;
    modalEl = null;
    closeDetailDialog(el, true);
    el.remove();
  }

  function container(): HTMLElement | null {
    return document.getElementById('placeholder-content');
  }

  function isCurrentRoute(): boolean {
    const nav = (window as Host).PortalGeapaNavigation;
    const rota = nav?.getRotaAtual?.() || '';
    return rota === 'institutional-privacy';
  }

  async function refresh() {
    if (!active || !isCurrentRoute()) return;
    loading = true;
    errorCode = '';
    errorMsg = '';
    render();
    try {
      summary = await apiGetAdmin<PrivacyGovernanceAdminSummary>('/admin/gestao-institucional/privacidade/resumo');
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      errorCode = e?.code || 'SERVICE_UNAVAILABLE';
      errorMsg = e?.message || 'Não foi possível carregar a governança de privacidade.';
      summary = null;
    } finally {
      loading = false;
      if (active && isCurrentRoute()) render();
    }
  }

  function openNewRequestModal() {
    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <section class="modal-panel geapa-detail-modal" role="dialog" aria-modal="true" aria-labelledby="pg-req-new-title">
        <div class="modal-header">
          <div>
            <p class="geapa-eyebrow">Protocolo LGPD (Art. 18)</p>
            <h3 id="pg-req-new-title">Registrar solicitação de titular</h3>
          </div>
          <button type="button" class="secondary-button compact-button" data-admin-modal-close aria-label="Fechar janela">${icon('x', 16)}</button>
        </div>
        <div class="modal-body">
          ${callout({
            tone: 'info',
            title: 'Minimização de documentos',
            message: 'Registre apenas identificação proporcional e canal de contato. Nunca armazene cópias de RG, CNH, CPF digitalizado ou arquivos de terceiros.'
          })}
          <form class="privacy-gov-form" data-pg-form="new-request">
            <div class="privacy-gov-form-grid">
              <label>Origem do solicitante
                <select name="requesterType" required>
                  <option value="EGRESSO">Egresso</option>
                  <option value="DESLIGADO">Desligado</option>
                  <option value="EXTERNAL_NO_ACCOUNT">Externo sem conta no Portal</option>
                  <option value="PORTAL_USER">Membro com conta no Portal</option>
                </select>
              </label>
              <label>Canal de recebimento
                <select name="intakeChannel" required>
                  <option value="EMAIL_SECRETARIA">E-mail institucional (secretaria.geapaufmt@gmail.com)</option>
                  <option value="INSTITUTIONAL_CHANNEL">Atendimento institucional</option>
                  <option value="PORTAL_SELF">Configurações / Meus dados (registro administrativo)</option>
                </select>
              </label>
              <label>Nome / identificação proporcional
                <input type="text" name="requesterName" required maxlength="140" placeholder="Nome do solicitante" />
              </label>
              <label>Canal de resposta / contato
                <input type="text" name="contactChannel" required maxlength="160" placeholder="E-mail de resposta informado" />
              </label>
              <label>ID canônico da pessoa (opcional)
                <input type="text" name="personId" maxlength="48" placeholder="Ex.: PES_... (se aplicável)" />
              </label>
              <label>Código GEAPA (opcional)
                <input type="text" name="institutionalCode" maxlength="32" placeholder="Ex.: GEAPA-000000" />
              </label>
              <label>Forma de verificação de identidade (sem arquivo)
                <input type="text" name="verificationMethod" required maxlength="160" value="Conferência de e-mail e dados institucionais declarados" />
              </label>
              <label>Classificação LGPD
                <select name="requestType" required>
                  ${(Object.keys(REQUEST_TYPE_LABELS) as TitularRequestType[]).map(k => `<option value="${k}">${esc(REQUEST_TYPE_LABELS[k])}</option>`).join('')}
                </select>
              </label>
              <label>Encaminhamento competente
                <select name="routedAuthority" required>
                  ${(Object.keys(AUTHORITY_LABELS) as RoutedAuthority[]).map(k => `<option value="${k}">${esc(AUTHORITY_LABELS[k])}</option>`).join('')}
                </select>
              </label>
              <label>Prazo aplicável (Art. 19 LGPD)
                <select name="deadlineMode" required>
                  <option value="COMPLETE_15_DAYS">Declaração completa — 15 dias</option>
                  <option value="SIMPLIFIED_IMMEDIATE">Formato simplificado imediato (1 dia útil)</option>
                  <option value="OTHER_RIGHT_15_DAYS">Demais direitos (referência 15 dias)</option>
                </select>
              </label>
              <label>Reaproveitamento de fluxo existente
                <select name="reusedExistingFlow">
                  <option value="NONE">Tratamento administrativo próprio</option>
                  <option value="PROFILE_CORRECTION">Fluxo de Correção Cadastral</option>
                  <option value="PRIVACY_SELF_HUB">Autogestão em Configurações</option>
                  <option value="DOCUMENT_MANIFESTATION">Manifestações Documentais</option>
                </select>
              </label>
              <label>Referência do fluxo reaproveitado (opcional)
                <input type="text" name="linkedFlowRef" maxlength="120" placeholder="ID da correção/manifestação" />
              </label>
            </div>
            <label>Resumo da solicitação (sem inserir CPF completo no texto livre)
              <textarea name="subjectSummary" rows="3" required maxlength="1000" placeholder="Descreva o pedido recebido pelo titular."></textarea>
            </label>
            <div class="privacy-self-actions">
              <button type="submit" class="primary-button">${icon('check', 16)} Registrar protocolo</button>
              <button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button>
            </div>
          </form>
        </div>
      </section>
    `;
    document.body.append(wrap);
    modalEl = wrap;
    openDetailDialog(wrap, () => { wrap.remove(); modalEl = null; });

    wrap.querySelector<HTMLFormElement>('[data-pg-form="new-request"]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget as HTMLFormElement);
      try {
        const res = await apiPostAdmin<{ replayed: boolean; request: TitularRequestRecord }>('privacy-gov-req-create', '/admin/gestao-institucional/privacidade/solicitacoes/criar', {
          requesterType: String(fd.get('requesterType') || 'EXTERNAL_NO_ACCOUNT') as TitularRequestRecord['requesterType'],
          intakeChannel: String(fd.get('intakeChannel') || 'EMAIL_SECRETARIA') as TitularRequestRecord['intakeChannel'],
          requesterName: String(fd.get('requesterName') || '').trim(),
          contactChannel: String(fd.get('contactChannel') || '').trim(),
          personId: String(fd.get('personId') || '').trim() || null,
          institutionalCode: String(fd.get('institutionalCode') || '').trim() || null,
          verificationMethod: String(fd.get('verificationMethod') || '').trim(),
          requestType: String(fd.get('requestType') || 'ACCESS') as TitularRequestType,
          reusedExistingFlow: String(fd.get('reusedExistingFlow') || 'NONE') as TitularRequestRecord['reusedExistingFlow'],
          linkedFlowRef: String(fd.get('linkedFlowRef') || '').trim(),
          subjectSummary: String(fd.get('subjectSummary') || '').trim(),
          routedAuthority: String(fd.get('routedAuthority') || 'DIRETOR_ADMINISTRATIVO') as RoutedAuthority,
          deadlineMode: String(fd.get('deadlineMode') || 'COMPLETE_15_DAYS') as TitularRequestRecord['deadlineMode']
        });
        feedback = { text: `Protocolo ${res.request.protocolCode} registrado com sucesso.`, error: false };
        closeModal();
        await refresh();
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        feedback = { text: e?.message || e?.code || 'Erro ao registrar solicitação.', error: true };
        render();
      }
    });
  }

  function openRequestDetailModal(req: TitularRequestRecord) {
    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    const timelineHtml = timelineList(
      (req.history || []).slice().reverse().map(h => ({
        title: `${REQUEST_STATUS_LABELS[h.status as TitularRequestStatus] || h.status} (${h.actorRole || h.action})`,
        meta: formatDateTimePtBr(h.at),
        detail: h.note
      }))
    );
    wrap.innerHTML = `
      <section class="modal-panel geapa-detail-modal" role="dialog" aria-modal="true" aria-labelledby="pg-req-detail-title">
        <div class="modal-header">
          <div>
            <p class="geapa-eyebrow">Protocolo ${esc(req.protocolCode)}</p>
            <h3 id="pg-req-detail-title">${esc(REQUEST_TYPE_LABELS[req.requestType] || req.requestType)}</h3>
          </div>
          <button type="button" class="secondary-button compact-button" data-admin-modal-close aria-label="Fechar">${icon('x', 16)}</button>
        </div>
        <div class="modal-body">
          ${detailFacts([
            ['Situação', REQUEST_STATUS_LABELS[req.status] || req.status],
            ['Solicitante', `${req.requesterName} (${req.requesterType})`],
            ['Canal de entrada', req.intakeChannel],
            ['Contato para resposta', req.contactChannel],
            ['Verificação proporcional', req.verificationMethod],
            ['Documento de identidade guardado', req.identityDocumentStored ? 'Sim' : 'Não (proibido por política)'],
            ['Autoridade competente', AUTHORITY_LABELS[req.routedAuthority] || req.routedAuthority],
            ['Recebida em', formatDateTimePtBr(req.receivedAt)],
            ['Prazo limite (Art. 19)', formatDatePtBr(req.deadlineAt)]
          ])}
          ${detailSection('Descrição do pedido', `<p>${esc(req.subjectSummary)}</p>`)}
          ${req.status !== 'ENCERRADA' ? `
            <section class="geapa-detail-section">
              <h3>Análise, encaminhamento e decisão administrativa</h3>
              <form class="privacy-gov-form" data-pg-form="update-request">
                <div class="privacy-gov-form-grid">
                  <label>Nova situação
                    <select name="status" required>
                      ${(Object.keys(REQUEST_STATUS_LABELS) as TitularRequestStatus[]).map(s => `<option value="${s}"${req.status === s ? ' selected' : ''}>${esc(REQUEST_STATUS_LABELS[s])}</option>`).join('')}
                    </select>
                  </label>
                  <label>Autoridade competente
                    <select name="routedAuthority" required>
                      ${(Object.keys(AUTHORITY_LABELS) as RoutedAuthority[]).map(k => `<option value="${k}"${req.routedAuthority === k ? ' selected' : ''}>${esc(AUTHORITY_LABELS[k])}</option>`).join('')}
                    </select>
                  </label>
                  <label>Decisão / resultado
                    <select name="decisionOutcome" required>
                      ${(Object.keys(OUTCOME_LABELS) as DecisionOutcome[]).map(k => `<option value="${k}"${req.decisionOutcome === k ? ' selected' : ''}>${esc(OUTCOME_LABELS[k])}</option>`).join('')}
                    </select>
                  </label>
                  <label>Reaproveitamento de fluxo
                    <select name="reusedExistingFlow">
                      <option value="NONE"${req.reusedExistingFlow === 'NONE' ? ' selected' : ''}>Nenhum</option>
                      <option value="PRIVACY_SELF_HUB"${req.reusedExistingFlow === 'PRIVACY_SELF_HUB' ? ' selected' : ''}>Configurações (Meus dados)</option>
                      <option value="PROFILE_CORRECTION"${req.reusedExistingFlow === 'PROFILE_CORRECTION' ? ' selected' : ''}>Correção Cadastral</option>
                      <option value="DOCUMENT_MANIFESTATION"${req.reusedExistingFlow === 'DOCUMENT_MANIFESTATION' ? ' selected' : ''}>Manifestação Documental</option>
                    </select>
                  </label>
                </div>
                <label>Referência de fluxo (se encaminhada)
                  <input type="text" name="linkedFlowRef" maxlength="120" value="${esc(req.linkedFlowRef || '')}" />
                </label>
                <label>Fundamentação legal / regimental (obrigatória para responder ou encerrar; citar RET-01..RET-08 quando indeferir eliminação)
                  <textarea name="legalBasisSummary" rows="2" maxlength="1000">${esc(req.legalBasisSummary)}</textarea>
                </label>
                <label>Resumo da resposta ao titular (obrigatória ao responder/encerrar)
                  <textarea name="responseSummary" rows="2" maxlength="1200">${esc(req.responseSummary)}</textarea>
                </label>
                <label>Providência adotada (obrigatória ao responder/encerrar pedidos de eliminação)
                  <textarea name="actionTakenSummary" rows="2" maxlength="1000">${esc(req.actionTakenSummary)}</textarea>
                </label>
                <label>Registro de auditoria da movimentação
                  <input type="text" name="note" required maxlength="600" placeholder="Descreva objetivamente esta atualização" />
                </label>
                <div class="privacy-self-actions">
                  <button type="submit" class="primary-button">${icon('check', 16)} Salvar tramitação (CAS r.${req.revision})</button>
                  <button type="button" class="secondary-button" data-admin-modal-close>Fechar</button>
                </div>
              </form>
            </section>
          ` : detailFacts([
            ['Desfecho', OUTCOME_LABELS[req.decisionOutcome] || req.decisionOutcome],
            ['Fundamentação', req.legalBasisSummary],
            ['Resposta registrada', req.responseSummary],
            ['Providência adotada', req.actionTakenSummary],
            ['Encerrada em', req.closedAt ? formatDateTimePtBr(req.closedAt) : '—']
          ])}
          ${detailSection('Histórico auditável', timelineHtml)}
          ${techDetails('Metadados técnicos do protocolo', [['ID interno', req.id], ['Revisão CAS', req.revision]])}
        </div>
      </section>
    `;
    document.body.append(wrap);
    modalEl = wrap;
    openDetailDialog(wrap, () => { wrap.remove(); modalEl = null; });

    wrap.querySelector<HTMLFormElement>('[data-pg-form="update-request"]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget as HTMLFormElement);
      try {
        const res = await apiPostAdmin<{ replayed: boolean; request: TitularRequestRecord }>(`privacy-gov-req-update:${req.id}`, '/admin/gestao-institucional/privacidade/solicitacoes/atualizar', {
          requestId: req.id,
          expectedRevision: req.revision,
          status: String(fd.get('status')) as TitularRequestStatus,
          routedAuthority: String(fd.get('routedAuthority')) as RoutedAuthority,
          reusedExistingFlow: String(fd.get('reusedExistingFlow') || 'NONE') as TitularRequestRecord['reusedExistingFlow'],
          linkedFlowRef: String(fd.get('linkedFlowRef') || '').trim(),
          decisionOutcome: String(fd.get('decisionOutcome')) as DecisionOutcome,
          legalBasisSummary: String(fd.get('legalBasisSummary') || '').trim(),
          responseSummary: String(fd.get('responseSummary') || '').trim(),
          actionTakenSummary: String(fd.get('actionTakenSummary') || '').trim(),
          note: String(fd.get('note') || '').trim()
        });
        feedback = { text: `Protocolo ${res.request.protocolCode} atualizado para ${REQUEST_STATUS_LABELS[res.request.status]}.`, error: false };
        closeModal();
        await refresh();
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        feedback = { text: e?.message || e?.code || 'Não foi possível salvar a tramitação.', error: true };
        render();
      }
    });
  }

  function openNewIncidentModal() {
    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    const nowIso = isoDateTimeLocalFromMs(Date.now());
    wrap.innerHTML = `
      <section class="modal-panel geapa-detail-modal" role="dialog" aria-modal="true" aria-labelledby="pg-inc-new-title">
        <div class="modal-header">
          <div>
            <p class="geapa-eyebrow">Registro Restrito (Res. CD/ANPD nº 15/2024)</p>
            <h3 id="pg-inc-new-title">Registrar incidente de segurança e privacidade</h3>
          </div>
          <button type="button" class="secondary-button compact-button" data-admin-modal-close aria-label="Fechar">${icon('x', 16)}</button>
        </div>
        <div class="modal-body">
          ${callout({
            tone: 'ineligible',
            title: 'Aviso normativo e ausência de disparo automático',
            message: 'Este registro administrativo NÃO envia notificações reais à ANPD nem aos titulares. Enquanto pendente formalização como agente de pequeno porte, a contagem segue 3 dias úteis para comunicação inicial e 20 dias úteis para complementação contados da comunicação inicial à ANPD (Art. 6º, § 3º, Res. CD/ANPD nº 15/2024).'
          })}
          <form class="privacy-gov-form" data-pg-form="new-incident">
            <div class="privacy-gov-form-grid">
              <label>Título resumido
                <input type="text" name="title" required maxlength="160" placeholder="Ex.: Exposição indevida de anexo em ambiente" />
              </label>
              <label>Gravidade preliminar
                <select name="severity" required>
                  <option value="BAIXO">Baixo</option>
                  <option value="MEDIO" selected>Médio</option>
                  <option value="ALTO">Alto</option>
                  <option value="CRITICO">Crítico</option>
                </select>
              </label>
              <label>Data/hora da detecção (Cuiabá -04:00)
                <input type="datetime-local" name="detectedAt" required value="${esc(nowIso)}" />
              </label>
              <label>Data/hora de conhecimento (marco dos 3 dias úteis)
                <input type="datetime-local" name="awarenessAt" required value="${esc(nowIso)}" />
              </label>
              <label>Sistemas afetados (separados por vírgula)
                <input type="text" name="affectedSystems" required value="Portal GEAPA" />
              </label>
              <label>Categorias de dados afetados (separadas por vírgula)
                <input type="text" name="affectedCategories" required value="Dados de contato" />
              </label>
              <label>Quantidade estimada de titulares
                <input type="number" name="estimatedAffectedCount" required min="0" max="100000" value="0" />
              </label>
              <label>Responsável pela condução
                <select name="responsibleRole" required>
                  <option value="DIRETOR_ADMINISTRATIVO">Diretoria Administrativa</option>
                  <option value="PRESIDENCIA">Presidência</option>
                  <option value="DIRETORIA_COLEGIADA">Diretoria Colegiada</option>
                </select>
              </label>
            </div>
            <div class="privacy-gov-checkboxes">
              <label><input type="checkbox" name="involvesSensitiveData" /> Envolve dados pessoais sensíveis (Art. 11 LGPD)</label>
              <label><input type="checkbox" name="involvesMinorsOrElderlyUnknown" checked /> Envolve ou pode alcançar menores/idosos (faixa etária indeterminada sem data de nascimento)</label>
            </div>
            <label>Medidas iniciais de contenção (uma por linha)
              <textarea name="containmentMeasures" rows="2" maxlength="1000" placeholder="Ex.: Revogação imediata da sessão/chave afetada"></textarea>
            </label>
            <label>Descrição técnica do incidente (proibido inserir CPFs ou listas nominais no texto)
              <textarea name="summary" rows="3" required maxlength="1600"></textarea>
            </label>
            <div class="privacy-self-actions">
              <button type="submit" class="primary-button">${icon('alertTriangle', 16)} Abrir registro interno</button>
              <button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button>
            </div>
          </form>
        </div>
      </section>
    `;
    document.body.append(wrap);
    modalEl = wrap;
    openDetailDialog(wrap, () => { wrap.remove(); modalEl = null; });

    wrap.querySelector<HTMLFormElement>('[data-pg-form="new-incident"]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget as HTMLFormElement);
      const parseList = (v: FormDataEntryValue | null, sep: RegExp) =>
        String(v || '').split(sep).map(s => s.trim()).filter(Boolean);
      try {
        const res = await apiPostAdmin<{ replayed: boolean; incident: SecurityIncidentRecord }>('privacy-gov-inc-create', '/admin/gestao-institucional/privacidade/incidentes/criar', {
          title: String(fd.get('title') || '').trim(),
          summary: String(fd.get('summary') || '').trim(),
          detectedAt: msFromCuiabaInput(String(fd.get('detectedAt') || '')),
          awarenessAt: msFromCuiabaInput(String(fd.get('awarenessAt') || '')),
          severity: String(fd.get('severity') || 'MEDIO') as IncidentSeverity,
          affectedSystems: parseList(fd.get('affectedSystems'), /,/),
          affectedCategories: parseList(fd.get('affectedCategories'), /,/),
          estimatedAffectedCount: Math.max(0, Math.trunc(Number(fd.get('estimatedAffectedCount') || 0))),
          involvesSensitiveData: fd.get('involvesSensitiveData') === 'on',
          involvesMinorsOrElderlyUnknown: fd.get('involvesMinorsOrElderlyUnknown') === 'on',
          containmentMeasures: parseList(fd.get('containmentMeasures'), /\r?\n/),
          responsibleRole: String(fd.get('responsibleRole') || 'DIRETOR_ADMINISTRATIVO') as RoutedAuthority
        });
        feedback = { text: `Incidente ${res.incident.incidentCode} registrado (${res.incident.initialBusinessDays}d/${res.incident.complementBusinessDays}d úteis).`, error: false };
        closeModal();
        await refresh();
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        feedback = { text: e?.message || e?.code || 'Erro ao registrar incidente.', error: true };
        render();
      }
    });
  }

  function openIncidentDetailModal(inc: SecurityIncidentRecord) {
    closeModal();
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <section class="modal-panel geapa-detail-modal" role="dialog" aria-modal="true" aria-labelledby="pg-inc-detail-title">
        <div class="modal-header">
          <div>
            <p class="geapa-eyebrow">Incidente ${esc(inc.incidentCode)}</p>
            <h3 id="pg-inc-detail-title">${esc(inc.title)}</h3>
          </div>
          <button type="button" class="secondary-button compact-button" data-admin-modal-close aria-label="Fechar">${icon('x', 16)}</button>
        </div>
        <div class="modal-body">
          ${detailFacts([
            ['Situação', INCIDENT_STATUS_LABELS[inc.status] || inc.status],
            ['Gravidade', inc.severity],
            ['Risco/dano relevante', inc.relevantRiskOrDamage],
            ['Conhecimento em', formatDateTimePtBr(inc.awarenessAt)],
            [`Prazo comunicação inicial (${inc.initialBusinessDays}d úteis)`, formatDatePtBr(inc.initialDeadlineAt)],
            [
              `Prazo complementação (${inc.complementBusinessDays}d úteis — Art. 6º, § 3º)`,
              inc.complementDeadlineAnchored && inc.complementDeadlineAt
                ? `${formatDatePtBr(inc.complementDeadlineAt)} (ancorado na comunicação inicial de ${inc.initialCommunicationAt ? formatDatePtBr(inc.initialCommunicationAt) : '—'})`
                : `Aguardando comunicação inicial à ANPD${inc.complementDeadlineEstimatedMaxAt ? ` (estimativa máxima: ${formatDatePtBr(inc.complementDeadlineEstimatedMaxAt)})` : ''}`
            ],
            ['Critério aplicado', inc.deadlineBasis],
            ['Retenção mínima (Art. 10 Res. 15/2024)', formatDatePtBr(inc.retentionUntil)],
            ['Decisão de comunicação', COMM_DECISION_LABELS[inc.communicationDecision] || inc.communicationDecision]
          ])}
          ${detailSection('Resumo e contenção', `<p>${esc(inc.summary)}</p><ul class="privacy-plain-list">${inc.containmentMeasures.map(m => `<li>${esc(m)}</li>`).join('') || '<li>Sem medidas registradas</li>'}</ul>`)}
          ${inc.communicationsLog.length ? detailSection('Comunicações registradas manualmente (sem disparo automático)', timelineList(inc.communicationsLog.map(c => ({ title: `${c.recipient} — ${c.kind}`, meta: `${formatDateTimePtBr(c.recordedAt)} · Protocolo: ${c.protocolRef || '—'}`, detail: c.summary })))) : ''}
          ${inc.status !== 'ENCERRADO' ? `
            <section class="geapa-detail-section">
              <h3>Atualizar contenção, avaliação de risco e encerramento</h3>
              ${callout({
                tone: 'info',
                title: 'Regra de encerramento (Res. CD/ANPD nº 15/2024)',
                message: 'Incidentes classificados como RELEVANTE exigem registro manual de comunicação INICIAL à ANPD e aos TITULARES antes do encerramento. A comunicação inicial à ANPD define o marco dos 20 dias úteis para complementação.'
              })}
              <form class="privacy-gov-form" data-pg-form="update-incident">
                <div class="privacy-gov-form-grid">
                  <label>Situação
                    <select name="status" required>
                      ${(Object.keys(INCIDENT_STATUS_LABELS) as IncidentStatus[]).map(s => `<option value="${s}"${inc.status === s ? ' selected' : ''}>${esc(INCIDENT_STATUS_LABELS[s])}</option>`).join('')}
                    </select>
                  </label>
                  <label>Gravidade
                    <select name="severity" required>
                      ${(['BAIXO', 'MEDIO', 'ALTO', 'CRITICO'] as IncidentSeverity[]).map(s => `<option value="${s}"${inc.severity === s ? ' selected' : ''}>${s}</option>`).join('')}
                    </select>
                  </label>
                  <label>Avaliação de risco/dano relevante
                    <select name="relevantRiskOrDamage" required>
                      <option value="EM_AVALIACAO"${inc.relevantRiskOrDamage === 'EM_AVALIACAO' ? ' selected' : ''}>Em avaliação</option>
                      <option value="NAO_RELEVANTE"${inc.relevantRiskOrDamage === 'NAO_RELEVANTE' ? ' selected' : ''}>Não relevante</option>
                      <option value="RELEVANTE"${inc.relevantRiskOrDamage === 'RELEVANTE' ? ' selected' : ''}>Relevante</option>
                    </select>
                  </label>
                  <label>Decisão sobre comunicação (ANPD/Titulares)
                    <select name="communicationDecision" required>
                      ${(Object.keys(COMM_DECISION_LABELS) as CommunicationDecision[]).map(k => `<option value="${k}"${inc.communicationDecision === k ? ' selected' : ''}>${esc(COMM_DECISION_LABELS[k])}</option>`).join('')}
                    </select>
                  </label>
                </div>
                <label>Medidas de contenção atualizadas (uma por linha)
                  <textarea name="containmentMeasures" rows="2" maxlength="1000">${esc(inc.containmentMeasures.join('\n'))}</textarea>
                </label>
                <label>Providência executada nesta etapa (opcional)
                  <input type="text" name="actionTaken" maxlength="500" />
                </label>
                <label>Fundamentação da decisão sobre comunicação (obrigatória ao decidir ou encerrar)
                  <textarea name="decisionRationale" rows="2" maxlength="1200">${esc(inc.decisionRationale)}</textarea>
                </label>
                <label>Registrar comunicação manual efetuada externamente (opcional — nenhum envio é disparado pelo Portal)
                  <select name="commRecipient">
                    <option value="">Não registrar comunicação agora</option>
                    <option value="ANPD">ANPD — Comunicação Externa</option>
                    <option value="TITULARES">Titulares — Aviso</option>
                    <option value="UFMT">UFMT — Cooperação (ouvidoria@ufmt.br)</option>
                    <option value="DIRETORIA">Diretoria GEAPA — Ata interna</option>
                  </select>
                </label>
                <label>Espécie / natureza do comunicado manual
                  <select name="commKind">
                    <option value="INICIAL">Comunicação inicial (3 dias úteis)</option>
                    <option value="COMPLEMENTAR">Comunicação complementar (20 dias úteis)</option>
                    <option value="INTERNA">Registro interno / cooperação institucional</option>
                    <option value="RETIFICACAO">Retificação de comunicado anterior</option>
                  </select>
                </label>
                <input type="text" name="commProtocolRef" maxlength="120" placeholder="Número de protocolo externo / ata (se aplicável)" />
                <input type="text" name="commSummary" maxlength="500" placeholder="Resumo do comunicado registrado manualmente" />
                <label>Medidas preventivas (obrigatórias para encerramento)
                  <textarea name="preventiveMeasures" rows="2" maxlength="1200">${esc(inc.preventiveMeasures)}</textarea>
                </label>
                <label>Nota de auditoria da atualização
                  <input type="text" name="note" required maxlength="600" placeholder="Resumo objetivo da movimentação" />
                </label>
                <div class="privacy-self-actions">
                  <button type="submit" class="primary-button">${icon('check', 16)} Salvar atualização (CAS r.${inc.revision})</button>
                  <button type="button" class="secondary-button" data-admin-modal-close>Fechar</button>
                </div>
              </form>
            </section>
          ` : ''}
          ${detailSection('Histórico de registro (5 anos)', timelineList((inc.history || []).slice().reverse().map(h => ({ title: `${INCIDENT_STATUS_LABELS[h.status as IncidentStatus] || h.status} (${h.actorRole || h.action})`, meta: formatDateTimePtBr(h.at), detail: h.note }))))}
        </div>
      </section>
    `;
    document.body.append(wrap);
    modalEl = wrap;
    openDetailDialog(wrap, () => { wrap.remove(); modalEl = null; });

    wrap.querySelector<HTMLFormElement>('[data-pg-form="update-incident"]')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const fd = new FormData(ev.currentTarget as HTMLFormElement);
      const commRec = String(fd.get('commRecipient') || '').trim();
      const commSum = String(fd.get('commSummary') || '').trim();
      try {
        const res = await apiPostAdmin<{ replayed: boolean; incident: SecurityIncidentRecord }>(`privacy-gov-inc-update:${inc.id}`, '/admin/gestao-institucional/privacidade/incidentes/atualizar', {
          incidentId: inc.id,
          expectedRevision: inc.revision,
          status: String(fd.get('status')) as IncidentStatus,
          severity: String(fd.get('severity')) as IncidentSeverity,
          relevantRiskOrDamage: String(fd.get('relevantRiskOrDamage')) as IncidentRisk,
          containmentMeasures: String(fd.get('containmentMeasures') || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean),
          actionTaken: String(fd.get('actionTaken') || '').trim(),
          communicationDecision: String(fd.get('communicationDecision')) as CommunicationDecision,
          decisionRationale: String(fd.get('decisionRationale') || '').trim(),
          communicationEntry: commRec && commSum ? {
            recipient: commRec as 'ANPD' | 'TITULARES' | 'UFMT' | 'DIRETORIA',
            kind: (String(fd.get('commKind') || 'INICIAL') as 'INICIAL' | 'COMPLEMENTAR' | 'INTERNA' | 'RETIFICACAO'),
            recordedAt: Date.now(),
            protocolRef: String(fd.get('commProtocolRef') || '').trim(),
            summary: commSum
          } : null,
          preventiveMeasures: String(fd.get('preventiveMeasures') || '').trim(),
          note: String(fd.get('note') || '').trim()
        });
        feedback = { text: `Incidente ${res.incident.incidentCode} atualizado para ${INCIDENT_STATUS_LABELS[res.incident.status]}.`, error: false };
        closeModal();
        await refresh();
      } catch (err: unknown) {
        const e = err as { code?: string; message?: string };
        feedback = { text: e?.message || e?.code || 'Erro ao atualizar incidente.', error: true };
        render();
      }
    });
  }

  function render() {
    const root = container();
    if (!active || !root || !isCurrentRoute()) return;
    root.hidden = false;
    root.classList.add('geapa-admin');
    if (loading) {
      root.innerHTML = patternList({
        headerHtml: header('Privacidade e LGPD', 'Atendimento administrativo aos titulares e registro interno de incidentes.', '', 'pg-heading', 'Gestão Institucional'),
        bodyHtml: skeleton(4)
      });
      return;
    }
    if (errorCode === 'PILOT_DISABLED') {
      root.innerHTML = patternList({
        headerHtml: header('Privacidade e LGPD', 'Governança administrativa de dados pessoais e proteção contra incidentes.', '', 'pg-heading', 'Gestão Institucional'),
        bodyHtml: callout({
          tone: 'pending',
          title: 'Governança administrativa de privacidade desativada neste ambiente',
          message: 'Este painel permanece desabilitado até ativação controlada pelo controle setorial do Core. Nenhuma rotina de expurgo ou notificação automática encontra-se em execução.',
          role: 'status'
        })
      });
      return;
    }
    if (errorCode) {
      root.innerHTML = patternList({
        headerHtml: header('Privacidade e LGPD', 'Governança administrativa de dados pessoais e proteção contra incidentes.', '', 'pg-heading', 'Gestão Institucional'),
        bodyHtml: callout({ tone: 'unavailable', title: 'Acesso ou leitura indisponível', message: errorMsg, role: 'alert' })
      });
      return;
    }
    if (!summary) return;

    const canManageIncidents = summary.permissions ? summary.permissions.canManageIncidents === true : true;
    const canCreateRequests = summary.permissions ? summary.permissions.canCreateRequests === true : true;
    if (!canManageIncidents && tab === 'incidents') tab = 'requests';
    const scopeNotice = !canManageIncidents
      ? callout({ tone: 'info', title: 'Escopo restrito à sua atribuição (Art. 14.3)', message: 'Exibindo exclusivamente solicitações encaminhadas à Diretoria de Recursos Humanos. Registros de incidentes e demais protocolos ficam restritos à Diretoria Administrativa e à Presidência.' })
      : '';
    const reqRows = summary.requests.filter(r => !requestStatusFilter || r.status === requestStatusFilter);
    const bodyHtml = tab === 'requests'
      ? `
        ${scopeNotice}
        <div class="privacy-gov-toolbar">
          <label>Filtrar por situação
            <select data-pg-filter="request-status">
              <option value="">Todas as situações</option>
              ${(Object.keys(REQUEST_STATUS_LABELS) as TitularRequestStatus[]).map(s => `<option value="${s}"${requestStatusFilter === s ? ' selected' : ''}>${esc(REQUEST_STATUS_LABELS[s])}</option>`).join('')}
            </select>
          </label>
          ${canCreateRequests ? `<button type="button" class="primary-button compact-button" data-pg-action="new-request">${icon('plus', 16)} Nova solicitação externa</button>` : ''}
        </div>
        ${reqRows.length ? dataTable({
          caption: 'Protocolo administrativo de solicitações LGPD',
          columns: ['Protocolo', 'Solicitante', 'Classificação', 'Autoridade', 'Prazo (Art. 19)', 'Situação', 'Ação'],
          rowsHtml: reqRows.map(r => `
            <tr>
              <td><strong>${esc(r.protocolCode)}</strong><br><small>${esc(r.intakeChannel)}</small></td>
              <td>${esc(r.requesterName)}<br><small>${esc(r.requesterType)}</small></td>
              <td>${esc(REQUEST_TYPE_LABELS[r.requestType] || r.requestType)}</td>
              <td>${esc(AUTHORITY_LABELS[r.routedAuthority] || r.routedAuthority)}</td>
              <td>${esc(formatDatePtBr(r.deadlineAt))}</td>
              <td>${statusBadge(REQUEST_STATUS_LABELS[r.status] || r.status, statusToneFor(r.status, 'privacy'))}</td>
              <td><button type="button" class="secondary-button compact-button" data-pg-open-request="${esc(r.id)}">Abrir</button></td>
            </tr>
          `).join('')
        }) : emptyState({ title: 'Nenhuma solicitação registrada neste filtro.', description: 'Pedidos enviados pelos titulares em Configurações → Meus dados ou recebidos via secretaria.geapaufmt@gmail.com aparecem aqui.' })}
      `
      : `
        <div class="privacy-gov-toolbar">
          <p class="section-note">${summary.control.smallAgentFormalized ? 'Contagem diferenciada de pequeno porte formalizada.' : 'Prazo padrão ativo: 3 dias úteis (inicial) e 20 dias úteis (complementar, contado da comunicação inicial à ANPD — Art. 6º, § 3º), sem presunção de pequeno porte.'}</p>
          <button type="button" class="primary-button compact-button" data-pg-action="new-incident">${icon('plus', 16)} Registrar incidente</button>
        </div>
        ${summary.incidents.length ? dataTable({
          caption: 'Registro interno de incidentes de segurança e privacidade',
          columns: ['Código', 'Incidente', 'Gravidade', 'Prazo inicial', 'Decisão', 'Situação', 'Ação'],
          rowsHtml: summary.incidents.map(i => `
            <tr>
              <td><strong>${esc(i.incidentCode)}</strong></td>
              <td>${esc(i.title)}<br><small>Conhecimento: ${esc(formatDatePtBr(i.awarenessAt))}</small></td>
              <td>${statusBadge(i.severity, statusToneFor(i.severity, 'privacy'))}</td>
              <td>${esc(formatDatePtBr(i.initialDeadlineAt))} (${i.initialBusinessDays}d úteis)</td>
              <td>${esc(COMM_DECISION_LABELS[i.communicationDecision] || i.communicationDecision)}</td>
              <td>${statusBadge(INCIDENT_STATUS_LABELS[i.status] || i.status, statusToneFor(i.status, 'privacy'))}</td>
              <td><button type="button" class="secondary-button compact-button" data-pg-open-incident="${esc(i.id)}">Gerenciar</button></td>
            </tr>
          `).join('')
        }) : emptyState({ title: 'Nenhum incidente de segurança registrado.', description: 'O registro interno preserva o histórico por no mínimo 5 anos (Art. 10 da Res. CD/ANPD nº 15/2024), sem disparo automático externo.' })}
      `;

    const subtabsHtml = `
      <nav class="geapa-module-tabs institutional-tabs privacy-gov-subtabs" role="tablist" aria-label="Áreas de Privacidade e LGPD">
        <button type="button" role="tab" aria-selected="${tab === 'requests' ? 'true' : 'false'}" class="privacy-gov-tab"${tab === 'requests' ? ' aria-current="page"' : ''} data-pg-tab="requests">Solicitações de Titulares (${summary.stats.totalRequests})</button>
        ${canManageIncidents ? `<button type="button" role="tab" aria-selected="${tab === 'incidents' ? 'true' : 'false'}" class="privacy-gov-tab"${tab === 'incidents' ? ' aria-current="page"' : ''} data-pg-tab="incidents">Incidentes de Segurança (${summary.stats.totalIncidents})</button>` : ''}
      </nav>
    `;

    const metricItems: [string, string | number][] = [
      ['Perfil atuante', AUTHORITY_LABELS[summary.actorRole as RoutedAuthority] || summary.actorRole],
      ['Solicitações abertas', summary.stats.openRequests],
      ['Solicitações vencidas', summary.stats.overdueRequests],
      ...(canManageIncidents ? [['Incidentes abertos', summary.stats.openIncidents] as [string, number]] : [])
    ];

    root.innerHTML = patternList({
      headerHtml: header(
        'Privacidade e LGPD',
        'Protocolo administrativo do Art. 18 (sem guarda de documentos de identidade nem acesso cadastral genérico) e registro de incidentes (Res. CD/ANPD nº 15/2024).',
        '',
        'pg-heading',
        'Gestão Institucional',
        `<button type="button" class="secondary-button compact-button" data-pg-action="refresh">${icon('refresh', 16)} Atualizar</button>`
      ),
      noticeHtml: feedback.text ? callout({ tone: feedback.error ? 'unavailable' : 'completed', message: feedback.text, role: feedback.error ? 'alert' : 'status' }) : '',
      statusHtml: metrics(metricItems) + subtabsHtml,
      bodyHtml
    });

    root.querySelectorAll<HTMLElement>('[data-pg-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        tab = btn.dataset.pgTab === 'incidents' ? 'incidents' : 'requests';
        render();
      });
    });
    root.querySelector<HTMLSelectElement>('[data-pg-filter="request-status"]')?.addEventListener('change', (ev) => {
      requestStatusFilter = (ev.currentTarget as HTMLSelectElement).value;
      render();
    });
    root.querySelector('[data-pg-action="refresh"]')?.addEventListener('click', () => { void refresh(); });
    root.querySelector('[data-pg-action="new-request"]')?.addEventListener('click', openNewRequestModal);
    root.querySelector('[data-pg-action="new-incident"]')?.addEventListener('click', openNewIncidentModal);
    root.querySelectorAll<HTMLElement>('[data-pg-open-request]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = summary?.requests.find(r => r.id === btn.dataset.pgOpenRequest);
        if (target) openRequestDetailModal(target);
      });
    });
    root.querySelectorAll<HTMLElement>('[data-pg-open-incident]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = summary?.incidents.find(i => i.id === btn.dataset.pgOpenIncident);
        if (target) openIncidentDetailModal(target);
      });
    });
  }

  const onNavChange = () => {
    if (!active) return;
    if (isCurrentRoute()) void refresh();
    else closeModal();
  };
  const onClear = () => {
    summary = null;
    errorCode = '';
    feedback = { text: '', error: false };
    closeModal();
  };
  document.addEventListener('portal:navigationchange', onNavChange);
  document.addEventListener('portal:act-session-cleared', onClear);
  if (isCurrentRoute()) void refresh();

  return () => {
    active = false;
    closeModal();
    document.removeEventListener('portal:navigationchange', onNavChange);
    document.removeEventListener('portal:act-session-cleared', onClear);
  };
}

if (typeof window !== 'undefined') {
  mountAdminPrivacyGovernance();
}
