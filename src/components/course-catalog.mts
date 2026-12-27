import { esc, icon, statusBadge, callout, skeleton, formatDateTimePtBr, type StatusTone } from './design-system.mjs';
import { isManifestationBlockedResult, renderManifestationRestrictionNotice, watchManifestationRestoration } from './document-manifestations-dialog.mjs';

export interface CoursePatternInput {
  id?: string;
  institution?: string;
  campus?: string;
  mask: string;
  active?: boolean;
  applicableFrom?: string | null;
  applicableTo?: string | null;
  provenance?: string;
  notes?: string;
}

export interface CoursePatternView extends CoursePatternInput {
  id: string;
  courseId: string;
  length: number;
  active: boolean;
  analysis?: {
    valid: boolean;
    errorCode?: string;
    mask: string;
    length: number;
    fixedCount?: number;
    variableCount?: number;
    tokens?: { index: number; position: number; char: string; kind: string; label: string; isFixed: boolean }[];
  };
}

export interface InstitutionCatalogItem {
  id: string;
  name: string;
  academicIdDenomination?: string | null;
  academicIdAcronym?: string | null;
  active?: boolean;
  updatedAt?: number | null;
}

export interface CourseCatalogItem {
  id: string;
  revision: number;
  name: string;
  shortName: string;
  institution: string;
  institutionId?: string | null;
  academicIdDenomination?: string | null;
  academicIdAcronym?: string | null;
  academicIdLabel?: string | null;
  campus: string;
  academicUnit: string;
  level: string;
  patterns: CoursePatternView[];
  active: boolean;
  eligibleForIngress: boolean;
  definedEligible: boolean;
  isPrimaryAffiliation: boolean;
  supportsDocumentaryIdentification: boolean;
  applicableFrom: string | null;
  applicableTo: string | null;
  normativeBasis: string;
  notes: string;
  updatedAt: number | null;
  history?: { action: string; at: number; basis?: string }[];
}

export interface CourseCatalogView {
  schemaVersion: 'member-course-catalog-view-v1';
  policyRevision: number;
  indexRevision?: number;
  institutions?: InstitutionCatalogItem[];
  defaultAcademicIdLabel?: string;
  courses: CourseCatalogItem[];
  primaryCourseId: string | null;
  documentaryInstitutions?: string[];
  maskSyntaxHelp?: Record<string, string>;
  warnings?: { code?: string; message?: string; witness?: string }[];
  canManageCourses: boolean;
}

export interface CourseCatalogMountOptions {
  apiGet: (route: string, params?: Record<string, unknown>) => Promise<{ ok: boolean; data?: unknown; message?: string }>;
  apiPost: (route: string, params: { payload: string }) => Promise<{ ok: boolean; data?: unknown; message?: string }>;
  onMutated?: () => void;
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  storageScope?: string;
}

interface PendingCatalogJournal {
  operationId: string;
  digest: string;
  action: string;
  targetId: string;
  savedAt: number;
}

function cleanStr(v: unknown): string {
  return String(v ?? '').trim();
}

function serializePatterns(patterns: CoursePatternInput[]): Record<string, unknown>[] {
  return patterns.map((p) => {
    const out: Record<string, unknown> = {
      mask: cleanStr(p.mask).toUpperCase(),
      active: p.active !== false
    };
    if (p.id) out.id = cleanStr(p.id);
    if (p.institution !== undefined) out.institution = cleanStr(p.institution);
    if (p.campus !== undefined) out.campus = cleanStr(p.campus);
    if (p.applicableFrom) out.applicableFrom = cleanStr(p.applicableFrom);
    if (p.applicableTo) out.applicableTo = cleanStr(p.applicableTo);
    if (p.provenance) out.provenance = cleanStr(p.provenance);
    if (p.notes) out.notes = cleanStr(p.notes);
    return out;
  });
}

function stripPatternForMutation(p: CoursePatternView): CoursePatternInput {
  const out: CoursePatternInput = {
    mask: cleanStr(p.mask),
    active: p.active !== false
  };
  if (p.id) out.id = p.id;
  if (p.institution !== undefined) out.institution = p.institution;
  if (p.campus !== undefined) out.campus = p.campus;
  if (p.applicableFrom) out.applicableFrom = p.applicableFrom;
  if (p.applicableTo) out.applicableTo = p.applicableTo;
  if (p.provenance) out.provenance = p.provenance;
  if (p.notes) out.notes = p.notes;
  return out;
}

export function buildCourseUpsertInput(
  policyRevision: number,
  course: CourseCatalogItem | null,
  draft: {
    id: string;
    name: string;
    shortName: string;
    institution: string;
    institutionId?: string | null;
    academicIdDenomination?: string | null;
    academicIdAcronym?: string | null;
    campus: string;
    academicUnit: string;
    level: string;
    patterns: CoursePatternInput[];
    active: boolean;
    eligibleForIngress: boolean;
    isPrimaryAffiliation: boolean;
    supportsDocumentaryIdentification: boolean;
    applicableFrom: string | null;
    applicableTo: string | null;
    notes: string;
    basis: string;
  }
): Record<string, unknown> {
  return {
    action: 'COURSE_UPSERT',
    expectedCourseRevision: course ? course.revision : 0,
    expectedPolicyRevision: policyRevision,
    basis: cleanStr(draft.basis),
    course: {
      id: cleanStr(draft.id),
      name: cleanStr(draft.name),
      shortName: cleanStr(draft.shortName),
      institution: cleanStr(draft.institution),
      ...(draft.institutionId !== undefined ? { institutionId: cleanStr(draft.institutionId) || null } : {}),
      ...(draft.academicIdDenomination !== undefined ? { academicIdDenomination: cleanStr(draft.academicIdDenomination) || null } : {}),
      ...(draft.academicIdAcronym !== undefined ? { academicIdAcronym: cleanStr(draft.academicIdAcronym) || null } : {}),
      campus: cleanStr(draft.campus),
      academicUnit: cleanStr(draft.academicUnit),
      level: cleanStr(draft.level) || 'GRADUACAO',
      patterns: serializePatterns(draft.patterns),
      supportsDocumentaryIdentification: Boolean(draft.supportsDocumentaryIdentification),
      active: Boolean(draft.active),
      eligibleForIngress: Boolean(draft.eligibleForIngress),
      isPrimaryAffiliation: Boolean(draft.isPrimaryAffiliation),
      applicableFrom: draft.applicableFrom ? cleanStr(draft.applicableFrom) : null,
      applicableTo: draft.applicableTo ? cleanStr(draft.applicableTo) : null,
      notes: cleanStr(draft.notes)
    }
  };
}

export function mountCourseCatalog(
  container: HTMLElement,
  { apiGet, apiPost, onMutated, storage, storageScope }: CourseCatalogMountOptions
): { reload: () => Promise<void>; destroy: () => void } {
  let destroyed = false;
  let view: CourseCatalogView | null = null;
  let statusText = '';
  let statusTone: StatusTone = 'info';
  let testOutputHtml = '';
  let lastTestRga = '';
  let lastTestMask = '';
  let lastTestInst = 'UFMT';
  let editingId: string | null = null;
  let editingInstId: string | null = null;
  let pendingPreview: { input: Record<string, unknown>; request: Record<string, unknown>; preview: Record<string, unknown> } | null = null;
  let pendingRecovery: PendingCatalogJournal | null = null;

  const resolvedStorage = storage !== undefined
    ? storage
    : (typeof globalThis !== 'undefined' && 'localStorage' in globalThis ? globalThis.localStorage : null);
  const resolvedScope = cleanStr(
    storageScope
    || (typeof window !== 'undefined' ? (window as unknown as { PortalDevContext?: { identityScope?: string } }).PortalDevContext?.identityScope : '')
    || 'default'
  );
  const journalKey = `geapa.courseCatalog.pending.v1.${resolvedScope}`;

  function readJournal(): PendingCatalogJournal | null {
    if (!resolvedStorage) return null;
    try {
      const raw = resolvedStorage.getItem(journalKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PendingCatalogJournal>;
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !/^[a-f0-9]{32}$/.test(String(parsed.operationId || '')) ||
        !/^[a-f0-9]{64}$/.test(String(parsed.digest || ''))
      ) {
        resolvedStorage.removeItem(journalKey);
        return null;
      }
      return {
        operationId: String(parsed.operationId),
        digest: String(parsed.digest),
        action: cleanStr(parsed.action),
        targetId: cleanStr(parsed.targetId),
        savedAt: Number(parsed.savedAt || 0)
      };
    } catch {
      return null;
    }
  }

  function writeJournal(entry: PendingCatalogJournal): boolean {
    if (!resolvedStorage) return true;
    try {
      resolvedStorage.setItem(journalKey, JSON.stringify(entry));
      return true;
    } catch {
      return false;
    }
  }

  function clearJournal(): void {
    pendingRecovery = null;
    if (!resolvedStorage) return;
    try {
      resolvedStorage.removeItem(journalKey);
    } catch {}
  }

  async function recoverPending(silentNotFound = false): Promise<'NONE' | 'COMPLETED' | 'NOT_ADMITTED' | 'PENDING'> {
    const entry = readJournal() || pendingRecovery;
    if (!entry) return 'NONE';
    pendingRecovery = entry;
    try {
      const res = await apiPost('/admin/ingressos-membros/cursos/salvar', {
        payload: JSON.stringify({
          phase: 'status',
          payload: { operationId: entry.operationId, digest: entry.digest }
        })
      });
      if (destroyed) return 'PENDING';
      const st = res?.ok && res.data && typeof res.data === 'object'
        ? String((res.data as Record<string, unknown>).state || '')
        : '';
      if (st === 'COMPLETED') {
        clearJournal();
        pendingPreview = null;
        editingId = null;
        statusTone = 'completed';
        statusText = 'Alteração anterior no catálogo confirmada com sucesso.';
        onMutated?.();
        await load(true);
        return 'COMPLETED';
      }
      if (st === 'NOT_ADMITTED') {
        clearJournal();
        if (!silentNotFound) {
          statusTone = 'info';
          statusText = 'A tentativa anterior não chegou a ser gravada. Você pode preparar uma nova alteração.';
          render();
        }
        return 'NOT_ADMITTED';
      }
    } catch {}
    pendingRecovery = entry;
    statusTone = 'pending';
    statusText = 'Há uma operação anterior pendente de confirmação no catálogo. Consulte o status antes de iniciar outra alteração.';
    render();
    return 'PENDING';
  }

  async function load(skipRecoveryCheck = false): Promise<void> {
    if (destroyed) return;
    pendingRecovery = readJournal();
    container.innerHTML = skeleton(4) + '<p role="status">Carregando catálogo acadêmico de cursos e máscaras de RGA…</p>';
    const res = await apiGet('/admin/ingressos-membros/cursos', {});
    if (destroyed) return;
    if (!res?.ok || !res.data) {
      view = null;
      if (isManifestationBlockedResult(res)) {
        container.innerHTML = renderManifestationRestrictionNotice();
        return;
      }
      container.innerHTML = callout({
        tone: 'unavailable',
        title: 'Catálogo acadêmico indisponível',
        message: res?.message || 'Não foi possível carregar os cursos cadastrados.',
        actionHtml: '<button type="button" class="secondary-button" data-cc-reload>Tentar novamente</button>'
      });
      container.querySelector('[data-cc-reload]')?.addEventListener('click', () => void load());
      return;
    }
    view = res.data as CourseCatalogView;
    render();
    if (!skipRecoveryCheck && pendingRecovery) {
      await recoverPending(true);
    }
  }

  function renderTokenStrip(mask: string): string {
    if (!mask) return '';
    return `<div class="geapa-token-strip" aria-label="Estrutura da máscara">${[...mask]
      .map((ch) => {
        const cls = ch === '#' ? 'digit' : ch === '@' ? 'letter' : ch === '*' ? 'any' : 'literal';
        return `<span class="geapa-mask-token geapa-mask-token-${cls}">${esc(ch)}</span>`;
      })
      .join('')}</div>`;
  }

  function render(): void {
    if (destroyed || !view) return;
    const editingCourse = editingId === '__NEW__'
      ? null
      : (view.courses.find((c) => c.id === editingId) || null);

    const recoveryBannerHtml = pendingRecovery
      ? `<section class="geapa-cc-preview" role="region" aria-label="Recuperação de operação pendente">
          ${callout({
            tone: 'pending',
            title: 'Operação pendente de confirmação no Core',
            message: `Operação ${esc(pendingRecovery.action || 'CATALOG')}${pendingRecovery.targetId ? ' (' + esc(pendingRecovery.targetId) + ')' : ''}. Verifique o status antes de preparar outra alteração.`,
            actionHtml: `<button type="button" class="primary-button" data-cc-recover>Verificar operação pendente</button>`
          })}
        </section>`
      : '';

    const previewPanelHtml = !pendingRecovery && pendingPreview
      ? `<section class="geapa-cc-preview" role="region" aria-label="Prévia da alteração">
          ${callout({
            tone: 'pending',
            title: 'Confirme a alteração no catálogo acadêmico',
            message: `Ação: ${String(pendingPreview.preview.action || '')} · Curso: ${String(pendingPreview.preview.targetId || '')} · Revisão ${String(pendingPreview.preview.beforeRevision ?? 0)} → ${String(pendingPreview.preview.afterRevision ?? 1)}`,
            actionHtml: `<button type="button" class="primary-button" data-cc-execute>Confirmar alteração</button> <button type="button" class="secondary-button" data-cc-cancel-preview>Cancelar prévia</button>`
          })}
        </section>`
      : '';

    const formHtml = (editingId !== null)
      ? `<form class="geapa-cc-form" data-cc-form>
          <h4>${editingCourse ? `Editar curso: ${esc(editingCourse.name)}` : 'Cadastrar novo curso no catálogo'}</h4>
          <div class="geapa-cc-form-grid">
            <label><span>ID técnico do curso</span><input name="id" required maxlength="48" pattern="[A-Za-z0-9_\\-]+" value="${esc(editingCourse?.id || '')}"${editingCourse ? ' readonly' : ''} placeholder="ex: agronomia-ufmt-sinop"></label>
            <label><span>Nome oficial do curso</span><input name="name" required maxlength="160" value="${esc(editingCourse?.name || '')}" placeholder="Ex: Agronomia"></label>
            <label><span>Nome abreviado</span><input name="shortName" maxlength="60" value="${esc(editingCourse?.shortName || '')}" placeholder="Ex: Agronomia"></label>
            <label><span>Instituição</span><input name="institution" required maxlength="120" value="${esc(editingCourse?.institution || '')}"></label>
            <label><span>ID estável da instituição (opcional)</span><input name="institutionId" maxlength="48" pattern="[A-Za-z0-9_\\-]*" value="${esc(editingCourse?.institutionId || '')}" placeholder="ex: INST_UFMT"></label>
            <label><span>Denominação do código (exceção do curso, opcional)</span><input name="academicIdDenomination" maxlength="100" value="${esc(editingCourse?.academicIdDenomination || '')}" placeholder="Padrão: Código de identificação acadêmica"></label>
            <label><span>Sigla do código (exceção do curso, opcional)</span><input name="academicIdAcronym" maxlength="24" value="${esc(editingCourse?.academicIdAcronym || '')}" placeholder="Ex: RGA, RA, MAT"></label>
            <label><span>Campus</span><input name="campus" maxlength="120" value="${esc(editingCourse?.campus || '')}"></label>
            <label><span>Unidade acadêmica</span><input name="academicUnit" maxlength="160" value="${esc(editingCourse?.academicUnit || '')}"></label>
            <label><span>Nível</span><select name="level"><option value="GRADUACAO"${(editingCourse?.level || 'GRADUACAO') === 'GRADUACAO' ? ' selected' : ''}>Graduação</option><option value="POS_GRADUACAO"${editingCourse?.level === 'POS_GRADUACAO' ? ' selected' : ''}>Pós-graduação</option><option value="TECNICO"${editingCourse?.level === 'TECNICO' ? ' selected' : ''}>Técnico</option></select></label>
            <label><span>Máscara de identificação acadêmica principal (#/@/* e literais)</span><input name="primaryMask" required maxlength="40" value="${esc(editingCourse?.patterns?.[0]?.mask || '')}" placeholder="Ex: ######801###"></label>
            <label class="geapa-cc-check"><input type="checkbox" name="eligibleForIngress"${editingCourse ? (editingCourse.definedEligible ? ' checked' : '') : ' checked'}><span>Elegível para novos ingressos</span></label>
            <label class="geapa-cc-check"><input type="checkbox" name="isPrimaryAffiliation"${editingCourse?.isPrimaryAffiliation ? ' checked' : ''}><span>Curso principal de vinculação</span></label>
            <label class="geapa-cc-check"><input type="checkbox" name="supportsDocumentaryIdentification"${editingCourse?.supportsDocumentaryIdentification ? ' checked' : ''}><span>Admite identificação documental complementar</span></label>
            <label class="geapa-cc-wide"><span>Fundamento ou justificativa administrativa (mín. 10 caracteres ao alterar elegibilidade/máscara)</span><input name="basis" maxlength="1000" value="${esc(editingCourse?.normativeBasis || '')}" placeholder="Descreva a resolução, PPC ou ata de referência"></label>
            <label class="geapa-cc-wide"><span>Observações internas</span><textarea name="notes" rows="2" maxlength="500">${esc(editingCourse?.notes || '')}</textarea></label>
          </div>
          <div class="geapa-cc-actions">
            <button type="submit" class="primary-button">${icon('check', 16)} Preparar prévia</button>
            <button type="button" class="secondary-button" data-cc-cancel-edit>Fechar formulário</button>
          </div>
        </form>`
      : '';

    const coursesHtml = view.courses.length
      ? view.courses
          .map((c) => {
            const pat = c.patterns || [];
            const badges = [
              c.isPrimaryAffiliation ? statusBadge('Principal', 'completed') : '',
              c.eligibleForIngress ? statusBadge('Elegível para ingresso', 'info') : statusBadge('Inelegível', 'neutral'),
              !c.active ? statusBadge('Inativo', 'pending') : ''
            ]
              .filter(Boolean)
              .join(' ');
            return `<article class="geapa-cc-card" data-course-id="${esc(c.id)}">
              <header class="geapa-cc-card-head">
                <div>
                  <strong>${esc(c.name)}</strong>
                  <p class="geapa-detail-note">${esc([c.institution, c.campus, c.academicUnit].filter(Boolean).join(' · '))}</p>
                </div>
                <div class="geapa-cc-badges">${badges}</div>
              </header>
              <div class="geapa-cc-patterns">
                ${
                  pat.length
                    ? pat
                        .map(
                          (p) => `<div class="geapa-cc-pattern-row">
                              <code>${esc(p.mask)}</code>
                              ${renderTokenStrip(p.mask)}
                              <span class="geapa-detail-note">${esc([p.institution, p.campus].filter(Boolean).join(' · '))}${p.provenance ? ' · ' + esc(p.provenance) : ''}</span>
                            </div>`
                        )
                        .join('')
                    : '<p class="geapa-detail-note">Nenhuma máscara de RGA configurada.</p>'
                }
              </div>
              <footer class="geapa-cc-card-actions">
                <span class="geapa-detail-note">Revisão ${c.revision}${c.updatedAt ? ' · Atualizado em ' + esc(formatDateTimePtBr(new Date(c.updatedAt).toISOString())) : ''}</span>
                <div>
                  <button type="button" class="secondary-button compact-button" data-cc-edit="${esc(c.id)}">Editar</button>
                  ${
                    c.active
                      ? `<button type="button" class="secondary-button compact-button" data-cc-toggle-elig="${esc(c.id)}">${c.eligibleForIngress ? 'Tornar inelegível' : 'Tornar elegível'}</button>`
                      : ''
                  }
                  ${
                    c.active && !c.isPrimaryAffiliation
                      ? `<button type="button" class="secondary-button compact-button" data-cc-primary="${esc(c.id)}">Definir principal</button>`
                      : ''
                  }
                  ${
                    c.active && !c.isPrimaryAffiliation
                      ? `<button type="button" class="secondary-button compact-button" data-cc-deactivate="${esc(c.id)}">Desativar</button>`
                      : ''
                  }
                </div>
              </footer>
            </article>`;
          })
          .join('')
      : '<p class="geapa-detail-note">Nenhum curso registrado no catálogo acadêmico.</p>';

    const institutionsList = Array.isArray(view.institutions) ? view.institutions : [];
    const editingInst = editingInstId === '__NEW__' ? null : (institutionsList.find((i) => i.id === editingInstId) || null);
    const institutionsSectionHtml = `<details class="geapa-cc-institutions"${editingInstId ? ' open' : ''}>
      <summary>${icon('book', 15)} Instituições e nomenclatura do código de identificação acadêmica (${institutionsList.length})</summary>
      <div class="geapa-cc-tester">
        <p class="geapa-detail-note">Configure denominação e sigla por instituição (independente da máscara). Sem configuração ou sem identificador institucional estável, utiliza-se apenas "${esc(view.defaultAcademicIdLabel || 'Código de identificação acadêmica')}".</p>
        <div class="geapa-cc-list">${
          institutionsList.length
            ? institutionsList.map((inst) => `<article class="geapa-cc-card" data-institution-id="${esc(inst.id)}"><header class="geapa-cc-card-head"><div><strong>${esc(inst.name)}</strong><p class="geapa-detail-note">${esc(inst.id)} · ${esc(inst.academicIdDenomination || view?.defaultAcademicIdLabel || 'Código de identificação acadêmica')}${inst.academicIdAcronym ? ' (' + esc(inst.academicIdAcronym) + ')' : ''}</p></div><button type="button" class="secondary-button compact-button" data-cc-inst-edit="${esc(inst.id)}">Editar nomenclatura</button></header></article>`).join('')
            : '<p class="geapa-detail-note">Nenhuma instituição configurada explicitamente.</p>'
        }</div>
        <button type="button" class="secondary-button compact-button" data-cc-inst-new>Configurar nova instituição</button>
        ${editingInstId !== null ? `<form class="geapa-cc-form" data-cc-inst-form>
          <h4>${editingInst ? `Editar instituição: ${esc(editingInst.name)}` : 'Cadastrar instituição e nomenclatura'}</h4>
          <div class="geapa-cc-form-grid">
            <label><span>ID estável da instituição</span><input name="instId" required maxlength="48" pattern="[A-Za-z0-9_\\-]+" value="${esc(editingInst?.id || '')}"${editingInst ? ' readonly' : ''} placeholder="ex: INST_UFMT"></label>
            <label><span>Nome da instituição</span><input name="instName" required maxlength="160" value="${esc(editingInst?.name || '')}" placeholder="Ex: Universidade Federal de Mato Grosso"></label>
            <label><span>Denominação do código</span><input name="instDenom" maxlength="100" value="${esc(editingInst?.academicIdDenomination || '')}" placeholder="Padrão: Código de identificação acadêmica"></label>
            <label><span>Sigla / nome curto</span><input name="instAcronym" maxlength="24" value="${esc(editingInst?.academicIdAcronym || '')}" placeholder="Ex: RGA, RA, MAT"></label>
            <label class="geapa-cc-wide"><span>Fundamento administrativo (mín. 10 caracteres)</span><input name="instBasis" required minlength="10" maxlength="1000" placeholder="Descreva a referência administrativa"></label>
          </div>
          <div class="geapa-cc-actions">
            <button type="submit" class="primary-button">${icon('check', 16)} Preparar prévia</button>
            <button type="button" class="secondary-button" data-cc-inst-cancel>Fechar</button>
          </div>
        </form>` : ''}
      </div>
    </details>`;

    container.innerHTML = `
      <section class="geapa-course-catalog" data-course-catalog-root>
        <div class="geapa-cc-header">
          <div>
            <h3>Catálogo Acadêmico e Identificação Acadêmica</h3>
            <p class="geapa-detail-note">Gerencie cursos reconhecidos, instituições, nomenclatura do código de identificação acadêmica, elegibilidade para ingresso e máscaras.</p>
          </div>
          <div class="geapa-cc-header-actions">
            <button type="button" class="primary-button compact-button" data-cc-new>${icon('book', 16)} Novo curso</button>
            <button type="button" class="secondary-button compact-button" data-cc-reload>Atualizar</button>
          </div>
        </div>
        ${statusText ? callout({ tone: statusTone, title: statusTone === 'unavailable' ? 'Atenção' : 'Situação', message: statusText }) : ''}
        ${recoveryBannerHtml}
        ${previewPanelHtml}
        ${institutionsSectionHtml}
        <details class="geapa-cc-help"${testOutputHtml ? ' open' : ''}>
          <summary>${icon('sliders', 15)} Testar código acadêmico ou validar sintaxe de máscara (#/@/*)</summary>
          <div class="geapa-cc-tester">
            <p class="geapa-detail-note"><strong>#</strong> algarismo (0–9) · <strong>@</strong> letra (A–Z) · <strong>*</strong> alfanumérico · <strong>0-9 / A-Z</strong> literais fixos (ex.: <code>######801###</code>).</p>
            <div class="geapa-cc-test-row">
              <label><span>Testar código de identificação acadêmica no catálogo</span><input type="text" data-cc-test-rga placeholder="Ex: 202411801001" maxlength="40" value="${esc(lastTestRga)}"></label>
              <button type="button" class="secondary-button" data-cc-run-test-rga>Validar código</button>
            </div>
            <div class="geapa-cc-test-row">
              <label><span>Testar definição de máscara</span><input type="text" data-cc-test-mask placeholder="Ex: ######801###" maxlength="40" value="${esc(lastTestMask)}"></label>
              <label><span>Instituição</span><input type="text" data-cc-test-inst value="${esc(lastTestInst || 'UFMT')}" maxlength="80"></label>
              <button type="button" class="secondary-button" data-cc-run-test-mask>Analisar máscara</button>
            </div>
            <div data-cc-test-output>${testOutputHtml}</div>
          </div>
        </details>
        ${formHtml}
        <div class="geapa-cc-list">${coursesHtml}</div>
      </section>`;

    bind();
  }

  function bind(): void {
    container.querySelector('[data-cc-reload]')?.addEventListener('click', () => {
      pendingPreview = null;
      void load();
    });
    container.querySelector('[data-cc-new]')?.addEventListener('click', () => {
      editingId = '__NEW__';
      pendingPreview = null;
      statusText = '';
      render();
    });
    container.querySelector('[data-cc-cancel-edit]')?.addEventListener('click', () => {
      editingId = null;
      render();
    });
    container.querySelectorAll<HTMLElement>('[data-cc-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingId = btn.dataset.ccEdit || null;
        pendingPreview = null;
        statusText = '';
        render();
      });
    });

    container.querySelector('[data-cc-run-test-rga]')?.addEventListener('click', async () => {
      const rga = cleanStr((container.querySelector('[data-cc-test-rga]') as HTMLInputElement | null)?.value);
      if (!rga) return;
      lastTestRga = rga;
      const res = await apiGet('/admin/ingressos-membros/rga', { rga });
      if (!res?.ok || !res.data) {
        testOutputHtml = `<p class="geapa-detail-note" role="alert">${esc(res?.message || 'Não foi possível validar o RGA.')}</p>`;
      } else {
        const d = res.data as Record<string, unknown>;
        const crs = (d.course && typeof d.course === 'object' ? d.course : {}) as Record<string, unknown>;
        const isEligible = d.classification === 'ELIGIBLE';
        const hasCourse = Boolean(crs.id || crs.name);
        testOutputHtml = callout({
          tone: isEligible ? 'completed' : d.ambiguous ? 'pending' : 'info',
          title: isEligible
            ? 'RGA reconhecido pelo catálogo (elegível)'
            : d.classification === 'KNOWN_NOT_ELIGIBLE'
              ? 'RGA identificado (curso não elegível para ingresso)'
              : d.ambiguous
                ? 'RGA ambíguo entre instituições/cursos'
                : 'RGA sem correspondência ativa',
          message:
            (hasCourse
              ? `Curso: ${String(crs.name || crs.id || '')} · Instituição: ${String(crs.university || '')}${crs.campus ? ' · ' + String(crs.campus) : ''}${d.derivedEntrySemester ? ' · Semestre estimado: ' + String(d.derivedEntrySemester) : ''}`
              : '') || String(d.message || d.classification || 'Sem correspondência para os padrões cadastrados')
        });
      }
      render();
    });

    container.querySelector('[data-cc-run-test-mask]')?.addEventListener('click', async () => {
      const testMask = cleanStr((container.querySelector('[data-cc-test-mask]') as HTMLInputElement | null)?.value);
      const inst = cleanStr((container.querySelector('[data-cc-test-inst]') as HTMLInputElement | null)?.value) || 'UFMT';
      if (!testMask) return;
      lastTestMask = testMask;
      lastTestInst = inst;
      const res = await apiGet('/admin/ingressos-membros/rga', { testMask: { mask: testMask, institution: inst } });
      if (!res?.ok || !res.data) {
        testOutputHtml = `<p class="geapa-detail-note" role="alert">${esc(res?.message || 'Máscara inválida.')}</p>`;
      } else {
        const d = res.data as Record<string, unknown>;
        const a = (d.analysis && typeof d.analysis === 'object' ? d.analysis : {}) as Record<string, unknown>;
        const overlap = (d.overlapError && typeof d.overlapError === 'object' ? d.overlapError : null) as Record<string, unknown> | null;
        testOutputHtml = callout({
          tone: d.valid !== false && !overlap ? 'completed' : 'pending',
          title: `Análise da máscara ${String(a.mask || testMask)}`,
          message: d.valid === false
            ? String(d.errorMessage || d.errorCode || 'Máscara inválida.')
            : `Comprimento ${String(a.length ?? 0)} · Fixos ${String(a.fixedCount ?? 0)} · Variáveis ${String(a.variableCount ?? 0)}${overlap?.message ? ' · Conflito: ' + String(overlap.message) : ''}`
        });
      }
      render();
    });

    container.querySelector('[data-cc-inst-new]')?.addEventListener('click', () => {
      editingInstId = '__NEW__';
      pendingPreview = null;
      statusText = '';
      render();
    });
    container.querySelector('[data-cc-inst-cancel]')?.addEventListener('click', () => {
      editingInstId = null;
      render();
    });
    container.querySelectorAll<HTMLElement>('[data-cc-inst-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingInstId = btn.dataset.ccInstEdit || null;
        pendingPreview = null;
        statusText = '';
        render();
      });
    });
    const instForm = container.querySelector('[data-cc-inst-form]') as HTMLFormElement | null;
    instForm?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!view) return;
      const fd = new FormData(instForm);
      const basis = cleanStr(fd.get('instBasis'));
      if (basis.length < 10) return;
      await runPreview({
        action: 'INSTITUTION_UPSERT',
        expectedIndexRevision: view.indexRevision ?? 0,
        basis,
        institution: {
          id: cleanStr(fd.get('instId')),
          name: cleanStr(fd.get('instName')),
          academicIdDenomination: cleanStr(fd.get('instDenom')) || null,
          academicIdAcronym: cleanStr(fd.get('instAcronym')) || null,
          active: true
        }
      });
    });

    const form = container.querySelector('[data-cc-form]') as HTMLFormElement | null;
    form?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!view) return;
      const fd = new FormData(form);
      const id = cleanStr(fd.get('id'));
      const existing = editingId && editingId !== '__NEW__' ? (view.courses.find((c) => c.id === editingId) || null) : null;
      const existingRest = existing && existing.patterns.length > 1
        ? existing.patterns.slice(1).map(stripPatternForMutation)
        : [];
      const firstBase = existing?.patterns?.[0] ? stripPatternForMutation(existing.patterns[0]) : {};
      const firstPattern: CoursePatternInput = {
        ...firstBase,
        ...(existing?.patterns?.[0]?.id ? { id: existing.patterns[0].id } : {}),
        mask: cleanStr(fd.get('primaryMask')).toUpperCase(),
        institution: cleanStr(fd.get('institution')),
        campus: cleanStr(fd.get('campus')),
        active: existing?.patterns?.[0] ? existing.patterns[0].active !== false : true
      };
      const input = buildCourseUpsertInput(view.policyRevision, existing, {
        id,
        name: cleanStr(fd.get('name')),
        shortName: cleanStr(fd.get('shortName')),
        institution: cleanStr(fd.get('institution')),
        institutionId: cleanStr(fd.get('institutionId')) || null,
        academicIdDenomination: cleanStr(fd.get('academicIdDenomination')) || null,
        academicIdAcronym: cleanStr(fd.get('academicIdAcronym')) || null,
        campus: cleanStr(fd.get('campus')),
        academicUnit: cleanStr(fd.get('academicUnit')),
        level: cleanStr(fd.get('level')) || 'GRADUACAO',
        patterns: [firstPattern, ...existingRest],
        active: existing ? existing.active : true,
        eligibleForIngress: Boolean(form.elements.namedItem('eligibleForIngress') && (form.elements.namedItem('eligibleForIngress') as HTMLInputElement).checked),
        isPrimaryAffiliation: Boolean(form.elements.namedItem('isPrimaryAffiliation') && (form.elements.namedItem('isPrimaryAffiliation') as HTMLInputElement).checked),
        supportsDocumentaryIdentification: Boolean(form.elements.namedItem('supportsDocumentaryIdentification') && (form.elements.namedItem('supportsDocumentaryIdentification') as HTMLInputElement).checked),
        applicableFrom: existing?.applicableFrom || null,
        applicableTo: existing?.applicableTo || null,
        notes: cleanStr(fd.get('notes')),
        basis: cleanStr(fd.get('basis'))
      });
      await runPreview(input);
    });

    container.querySelectorAll<HTMLElement>('[data-cc-toggle-elig]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!view) return;
        const c = view.courses.find((x) => x.id === btn.dataset.ccToggleElig);
        if (!c) return;
        const basis = typeof window !== 'undefined' && typeof window.prompt === 'function'
          ? cleanStr(window.prompt('Informe o fundamento administrativo (mín. 10 caracteres):', c.normativeBasis || 'Atualização cadastral administrativa'))
          : 'Atualização cadastral administrativa';
        if (basis.length < 10) return;
        await runPreview({
          action: 'COURSE_SET_ELIGIBILITY',
          courseId: c.id,
          expectedCourseRevision: c.revision,
          expectedPolicyRevision: view.policyRevision,
          eligibleForIngress: !c.eligibleForIngress,
          basis
        });
      });
    });

    container.querySelectorAll<HTMLElement>('[data-cc-primary]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!view) return;
        const c = view.courses.find((x) => x.id === btn.dataset.ccPrimary);
        if (!c) return;
        const basis = typeof window !== 'undefined' && typeof window.prompt === 'function'
          ? cleanStr(window.prompt('Informe o fundamento para definir como curso principal (mín. 10 caracteres):', 'Definição do curso principal institucional'))
          : 'Definição do curso principal institucional';
        if (basis.length < 10) return;
        await runPreview({
          action: 'COURSE_SET_PRIMARY',
          courseId: c.id,
          expectedCourseRevision: c.revision,
          expectedPolicyRevision: view.policyRevision,
          basis
        });
      });
    });

    container.querySelectorAll<HTMLElement>('[data-cc-deactivate]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!view) return;
        const c = view.courses.find((x) => x.id === btn.dataset.ccDeactivate);
        if (!c) return;
        const basis = typeof window !== 'undefined' && typeof window.prompt === 'function'
          ? cleanStr(window.prompt('Informe o fundamento para desativar este curso (mín. 10 caracteres):', 'Desativação administrativa de curso no catálogo'))
          : 'Desativação administrativa de curso no catálogo';
        if (basis.length < 10) return;
        await runPreview({
          action: 'COURSE_DEACTIVATE',
          courseId: c.id,
          expectedCourseRevision: c.revision,
          expectedPolicyRevision: view.policyRevision,
          basis
        });
      });
    });

    container.querySelector('[data-cc-recover]')?.addEventListener('click', () => {
      void recoverPending(false);
    });

    container.querySelector('[data-cc-cancel-preview]')?.addEventListener('click', () => {
      pendingPreview = null;
      render();
    });

    container.querySelector('[data-cc-execute]')?.addEventListener('click', async () => {
      if (!pendingPreview) return;
      if (readJournal() || pendingRecovery) {
        await recoverPending(false);
        return;
      }
      const req = pendingPreview.request;
      const opId = cleanStr(req.operationId);
      const dig = cleanStr(req.digest);
      const entry: PendingCatalogJournal = {
        operationId: opId,
        digest: dig,
        action: cleanStr(pendingPreview.preview.action),
        targetId: cleanStr(pendingPreview.preview.targetId),
        savedAt: Date.now()
      };
      if (!writeJournal(entry)) {
        statusTone = 'unavailable';
        statusText = 'Não foi possível registrar a operação no armazenamento local antes do envio. Nenhuma alteração foi enviada.';
        render();
        return;
      }
      pendingRecovery = entry;
      let res: { ok: boolean; data?: unknown; message?: string } | null = null;
      try {
        res = await apiPost('/admin/ingressos-membros/cursos/salvar', {
          payload: JSON.stringify({ phase: 'execute', payload: req })
        });
      } catch {
        res = null;
      }
      if (!res?.ok || !res.data) {
        const rec = await recoverPending(false);
        if (rec === 'NOT_ADMITTED') {
          statusTone = 'unavailable';
          statusText = res?.message || 'Não foi possível confirmar a alteração no catálogo.';
          render();
        }
        return;
      }
      clearJournal();
      pendingPreview = null;
      editingId = null;
      editingInstId = null;
      statusTone = 'completed';
      statusText = 'Catálogo acadêmico atualizado com sucesso.';
      onMutated?.();
      await load(true);
    });
  }

  async function runPreview(input: Record<string, unknown>): Promise<void> {
    if (readJournal() || pendingRecovery) {
      await recoverPending(false);
      return;
    }
    const operationId = crypto.randomUUID().replaceAll('-', '');
    const res = await apiPost('/admin/ingressos-membros/cursos/salvar', {
      payload: JSON.stringify({ phase: 'preview', payload: { operationId, input } })
    });
    if (!res?.ok || !res.data) {
      statusTone = 'unavailable';
      statusText = res?.message || 'Não foi possível validar a alteração proposta.';
      render();
      return;
    }
    const envelope = res.data as { preview: Record<string, unknown>; request: Record<string, unknown> };
    pendingPreview = {
      input,
      request: envelope.request,
      preview: envelope.preview
    };
    statusTone = 'info';
    statusText = '';
    render();
  }

  const stopWatch = watchManifestationRestoration({
    container,
    isCurrent: () => !destroyed && container.isConnected,
    onRestore: () => void load(true)
  });

  void load();

  return {
    reload: () => load(false),
    destroy(): void {
      destroyed = true;
      stopWatch();
      container.innerHTML = '';
    }
  };
}

if (typeof window !== 'undefined') {
  (window as unknown as { PortalCourseCatalog?: unknown }).PortalCourseCatalog = Object.freeze({
    mountCourseCatalog,
    buildCourseUpsertInput
  });
}
