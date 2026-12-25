import {esc,badge,statusBadge,actionDisclosure,techDetails,detailFacts,detailSection,openDetailDialog,closeDetailDialog} from './design-system.mjs';
import {checkedBlob} from './institutional-document-files.mjs';
import {buildDocPayload,renderDocActionModal,renderSectionEditorRow,syncDocFormatRequirements} from './institutional-documents-workspace.mjs';

export interface NormSection {
 id: string;
 heading: string;
 body: string;
 items?: string[];
 links?: Array<{ label: string; href: string }>;
}

export interface NormStructuredContent {
 schemaVersion: string;
 format: string;
 preamble?: string;
 sections: NormSection[];
}

export interface NormManifestationConfig {
 mode: 'NONE' | 'ACCEPTANCE' | 'ACKNOWLEDGMENT' | 'SPECIFIC_CONSENT';
 targetAudiences: string[];
 blockingEnforced: boolean;
 note?: string;
 purposeId?: string | null;
 purposeSummary?: string;
}

export interface NormActiveDraft {
 draftRevision: number;
 title: string;
 shortName?: string | null;
 description: string;
 accessLevel: string;
 publicOrder?: number;
 publicSlug?: string | null;
 parentDocumentId?: string | null;
 annexLabel?: string | null;
 canonicalFormat: string;
 changeNature: 'MATERIAL' | 'EDITORIAL';
 summary: string;
 effectiveFrom: string;
 officialVersionNumber?: string | null;
 approvalReference?: string | null;
 approvedOn?: string | null;
 publicUrl?: string;
 structuredContent?: NormStructuredContent | null;
 contentSha256?: string | null;
 officialFile?: NormFileDescriptor | null;
 manifestationConfig?: NormManifestationConfig;
 updatedAt?: number;
 updatedByPersonId?: string;
}

export interface NormFileDescriptor {
 fileId: string;
 name: string;
 mime: string;
 size: number;
 sha256: string;
 origin?: string;
 addedAt?: number;
}

export interface NormMinutesEvidence {
 mode: 'UPLOADED_ATTACHMENT' | 'EXISTING_GOVERNANCE_RECORD';
 file?: NormFileDescriptor;
 governanceRecordId?: string;
 governanceRecordRevision?: number;
 fileId?: string;
 fileName?: string;
 sha256?: string;
 title?: string;
 accessLevel: string;
 meetingDate?: string | null;
 meetingKind: string;
 normativeBasis: string;
}

export interface NormContestation {
 id: string;
 cycle: number;
 proposalRevision: number;
 contestantPersonId: string;
 contestantRoleKey: string;
 at: number;
 reason: string;
 operationId: string;
 status: string;
 resolution: null | {
  at: number;
  resolvedByPersonId: string;
  resolvedByRoleKey: string;
  decision: string;
  rationale: string;
  basis: string;
  operationId: string;
  nextAction: string;
 };
}

export interface NormEditorialRevision {
 editorialRevision: number;
 officialFile: NormFileDescriptor | null;
 publicUrl: string;
 summary: string;
 authorPersonId: string | null;
 publishedAt: number | null;
 publicationOperationId: string | null;
}

export interface NormVersionView {
 id: string;
 instrumentId: string;
 documentCategory?: 'NORMATIVE' | 'POLICY' | 'GUIDANCE' | 'REFERENCE';
 documentSubtype?: string;
 version: string;
 versionNumber?: string | null;
 internalSequenceNumber?: string | null;
 changeNature?: 'MATERIAL' | 'EDITORIAL' | null;
 canonicalFormat?: string;
 structuredContent?: NormStructuredContent | null;
 contentSha256?: string | null;
 pairedContentSha256?: string | null;
 versionBindingKey?: string | null;
 approvalReference?: string | null;
 approvalDateStatus?: 'INFORMED' | 'INDETERMINATE' | 'NOT_APPLICABLE' | null;
 evidenceRecordedAt?: number | null;
 manifestationConfig?: NormManifestationConfig | null;
 officialDenomination?: string;
 editorialRevision: number;
 status: string;
 validityState: 'VIGENTE' | 'VIGENCIA_FUTURA' | 'HISTORICA' | 'REVOGADA';
 supersededPendingPublication: boolean;
 approvedOn: string | null;
 effectiveFrom: string;
 submittedAt: number | null;
 publishedAt: number | null;
 coreIntegratedAt: number | null;
 operationalIntegration: {
  integrated: boolean;
  integratedAt: number | null;
  policyRefs: string[];
  note: string;
 };
 summary: string;
 authorPersonId: string | null;
 authorRoleKey: string | null;
 officialFile: NormFileDescriptor | null;
 publicUrl: string;
 minutesEvidence: NormMinutesEvidence | null;
 conferenceOutcome: string | null;
 contestationsSummary: NormContestation[];
 editorialRevisions: NormEditorialRevision[];
 sourceUpdateId?: string | null;
 publicationOperationId: string | null;
}

export interface NormUpdateView {
 id: string;
 revision: number;
 proposalRevision: number;
 instrumentId: string;
 instrumentKind: string;
 instrumentTitle: string;
 instrumentCode: string;
 operationKind: 'EDITORIAL_UPDATE' | 'NORMATIVE_UPDATE' | 'INITIAL_REGISTRATION' | 'REVOCATION' | 'REPLACEMENT';
 nature: 'EDITORIAL' | 'NORMATIVE';
 state: 'DRAFT' | 'IN_CONFERENCE' | 'CONTESTED' | 'PUBLISHED' | 'CANCELLED';
 baseVersionId: string | null;
 baseVersionLabel: string | null;
 targetVersionLabel: string;
 officialDenomination?: string;
 summary: string;
 approvedOn: string | null;
 effectiveFrom: string;
 publicUrl: string;
 officialFile: NormFileDescriptor | null;
 minutesEvidence: NormMinutesEvidence | null;
 requiresMemberAcknowledgment: boolean;
 boardId: string;
 authorPersonId: string;
 authorRoleKey: string;
 authorActingAsPresident: boolean;
 submittedAt: number;
 contentHash: string;
 conference: {
  cycle: number;
  timezone: string;
  businessDays: number;
  startCivilDate: string;
  endCivilDate: string;
  startsAt: number;
  endsAt: number;
  closingAtInclusive?: number;
  closingConvention?: string;
  calendarRef?: {
   source: string;
   controlRevision: number | null;
   calendarVersion: string;
   calendarHash: string;
   skippedHolidays: string[];
  };
  notifiedDirectorPersonIds: string[];
 };
 contestations: NormContestation[];
 publication: null | {
  publishedAt: number;
  operationId: string;
  publishedVersionId: string;
  publishedEditorialRevision: number;
  publicDocumentId: string | null;
  conferenceOutcome: string;
 };
 cancellation: null | {
  cancelledAt: number;
  cancelledByPersonId: string;
  reason: string;
  operationId: string;
 };
 canContest: boolean;
 canResolve: boolean;
 canCancel: boolean;
}

export interface NormMetadataHistoryEntry {
 at: number;
 operationId: string;
 actorPersonId: string;
 actorRoleKey: string;
 actingAsPresident: boolean;
 reason: string;
 before: {shortName: string | null; description: string};
 after: {shortName: string | null; description: string};
}

export interface NormInstrumentView {
 id: string;
 revision: number;
 documentCategory?: 'NORMATIVE' | 'POLICY' | 'GUIDANCE' | 'REFERENCE';
 documentSubtype?: string;
 kind: 'REGIMENTO' | 'NORMA_COMPLEMENTAR' | 'OUTRO';
 code: string;
 number?: string | null;
 year?: number | null;
 officialDenomination?: string;
 title: string;
 shortName?: string | null;
 displayLabel?: string;
 description: string;
 publicAccess: string;
 publicOrder?: number;
 publicSlug?: string | null;
 parentDocumentId?: string | null;
 annexLabel?: string | null;
 canonicalFormat?: string;
 versionNumber?: string | null;
 manifestationConfig?: NormManifestationConfig;
 activeDraft?: NormActiveDraft | null;
 structuredContent?: NormStructuredContent | null;
 archival?: { archivedAt: number; summary: string; operationId: string } | null;
 lifecycleState: 'ACTIVE' | 'DRAFT' | 'ARCHIVED' | 'REVOKED' | 'REPLACED';
 currentVersionId: string | null;
 latestPublishedVersionId: string | null;
 activeUpdateId: string | null;
 replacedByInstrumentId: string | null;
 revocation: null | {approvedOn: string; effectiveFrom: string; summary: string; recordedAt: number; operationId: string};
 metadataHistory?: NormMetadataHistoryEntry[];
 canEditMetadata?: boolean;
 pendingAlreadyEffective: boolean;
 pendingDocumentUpdate?: null | {operationKind?: string; effectiveFrom: string; approvedOn?: string | null; officialDenomination?: string; notice?: string; appliesToVersionId?: string | null};
 versions: NormVersionView[];
 updates: NormUpdateView[];
}

export interface AvailableMinuteOption {
 governanceRecordId: string;
 governanceRecordRevision: number;
 title: string;
 meetingDate: string | null;
 files: {fileId: string; name: string; sha256: string}[];
}

export interface NormManagementView {
 schemaVersion: 'institutional-norm-management-view-v1';
 todayCuiaba: string;
 conferenceBusinessDays: number;
 timezone: string;
 boardId: string | null;
 personId: string | null;
 canInitiateUpdate: boolean;
 canContestUpdate: boolean;
 actingAsPresident: boolean;
 competentRoleKey: string | null;
 documentFilesEnabled: boolean;
 instruments: NormInstrumentView[];
 availableMinutes: AvailableMinuteOption[];
}

const VALIDITY_LABELS: Record<string, string> = {
 VIGENTE: 'Vigente',
 VIGENCIA_FUTURA: 'Publicada · Vigência futura',
 HISTORICA: 'Histórica',
 REVOGADA: 'Revogada'
};

const UPDATE_STATE_LABELS: Record<string, string> = {
 DRAFT: 'Rascunho',
 IN_CONFERENCE: 'Em conferência administrativa',
 CONTESTED: 'Contestado · Publicação suspensa',
 PUBLISHED: 'Publicado automaticamente',
 CANCELLED: 'Encerrado sem publicação'
};

const ROLE_LABELS: Record<string, string> = {
 PRESIDENTE: 'Presidente',
 DIRETOR_ADMINISTRATIVO: 'Diretor Administrativo',
 VICE_PRESIDENTE: 'Vice-Presidente (em substituição da Presidência)'
};

function fmtDate(iso: string | null | undefined): string {
 if (!iso) return '—';
 const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
 return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

function fmtDateTime(ms: number | null | undefined, zeroLabel = '—'): string {
 if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return ms === 0 ? zeroLabel : '—';
 try {
  return new Date(ms).toLocaleString('pt-BR', {timeZone: 'America/Cuiaba', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'}) + ' (Cuiabá)';
 } catch {
  return new Date(ms).toISOString();
 }
}

function minutesBasisText(kind: string): string {
 return kind === 'REGIMENTO'
  ? 'Ata da reunião extraordinária dos membros efetivos (art. 41 do Regimento Interno).'
  : 'Ata da reunião da Diretoria que aprovou a criação, alteração ou revogação da norma (art. 39 do Regimento Interno).';
}

function renderMinutesSummary(m: NormMinutesEvidence | null, sourceKind: 'UPDATE' | 'VERSION', sourceId: string): string {
 if (!m) return '<p>Dispensada para atualização editorial.</p>';
 const dlBtn = m.mode === 'UPLOADED_ATTACHMENT' && m.file
  ? `<button type="button" class="secondary-button" data-norm-attachment="${esc(sourceKind)}:${esc(sourceId)}:${esc(m.file.fileId)}">Baixar ata (${esc(m.file.name)})</button><span data-norm-attachment-slot="${esc(m.file.fileId)}"></span>`
  : m.mode === 'EXISTING_GOVERNANCE_RECORD'
   ? `<small>Vinculada ao registro de Governança ${esc(m.governanceRecordId || '')} (${esc(m.title || m.fileName || '')})</small>`
   : '';
 return detailFacts([
  ['Fundamento documental', m.normativeBasis === 'ART_41_REGIMENTO' ? 'Art. 41 — Assembleia Extraordinária de membros efetivos' : 'Art. 39 — Reunião da Diretoria'],
  ['Acesso à ata', m.accessLevel === 'BOARD_RESTRICTED' ? 'Restrito à Diretoria' : 'Restrito aos membros'],
  ['Integridade SHA-256', m.file?.sha256 || m.sha256 || '—']
 ]) + dlBtn;
}

function renderContestations(items: NormContestation[]): string {
 if (!items.length) return '<p>Nenhuma contestação registrada.</p>';
 return items.map(c => `<article class="geapa-record norm-contestation" data-contestation-id="${esc(c.id)}">
  <header class="geapa-record-head"><strong>Contestação · Revisão ${c.proposalRevision}</strong>${badge(c.status === 'OPEN' ? 'Aberta' : 'Resolvida', c.status === 'OPEN')}</header>
  ${detailFacts([
   ['Contestante', `${c.contestantPersonId} (${c.contestantRoleKey})`],
   ['Registrada em', fmtDateTime(c.at)],
   ['Motivo', c.reason],
   ['Recibo', c.operationId]
  ])}
  ${c.resolution ? detailSection('Resolução registrada', detailFacts([
   ['Decisão operacional', c.resolution.decision === 'REVISE_CONTENT' ? 'Nova revisão da proposta e reinício da conferência' : 'Resolução institucional sem alteração de conteúdo e reinício da conferência'],
   ['Responsável', `${c.resolution.resolvedByPersonId} (${c.resolution.resolvedByRoleKey})`],
   ['Data', fmtDateTime(c.resolution.at)],
   ['Fundamento institucional', c.resolution.basis],
   ['Justificativa', c.resolution.rationale],
   ['Recibo', c.resolution.operationId]
  ])) : ''}
 </article>`).join('');
}

function instrumentDisplayTitle(inst: NormInstrumentView): string {
 if (inst.displayLabel) return inst.displayLabel;
 if (inst.shortName) return inst.shortName;
 if (inst.kind === 'REGIMENTO') return inst.officialDenomination || 'Regimento Interno';
 if (inst.kind === 'NORMA_COMPLEMENTAR' && inst.number && inst.year) {
  const prefix = `Norma Complementar nº ${inst.number}/${inst.year}`;
  return inst.title.startsWith(prefix) ? inst.title : prefix;
 }
 return inst.title;
}

export function renderNormManagementOverview(m: NormManagementView, selectedInstrumentId: string): string {
 const normInstruments = m.instruments.filter(i => !i.documentCategory || i.documentCategory === 'NORMATIVE');
 const selected = normInstruments.find(i => i.id === selectedInstrumentId) || null;
 const topAction = m.canInitiateUpdate
  ? '<button type="button" data-norm-action="register">Registrar nova Norma Complementar</button>'
  : '';
 const cards = normInstruments.map(inst => {
  const current = inst.versions.find(v => v.validityState === 'VIGENTE') || null;
  const upcoming = inst.versions.find(v => v.validityState === 'VIGENCIA_FUTURA') || null;
  const activeUpd = inst.activeUpdateId ? inst.updates.find(u => u.id === inst.activeUpdateId) || null : null;
  const heading = instrumentDisplayTitle(inst);
  const kindLabel = inst.kind === 'REGIMENTO' ? 'Regimento Interno' : inst.kind === 'NORMA_COMPLEMENTAR' ? 'Norma Complementar' : 'Outro instrumento';
  const numLabel = inst.number && inst.year ? `Nº ${inst.number}/${inst.year}` : '';
  const statusText = inst.lifecycleState === 'REVOKED' ? 'Revogada' : inst.lifecycleState === 'REPLACED' ? 'Substituída' : current ? (current.supersededPendingPublication ? 'Edição anterior · Atualização já vigente' : `Vigente · ${current.version}`) : upcoming ? `Vigência futura · ${upcoming.version}` : 'Em conferência';
  const statusTone = inst.lifecycleState === 'REVOKED' ? 'unavailable' : inst.lifecycleState === 'REPLACED' ? 'neutral' : (activeUpd || inst.pendingAlreadyEffective || upcoming || current?.supersededPendingPublication) ? 'pending' : current ? 'completed' : 'info';
  const secActions = [
   m.canInitiateUpdate && inst.lifecycleState === 'ACTIVE' && !activeUpd && inst.versions.length ? `<button type="button" data-norm-action="update" data-norm-instrument="${esc(inst.id)}">Atualizar documento</button>` : '',
   inst.canEditMetadata ? `<button type="button" class="secondary-button" data-norm-action="metadata" data-norm-instrument="${esc(inst.id)}">Editar nome/descrição</button>` : ''
  ].filter(Boolean).join('');
  return `<article class="geapa-record norm-instrument-card" data-norm-instrument-card="${esc(inst.id)}">
   <header class="geapa-record-head">
    <div><h3>${esc(heading)}</h3><small class="geapa-record-subid">${esc([kindLabel, numLabel].filter(Boolean).join(' · '))}</small></div>
    ${statusBadge(statusText, statusTone)}
   </header>
   <p>${esc(inst.description)}</p>
   ${current ? `<p><strong>${esc(current.officialDenomination || current.version)}</strong> · Vigência desde ${esc(fmtDate(current.effectiveFrom))} (rev. ${current.editorialRevision})${current.supersededPendingPublication ? (activeUpd ? ' · <strong>Atualização já vigente em conferência</strong>' : ' · <strong>Atualização já vigente aguardando registro documental</strong>') : ''}</p>` : ''}
   ${inst.pendingDocumentUpdate && !activeUpd ? `<p class="geapa-detail-note">${esc(inst.pendingDocumentUpdate.notice || 'Atualização normativa com vigência institucional em curso aguardando cadastro no workspace.')}</p>` : ''}
   ${upcoming ? `<p><strong>Vigência futura:</strong> ${esc(upcoming.officialDenomination || upcoming.version)} a partir de ${esc(fmtDate(upcoming.effectiveFrom))}</p>` : ''}
   ${activeUpd ? `<p class="geapa-detail-note">${esc(UPDATE_STATE_LABELS[activeUpd.state] || activeUpd.state)} · Prazo: ${esc(fmtDate(activeUpd.conference.endCivilDate))} (${esc(activeUpd.conference.timezone)})</p>` : ''}
   <footer class="geapa-record-foot">
    <button type="button" class="primary-button compact-button" data-norm-select="${esc(inst.id)}">Consultar instrumento</button>
    ${secActions ? actionDisclosure(secActions) : ''}
   </footer>
  </article>`;
 }).join('');

 const detailHtml = selected ? renderInstrumentWorkspace(m, selected) : '';
 return `<section class="norm-management-workspace" data-norm-management>
  <header class="norm-management-head">
   <div>
    <h3>Instrumentos normativos institucionais</h3>
    <p>Versionamento canônico, conferência da Diretoria (${m.conferenceBusinessDays} dias úteis · ${esc(m.timezone)}) e histórico imutável. A conferência não substitui a deliberação formal exigida pelo Regimento.</p>
   </div>
   <div class="norm-management-actions">
    ${topAction}
    <button type="button" class="secondary-button" data-norm-status-check>Consultar último envio normativo</button>
   </div>
  </header>
  ${m.actingAsPresident ? '<p class="geapa-board-notice" role="status">Competência verificada pelo Core: Vice-Presidência em substituição regular da Presidência.</p>' : ''}
  ${!selected ? `<div class="geapa-record-grid">${cards || '<p>Nenhum instrumento normativo canônico cadastrado ainda.</p>'}</div>` : detailHtml}
 </section>`;
}

export function renderInstrumentWorkspace(m: NormManagementView, inst: NormInstrumentView): string {
 const current = inst.versions.find(v => v.validityState === 'VIGENTE') || null;
 const upcoming = inst.versions.find(v => v.validityState === 'VIGENCIA_FUTURA') || null;
 const activeUpd = inst.activeUpdateId ? inst.updates.find(u => u.id === inst.activeUpdateId) || null : null;

 const actions: string[] = ['<button type="button" class="secondary-button" data-norm-select="">Voltar aos instrumentos</button>'];
 if (m.canInitiateUpdate && inst.lifecycleState === 'ACTIVE' && !activeUpd && inst.versions.length) {
  actions.push(`<button type="button" data-norm-action="update" data-norm-instrument="${esc(inst.id)}">Atualizar documento</button>`);
 }
 if (inst.canEditMetadata) {
  actions.push(`<button type="button" class="secondary-button" data-norm-action="metadata" data-norm-instrument="${esc(inst.id)}">Editar nome/descrição</button>`);
 }
 if (m.canInitiateUpdate && inst.lifecycleState === 'ACTIVE' && !activeUpd && inst.kind !== 'REGIMENTO' && inst.versions.length) {
  actions.push(`<button type="button" class="secondary-button" data-norm-action="revoke" data-norm-instrument="${esc(inst.id)}">Revogar instrumento</button>`);
 }

 const activeConferenceHtml = activeUpd ? `<section class="norm-conference-panel" data-norm-conference="${esc(activeUpd.id)}">
  <header class="geapa-record-head">
   <h4>Conferência administrativa em andamento</h4>
   ${statusBadge(UPDATE_STATE_LABELS[activeUpd.state] || activeUpd.state, activeUpd.state === 'CONTESTED' ? 'pending' : 'info')}
  </header>
  ${activeUpd.nature === 'NORMATIVE' && activeUpd.effectiveFrom <= m.todayCuiaba ? '<p class="geapa-board-notice" role="status">Atenção: esta atualização normativa já possui vigência institucional (' + esc(fmtDate(activeUpd.effectiveFrom)) + '), encontrando-se em conferência documental no Portal.</p>' : ''}
  ${detailFacts([
   ['Submissão administrativa', `${activeUpd.id} (proposta rev. ${activeUpd.proposalRevision} · ciclo ${activeUpd.conference.cycle})`],
   ['Natureza', activeUpd.nature === 'EDITORIAL' ? 'Atualização editorial (sem alteração de conteúdo material)' : activeUpd.operationKind === 'REVOCATION' ? 'Revogação integral' : activeUpd.operationKind === 'INITIAL_REGISTRATION' ? 'Registro inicial normativo' : activeUpd.operationKind === 'REPLACEMENT' ? 'Substituição de instrumento normativo' : 'Atualização normativa'],
   ['Versão de referência', activeUpd.baseVersionLabel || 'Registro inicial'],
   ['Denominação oficial proposta', activeUpd.officialDenomination || activeUpd.targetVersionLabel],
   ['Código interno da versão', activeUpd.targetVersionLabel],
   ['Responsável pela submissão', `${activeUpd.authorPersonId} · ${ROLE_LABELS[activeUpd.authorRoleKey] || activeUpd.authorRoleKey}${activeUpd.authorActingAsPresident ? ' (substituição da Presidência)' : ''}`],
   ['Submetida em', fmtDateTime(activeUpd.submittedAt)],
   ['Prazo de conferência', `${activeUpd.conference.businessDays} dias úteis · encerra em ${fmtDate(activeUpd.conference.endCivilDate)} às 23:59:59 (${activeUpd.conference.timezone})${activeUpd.conference.calendarRef ? ` · calendário ${activeUpd.conference.calendarRef.calendarVersion}` : ''}`],
   ['Aprovação institucional', fmtDate(activeUpd.approvedOn)],
   ['Início da vigência', fmtDate(activeUpd.effectiveFrom)],
   ['Comunicação aos membros', activeUpd.nature === 'NORMATIVE' ? 'Obrigatória após publicação (com resumo, vigência, acesso ao documento e “Tomei ciência” não bloqueante)' : 'Dispensada (atualização editorial)'],
   ['Resumo das alterações', activeUpd.summary]
  ])}
  <div class="norm-conference-files">
   ${activeUpd.officialFile ? `<button type="button" class="secondary-button" data-norm-attachment="UPDATE:${esc(activeUpd.id)}:${esc(activeUpd.officialFile.fileId)}">Baixar PDF proposto (${esc(activeUpd.officialFile.name)})</button><span data-norm-attachment-slot="${esc(activeUpd.officialFile.fileId)}"></span>` : ''}
   ${renderMinutesSummary(activeUpd.minutesEvidence, 'UPDATE', activeUpd.id)}
  </div>
  ${detailSection('Contestações e resoluções desta proposta', renderContestations(activeUpd.contestations))}
  <div class="norm-conference-actions">
   ${activeUpd.canContest ? `<button type="button" data-norm-action="contest" data-norm-update="${esc(activeUpd.id)}">Contestar atualização</button>` : ''}
   ${activeUpd.canResolve ? `<button type="button" data-norm-action="resolve" data-norm-update="${esc(activeUpd.id)}">Resolver contestação</button>` : ''}
   ${activeUpd.canCancel ? `<button type="button" class="secondary-button" data-norm-action="cancel" data-norm-update="${esc(activeUpd.id)}">Encerrar sem publicação</button>` : ''}
  </div>
 </section>` : '';

 const historyHtml = inst.versions.map(v => `<article class="geapa-record norm-version-card" data-norm-version="${esc(v.id)}">
  <header class="geapa-record-head">
   <h4>${esc(v.officialDenomination || v.version)} · Revisão documental ${v.editorialRevision}</h4>
   ${statusBadge(v.validityState === 'VIGENTE' && v.supersededPendingPublication ? 'Edição anterior · Atualização já vigente' : (VALIDITY_LABELS[v.validityState] || v.validityState), v.validityState === 'VIGENCIA_FUTURA' || v.supersededPendingPublication ? 'pending' : v.validityState === 'VIGENTE' ? 'completed' : 'neutral')}
  </header>
  ${v.supersededPendingPublication ? `<p class="geapa-detail-note">Atenção: existe atualização normativa já vigente aguardando ${activeUpd ? 'conclusão da conferência documental' : 'cadastro e publicação da nova versão documental no Portal'}.</p>` : ''}
  ${detailFacts([
   ['Denominação oficial', v.officialDenomination || v.version],
   ['Revisão documental', String(v.editorialRevision)],
   ['Data de aprovação institucional', fmtDate(v.approvedOn)],
   ['Data de início da vigência', fmtDate(v.effectiveFrom)],
   ['Data de submissão', fmtDateTime(v.submittedAt)],
   ['Data de publicação no Portal', fmtDateTime(v.publishedAt, 'Não comprovada eletronicamente')],
   ['Integração operacional ao Core', v.operationalIntegration.integrated ? fmtDateTime(v.coreIntegratedAt) : 'Não integrada automaticamente — ' + v.operationalIntegration.note],
   ['Resultado da conferência', v.conferenceOutcome === 'NO_CONTESTATION_DEADLINE_ELAPSED' ? 'Concluída sem contestação pendente (publicação automática)' : 'Registro consolidado'],
   ['Resumo das alterações', v.summary || '—']
  ])}
  ${techDetails('Identificadores técnicos e custódia', [
   ['Código interno da versão material', v.version],
   ['Identificador imutável da versão', v.id],
   ['Submissão administrativa', v.sourceUpdateId || 'Registro canônico anterior'],
   ['Responsável pelo registro', v.authorPersonId ? `${v.authorPersonId} (${v.authorRoleKey || ''})` : 'Registro canônico anterior'],
   ['Recibo canônico', v.publicationOperationId || '—'],
   ['SHA-256 do PDF oficial', v.officialFile?.sha256 || '—']
  ])}
  <div class="norm-version-files">
   ${v.publicUrl ? `<a class="secondary-button" href="${esc(v.publicUrl)}" target="_blank" rel="noopener noreferrer">Abrir documento público oficial</a>` : ''}
   ${v.officialFile ? `<button type="button" class="secondary-button" data-norm-attachment="VERSION:${esc(v.id)}:${esc(v.officialFile.fileId)}">Baixar PDF oficial (${esc(v.officialFile.name)})</button><span data-norm-attachment-slot="${esc(v.officialFile.fileId)}"></span>` : ''}
  </div>
  ${detailSection('Ata comprobatória vinculada', renderMinutesSummary(v.minutesEvidence, 'VERSION', v.id))}
  ${v.editorialRevisions.length ? `<details class="geapa-tech-details"><summary>Revisões editoriais anteriores (${v.editorialRevisions.length})</summary>${v.editorialRevisions.map(er => detailFacts([
   ['Revisão documental', String(er.editorialRevision)],
   ['Publicada em', fmtDateTime(er.publishedAt, 'Não comprovada eletronicamente')],
   ['Resumo', er.summary || '—'],
   ['SHA-256 preservado', er.officialFile?.sha256 || '—']
  ]) + (er.officialFile ? `<button type="button" class="secondary-button" data-norm-attachment="VERSION:${esc(v.id)}:${esc(er.officialFile.fileId)}">Baixar PDF rev. ${er.editorialRevision}</button><span data-norm-attachment-slot="${esc(er.officialFile.fileId)}"></span>` : '')).join('')}</details>` : ''}
  ${v.contestationsSummary.length ? `<details><summary>Contestações e resoluções (${v.contestationsSummary.length})</summary>${renderContestations(v.contestationsSummary)}</details>` : ''}
 </article>`).join('');

 return `<section class="norm-instrument-detail" data-norm-selected="${esc(inst.id)}">
  <header class="geapa-record-head">
   <div>
    <h3>${esc(instrumentDisplayTitle(inst))}</h3>
    <small class="geapa-record-subid">${esc(inst.code)} · ${inst.kind === 'REGIMENTO' ? 'Regimento Interno' : inst.kind === 'NORMA_COMPLEMENTAR' ? 'Norma Complementar' : 'Outro instrumento'} · Acesso: ${esc(inst.publicAccess)}</small>
   </div>
   <div class="norm-instrument-actions">${actions.join('')}</div>
  </header>
  ${detailFacts([
   ['Tipo de instrumento', inst.kind === 'REGIMENTO' ? 'Regimento Interno' : inst.kind === 'NORMA_COMPLEMENTAR' ? 'Norma Complementar' : 'Outro'],
   ['Número e ano', inst.number && inst.year ? `${inst.number}/${inst.year}` : (inst.number || (inst.year ? String(inst.year) : 'Não aplicável'))],
   ['Denominação oficial', inst.officialDenomination || (inst.kind === 'REGIMENTO' ? 'Regimento Interno' : inst.title)],
   ['Título oficial', inst.title],
   ['Nome abreviado para exibição', inst.shortName || 'Padrão do instrumento'],
   ['Descrição ou assunto', inst.description]
  ])}
  ${techDetails('Identificadores técnicos do instrumento', [['Identificador canônico imutável', inst.id], ['Código institucional', inst.code]])}
  ${current ? `<p class="geapa-board-notice"><strong>${current.supersededPendingPublication ? (activeUpd ? 'Edição cadastrada anterior (atualização já vigente em conferência)' : 'Versão cadastrada no workspace (há atualização já vigente pendente de cadastro)') : 'Versão vigente'}:</strong> ${esc(current.officialDenomination || current.version)} (${esc(current.version)} · rev. ${current.editorialRevision}) · Vigência desde ${esc(fmtDate(current.effectiveFrom))}${current.publishedAt ? ` · Publicada em ${esc(fmtDateTime(current.publishedAt))}` : ''}</p>` : ''}
  ${inst.pendingDocumentUpdate && !activeUpd ? `<p class="geapa-board-notice" role="status"><strong>Situação normativa comprovada e atualização documental pendente (${esc(fmtDate(inst.pendingDocumentUpdate.effectiveFrom))}):</strong> ${esc(inst.pendingDocumentUpdate.officialDenomination || 'Atualização normativa vigente')} — ${esc(inst.pendingDocumentUpdate.notice || 'Aguardando cadastro da nova versão via “Atualizar documento”.')}</p>` : ''}
  ${upcoming ? `<p class="geapa-board-notice"><strong>Versão publicada com vigência futura:</strong> ${esc(upcoming.officialDenomination || upcoming.version)} (${esc(upcoming.version)}) · Início da vigência em ${esc(fmtDate(upcoming.effectiveFrom))}</p>` : ''}
  ${inst.revocation ? `<p class="geapa-board-notice"><strong>Instrumento revogado:</strong> Aprovação em ${esc(fmtDate(inst.revocation.approvedOn))} · Vigência da revogação em ${esc(fmtDate(inst.revocation.effectiveFrom))}. ${esc(inst.revocation.summary)}</p>` : ''}
  ${activeConferenceHtml}
  ${detailSection('Histórico cronológico de versões e revisões', historyHtml || '<p>Nenhuma versão publicada ainda para este instrumento.</p>')}
  ${inst.metadataHistory?.length ? `<details><summary>Histórico administrativo de nome abreviado e descrição (${inst.metadataHistory.length})</summary>${inst.metadataHistory.slice().reverse().map(entry => detailFacts([
   ['Responsável', `${entry.actorPersonId} (${entry.actorRoleKey})`],
   ['Registrado em', fmtDateTime(entry.at)],
   ['Nome abreviado anterior', entry.before.shortName || '—'],
   ['Nome abreviado atualizado', entry.after.shortName || '—'],
   ['Descrição anterior', entry.before.description],
   ['Descrição atualizada', entry.after.description],
   ['Motivo', entry.reason],
   ['Recibo', entry.operationId]
  ])).join('')}</details>` : ''}
 </section>`;
}

export function renderMetadataModal(inst: NormInstrumentView): string {
 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="norm-metadata-title">
  <header class="modal-topbar">
   <h2 id="norm-metadata-title">Editar nome abreviado e descrição — ${esc(instrumentDisplayTitle(inst))}</h2>
   <button type="button" data-admin-modal-close aria-label="Fechar formulário">×</button>
  </header>
  <p class="geapa-board-notice">Alteração restrita aos metadados cadastrais de exibição, com registro de auditoria. Não inicia conferência normativa, não notifica os membros e não modifica conteúdo, identificador canônico (${esc(inst.id)}), denominação oficial nem vigência.</p>
  <form data-norm-metadata-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}">
   <label>Identificador canônico (imutável)<input value="${esc(inst.id)}" readonly disabled></label>
   <label>Nome abreviado para exibição (opcional, máx. 120 caracteres)<input name="shortName" maxlength="120" value="${esc(inst.shortName || '')}" placeholder="Ex.: ${esc(inst.kind === 'REGIMENTO' ? 'Regimento Interno' : instrumentDisplayTitle(inst))}"></label>
   <label>Descrição ou assunto<textarea name="description" required minlength="5" maxlength="1000">${esc(inst.description)}</textarea></label>
   <label>Motivo administrativo da atualização cadastral<textarea name="reason" required minlength="5" maxlength="1000" placeholder="Ex.: Padronização da nomenclatura exibida no Portal."></textarea></label>
   <div data-norm-form-feedback role="status" aria-live="polite"></div>
   <button type="submit">Revisar alteração cadastral</button>
  </form>
 </section>`;
}

export function renderUpdateModal(m: NormManagementView, inst: NormInstrumentView): string {
 const base = inst.versions.find(v => v.id === inst.latestPublishedVersionId) || inst.versions[0] || null;
 const responsibleLabel = `${m.personId || '—'} · ${m.actingAsPresident ? ROLE_LABELS.VICE_PRESIDENTE : ROLE_LABELS[m.competentRoleKey || ''] || m.competentRoleKey || '—'}`;
 const minuteOpts = m.availableMinutes.flatMap(rec => rec.files.map(f => ({
  value: `${rec.governanceRecordId}|${rec.governanceRecordRevision}|${f.fileId}`,
  label: `${rec.title}${rec.meetingDate ? ` (${fmtDate(rec.meetingDate)})` : ''} — ${f.name}`
 })));
 const replaceableTargets = inst.kind !== 'REGIMENTO'
  ? m.instruments.filter(i => i.id !== inst.id && i.lifecycleState === 'ACTIVE' && !i.activeUpdateId && i.kind !== 'REGIMENTO')
  : [];

 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="norm-update-title">
  <header class="modal-topbar">
   <h2 id="norm-update-title">Atualizar documento — ${esc(inst.title)}</h2>
   <button type="button" data-admin-modal-close aria-label="Fechar formulário">×</button>
  </header>
  <p class="geapa-board-notice">A atualização submetida inicia a conferência administrativa de ${m.conferenceBusinessDays} dias úteis (${esc(m.timezone)}). Não substitui a deliberação formal do órgão competente.</p>
  ${detailFacts([
   ['Instrumento normativo', `${inst.title} (${inst.code})`],
   ['Versão de referência', base ? `${base.version} (rev. ${base.editorialRevision}) · vigência ${fmtDate(base.effectiveFrom)}` : '—'],
   ['Responsável pelo registro', responsibleLabel],
   ['Data do registro', fmtDate(m.todayCuiaba)]
  ])}
  <form data-norm-update-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}" data-base-version="${esc(base?.id || '')}" data-base-effective="${esc(base?.effectiveFrom || '')}">
   <label>Natureza da atualização
    <select name="nature" required data-norm-nature-select>
     <option value="EDITORIAL">Atualização editorial (ortografia, formatação, diagramação — sem alterar sentido normativo)</option>
     <option value="NORMATIVE">Atualização normativa (alteração de conteúdo aprovada em deliberação competente)</option>
    </select>
   </label>
   <label>Novo arquivo da norma em PDF (máx. 3 MiB)
    <input type="file" name="officialPdf" accept="application/pdf" required data-norm-pdf-input="official">
    <small data-norm-pdf-hash="official"></small>
   </label>
   <label>Resumo das alterações
    <textarea name="summary" minlength="10" maxlength="2000" required placeholder="Descreva sucintamente as alterações realizadas."></textarea>
   </label>
   <div data-norm-editorial-note>
    <p><strong>Vigência preservada:</strong> ${esc(fmtDate(base?.effectiveFrom))}. A ata comprobatória e a confirmação de ciência dos membros são dispensadas em atualizações editoriais.</p>
   </div>
   <fieldset data-norm-normative-fields hidden>
    <legend>Requisitos da atualização normativa</legend>
    <p class="geapa-detail-note">${esc(minutesBasisText(inst.kind))}</p>
    <label>Denominação oficial do documento (preservada sem renumeração automática)
     <input name="officialDenomination" maxlength="200" placeholder="Ex.: 2ª Versão Promulgada em: 14/05/2026 · Última Atualização em: 26/11/2026">
    </label>
    <label>Código interno da versão material
     <input name="targetVersionLabel" maxlength="40" placeholder="Ex.: V2_20261126 ou V3">
    </label>
    <label>Data de aprovação institucional
     <input type="date" name="approvedOn">
    </label>
    <label>Data de início da vigência normativa
     <input type="date" name="effectiveFrom">
    </label>
    <label>Origem da ata comprobatória
     <select name="minutesMode" data-norm-minutes-mode>
      <option value="UPLOADED_ATTACHMENT">Anexar arquivo PDF da ata agora</option>
      ${minuteOpts.length ? '<option value="EXISTING_GOVERNANCE_RECORD">Selecionar ata já registrada no sistema</option>' : ''}
     </select>
    </label>
    <div data-norm-minutes-upload>
     <label>Arquivo PDF da ata comprobatória (máx. 3 MiB)
      <input type="file" name="minutesPdf" accept="application/pdf" data-norm-pdf-input="minutes">
      <small data-norm-pdf-hash="minutes"></small>
     </label>
     <label>Nível de acesso da ata
      <select name="minutesAccess">
       <option value="BOARD_RESTRICTED">Restrito à Diretoria (padrão — sem divulgação pública)</option>
       <option value="MEMBERS_RESTRICTED">Restrito aos membros autenticados</option>
      </select>
     </label>
    </div>
    ${minuteOpts.length ? `<div data-norm-minutes-existing hidden><label>Ata já registrada<select name="existingMinute">${minuteOpts.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select></label></div>` : ''}
    ${replaceableTargets.length ? `<label>Substituir instrumento complementar anterior (opcional)<select name="replacementTargetId"><option value="">Não substituir outro instrumento (atualização normativa do próprio instrumento)</option>${replaceableTargets.map(t => `<option value="${esc(t.id)}">${esc(t.title)} (${esc(t.code)})</option>`).join('')}</select></label>` : ''}
    <p class="geapa-detail-note" data-norm-mandatory-notice><strong>Comunicação obrigatória aos membros:</strong> toda atualização normativa material gera comunicação institucional após publicação (com resumo, data de vigência, acesso ao documento e opção não bloqueante “Tomei ciência”), definida automaticamente pelo Core.</p>
   </fieldset>
   <label>Link público oficial opcional (HTTPS — informe somente a URL correspondente a este novo PDF; não reutilize URL de arquivo anterior)
    <input type="url" name="publicUrl" placeholder="https://drive.google.com/file/d/.../view" value="">
   </label>
   <div data-norm-form-feedback role="status" aria-live="polite"></div>
   <button type="submit">Submeter à conferência</button>
  </form>
 </section>`;
}

export function renderRegisterModal(m: NormManagementView): string {
 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="norm-register-title">
  <header class="modal-topbar">
   <h2 id="norm-register-title">Registrar nova Norma Complementar</h2>
   <button type="button" data-admin-modal-close aria-label="Fechar formulário">×</button>
  </header>
  <p class="geapa-board-notice">Registro inicial de novo instrumento normativo sem substituir instrumentos anteriores. Exige ata de aprovação da Diretoria (art. 39 do Regimento).</p>
  <form data-norm-register-form>
   <label>Identificador canônico<input name="instrumentId" required pattern="[A-Za-z0-9_\\-]{3,40}" placeholder="Ex.: NC_03_2026"></label>
   <label>Código do instrumento<input name="code" required maxlength="40" placeholder="Ex.: NC-03/2026"></label>
   <label>Título oficial<input name="title" required minlength="5" maxlength="240" placeholder="Ex.: Norma Complementar nº 03/2026"></label>
   <label>Descrição resumida<textarea name="description" required minlength="5" maxlength="1000"></textarea></label>
   <label>Denominação oficial da versão<input name="officialDenomination" maxlength="200" placeholder="Ex.: 1ª Versão Promulgada em DD/MM/AAAA"></label>
   <label>Código interno da versão inicial<input name="targetVersionLabel" required maxlength="40" value="V1"></label>
   <label>Visibilidade pública<select name="publicAccess"><option value="PUBLIC">Pública (Área Pública — Documentos e Normas)</option><option value="MEMBERS_ONLY">Restrita a membros</option><option value="BOARD_ONLY">Restrita à Diretoria</option></select></label>
   <label>Arquivo oficial em PDF<input type="file" name="officialPdf" accept="application/pdf" required data-norm-pdf-input="official"><small data-norm-pdf-hash="official"></small></label>
   <label>Ata comprobatória em PDF<input type="file" name="minutesPdf" accept="application/pdf" required data-norm-pdf-input="minutes"><small data-norm-pdf-hash="minutes"></small></label>
   <label>Data de aprovação<input type="date" name="approvedOn" required></label>
   <label>Data de início da vigência<input type="date" name="effectiveFrom" required></label>
   <label>Resumo do instrumento<textarea name="summary" required minlength="10" maxlength="2000"></textarea></label>
   <label>Link público oficial opcional (HTTPS)<input type="url" name="publicUrl" placeholder="https://..."></label>
   <p class="geapa-detail-note" data-norm-mandatory-notice><strong>Comunicação obrigatória aos membros:</strong> o registro inicial de norma material gera automaticamente comunicação institucional aos membros após publicação, com opção não bloqueante “Tomei ciência”.</p>
   <div data-norm-form-feedback role="status" aria-live="polite"></div>
   <button type="submit">Submeter à conferência</button>
  </form>
 </section>`;
}

export function renderRevokeModal(m: NormManagementView, inst: NormInstrumentView): string {
 const base = inst.versions.find(v => v.id === inst.latestPublishedVersionId) || inst.versions[0] || null;
 const minuteOpts = m.availableMinutes.flatMap(rec => rec.files.map(f => ({
  value: `${rec.governanceRecordId}|${rec.governanceRecordRevision}|${f.fileId}`,
  label: `${rec.title}${rec.meetingDate ? ` (${fmtDate(rec.meetingDate)})` : ''} — ${f.name}`
 })));

 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="norm-revoke-title">
  <header class="modal-topbar">
   <h2 id="norm-revoke-title">Revogar instrumento — ${esc(inst.title)}</h2>
   <button type="button" data-admin-modal-close aria-label="Fechar formulário">×</button>
  </header>
  <p class="geapa-board-notice">A revogação integral preserva todo o histórico e os arquivos anteriores, passando pela conferência administrativa de ${m.conferenceBusinessDays} dias úteis (${esc(m.timezone)}).</p>
  ${detailFacts([
   ['Instrumento normativo', `${inst.title} (${inst.code})`],
   ['Versão de referência', base ? `${base.officialDenomination || base.version}` : '—'],
   ['Fundamento documental', minutesBasisText(inst.kind)]
  ])}
  <form data-norm-revoke-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}">
   <label>Data de aprovação institucional<input type="date" name="approvedOn" required></label>
   <label>Data de início da vigência da revogação<input type="date" name="effectiveFrom" required></label>
   <label>Resumo e fundamento da revogação<textarea name="summary" minlength="10" maxlength="2000" required placeholder="Informe o motivo e o alcance da revogação integral."></textarea></label>
   <label>Origem da ata comprobatória
    <select name="minutesMode" data-norm-minutes-mode>
     <option value="UPLOADED_ATTACHMENT">Anexar arquivo PDF da ata agora</option>
     ${minuteOpts.length ? '<option value="EXISTING_GOVERNANCE_RECORD">Selecionar ata já registrada no sistema</option>' : ''}
    </select>
   </label>
   <div data-norm-minutes-upload>
    <label>Arquivo PDF da ata comprobatória (máx. 3 MiB)<input type="file" name="minutesPdf" accept="application/pdf" data-norm-pdf-input="minutes"><small data-norm-pdf-hash="minutes"></small></label>
    <label>Nível de acesso da ata<select name="minutesAccess"><option value="BOARD_RESTRICTED">Restrito à Diretoria (padrão — sem divulgação pública)</option><option value="MEMBERS_RESTRICTED">Restrito aos membros autenticados</option></select></label>
   </div>
   ${minuteOpts.length ? `<div data-norm-minutes-existing hidden><label>Ata já registrada<select name="existingMinute">${minuteOpts.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select></label></div>` : ''}
   <p class="geapa-detail-note" data-norm-mandatory-notice><strong>Comunicação obrigatória aos membros:</strong> toda revogação material gera comunicação institucional após publicação, com opção não bloqueante “Tomei ciência”.</p>
   <div data-norm-form-feedback role="status" aria-live="polite"></div>
   <button type="submit">Submeter revogação à conferência</button>
  </form>
 </section>`;
}

export function renderContestModal(u: NormUpdateView): string {
 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="norm-contest-title">
  <header class="modal-topbar">
   <h2 id="norm-contest-title">Contestar atualização — ${esc(u.instrumentTitle)}</h2>
   <button type="button" data-admin-modal-close aria-label="Fechar formulário">×</button>
  </header>
  <p class="geapa-board-notice">A contestação suspende exclusivamente a publicação desta atualização, preservando as demais funcionalidades e registros do sistema.</p>
  <form data-norm-contest-form data-update-id="${esc(u.id)}" data-update-rev="${u.revision}" data-content-hash="${esc(u.contentHash)}">
   <label>Motivo sucinto da contestação
    <textarea name="reason" required minlength="10" maxlength="1500" placeholder="Informe objetivamente o motivo da divergência identificada."></textarea>
   </label>
   <div data-norm-form-feedback role="status" aria-live="polite"></div>
   <button type="submit">Revisar contestação</button>
  </form>
 </section>`;
}

export function renderResolveModal(u: NormUpdateView): string {
 return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="norm-resolve-title">
  <header class="modal-topbar">
   <h2 id="norm-resolve-title">Resolver contestação — ${esc(u.instrumentTitle)}</h2>
   <button type="button" data-admin-modal-close aria-label="Fechar formulário">×</button>
  </header>
  <p class="geapa-board-notice">Registre o resultado institucional da divergência. Tanto a nova revisão quanto a retomada sem alteração de conteúdo reiniciam integralmente o prazo de conferência e notificam os diretores.</p>
  <form data-norm-resolve-form data-update-id="${esc(u.id)}" data-update-rev="${u.revision}" data-prior-public-url="${esc(u.publicUrl || '')}">
   <label>Forma de resolução
    <select name="resolutionMode" data-norm-resolve-mode>
     <option value="REVISE_CONTENT">Submeter nova revisão da proposta (altera documento, resumo ou datas)</option>
     <option value="RESUME_WITHOUT_CONTENT_CHANGE">Registrar resolução sem alterar o documento submetido</option>
    </select>
   </label>
   <label>Fundamento institucional da resolução<input name="basis" required minlength="5" maxlength="1000" placeholder="Ex.: Alinhamento da Diretoria em reunião de DD/MM/AAAA"></label>
   <label>Justificativa / síntese da resolução<textarea name="rationale" required minlength="10" maxlength="2000"></textarea></label>
   <fieldset data-norm-resolve-revision>
    <legend>Dados da nova revisão (proposta rev. ${u.proposalRevision + 1})</legend>
    <label>Novo resumo das alterações<textarea name="summary" minlength="10" maxlength="2000">${esc(u.summary)}</textarea></label>
    <label>Novo PDF oficial (opcional se somente resumo/datas mudaram)<input type="file" name="officialPdf" accept="application/pdf" data-norm-pdf-input="official"><small data-norm-pdf-hash="official"></small></label>
    ${u.nature === 'NORMATIVE' ? `
     <label>Denominação oficial do documento<input name="officialDenomination" maxlength="200" value="${esc(u.officialDenomination || u.targetVersionLabel)}"></label>
     <label>Código interno da versão<input name="targetVersionLabel" maxlength="40" value="${esc(u.targetVersionLabel)}"></label>
     <label>Data de aprovação<input type="date" name="approvedOn" value="${esc(u.approvedOn || '')}"></label>
     <label>Data de início da vigência<input type="date" name="effectiveFrom" value="${esc(u.effectiveFrom)}"></label>
     <label>Nova ata comprobatória em PDF (opcional)<input type="file" name="minutesPdf" accept="application/pdf" data-norm-pdf-input="minutes"><small data-norm-pdf-hash="minutes"></small></label>
    ` : ''}
    <label>Link público oficial opcional (HTTPS — informe somente nova URL ao substituir o PDF; deixe em branco para manter ou limpar ao trocar o PDF)<input type="url" name="publicUrl" placeholder="https://..." value=""></label>
   </fieldset>
   <div data-norm-form-feedback role="status" aria-live="polite"></div>
   <button type="submit">Revisar resolução</button>
  </form>
 </section>`;
}

async function readPdfFile(file: File): Promise<{name: string; mime: string; base64: string; sha256: string; origin: string; caption: string}> {
 if (file.type !== 'application/pdf' || file.size === 0 || file.size > 3145728) {
  throw Error('Selecione um arquivo PDF válido de até 3 MiB.');
 }
 const bytes = new Uint8Array(await file.arrayBuffer());
 let binary = '';
 for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
 const digest = await crypto.subtle.digest('SHA-256', bytes);
 const sha256 = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
 return {name: file.name, mime: 'application/pdf', base64: btoa(binary), sha256, origin: 'LOCAL_UPLOAD', caption: file.name};
}

export function mountNormManagement(
 root: HTMLElement,
 m: NormManagementView,
 reload: (instrumentId?: string) => Promise<void>,
 onCommandSuccess?: (res: Record<string, unknown>) => void
): () => void {
 let active = true, busy = false, dialog: HTMLElement | undefined, prepared: unknown;
 const urls: string[] = [];
 const uploadedFiles: Record<string, {name: string; mime: string; base64: string; sha256: string; origin: string; caption: string}> = {};

 const api = async (phase: string, payload: unknown) => {
  const host = window as Window & {PortalGeapaApi?: {apiPost: (route: string, params: {payload: string}) => Promise<{ok: boolean; data: any; message?: string}>}};
  const res = await host.PortalGeapaApi?.apiPost('/admin/gestao-institucional/normas/editar', {payload: JSON.stringify({phase, payload})});
  if (!res?.ok) throw Error(res?.message || 'Não foi possível confirmar a operação normativa.');
  return res.data;
 };

 const closeModal = () => {
  if (dialog) {
   const d = dialog; dialog = undefined;
   closeDetailDialog(d, true); d.remove();
  }
  prepared = undefined;
  delete uploadedFiles.official;
  delete uploadedFiles.minutes;
 };

 const openModal = (html: string) => {
  closeModal();
  dialog = document.createElement('div');
  dialog.className = 'modal-backdrop';
  dialog.dataset.normDialog = '';
  dialog.hidden = true;
  dialog.setAttribute('data-geapa-protect-draft', '');
  dialog.innerHTML = html;
  document.body.append(dialog);
  const opened = dialog;
  openDetailDialog(opened, () => { opened.remove(); if (dialog === opened) dialog = undefined; });
  bindModalEvents(opened);
 };

 const runCommand = async (phase: string, payload: unknown, targetDialog?: HTMLElement) => {
  if (busy) return;
  busy = true;
  const host = targetDialog || root;
  const fb = host.querySelector<HTMLElement>('[data-norm-form-feedback]') || root.querySelector<HTMLElement>('[data-norm-management]');
  try {
   const res = await api(phase, payload);
   if (!active) return;
   if (phase === 'preview') {
    prepared = res.request;
    if (fb) {
     fb.innerHTML = `<div class="geapa-board-notice"><p><strong>Antes:</strong> ${esc(res.preview.beforeValue)}</p><p><strong>Depois:</strong> ${esc(res.preview.value)}</p><button type="button" data-norm-confirm>Confirmar envio</button></div>`;
    }
   } else if (res.state === 'COMPLETED') {
    const instId = res.instrumentId;
    onCommandSuccess?.(res);
    if (res.publicUpdate === true || ['DOC_PUBLISH', 'DOC_ARCHIVE_OR_REVOKE'].includes(String(res.action || ''))) {
     document.dispatchEvent(new CustomEvent('portal:public-content-updated'));
    }
    closeModal();
    delete uploadedFiles.docRegister;
    delete uploadedFiles.docDraft;
    await reload(instId);
    const out = document.getElementById('placeholder-content');
    if (out) {
     const p = document.createElement('p');
     p.setAttribute('role', 'status');
     p.textContent = `Operação documental confirmada (${res.updateState || res.action}). Recibo ${res.operationId}.`;
     out.prepend(p);
    }
   } else if (fb) {
    fb.textContent = `Estado da operação: ${res.state || 'pendente'}. Consulte o último envio antes de repetir.`;
   }
  } catch (e) {
   prepared = undefined;
   if (fb) fb.textContent = (e instanceof Error ? e.message : 'Erro na operação normativa.');
  } finally {
   busy = false;
  }
 };

 const bindModalEvents = (modal: HTMLElement) => {
  modal.addEventListener('change', async e => {
   const t = e.target;
   if (t instanceof HTMLSelectElement && t.matches('[data-norm-nature-select]')) {
    const normFields = modal.querySelector<HTMLElement>('[data-norm-normative-fields]');
    const edNote = modal.querySelector<HTMLElement>('[data-norm-editorial-note]');
    const isNorm = t.value === 'NORMATIVE';
    if (normFields) normFields.hidden = !isNorm;
    if (edNote) edNote.hidden = isNorm;
    prepared = undefined;
   }
   if (t instanceof HTMLSelectElement && t.matches('[data-norm-minutes-mode]')) {
    const up = modal.querySelector<HTMLElement>('[data-norm-minutes-upload]');
    const ex = modal.querySelector<HTMLElement>('[data-norm-minutes-existing]');
    const existing = t.value === 'EXISTING_GOVERNANCE_RECORD';
    if (up) up.hidden = existing;
    if (ex) ex.hidden = !existing;
    prepared = undefined;
   }
   if (t instanceof HTMLSelectElement && t.matches('[data-norm-resolve-mode]')) {
    const rev = modal.querySelector<HTMLElement>('[data-norm-resolve-revision]');
    if (rev) rev.hidden = t.value !== 'REVISE_CONTENT';
    prepared = undefined;
   }
   if (t instanceof HTMLInputElement && t.dataset.normPdfInput) {
    const slot = t.dataset.normPdfInput;
    const hashEl = modal.querySelector<HTMLElement>(`[data-norm-pdf-hash="${slot}"]`);
    const file = t.files?.[0];
    if (!file) { delete uploadedFiles[slot]; if (hashEl) hashEl.textContent = ''; return; }
    try {
     const encoded = await readPdfFile(file);
     uploadedFiles[slot] = encoded;
     if (hashEl) hashEl.textContent = `SHA-256: ${encoded.sha256}`;
    } catch (err) {
     delete uploadedFiles[slot];
     if (hashEl) hashEl.textContent = (err as Error).message;
    }
    prepared = undefined;
   }
  });

  modal.addEventListener('click', e => {
   if (e.target instanceof Element && e.target.closest('[data-norm-confirm]') && prepared) {
    void runCommand('execute', prepared, modal);
   }
  });

  modal.addEventListener('submit', e => {
   if (!(e.target instanceof HTMLFormElement)) return;
   e.preventDefault();
   const fd = new FormData(e.target), val = (k: string) => String(fd.get(k) || '').trim();
   const fb = modal.querySelector<HTMLElement>('[data-norm-form-feedback]');
   try {
    if (e.target.matches('[data-norm-update-form]')) {
     const nature = val('nature') as 'EDITORIAL' | 'NORMATIVE';
     if (!uploadedFiles.official) throw Error('Anexe o novo arquivo PDF da norma.');
     let minutesEvidence: unknown = null;
     if (nature === 'NORMATIVE') {
      const mode = val('minutesMode');
      if (mode === 'EXISTING_GOVERNANCE_RECORD') {
       const [governanceRecordId, revStr, fileId] = val('existingMinute').split('|');
       if (!governanceRecordId || !fileId) throw Error('Selecione uma ata registrada.');
       minutesEvidence = {mode: 'EXISTING_GOVERNANCE_RECORD', governanceRecordId, governanceRecordRevision: Number(revStr), fileId};
      } else {
       if (!uploadedFiles.minutes) throw Error('Anexe o arquivo PDF da ata comprobatória da deliberação.');
       minutesEvidence = {mode: 'UPLOADED_ATTACHMENT', file: uploadedFiles.minutes, accessLevel: val('minutesAccess') || 'BOARD_RESTRICTED'};
      }
     }
     const replacementTargetId = nature === 'NORMATIVE' ? val('replacementTargetId') : '';
     void runCommand('preview', {
      action: 'NORM_UPDATE_SUBMIT',
      boardId: m.boardId,
      instrumentId: e.target.dataset.instrumentId,
      expectedInstrumentRevision: Number(e.target.dataset.instrumentRev),
      nature,
      operationKind: nature === 'EDITORIAL' ? 'EDITORIAL_UPDATE' : replacementTargetId ? 'REPLACEMENT' : 'NORMATIVE_UPDATE',
      baseVersionId: e.target.dataset.baseVersion,
      targetVersionLabel: nature === 'EDITORIAL' ? '' : val('targetVersionLabel'),
      ...(nature === 'NORMATIVE' && val('officialDenomination') ? {officialDenomination: val('officialDenomination')} : {}),
      summary: val('summary'),
      approvedOn: nature === 'EDITORIAL' ? null : val('approvedOn'),
      effectiveFrom: nature === 'EDITORIAL' ? null : val('effectiveFrom'),
      officialPdf: uploadedFiles.official,
      minutesEvidence,
      publicUrl: val('publicUrl'),
      requiresMemberAcknowledgment: nature === 'NORMATIVE',
      ...(replacementTargetId ? {replacementTargetId} : {})
     }, modal);
    } else if (e.target.matches('[data-norm-revoke-form]')) {
     const mode = val('minutesMode');
     let minutesEvidence: unknown;
     if (mode === 'EXISTING_GOVERNANCE_RECORD') {
      const [governanceRecordId, revStr, fileId] = val('existingMinute').split('|');
      if (!governanceRecordId || !fileId) throw Error('Selecione uma ata registrada.');
      minutesEvidence = {mode: 'EXISTING_GOVERNANCE_RECORD', governanceRecordId, governanceRecordRevision: Number(revStr), fileId};
     } else {
      if (!uploadedFiles.minutes) throw Error('Anexe o arquivo PDF da ata comprobatória da revogação.');
      minutesEvidence = {mode: 'UPLOADED_ATTACHMENT', file: uploadedFiles.minutes, accessLevel: val('minutesAccess') || 'BOARD_RESTRICTED'};
     }
     void runCommand('preview', {
      action: 'NORM_INSTRUMENT_REVOKE',
      boardId: m.boardId,
      instrumentId: e.target.dataset.instrumentId,
      expectedInstrumentRevision: Number(e.target.dataset.instrumentRev),
      summary: val('summary'),
      approvedOn: val('approvedOn'),
      effectiveFrom: val('effectiveFrom'),
      minutesEvidence,
      requiresMemberAcknowledgment: true
     }, modal);
    } else if (e.target.matches('[data-norm-register-form]')) {
     if (!uploadedFiles.official || !uploadedFiles.minutes) throw Error('Anexe o PDF da norma e o PDF da ata comprobatória.');
     void runCommand('preview', {
      action: 'NORM_INSTRUMENT_REGISTER',
      boardId: m.boardId,
      instrumentId: val('instrumentId'),
      kind: 'NORMA_COMPLEMENTAR',
      code: val('code'),
      title: val('title'),
      description: val('description'),
      publicAccess: val('publicAccess') || 'PUBLIC',
      publicOrder: 10,
      targetVersionLabel: val('targetVersionLabel'),
      ...(val('officialDenomination') ? {officialDenomination: val('officialDenomination')} : {}),
      summary: val('summary'),
      approvedOn: val('approvedOn'),
      effectiveFrom: val('effectiveFrom'),
      officialPdf: uploadedFiles.official,
      minutesEvidence: {mode: 'UPLOADED_ATTACHMENT', file: uploadedFiles.minutes, accessLevel: 'BOARD_RESTRICTED'},
      publicUrl: val('publicUrl'),
      requiresMemberAcknowledgment: true
     }, modal);
    } else if (e.target.matches('[data-norm-contest-form]')) {
     void runCommand('preview', {
      action: 'NORM_UPDATE_CONTEST',
      boardId: m.boardId,
      updateId: e.target.dataset.updateId,
      expectedUpdateRevision: Number(e.target.dataset.updateRev),
      contentHash: e.target.dataset.contentHash,
      reason: val('reason')
     }, modal);
    } else if (e.target.matches('[data-norm-resolve-form]')) {
     const resolutionMode = val('resolutionMode');
     const payload: Record<string, unknown> = {
      action: 'NORM_UPDATE_RESOLVE',
      boardId: m.boardId,
      updateId: e.target.dataset.updateId,
      expectedUpdateRevision: Number(e.target.dataset.updateRev),
      resolutionMode,
      rationale: val('rationale'),
      basis: val('basis')
     };
     if (resolutionMode === 'REVISE_CONTENT') {
      payload.summary = val('summary');
      payload.officialPdf = uploadedFiles.official || null;
      payload.minutesEvidence = uploadedFiles.minutes
       ? {mode: 'UPLOADED_ATTACHMENT', file: uploadedFiles.minutes, accessLevel: 'BOARD_RESTRICTED'}
       : null;
      payload.approvedOn = val('approvedOn') || null;
      payload.effectiveFrom = val('effectiveFrom') || null;
      payload.targetVersionLabel = val('targetVersionLabel') || '';
      if (val('officialDenomination')) payload.officialDenomination = val('officialDenomination');
      payload.publicUrl = val('publicUrl') || (uploadedFiles.official ? '' : (e.target.dataset.priorPublicUrl || ''));
     }
     void runCommand('preview', payload, modal);
    } else if (e.target.matches('[data-norm-metadata-form]')) {
     const rawShortName = val('shortName');
     void runCommand('preview', {
      action: 'NORM_METADATA_UPDATE',
      boardId: m.boardId,
      instrumentId: e.target.dataset.instrumentId,
      expectedInstrumentRevision: Number(e.target.dataset.instrumentRev),
      shortName: rawShortName || null,
      description: val('description'),
      reason: val('reason')
     }, modal);
    } else if (e.target.matches('[data-doc-publish-form]')) {
     void runCommand('preview', {
      action: 'DOC_PUBLISH',
      boardId: m.boardId,
      instrumentId: e.target.dataset.instrumentId,
      expectedInstrumentRevision: Number(e.target.dataset.instrumentRev),
      expectedDraftRevision: Number(e.target.dataset.draftRev)
     }, modal);
    } else if (e.target.matches('[data-doc-discard-form]')) {
     void runCommand('preview', {
      action: 'DOC_DRAFT_DISCARD',
      boardId: m.boardId,
      instrumentId: e.target.dataset.instrumentId,
      expectedInstrumentRevision: Number(e.target.dataset.instrumentRev)
     }, modal);
    } else if (e.target.matches('[data-doc-archive-form]')) {
     void runCommand('preview', {
      action: 'DOC_ARCHIVE_OR_REVOKE',
      boardId: m.boardId,
      instrumentId: e.target.dataset.instrumentId,
      expectedInstrumentRevision: Number(e.target.dataset.instrumentRev),
      outcome: val('outcome'),
      summary: val('summary')
     }, modal);
    }
   } catch (err) {
    if (fb) fb.textContent = (err as Error).message;
   }
  });
 };

 const onClick = async (e: Event) => {
  if (!(e.target instanceof Element) || !active || busy) return;
  const sel = e.target.closest<HTMLElement>('[data-norm-select]');
  if (sel) {
   await reload(sel.dataset.normSelect || '');
   return;
  }
  if (e.target.closest('[data-norm-status-check]')) {
   await runCommand('status', {});
   return;
  }
  if (e.target.closest('[data-norm-confirm]') && prepared) {
   const hostForm = e.target.closest<HTMLElement>('form, section') || root;
   await runCommand('execute', prepared, hostForm);
   return;
  }
  const addSec = e.target.closest<HTMLElement>('[data-doc-add-section]');
  if (addSec) {
   const form = addSec.closest('form');
   const container = form?.querySelector<HTMLElement>('[data-doc-sections-container]');
   if (container && form) {
    const fmt = (form.elements.namedItem('canonicalFormat') as HTMLSelectElement | null)?.value || 'STRUCTURED_TEXT';
    const nextIdx = container.querySelectorAll('[data-doc-section-row]').length;
    container.insertAdjacentHTML('beforeend', renderSectionEditorRow(nextIdx, {}, fmt !== 'OFFICIAL_PDF'));
    form.dispatchEvent(new CustomEvent('portal:doc-structure-changed', {bubbles: true}));
    container.querySelectorAll<HTMLElement>('[data-doc-section-row]').item(nextIdx)?.querySelector<HTMLElement>('input[name="secHeading"]')?.focus();
   }
   return;
  }
  const remSec = e.target.closest<HTMLElement>('[data-doc-remove-section]');
  if (remSec) {
   const form = remSec.closest('form');
   remSec.closest('[data-doc-section-row]')?.remove();
   form?.dispatchEvent(new CustomEvent('portal:doc-structure-changed', {bubbles: true}));
   prepared = undefined;
   return;
  }
  const docAct = e.target.closest<HTMLElement>('[data-doc-action]');
  if (docAct) {
   const kind = docAct.dataset.docAction;
   const inst = m.instruments.find(i => i.id === docAct.dataset.normInstrument);
   if (inst && (kind === 'publish' || kind === 'discard' || kind === 'archive')) {
    openModal(renderDocActionModal(kind, inst));
   }
   return;
  }
  const att = e.target.closest<HTMLButtonElement>('[data-norm-attachment]');
  if (att && att.dataset.normAttachment) {
   const [sourceKind, id, fileId] = att.dataset.normAttachment.split(':');
   const slot = root.querySelector<HTMLElement>(`[data-norm-attachment-slot="${fileId}"]`);
   if (!sourceKind || !id || !fileId) return;
   att.disabled = true;
   if (slot) slot.textContent = 'Verificando acesso e integridade…';
   try {
    const d = await api('attachment', {sourceKind, id, fileId});
    const blob = await checkedBlob(d);
    const url = URL.createObjectURL(blob);
    urls.push(url);
    if (slot) {
     slot.replaceChildren();
     const a = document.createElement('a');
     a.href = url; a.download = d.name; a.textContent = `Salvar ${d.name}`;
     slot.append(a);
    }
   } catch (err) {
    if (slot) slot.textContent = (err as Error).message;
   } finally {
    att.disabled = false;
   }
   return;
  }
  const act = e.target.closest<HTMLElement>('[data-norm-action]');
  if (!act) return;
  const kind = act.dataset.normAction;
  if (kind === 'register') {
   openModal(renderRegisterModal(m));
  } else if (kind === 'update') {
   const inst = m.instruments.find(i => i.id === act.dataset.normInstrument);
   if (inst) openModal(renderUpdateModal(m, inst));
  } else if (kind === 'metadata') {
   const inst = m.instruments.find(i => i.id === act.dataset.normInstrument);
   if (inst) openModal(renderMetadataModal(inst));
  } else if (kind === 'revoke') {
   const inst = m.instruments.find(i => i.id === act.dataset.normInstrument);
   if (inst && inst.kind !== 'REGIMENTO') openModal(renderRevokeModal(m, inst));
  } else if (kind === 'contest') {
   const upd = m.instruments.flatMap(i => i.updates).find(u => u.id === act.dataset.normUpdate);
   if (upd) openModal(renderContestModal(upd));
  } else if (kind === 'resolve') {
   const upd = m.instruments.flatMap(i => i.updates).find(u => u.id === act.dataset.normUpdate);
   if (upd) openModal(renderResolveModal(upd));
  } else if (kind === 'cancel') {
   const upd = m.instruments.flatMap(i => i.updates).find(u => u.id === act.dataset.normUpdate);
   if (upd) {
    openModal(`<section class="modal-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Encerrar proposta sem publicação</h2><button type="button" data-admin-modal-close>×</button></header><form data-norm-cancel-form><label>Motivo do cancelamento<textarea name="reason" required minlength="10" maxlength="1500"></textarea></label><div data-norm-form-feedback role="status"></div><button type="submit">Revisar cancelamento</button></form></section>`);
    dialog?.querySelector('[data-norm-cancel-form]')?.addEventListener('submit', ev => {
     ev.preventDefault();
     const reason = String(new FormData(ev.target as HTMLFormElement).get('reason') || '').trim();
     void runCommand('preview', {action: 'NORM_UPDATE_CANCEL', boardId: m.boardId, updateId: upd.id, expectedUpdateRevision: upd.revision, reason}, dialog);
    });
   }
  }
 };

 const onRootChange = async (e: Event) => {
  const t = e.target;
  if (t instanceof HTMLSelectElement && t.name === 'canonicalFormat') {
   const form = t.closest('form');
   if (form && (form.matches('[data-doc-register-form]') || form.matches('[data-doc-draft-form]'))) {
    syncDocFormatRequirements(form);
    prepared = undefined;
   }
   return;
  }
  if (!(t instanceof HTMLInputElement) || !t.dataset.normPdfInput) return;
  const form = t.closest('form');
  if (!form || (!form.matches('[data-doc-register-form]') && !form.matches('[data-doc-draft-form]'))) return;
  const slot = t.dataset.normPdfInput;
  const hashEl = form.querySelector<HTMLElement>(`[data-norm-pdf-hash="${slot}"]`);
  const file = t.files?.[0];
  if (!file) { delete uploadedFiles[slot]; if (hashEl) hashEl.textContent = ''; return; }
  try {
   const encoded = await readPdfFile(file);
   uploadedFiles[slot] = encoded;
   if (hashEl) hashEl.textContent = `SHA-256: ${encoded.sha256}`;
  } catch (err) {
   delete uploadedFiles[slot];
   if (hashEl) hashEl.textContent = (err as Error).message;
  }
  prepared = undefined;
 };

 const onRootSubmit = (e: Event) => {
  if (!(e.target instanceof HTMLFormElement) || !active || busy) return;
  const form = e.target;
  if (!form.matches('[data-doc-register-form]') && !form.matches('[data-doc-draft-form]')) return;
  e.preventDefault();
  try {
   const slot = form.matches('[data-doc-register-form]') ? 'docRegister' : 'docDraft';
   const payload = buildDocPayload(form, m.boardId, uploadedFiles[slot] || null);
   void runCommand('preview', payload, form);
  } catch (err) {
   const fb = form.querySelector<HTMLElement>('[data-norm-form-feedback]');
   if (fb) fb.textContent = (err as Error).message;
  }
 };

 root.querySelectorAll<HTMLFormElement>('form[data-doc-register-form], form[data-doc-draft-form]').forEach(syncDocFormatRequirements);
 root.addEventListener('click', onClick);
 root.addEventListener('change', onRootChange);
 root.addEventListener('submit', onRootSubmit);
 return () => {
  active = false;
  closeModal();
  urls.forEach(u => URL.revokeObjectURL(u));
  root.removeEventListener('click', onClick);
  root.removeEventListener('change', onRootChange);
  root.removeEventListener('submit', onRootSubmit);
 };
}
