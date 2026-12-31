import {queueProcedureContext,computeAdvisorSuggestedEndDate,renderRegularEnrollmentStatus,eligiblePeopleFor,type ProcedureContext,type ProcedureCatalog,type AttributionOption} from './board-procedures.mjs';
import {boardHistoryCards,boardHistoryDetail,type BoardHistory,type BoardTransitionInfo,type HistoryFilter} from './board-history.mjs';
import {esc,header,badge,statusBadge,statusToneFor,formatDateTimePtBr,detailFacts,detailSection,openDetailDialog,closeDetailDialog} from './design-system.mjs';
import {type Tenure,type TenureDuration,type TenureEndKind,type TenureTransitionMarker,formatTenureDuration,resolveTenureTemporalState,renderTransitionNote} from './institutional-tenure.mjs';
import {restricted} from './admin-navigation.mjs';
import {isManifestationBlockedResult,renderManifestationRestrictionNotice,watchManifestationRestoration} from './document-manifestations-dialog.mjs';
import {resolvePermissionsClientFromHost,CAPABILITY_LABELS} from './permissions-client.mjs';
import {queueAccessCatalogFocus} from './access-catalog.mjs';
const EXPLICIT_RESOURCE_CAPS=new Set(['INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED','PUBLIC_CONTENT_DRAFT_EDIT','ACTIVITY_EXTENSAO_LOGISTICS','ACTIVITY_ATTENDANCE_ORDINARY_CALL','COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED']);
const ADVISOR_ROLE_LABELS:Record<string,string>={ADMINISTRACAO:'Assessor Administrativo',COMUNICACAO:'Assessor de Comunicação',RECURSOS_HUMANOS:'Assessor de Recursos Humanos',FINANCAS:'Assessor Financeiro',EXTENSAO:'Assessor de Extensão',PRESIDENCIA:'Assessor da Presidência'};
const ATTR_LABELS_FALLBACK:Record<string,string>={ADM_MINUTES_DRAFT:'Apoio à redação de minutas de atas',ADM_DOCUMENTS:'Organização de documentos institucionais',ADM_NORMS:'Apoio à instrução de normas e versões',ADM_RECORDS:'Apoio aos registros administrativos',ADM_PROCESSES:'Acompanhamento de processos administrativos',ADM_PORTAL_MAINT:'Apoio à manutenção operacional do Portal',COM_PUBLIC_DRAFT:'Elaboração de rascunhos da área pública',COM_SOCIAL_MEDIA:'Apoio à divulgação e identidade visual',COM_NEWS_PREP:'Preparação de comunicados e notícias'};
function advisorRoleText(a:{scopeKey:string;roleLabel?:string}):string{return a.roleLabel||ADVISOR_ROLE_LABELS[a.scopeKey]||'Assessor';}
function advisorAttrText(a:{attributions:string[];attributionLabels?:string[];attributionsSpecified?:boolean}):string{
 if(Array.isArray(a.attributionLabels)&&a.attributionLabels.length)return a.attributionLabels.join(', ');
 if(Array.isArray(a.attributions)&&a.attributions.length)return a.attributions.map(id=>ATTR_LABELS_FALLBACK[id]||id).join(', ');
 return 'Atribuições ainda não especificadas';
}
function advisorGrantCountText(a:Advisor):string{
 const s=a.grantSummary;
 if(s?.status==='RESTRICTED')return 'Restrito';
 if(s?.status==='UNAVAILABLE')return 'Indisponível';
 if(s?.status==='OK'&&typeof s.effectiveAuthorized==='number'){
  const parts:string[]=[`${s.effectiveAuthorized} autorizada(s)`];
  if(s.suspended)parts.push(`${s.suspended} suspensa(s)`);
  if(s.expired)parts.push(`${s.expired} expirada(s)`);
  if(s.revoked)parts.push(`${s.revoked} revogada(s)`);
  if(typeof s.totalRegistered==='number'&&s.totalRegistered>s.effectiveAuthorized)parts.push(`${s.totalRegistered} registrada(s)`);
  return parts.join(' · ');
 }
 if(typeof a.activeGrantsCount==='number')return String(a.activeGrantsCount);
 return 'Indisponível';
}
type Permission={label:string;module:string;action:string;status:'CONDITIONAL'|'NOT_ENABLED';reason:string;limits:{cycleIds:string[];nominalResources:boolean;nominalPersons:boolean;policyValidUntil:string|null}};
type CalendarSpan={months:number;residualDays:number};
type ProcedureBalance={state:string;unit?:'MONTHS'|'SEMESTERS';reason?:string;asOf?:string;remainingAccrued?:number;remainingAfterDocumentedTerms?:number;ordinaryRemaining?:CalendarSpan;extraordinaryRemaining?:CalendarSpan;remainingOrdinaryAccrued?:CalendarSpan;remainingExtraordinaryAccrued?:CalendarSpan;transitionalDays?:number;historical?:{months:number;residualDays:number;totalDays:number};accrued?:{months:number;residualDays:number;totalDays:number};committed?:{months:number;residualDays:number;totalDays:number};notice?:string};
type ProcedureSummary={balance:ProcedureBalance;pending:{id:string;title:string;state:string;effect:string;at:number}[];latest:{id:string;title:string;state:string;effect:string;at:number}|null};
type AdvisorGrant={id:string;capabilities:string[];expiresAt:number;targets?:{allowedResources?:string[]} | null};
export type CoordGrantSnapshot={id?:string;capabilities:string[];expiresAt?:number;effectiveAuthorized?:boolean;effectiveExpiresAt?:number|null;active?:boolean;suspended?:boolean;revokedAt?:number|null;granteeFunctionId?:string|null;grantKind?:string;grantScopeMode?:string;scopeKeys?:string[]};
export const COORD_JOURNAL_TTL_MS=24*60*60*1000;
const COORD_JOURNAL_LEGACY_PREFIX='geapa.coord.replace.v1:';
const COORD_JOURNAL_PREFIX='geapa.coord.replace.v2:';
/** Minimized non-PII record persisted in localStorage (zero free-text reasons or PES_/LNK_ IDs). */
export type PersistedCoordJournal={
 schemaVersion:'geapa-coord-replace-v2';
 mode:'ADVISOR_REPLACE'|'DIRECTOR_REPLACE';
 boardId:string;
 actorDigest:string;
 targetDigest:string;
 outFunctionId:string;
 outEndDate:string;
 outReasonCode?:string;
 existingExitId?:string;
 roleId?:string;
 respFunctionId?:string;
 scopeKey?:string;
 inStartDate:string;
 inEndDate:string;
 inAttributions:string[];
 requestedCaps:string[];
 pendingCaps:string[];
 step1RecordId:string;
 step1Enacted:boolean;
 step2RecordId:string;
 step2Enacted:boolean;
 step2FunctionId:string;
 savedAt:number;
 expiresAt:number;
};
/** Runtime-only fields kept exclusively in JS memory (never serialized to localStorage). */
type VolatileCoordFields={
 callerPersonId?:string;
 outPersonId?:string;
 inPersonId?:string;
 inLinkId?:string;
 outReason?:string;
 outReasonNote?:string;
 interventionReason?:string;
};
export type CoordReplacementJournal={
 schemaVersion:'geapa-coord-replace-v2';
 mode:'ADVISOR_REPLACE'|'DIRECTOR_REPLACE';
 callerPersonId:string;
 boardId:string;
 actorDigest?:string;
 targetDigest?:string;
 outPersonId:string;
 outFunctionId:string;
 outEndDate:string;
 outReason:string;
 outReasonNote?:string;
 outReasonCode?:string;
 interventionReason?:string;
 existingExitId?:string;
 roleId?:string;
 respFunctionId?:string;
 scopeKey?:string;
 inPersonId:string;
 inLinkId:string;
 inStartDate:string;
 inEndDate:string;
 inAttributions?:string[];
 requestedCaps?:string[];
 step1RecordId:string;
 step1Enacted:boolean;
 step2RecordId:string;
 step2Enacted:boolean;
 step2FunctionId:string;
 pendingCaps:string[];
 savedAt:number;
 expiresAt?:number;
};
const volatileCoordMemory=new Map<string,VolatileCoordFields>();
/** Synchronous non-reversible 128-bit fingerprint (dual 64-bit FNV-1a) for opaque storage keys/matching. */
export function coordOpaqueDigest(parts:readonly string[]):string{
 const input=parts.join('\u001f');
 let h1=0xcbf29ce484222325n,h2=0x84222325cbf29ce4n;
 const p=0x100000001b3n,m=0xffffffffffffffffn;
 for(let i=0;i<input.length;i++){
  const ch=BigInt(input.charCodeAt(i));
  h1=((h1^ch)*p)&m;
  h2=((h2^(ch+BigInt(i+17)))*p)&m;
 }
 return h1.toString(16).padStart(16,'0')+h2.toString(16).padStart(16,'0');
}
export function coordActorDigest(boardId:string,callerPersonId:string):string{
 return coordOpaqueDigest(['actor',boardId,callerPersonId]);
}
export function coordTargetDigest(input:{mode:'ADVISOR_REPLACE'|'DIRECTOR_REPLACE';boardId:string;outFunctionId:string;outEndDate:string;roleId?:string;respFunctionId?:string;inPersonId:string;inLinkId:string;inStartDate:string;inEndDate:string;inAttributions?:readonly string[]}):string{
 return coordOpaqueDigest([
  'target',input.mode,input.boardId,input.outFunctionId,input.outEndDate,
  input.mode==='DIRECTOR_REPLACE'?(input.roleId||''):(input.respFunctionId||''),
  input.inPersonId,input.inLinkId,input.inStartDate,input.inEndDate,
  ...(input.inAttributions||[]).slice().sort()
 ]);
}
const ISO_DATE=/^\d{4}-\d{2}-\d{2}$/;
export function nextIsoDay(iso:string):string{
 if(!ISO_DATE.test(iso))return '';
 const [y,m,d]=iso.split('-').map(Number);
 const dt=new Date(Date.UTC(y!,m!-1,d!+1));
 if(Number.isNaN(dt.getTime()))return '';
 return dt.toISOString().slice(0,10);
}
export function validateDirectorReplaceDates(input:{outEndDate:string;inStartDate:string;inEndDate:string;boardEnd?:string|null;existingExit?:boolean}):{ok:boolean;code?:string;message?:string;suggestedStartDate:string}{
 const suggestedStartDate=nextIsoDay(input.outEndDate);
 if(!ISO_DATE.test(input.outEndDate)||!suggestedStartDate)return {ok:false,code:'COMMAND_PAYLOAD_INVALID',message:'Informe uma data válida para o encerramento do ocupante atual.',suggestedStartDate:''};
 if(!ISO_DATE.test(input.inStartDate)||!ISO_DATE.test(input.inEndDate))return {ok:false,code:'COMMAND_PAYLOAD_INVALID',message:'Informe datas válidas para o início e término previsto do sucessor.',suggestedStartDate};
 if(input.inStartDate<=input.outEndDate){
  return {
   ok:false,
   code:'FUNCTION_EXCLUSIVITY_CONFLICT',
   message:`As datas civis em cargos diretivos são inclusivas: como ${input.existingExit?'a renúncia já registrada encerra':'o encerramento ocorre'} em ${date(input.outEndDate)}, o sucessor só pode iniciar a partir de ${date(suggestedStartDate)}.`,
   suggestedStartDate
  };
 }
 if(input.inEndDate<input.inStartDate)return {ok:false,code:'INVALID_TERM',message:'O término previsto do sucessor não pode ser anterior à data de início.',suggestedStartDate};
 if(input.boardEnd&&ISO_DATE.test(input.boardEnd)&&input.inStartDate>input.boardEnd)return {ok:false,code:'TERM_OUTSIDE_BOARD',message:`A data de encerramento não deixa dia restante nesta gestão (término em ${date(input.boardEnd)}) para iniciar o sucessor.`,suggestedStartDate};
 if(input.boardEnd&&ISO_DATE.test(input.boardEnd)&&input.inEndDate>input.boardEnd)return {ok:false,code:'TERM_OUTSIDE_BOARD',message:`O término previsto do sucessor excede o fim da gestão (${date(input.boardEnd)}).`,suggestedStartDate};
 return {ok:true,suggestedStartDate};
}
export function coordJournalKey(boardId:string,callerPersonId:string):string{
 return `${COORD_JOURNAL_PREFIX}${boardId}:${coordActorDigest(boardId,callerPersonId)}`;
}
type MinimalStorage=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
type EnumerableStorage=MinimalStorage&{length:number;key:(index:number)=>string|null};
function coordStorage(root:{localStorage?:Storage}=globalThis):MinimalStorage{
 const unavailable=():never=>{
  throw Object.assign(Error('Armazenamento indisponível. Abra o Portal em um navegador com armazenamento permitido antes de enviar alterações.'),{code:'COMMAND_RECONCILIATION_REQUIRED'});
 };
 return {
  getItem(k:string){try{return root.localStorage?root.localStorage.getItem(k):null;}catch{return unavailable();}},
  setItem(k:string,v:string){try{if(!root.localStorage)unavailable();root.localStorage!.setItem(k,v);}catch{unavailable();}},
  removeItem(k:string){try{root.localStorage?.removeItem(k);}catch{unavailable();}}
 };
}
export function clearVolatileCoordMemory():void{volatileCoordMemory.clear();}
export function purgeCoordJournals(now=Date.now(),storage?:EnumerableStorage):number{
 let removed=0;
 try{
  const ls=storage||globalThis.localStorage;
  if(!ls)return 0;
  const toDelete:string[]=[];
  for(let i=0;i<ls.length;i++){
   const k=ls.key(i);
   if(!k)continue;
   if(k.startsWith(COORD_JOURNAL_LEGACY_PREFIX)){toDelete.push(k);continue;}
   if(!k.startsWith(COORD_JOURNAL_PREFIX))continue;
   try{
    const raw=ls.getItem(k);
    const parsed=raw?JSON.parse(raw) as Partial<PersistedCoordJournal>:null;
    if(!parsed||parsed.schemaVersion!=='geapa-coord-replace-v2'||!Number.isFinite(parsed.expiresAt)||Number(parsed.expiresAt)<=now){
     toDelete.push(k);
    }
   }catch{toDelete.push(k);}
  }
  for(const k of toDelete){ls.removeItem(k);removed++;}
 }catch{}
 return removed;
}
function toPersistedCoordJournal(j:CoordReplacementJournal,now=Date.now()):PersistedCoordJournal{
 const actorDigest=j.actorDigest||(j.callerPersonId?coordActorDigest(j.boardId,j.callerPersonId):'');
 const targetDigest=j.targetDigest||coordTargetDigest({
  mode:j.mode,boardId:j.boardId,outFunctionId:j.outFunctionId,outEndDate:j.outEndDate,
  ...(j.roleId?{roleId:j.roleId}:{}),...(j.respFunctionId?{respFunctionId:j.respFunctionId}:{}),
  inPersonId:j.inPersonId,inLinkId:j.inLinkId,inStartDate:j.inStartDate,inEndDate:j.inEndDate,
  inAttributions:j.inAttributions||[]
 });
 return {
  schemaVersion:'geapa-coord-replace-v2',
  mode:j.mode,
  boardId:j.boardId,
  actorDigest,
  targetDigest,
  outFunctionId:j.outFunctionId,
  outEndDate:j.outEndDate,
  ...(j.outReasonCode?{outReasonCode:j.outReasonCode}:{}),
  ...(j.existingExitId?{existingExitId:j.existingExitId}:{}),
  ...(j.roleId?{roleId:j.roleId}:{}),
  ...(j.respFunctionId?{respFunctionId:j.respFunctionId}:{}),
  ...(j.scopeKey?{scopeKey:j.scopeKey}:{}),
  inStartDate:j.inStartDate,
  inEndDate:j.inEndDate,
  inAttributions:Array.isArray(j.inAttributions)?j.inAttributions.filter(x=>typeof x==='string'):[],
  requestedCaps:Array.isArray(j.requestedCaps)?j.requestedCaps.filter(x=>typeof x==='string'):[],
  pendingCaps:Array.isArray(j.pendingCaps)?j.pendingCaps.filter(x=>typeof x==='string'):[],
  step1RecordId:typeof j.step1RecordId==='string'?j.step1RecordId:'',
  step1Enacted:Boolean(j.step1Enacted),
  step2RecordId:typeof j.step2RecordId==='string'?j.step2RecordId:'',
  step2Enacted:Boolean(j.step2Enacted),
  step2FunctionId:typeof j.step2FunctionId==='string'?j.step2FunctionId:'',
  savedAt:now,
  expiresAt:now+COORD_JOURNAL_TTL_MS
 };
}
export function readCoordJournal(boardId:string,callerPersonId:string,storage?:Pick<Storage,'getItem'|'removeItem'>,now=Date.now()):CoordReplacementJournal|null{
 if(!boardId||!callerPersonId)return null;
 try{
  const s=storage||coordStorage();
  const key=coordJournalKey(boardId,callerPersonId);
  const raw=s.getItem(key);
  if(!raw)return null;
  const parsed=JSON.parse(raw) as Partial<PersistedCoordJournal>;
  const expectedActor=coordActorDigest(boardId,callerPersonId);
  if(
   parsed?.schemaVersion!=='geapa-coord-replace-v2'||
   parsed.boardId!==boardId||
   parsed.actorDigest!==expectedActor||
   !['ADVISOR_REPLACE','DIRECTOR_REPLACE'].includes(String(parsed.mode))||
   !Number.isFinite(parsed.expiresAt)||
   Number(parsed.expiresAt)<=now
  ){
   try{s.removeItem(key);}catch{}
   volatileCoordMemory.delete(key);
   return null;
  }
  const mem=volatileCoordMemory.get(key)||{};
  return {
   schemaVersion:'geapa-coord-replace-v2',
   mode:parsed.mode as 'ADVISOR_REPLACE'|'DIRECTOR_REPLACE',
   callerPersonId,
   boardId,
   actorDigest:expectedActor,
   targetDigest:typeof parsed.targetDigest==='string'?parsed.targetDigest:'',
   outPersonId:mem.outPersonId||'',
   outFunctionId:typeof parsed.outFunctionId==='string'?parsed.outFunctionId:'',
   outEndDate:typeof parsed.outEndDate==='string'?parsed.outEndDate:'',
   outReason:mem.outReason||'',
   ...(mem.outReasonNote?{outReasonNote:mem.outReasonNote}:{}),
   ...(typeof parsed.outReasonCode==='string'&&parsed.outReasonCode?{outReasonCode:parsed.outReasonCode}:{}),
   ...(mem.interventionReason?{interventionReason:mem.interventionReason}:{}),
   ...(typeof parsed.existingExitId==='string'&&parsed.existingExitId?{existingExitId:parsed.existingExitId}:{}),
   ...(typeof parsed.roleId==='string'&&parsed.roleId?{roleId:parsed.roleId}:{}),
   ...(typeof parsed.respFunctionId==='string'&&parsed.respFunctionId?{respFunctionId:parsed.respFunctionId}:{}),
   ...(typeof parsed.scopeKey==='string'&&parsed.scopeKey?{scopeKey:parsed.scopeKey}:{}),
   inPersonId:mem.inPersonId||'',
   inLinkId:mem.inLinkId||'',
   inStartDate:typeof parsed.inStartDate==='string'?parsed.inStartDate:'',
   inEndDate:typeof parsed.inEndDate==='string'?parsed.inEndDate:'',
   inAttributions:Array.isArray(parsed.inAttributions)?parsed.inAttributions.filter(x=>typeof x==='string'):[],
   requestedCaps:Array.isArray(parsed.requestedCaps)?parsed.requestedCaps.filter(x=>typeof x==='string'):[],
   pendingCaps:Array.isArray(parsed.pendingCaps)?parsed.pendingCaps.filter(x=>typeof x==='string'):[],
   step1RecordId:typeof parsed.step1RecordId==='string'?parsed.step1RecordId:'',
   step1Enacted:Boolean(parsed.step1Enacted),
   step2RecordId:typeof parsed.step2RecordId==='string'?parsed.step2RecordId:'',
   step2Enacted:Boolean(parsed.step2Enacted),
   step2FunctionId:typeof parsed.step2FunctionId==='string'?parsed.step2FunctionId:'',
   savedAt:typeof parsed.savedAt==='number'?parsed.savedAt:now,
   expiresAt:Number(parsed.expiresAt)
  };
 }catch{return null;}
}
export function saveCoordJournal(j:CoordReplacementJournal,storage?:Pick<Storage,'setItem'>,now=Date.now()):void{
 if(!j.boardId||!j.callerPersonId)return;
 const s=storage||coordStorage();
 const key=coordJournalKey(j.boardId,j.callerPersonId);
 const persisted=toPersistedCoordJournal(j,now);
 s.setItem(key,JSON.stringify(persisted));
 volatileCoordMemory.set(key,{
  callerPersonId:j.callerPersonId,
  ...(j.outPersonId?{outPersonId:j.outPersonId}:{}),
  ...(j.inPersonId?{inPersonId:j.inPersonId}:{}),
  ...(j.inLinkId?{inLinkId:j.inLinkId}:{}),
  ...(j.outReason?{outReason:j.outReason}:{}),
  ...(j.outReasonNote?{outReasonNote:j.outReasonNote}:{}),
  ...(j.interventionReason?{interventionReason:j.interventionReason}:{})
 });
}
export function clearCoordJournal(boardId:string,callerPersonId:string,storage?:Pick<Storage,'removeItem'>):void{
 if(!boardId||!callerPersonId)return;
 const key=coordJournalKey(boardId,callerPersonId);
 volatileCoordMemory.delete(key);
 try{const s=storage||coordStorage();s.removeItem(key);}catch{}
}
function hasAnyCoordJournalKeyForBoards(boardIds:Set<string>):boolean{
 try{
  const ls=globalThis.localStorage;
  if(!ls)return false;
  for(let i=0;i<ls.length;i++){
   const k=ls.key(i);
   if(!k||!k.startsWith(COORD_JOURNAL_PREFIX))continue;
   const rest=k.slice(COORD_JOURNAL_PREFIX.length);
   const sep=rest.indexOf(':');
   if(sep<=0)continue;
   const boardId=rest.slice(0,sep);
   if(boardIds.size===0||boardIds.has(boardId))return true;
  }
 }catch{}
 return false;
}
/** Recovers pending un-enacted board procedures directly from persisted Core state even when localStorage is wiped. */
export function discoverOrphanedInstitutionalProcedures(catalog:ProcedureCatalog,callerPersonId:string):{id:string;type:string;boardId:string;title:string}[]{
 if(!callerPersonId)return [];
 return (catalog.records||[])
  .filter(r=>r.kind==='BOARD_PROCEDURE'&&r.procedure&&r.procedure.state==='RECORDED'&&r.procedure.proposer===callerPersonId&&r.procedure.enactment?.state!=='ENACTED')
  .map(r=>({id:r.id,type:r.procedure!.type,boardId:r.procedure!.boardId,title:r.title||r.procedure!.title||r.procedure!.type}));
}
export function isSameCoordTarget(a:Pick<CoordReplacementJournal,'mode'|'outFunctionId'|'inPersonId'|'targetDigest'>,b:Pick<CoordReplacementJournal,'mode'|'outFunctionId'|'inPersonId'|'targetDigest'>):boolean{
 if(a.targetDigest&&b.targetDigest)return a.mode===b.mode&&a.targetDigest===b.targetDigest;
 return a.mode===b.mode&&a.outFunctionId===b.outFunctionId&&a.inPersonId===b.inPersonId;
}
export function coordPendingConflictMessage(existing:CoordReplacementJournal):string{
 const kind=existing.mode==='DIRECTOR_REPLACE'?'substituição de ocupante':'substituição de assessor';
 return `Já existe uma ${kind} pendente de retomada nesta gestão (${existing.step1RecordId||'etapa inicial em reconciliação'}). Retome ou descarte explicitamente o lembrete pendente em Vigências antes de iniciar outra substituição.`;
}
export function assertCoordExecutorIdentity(expectedCaller:string,liveCaller:string,expectedGeneration:number,liveGeneration:number):void{
 if(expectedGeneration!==liveGeneration){
  throw Object.assign(Error('A sessão foi alterada ou encerrada. Reconecte-se com o executor original para retomar esta substituição.'),{code:'IDENTITY_CHANGED'});
 }
 if(expectedCaller&&liveCaller&&liveCaller!==expectedCaller){
  throw Object.assign(Error('A conta autenticada mudou. Entre novamente com o executor original para retomar ou reconciliar esta substituição.'),{code:'IDENTITY_CHANGED'});
 }
}
export type CoordStage='STEP1_CREATE'|'STEP1_ENACT'|'STEP2_CREATE'|'STEP2_ENACT'|'GRANTS'|'AMBIGUOUS'|'DONE';
export function reconcileCoordReplacement(saved:CoordReplacementJournal,catalog:ProcedureCatalog,activeGrantsForInPerson?:CoordGrantSnapshot[],now=Date.now()):{journal:CoordReplacementJournal;stage:CoordStage;statusMessage:string;completedLabel:string}{
 const j:CoordReplacementJournal={
  ...saved,
  inAttributions:[...(saved.inAttributions||[])],
  requestedCaps:[...(saved.requestedCaps||[])],
  pendingCaps:[...(saved.pendingCaps||[])]
 };
 const isDir=j.mode==='DIRECTOR_REPLACE';
 const activeRecs=(catalog.records||[]).filter(r=>r.kind==='BOARD_PROCEDURE'&&r.procedure&&r.procedure.state!=='CANCELLED');
 const sameSorted=(a:unknown,b:string[]|undefined)=>{
  const xs=(Array.isArray(a)?a.filter((x):x is string=>typeof x==='string'):[]).slice().sort();
  const ys=(b||[]).slice().sort();
  return xs.length===ys.length&&xs.every((v,i)=>v===ys[i]);
 };
 const step1Matches=activeRecs.filter(r=>{
  const p=r.procedure!;
  if(p.boardId!==j.boardId||p.target.functionId!==j.outFunctionId)return false;
  if(j.outPersonId&&p.target.personId!==j.outPersonId)return false;
  if(isDir)return (p.type==='VOLUNTARY_EXIT'||p.type==='ADMINISTRATIVE_DISMISSAL')&&(!j.outEndDate||p.target.endDate===j.outEndDate);
  return p.type==='ADVISOR_END'&&(!j.outEndDate||p.target.endDate===j.outEndDate);
 });
 const step1Explicit=j.step1RecordId?activeRecs.find(r=>r.id===j.step1RecordId):(j.existingExitId?activeRecs.find(r=>r.id===j.existingExitId&&r.procedure?.type==='VOLUNTARY_EXIT'):undefined);
 if(!step1Explicit&&step1Matches.length>1){
  return {journal:j,stage:'AMBIGUOUS',statusMessage:'Foram encontrados múltiplos procedimentos de saída compatíveis. Nenhum novo envio foi feito; confira os registros em Governança antes de prosseguir.',completedLabel:''};
 }
 const step1Rec=step1Explicit||(step1Matches.length===1?step1Matches[0]:undefined);
 if(step1Rec){
  j.step1RecordId=step1Rec.id;
  j.step1Enacted=step1Rec.procedure?.enactment?.state==='ENACTED';
  if(!j.outPersonId&&typeof step1Rec.procedure?.target.personId==='string')j.outPersonId=step1Rec.procedure.target.personId;
 }
 const step2Matches=activeRecs.filter(r=>{
  const p=r.procedure!;
  if(p.boardId!==j.boardId||p.target.startDate!==j.inStartDate)return false;
  if(j.inEndDate&&p.target.endDate!==j.inEndDate)return false;
  if(isDir){
   if(p.type!=='DIRECTOR_APPOINTMENT'||(j.roleId&&p.target.roleId!==j.roleId))return false;
  }else{
   if(p.type!=='ADVISOR_APPOINTMENT'||(j.respFunctionId&&p.target.responsibleFunctionId!==j.respFunctionId)||!sameSorted(p.target.attributions,j.inAttributions))return false;
  }
  if(j.inPersonId){
   if(p.target.personId!==j.inPersonId)return false;
   if(j.inLinkId&&p.target.linkId!==j.inLinkId)return false;
   return true;
  }
  if(!j.targetDigest||typeof p.target.personId!=='string'||typeof p.target.linkId!=='string')return false;
  const candidateDigest=coordTargetDigest({
   mode:j.mode,boardId:j.boardId,outFunctionId:j.outFunctionId,outEndDate:j.outEndDate,
   ...(j.roleId?{roleId:j.roleId}:{}),...(j.respFunctionId?{respFunctionId:j.respFunctionId}:{}),
   inPersonId:p.target.personId,inLinkId:p.target.linkId,inStartDate:String(p.target.startDate||''),inEndDate:String(p.target.endDate||''),
   inAttributions:Array.isArray(p.target.attributions)?p.target.attributions.filter((x):x is string=>typeof x==='string'):[]
  });
  return candidateDigest===j.targetDigest;
 });
 const step2Explicit=j.step2RecordId?activeRecs.find(r=>r.id===j.step2RecordId):undefined;
 if(!step2Explicit&&step2Matches.length>1){
  return {journal:j,stage:'AMBIGUOUS',statusMessage:'Foram encontradas múltiplas nomeações compatíveis para o sucessor. Nenhum novo envio foi feito; confira os registros em Governança antes de prosseguir.',completedLabel:''};
 }
 const step2Rec=step2Explicit||(step2Matches.length===1?step2Matches[0]:undefined);
 if(step2Rec){
  j.step2RecordId=step2Rec.id;
  j.step2Enacted=step2Rec.procedure?.enactment?.state==='ENACTED';
  if(step2Rec.procedure?.enactment?.functionId)j.step2FunctionId=step2Rec.procedure.enactment.functionId;
  if(!j.inPersonId&&typeof step2Rec.procedure?.target.personId==='string')j.inPersonId=step2Rec.procedure.target.personId;
  if(!j.inLinkId&&typeof step2Rec.procedure?.target.linkId==='string')j.inLinkId=step2Rec.procedure.target.linkId;
 }
 if(!isDir&&j.step2Enacted&&j.requestedCaps?.length&&Array.isArray(activeGrantsForInPerson)){
  const already=new Set<string>();
  for(const g of activeGrantsForInPerson){
   if(g.active===false||g.suspended===true||g.revokedAt)continue;
   if(typeof g.effectiveAuthorized==='boolean'&&g.effectiveAuthorized!==true)continue;
   const effExp=typeof g.effectiveExpiresAt==='number'?g.effectiveExpiresAt:(typeof g.expiresAt==='number'?g.expiresAt:null);
   if(effExp!==null&&effExp<=now)continue;
   if(j.step2FunctionId&&g.granteeFunctionId!==j.step2FunctionId)continue;
   if(g.grantKind&&g.grantKind!=='ADVISOR_DELEGATION')continue;
   if(g.grantScopeMode&&g.grantScopeMode!=='AREA')continue;
   if(j.scopeKey&&Array.isArray(g.scopeKeys)&&!g.scopeKeys.includes(j.scopeKey))continue;
   for(const c of g.capabilities||[])already.add(c);
  }
  j.pendingCaps=(j.requestedCaps||j.pendingCaps).filter(c=>!already.has(c));
 }
 if(!j.step1RecordId)return {journal:j,stage:'STEP1_CREATE',statusMessage:'Nenhuma etapa foi registrada no Core até o momento.',completedLabel:isDir?'Retomar substituição de ocupante':'Retomar substituição de assessor'};
 if(!j.step1Enacted)return {journal:j,stage:'STEP1_ENACT',statusMessage:`Etapa 1 (${isDir?'saída':'encerramento'}) registrada (${j.step1RecordId}), aguardando efetivação.`,completedLabel:isDir?'Retomar efetivação da dispensa':'Retomar efetivação do encerramento'};
 if(!j.step2RecordId)return {journal:j,stage:'STEP2_CREATE',statusMessage:`Etapa 1 (${j.step1RecordId}) já concluída e preservada. Resta registrar a nomeação do sucessor.`,completedLabel:'Retomar nomeação do sucessor'};
 if(!j.step2Enacted)return {journal:j,stage:'STEP2_ENACT',statusMessage:`Etapa 1 concluída. Nomeação do sucessor já registrada (${j.step2RecordId}), aguardando efetivação.`,completedLabel:'Retomar efetivação do sucessor'};
 if(!isDir&&j.pendingCaps.length>0)return {journal:j,stage:'GRANTS',statusMessage:`Saída e nomeação concluídas. Resta conceder ${j.pendingCaps.length} delegação(ões) selecionada(s).`,completedLabel:'Retomar delegações pendentes'};
 return {journal:j,stage:'DONE',statusMessage:'Substituição coordenada integralmente concluída.',completedLabel:''};
}
export function renderCoordRecoveryBanner(journal:CoordReplacementJournal,statusMessage:string,retryLabel='Retomar substituição'):string{
 const kind=journal.mode==='DIRECTOR_REPLACE'?'Substituição de ocupante':'Substituição de assessor';
 return `<div class="geapa-preview-box geapa-coord-recovery-banner" role="status" aria-live="polite" data-coord-recovery-banner data-coord-board="${esc(journal.boardId)}"><strong>${esc(kind)} pendente de retomada</strong><p>${esc(statusMessage)}</p><div class="geapa-advisor-actions"><button type="button" class="primary-button compact-button" data-coord-resume>${esc(retryLabel||'Retomar substituição')}</button><button type="button" class="secondary-button compact-button" data-coord-dismiss>Descartar lembrete local</button></div></div>`;
}
type AdvisorGrantSummary={status:'OK'|'RESTRICTED'|'UNAVAILABLE';totalRegistered:number|null;effectiveAuthorized:number|null;suspended:number|null;expired:number|null;revoked:number|null};
type Advisor={functionId:string;personId:string;name:string;boardId:string;scopeKey:string;roleLabel?:string;responsibleFunctionId:string|null;responsiblePersonId:string|null;startDate:string;endDate:string;maxEndDate?:string|null;purpose:string;duties:string;attributions:string[];attributionLabels?:string[];attributionsSpecified?:boolean;isHistoricalRecord?:boolean;responsibilityStatus?:string;responsibilityReasonCode?:string|null;responsibilityGuidance?:string;activeGrantsCount:number|null;grantSummary?:AdvisorGrantSummary;activeGrants?:AdvisorGrant[];contextualActions:string[]};
type Office={procedureSummary?:ProcedureSummary|null;procedureActions?:(ProcedureContext&{label:string})[];personId:string;name:string;roleId?:string|null;roleKey:string;roleName?:string|null;scopeKey?:string|null;currentFunctionId?:string|null;boardId:string;startDate:string;endDate:string|null;endKind?:TenureEndKind;duration?:TenureDuration|null;transition?:TenureTransitionMarker|null;tenure?:Tenure;status?:string;advisoryAllowed?:boolean;freeDismissalAllowed?:boolean;duties:{source:string;summary:string;verified:boolean};permissions:Permission[]};
type BoardAction={id:string;label:string;enabled:boolean;reason:string;reasonCode:string|null;stage:'PROPOSAL'|'READ';condition:string;context?:ProcedureContext};
type BoardActions={schemaVersion:'board-action-catalog-v1';validUntil:number;items:BoardAction[]};
export type BoardCompetencies={schemaVersion:'board-competencies-v1';asOf:string;validUntil:number;items:Office[];advisors?:Advisor[];history?:BoardHistory|null;actionCatalog?:BoardActions;boardTransitions?:Record<string,BoardTransitionInfo>;notice:string};
/** Resolves an office's contextual action strictly by exact item identity (supports accumulated offices). */
export function findOfficeProcedureAction(items:Office[],dataset:{officeItemIdx?:string;officePerson?:string;officeBoard?:string;officeRole?:string;officeFn?:string;officeProcedure?:string}):{office:Office;action:ProcedureContext&{label:string}}|null{
 const rawIdx=dataset.officeItemIdx;
 const rawProc=dataset.officeProcedure;
 if(rawIdx===undefined||!/^\d+$/.test(rawIdx)||rawProc===undefined||!/^\d+$/.test(rawProc))return null;
 const office=items[Number(rawIdx)];
 if(!office)return null;
 if(dataset.officePerson!==undefined&&office.personId!==dataset.officePerson)return null;
 if(dataset.officeBoard!==undefined&&office.boardId!==dataset.officeBoard)return null;
 if(dataset.officeRole!==undefined&&String(office.roleId||office.roleKey||'')!==dataset.officeRole)return null;
 const action=office.procedureActions?.[Number(rawProc)];
 if(!action)return null;
 if(dataset.officeFn!==undefined&&dataset.officeFn&&action.functionId&&action.functionId!==dataset.officeFn)return null;
 return {office,action};
}
/** Strict guard for DIRECTOR_REPLACE: requires an active, unambiguous action functionId (never segments[0]). */
export function resolveDirectorReplaceAction(office:Office,action:ProcedureContext&{label:string}|undefined,validUntil:number,now=Date.now()):{ok:true;functionId:string;boardId:string;personId:string;roleId:string}|{ok:false;code:string;message:string}{
 if(!Number.isFinite(validUntil)||validUntil<=now){
  return {ok:false,code:'CONTEXT_EXPIRED',message:'A consulta expirou. Os dados estão sendo atualizados; revalide antes de substituir o ocupante.'};
 }
 if(!action||action.type!=='DIRECTOR_REPLACE'){
  return {ok:false,code:'ACTION_MISSING',message:'Ação de substituição indisponível ou desatualizada para este cargo. Atualize a consulta.'};
 }
 const fnId=typeof action.functionId==='string'?action.functionId.trim():'';
 if(!fnId){
  return {ok:false,code:'FUNCTION_ID_MISSING',message:'A ação autorizada não informou a função vigente deste cargo. Atualize a consulta antes de continuar.'};
 }
 if(action.personId&&action.personId!==office.personId){
  return {ok:false,code:'CONTEXT_MISMATCH',message:'O titular do cargo mudou desde a abertura da consulta. Atualize antes de continuar.'};
 }
 if(action.boardId&&action.boardId!==office.boardId){
  return {ok:false,code:'CONTEXT_MISMATCH',message:'A gestão da ação não corresponde ao cargo selecionado. Atualize antes de continuar.'};
 }
 if(action.roleId&&office.roleId&&action.roleId!==office.roleId){
  return {ok:false,code:'CONTEXT_MISMATCH',message:'O cargo da ação não corresponde ao registro selecionado. Atualize antes de continuar.'};
 }
 if(office.currentFunctionId&&office.currentFunctionId!==fnId){
  return {ok:false,code:'FUNCTION_STALE',message:'A função vigente deste cargo foi alterada. Atualize a consulta antes de substituir o ocupante.'};
 }
 return {ok:true,functionId:fnId,boardId:office.boardId,personId:office.personId,roleId:action.roleId||office.roleId||''};
}
const menuLabels:Record<string,string>={TEMPORARY_OFFICE:'Criar cargo diretivo temporário',DIRECTOR_APPOINTMENT:'Nomear diretor não eletivo',ADVISOR_APPOINTMENT:'Nomear assessor',ORDINARY_EXTENSION:'Prorrogar vigência ordinariamente',EXTRAORDINARY_EXTENSION:'Propor prorrogação extraordinária',VOLUNTARY_EXIT:'Solicitar desligamento voluntário',ADMINISTRATIVE_DISMISSAL:'Dispensar cargo de livre designação',DIRECTOR_WARNING:'Propor advertência disciplinar de diretor',DIRECTOR_SUSPENSION:'Propor suspensão temporária de diretor',DIRECTOR_DISMISSAL:'Propor destituição de diretor não eletivo',ADVISOR_END:'Encerrar assessoria',CONSULT_PROCEDURES:'Consultar procedimentos e deliberações'};
const unifiedMenuEntries:readonly (readonly [string,string,readonly string[]])[]=[
 ['TEMPORARY_OFFICE','Criar cargo diretivo temporário',['TEMPORARY_OFFICE']],
 ['DIRECTOR_APPOINTMENT','Nomear diretor não eletivo',['DIRECTOR_APPOINTMENT']],
 ['ADVISOR_APPOINTMENT','Nomear assessor',['ADVISOR_APPOINTMENT']],
 ['EXTEND_EXERCISE','Prorrogar exercício',['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION']],
 ['VOLUNTARY_EXIT','Renunciar ao cargo',['VOLUNTARY_EXIT']],
 ['ADMINISTRATIVE_DISMISSAL','Dispensar cargo de livre designação',['ADMINISTRATIVE_DISMISSAL']],
 ['DISCIPLINARY_PROCEDURE','Instaurar procedimento disciplinar',['DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL']],
 ['ADVISOR_END','Encerrar assessoria',['ADVISOR_END']],
 ['CONSULT_PROCEDURES','Consultar procedimentos e deliberações',['CONSULT_PROCEDURES']]
];
/** Discovery is display-only; no role names or permission counts authorize actions. */
export function availableBoardAction(data:BoardCompetencies,id:string,now=Date.now()):BoardAction|undefined{
 const c=data.actionCatalog;
 if(!Number.isFinite(data.validUntil)||data.validUntil<=now||c?.schemaVersion!=='board-action-catalog-v1'||!Number.isFinite(c.validUntil)||c.validUntil<=now||!Array.isArray(c.items))return;
 if(id==='EXTEND_EXERCISE'){
  const first=['ORDINARY_EXTENSION','EXTRAORDINARY_EXTENSION'].map(x=>availableBoardAction(data,x,now)).find(Boolean);
  if(!first)return;
  return {...first,id:'EXTEND_EXERCISE',label:'Prorrogar exercício',...(first.context?{context:{...first.context,type:'EXTEND_EXERCISE'}}:{})};
 }
 if(id==='DISCIPLINARY_PROCEDURE'){
  const first=['DIRECTOR_WARNING','DIRECTOR_SUSPENSION','DIRECTOR_DISMISSAL'].map(x=>availableBoardAction(data,x,now)).find(Boolean);
  if(!first)return;
  return {...first,id:'DISCIPLINARY_PROCEDURE',label:'Instaurar procedimento disciplinar',...(first.context?{context:{...first.context,type:'DISCIPLINARY_PROCEDURE'}}:{})};
 }
 if(!Object.hasOwn(menuLabels,id))return;
 const matches=c.items.filter(a=>a.id===id);if(matches.length!==1)return;const a=matches[0]!;
 if(a.enabled!==true)return;if(id==='CONSULT_PROCEDURES')return a.stage==='READ'?a:undefined;
 return a.stage==='PROPOSAL'&&a.context?.type===id&&!!a.context.boardId?a:undefined;
}
export function boardOptions(data:BoardCompetencies,now=Date.now()):string{
 return unifiedMenuEntries.map(([id,label,sources])=>{
  const a=availableBoardAction(data,id,now);
  const hint=data.actionCatalog?.items.find(v=>sources.includes(v.id));
  return a?`<button type="button" data-board-menu-action="${id}">${esc(label)}</button>`:restricted(label,data.actionCatalog?.schemaVersion!=='board-action-catalog-v1'?'O leitor ainda não informou a disponibilidade desta ação. Atualize a consulta.':data.validUntil<=now||data.actionCatalog.validUntil<=now?'A consulta expirou. Atualize para revalidar o acesso.':hint?.reason||'Operação indisponível nesta consulta.');
 }).join('')+'<button type="button" data-board-refresh>Atualizar consulta</button>';
}
type OfficeSlot={key:string;label:string;offices:Office[]};
// Display order and aliases only. These values never authorize an operation.
const offices:readonly (readonly [string,string,readonly string[]])[]=[
 ['PRESIDENTE','Presidente',['PRESIDENTE']],['VICE_PRESIDENTE','Vice-Presidente',['VICE_PRESIDENTE']],
 ['DIRETOR_ADMINISTRATIVO','Diretoria Administrativa',['DIRETOR_ADMINISTRATIVO']],
 ['DIRETOR_RECURSOS_HUMANOS','Diretoria de Recursos Humanos',['DIRETOR_RECURSOS_HUMANOS']],
 ['DIRETOR_FINANCEIRO','Diretoria Financeira',['DIRETOR_FINANCEIRO','TESOUREIRO']],
 ['DIRETOR_COMUNICACAO','Diretoria de Comunicação',['DIRETOR_COMUNICACAO']],['DIRETOR_EXTENSAO','Diretoria de Extensão',['DIRETOR_EXTENSAO']]
];
export function boardRoleOrder(roleKey:string):number{const index=offices.findIndex(([, ,aliases])=>aliases.includes(roleKey));return index<0?99:index;}
const extraNames:Record<string,string>={SECRETARIO_GERAL:'Secretaria Geral',SECRETARIO_EXECUTIVO:'Secretaria Executiva'};
export function boardSlots(data:BoardCompetencies):OfficeSlot[]{
 const known=new Set(offices.flatMap(([, ,aliases])=>[...aliases]));
 const slots=offices.map(([key,label,aliases])=>({key,label,offices:data.items.filter(v=>aliases.includes(v.roleKey))}));
 for(const item of data.items.filter(v=>!known.has(v.roleKey))){const found=slots.find(v=>v.key===item.roleKey);if(found)found.offices.push(item);else slots.push({key:item.roleKey,label:extraNames[item.roleKey]||item.roleKey.replaceAll('_',' '),offices:[item]});}
 return slots;
}
function date(value:string|null):string{if(!value)return 'Não informado';const d=new Date(value.length===10?value+'T12:00:00-04:00':value);return Number.isNaN(d.getTime())?'Data não reconhecida':new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Cuiaba'}).format(d);}
const plural=(n:number,singular:string,pluralWord:string)=>`${n} ${Math.abs(n)===1?singular:pluralWord}`;
const formatSpanPt=(s:CalendarSpan|undefined)=>{
 if(!s||!Number.isFinite(s.months)||!Number.isFinite(s.residualDays))return 'Pendente de conferência';
 return `${plural(s.months,'mês','meses')}${s.residualDays?` e ${plural(s.residualDays,'dia','dias')}`:''}`;
};
function situation(slot:OfficeSlot,asOf:string):string{
 const o=slot.offices[0];if(!o)return 'Sem ocupante informado';if(slot.offices.length>1)return 'Conferir registros';
 const explicit:Record<string,string>={VACANT:'Vago',PENDING_APPOINTMENT:'Nomeação pendente',ENDED:'Encerrado',ACTIVE:'Em exercício',FUTURE:'Exercício previsto'};
 if(o.status&&o.status!=='ACTIVE')return explicit[o.status]||'Situação a conferir';
 const temporal=resolveTenureTemporalState({
  status:o.status,endKind:o.endKind||o.tenure?.endKind,startDate:o.startDate,endDate:o.endDate,endDateReal:o.tenure?.endDateReal
 },asOf);
 return temporal.badgeLabel;
}
const short=(s:string,max=136)=>s.length>max?s.slice(0,max-1).trimEnd()+'…':s;
const permissionLabel=(p:Permission)=>p.label==='presentation material exception'?'Analisar exceção de material':p.label;
export function boardProcedureSummary(value:ProcedureSummary|null|undefined,detail=false):string{
 if(!value)return '<p class="geapa-detail-note">Saldo e procedimentos dependem de consulta institucional autorizada.</p>';
 const b=value.balance,fmtSem=(v:number|undefined)=>{
  if(typeof v!=='number'||!Number.isFinite(v))return 'Não calculado';
  return `${v.toLocaleString('pt-BR',{maximumFractionDigits:3})} ${Math.abs(v)===1?'semestre':'semestres'}`;
 };
 const hasAccrued=b.accrued&&Number.isFinite(b.accrued.months)&&Number.isFinite(b.accrued.residualDays);
 const hasCommitted=b.committed&&Number.isFinite(b.committed.months)&&Number.isFinite(b.committed.residualDays);
 const balance=b.state==='CALCULATED'
  ?(b.unit==='MONTHS'
   ?(detail
    ?`<div class="geapa-balance-grid">`
      +(hasAccrued?`<div class="geapa-balance-item"><span>Tempo computado até ${esc(date(b.asOf||null))}</span><strong>${esc(formatSpanPt(b.accrued))}</strong></div>`:'')
      +(b.remainingOrdinaryAccrued?`<div class="geapa-balance-item"><span>Saldo ordinário nesta data</span><strong>${esc(formatSpanPt(b.remainingOrdinaryAccrued))}</strong></div>`:'')
      +(hasCommitted?`<div class="geapa-balance-item"><span>Tempo comprometido (vigências assumidas)</span><strong>${esc(formatSpanPt(b.committed))}</strong></div>`:'')
      +`<div class="geapa-balance-item"><span>Saldo ordinário após vigências</span><strong>${esc(formatSpanPt(b.ordinaryRemaining))}</strong></div>`
      +(b.extraordinaryRemaining?`<div class="geapa-balance-item"><span>Saldo extraordinário (sujeito a deliberação)</span><strong>${esc(formatSpanPt(b.extraordinaryRemaining))}</strong></div>`:'')
      +(b.transitionalDays&&b.transitionalDays>0&&b.historical?`<div class="geapa-balance-item"><span>Histórico total (inclui ${esc(plural(b.transitionalDays,'dia transitório','dias transitórios'))} sem consumo de limite)</span><strong>${esc(formatTenureDuration(b.historical))}</strong></div>`:'')
     +`</div>`
     +`<p class="geapa-detail-note">${b.asOf?`Referência: ${esc(date(b.asOf))}. `:''}${esc(b.notice||'Saldo não constitui autorização.')}</p>`
    :`<p>Saldo ordinário após vigências: <strong>${esc(formatSpanPt(b.ordinaryRemaining))}</strong></p>`+(hasAccrued?`<p class="geapa-detail-note">Computado até ${esc(date(b.asOf||null))}: ${esc(formatSpanPt(b.accrued))}</p>`:''))
   :`<p>Saldo após as vigências documentadas: <strong>${esc(fmtSem(b.remainingAfterDocumentedTerms))}</strong></p>`)
  :`<p>${esc(b.reason||'Saldo documental pendente de conferência.')}</p>`;
 const states:Record<string,string>={OPEN:'Em deliberação',DRAFT:'Em preparação',CONSENT_PENDING:'Aguardando aceite',DEFENSE_PENDING:'Aguardando manifestação',APPROVED:'Aprovada',REJECTED:'Rejeitada',RECORDED:'Registrada',CANCELLED:'Cancelada',INSUFFICIENT_MANIFESTATIONS:'Manifestações insuficientes'};
 const semNote=detail&&b.state==='CALCULATED'&&b.unit!=='MONTHS'?`<p>Saldo acumulado até ${esc(date(b.asOf||null))}: ${esc(fmtSem(b.remainingAccrued))}. ${esc(b.notice||'Saldo não constitui autorização.')}</p>`:'';
 const hasAnyProc=value.pending.length>0||Boolean(value.latest);
 const procHtml=hasAnyProc
  ?(value.pending.length?`<p>${esc(plural(value.pending.length,'procedimento pendente','procedimentos pendentes'))}</p>`:'')
   +(value.latest?`<p>Último registro: ${esc(value.latest.title)} · ${esc(states[value.latest.state]||value.latest.state)} · ${value.latest.effect==='ENACTED'?'Efetivado':'Não efetivado'}</p>`:'')
   +(detail&&value.pending.length?'<ul>'+value.pending.map(p=>`<li>${esc(p.title)} · ${esc(states[p.state]||p.state)}</li>`).join('')+'</ul>':'')
  :(detail?'<p class="geapa-detail-note">Nenhum procedimento pendente ou registrado para esta função.</p>':'');
 return balance+semNote+procHtml;
}
function officeCard(slot:OfficeSlot,index:number,asOf:string):string{
 const state=situation(slot,asOf),o=slot.offices[0],multiple=slot.offices.length>1,all=slot.offices.flatMap(v=>v.permissions),enabled=all.filter(p=>p.status==='CONDITIONAL').length,disabled=all.length-enabled;
 const permissionSummary=!o?'Permissões não informadas':multiple?'Permissões separadas por registro':enabled+' '+(enabled===1?'permissão configurada':'permissões configuradas')+' no Portal';
 const temporal=o?resolveTenureTemporalState({status:o.status,endKind:o.endKind||o.tenure?.endKind,startDate:o.startDate,endDate:o.endDate,endDateReal:o.tenure?.endDateReal},asOf):null;
 const endLbl=temporal?temporal.endLabel:'Término previsto';
 const tone=state==='Em exercício · término definido'?statusToneFor('PENDING','board'):statusToneFor(state,'board');
 const facts=o&&!multiple?detailFacts([['Gestão',o.tenure?.boardName||o.boardId||'Não informada'],['Início',date(o.startDate)],[endLbl,date(o.endDate)]]):'';
 const trNote=o&&!multiple?renderTransitionNote(o.transition||o.tenure?.transition):'';
 const description=!o?'Nenhum ocupante foi informado pelo Core nesta consulta.':multiple?'Mais de um registro foi retornado para este cargo. Consulte os detalhes antes de interpretar sua situação.':o.duties.verified?short(o.duties.summary):'Atribuições específicas aguardam vinculação do ato institucional.';
 return `<article class="geapa-record geapa-board-card" data-board-office="${index}" aria-labelledby="board-office-${index}"><header class="geapa-record-head"><h3 id="board-office-${index}">${esc(slot.label)}</h3>${statusBadge(state,tone)}</header><p class="geapa-board-person">${esc(slot.offices.map(v=>v.name||'Nome não informado').join(' · ')||'Ocupante não informado')}</p>${facts}${trNote}${o&&!multiple?boardProcedureSummary(o.procedureSummary):''}<p class="geapa-board-duty">${esc(description)}</p><p class="geapa-board-source">${esc(o&&!multiple?o.duties.source||'Referência não informada':'Sem referência documental suficiente nesta consulta.')}</p><footer class="geapa-record-foot"><div><span>${esc(permissionSummary)}</span>${disabled&&!multiple?`<small>${disabled} ${disabled===1?'item não habilitado':'itens não habilitados'}</small>`:''}</div><button class="secondary-button" type="button" data-board-detail="${index}" aria-haspopup="dialog" aria-label="Ver permissões e detalhes: ${esc(slot.label)}">Ver permissões</button></footer></article>`;
}
export function renderAdvisorCards(advisors:Advisor[]=[]):string{
 if(!advisors.length)return '';
 const pendingHist=advisors.filter(a=>a.isHistoricalRecord===true||a.responsibilityStatus&&a.responsibilityStatus!=='LINKED_ACTIVE');
 const histBanner=pendingHist.length?`<div class="geapa-board-notice" role="status" data-advisor-historical-banner><strong>${pendingHist.length} ${pendingHist.length===1?'assessoria histórica requer regularização de responsabilidade':'assessorias históricas requerem regularização de responsabilidade'}.</strong> A coincidência de área não autoriza gerenciamento automático; solicite regularização ou intervenção excepcional da Presidência.</div>`:'';
 const cards=advisors.map((a,i)=>{
  const isHist=a.isHistoricalRecord===true||Boolean(a.responsibilityStatus&&a.responsibilityStatus!=='LINKED_ACTIVE');
  const guideHtml=isHist&&a.responsibilityGuidance?`<p class="geapa-field-hint" role="note" data-advisor-guidance="${i}">${esc(a.responsibilityGuidance)}</p>`:'';
  return `<article class="geapa-record geapa-board-card" data-advisor-card="${i}"${isHist?' data-advisor-historical="true"':''}><header class="geapa-record-head"><h3>${esc(a.name)}</h3>${statusBadge(isHist?'Pendente de vínculo':'Em exercício',isHist?'pending':statusToneFor('Em exercício','board'))}</header><p class="geapa-board-person">${esc(advisorRoleText(a))}</p>${detailFacts([['Início',date(a.startDate)],['Término previsto',date(a.endDate)],['Delegações ativas',advisorGrantCountText(a)]])}<p class="geapa-board-duty">${esc(advisorAttrText(a))}</p>${guideHtml}<footer class="geapa-record-foot"><div class="geapa-advisor-actions">${a.contextualActions.includes('ADVISOR_UPDATE')?`<button type="button" class="secondary-button compact-button" data-advisor-action="update" data-advisor-index="${i}">Alterar atribuições / vigência</button>`:''}${a.contextualActions.includes('MANAGE_PERMISSIONS')?`<button type="button" class="secondary-button compact-button" data-advisor-action="permissions" data-advisor-index="${i}">Gerenciar permissões</button>`:''}${a.contextualActions.includes('ADVISOR_REPLACE')?`<button type="button" class="secondary-button compact-button" data-advisor-action="replace" data-advisor-index="${i}">Substituir assessor</button>`:''}${a.contextualActions.includes('ADVISOR_END')?`<button type="button" class="secondary-button compact-button" data-advisor-action="end" data-advisor-index="${i}">Encerrar assessoria</button>`:''}</div></footer></article>`;
 });
 return `<section class="geapa-advisors-section" data-board-advisors><h3 class="geapa-board-extra">Assessorias em exercício</h3>${histBanner}<div class="geapa-record-grid geapa-board-grid">${cards.join('')}</div></section>`;
}
export function renderBoardCompetencies(data:BoardCompetencies,tab:'offices'|'history'='offices'):string{
 const slots=boardSlots(data);
 if(tab==='history')return '<div class="geapa-pattern geapa-pattern-list">'+header('Vigências','Gestões, composição e documentação institucional.','<button type="button" data-board-refresh>Atualizar consulta</button>')+boardHistoryCards(data.history,historyFilter)+'</div>';
 const trNotes=Object.values(data.boardTransitions||{}).filter(tr=>tr.applicable&&!tr.applied).map(tr=>`<p class="geapa-board-notice geapa-transition-note"><strong>Referência regimental da gestão: término em ${esc(date(tr.regimentalEndDate))}.</strong> Término documental atualmente registrado: ${esc(date(tr.documentedBoardEndDate))} (data de verificação da continuidade), preservando términos individuais anteriores.</p>`).join('');
 return '<div class="geapa-pattern geapa-pattern-list">'+header('Vigências','Quem compõe a gestão e quais acessos estão configurados no Portal.',boardOptions(data))+trNotes+`<p class="geapa-board-notice">${esc(data.notice)}</p><p class="geapa-results">Consulta atualizada em ${esc(formatDateTimePtBr(data.asOf))}</p><div class="geapa-record-grid geapa-board-grid">${slots.slice(0,7).map((slot,i)=>officeCard(slot,i,data.asOf)).join('')}</div>`+(slots.length>7?`<h3 class="geapa-board-extra">Outros cargos informados pelo Core</h3><div class="geapa-record-grid geapa-board-grid">${slots.slice(7).map((slot,i)=>officeCard(slot,i+7,data.asOf)).join('')}</div>`:'')+renderAdvisorCards(data.advisors)+'</div>';
}
function permissionGroups(items:Permission[]):string{
 const groups=new Map<string,Permission[]>();for(const p of items){const group=p.module||'Outras permissões informadas';groups.set(group,[...(groups.get(group)||[]),p]);}
 if(!items.length)return '<p>Nenhuma permissão operacional foi informada para este registro.</p>';
 return [...groups].map(([group,permissions])=>`<section class="geapa-board-permission-group"><h4>${esc(group)}</h4><ul>${permissions.map(p=>`<li><div class="geapa-board-permission-head"><strong>${esc(permissionLabel(p))}</strong>${badge(p.status==='CONDITIONAL'?'Habilitada sob condições':'Não habilitada',p.status!=='CONDITIONAL')}</div><p class="geapa-board-permission-action">${esc(p.action)}</p><p>${esc(p.reason)}</p>${p.limits.cycleIds.length?`<p>Ciclos: ${p.limits.cycleIds.map(esc).join(', ')}</p>`:''}${p.limits.nominalResources||p.limits.nominalPersons?'<p>Escopo nominal de pessoas e/ou recursos.</p>':''}${p.limits.policyValidUntil?`<p>Validade da autorização: ${esc(date(p.limits.policyValidUntil))}.</p>`:''}</li>`).join('')}</ul></section>`).join('');
}
export function renderBoardOfficeDetail(data:BoardCompetencies,index:number):string{
 const slot=boardSlots(data)[index];if(!slot)return '';
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="board-dialog-title"><header class="modal-topbar"><div><p class="geapa-eyebrow">Diretoria e competências</p><h2 id="board-dialog-title">${esc(slot.label)}</h2></div><button type="button" data-admin-modal-close aria-label="Fechar detalhes do cargo">×</button></header>${slot.offices.length>1?'<p role="status" class="geapa-board-notice">Há mais de um registro para este cargo. Todos estão preservados abaixo; a interface não escolhe um ocupante por conta própria.</p>':''}${!slot.offices.length?detailSection('Situação do cargo','<p>Sem ocupante informado pelo Core nesta consulta. Essa ausência, por si só, não comprova vacância formal ou nomeação pendente.</p>'):slot.offices.map(o=>{
  const itemIdx=data.items.indexOf(o);
  const endLbl=resolveTenureTemporalState({status:o.status,endKind:o.endKind||o.tenure?.endKind,startDate:o.startDate,endDate:o.endDate,endDateReal:o.tenure?.endDateReal},data.asOf).endLabel;
  const dur=formatTenureDuration(o.duration||o.tenure?.duration);
  const facts:[string,string][]=[['Cargo',slot.key==='DIRETOR_FINANCEIRO'?'Diretor Financeiro':slot.label],['Gestão',o.tenure?.boardName||o.boardId||'Não informada'],['Início',date(o.startDate)],[endLbl,date(o.endDate)],...(dur?[['Duração',dur] as [string,string]]:[])];
  return `<section class="geapa-board-occupant"><p class="geapa-board-person">${esc(o.name||'Nome não informado')}</p>${detailFacts(facts)}${renderTransitionNote(o.transition||o.tenure?.transition)}${detailSection('Permanência e procedimentos',boardProcedureSummary(o.procedureSummary,true))}${o.procedureActions?.length?detailSection('Procedimentos para esta função',o.procedureActions.map((a,i)=>`<button type="button" data-office-procedure="${i}" data-office-item-idx="${itemIdx}" data-office-person="${esc(o.personId)}" data-office-board="${esc(o.boardId)}" data-office-role="${esc(o.roleId||o.roleKey||'')}" data-office-fn="${esc(a.functionId||o.currentFunctionId||'')}">${esc(a.label)}</button>`).join('')):''}${detailSection('Atribuições institucionais',`<p>${esc(o.duties.summary)}</p><p class="geapa-board-source">${esc(o.duties.source)}</p>`)}${detailSection('Permissões técnicas do Portal',permissionGroups(o.permissions))}${detailSection('Observações documentais',`${o.duties.verified?'<p>A síntese acima possui referência documental vinculada pelo Core.</p>':'<p>Documento específico pendente de vinculação. Não é possível deduzir atribuições institucionais apenas pelas permissões técnicas.</p>'}${slot.key==='DIRETOR_FINANCEIRO'&&o.roleKey==='TESOUREIRO'?'<p>Diretoria Financeira é o rótulo de exibição. O registro canônico permanece TESOUREIRO, sem renomeação institucional.</p>':''}<p>Vínculo, função vigente, recurso, estado e precondições são revalidados em cada operação.</p>`)}</section>`;
 }).join('')}</section>`;
}
type PortalWindow=Window&{PortalGeapaApi?:{apiGet:(route:string,params:Record<string,never>)=>Promise<{ok:boolean;data:BoardCompetencies;message?:string}>};PortalGeapaNavigation?:{getRotaAtual:()=>string}};
let historyFilter:HistoryFilter={query:'',state:''};
let selectedTab:'offices'|'history'='offices';
let generation=0,timer:ReturnType<typeof setTimeout>|undefined,current:BoardCompetencies|undefined,dialog:HTMLElement|undefined;
function closeDialog(){if(dialog)closeDetailDialog(dialog,true);dialog=undefined;}
function clear(){current=undefined;closeDialog();clearTimeout(timer);}
function expired(el:HTMLElement){clear();el.innerHTML=header('Vigências','Atualize para revalidar os vínculos e as permissões.','<button type="button" data-board-refresh>Atualizar consulta</button>');}
function showDetails(index:number){const el=document.getElementById('placeholder-content');if(!current||!el)return;if(current.validUntil<=Date.now()){expired(el);return;}const html=renderBoardOfficeDetail(current,index);if(!html)return;closeDialog();const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;modal.innerHTML=html;document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;});}
async function load(){const w=window as PortalWindow,el=document.getElementById('placeholder-content');if(!el||!['diretoria-competencias','historico-diretorias'].includes(w.PortalGeapaNavigation?.getRotaAtual()||''))return;selectedTab=w.PortalGeapaNavigation?.getRotaAtual()==='historico-diretorias'?'history':'offices';const epoch=++generation;clear();el.classList.add('geapa-admin');el.textContent='Consultando a Diretoria e suas autorizações…';
 try{const r=await w.PortalGeapaApi?.apiGet('/admin/diretoria-competencias',{});if(epoch!==generation||!el.isConnected)return;if(!r?.ok){if(isManifestationBlockedResult(r))throw Object.assign(Error(r?.message||'Acesso restrito por manifestação institucional pendente.'),{code:(r as {errorCode?:string;code?:string})?.errorCode||(r as {errorCode?:string;code?:string})?.code||'DOCUMENT_MANIFESTATION_REQUIRED'});throw Error(r?.message||'Não foi possível consultar a Diretoria.');}if(r.data.schemaVersion!=='board-competencies-v1'||r.data.validUntil<=Date.now())throw Error('A autorização da consulta expirou. Atualize para consultar novamente.');current=r.data;el.innerHTML=renderBoardCompetencies(r.data,selectedTab);timer=setTimeout(()=>{if(epoch===generation)expired(el);},r.data.validUntil-Date.now());
  if(selectedTab==='offices'){
   purgeCoordJournals();
   const boardIds=new Set<string>([...r.data.items.map(o=>o.boardId),...(r.data.advisors||[]).map(a=>a.boardId)].filter(Boolean));
   const hasLocalReminder=hasAnyCoordJournalKeyForBoards(boardIds);
   const canDiscoverOrphans=Boolean(availableBoardAction(r.data,'CONSULT_PROCEDURES'));
   const govApi=(window as unknown as {PortalGeapaApi?:GovApi}).PortalGeapaApi;
   if((hasLocalReminder||canDiscoverOrphans)&&govApi){
    void(async()=>{
     try{
      const catalog=await fetchGovCatalog(govApi);
      if(epoch!==generation||!el.isConnected)return;
      const caller=catalog.procedureOptions?.callerPersonId||'';
      if(!caller)return;
      const matched=[...boardIds].map(bid=>readCoordJournal(bid,caller)).find((x):x is CoordReplacementJournal=>Boolean(x));
      if(!matched){
       const orphans=discoverOrphanedInstitutionalProcedures(catalog,caller);
       if(orphans.length){
        el.querySelector('[data-coord-orphan-banner]')?.remove();
        const pattern=el.querySelector('.geapa-pattern');
        const html=`<div class="geapa-preview-box geapa-coord-recovery-banner" role="status" aria-live="polite" data-coord-orphan-banner><strong>Procedimento(s) registrado(s) aguardando efetivação</strong><p>${orphans.length} procedimento(s) iniciado(s) por você consta(m) no Core sem efetivação final (${orphans.map(o=>esc(o.id)).join(', ')}).</p><div class="geapa-advisor-actions"><button type="button" class="primary-button compact-button" data-coord-open-gov>Conferir em Governança</button></div></div>`;
        if(pattern)pattern.insertAdjacentHTML('afterbegin',html);
        el.querySelector<HTMLButtonElement>('[data-coord-open-gov]')?.addEventListener('click',()=>{location.hash='/admin/gestao-institucional/governance';});
       }
       return;
      }
      const preRec=reconcileCoordReplacement(matched,catalog);
      let grants:CoordGrantSnapshot[]|undefined;
      if(preRec.journal.mode==='ADVISOR_REPLACE'&&preRec.journal.step2Enacted&&preRec.journal.pendingCaps.length&&preRec.journal.inPersonId){
       const pClient=resolvePermissionsClientFromHost();
       if(pClient){try{const pr=await pClient.read({view:'PERSON',personId:preRec.journal.inPersonId});grants=pr.grants;}catch{}}
      }
      const rec=grants?reconcileCoordReplacement(preRec.journal,catalog,grants):preRec;
      if(rec.stage==='DONE'){clearCoordJournal(matched.boardId,matched.callerPersonId);return;}
      saveCoordJournal(rec.journal);
      el.querySelector('[data-coord-recovery-banner]')?.remove();
      const pattern=el.querySelector('.geapa-pattern');
      if(pattern)pattern.insertAdjacentHTML('afterbegin',renderCoordRecoveryBanner(rec.journal,rec.statusMessage,rec.completedLabel));
      else el.insertAdjacentHTML('afterbegin',renderCoordRecoveryBanner(rec.journal,rec.statusMessage,rec.completedLabel));
      const resumeBtn=el.querySelector<HTMLButtonElement>('[data-coord-resume]');
      const dismissBtn=el.querySelector<HTMLButtonElement>('[data-coord-dismiss]');
      if(dismissBtn)dismissBtn.onclick=()=>{clearCoordJournal(matched.boardId,matched.callerPersonId);el.querySelector('[data-coord-recovery-banner]')?.remove();};
      if(resumeBtn)resumeBtn.onclick=()=>{
       closeDialog();
       const needsStep1Inputs=rec.stage==='STEP1_CREATE'&&(!rec.journal.outPersonId||(rec.journal.mode==='DIRECTOR_REPLACE'&&!rec.journal.outReason));
       const needsStep2Inputs=rec.stage==='STEP2_CREATE'&&(!rec.journal.inPersonId||!rec.journal.inLinkId);
       const partialMemoryNotice=rec.stage==='STEP1_ENACT'&&!rec.journal.step2RecordId&&(!rec.journal.inPersonId||!rec.journal.inLinkId)
        ?'<p class="geapa-field-hint">Por privacidade, os dados do sucessor não ficam salvos no armazenamento local. Ao confirmar, apenas a efetivação da Etapa 1 será concluída; a nomeação do sucessor não será enviada automaticamente sem novo preenchimento.</p>'
        :'';
       const needsInputs=needsStep1Inputs||needsStep2Inputs;
       const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;
       if(needsInputs){
        modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="coord-res-title"><header class="modal-topbar"><h2 id="coord-res-title">Retomar substituição coordenada</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>${esc(rec.statusMessage)}</p><p class="geapa-field-hint">Por privacidade, dados pessoais e justificativas em texto livre não são mantidos no armazenamento local após recarregar a página ou encerrar a sessão. Descarte este lembrete local após conferir em Governança ou preencha novamente a etapa pendente sem duplicar atos já efetivados.</p><div class="geapa-advisor-actions"><button type="button" class="primary-button" data-coord-open-gov>Conferir em Governança</button><button type="button" class="secondary-button" data-coord-dismiss-modal>Descartar lembrete local</button></div></section>`;
        document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;});
        modal.querySelector<HTMLButtonElement>('[data-coord-open-gov]')?.addEventListener('click',()=>{closeDialog();location.hash='/admin/gestao-institucional/governance';});
        modal.querySelector<HTMLButtonElement>('[data-coord-dismiss-modal]')?.addEventListener('click',()=>{clearCoordJournal(matched.boardId,matched.callerPersonId);el.querySelector('[data-coord-recovery-banner]')?.remove();closeDialog();});
        return;
       }
       modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="coord-res-title"><header class="modal-topbar"><h2 id="coord-res-title">Retomar substituição coordenada</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>${esc(rec.statusMessage)}</p>${partialMemoryNotice}<div role="status" aria-live="polite" data-coord-resume-feedback></div><button type="button" class="primary-button" data-coord-resume-confirm>${esc(rec.completedLabel||'Retomar substituição')}</button></section>`;
       document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;});
       const fb=modal.querySelector<HTMLElement>('[data-coord-resume-feedback]')!;
       const btn=modal.querySelector<HTMLButtonElement>('[data-coord-resume-confirm]')!;
       btn.onclick=()=>void executeCoordSequence(govApi,rec.journal,fb,btn,async()=>{closeDialog();await load();},undefined,true);
      };
     }catch{}
    })();
   }
  }
 }
 catch(e){if(epoch===generation){clear();el.replaceChildren();if(isManifestationBlockedResult(e)){el.innerHTML=renderManifestationRestrictionNotice();}else{const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=e instanceof Error?e.message:'Consulta indisponível.';const b=document.createElement('button');b.type='button';b.dataset.boardRefresh='';b.textContent='Atualizar consulta';el.append(p,b);}}}
}
type GovApi={apiGet:(r:string,p:object)=>Promise<{ok:boolean;message?:string;data?:{governance?:ProcedureCatalog}}>;apiPost:(r:string,p:{payload:string})=>Promise<{ok:boolean;message?:string;data?:{state?:string;recordId?:string;revision?:number;recordRevision?:number;enactment?:{functionId?:string};request?:unknown;preview?:{value:string}}}>};
const cuiabaToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const defaultAreaAttrs:Record<string,AttributionOption[]>={
 ADMINISTRACAO:[
  {id:'ADM_MINUTES_DRAFT',label:'Apoio à redação de minutas de atas',capability:'INSTITUTIONAL_MINUTES_DRAFT_ASSIGNED'},
  {id:'ADM_DOCUMENTS',label:'Organização de documentos institucionais',capability:null},
  {id:'ADM_NORMS',label:'Apoio à instrução de normas e versões',capability:null},
  {id:'ADM_RECORDS',label:'Apoio aos registros administrativos',capability:null},
  {id:'ADM_PROCESSES',label:'Acompanhamento de processos administrativos',capability:null},
  {id:'ADM_PORTAL_MAINT',label:'Apoio à manutenção operacional do Portal',capability:null}
 ],
 COMUNICACAO:[
  {id:'COM_PUBLIC_DRAFT',label:'Elaboração de rascunhos da área pública',capability:'PUBLIC_CONTENT_DRAFT_EDIT'},
  {id:'COM_SOCIAL_MEDIA',label:'Apoio à divulgação e identidade visual',capability:null},
  {id:'COM_NEWS_PREP',label:'Preparação de comunicados e notícias',capability:'COMMUNICATIONS_ANNOUNCEMENT_DRAFT_ASSIGNED'}
 ]
};
export function renderAdvisorUpdateModal(adv:Advisor,catalog?:ProcedureCatalog):string{
 const attrs=(catalog?.procedureOptions?.attributionCatalogByArea?.[adv.scopeKey])||defaultAreaAttrs[adv.scopeKey]||defaultAreaAttrs.ADMINISTRACAO!;
 const maxHint=adv.maxEndDate?`Término máximo permitido: ${date(adv.maxEndDate)}.`:'';
 const grantsHtml=(adv.activeGrants&&adv.activeGrants.length)
  ?detailSection('Delegações dependentes desta assessoria',adv.activeGrants.map(g=>`<p>${esc(g.capabilities.map(c=>CAPABILITY_LABELS[c]||c).join(', '))} · até ${esc(formatDateTimePtBr(new Date(g.expiresAt).toISOString()))}</p>`).join(''))
  :detailSection('Delegações dependentes','<p>Nenhuma delegação ativa vinculada exclusivamente a esta assessoria.</p>');
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="adv-upd-title"><header class="modal-topbar"><h2 id="adv-upd-title">Alterar atribuições / vigência · ${esc(adv.name)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><form data-advisor-update-form data-fn="${esc(adv.functionId)}" data-person="${esc(adv.personId)}" data-board="${esc(adv.boardId)}"><p class="geapa-field-hint">Reduzir a vigência ou remover atribuições reavalia automaticamente as delegações dependentes. Ampliar a vigência não prolonga delegações silenciosamente. ${esc(maxHint)}</p><label>Término previsto<input type="date" name="endDate" required ${adv.maxEndDate?`max="${esc(adv.maxEndDate)}"`:''} value="${esc(adv.endDate)}"></label><fieldset><legend>Atribuições da área</legend>${attrs.map(a=>`<label class="geapa-check-row"><input type="checkbox" name="attributions" value="${esc(a.id)}" ${adv.attributions.includes(a.id)?'checked':''}> <span>${esc(a.label)}${a.capability?' <small>(delegável separadamente)</small>':' <small>(sem permissão técnica)</small>'}</span></label>`).join('')}</fieldset><label>Finalidade<textarea name="purpose" maxlength="2000">${esc(adv.purpose)}</textarea></label><label>Atribuições (descrição)<textarea name="duties" maxlength="4000">${esc(adv.duties)}</textarea></label>${grantsHtml}<div role="status" data-advisor-update-feedback></div><button type="submit" class="primary-button">Conferir atualização</button></form></section>`;
}
export function renderCoordinatedAdvisorReplaceModal(adv:Advisor,catalog:ProcedureCatalog):string{
 const people=eligiblePeopleFor('ADVISOR_APPOINTMENT',catalog.procedurePeople||[],adv.boardId).filter(p=>p.personId!==adv.personId);
 const attrs=(catalog.procedureOptions?.attributionCatalogByArea?.[adv.scopeKey])||defaultAreaAttrs[adv.scopeKey]||defaultAreaAttrs.ADMINISTRACAO!;
 const resp=catalog.procedureOptions?.responsibleFunctions?.find(r=>r.id===adv.responsibleFunctionId);
 const board=(catalog.procedureOptions?.boardsMeta||catalog.boards).find(b=>b.id===adv.boardId);
 const needsIntervention=!!catalog.procedureOptions?.callerPersonId&&!!adv.responsiblePersonId&&adv.responsiblePersonId!==catalog.procedureOptions.callerPersonId&&catalog.procedureOptions.callerIsPresident===true;
 const limit=computeAdvisorSuggestedEndDate({responsibleEnd:resp?.endDate||null,boardEnd:board?.endDate||null,linkEnd:null});
 const grantsList=(adv.activeGrants&&adv.activeGrants.length)
  ?`<ul>${adv.activeGrants.map(g=>`<li>${esc(g.capabilities.map(c=>CAPABILITY_LABELS[c]||c).join(', '))}</li>`).join('')}</ul>`
  :`<p class="geapa-field-hint">Nenhuma delegação ativa dependente.</p>`;
 const advRole=advisorRoleText(adv);
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="adv-rep-title"><header class="modal-topbar"><h2 id="adv-rep-title">Substituir ${esc(advRole)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><form data-advisor-replace-form data-fn="${esc(adv.functionId)}" data-out-person="${esc(adv.personId)}" data-board="${esc(adv.boardId)}" data-resp="${esc(adv.responsibleFunctionId||'')}" data-scope="${esc(adv.scopeKey)}"><div class="geapa-coord-steps"><div class="geapa-coord-step"><h3>1. Saída do assessor atual</h3>${detailFacts([['Assessor atual',adv.name],['Função',advRole]])}<label>Data de encerramento<input type="date" name="outEndDate" required value="${cuiabaToday()}"></label><label>Motivo não disciplinar<select name="outReason" required><option value="TEAM_REORGANIZATION">Reorganização da equipe</option><option value="VOLUNTARY_REQUEST">Solicitação do assessor</option><option value="ASSIGNMENT_COMPLETED">Conclusão das atribuições</option><option value="RESPONSIBLE_DECISION">Decisão do responsável</option><option value="OTHER">Outro motivo</option></select></label><label data-out-reason-note-wrap hidden>Especifique o motivo<textarea name="outReasonNote" minlength="5" maxlength="1500"></textarea></label><div class="geapa-field-hint"><strong>Delegações revogadas na saída (sem transferência automática):</strong>${grantsList}</div></div><div class="geapa-coord-step"><h3>2. Nomeação do sucessor</h3><label>Pesquisar sucessor<input type="search" data-coord-person-filter placeholder="Digite parte do nome" autocomplete="off"></label><label>Sucessor elegível (ingressante ou efetivo)<select name="inPersonId" required><option value="">${people.length?'Selecione':'Nenhum candidato elegível'}</option>${people.map(p=>`<option value="${esc(p.personId)}">${esc(p.name)}</option>`).join('')}</select></label><label>Vínculo do sucessor<select name="inLinkId" required></select></label><label>Início do sucessor<input type="date" name="inStartDate" required value="${cuiabaToday()}"></label><p class="geapa-field-hint">Assessorias admitem múltiplos ocupantes e transição no mesmo dia.</p><label>Término previsto<input type="date" name="inEndDate" required value="${esc(limit.date)}"></label><p class="geapa-field-hint" data-coord-limit-hint>${esc(limit.reason)}</p><fieldset><legend>Atribuições do sucessor (sem permissão implícita)</legend>${attrs.map(a=>`<label class="geapa-check-row"><input type="checkbox" name="inAttributions" value="${esc(a.id)}"> <span>${esc(a.label)}</span></label>`).join('')}</fieldset><div data-coord-inline-perms></div></div></div>${needsIntervention?'<label>Justificativa da intervenção presidencial<textarea name="interventionReason" required minlength="10" maxlength="1500"></textarea></label>':''}<p class="geapa-field-hint">As etapas são executadas em sequência com recibos independentes. Nenhuma permissão pessoal é transferida automaticamente.</p><div role="status" aria-live="polite" data-advisor-replace-feedback></div><button type="submit" class="primary-button">Conferir substituição coordenada</button></form></section>`;
}
export function renderCoordinatedDirectorReplaceModal(office:Office,catalog:ProcedureCatalog,action?:ProcedureContext&{label:string}):string{
 const resolvedAction=action||office.procedureActions?.find(a=>a.type==='DIRECTOR_REPLACE'&&(!a.boardId||a.boardId===office.boardId)&&(!a.roleId||!office.roleId||a.roleId===office.roleId));
 const outFn=typeof resolvedAction?.functionId==='string'&&resolvedAction.functionId.trim()?resolvedAction.functionId.trim():'';
 if(!outFn){
  return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="dir-rep-title"><header class="modal-topbar"><h2 id="dir-rep-title">Substituir ocupante · ${esc(office.roleName||office.roleKey)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p role="alert">Não foi possível confirmar a função vigente deste cargo para substituição. Atualize a consulta de Vigências e tente novamente.</p><button type="button" class="secondary-button" data-board-refresh data-admin-modal-close>Atualizar consulta</button></section>`;
 }
 const officeFnIds=new Set([outFn,...(office.tenure?.segments||[]).map(s=>s.idVigencia)].filter(Boolean));
 const existingExit=officeFnIds.size?catalog.records.find(r=>{const p=r.procedure;return r.kind==='BOARD_PROCEDURE'&&p?.type==='VOLUNTARY_EXIT'&&p.boardId===office.boardId&&p.target.personId===office.personId&&typeof p.target.functionId==='string'&&officeFnIds.has(p.target.functionId)&&p.state!=='CANCELLED'&&p.enactment?.state==='ENACTED';}):undefined;
 const people=eligiblePeopleFor('DIRECTOR_APPOINTMENT',catalog.procedurePeople||[],office.boardId).filter(p=>p.personId!==office.personId);
 const board=(catalog.procedureOptions?.boardsMeta||catalog.boards).find(b=>b.id===office.boardId);
 const roleId=resolvedAction?.roleId||office.roleId||'';
 const rawExitEnd=existingExit?.procedure?.target?.endDate;
 const exitEndDate=typeof rawExitEnd==='string'&&ISO_DATE.test(rawExitEnd)?rawExitEnd:cuiabaToday();
 const suggestedStart=nextIsoDay(exitEndDate);
 const boardEnd=board?.endDate&&ISO_DATE.test(board.endDate)?board.endDate:'';
 const boardExhausted=Boolean(boardEnd&&suggestedStart>boardEnd);
 const dateHint=boardExhausted
  ?`A data de encerramento (${date(exitEndDate)}) não deixa dia restante nesta gestão (término em ${date(boardEnd)}) para iniciar o sucessor.`
  :`Em cargos diretivos, a data de encerramento é inclusiva: o sucessor inicia no dia seguinte (${date(suggestedStart)}).`;
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="dir-rep-title"><header class="modal-topbar"><h2 id="dir-rep-title">Substituir ocupante · ${esc(office.roleName||office.roleKey)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><form data-director-replace-form data-out-person="${esc(office.personId)}" data-out-fn="${esc(outFn)}" data-board="${esc(office.boardId)}" data-board-end="${esc(boardEnd)}" data-role="${esc(roleId)}" data-exit-id="${esc(existingExit?.id||'')}" data-out-end-date="${esc(exitEndDate)}"><div class="geapa-coord-steps"><div class="geapa-coord-step"><h3>1. Saída do ocupante atual</h3>${detailFacts([['Ocupante atual',office.name],['Cargo',office.roleName||office.roleKey]])}${existingExit?`<p class="geapa-board-notice">Renúncia voluntária já registrada (${esc(existingExit.id)}), com término em ${esc(date(exitEndDate))}. Sua eficácia será integralmente preservada mesmo se a nomeação do sucessor falhar.</p>`:`<label>Data de encerramento<input type="date" name="outEndDate" required value="${esc(exitEndDate)}"></label><label>Motivo institucional<textarea name="outReason" required minlength="10" maxlength="2000">Substituição na condução da área pela Presidência.</textarea></label>`}<p class="geapa-field-hint">Assessorias da área terão suas delegações revogadas e entrarão na janela de 15 dias para confirmação pelo sucessor.</p></div><div class="geapa-coord-step"><h3>2. Nomeação do sucessor</h3><label>Pesquisar sucessor<input type="search" data-coord-person-filter placeholder="Digite parte do nome" autocomplete="off"></label><label>Sucessor elegível (membro efetivo)<select name="inPersonId" required><option value="">${people.length?'Selecione':'Nenhum candidato elegível'}</option>${people.map(p=>`<option value="${esc(p.personId)}">${esc(p.name)}</option>`).join('')}</select></label><label>Vínculo do sucessor<select name="inLinkId" required></select></label><div data-coord-enrollment aria-live="polite"></div><label>Início do sucessor<input type="date" name="inStartDate" required min="${esc(suggestedStart)}" value="${esc(boardExhausted?'':suggestedStart)}" data-auto-suggested="true"></label><p class="geapa-field-hint${boardExhausted?' geapa-field-error':''}" data-coord-date-hint>${esc(dateHint)}</p><label>Término previsto<input type="date" name="inEndDate" required value="${esc(boardEnd)}"></label></div></div><div role="status" aria-live="polite" data-director-replace-feedback></div><button type="submit" class="primary-button">Conferir substituição coordenada</button></form></section>`;
}
type StepProgress={createdId:string;revision:number;recordRevision:number;enacted:boolean;functionId:string};
async function runStep(api:GovApi,payload:Record<string,unknown>,progress:StepProgress,chainEnact=true,onProgress?:(p:StepProgress)=>void):Promise<StepProgress>{
 if(!progress.createdId){
  const prev=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload})});
  if(!prev.ok||!prev.data?.request)throw Error(prev.message||'Falha na conferência.');
  const exec=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:prev.data.request})});
  if(!exec.ok||exec.data?.state!=='COMPLETED'||!exec.data.recordId)throw Error(exec.message||'Falha na gravação.');
  progress.createdId=exec.data.recordId;
  progress.revision=exec.data.revision??0;
  progress.recordRevision=exec.data.recordRevision??1;
  onProgress?.(progress);
 }
 if(!chainEnact||progress.enacted)return progress;
 const latest=await fetchGovCatalog(api).catch(()=>null);
 const rec=latest?.records.find(r=>r.id===progress.createdId);
 const expectedRevision=latest?latest.revision:progress.revision;
 const expectedRecordRevision=rec?rec.revision:progress.recordRevision;
 if(rec?.procedure?.enactment?.state==='ENACTED'){
  progress.enacted=true;
  progress.revision=expectedRevision;
  progress.recordRevision=expectedRecordRevision;
  progress.functionId=rec.procedure.enactment.functionId||progress.functionId;
  onProgress?.(progress);
  return progress;
 }
 const ep=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_ENACT',id:progress.createdId,expectedRevision,expectedRecordRevision,reason:''}})});
 if(!ep.ok||!ep.data?.request)throw Error(ep.message||'Ato registrado ('+progress.createdId+'), mas falha ao conferir efetivação.');
 const ex=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:ep.data.request})});
 if(!ex.ok||ex.data?.state!=='COMPLETED')throw Error(ex.message||'Ato registrado ('+progress.createdId+'), mas falha ao efetivar.');
 progress.enacted=true;
 progress.revision=ex.data.revision??expectedRevision;
 progress.recordRevision=ex.data.recordRevision??expectedRecordRevision;
 progress.functionId=ex.data.enactment?.functionId||'';
 onProgress?.(progress);
 return progress;
}
let coordBusy=false;
async function executeCoordSequence(api:GovApi,initial:CoordReplacementJournal,fb:HTMLElement,btn:HTMLButtonElement,onDone:()=>Promise<void>,storage?:MinimalStorage,isResume=false):Promise<void>{
 if(coordBusy)return;
 coordBusy=true;
 btn.disabled=true;
 const startGen=generation;
 let journal:CoordReplacementJournal={...initial,inAttributions:[...(initial.inAttributions||[])],requestedCaps:[...(initial.requestedCaps||[])],pendingCaps:[...(initial.pendingCaps||[])]};
 let blockedByExisting=false;
 let identityChanged=false;
 const persist=(strict=false)=>{if(strict){if(journal.callerPersonId)saveCoordJournal(journal,storage);return;}try{if(journal.callerPersonId)saveCoordJournal(journal,storage);}catch{}};
 let attemptedCreate=false;
 try{
  if(journal.callerPersonId){
   const existing=readCoordJournal(journal.boardId,journal.callerPersonId,storage);
   if(existing&&!isResume){blockedByExisting=true;throw Error(coordPendingConflictMessage(existing));}
   if(existing&&isResume)journal={...existing,inAttributions:[...(existing.inAttributions||[])],requestedCaps:[...(existing.requestedCaps||[])],pendingCaps:[...(existing.pendingCaps||[])]};
  }
  if(journal.callerPersonId&&!journal.step1Enacted)persist(true);
  else persist();
  let g=await fetchGovCatalog(api);
  const liveCaller=g.procedureOptions?.callerPersonId||'';
  try{assertCoordExecutorIdentity(journal.callerPersonId,liveCaller,startGen,generation);}catch(idErr){identityChanged=true;throw idErr;}
  if(!journal.callerPersonId&&liveCaller){
   journal.callerPersonId=liveCaller;
   const existing=readCoordJournal(journal.boardId,journal.callerPersonId,storage);
   if(existing&&!isResume){blockedByExisting=true;throw Error(coordPendingConflictMessage(existing));}
   if(existing&&isResume)journal={...existing,inAttributions:[...(existing.inAttributions||[])],requestedCaps:[...(existing.requestedCaps||[])],pendingCaps:[...(existing.pendingCaps||[])]};
   if(!journal.step1Enacted)persist(true);
  }
  let grants:CoordGrantSnapshot[]|undefined;
  const pClient=journal.mode==='ADVISOR_REPLACE'?resolvePermissionsClientFromHost():null;
  if(pClient&&journal.requestedCaps?.length){
   try{const pr=await pClient.read({view:'PERSON',personId:journal.inPersonId});grants=pr.grants;}catch{}
  }
  const initialRec=reconcileCoordReplacement(journal,g,grants);
  journal=initialRec.journal;
  persist();
  if(initialRec.stage==='AMBIGUOUS'){
   fb.innerHTML=`<p role="alert">${esc(initialRec.statusMessage)}</p>`;
   return;
  }
  if(initialRec.stage==='DONE'){
   clearCoordJournal(journal.boardId,journal.callerPersonId,storage);
   await onDone();
   return;
  }
  const isDir=journal.mode==='DIRECTOR_REPLACE';
  if(!isDir&&!journal.step1Enacted&&journal.pendingCaps.some(c=>EXPLICIT_RESOURCE_CAPS.has(c))){
   const bad=journal.pendingCaps.find(c=>EXPLICIT_RESOURCE_CAPS.has(c))!;
   blockedByExisting=true;
   throw Error('Esta permissão ('+(CAPABILITY_LABELS[bad]||bad)+') exige recurso específico e deve ser concedida em Perfis e permissões após a substituição.');
  }
  const step1:StepProgress={createdId:journal.step1RecordId,revision:0,recordRevision:0,enacted:journal.step1Enacted,functionId:''};
  if(!step1.enacted){
   try{assertCoordExecutorIdentity(journal.callerPersonId,g.procedureOptions?.callerPersonId||'',startGen,generation);}catch(idErr){identityChanged=true;throw idErr;}
   if(!step1.createdId&&(!journal.outPersonId||(isDir&&!journal.outReason))){
    throw Error('Dados pessoais e justificativa da saída não são retidos localmente. Abra Governança ou refaça o preenchimento para iniciar a Etapa 1.');
   }
   fb.textContent=step1.createdId?'Etapa 1/2: retomando efetivação do encerramento…':(isDir?'Etapa 1/2: dispensando ocupante atual…':'Etapa 1/2: encerrando assessoria anterior…');
   const outProposal=isDir
    ?{type:'ADMINISTRATIVE_DISMISSAL',boardId:journal.boardId,documents:[],target:{personId:journal.outPersonId,functionId:journal.outFunctionId,endDate:journal.outEndDate,reasonCode:journal.outReasonCode||'REPLACEMENT',reason:journal.outReason}}
    :{type:'ADVISOR_END',boardId:journal.boardId,documents:[],target:{personId:journal.outPersonId,functionId:journal.outFunctionId,endDate:journal.outEndDate,reason:journal.outReason,...(journal.outReason==='OTHER'&&journal.outReasonNote?{reasonNote:journal.outReasonNote}:{})}};
   if(!step1.createdId)attemptedCreate=true;
   await runStep(api,{action:'BP_CREATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:journal.interventionReason||'',proposal:outProposal},step1,true,p=>{
    journal.step1RecordId=p.createdId;journal.step1Enacted=p.enacted;persist();
   });
   g=await fetchGovCatalog(api);
   try{assertCoordExecutorIdentity(journal.callerPersonId,g.procedureOptions?.callerPersonId||'',startGen,generation);}catch(idErr){identityChanged=true;throw idErr;}
  }
  const step2:StepProgress={createdId:journal.step2RecordId,revision:0,recordRevision:0,enacted:journal.step2Enacted,functionId:journal.step2FunctionId};
  if(!step2.enacted){
   try{assertCoordExecutorIdentity(journal.callerPersonId,g.procedureOptions?.callerPersonId||'',startGen,generation);}catch(idErr){identityChanged=true;throw idErr;}
   if(!step2.createdId&&(!journal.inPersonId||!journal.inLinkId)){
    throw Error('Etapa 1 concluída e preservada. Como os dados pessoais do sucessor não são retidos no armazenamento local, abra Governança ou preencha novamente a nomeação do sucessor sem duplicar a saída.');
   }
   fb.textContent=step2.createdId?'Etapa 2/2: retomando efetivação da nomeação do sucessor…':'Etapa 2/2: nomeando sucessor…';
   const inProposal=isDir
    ?{type:'DIRECTOR_APPOINTMENT',boardId:journal.boardId,documents:[],target:{personId:journal.inPersonId,linkId:journal.inLinkId,roleId:journal.roleId||'',startDate:journal.inStartDate,endDate:journal.inEndDate}}
    :{type:'ADVISOR_APPOINTMENT',boardId:journal.boardId,documents:[],target:{personId:journal.inPersonId,linkId:journal.inLinkId,responsibleFunctionId:journal.respFunctionId||'',startDate:journal.inStartDate,endDate:journal.inEndDate,...(journal.inAttributions?.length?{attributions:journal.inAttributions}:{})}};
   if(!step2.createdId)attemptedCreate=true;
   await runStep(api,{action:'BP_CREATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:journal.interventionReason||'',proposal:inProposal},step2,true,p=>{
    journal.step2RecordId=p.createdId;journal.step2Enacted=p.enacted;if(p.functionId)journal.step2FunctionId=p.functionId;persist();
   });
  }
  if(!isDir&&journal.pendingCaps.length&&journal.step2FunctionId){
   if(!pClient)throw Error('Módulo de delegações indisponível para concluir as permissões selecionadas.');
   try{assertCoordExecutorIdentity(journal.callerPersonId,g.procedureOptions?.callerPersonId||'',startGen,generation);}catch(idErr){identityChanged=true;throw idErr;}
   try{
    const pr=await pClient.read({view:'PERSON',personId:journal.inPersonId});
    const recAfter=reconcileCoordReplacement(journal,await fetchGovCatalog(api).catch(()=>g),pr.grants);
    journal=recAfter.journal;persist();
   }catch{}
   if(journal.pendingCaps.length){
    fb.textContent='Aplicando permissões delegáveis explicitamente selecionadas…';
    const expMs=Date.parse(journal.inEndDate+'T23:59:59-04:00');
    while(journal.pendingCaps.length){
     try{assertCoordExecutorIdentity(journal.callerPersonId,'',startGen,generation);}catch(idErr){identityChanged=true;throw idErr;}
     const cap=journal.pendingCaps[0]!;
     if(EXPLICIT_RESOURCE_CAPS.has(cap)){
      throw Error('Esta permissão ('+(CAPABILITY_LABELS[cap]||cap)+') exige recurso específico e deve ser concedida em Perfis e permissões.');
     }
     const grantId='GR_'+crypto.randomUUID().replaceAll('-','').slice(0,24).toUpperCase();
     const pr=await pClient.preview({action:'GRANT_ISSUE',grantId,grantKind:'ADVISOR_DELEGATION',approvalRef:'APV_COORD_REPLACE',boardId:journal.boardId,targetAreaScopeKey:journal.scopeKey||'',scopeKeys:journal.scopeKey?[journal.scopeKey]:[],granteePersonId:journal.inPersonId,granteeFunctionId:journal.step2FunctionId,capabilities:[cap],subdelegable:false,grantScopeMode:'FUNCTION',expiresAt:expMs,singleUse:false,reason:'Delegação explícita na substituição coordenada de assessoria.'});
     await pClient.execute(pr.request);
     journal.pendingCaps.shift();
     persist();
    }
   }
  }
  clearCoordJournal(journal.boardId,journal.callerPersonId,storage);
  await onDone();
 }catch(err){
  const msg=err instanceof Error?err.message:'Falha durante a substituição.';
  if(blockedByExisting||identityChanged){
   fb.innerHTML=`<p role="alert">${esc(msg)}</p>`;
   return;
  }
  let rec=reconcileCoordReplacement(journal,{revision:0,records:[],boards:[]});
  let reconciled=false;
  try{
   const freshCat=await fetchGovCatalog(api);
   assertCoordExecutorIdentity(journal.callerPersonId,freshCat.procedureOptions?.callerPersonId||'',startGen,generation);
   let grantsAfter:CoordGrantSnapshot[]|undefined;
   const pClientAfter=journal.mode==='ADVISOR_REPLACE'?resolvePermissionsClientFromHost():null;
   if(pClientAfter&&journal.requestedCaps?.length&&journal.step2Enacted){
    try{const pr=await pClientAfter.read({view:'PERSON',personId:journal.inPersonId});grantsAfter=pr.grants;}catch{}
   }
   rec=reconcileCoordReplacement(journal,freshCat,grantsAfter);
   journal=rec.journal;
   reconciled=true;
  }catch(reErr){
   if((reErr as {code?:string})?.code==='IDENTITY_CHANGED'){
    fb.innerHTML=`<p role="alert">${esc(reErr instanceof Error?reErr.message:msg)}</p>`;
    return;
   }
  }
  if(reconciled&&rec.stage==='DONE'){
   clearCoordJournal(journal.boardId,journal.callerPersonId,storage);
  }else if(journal.step1RecordId||journal.step2RecordId||attemptedCreate||!reconciled){
   persist();
  }else{
   clearCoordJournal(journal.boardId,journal.callerPersonId,storage);
  }
  const statusText=!reconciled&&attemptedCreate
   ?'Não foi possível reconciliar com o Core após a falha; o lembrete local foi preservado para evitar duplicidades.'
   :rec.statusMessage;
  const retryLabel=(reconciled&&(rec.stage==='DONE'||rec.stage==='AMBIGUOUS'))
   ?''
   :(!reconciled&&attemptedCreate?'Reconciliar e retomar':rec.completedLabel);
  fb.innerHTML=`<p role="alert">${esc(msg)}</p><p>${esc(statusText)}</p>${retryLabel?`<button type="button" class="primary-button" data-coord-retry>${esc(retryLabel)}</button>`:''}`;
  const rBtn=fb.querySelector<HTMLButtonElement>('[data-coord-retry]');
  if(rBtn)rBtn.onclick=()=>void executeCoordSequence(api,journal,fb,rBtn,onDone,storage,true);
 }finally{
  coordBusy=false;
  if(btn.isConnected&&fb.querySelector('[data-coord-retry]')!==btn)btn.disabled=false;
 }
}
async function fetchGovCatalog(api:GovApi):Promise<ProcedureCatalog>{
 const g=await api.apiGet('/admin/gestao-institucional',{section:'governance',view:'instruments',instrument:'',query:'',visibility:'VISIBLE',page:1});
 if(!g.ok||!g.data?.governance)throw Error(g.message||'Não foi possível consultar o catálogo de governança.');
 return g.data.governance;
}
if(typeof document!=='undefined'){
 let activeCoordCatalog:ProcedureCatalog|undefined;
 document.addEventListener('click',e=>{if(!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;const button=e.target.closest<HTMLElement>('[data-board-menu-action]');if(!button?.closest('#placeholder-content'))return;e.preventDefault();if(!current)return;const action=availableBoardAction(current,button.dataset.boardMenuAction||'');if(!action)return;if(action.context)queueProcedureContext(action.context);closeDialog();location.hash='/admin/gestao-institucional/governance';});
 const applyHistoryFilter=()=>{if(!current?.history||current.validUntil<=Date.now())return;const el=document.querySelector('[data-board-history-results]');if(el){const temp=document.createElement('div');temp.innerHTML=boardHistoryCards(current.history,historyFilter);el.innerHTML=temp.querySelector('[data-board-history-results]')!.innerHTML;}};
 document.addEventListener('input',e=>{
  const target=e.target;
  if(target instanceof HTMLInputElement&&target.matches('[data-board-history-query]')){historyFilter.query=target.value;applyHistoryFilter();}
  if(target instanceof HTMLInputElement&&target.matches('[data-coord-person-filter]')){
   const q=target.value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
   const sel=target.closest('form')?.querySelector<HTMLSelectElement>('[name="inPersonId"]');
   if(sel)for(const opt of sel.options){if(!opt.value)continue;opt.hidden=Boolean(q&&!opt.text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(q));}
  }
  if(target instanceof HTMLInputElement&&target.matches('[data-director-replace-form] [name="outEndDate"], [data-director-replace-form] [name="inStartDate"], [data-director-replace-form] [name="inEndDate"]')){
   syncDirectorReplaceDates(target);
  }
 });
 function syncDirectorReplaceDates(target:HTMLInputElement):void{
  const form=target.closest<HTMLFormElement>('[data-director-replace-form]');if(!form)return;
  const outInp=form.querySelector<HTMLInputElement>('[name="outEndDate"]');
  const inInp=form.querySelector<HTMLInputElement>('[name="inStartDate"]');
  const endInp=form.querySelector<HTMLInputElement>('[name="inEndDate"]');
  const hint=form.querySelector<HTMLElement>('[data-coord-date-hint]');
  if(!inInp)return;
  const outEnd=outInp?.value||form.dataset.outEndDate||'';
  const boardEnd=form.dataset.boardEnd||'';
  const next=nextIsoDay(outEnd);
  if(target.name==='outEndDate'&&next){
   inInp.min=next;
   if(inInp.dataset.autoSuggested==='true'||!inInp.value||inInp.value<=outEnd){
    inInp.value=boardEnd&&next>boardEnd?'':next;
    inInp.dataset.autoSuggested='true';
   }
  }else if(target.name==='inStartDate'){
   inInp.dataset.autoSuggested='false';
  }
  if(hint){
   if(boardEnd&&next&&next>boardEnd){
    hint.textContent=`A data de encerramento (${date(outEnd)}) não deixa dia restante nesta gestão (término em ${date(boardEnd)}) para iniciar o sucessor.`;
    hint.classList.add('geapa-field-error');
   }else{
    const check=validateDirectorReplaceDates({outEndDate:outEnd,inStartDate:inInp.value||next,inEndDate:endInp?.value||boardEnd||next,boardEnd,existingExit:Boolean(form.dataset.exitId)});
    if(!check.ok){
     hint.textContent=check.message||'Intervalo de datas inválido.';
     hint.classList.add('geapa-field-error');
    }else{
     hint.textContent=`Em cargos diretivos, a data de encerramento é inclusiva: o sucessor inicia no dia seguinte (${date(next)}).`;
     hint.classList.remove('geapa-field-error');
    }
   }
  }
 }
 document.addEventListener('change',e=>{
  const target=e.target;
  if(target instanceof HTMLSelectElement&&target.matches('[data-board-history-state]')){historyFilter.state=target.value;applyHistoryFilter();}
  if(target instanceof HTMLInputElement&&target.matches('[data-director-replace-form] [name="outEndDate"], [data-director-replace-form] [name="inStartDate"], [data-director-replace-form] [name="inEndDate"]')){
   syncDirectorReplaceDates(target);
  }
  if(target instanceof HTMLSelectElement&&target.matches('[name="outReason"]')){
   const form=target.closest('form');
   const wrap=form?.querySelector<HTMLElement>('[data-out-reason-note-wrap]');
   const note=form?.querySelector<HTMLTextAreaElement>('[name="outReasonNote"]');
   const isOther=target.value==='OTHER';
   if(wrap)wrap.hidden=!isOther;
   if(note){note.required=isOther;if(!isOther)note.value='';}
  }
  if(target instanceof HTMLSelectElement&&target.matches('[name="inPersonId"]')&&activeCoordCatalog){
   const form=target.closest('form');if(!form)return;
   const isAdv=form.matches('[data-advisor-replace-form]');
   const p=activeCoordCatalog.procedurePeople?.find(x=>x.personId===target.value);
   const linkSel=form.querySelector<HTMLSelectElement>('[name="inLinkId"]');
   const links=p?p.links.filter(l=>isAdv?['MEMBRO_EFETIVO','MEMBRO_INGRESSANTE'].includes(l.type):l.type==='MEMBRO_EFETIVO'):[];
   if(linkSel){
    linkSel.innerHTML='<option value="">Selecione</option>'+links.map(l=>`<option value="${esc(l.id)}">${esc(l.type==='MEMBRO_INGRESSANTE'?'Membro ingressante':'Membro efetivo')} · ${esc(l.id)}</option>`).join('');
    if(links.length===1)linkSel.value=links[0]!.id;
   }
   const enr=form.querySelector<HTMLElement>('[data-coord-enrollment]');
   if(enr)enr.innerHTML=p?.regularEnrollment?.required?renderRegularEnrollmentStatus(p.regularEnrollment):'';
   if(isAdv){
    const resp=activeCoordCatalog.procedureOptions?.responsibleFunctions?.find(r=>r.id===form.dataset.resp);
    const board=(activeCoordCatalog.procedureOptions?.boardsMeta||activeCoordCatalog.boards).find(b=>b.id===form.dataset.board);
    const limit=computeAdvisorSuggestedEndDate({responsibleEnd:resp?.endDate||null,boardEnd:board?.endDate||null,linkEnd:links[0]?.endDate||null});
    const endInp=form.querySelector<HTMLInputElement>('[name="inEndDate"]');
    const hint=form.querySelector<HTMLElement>('[data-coord-limit-hint]');
    if(endInp&&limit.date)endInp.value=limit.date;
    if(hint)hint.textContent=limit.reason;
   }
  }
 });
 document.addEventListener('click',e=>{if(e.target instanceof Element&&e.target.closest('[data-board-history-clear]')){historyFilter={query:'',state:''};const q=document.querySelector<HTMLInputElement>('[data-board-history-query]'),s=document.querySelector<HTMLSelectElement>('[data-board-history-state]');if(q)q.value='';if(s)s.value='';applyHistoryFilter();}});

 document.addEventListener('portal:navigationchange',e=>{generation++;clear();if(['diretoria-competencias','historico-diretorias'].includes((e as CustomEvent).detail?.rota?.id))void load();});
 document.addEventListener('click',e=>{
  if(!(e.target instanceof Element)||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  const api=(window as unknown as {PortalGeapaApi?:GovApi}).PortalGeapaApi;
  const advBtn=e.target.closest<HTMLElement>('[data-advisor-action]');
  if(advBtn&&current&&current.advisors){
   const adv=current.advisors[Number(advBtn.dataset.advisorIndex)];if(!adv)return;
   const act=advBtn.dataset.advisorAction;
   if(act==='permissions'){
    queueAccessCatalogFocus({tab:'individuais',personId:adv.personId,functionId:adv.functionId,boardId:adv.boardId,areaScopeKey:adv.scopeKey});
    closeDialog();
    location.hash='/admin/pessoas/perfis-permissoes';
    return;
   }
   if(act==='end'){queueProcedureContext({type:'ADVISOR_END',boardId:adv.boardId,personId:adv.personId,functionId:adv.functionId});closeDialog();location.hash='/admin/gestao-institucional/governance';return;}
   if((act==='update'||act==='replace')&&api){
    closeDialog();
    const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;
    modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Carregando…</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>Consultando opções canônicas e delegações dependentes…</p></section>`;
    document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;activeCoordCatalog=undefined;});
    void(async()=>{
     try{
      const catalog=await fetchGovCatalog(api);
      activeCoordCatalog=catalog;
      modal.innerHTML=act==='update'?renderAdvisorUpdateModal(adv,catalog):renderCoordinatedAdvisorReplaceModal(adv,catalog);
      if(act==='replace'){
       const pClient=resolvePermissionsClientFromHost();
       const permSlot=modal.querySelector<HTMLElement>('[data-coord-inline-perms]');
       if(pClient&&permSlot){
        try{
         const opts=await pClient.read({view:'OPTIONS',boardId:adv.boardId});
         const caps=(opts.capabilities||[]).filter(c=>c.areaScopeKey===adv.scopeKey&&c.operationalTargetAvailable&&!EXPLICIT_RESOURCE_CAPS.has(c.code));
         const gatedCaps=(opts.capabilities||[]).filter(c=>c.areaScopeKey===adv.scopeKey&&c.operationalTargetAvailable&&EXPLICIT_RESOURCE_CAPS.has(c.code));
         if(caps.length||gatedCaps.length){
          const rows=caps.map(c=>`<label class="geapa-check-row"><input type="checkbox" name="inPerms" value="${esc(c.code)}" data-scope="${esc(c.areaScopeKey)}"> <span>${esc(CAPABILITY_LABELS[c.code]||c.label)}</span></label>`).join('');
          const hint=gatedCaps.length?`<p class="geapa-field-hint">Permissões que exigem escolha de recurso específico (${esc(gatedCaps.map(c=>CAPABILITY_LABELS[c.code]||c.label).join(', '))}) devem ser concedidas em Perfis e permissões após a substituição.</p>`:'';
          permSlot.innerHTML=`<fieldset><legend>Permissões delegáveis para o sucessor (opcional)</legend>${rows}${hint}</fieldset>`;
         }
        }catch{permSlot.innerHTML='<p class="geapa-field-hint">Módulo de delegações indisponível neste ambiente.</p>';}
       }
      }
     }catch(err){modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Indisponível</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p role="alert">${esc(err instanceof Error?err.message:'Falha ao carregar opções.')}</p></section>`;}
    })();
    return;
   }
  }
  const procedure=e.target.closest<HTMLElement>('[data-office-procedure]');
  if(procedure&&current){
   const found=findOfficeProcedureAction(current.items,procedure.dataset);
   if(!found||current.validUntil<=Date.now()){
    void load();
    return;
   }
   const {office,action}=found;
   if(action.type==='DIRECTOR_REPLACE'&&api){
    const check=resolveDirectorReplaceAction(office,action,current.validUntil,Date.now());
    if(!check.ok){
     closeDialog();
     void load();
     return;
    }
    closeDialog();
    const modal=document.createElement('div');modal.className='modal-backdrop geapa-board-modal';modal.hidden=true;
    modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Carregando…</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p>Consultando candidatos elegíveis e atos pendentes…</p></section>`;
    document.body.append(modal);dialog=modal;openDetailDialog(modal,()=>{modal.remove();if(dialog===modal)dialog=undefined;activeCoordCatalog=undefined;});
    void(async()=>{
     try{
      const catalog=await fetchGovCatalog(api);
      activeCoordCatalog=catalog;
      modal.innerHTML=renderCoordinatedDirectorReplaceModal(office,catalog,action);
     }catch(err){modal.innerHTML=`<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true"><header class="modal-topbar"><h2>Indisponível</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header><p role="alert">${esc(err instanceof Error?err.message:'Falha ao carregar opções.')}</p></section>`;}
    })();
    return;
   }
   queueProcedureContext(action);closeDialog();location.hash='/admin/gestao-institucional/governance';
   return;
  }
  const hb=e.target.closest<HTMLElement>('[data-board-history-detail]'),hc=e.target.closest<HTMLElement>('[data-board-history-card]');if(hc&&current&&(hb||!e.target.closest('button,a,input,select,summary'))){if(current.validUntil<=Date.now())return;const b=current.history?.records.find(b=>b.id===hc.dataset.boardHistoryCard);if(b){closeDialog();const m=document.createElement('div');m.className='modal-backdrop';m.hidden=true;m.innerHTML=boardHistoryDetail(b,{asOf:current.history?.asOf||current.asOf});document.body.append(m);dialog=m;openDetailDialog(m,()=>{m.remove();if(dialog===m)dialog=undefined;});}return;}if(e.target.closest('[data-board-refresh]')){void load();return;}const button=e.target.closest<HTMLElement>('[data-board-detail]'),card=e.target.closest<HTMLElement>('[data-board-office]');if(!card?.closest('#placeholder-content')||(!button&&(e.target.closest('button,a,input,select,summary')||window.getSelection()?.toString())))return;const value=button?.dataset.boardDetail??card.dataset.boardOffice;if(value!==undefined&&/^\d+$/.test(value)){if(!button)card.querySelector<HTMLElement>('[data-board-detail]')?.focus();showDetails(Number(value));}
 });
 document.addEventListener('submit',e=>{
  if(!(e.target instanceof HTMLFormElement))return;
  const api=(window as unknown as {PortalGeapaApi?:GovApi}).PortalGeapaApi;
  if(e.target.matches('[data-advisor-update-form]')){
   e.preventDefault();const form=e.target,fb=form.querySelector<HTMLElement>('[data-advisor-update-feedback]');if(!fb||!api)return;
   const f=new FormData(form),fn=form.dataset.fn||'',person=form.dataset.person||'',board=form.dataset.board||'',endDate=String(f.get('endDate')||'').trim(),purpose=String(f.get('purpose')||'').trim(),duties=String(f.get('duties')||'').trim(),attrs=f.getAll('attributions').map(String).filter(Boolean);
   fb.textContent='Conferindo alterações e delegações dependentes…';
   void(async()=>{try{
    const g=await fetchGovCatalog(api);
    const prev=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_ADVISOR_UPDATE',id:'',expectedRevision:g.revision,expectedRecordRevision:0,reason:'',update:{boardId:board,personId:person,functionId:fn,endDate,attributions:attrs,...(purpose?{purpose}:{}),...(duties?{duties}:{})}}})});
    if(!prev.ok||!prev.data?.request)throw Error(prev.message||'Não foi possível conferir a atualização.');
    fb.innerHTML=`<div class="geapa-preview-box"><p class="geapa-preserve-lines">${esc(prev.data.preview?.value||'Confira a atualização.')}</p><button type="button" class="primary-button" data-advisor-update-confirm>Confirmar atualização</button></div>`;
    const btn=fb.querySelector<HTMLButtonElement>('[data-advisor-update-confirm]');
    if(btn)btn.onclick=async()=>{btn.disabled=true;try{const exec=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'execute',payload:prev.data!.request})});if(!exec.ok||exec.data?.state!=='COMPLETED')throw Error(exec.message||'Falha ao salvar atualização.');closeDialog();await load();}catch(err){fb.textContent=err instanceof Error?err.message:'Falha na operação.';}};
   }catch(err){fb.textContent=err instanceof Error?err.message:'Falha na conferência.';}})();
   return;
  }
  if(e.target.matches('[data-advisor-replace-form]')){
   e.preventDefault();const form=e.target,fb=form.querySelector<HTMLElement>('[data-advisor-replace-feedback]');if(!fb||!api)return;
   const f=new FormData(form),val=(k:string)=>String(f.get(k)||'').trim();
   const outFn=form.dataset.fn||'',outPerson=form.dataset.outPerson||'',board=form.dataset.board||'',respFn=form.dataset.resp||'',scope=form.dataset.scope||'';
   const inPerson=val('inPersonId'),inLink=val('inLinkId'),inStart=val('inStartDate'),inEnd=val('inEndDate'),outEnd=val('outEndDate'),outReason=val('outReason'),outNote=val('outReasonNote'),intReason=val('interventionReason');
   const inAttrs=f.getAll('inAttributions').map(String).filter(Boolean);
   const inPerms=f.getAll('inPerms').map(String).filter(Boolean);
   const unsupportedPerm=inPerms.find(c=>EXPLICIT_RESOURCE_CAPS.has(c));
   if(unsupportedPerm){
    fb.innerHTML=`<p role="alert">${esc('Esta permissão ('+(CAPABILITY_LABELS[unsupportedPerm]||unsupportedPerm)+') exige recurso específico e deve ser concedida em Perfis e permissões após a substituição.')}</p>`;
    return;
   }
   const caller=activeCoordCatalog?.procedureOptions?.callerPersonId||'';
   const existingPending=caller?readCoordJournal(board,caller):null;
   if(existingPending){
    fb.innerHTML=`<p role="alert">${esc(coordPendingConflictMessage(existingPending))}</p>`;
    return;
   }
   fb.textContent='Validando elegibilidade, vínculo e disponibilidade do sucessor antes da saída…';
   void(async()=>{
    try{
     const pre=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_REPLACE_PRECHECK',boardId:board,mode:'ADVISOR_REPLACE',outgoing:{personId:outPerson,functionId:outFn,endDate:outEnd,reason:outReason,...(outReason==='OTHER'?{reasonNote:outNote}:{})},incoming:{personId:inPerson,linkId:inLink,responsibleFunctionId:respFn,startDate:inStart,endDate:inEnd,...(inAttrs.length?{attributions:inAttrs}:{})},reason:intReason}})});
     if(!pre.ok)throw Error(pre.message||'Não foi possível validar a substituição do assessor.');
     const journal:CoordReplacementJournal={
      schemaVersion:'geapa-coord-replace-v2',mode:'ADVISOR_REPLACE',callerPersonId:caller,boardId:board,
      outPersonId:outPerson,outFunctionId:outFn,outEndDate:outEnd,outReason,...(outNote?{outReasonNote:outNote}:{}),...(intReason?{interventionReason:intReason}:{}),
      respFunctionId:respFn,scopeKey:scope,inPersonId:inPerson,inLinkId:inLink,inStartDate:inStart,inEndDate:inEnd,inAttributions:inAttrs,
      requestedCaps:[...inPerms],pendingCaps:[...inPerms],
      step1RecordId:'',step1Enacted:false,step2RecordId:'',step2Enacted:false,step2FunctionId:'',savedAt:Date.now()
     };
     fb.innerHTML=`<div class="geapa-preview-box"><strong>Conferência conjunta aprovada</strong><p>Saída: ${esc(outFn)} em ${esc(date(outEnd))} (delegações dependentes revogadas; zero transferência automática).</p><p>Entrada: ${esc(inPerson)} de ${esc(date(inStart))} até ${esc(date(inEnd))}${inPerms.length?' · '+inPerms.length+' permissão(ões) selecionada(s)':' · sem permissões adicionais'}.</p><button type="button" class="primary-button" data-coord-confirm>Confirmar substituição coordenada</button></div>`;
     const cBtn=fb.querySelector<HTMLButtonElement>('[data-coord-confirm]');
     if(cBtn)cBtn.onclick=()=>void executeCoordSequence(api,journal,fb,cBtn,async()=>{closeDialog();await load();});
    }catch(err){
     fb.innerHTML=`<p role="alert">${esc(err instanceof Error?err.message:'Pré-validação recusada antes da efetivação.')}</p>`;
    }
   })();
   return;
  }
  if(e.target.matches('[data-director-replace-form]')){
   e.preventDefault();const form=e.target,fb=form.querySelector<HTMLElement>('[data-director-replace-feedback]');if(!fb||!api)return;
   const f=new FormData(form),val=(k:string)=>String(f.get(k)||'').trim();
   const outPerson=form.dataset.outPerson||'',outFn=(form.dataset.outFn||'').trim(),board=form.dataset.board||'',boardEnd=form.dataset.boardEnd||'',roleId=form.dataset.role||'',existingExitId=form.dataset.exitId||'';
   if(!outFn||!outPerson||!board||!current||current.validUntil<=Date.now()){
    fb.innerHTML='<p role="alert">Contexto da função vigente ausente ou expirado. Atualizando consulta para revalidar antes de prosseguir.</p>';
    void load();
    return;
   }
   const inPerson=val('inPersonId'),inLink=val('inLinkId'),inStart=val('inStartDate'),inEnd=val('inEndDate'),outEnd=existingExitId?(form.dataset.outEndDate||''):val('outEndDate'),outReason=val('outReason');
   const dateCheck=validateDirectorReplaceDates({outEndDate:outEnd,inStartDate:inStart,inEndDate:inEnd,boardEnd,existingExit:Boolean(existingExitId)});
   if(!dateCheck.ok){
    fb.innerHTML=`<p role="alert">${esc(dateCheck.message||'Intervalo de datas inválido para substituição de cargo diretivo.')}</p>`;
    return;
   }
   const caller=activeCoordCatalog?.procedureOptions?.callerPersonId||'';
   const existingPending=caller?readCoordJournal(board,caller):null;
   if(existingPending){
    fb.innerHTML=`<p role="alert">${esc(coordPendingConflictMessage(existingPending))}</p>`;
    return;
   }
   fb.textContent='Validando exclusividade, elegibilidade, matrícula e disponibilidade do sucessor antes da saída…';
   void(async()=>{
    try{
     const outgoing=existingExitId?{existingExitId,personId:outPerson,functionId:outFn}:{personId:outPerson,functionId:outFn,endDate:outEnd,reasonCode:'REPLACEMENT',reason:outReason};
     const pre=await api.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase:'preview',payload:{action:'BP_REPLACE_PRECHECK',boardId:board,mode:'DIRECTOR_REPLACE',outgoing,incoming:{personId:inPerson,linkId:inLink,roleId,startDate:inStart,endDate:inEnd},reason:''}})});
     if(!pre.ok)throw Error(pre.message||'Não foi possível validar a substituição do ocupante.');
     const journal:CoordReplacementJournal={
      schemaVersion:'geapa-coord-replace-v2',mode:'DIRECTOR_REPLACE',callerPersonId:caller,boardId:board,
      outPersonId:outPerson,outFunctionId:outFn,outEndDate:outEnd,outReason,outReasonCode:'REPLACEMENT',...(existingExitId?{existingExitId}:{}),
      roleId,inPersonId:inPerson,inLinkId:inLink,inStartDate:inStart,inEndDate:inEnd,
      requestedCaps:[],pendingCaps:[],
      step1RecordId:existingExitId,step1Enacted:Boolean(existingExitId),step2RecordId:'',step2Enacted:false,step2FunctionId:'',savedAt:Date.now()
     };
     fb.innerHTML=`<div class="geapa-preview-box"><strong>Conferência conjunta aprovada</strong><p>Saída: ${existingExitId?'renúncia já registrada preservada ('+esc(existingExitId)+', término em '+esc(date(outEnd))+')':'dispensa administrativa em '+esc(date(outEnd))}.</p><p>Entrada: ${esc(inPerson)} de ${esc(date(inStart))} até ${esc(date(inEnd))}.</p><button type="button" class="primary-button" data-coord-confirm>Confirmar substituição coordenada</button></div>`;
     const cBtn=fb.querySelector<HTMLButtonElement>('[data-coord-confirm]');
     if(cBtn)cBtn.onclick=()=>void executeCoordSequence(api,journal,fb,cBtn,async()=>{closeDialog();await load();});
    }catch(err){
     fb.innerHTML=`<p role="alert">${esc(err instanceof Error?err.message:'Pré-validação recusada antes da efetivação.')}</p>`;
    }
   })();
  }
 });
 document.addEventListener('portal:act-session-cleared',()=>{generation++;clearVolatileCoordMemory();purgeCoordJournals();clear();if(['diretoria-competencias','historico-diretorias'].includes((window as PortalWindow).PortalGeapaNavigation?.getRotaAtual()||''))document.getElementById('placeholder-content')?.replaceChildren();});
 watchManifestationRestoration({container:()=>document.getElementById('placeholder-content'),isCurrent:()=>['diretoria-competencias','historico-diretorias'].includes((window as PortalWindow).PortalGeapaNavigation?.getRotaAtual()||''),onRestore:()=>{void load();}});
}
