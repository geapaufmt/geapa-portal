/** Fachada compartilhada do Design System V2. Preserva contratos e window.PortalDesign. */
export { icon, iconButton, type IconName } from './ds-icons.mjs';
export {
  formatInstitutionalCode,
  parseNameTokens,
  composeFullName,
  everydayName,
  greetingName,
  shortName,
  disambiguateShortNames,
  adminOptionLabel,
  disambiguateAdminOptions,
  type NameItem
} from './ds-names.mjs';
export { stateLabel, statusBadge, statusToneFor, formatCivilDatePt, formatInstitutionalTimestamp, formatDatePtBr, formatDateTimePtBr, type StatusTone } from './ds-status.mjs';
export {
  academicSemesterLabel,
  esc,
  type Sort,
  ordered,
  pageOf,
  activeFilters,
  header,
  sortField,
  filters,
  summary,
  pagination,
  cursorPagination,
  createCursorPaginationState,
  type CursorPaginationOptions,
  type CursorPaginationEnvelope,
  type CursorPaginationState,
  badge,
  fact,
  type RecordCard,
  card,
  detailFacts,
  detailSection,
  actionDisclosure,
  metrics,
  textMatches,
  collectionSearch,
  mountCollectionSearch,
  detailHeader,
  callout,
  emptyState,
  skeleton,
  receiptBox,
  timelineList,
  dataTable,
  techDetails,
  patternList,
  patternDetail,
  patternForm,
  patternDashboard,
  patternLibrary,
  patternSettings,
  patternEditorial
} from './ds-primitives.mjs';
export {
  confirmAdministrative,
  closeDetailDialog,
  openDetailDialog,
  suspendProtectedDialogs,
  installDialogRuntime as install,
  type PriorityNoticeAction,
  type PriorityNoticeDialogOptions,
  hasOpenDialog,
  renderPriorityNoticeDialog,
  openPriorityNoticeDialog
} from './ds-dialogs.mjs';

import { icon, iconButton } from './ds-icons.mjs';
import {
  formatInstitutionalCode,
  parseNameTokens,
  composeFullName,
  everydayName,
  greetingName,
  shortName,
  disambiguateShortNames,
  adminOptionLabel,
  disambiguateAdminOptions
} from './ds-names.mjs';
import { stateLabel, statusBadge, statusToneFor, formatCivilDatePt, formatInstitutionalTimestamp, formatDatePtBr, formatDateTimePtBr } from './ds-status.mjs';
import {
  academicSemesterLabel,
  esc,
  ordered,
  pageOf,
  activeFilters,
  header,
  sortField,
  filters,
  summary,
  pagination,
  cursorPagination,
  createCursorPaginationState,
  badge,
  fact,
  card,
  detailFacts,
  detailSection,
  actionDisclosure,
  metrics,
  textMatches,
  collectionSearch,
  mountCollectionSearch,
  detailHeader,
  callout,
  emptyState,
  skeleton,
  receiptBox,
  timelineList,
  dataTable,
  techDetails,
  patternList,
  patternDetail,
  patternForm,
  patternDashboard,
  patternLibrary,
  patternSettings,
  patternEditorial
} from './ds-primitives.mjs';
import {
  confirmAdministrative,
  closeDetailDialog,
  openDetailDialog,
  hasOpenDialog,
  renderPriorityNoticeDialog,
  openPriorityNoticeDialog,
  installDialogRuntime
} from './ds-dialogs.mjs';

export const PROTECTED_CONTEXT_DIALOGS =
  '[data-minutes-dialog],[data-institutional-dialog],[data-governance-dialog],[data-norm-dialog],[data-members-dialog]';

declare global {
  interface Window {
    PortalDesign: {
      confirmAdministrative: typeof confirmAdministrative;
      academicSemesterLabel: typeof academicSemesterLabel;
      header: typeof header;
      filters: typeof filters;
      sortField: typeof sortField;
      summary: typeof summary;
      pagination: typeof pagination;
      cursorPagination: typeof cursorPagination;
      createCursorPaginationState: typeof createCursorPaginationState;
      ordered: typeof ordered;
      pageOf: typeof pageOf;
      badge: typeof badge;
      fact: typeof fact;
      card: typeof card;
      activeFilters: typeof activeFilters;
      actionDisclosure: typeof actionDisclosure;
      metrics: typeof metrics;
      collectionSearch: typeof collectionSearch;
      mountCollectionSearch: typeof mountCollectionSearch;
      detailFacts: typeof detailFacts;
      detailSection: typeof detailSection;
      detailHeader: typeof detailHeader;
      openDetailDialog: typeof openDetailDialog;
      closeDetailDialog: typeof closeDetailDialog;
      hasOpenDialog: typeof hasOpenDialog;
      renderPriorityNoticeDialog: typeof renderPriorityNoticeDialog;
      openPriorityNoticeDialog: typeof openPriorityNoticeDialog;
      icon: typeof icon;
      iconButton: typeof iconButton;
      formatInstitutionalCode: typeof formatInstitutionalCode;
      parseNameTokens: typeof parseNameTokens;
      composeFullName: typeof composeFullName;
      everydayName: typeof everydayName;
      greetingName: typeof greetingName;
      shortName: typeof shortName;
      disambiguateShortNames: typeof disambiguateShortNames;
      adminOptionLabel: typeof adminOptionLabel;
      disambiguateAdminOptions: typeof disambiguateAdminOptions;
      stateLabel: typeof stateLabel;
      statusBadge: typeof statusBadge;
      statusToneFor: typeof statusToneFor;
      formatCivilDatePt: typeof formatCivilDatePt;
      formatInstitutionalTimestamp: typeof formatInstitutionalTimestamp;
      formatDatePtBr: typeof formatDatePtBr;
      formatDateTimePtBr: typeof formatDateTimePtBr;
      callout: typeof callout;
      emptyState: typeof emptyState;
      skeleton: typeof skeleton;
      receiptBox: typeof receiptBox;
      timelineList: typeof timelineList;
      dataTable: typeof dataTable;
      techDetails: typeof techDetails;
      patternList: typeof patternList;
      patternDetail: typeof patternDetail;
      patternForm: typeof patternForm;
      patternDashboard: typeof patternDashboard;
      patternLibrary: typeof patternLibrary;
      patternSettings: typeof patternSettings;
      patternEditorial: typeof patternEditorial;
    };
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  installDialogRuntime();
  window.PortalDesign = Object.freeze({
    confirmAdministrative,
    academicSemesterLabel,
    header,
    filters,
    sortField,
    summary,
    pagination,
    cursorPagination,
    createCursorPaginationState,
    ordered,
    pageOf,
    badge,
    fact,
    card,
    activeFilters,
    actionDisclosure,
    metrics,
    collectionSearch,
    mountCollectionSearch,
    detailFacts,
    detailSection,
    detailHeader,
    openDetailDialog,
    closeDetailDialog,
    hasOpenDialog,
    renderPriorityNoticeDialog,
    openPriorityNoticeDialog,
    icon,
    iconButton,
    formatInstitutionalCode,
    parseNameTokens,
    composeFullName,
    everydayName,
    greetingName,
    shortName,
    disambiguateShortNames,
    adminOptionLabel,
    disambiguateAdminOptions,
    stateLabel,
    statusBadge,
    statusToneFor,
    formatCivilDatePt,
    formatInstitutionalTimestamp,
    formatDatePtBr,
    formatDateTimePtBr,
    callout,
    emptyState,
    skeleton,
    receiptBox,
    timelineList,
    dataTable,
    techDetails,
    patternList,
    patternDetail,
    patternForm,
    patternDashboard,
    patternLibrary,
    patternSettings,
    patternEditorial
  });
}
