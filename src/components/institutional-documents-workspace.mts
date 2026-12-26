import {
  esc,
  icon,
  statusBadge,
  statusToneFor,
  formatDatePtBr,
  formatDateTimePtBr,
  detailFacts,
  detailSection,
  metrics,
  techDetails,
  type IconName
} from './design-system.mjs';
import type {
  NormFileDescriptor,
  NormInstrumentView,
  NormManagementView,
  NormManifestationConfig,
  NormSection,
  NormStructuredContent
} from './institutional-norm-updates.mjs';

export type DocTab = 'NORMATIVE' | 'POLICY' | 'GUIDANCE' | 'REFERENCE';
export type NonNormativeCategory = 'POLICY' | 'GUIDANCE' | 'REFERENCE';

export const DOC_TABS: ReadonlyArray<readonly [DocTab, string, IconName]> = [
  ['NORMATIVE', 'Instrumentos normativos', 'shield'],
  ['POLICY', 'Políticas institucionais', 'fileCheck'],
  ['GUIDANCE', 'Documentos orientativos', 'book'],
  ['REFERENCE', 'Documentos de referência', 'layers']
];

export const CATEGORY_META: Record<NonNormativeCategory, { title: string; subtitle: string; emptyLabel: string }> = {
  POLICY: {
    title: 'Políticas institucionais',
    subtitle: 'Termos de Uso, Política de Privacidade, Gestão de Dados e instrumentos correlatos. Publicação material exige referência de aprovação formal; revisões editoriais e rascunhos mantêm a versão vigente intacta.',
    emptyLabel: 'Nenhuma política institucional cadastrada ainda.'
  },
  GUIDANCE: {
    title: 'Documentos orientativos',
    subtitle: 'Manuais, guias, tutoriais, cartilhas e declarações informativas. Fluxo proporcional sem conferência regimental de Diretoria; rascunhos em elaboração não afetam a versão pública.',
    emptyLabel: 'Nenhum documento orientativo cadastrado ainda.'
  },
  REFERENCE: {
    title: 'Documentos de referência',
    subtitle: 'Documentos constitutivos, referências acadêmicas e institucionais, modelos e acervo histórico organizado sem transferir atas ou certificados de seus domínios originais.',
    emptyLabel: 'Nenhum documento de referência cadastrado ainda.'
  }
};

export const SUBTYPES_BY_CATEGORY: Record<NonNormativeCategory, ReadonlyArray<string>> = {
  POLICY: [
    'TERMOS_DE_USO',
    'POLITICA_PRIVACIDADE',
    'POLITICA_GESTAO_DADOS',
    'POLITICA_SEGURANCA_INFORMACAO',
    'POLITICA_RETENCAO_DESCARTE',
    'POLITICA_COOKIES',
    'POLITICA_CONSOLIDADA'
  ],
  GUIDANCE: ['MANUAL', 'GUIA', 'ORIENTACAO', 'TUTORIAL', 'CARTILHA', 'DECLARACAO_INFORMATIVA', 'GUIA_EIXOS_REF'],
  REFERENCE: ['DOCUMENTO_CONSTITUTIVO', 'REFERENCIA_ACADEMICA', 'REFERENCIA_INSTITUCIONAL', 'MODELO', 'DOCUMENTO_HISTORICO']
};

export const SUBTYPE_LABELS: Record<string, string> = {
  TERMOS_DE_USO: 'Termos de Uso',
  POLITICA_PRIVACIDADE: 'Política de Privacidade',
  POLITICA_GESTAO_DADOS: 'Política Interna de Gestão de Dados',
  POLITICA_SEGURANCA_INFORMACAO: 'Política de Segurança da Informação',
  POLITICA_RETENCAO_DESCARTE: 'Política de Retenção e Descarte',
  POLITICA_COOKIES: 'Política de Cookies',
  POLITICA_CONSOLIDADA: 'Política Institucional Consolidada',
  MANUAL: 'Manual',
  GUIA: 'Guia',
  ORIENTACAO: 'Orientação',
  TUTORIAL: 'Tutorial',
  CARTILHA: 'Cartilha',
  DECLARACAO_INFORMATIVA: 'Declaração Informativa',
  GUIA_EIXOS_REF: 'Referência ao Guia de Eixos Temáticos',
  DOCUMENTO_CONSTITUTIVO: 'Documento Constitutivo',
  REFERENCIA_ACADEMICA: 'Referência Acadêmica',
  REFERENCIA_INSTITUCIONAL: 'Referência Institucional',
  MODELO: 'Modelo / Padrão Documental',
  DOCUMENTO_HISTORICO: 'Documento Histórico'
};

export const ACCESS_LABELS: Record<string, string> = {
  PUBLIC: 'Público (Área Pública e membros)',
  MEMBERS_ONLY: 'Restrito aos membros autenticados',
  BOARD_ONLY: 'Restrito à Diretoria'
};

export const FORMAT_LABELS: Record<string, string> = {
  STRUCTURED_TEXT: 'Conteúdo estruturado no Portal',
  OFFICIAL_PDF: 'PDF oficial custodiado / URL pública',
  HYBRID: 'Híbrido (conteúdo estruturado + PDF)'
};

export const MANIFESTATION_MODE_LABELS: Record<string, string> = {
  NONE: 'Sem ciência ou aceite configurado',
  ACKNOWLEDGMENT: 'Preparado para ciência informativa (Etapa 3C)',
  ACCEPTANCE: 'Preparado para aceite de uso (Etapa 3C)',
  SPECIFIC_CONSENT: 'Preparado para consentimento específico (Etapa 3C)'
};

export const TARGET_AUDIENCE_LABELS: Record<string, string> = {
  PUBLIC_VISITOR: 'Visitantes públicos',
  CANDIDATE: 'Candidatos / Ingressantes',
  ACTIVE_MEMBER: 'Membros ativos',
  BOARD: 'Diretoria',
  EGRESSO: 'Egressos',
  COLLABORATOR: 'Colaboradores / Professores',
  ALL_AUTHENTICATED: 'Todos os usuários autenticados'
};

function fmtCivil(iso: string | null | undefined): string {
  if (!iso) return '—';
  return formatDatePtBr(iso) || iso;
}

function fmtTs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '—';
  return formatDateTimePtBr(ms) || '—';
}

function docStatusMeta(inst: NormInstrumentView): { label: string; tone: ReturnType<typeof statusToneFor> } {
  if (inst.lifecycleState === 'ARCHIVED') return { label: 'Arquivado', tone: 'neutral' };
  if (inst.lifecycleState === 'REVOKED') return { label: 'Revogado', tone: 'unavailable' };
  if (inst.lifecycleState === 'DRAFT') return { label: 'Rascunho não publicado', tone: 'pending' };
  const current = inst.versions.find(v => v.validityState === 'VIGENTE') || null;
  const ver = inst.versionNumber || current?.versionNumber || current?.version || '';
  if (current) {
    return { label: ver ? `Publicado · v${ver}` : 'Publicado', tone: 'completed' };
  }
  return { label: 'Vigência futura', tone: 'info' };
}

export function renderSectionEditorRow(
  index: number,
  sec: Partial<NormSection> = {},
  structuredRequired = true
): string {
  const secId = sec.id || `sec_${index + 1}`;
  const itemsText = Array.isArray(sec.items) ? sec.items.join('\n') : '';
  const linksText = Array.isArray(sec.links) ? sec.links.map(l => `${l.label} | ${l.href}`).join('\n') : '';
  const reqAttr = structuredRequired ? ' required' : '';
  return `<fieldset class="geapa-registry-fieldset" data-doc-section-row>
    <legend>Seção ${index + 1}</legend>
    <div class="geapa-registry-grid-2">
      <label>Identificador da seção<input name="secId" value="${esc(secId)}"${reqAttr} maxlength="48" pattern="[A-Za-z0-9_\\-]{1,48}" placeholder="ex.: sec_${index + 1}"></label>
      <label>Título da seção<input name="secHeading" value="${esc(sec.heading || '')}"${reqAttr} maxlength="160" placeholder="Ex.: Objeto e alcance"></label>
    </div>
    <label>Texto principal<textarea name="secBody" rows="3" maxlength="8000" placeholder="Texto estruturado da seção (sem HTML executável)">${esc(sec.body || '')}</textarea></label>
    <div class="geapa-registry-grid-2">
      <label>Itens de lista (1 por linha, opcional)<textarea name="secItems" rows="2" placeholder="Um item por linha">${esc(itemsText)}</textarea></label>
      <label>Links relacionados (Rótulo | https://... ou #/rota, 1 por linha)<textarea name="secLinks" rows="2" placeholder="Guia de Eixos | #/eixos-tematicos">${esc(linksText)}</textarea></label>
    </div>
    ${index > 0 ? '<button type="button" class="secondary-button compact-button" data-doc-remove-section>Remover seção</button>' : ''}
  </fieldset>`;
}

function renderManifestationFields(cfg: NormManifestationConfig | undefined): string {
  const mode = cfg?.mode || 'NONE';
  const audiences = new Set(cfg?.targetAudiences || []);
  return `<fieldset class="geapa-registry-fieldset">
    <legend>Configuração de manifestação institucional (Etapa 3C)</legend>
    <div class="geapa-registry-grid-2">
      <label>Modalidade prevista
        <select name="manifestationMode">
          ${Object.entries(MANIFESTATION_MODE_LABELS).map(([val, lbl]) => `<option value="${val}" ${mode === val ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
        </select>
      </label>
      <label>Nota informativa (opcional)<input name="manifestationNote" maxlength="400" value="${esc(cfg?.note || '')}" placeholder="Ex.: Exibido no primeiro acesso após publicação vigente."></label>
    </div>
    <div class="geapa-registry-grid-2">
      <label>Identificador da finalidade (obrigatório em Consentimento específico)<input name="purposeId" maxlength="48" pattern="[A-Za-z0-9_\\-]{2,48}" value="${esc(cfg?.purposeId || '')}" placeholder="Ex.: COMUNICACAO_EVENTOS"></label>
      <label>Descrição da finalidade específica (obrigatória em Consentimento específico)<input name="purposeSummary" maxlength="240" value="${esc(cfg?.purposeSummary || '')}" placeholder="Ex.: Receber convites opcionais de extensão."></label>
    </div>
    <div class="geapa-registry-checkbox-group">
      ${Object.entries(TARGET_AUDIENCE_LABELS).map(([val, lbl]) => `<label class="geapa-checkbox-row"><input type="checkbox" name="manifestAudience" value="${val}" ${audiences.has(val) ? 'checked' : ''}> <span>${esc(lbl)}</span></label>`).join('')}
    </div>
    <label class="geapa-checkbox-row"><input type="checkbox" name="blockingEnforced" ${cfg?.blockingEnforced === true ? 'checked' : ''}> <span>Condicionar módulos operacionais gerais ao aceite (permitido exclusivamente em Política → Termos de Uso na modalidade Aceite de uso; depende do controle 3C no Core)</span></label>
    <p class="geapa-registry-hint">Ciência informativa e Consentimento específico permanecem sempre não bloqueantes; Meu perfil, frequência, justificativas e envio de apresentações nunca são bloqueados.</p>
  </fieldset>`;
}

export function syncDocFormatRequirements(form: HTMLFormElement): void {
  const fmt = (form.elements.namedItem('canonicalFormat') as HTMLSelectElement | null)?.value || 'STRUCTURED_TEXT';
  const isPdfOnly = fmt === 'OFFICIAL_PDF';
  const req = !isPdfOnly;
  form.querySelectorAll<HTMLElement>('[data-doc-structured-block]').forEach(el => {
    el.hidden = isPdfOnly;
  });
  form.querySelectorAll<HTMLInputElement>('[name="secId"], [name="secHeading"]').forEach(el => {
    el.required = req;
  });
}

function renderRegisterForm(m: NormManagementView, category: NonNormativeCategory): string {
  const subtypes = SUBTYPES_BY_CATEGORY[category];
  const parentCandidates = m.instruments.filter(i => i.lifecycleState !== 'REVOKED');
  return `<details class="geapa-registry-builder" data-doc-register-builder>
    <summary>${icon('plus', 16)} <span>Novo documento em ${esc(CATEGORY_META[category].title)}</span></summary>
    <form class="geapa-registry-form" data-doc-register-form data-doc-category="${category}" data-doc-draft-key="register:${category}">
      <div class="geapa-registry-grid-3">
        <label>Identificador canônico (imutável)<input name="instrumentId" required maxlength="48" pattern="[A-Za-z0-9_\\-]{3,48}" placeholder="Ex.: ${category}_DOC_01"></label>
        <label>Subtipo documental
          <select name="documentSubtype" required>
            ${subtypes.map(s => `<option value="${s}">${esc(SUBTYPE_LABELS[s] || s)}</option>`).join('')}
          </select>
        </label>
        <label>Código curto institucional<input name="code" required minlength="2" maxlength="40" placeholder="Ex.: TERMOS-USO"></label>
      </div>
      <div class="geapa-registry-grid-2">
        <label>Título oficial<input name="title" required minlength="5" maxlength="240" placeholder="Título completo do documento"></label>
        <label>Nome abreviado (opcional)<input name="shortName" maxlength="120" placeholder="Para menus e cartões"></label>
      </div>
      <label>Descrição ou ementa<textarea name="description" required minlength="5" maxlength="1000" rows="2"></textarea></label>
      <div class="geapa-registry-grid-4">
        <label>Acesso
          <select name="accessLevel">
            ${Object.entries(ACCESS_LABELS).map(([k, lbl]) => `<option value="${k}">${esc(lbl)}</option>`).join('')}
          </select>
        </label>
        <label>Formato canônico
          <select name="canonicalFormat">
            ${Object.entries(FORMAT_LABELS).map(([k, lbl]) => `<option value="${k}" ${k === 'STRUCTURED_TEXT' ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
          </select>
        </label>
        <label>Slug público (opcional)<input name="publicSlug" maxlength="64" pattern="[a-z0-9][a-z0-9\\-]{1,62}[a-z0-9]" placeholder="ex.: termos-de-uso"></label>
        <label>Ordem de exibição<input name="publicOrder" type="number" min="0" max="999" value="20" required></label>
      </div>
      <div class="geapa-registry-grid-2">
        <label>Documento principal vinculado (se anexo, opcional)
          <select name="parentDocumentId">
            <option value="">Documento independente</option>
            ${parentCandidates.map(i => `<option value="${esc(i.id)}">${esc(i.title)} (${esc(i.code)})</option>`).join('')}
          </select>
        </label>
        <label>Rótulo do anexo (opcional)<input name="annexLabel" maxlength="80" placeholder="Ex.: Anexo I"></label>
      </div>
      <fieldset class="geapa-registry-fieldset">
        <legend>Rascunho inicial (não publicado)</legend>
        <div class="geapa-registry-grid-3">
          <label>Resumo da versão inicial<input name="summary" maxlength="2000" placeholder="Ex.: Primeira consolidação do documento."></label>
          <label>Versão oficial (opcional)<input name="officialVersionNumber" maxlength="10" pattern="[1-9]\\d{0,2}\\.\\d{1,2}" placeholder="Ex.: 1.1 ou 2.2"></label>
          <label>Previsão de início de vigência<input name="effectiveFrom" type="date" value="${esc(m.todayCuiaba)}"></label>
        </div>
        ${category === 'POLICY' ? `<div class="geapa-registry-grid-2">
          <label>Referência de aprovação (necessária para publicação material de política)<input name="approvalReference" maxlength="240" placeholder="Ex.: Ata Diretoria 12/2026"></label>
          <label>Data da deliberação (opcional — deixe em branco se indeterminada na ata)<input name="approvedOn" type="date"></label>
        </div>
        <p class="geapa-registry-hint">Se a ata não trouxer data determinada de deliberação, deixe o campo em branco: o sistema registrará a data como indeterminada sem substituí-la pela data de publicação.</p>` : ''}
        <div data-doc-structured-block>
          <label>Preâmbulo estruturado (opcional)<textarea name="preamble" rows="2" maxlength="2000"></textarea></label>
          <div data-doc-sections-container>
            ${renderSectionEditorRow(0)}
          </div>
          <div class="geapa-registry-row-actions">
            <button type="button" class="secondary-button compact-button" data-doc-add-section>${icon('plus', 14)} <span>Adicionar seção</span></button>
          </div>
        </div>
        <div class="geapa-registry-grid-2">
          <label>URL pública externa (opcional)<input name="publicUrl" type="url" maxlength="500" placeholder="https://..."></label>
          ${m.documentFilesEnabled ? '<label>PDF oficial em rascunho (opcional)<input type="file" accept="application/pdf" data-norm-pdf-input="docRegister"><small data-norm-pdf-hash="docRegister"></small></label>' : ''}
        </div>
      </fieldset>
      ${renderManifestationFields(undefined)}
      <div data-norm-form-feedback role="status" aria-live="polite"></div>
      <div class="geapa-registry-row-actions">
        <button type="submit" class="primary-button">Revisar cadastro inicial</button>
      </div>
    </form>
  </details>`;
}

function renderInlineDraftEditor(m: NormManagementView, inst: NormInstrumentView): string {
  const d = inst.activeDraft;
  const current = inst.versions.find(v => v.validityState === 'VIGENTE') || inst.versions[0] || null;
  const sections = d?.structuredContent?.sections?.length
    ? d.structuredContent.sections
    : (current?.structuredContent?.sections?.length ? current.structuredContent.sections : [{}]);
  const preamble = d?.structuredContent?.preamble ?? current?.structuredContent?.preamble ?? '';
  const parentCandidates = m.instruments.filter(i => i.id !== inst.id && i.lifecycleState !== 'REVOKED');
  const firstPublish = !inst.versions.length;
  const fmt = d?.canonicalFormat || inst.canonicalFormat || 'STRUCTURED_TEXT';
  const nature = d?.changeNature || (firstPublish ? 'MATERIAL' : 'EDITORIAL');
  const access = d?.accessLevel || inst.publicAccess;
  const manifestCfg = d?.manifestationConfig || inst.manifestationConfig;
  const cat = (inst.documentCategory || 'GUIDANCE') as NonNormativeCategory;

  return `<section class="geapa-card-section" data-doc-draft-editor>
    <h4>${d ? `Editar rascunho ativo (rev. ${d.draftRevision})` : 'Abrir ou atualizar rascunho'}</h4>
    <p class="geapa-registry-hint">${d ? 'As alterações no rascunho ficam isoladas da versão vigente publicada até a publicação explícita.' : 'Crie um rascunho preservando integralmente a versão publicada atual.'}</p>
    <form class="geapa-registry-form" data-doc-draft-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}" data-doc-category="${cat}" data-doc-subtype="${esc(inst.documentSubtype || '')}" data-doc-draft-key="draft:${esc(inst.id)}">
      <div class="geapa-registry-grid-2">
        <label>Título oficial<input name="title" required minlength="5" maxlength="240" value="${esc(d?.title || inst.title)}"></label>
        <label>Nome abreviado (opcional)<input name="shortName" maxlength="120" value="${esc(d?.shortName ?? inst.shortName ?? '')}"></label>
      </div>
      <label>Descrição ou ementa<textarea name="description" required minlength="5" maxlength="1000" rows="2">${esc(d?.description || inst.description)}</textarea></label>
      <div class="geapa-registry-grid-4">
        <label>Acesso
          <select name="accessLevel">
            ${Object.entries(ACCESS_LABELS).map(([k, lbl]) => `<option value="${k}" ${access === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
          </select>
        </label>
        <label>Formato canônico
          <select name="canonicalFormat">
            ${Object.entries(FORMAT_LABELS).map(([k, lbl]) => `<option value="${k}" ${fmt === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
          </select>
        </label>
        <label>Natureza da alteração
          <select name="changeNature">
            <option value="MATERIAL" ${nature === 'MATERIAL' ? 'selected' : ''}>Material (incrementa versão principal)</option>
            <option value="EDITORIAL" ${nature === 'EDITORIAL' ? 'selected' : ''} ${firstPublish ? 'disabled' : ''}>Editorial (incrementa revisão menor)</option>
          </select>
        </label>
        <label>Ordem pública<input name="publicOrder" type="number" min="0" max="999" value="${d?.publicOrder ?? inst.publicOrder ?? 100}" required></label>
      </div>
      ${cat === 'POLICY' && !firstPublish ? '<p class="geapa-registry-hint">Políticas institucionais: alterações de visibilidade, modalidade de manifestação, público-alvo ou vínculo documental exigem natureza <strong>Material</strong> com referência de aprovação formal.</p>' : ''}
      <div class="geapa-registry-grid-3">
        <label>Slug público (opcional)<input name="publicSlug" maxlength="64" pattern="[a-z0-9][a-z0-9\\-]{1,62}[a-z0-9]" value="${esc(d?.publicSlug ?? inst.publicSlug ?? '')}"></label>
        <label>Documento principal (se anexo)
          <select name="parentDocumentId">
            <option value="">Independente</option>
            ${parentCandidates.map(i => `<option value="${esc(i.id)}" ${(d?.parentDocumentId ?? inst.parentDocumentId) === i.id ? 'selected' : ''}>${esc(i.title)}</option>`).join('')}
          </select>
        </label>
        <label>Rótulo do anexo<input name="annexLabel" maxlength="80" value="${esc(d?.annexLabel ?? inst.annexLabel ?? '')}"></label>
      </div>
      <div class="geapa-registry-grid-3">
        <label>Resumo das alterações (obrigatório para publicar)<input name="summary" required minlength="10" maxlength="2000" value="${esc(d?.summary || '')}" placeholder="Descreva a alteração deste rascunho."></label>
        <label>Versão oficial (opcional)<input name="officialVersionNumber" maxlength="10" pattern="[1-9]\\d{0,2}\\.\\d{1,2}" value="${esc(d?.officialVersionNumber || '')}" placeholder="Ex.: 1.1 ou 2.2"></label>
        <label>Data de início de vigência<input name="effectiveFrom" type="date" required value="${esc(d?.effectiveFrom || m.todayCuiaba)}"></label>
      </div>
      ${cat === 'POLICY' ? `<div class="geapa-registry-grid-2">
        <label>Referência de aprovação formal (obrigatória em publicação MATERIAL de política)<input name="approvalReference" maxlength="240" value="${esc(d?.approvalReference || '')}" placeholder="Ex.: Ata Assembleia 2026 / Deliberação Diretoria"></label>
        <label>Data da deliberação (opcional — deixe em branco se indeterminada na ata)<input name="approvedOn" type="date" value="${esc(d?.approvedOn || '')}"></label>
      </div>
      <p class="geapa-registry-hint">A data de registro da evidência e a data de publicação são gravadas automaticamente pelo sistema sem substituir uma data de deliberação ausente ou indeterminada.</p>` : ''}
      <div data-doc-structured-block${fmt === 'OFFICIAL_PDF' ? ' hidden' : ''}>
        <label>Preâmbulo estruturado (opcional)<textarea name="preamble" rows="2" maxlength="2000">${esc(preamble)}</textarea></label>
        <div data-doc-sections-container>
          ${sections.map((s, idx) => renderSectionEditorRow(idx, s, fmt !== 'OFFICIAL_PDF')).join('')}
        </div>
        <div class="geapa-registry-row-actions">
          <button type="button" class="secondary-button compact-button" data-doc-add-section>${icon('plus', 14)} <span>Adicionar seção</span></button>
        </div>
      </div>
      <div class="geapa-registry-grid-2">
        <label>URL pública externa (opcional)<input name="publicUrl" type="url" maxlength="500" value="${esc(d?.publicUrl || '')}"></label>
        ${m.documentFilesEnabled ? `<label>Substituir PDF do rascunho (opcional)<input type="file" accept="application/pdf" data-norm-pdf-input="docDraft"><small data-norm-pdf-hash="docDraft"></small></label>` : ''}
      </div>
      ${d?.officialFile ? `<label class="geapa-checkbox-row"><input type="checkbox" name="clearDraftPdf"> <span>Remover PDF atualmente anexado ao rascunho (${esc(d.officialFile.name)})</span></label>` : ''}
      ${renderManifestationFields(manifestCfg)}
      <div data-norm-form-feedback role="status" aria-live="polite"></div>
      <div class="geapa-registry-row-actions">
        <button type="submit" class="primary-button">Revisar salvamento do rascunho</button>
      </div>
    </form>
  </section>`;
}

function renderNonNormativeDetail(m: NormManagementView, inst: NormInstrumentView): string {
  const status = docStatusMeta(inst);
  const current = inst.versions.find(v => v.validityState === 'VIGENTE') || null;
  const cat = (inst.documentCategory || 'GUIDANCE') as NonNormativeCategory;
  const draft = inst.activeDraft;

  const actionsHtml = m.canInitiateUpdate && inst.lifecycleState !== 'ARCHIVED' && inst.lifecycleState !== 'REVOKED'
    ? [
        draft
          ? `<button type="button" class="primary-button compact-button" data-doc-action="publish" data-norm-instrument="${esc(inst.id)}">Publicar rascunho</button>`
          : '',
        draft
          ? `<button type="button" class="secondary-button compact-button" data-doc-action="discard" data-norm-instrument="${esc(inst.id)}">Descartar rascunho</button>`
          : '',
        `<button type="button" class="secondary-button compact-button" data-doc-action="archive" data-norm-instrument="${esc(inst.id)}">Arquivar / Revogar</button>`
      ].filter(Boolean).join('')
    : '';

  const historyHtml = inst.versions.length
    ? inst.versions.map(v => `<article class="geapa-record norm-version-card" data-norm-version="${esc(v.id)}">
        <header class="geapa-record-head">
          <strong>${esc(v.versionNumber ? `v${v.versionNumber}` : v.version)} · ${esc(v.officialDenomination || v.version)}</strong>
          ${statusBadge(v.validityState === 'VIGENTE' ? 'Vigente' : v.validityState === 'REVOGADA' ? 'Encerrada' : 'Histórica', statusToneFor(v.validityState === 'VIGENTE' ? 'VIGENTE' : 'HISTORICA'))}
        </header>
        ${detailFacts([
          ['Natureza da alteração', v.changeNature || 'MATERIAL'],
          ['Formato canônico', FORMAT_LABELS[v.canonicalFormat || 'STRUCTURED_TEXT'] || v.canonicalFormat || '—'],
          ['Data da deliberação', v.approvedOn ? fmtCivil(v.approvedOn) : (v.approvalReference ? 'Indeterminada na evidência registrada' : 'Dispensada pelo fluxo proporcional')],
          ...(v.approvalReference ? [['Registro da evidência', fmtTs(v.evidenceRecordedAt)] as [string, string]] : []),
          ['Publicado em', fmtTs(v.publishedAt)],
          ['Início da vigência', fmtCivil(v.effectiveFrom)],
          ['Referência de aprovação', v.approvalReference || 'Dispensada pelo fluxo proporcional'],
          ['Resumo', v.summary || '—']
        ])}
        ${v.structuredContent?.sections?.length
          ? `<details class="geapa-tech-details"><summary>Conteúdo estruturado (${v.structuredContent.sections.length} seções)</summary>${v.structuredContent.preamble ? `<p>${esc(v.structuredContent.preamble)}</p>` : ''}${v.structuredContent.sections.map(s => `<div class="geapa-card-section"><h5>${esc(s.heading)}</h5>${s.body ? `<p>${esc(s.body)}</p>` : ''}${s.items?.length ? `<ul>${s.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>` : ''}</div>`).join('')}</details>`
          : ''}
        <div class="norm-version-files">
          ${v.publicUrl ? `<a class="secondary-button compact-button" href="${esc(v.publicUrl)}" target="_blank" rel="noopener noreferrer">Abrir URL pública</a>` : ''}
          ${v.officialFile ? `<button type="button" class="secondary-button compact-button" data-norm-attachment="VERSION:${esc(v.id)}:${esc(v.officialFile.fileId)}">Baixar PDF (${esc(v.officialFile.name)})</button><span data-norm-attachment-slot="${esc(v.officialFile.fileId)}"></span>` : ''}
        </div>
        ${techDetails('Integridade e vínculo de versão', [
          ['Identificador da versão', v.id],
          ...(v.internalSequenceNumber ? [['Sequência interna', v.internalSequenceNumber] as [string, string]] : []),
          ['Version Binding Key', v.versionBindingKey || '—'],
          ['SHA-256 conteúdo estruturado', v.contentSha256 || '—'],
          ['SHA-256 PDF oficial', v.officialFile?.sha256 || '—']
        ])}
      </article>`).join('')
    : '<p>Nenhuma versão publicada ainda. Este documento existe apenas em rascunho não publicado.</p>';

  return `<section class="norm-instrument-detail" data-doc-selected="${esc(inst.id)}" data-doc-category="${cat}">
    <header class="geapa-record-head">
      <div>
        <h3>${esc(inst.title)}</h3>
        <small class="geapa-record-subid">${esc(inst.code)} · ${esc(SUBTYPE_LABELS[inst.documentSubtype || ''] || inst.documentSubtype || '')} · ${esc(ACCESS_LABELS[inst.publicAccess] || inst.publicAccess)}</small>
      </div>
      ${statusBadge(status.label, status.tone)}
    </header>
    <div class="geapa-registry-row-actions">
      <button type="button" class="secondary-button compact-button" data-norm-select="">Voltar à lista</button>
      ${actionsHtml}
    </div>
    ${detailFacts([
      ['Categoria', CATEGORY_META[cat].title],
      ['Subtipo', SUBTYPE_LABELS[inst.documentSubtype || ''] || inst.documentSubtype || '—'],
      ['Versão vigente', inst.versionNumber ? `v${inst.versionNumber}` : (current ? current.version : 'Sem publicação vigente')],
      ['Slug público', inst.publicSlug ? `#/documentos/${inst.publicSlug}` : 'Não configurado'],
      ['Formato canônico', FORMAT_LABELS[inst.canonicalFormat || 'STRUCTURED_TEXT'] || inst.canonicalFormat || '—'],
      ['Manifestação prevista (3C)', `${MANIFESTATION_MODE_LABELS[inst.manifestationConfig?.mode || 'NONE'] || 'NONE'} (${inst.manifestationConfig?.blockingEnforced === true ? 'aceite exigível quando controle 3C ativo' : 'blockingEnforced: false'})`],
      ['Descrição', inst.description]
    ])}
    ${draft ? `<div class="geapa-board-notice" role="status"><strong>Rascunho em elaboração (rev. ${draft.draftRevision}):</strong> não altera nem substitui a versão vigente publicada. Última atualização: ${fmtTs(draft.updatedAt)}. ${draft.officialFile ? `<button type="button" class="secondary-button compact-button" data-norm-attachment="DRAFT:${esc(inst.id)}:${esc(draft.officialFile.fileId)}">Baixar PDF do rascunho</button><span data-norm-attachment-slot="${esc(draft.officialFile.fileId)}"></span>` : ''}</div>` : ''}
    ${inst.archival ? `<div class="geapa-board-notice"><strong>Documento arquivado em ${fmtTs(inst.archival.archivedAt)}:</strong> ${esc(inst.archival.summary)}</div>` : ''}
    ${inst.revocation ? `<div class="geapa-board-notice"><strong>Documento revogado:</strong> ${esc(inst.revocation.summary)}</div>` : ''}
    <div data-doc-action-feedback role="status" aria-live="polite"></div>
    ${m.canInitiateUpdate && inst.lifecycleState !== 'ARCHIVED' && inst.lifecycleState !== 'REVOKED' ? renderInlineDraftEditor(m, inst) : ''}
    ${detailSection('Histórico de versões deste documento', historyHtml)}
  </section>`;
}

function renderCategoryPanel(m: NormManagementView, category: NonNormativeCategory, selectedInstrumentId: string): string {
  const meta = CATEGORY_META[category];
  const docs = m.instruments.filter(i => i.documentCategory === category);
  const selected = docs.find(i => i.id === selectedInstrumentId) || null;
  const notice = m.canInitiateUpdate
    ? ''
    : '<p class="geapa-board-notice">Consulta autorizada em modo leitura. Criação, edição de rascunho e publicação exigem competência institucional verificada pelo Core.</p>';
  const registerBox = m.canInitiateUpdate ? renderRegisterForm(m, category) : '';

  if (selected) {
    return `<section class="norm-management-workspace" data-doc-category-panel="${category}">
      <header class="norm-management-head">
        <div><h3>${esc(meta.title)}</h3><p>${esc(meta.subtitle)}</p></div>
      </header>
      ${notice}
      ${renderNonNormativeDetail(m, selected)}
    </section>`;
  }

  const cards = docs.map(inst => {
    const metaStatus = docStatusMeta(inst);
    return `<article class="geapa-record norm-instrument-card" data-doc-card="${esc(inst.id)}">
      <header class="geapa-record-head">
        <div>
          <h3>${esc(inst.shortName || inst.title)}</h3>
          <small class="geapa-record-subid">${esc(SUBTYPE_LABELS[inst.documentSubtype || ''] || inst.documentSubtype || '')} · ${esc(inst.code)}</small>
        </div>
        ${statusBadge(metaStatus.label, metaStatus.tone)}
      </header>
      <p>${esc(inst.description)}</p>
      <p class="geapa-registry-hint">Acesso: ${esc(ACCESS_LABELS[inst.publicAccess] || inst.publicAccess)}${inst.publicSlug ? ` · #/documentos/${esc(inst.publicSlug)}` : ''}${inst.activeDraft ? ' · Rascunho ativo em paralelo' : ''}</p>
      <footer class="geapa-record-foot">
        <button type="button" class="primary-button compact-button" data-norm-select="${esc(inst.id)}">Consultar documento</button>
      </footer>
    </article>`;
  }).join('');

  return `<section class="norm-management-workspace" data-doc-category-panel="${category}">
    <header class="norm-management-head">
      <div><h3>${esc(meta.title)}</h3><p>${esc(meta.subtitle)}</p></div>
    </header>
    ${notice}
    ${registerBox}
    <div class="geapa-record-grid">${cards || `<p>${esc(meta.emptyLabel)}</p>`}</div>
  </section>`;
}

export function renderDocumentsWorkspace(
  m: NormManagementView | null | undefined,
  activeTab: DocTab,
  selectedInstrumentId: string,
  normativeTabHtml: string
): string {
  const tabsHtml = `<nav class="geapa-module-tabs institutional-tabs" role="tablist" aria-label="Categorias de documentos institucionais">
    ${DOC_TABS.map(([id, label, ic]) => `<button type="button" role="tab" id="doc-tab-${id}" aria-controls="doc-panel-${id}" aria-selected="${activeTab === id ? 'true' : 'false'}" tabindex="${activeTab === id ? '0' : '-1'}" data-doc-tab="${id}">${icon(ic, 16)}<span>${esc(label)}</span></button>`).join('')}
  </nav>`;

  let panelHtml = normativeTabHtml;
  if (activeTab !== 'NORMATIVE') {
    panelHtml = m
      ? renderCategoryPanel(m, activeTab, selectedInstrumentId)
      : '<p role="status">Catálogo de documentos ainda não carregado.</p>';
  }

  return `<div class="institutional-documents-workspace" data-doc-workspace="${activeTab}">
    ${tabsHtml}
    <div data-doc-summary-slot></div>
    <section id="doc-panel-${activeTab}" role="tabpanel" aria-labelledby="doc-tab-${activeTab}" class="geapa-tab-panel">${panelHtml}</section>
  </div>`;
}

export function parseStructuredSections(form: HTMLFormElement): NormStructuredContent | null {
  const preambleField = form.elements.namedItem('preamble') as HTMLTextAreaElement | null;
  const preamble = preambleField ? preambleField.value.trim() : '';
  const rows = [...form.querySelectorAll<HTMLElement>('[data-doc-section-row]')];
  const sections: NormSection[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const id = (row.querySelector<HTMLInputElement>('[name="secId"]')?.value || `sec_${i + 1}`).trim();
    const heading = (row.querySelector<HTMLInputElement>('[name="secHeading"]')?.value || '').trim();
    const body = (row.querySelector<HTMLTextAreaElement>('[name="secBody"]')?.value || '').trim();
    const itemsRaw = (row.querySelector<HTMLTextAreaElement>('[name="secItems"]')?.value || '').trim();
    const linksRaw = (row.querySelector<HTMLTextAreaElement>('[name="secLinks"]')?.value || '').trim();
    if (!heading && !body && !itemsRaw) continue;
    const items = itemsRaw ? itemsRaw.split(/\r?\n/).map(x => x.trim()).filter(Boolean) : [];
    const links = linksRaw
      ? linksRaw.split(/\r?\n/).map(x => x.trim()).filter(Boolean).map(line => {
          const [label = '', href = ''] = line.split('|').map(s => s.trim());
          return { label, href };
        }).filter(l => l.label && l.href)
      : [];
    sections.push({
      id,
      heading,
      body,
      ...(items.length ? { items } : {}),
      ...(links.length ? { links } : {})
    });
  }
  if (!sections.length) return null;
  return {
    schemaVersion: 'institutional-doc-content-v1',
    format: 'SECTIONS_V1',
    ...(preamble ? { preamble } : {}),
    sections
  };
}

export interface ManifestationSummaryView {
  enabled: boolean;
  blockingEnforced: boolean;
  denominatorScope?: string;
  itemsByInstrument: Record<string, {
    instrumentId: string;
    versionId: string;
    versionNumber?: string | null;
    mode: string;
    coveredCount: number;
    confirmedCount: number;
    declinedCount: number;
    revokedCount: number;
    pendingCount: number;
    formerlyCoveredCount?: number;
    denominatorScope?: string;
    unenumerableAudiences?: string[];
  }>;
}

export function renderManifestationSummaryPanel(
  summary: ManifestationSummaryView | null | undefined,
  titleByInstrumentId: Record<string, string> = {}
): string {
  if (!summary || !summary.enabled) return '';
  const items = Object.values(summary.itemsByInstrument || {});
  if (!items.length) return '';
  const totals = items.reduce(
    (acc, it) => ({
      covered: acc.covered + (it.coveredCount || 0),
      confirmed: acc.confirmed + (it.confirmedCount || 0),
      pending: acc.pending + (it.pendingCount || 0),
      declined: acc.declined + (it.declinedCount || 0),
      revoked: acc.revoked + (it.revokedCount || 0),
      formerlyCovered: acc.formerlyCovered + (it.formerlyCoveredCount || 0)
    }),
    { covered: 0, confirmed: 0, pending: 0, declined: 0, revoked: 0, formerlyCovered: 0 }
  );
  const perDocHtml = items
    .map(it => {
      const displayTitle = titleByInstrumentId[it.instrumentId] || it.instrumentId;
      const metricsList: Array<[string, number]> = [
        ['Abrangidos atualmente', it.coveredCount || 0],
        ['Confirmados', it.confirmedCount || 0],
        ['Pendentes', it.pendingCount || 0],
        ['Recusados', it.declinedCount || 0],
        ['Revogados', it.revokedCount || 0]
      ];
      if ((it.formerlyCoveredCount || 0) > 0) {
        metricsList.push(['Respondentes anteriores (fora do público atual)', it.formerlyCoveredCount || 0]);
      }
      return `<article class="geapa-manifestation-summary-card">
      <strong>${esc(displayTitle)} ${it.versionNumber ? `(v${esc(it.versionNumber)})` : ''}</strong>
      ${metrics(metricsList)}
    </article>`;
    })
    .join('');

  const totalMetrics: Array<[string, number]> = [
    ['Documentos ativos com manifestação', items.length],
    ['Vínculos atualmente abrangidos (soma)', totals.covered],
    ['Manifestações confirmadas', totals.confirmed],
    ['Pendências abertas', totals.pending],
    ['Consentimentos recusados', totals.declined],
    ['Consentimentos revogados', totals.revoked]
  ];
  if (totals.formerlyCovered > 0) {
    totalMetrics.push(['Respondentes fora do público atual', totals.formerlyCovered]);
  }

  return detailSection(
    'Manifestações institucionais (totais agregados sem dados pessoais)',
    `<p class="geapa-detail-note">Contadores estritamente agregados (${summary.blockingEnforced ? 'restrições proporcionais ativas nos Termos aplicáveis' : 'modo não bloqueante'}). Nenhuma identidade nominal individual é exposta nesta visão.</p>
     <p class="geapa-detail-note">Escopo do denominador: considera apenas vínculos autenticados e sessões ativas de ingresso elegíveis no diretório atual; visitantes públicos não autenticados e contas sem vínculo não são enumeráveis no Firestore. Adiamentos permanecem como pendentes.</p>
     ${metrics(totalMetrics)}
     <div class="geapa-manifestation-summary-grid">${perDocHtml}</div>`
  );
}

export function parseManifestationConfig(form: HTMLFormElement): NormManifestationConfig {
  const modeEl = form.elements.namedItem('manifestationMode') as HTMLSelectElement | null;
  const noteEl = form.elements.namedItem('manifestationNote') as HTMLInputElement | null;
  const purposeIdEl = form.elements.namedItem('purposeId') as HTMLInputElement | null;
  const purposeSummaryEl = form.elements.namedItem('purposeSummary') as HTMLInputElement | null;
  const blockingEl = form.elements.namedItem('blockingEnforced') as HTMLInputElement | null;
  const subtypeEl = form.elements.namedItem('documentSubtype') as HTMLSelectElement | null;
  const mode = (modeEl?.value || 'NONE') as NormManifestationConfig['mode'];
  const category = form.dataset.docCategory || '';
  const subtype = subtypeEl?.value || form.dataset.docSubtype || '';
  const audiences = [...form.querySelectorAll<HTMLInputElement>('input[name="manifestAudience"]:checked')].map(el => el.value);
  const purposeId = purposeIdEl?.value.trim() || '';
  const purposeSummary = purposeSummaryEl?.value.trim() || '';
  const canBlock = mode === 'ACCEPTANCE' && category === 'POLICY' && (!subtype || subtype === 'TERMOS_DE_USO');
  return {
    mode,
    targetAudiences: mode === 'NONE' ? [] : audiences,
    blockingEnforced: Boolean(canBlock && blockingEl?.checked),
    ...(noteEl?.value.trim() ? { note: noteEl.value.trim() } : {}),
    ...(mode === 'SPECIFIC_CONSENT' && purposeId ? { purposeId } : {}),
    ...(mode === 'SPECIFIC_CONSENT' && purposeSummary ? { purposeSummary } : {})
  };
}

export function buildDocPayload(
  form: HTMLFormElement,
  boardId: string | null,
  uploadedPdf?: Record<string, unknown> | null
): Record<string, unknown> {
  const fd = new FormData(form);
  const val = (k: string) => String(fd.get(k) || '').trim();
  const category = (form.dataset.docCategory || 'GUIDANCE') as NonNormativeCategory;
  const canonicalFormat = val('canonicalFormat') || 'STRUCTURED_TEXT';
  const structuredContent = canonicalFormat === 'OFFICIAL_PDF' ? null : parseStructuredSections(form);
  const manifestationConfig = parseManifestationConfig(form);

  if (form.matches('[data-doc-register-form]')) {
    const initialDraft: Record<string, unknown> = {
      ...(val('summary') ? { summary: val('summary') } : {}),
      ...(val('officialVersionNumber') ? { officialVersionNumber: val('officialVersionNumber') } : {}),
      ...(val('effectiveFrom') ? { effectiveFrom: val('effectiveFrom') } : {}),
      ...(val('approvalReference') ? { approvalReference: val('approvalReference') } : {}),
      ...(category === 'POLICY' && val('approvedOn') ? { approvedOn: val('approvedOn') } : {}),
      ...(val('publicUrl') ? { publicUrl: val('publicUrl') } : {}),
      ...(structuredContent ? { structuredContent } : {}),
      ...(uploadedPdf ? { officialPdf: uploadedPdf } : {})
    };
    return {
      action: 'DOC_REGISTER',
      boardId,
      instrumentId: val('instrumentId'),
      documentCategory: category,
      documentSubtype: val('documentSubtype'),
      code: val('code'),
      title: val('title'),
      ...(val('shortName') ? { shortName: val('shortName') } : {}),
      description: val('description'),
      accessLevel: val('accessLevel') || 'PUBLIC',
      publicOrder: Number(val('publicOrder') || '20'),
      ...(val('publicSlug') ? { publicSlug: val('publicSlug') } : {}),
      ...(val('parentDocumentId') ? { parentDocumentId: val('parentDocumentId') } : {}),
      ...(val('annexLabel') ? { annexLabel: val('annexLabel') } : {}),
      canonicalFormat: val('canonicalFormat') || 'STRUCTURED_TEXT',
      manifestationConfig,
      ...(Object.keys(initialDraft).length ? { initialDraft } : {})
    };
  }

  // data-doc-draft-form
  return {
    action: 'DOC_DRAFT_SAVE',
    boardId,
    instrumentId: form.dataset.instrumentId || '',
    expectedInstrumentRevision: Number(form.dataset.instrumentRev || '0'),
    title: val('title'),
    shortName: val('shortName') || null,
    description: val('description'),
    accessLevel: val('accessLevel') || 'PUBLIC',
    publicOrder: Number(val('publicOrder') || '100'),
    publicSlug: val('publicSlug') || null,
    parentDocumentId: val('parentDocumentId') || null,
    annexLabel: val('annexLabel') || null,
    canonicalFormat: val('canonicalFormat') || 'STRUCTURED_TEXT',
    changeNature: val('changeNature') || 'MATERIAL',
    officialVersionNumber: val('officialVersionNumber') || null,
    summary: val('summary'),
    effectiveFrom: val('effectiveFrom'),
    ...(category === 'POLICY' ? { approvalReference: val('approvalReference') || null, approvedOn: val('approvedOn') || null } : {}),
    publicUrl: val('publicUrl'),
    structuredContent,
    ...(uploadedPdf ? { officialPdf: uploadedPdf } : {}),
    ...(fd.get('clearDraftPdf') === 'on' ? { clearDraftPdf: true } : {}),
    manifestationConfig
  };
}

export function renderDocActionModal(
  kind: 'publish' | 'discard' | 'archive',
  inst: NormInstrumentView
): string {
  if (kind === 'publish') {
    const d = inst.activeDraft;
    return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="doc-publish-title">
      <header class="modal-topbar">
        <h2 id="doc-publish-title">Publicar nova versão — ${esc(inst.title)}</h2>
        <button type="button" data-admin-modal-close aria-label="Fechar">×</button>
      </header>
      <p class="geapa-board-notice">A publicação consolida o rascunho atual (${d ? `rev. ${d.draftRevision}` : '—'}) em uma versão oficial imutável. A publicação documental não ativa bloqueios operacionais (<code>blockingEnforced: false</code>).</p>
      <form data-doc-publish-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}" data-draft-rev="${d?.draftRevision || 0}">
        <div data-norm-form-feedback role="status" aria-live="polite"></div>
        <button type="submit" class="primary-button">Revisar publicação</button>
      </form>
    </section>`;
  }
  if (kind === 'discard') {
    return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="doc-discard-title">
      <header class="modal-topbar">
        <h2 id="doc-discard-title">Descartar rascunho — ${esc(inst.title)}</h2>
        <button type="button" data-admin-modal-close aria-label="Fechar">×</button>
      </header>
      <p>Descarta apenas o rascunho em elaboração (rev. ${inst.activeDraft?.draftRevision || 0}). As versões publicadas anteriores permanecem intactas.</p>
      <form data-doc-discard-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}">
        <div data-norm-form-feedback role="status" aria-live="polite"></div>
        <button type="submit" class="primary-button">Revisar descarte</button>
      </form>
    </section>`;
  }
  return `<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="doc-archive-title">
    <header class="modal-topbar">
      <h2 id="doc-archive-title">Arquivar ou revogar documento — ${esc(inst.title)}</h2>
      <button type="button" data-admin-modal-close aria-label="Fechar">×</button>
    </header>
    <p class="geapa-board-notice">Preserva integralmente todo o histórico de versões e auditoria; encerra qualquer projeção pública ativa na Área Pública.</p>
    <form class="geapa-registry-form" data-doc-archive-form data-instrument-id="${esc(inst.id)}" data-instrument-rev="${inst.revision}">
      <label>Desfecho
        <select name="outcome">
          <option value="ARCHIVED">Arquivar documento</option>
          <option value="REVOKED">Revogar documento</option>
        </select>
      </label>
      <label>Justificativa administrativa (mín. 10 caracteres)<textarea name="summary" required minlength="10" maxlength="2000"></textarea></label>
      <div data-norm-form-feedback role="status" aria-live="polite"></div>
      <button type="submit" class="primary-button">Revisar encerramento</button>
    </form>
  </section>`;
}
