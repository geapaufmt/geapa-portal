import {minuteDrafts,draftScope} from './private-drafts.mjs';
import {
 fileFields,
 mountFileFields,
 filesDetail,
 mountFileDownloads,
 normalizeDriveFileUrl,
 normalizeDriveFolderUrl,
 isDriveFolderUrl,
 computeFileSha256,
 formatFileSize,
 MAX_DOCUMENT_FILES,
 type DocumentFile
} from './institutional-document-files.mjs';
import {
 documentaryFields,
 documentaryInput,
 documentaryDetails,
 mountDocumentaryFields,
 shouldOmitDocumentaryEvidence,
 type DocumentaryEvidence,
 type NormVersionOption
} from './institutional-documentary-links.mjs';
import {
 confirmAdministrative,
 suspendProtectedDialogs,
 esc,
 icon,
 statusBadge,
 formatDatePtBr,
 techDetails,
 detailFacts,
 detailSection,
 openDetailDialog,
 closeDetailDialog
} from './design-system.mjs';
export type MinuteReference={label:string;url:string;sha256:string;targetId:string|null;evidence:string};
type TrackedReference=MinuteReference&{_refId:string};
type Person={personId:string;name:string;functions:{id:string;roleKey:string;scopeKey:string;revision:number}[]};
type MinuteImage={mime:string;base64:string;sha256:string;caption:string};
type Manifestation={action:string;personId:string;at:number;contentRevision:number;reason:string;excerpt:string};
export type MinuteAckDeadline={schemaVersion?:string;parameterId?:string;parameterRevision:number;hours:number;startedAt:number;dueAt:number;contentRevision:number;contentHash?:string;completedEarlyAt?:number|null;suspendedAt?:number|null;suspendedReason?:string|null};
export type MinuteMyStatus={presence:string|null;requiredAction:string|null;state:string;needsMyAction:boolean;authUnavailable?:boolean;priorVersionManifested?:boolean;at?:number|null;dueAt?:number|null};
export type MinuteBoardRow={personId:string;name:string;functions:{id?:string;roleKey:string;scopeKey?:string}[];presence:string|null;requiredAction:string|null;status:string;at:number|null;contentRevision:number};
export type MinuteSummary={presentTotal:number;presentSigned:number;absentTotal:number;absentAcked:number;mandatoryTotal:number;mandatoryDone:number;pendingCount:number;hasOpenCorrection?:boolean;allPresentSigned?:boolean;allAbsentAcked?:boolean;deadlineState?:string;ackDeadline?:MinuteAckDeadline|null;archiveOrigin?:string|null};
export type CatalogDeliberationProposalOption={proposalId:string;revision:number;sourceVersionId:string;targetVersionId:string;effectiveFrom:string;expiresAt:number;approvedContentHash:string;justification?:string};
export type CatalogDeliberationCatalogOption={versionId:string;revision:number;active:boolean;approvalHash:string};
export type CatalogDeliberationOptions={proposals:CatalogDeliberationProposalOption[];catalogs:CatalogDeliberationCatalogOption[]};
export type MinuteCatalogDecision={schemaVersion:'catalog-collegial-decision-v1';action:'CATALOG_ENACT'|'CATALOG_ROLLBACK';outcome:'AGENDA_ONLY'|'REJECTED'|'APPROVED';proposalId?:string;proposalRevision?:number;sourceVersionId:string;rollbackToVersionId?:string;targetVersionId:string;approvedContentHash:string;effectiveFrom?:string;expiresAt?:number};
export type Minute={documentaryState?:string;attachments?:DocumentFile[];documentaryEvidence?:DocumentaryEvidence;catalogDecision?:MinuteCatalogDecision|null;id:string;revision:number;title:string;meetingDate:string;body:string;sourceRecordId:string|null;references:MinuteReference[];actions:string[];pending:string[];myStatus?:MinuteMyStatus;manifestationBoard?:MinuteBoardRow[];summary?:MinuteSummary;versions:{contentRevision:number;record:Minute}[];minutes:{fullText?:string;documentLayoutVersion?:string;images?:MinuteImage[];number:string;meetingType:string;boardId:string;startTime:string;endTime:string;location:string;modality:string;agenda:string;decisions:string;outcomes:string;access:string;rectifiesId:string|null;state:string;contentRevision:number;writerPersonId:string;composition:{boardId:string;boardName:string;people:Person[]};attendance:{personId:string;presence:string}[];manifestations:Manifestation[];ackDeadline?:MinuteAckDeadline|null;archive:{at:number;contentHash:string;origin?:string;deadlineApplied?:MinuteAckDeadline|null;unacknowledgedAbsent?:{personId:string;name:string;functions?:{roleKey:string}[]}[]}|null}};
export type MinutesView={routineDraftSaveEnabled?:boolean;pagination?:{page:number;pages:number;total:number};documentFilesEnabled?:boolean;normativeVersions?:NormVersionOption[];catalogDeliberationOptions?:CatalogDeliberationOptions|null;delegatedMinuteView?:boolean;revision:number;canCreateMinute?:boolean;boards?:{id:string;name:string}[];records:unknown[];history:unknown[]};
type Host=Window&{PortalGeapaApi?:{apiPost:(route:string,params:{payload:string})=>Promise<{ok:boolean;data:any;message?:string}>}};
const MAX_REFERENCES=10;
const states:Record<string,string>={DRAFT:'Em redação',IN_REVIEW:'Em conferência',CORRECTIONS_REQUESTED:'Correções solicitadas',ARCHIVED:'Arquivada'};
const actions:Record<string,string>={EDIT:'Revisar em nova versão',SUBMIT:'Enviar para conferência',REQUEST_CORRECTION:'Solicitar correção',APPROVE_SIGN:'Aprovar e assinar',ACKNOWLEDGE:'Registrar ciência',OBSERVE:'Registrar observação',ARCHIVE:'Arquivar versão final'};
const stamp=(n:number)=>new Date(n).toLocaleString('pt-BR',{timeZone:'America/Cuiaba',dateStyle:'short',timeStyle:'short',hour12:false});
const roleLabels:Record<string,string>={PRESIDENTE:'Presidência',VICE_PRESIDENTE:'Vice-Presidência',DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de RH',DIRETOR_FINANCEIRO:'Diretoria Financeira',TESOUREIRO:'Tesouraria',DIRETOR_COMUNICACAO:'Diretoria de Comunicação',DIRETOR_EXTENSAO:'Diretoria de Extensão'};
const roleLabel=(k:string)=>roleLabels[k]||k.replaceAll('_',' ');
const prose=(s:string)=>'<p class="minute-prose">'+esc(s)+'</p>';
const label=(s:string)=>actions[s]||s;
function formatRemaining(dueAt:number):string{
 const diff=dueAt-Date.now();
 if(diff<=0)return 'prazo vencido';
 const hrs=Math.floor(diff/3600000),mins=Math.floor((diff%3600000)/60000);
 if(hrs>=24){const d=Math.floor(hrs/24),h=hrs%24;return `restam ${d}d${h?` ${h}h`:''}`;}
 return hrs>0?`restam ${hrs}h ${mins}min`:`restam ${Math.max(1,mins)}min`;
}
function myStatusInfo(r:Minute):{text:string;tone:'pending'|'completed'|'info'|'neutral'}|null{
 const ms=r.myStatus;
 if(!ms)return null;
 if(ms.authUnavailable)return {text:'Manifestação pendente, mas sua permissão de manifestação está indisponível ou expirada. Contate a Presidência ou Diretoria Administrativa.',tone:'pending'};
 switch(ms.state){
  case 'SIGNATURE_PENDING':return {text:'Sua assinatura está pendente',tone:'pending'};
  case 'ACK_PENDING':return {text:'Sua ciência está pendente',tone:'pending'};
  case 'NEW_VERSION_PENDING':return {text:'Nova versão aguardando sua conferência',tone:'pending'};
  case 'SIGNED':return {text:'Você já assinou esta versão',tone:'completed'};
  case 'ACKNOWLEDGED':return {text:'Você já registrou ciência',tone:'completed'};
  case 'WAITING_OTHERS':return {text:'Aguardando manifestação dos demais diretores',tone:'info'};
  case 'READY_TO_ARCHIVE':return {text:'Manifestações concluídas — pronta para arquivamento',tone:'completed'};
  case 'NOT_REGISTERED_IN_TIME':return {text:r.minutes.state==='IN_REVIEW'?'Prazo de ciência encerrado — aguardando arquivamento':'Ciência não registrada no prazo',tone:'neutral'};
  default:return null;
 }
}
function deadlineBadgeHtml(r:Minute):string{
 const s=r.summary,dl=s?.ackDeadline||r.minutes.ackDeadline;
 if(r.minutes.state==='DRAFT')return '';
 if(r.minutes.state==='ARCHIVED'){
  const orig=s?.archiveOrigin||r.minutes.archive?.origin||'MANUAL';
  return orig==='AUTOMATIC_DEADLINE_EXPIRED'
   ?statusBadge('Arquivamento automático','info')
   :statusBadge('Arquivamento manual','completed');
 }
 const st=s?.deadlineState;
 const allPresentSigned=s?s.presentSigned>=s.presentTotal&&s.presentTotal>0:true;
 if(st==='RUNNING'&&dl&&allPresentSigned)return statusBadge(`Prazo de ciência em andamento · vence ${stamp(dl.dueAt)} (${formatRemaining(dl.dueAt)})`,'info');
 if(st==='EXPIRED'&&dl)return statusBadge('Prazo encerrado — aguardando arquivamento','pending');
 if(st==='COMPLETED_EARLY')return statusBadge('Ciências concluídas antes do prazo','completed');
 if(st==='SUSPENDED')return statusBadge('Prazo suspenso por correção','pending');
 if(st==='NOT_STARTED'&&(s?.absentTotal||(r.minutes.attendance||[]).some(a=>a.presence==='ABSENT')))return statusBadge('Prazo de ciência ainda não iniciado','neutral');
 return '';
}
function progressSummaryHtml(r:Minute):string{
 if(r.minutes.state==='DRAFT')return '';
 const s=r.summary;
 const presentTotal=s?.presentTotal??(r.minutes.attendance||[]).filter(a=>a.presence==='PRESENT').length;
 const absentTotal=s?.absentTotal??(r.minutes.attendance||[]).filter(a=>a.presence==='ABSENT').length;
 const presentSigned=s?.presentSigned??(r.minutes.manifestations||[]).filter(x=>x.action==='APPROVE_SIGN'&&x.contentRevision===r.minutes.contentRevision).length;
 const absentAcked=s?.absentAcked??(r.minutes.manifestations||[]).filter(x=>x.action==='ACKNOWLEDGE'&&x.contentRevision===r.minutes.contentRevision).length;
 const dl=deadlineBadgeHtml(r);
 return `<div class="minute-progress-row"><span>Assinaturas dos presentes: <strong>${presentSigned}/${presentTotal}</strong></span>${absentTotal?`<span>Ciências dos ausentes: <strong>${absentAcked}/${absentTotal}</strong></span>`:''}${dl}</div>`;
}
function renderManifestationBoard(r:Minute):string{
 const board=r.manifestationBoard;
 if(!board||!board.length)return '';
 const statusMap:Record<string,[string,'completed'|'pending'|'info'|'neutral']>={
  COMPLETED:['Concluída','completed'],
  PENDING:['Pendente','pending'],
  NOT_REGISTERED_IN_TIME:['Ciência não registrada no prazo','neutral'],
  WAITING_REVISION:['Aguardando nova versão','pending'],
  WAITING_SUBMISSION:['Aguardando encaminhamento','neutral']
 };
 return `<div class="minute-table-wrap"><table class="minute-manifest-table"><thead><tr><th>Diretor(a)</th><th>Participação</th><th>Manifestação exigida</th><th>Situação</th><th>Data e horário</th><th>Versão</th></tr></thead><tbody>${board.map(row=>{
  const [stLabel,stTone]=statusMap[row.status]||[row.status,'neutral'];
  const part=row.presence==='PRESENT'?'Presente':row.presence==='ABSENT'?'Ausente':'—';
  const req=row.requiredAction==='APPROVE_SIGN'?'Assinar':row.requiredAction==='ACKNOWLEDGE'?'Ciência':'—';
  const roles=row.functions?.map(f=>roleLabel(f.roleKey)).join(', ');
  return `<tr><td><strong>${esc(row.name)}</strong>${roles?`<div class="minute-cell-sub">${esc(roles)}</div>`:''}</td><td>${esc(part)}</td><td>${esc(req)}</td><td>${statusBadge(stLabel,stTone)}</td><td>${row.at?esc(stamp(row.at)):'—'}</td><td>v. ${row.contentRevision}</td></tr>`;
 }).join('')}</tbody></table></div>`;
}
function safeExternalUrl(raw:string):string{
 return normalizeDriveFolderUrl(raw)||normalizeDriveFileUrl(raw)||'';
}
export function minuteRecords(v:MinutesView):Minute[]{return v.records.filter((x:any)=>x?.minutes) as Minute[];}
export function minutesCards(v:MinutesView,query='',state=''):string{
 const all=minuteRecords(v),rows=all.filter(r=>(!state||r.minutes.state===state)&&(!query||(r.title+' '+r.minutes.number).toLocaleLowerCase().includes(query.toLocaleLowerCase())));
 const minuteTone=(st:string)=>st==='ARCHIVED'?'completed':st==='IN_REVIEW'?'info':st==='CORRECTIONS_REQUESTED'?'pending':'neutral';
 return '<section class="norm-section" data-minutes-area><h2>Atas da Diretoria</h2><div class="minute-toolbar">'+(v.canCreateMinute?'<button type="button" class="primary-button" data-minute-new>Registrar ata</button>':'')+'<label '+(v.pagination?'hidden':'')+'>Situação<select data-minute-state><option value="">Todas</option>'+Object.entries(states).map(([k,n])=>`<option value="${k}" ${state===k?'selected':''}>${n}</option>`).join('')+'</select></label><details class="minute-aux-recovery"><summary>Verificação de envio</summary><button type="button" class="secondary-button compact-button" data-minute-recover>Consultar último envio</button></details></div><p class="geapa-results" role="status">'+rows.length+' ata(s) nesta página</p><div class="geapa-record-grid">'+rows.map(r=>{
  const ms=myStatusInfo(r);
  const progress=progressSummaryHtml(r);
  return `<article class="geapa-record" data-minute-card="${esc(r.id)}"><header class="geapa-record-head"><h3>${esc(r.title)}</h3>${statusBadge(states[r.minutes.state]||r.minutes.state,minuteTone(r.minutes.state))}</header><p>Ata ${esc(r.minutes.number)} · ${esc(formatDatePtBr(r.meetingDate,'Sem data'))} · versão ${r.minutes.contentRevision}</p><p>${esc(r.minutes.composition.boardName)}</p>${ms?`<p class="minute-my-status" data-tone="${ms.tone}">${statusBadge(ms.text,ms.tone)}</p>`:''}${progress}<p>${r.minutes.state==='ARCHIVED'?(r.minutes.archive?.origin==='AUTOMATIC_DEADLINE_EXPIRED'?'Arquivada automaticamente pelo sistema após o vencimento do prazo.':'Documento definitivo'):r.minutes.state==='DRAFT'?'Aguardando encaminhamento para conferência':esc(r.pending?.length?'Manifestações pendentes: '+r.pending.join(', '):'Sem manifestações obrigatórias pendentes')}</p><button type="button" class="secondary-button compact-button" data-minute-detail="${esc(r.id)}" aria-haspopup="dialog">Consultar ata</button></article>`;
 }).join('')+'</div><p data-minute-result role="status" aria-live="polite"></p></section>';
}
function renderReferenceDetailCard(x:MinuteReference):string{
 const folder=isDriveFolderUrl(x.url);
 const safeUrl=safeExternalUrl(x.url);
 const typeLabel=folder?'Pasta do Google Drive':'Arquivo do Google Drive';
 const techRows:[string,string][]=[['Link',x.url]];
 if(!folder&&x.sha256)techRows.push(['Código de integridade (SHA-256)',x.sha256]);
 return `<article class="minute-attach-row">
  <div class="minute-attach-row-main">
   <span class="minute-attach-icon">${icon(folder?'folderOpen':'externalLink',16)}</span>
   <div class="minute-attach-info">
    <strong class="minute-attach-name" title="${esc(x.label)}">${esc(x.label)}</strong>
    <div class="minute-attach-meta">
     <span>${esc(typeLabel)}</span>
     <span>·</span>
     ${statusBadge('Link externo','info')}
    </div>
    ${x.evidence?`<p class="minute-attach-subdesc" title="${esc(x.evidence)}">${esc(x.evidence)}</p>`:''}
   </div>
   <div class="minute-attach-row-actions">
    ${safeUrl?`<a class="secondary-button compact-button" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${icon('externalLink',14)}<span>Abrir</span></a>`:''}
   </div>
  </div>
  ${techDetails('Detalhes técnicos',techRows)}
 </article>`;
}
function renderReferenceFormCard(x:TrackedReference,idx:number,techOpen:boolean):string{
 const folder=isDriveFolderUrl(x.url);
 const safeUrl=safeExternalUrl(x.url);
 const typeLabel=folder?'Pasta do Drive':'Arquivo do Drive';
 return `<article class="minute-attach-row" data-minute-ref-item="${esc(x._refId)}">
  <div class="minute-attach-row-main">
   <span class="minute-attach-icon">${icon(folder?'folderOpen':'externalLink',16)}</span>
   <div class="minute-attach-info">
    <strong class="minute-attach-name" title="${esc(x.label)}">${esc(x.label)}</strong>
    <div class="minute-attach-meta">
     <span>${esc(typeLabel)}</span>
     <span>·</span>
     ${statusBadge('Link externo','info')}
    </div>
    ${x.evidence?`<p class="minute-attach-subdesc" title="${esc(x.evidence)}">${esc(x.evidence)}</p>`:''}
   </div>
   <div class="minute-attach-row-actions">
    ${safeUrl?`<a class="secondary-button compact-button" href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${icon('externalLink',14)}<span>Abrir</span></a>`:''}
    <details class="geapa-record-options minute-row-menu" data-geapa-options>
     <summary aria-label="Mais ações para ${esc(x.label)}" title="Mais ações">${icon('moreVertical',18)}</summary>
     <div class="geapa-record-options-panel" role="menu" aria-label="Ações de ${esc(x.label)}">
      <button type="button" role="menuitem" data-minute-edit-ref="${esc(x._refId)}">Editar informações</button>
      <button type="button" role="menuitem" data-minute-up-ref="${esc(x._refId)}" ${idx===0?'disabled':''}>Mover para cima</button>
      <button type="button" role="menuitem" data-minute-toggle-tech-ref="${esc(x._refId)}">${techOpen?'Ocultar detalhes técnicos':'Detalhes técnicos'}</button>
      <button type="button" role="menuitem" class="minute-menu-danger" data-minute-remove-ref="${esc(x._refId)}">Remover</button>
     </div>
    </details>
   </div>
  </div>
  <div class="minute-attach-tech" data-minute-ref-tech="${esc(x._refId)}" ${techOpen?'':'hidden'}>
   <div class="institutional-hash"><strong>Link:</strong> ${esc(x.url)}</div>
   ${!folder&&x.sha256?`<div class="institutional-hash"><strong>SHA-256:</strong> ${esc(x.sha256)}</div>`:''}
  </div>
 </article>`;
}
function driveLinkComposer():string{
 return `<div class="minute-drive-composer" data-minute-drive-composer hidden>
  <h4 data-drive-composer-title>Adicionar link do Google Drive</h4>
  <label>Link do arquivo ou pasta no Google Drive
   <input type="url" data-drive-link-url disabled placeholder="https://drive.google.com/drive/folders/… ou https://drive.google.com/file/d/…/view" maxlength="1000">
  </label>
  <div class="minute-drive-detect" data-drive-link-detect role="status" aria-live="polite"></div>
  <p class="minute-inline-error" data-drive-link-url-error role="alert" hidden></p>
  <div class="minute-subpanel" data-drive-file-integrity hidden>
   <p class="minute-inline-hint">Para vincular um arquivo individual do Drive, confirme a integridade do conteúdo com uma cópia baixada no seu dispositivo (o arquivo não é enviado ao Portal).</p>
   <div class="minute-actions-row">
    <label class="secondary-button compact-button minute-upload-trigger">${icon('fileCheck',16)}<span>Confirmar com cópia local (sem enviar)</span><input type="file" disabled class="minute-upload-input" data-drive-link-hash-file accept="application/pdf,image/png,image/jpeg,image/webp"></label>
   </div>
   <p class="minute-inline-hint" data-drive-link-hash-status role="status" aria-live="polite"></p>
   <details class="minute-subpanel" data-drive-link-manual-hash-box>
    <summary>Informar código SHA-256 manualmente</summary>
    <div class="minute-subpanel-body">
     <label>Código SHA-256 da cópia conferida<input type="text" disabled data-drive-link-hash maxlength="64" pattern="[a-f0-9]{64}" placeholder="64 caracteres hexadecimais"></label>
    </div>
   </details>
  </div>
  <label>Nome ou descrição
   <input type="text" data-drive-link-label disabled maxlength="160" placeholder="Ex.: Pasta de apresentações da reunião">
  </label>
  <label>Relação com a ata
   <textarea data-drive-link-evidence disabled maxlength="1500" placeholder="Explique o que contém o link e como se relaciona com esta ata."></textarea>
  </label>
  <p class="minute-inline-hint">O acesso ao link depende das permissões configuradas no Google Drive e não guarda cópia automática do conteúdo no Portal.</p>
  <p class="minute-inline-error" data-drive-link-error role="alert" hidden></p>
  <div class="minute-actions-row">
   <button type="button" class="primary-button compact-button" data-drive-link-save>Adicionar à ata</button>
   <button type="button" class="secondary-button compact-button" data-drive-link-cancel>Cancelar</button>
  </div>
 </div>`;
}
export function minuteDocument(r:Minute):string{
 const m=r.minutes,name=(id:string)=>m.composition.people.find(p=>p.personId===id)?.name||id;
 const ms=myStatusInfo(r);
 const boardTable=renderManifestationBoard(r);
 const attachmentsHtml=r.attachments?.length?filesDetail(r.attachments):'';
 const linksHtml=r.references?.length?`<div class="minute-attach-subhead"><h4>Links do Google Drive</h4><div class="minute-attach-list">${r.references.map(renderReferenceDetailCard).join('')}</div></div>`:'';
 const unifiedAttachments=detailSection('Anexos',(attachmentsHtml||linksHtml)?(attachmentsHtml+linksHtml):'<p>Nenhum anexo nesta ata.</p>');
 const unacked=Array.isArray(m.archive?.unacknowledgedAbsent)?m.archive.unacknowledgedAbsent:[];
 const archiveDl=m.archive?.deadlineApplied||m.ackDeadline;
 const archiveFacts:[string,string][]=[['Data',m.archive?stamp(m.archive.at):''],['Origem',m.archive?.origin==='AUTOMATIC_DEADLINE_EXPIRED'?'Arquivamento automático pelo sistema (vencimento do prazo)':'Arquivamento manual']];
 if(archiveDl)archiveFacts.push(['Prazo operacional aplicado',`${archiveDl.hours} horas corridas (parâmetro rev. ${archiveDl.parameterRevision})`],['Início do prazo',stamp(archiveDl.startedAt)],['Vencimento',stamp(archiveDl.dueAt)]);
 return '<h2>'+esc(r.title)+'</h2>'+
  (ms?`<div class="minute-status-banner" data-tone="${ms.tone}">${statusBadge(ms.text,ms.tone)}${r.myStatus?.dueAt?` <span>Vence em ${esc(stamp(r.myStatus.dueAt))} (${esc(formatRemaining(r.myStatus.dueAt))}).</span>`:''}</div>`:'')+
  progressSummaryHtml(r)+
  detailFacts([
   ['Identificação',m.number],
   ['Situação',states[m.state]||m.state],
   ['Reunião',m.meetingType+' · '+formatDatePtBr(r.meetingDate,'Sem data')],
   ['Horário',m.startTime+' – '+m.endTime+' (Cuiabá)'],
   ['Local / modalidade',m.location+' · '+({REMOTE:'Remota',PRESENTIAL:'Presencial',HYBRID:'Híbrida'}[m.modality]||m.modality)],
   ['Gestão',m.composition.boardName],
   ['Redação',name(m.writerPersonId)],
   ['Versão do texto',String(m.contentRevision)],
   ['Acesso',m.access==='COMPOSITION'?'Composição da reunião':'Diretoria da gestão']
  ])+
  (r.catalogDecision?detailSection('Deliberação colegiada estruturada de catálogo',detailFacts([
   ['Ação',r.catalogDecision.action==='CATALOG_ROLLBACK'?'Reversão de catálogo':'Promulgação de proposta'],
   ['Resultado',r.catalogDecision.outcome==='APPROVED'?'Aprovada':r.catalogDecision.outcome==='REJECTED'?'Rejeitada':'Apenas pautada'],
   ['Versão de origem',r.catalogDecision.sourceVersionId],
   ['Versão alvo',r.catalogDecision.targetVersionId],
   ...(r.catalogDecision.proposalId?[['Proposta',`${r.catalogDecision.proposalId} (rev. ${r.catalogDecision.proposalRevision})`]] as [string,string][]:[]),
   ...(r.catalogDecision.rollbackToVersionId?[['Restaurar versão',r.catalogDecision.rollbackToVersionId]] as [string,string][]:[])
  ])):'')+
  (m.fullText?detailSection('Texto integral da ata',prose(m.fullText)):'')+
  detailSection('Pauta',prose(m.agenda))+
  detailSection('Assuntos discutidos',prose(r.body))+
  detailSection('Decisões e resultados documentados',prose(m.decisions))+
  detailSection('Encaminhamentos',prose(m.outcomes))+
  (boardTable?detailSection('Quadro consolidado de manifestações',boardTable):detailSection('Composição na data da reunião',m.composition.people.map(p=>prose(p.name+' · '+p.functions.map(f=>roleLabel(f.roleKey)).join(', ')+' · '+(m.attendance.find(a=>a.personId===p.personId)?.presence==='PRESENT'?'Presente':'Ausente'))).join(''))+detailSection('Assinaturas dos presentes',m.manifestations.filter(x=>x.action==='APPROVE_SIGN'&&x.contentRevision===m.contentRevision).map(x=>prose(name(x.personId)+' · '+stamp(x.at)+' · versão '+x.contentRevision)).join('')||'<p>Nenhuma registrada nesta versão.</p>')+detailSection('Ciências dos ausentes',m.manifestations.filter(x=>x.action==='ACKNOWLEDGE'&&x.contentRevision===m.contentRevision).map(x=>prose(name(x.personId)+' · '+stamp(x.at)+' · versão '+x.contentRevision)).join('')||'<p>Nenhuma registrada nesta versão.</p>'))+
  (unacked.length?detailSection('Ciências não registradas no prazo',unacked.map(u=>prose(u.name+' · '+(u.functions||[]).map(f=>roleLabel(f.roleKey)).join(', ')+' (não registrada até o encerramento do prazo)')).join('')):'')+
  detailSection('Observações e correções',m.manifestations.filter(x=>!['APPROVE_SIGN','ACKNOWLEDGE'].includes(x.action)).map(x=>prose(label(x.action)+' · '+name(x.personId)+' · '+stamp(x.at)+(x.excerpt?'\n'+x.excerpt:'')+(x.reason?'\n'+x.reason:''))).join('')||'<p>Sem observações.</p>')+
  unifiedAttachments+
  documentaryDetails(r.documentaryEvidence)+
  (m.archive?detailSection('Arquivamento',detailFacts(archiveFacts)+(m.archive.origin==='AUTOMATIC_DEADLINE_EXPIRED'?'<p class="minute-inline-hint">Arquivamento automático efetuado pelo sistema sem criação de ciência fictícia.</p>':'')+techDetails('Detalhes técnicos',[['Hash da versão final',m.archive.contentHash],['Identificador',r.id]])):'')+
  '<p class="minute-inline-hint">Assinatura eletrônica interna, não qualificada ICP-Brasil. Aprovação do texto não equivale a voto favorável às deliberações. Publicação pública fechada.</p>';
}
const field=(name:string,title:string,value='',type='text',max=240)=>`<label>${title}<input name="${name}" type="${type}" required maxlength="${max}" value="${esc(value)}"></label>`;
const textfield=(name:string,title:string,value='',max=8000)=>`<label>${title}<textarea name="${name}" required maxlength="${max}" ${name==='reason'?'minlength="10"':''}>${esc(value)}</textarea></label>`;
export function minuteForm(v:MinutesView,r?:Minute,rectifies?:Minute):string{
 const m=r?.minutes,routine=v.routineDraftSaveEnabled===true&&!r?.sourceRecordId&&!rectifies&&!m?.rectifiesId&&(!r||r.documentaryState==='DRAFT'&&m?.state==='DRAFT');
 const canSubmitFromForm=routine&&v.canCreateMinute!==false;
 const wasSubmitted=Boolean(r&&['IN_REVIEW','CORRECTIONS_REQUESTED'].includes(r.minutes.state));
 const hasExistingAttachments=Boolean(r?.attachments?.length);
 return `<form data-minute-form>
  <p class="minute-inline-hint">${wasSubmitted?'<strong>Atenção:</strong> esta ata já foi encaminhada para conferência. Salvar uma nova versão com alterações exigirá novas manifestações dos diretores.':'O registro da ata é documental. Revisões preservam o texto anterior e exigem novas manifestações.'}</p>
  <div class="minute-grid">
   ${field('number','Número da ata',m?.number||'','text',64)}
   ${field('title','Título',r?.title||'')}
   ${field('meetingType','Tipo de reunião',m?.meetingType||'Ordinária','text',100)}
   ${field('meetingDate','Data da reunião',r?.meetingDate||'','date')}
   <label>Gestão<select name="boardId" required ${r?'disabled':''}>${!m&&(v.boards||[]).length>1?'<option value="">Selecione a gestão</option>':''}${(v.boards||[]).map(b=>`<option value="${esc(b.id)}" ${m?.boardId===b.id?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label>
   ${field('startTime','Início',m?.startTime||'','time')}
   ${field('endTime','Término',m?.endTime||'','time')}
   ${field('location','Local ou ambiente',m?.location||'','text',300)}
   <label>Modalidade<select name="modality">${[['PRESENTIAL','Presencial'],['REMOTE','Remota'],['HYBRID','Híbrida']].map(([id,n])=>`<option value="${id}" ${m?.modality===id?'selected':''}>${n}</option>`).join('')}</select></label>
   <label>Quem pode consultar<select name="access"><option value="BOARD">Diretoria da gestão</option><option value="COMPOSITION" ${m?.access==='COMPOSITION'?'selected':''}>Somente composição da reunião</option></select></label>
  </div>
  <p class="minute-inline-hint">A redação será identificada automaticamente pela conta autenticada. A composição é consultada automaticamente ao informar data e gestão válidas.</p>
  <div class="minute-actions-row">
   <button type="button" class="secondary-button" data-minute-composition>Atualizar composição da Diretoria</button>
  </div>
  <div data-minute-roster></div>
  ${textfield('agenda','Pauta',m?.agenda)}
  ${textfield('body','Assuntos discutidos',r?.body)}
  ${textfield('decisions','Decisões e resultados',m?.decisions)}
  ${textfield('outcomes','Encaminhamentos',m?.outcomes)}
  <section class="minute-section-card">
   <div class="geapa-section-head"><h3>Redação do texto integral</h3></div>
   <p class="minute-inline-hint">Revise o texto antes de encaminhar. A sugestão reúne apenas os campos preenchidos acima.</p>
   <div class="minute-actions-row">
    <button type="button" class="secondary-button compact-button" data-minute-suggest>Sugerir redação a partir dos campos</button>
   </div>
   ${textfield('fullText','Texto integral da ata',m?.fullText||'',40000)}
  </section>
  <section class="minute-section-card minute-attachments-section" data-minute-attachments-section>
   <div class="geapa-section-head"><h3>Anexos</h3></div>
   <div class="minute-quota-bar" data-minute-attach-summary role="status" aria-live="polite">Arquivos: 0 de ${MAX_DOCUMENT_FILES} · Novos envios: 0 KiB de 3,00 MiB · Links do Drive: 0 de ${MAX_REFERENCES}</div>
   ${hasExistingAttachments?'<p class="minute-inline-hint">Retirar ou substituir arquivos altera apenas esta nova versão; as versões anteriores mantêm o histórico original.</p>':''}
   ${fileFields({compactHeader:true,extraToolbarHtml:`<button type="button" class="secondary-button" data-minute-open-drive-link>${icon('externalLink',16)}<span>Adicionar link do Drive</span></button>`})}
   ${driveLinkComposer()}
   <div class="minute-attach-list" data-minute-references></div>
   <p class="minute-inline-hint" data-minute-attach-empty>Nenhum anexo adicionado.</p>
  </section>
  ${documentaryFields(v.normativeVersions||[],r?.documentaryEvidence,true)}
  ${!v.delegatedMinuteView&&v.catalogDeliberationOptions&&(v.catalogDeliberationOptions.proposals.length||v.catalogDeliberationOptions.catalogs.length)?`<fieldset class="minute-section-card" data-minute-catalog-decision>
   <legend>Deliberação colegiada de competências (opcional — apenas ata de Diretoria)</legend>
   <p class="minute-inline-hint">Vincula esta ata a uma proposta ou reversão estruturada do catálogo de competências. O texto livre nunca substitui este registro.</p>
   <div class="minute-grid">
    <label>Tipo de deliberação<select name="catalogDecisionMode"><option value="">Nenhuma deliberação de catálogo</option>${v.catalogDeliberationOptions.proposals.length?`<option value="CATALOG_ENACT"${r?.catalogDecision?.action==='CATALOG_ENACT'?' selected':''}>Promulgar proposta de catálogo</option>`:''}${v.catalogDeliberationOptions.catalogs.length>=2?`<option value="CATALOG_ROLLBACK"${r?.catalogDecision?.action==='CATALOG_ROLLBACK'?' selected':''}>Reverter catálogo para versão anterior</option>`:''}</select></label>
    <label>Resultado da deliberação<select name="catalogDecisionOutcome"><option value="AGENDA_ONLY"${r?.catalogDecision?.outcome==='AGENDA_ONLY'?' selected':''}>Apenas pautada (sem aprovação)</option><option value="REJECTED"${r?.catalogDecision?.outcome==='REJECTED'?' selected':''}>Rejeitada</option><option value="APPROVED"${r?.catalogDecision?.outcome==='APPROVED'?' selected':''}>Aprovada</option></select></label>
    ${v.catalogDeliberationOptions.proposals.length?`<label>Proposta aberta<select name="catalogDecisionProposalId"><option value="">Selecione a proposta</option>${v.catalogDeliberationOptions.proposals.map(p=>`<option value="${esc(p.proposalId)}"${r?.catalogDecision?.proposalId===p.proposalId?' selected':''}>${esc(p.proposalId)} → ${esc(p.targetVersionId)} (rev. ${p.revision})</option>`).join('')}</select></label>`:''}
    ${v.catalogDeliberationOptions.catalogs.length>=2?`<label>Versão atual (origem da reversão)<select name="catalogDecisionSourceVersionId">${v.catalogDeliberationOptions.catalogs.map(c=>`<option value="${esc(c.versionId)}"${r?.catalogDecision?.sourceVersionId===c.versionId?' selected':''}>${esc(c.versionId)} (rev. ${c.revision})</option>`).join('')}</select></label><label>Reverter para versão anterior<select name="catalogDecisionRollbackToVersionId">${v.catalogDeliberationOptions.catalogs.map(c=>`<option value="${esc(c.versionId)}"${r?.catalogDecision?.rollbackToVersionId===c.versionId?' selected':''}>${esc(c.versionId)} (rev. ${c.revision})</option>`).join('')}</select></label><label>ID da nova versão de reversão<input name="catalogDecisionTargetVersionId" type="text" maxlength="48" placeholder="Ex.: CAT_RB_V3" value="${esc(r?.catalogDecision?.action==='CATALOG_ROLLBACK'?r.catalogDecision.targetVersionId:'')}"></label>`:''}
   </div>
  </fieldset>`:''}
  <details class="minute-subpanel" ${r?.minutes.images?.length?'open':''}>
   <summary>Fotografias para o PDF da ata (opcional)</summary>
   <div class="minute-subpanel-body">
    <p class="minute-inline-hint">Até duas imagens PNG ou JPEG (65 KiB cada) inseridas diretamente no PDF final da ata.</p>
    <div class="minute-actions-row">
     <label class="secondary-button compact-button minute-upload-trigger">${icon('camera',16)}<span>Adicionar fotografia</span><input type="file" class="minute-upload-input" data-minute-image accept="image/jpeg,image/png"></label>
    </div>
    <div data-minute-images></div>
   </div>
  </details>
  ${rectifies?'<p class="minute-inline-hint">Retificação vinculada à ata '+esc(rectifies.minutes.number)+'. A ata original permanece imutável.</p>':''}
  ${routine?'<label>Observação sobre o rascunho (opcional)<textarea name="reason" minlength="10" maxlength="1000"></textarea></label>':textfield('reason','Motivo administrativo','',1000)}
  <p data-minute-feedback role="status" aria-live="polite"></p>
  <div class="minute-actions-row">
   <button type="submit" class="${canSubmitFromForm?'secondary-button':'primary-button'}" data-minute-save-mode="draft">${routine?'Salvar rascunho':'Salvar nova versão'}</button>
   ${canSubmitFromForm?'<button type="button" class="primary-button" data-minute-submit-direct>Enviar para conferência</button>':''}
  </div>
 </form>`;
}
export function mountMinutes(host:HTMLElement,v:MinutesView,reload:()=>Promise<void|boolean>,query='',receiptHost=host,initialMinuteId=''):()=>void{
 const area=document.createElement('div');area.dataset.minutesMount='';
 const anchor=host.querySelector('[data-institutional-search]');if(anchor)anchor.after(area);else host.append(area);
 let alive=true,busy=false,dialog:HTMLElement|undefined,selected:Minute|undefined,rectifies:Minute|undefined,prepared:any,roster:Person[]=[],rosterKey='',filter='',images:MinuteImage[]=[];
 let dialogKind:'detail'|'form'|'action'|'version'|''='';
 let compositionTimer:ReturnType<typeof setTimeout>|undefined;
 let compositionToken=0;
 let lastRecoveryContext:{recordId:string;action?:string}|null=null;
 let referencesState:TrackedReference[]=[];
 let nextRefSeq=0;
 const trackRef=(r:MinuteReference):TrackedReference=>({
  label:r.label,
  url:r.url,
  sha256:r.sha256||'',
  targetId:r.targetId??null,
  evidence:r.evidence,
  _refId:'ref_'+(++nextRefSeq)
 });
 const stripRef=(r:TrackedReference):MinuteReference=>({
  label:r.label,
  url:r.url,
  sha256:r.sha256||'',
  targetId:r.targetId??null,
  evidence:r.evidence
 });
 let editingRefId:string|null=null;
 let composerHashToken=0;
 let composerCanonicalFileUrl:string|null=null;
 let composerHashing=false;
 type ComposerBaseline={refId:string|null;url:string;label:string;evidence:string;sha256:string};
 let composerBaseline:ComposerBaseline|null=null;
 let composerSavedHash='';
 let composerPendingSavedHashRestore=false;
 const openRefTechIds=new Set<string>();
 const render=()=>{area.innerHTML=minutesCards(v,query,filter);};render();
 const pdfUrls:string[]=[];
 let draftKey='',savingDraft=false;
 let fileEditor:ReturnType<typeof mountFileFields>|undefined;
 let docEditor:ReturnType<typeof mountDocumentaryFields>|undefined;
 let disposeDownloads:(()=>void)|undefined;
 const isDynamicSubcontrol=(el:Element)=>Boolean(
  el.closest('[data-minute-drive-composer]')||
  el.closest('[data-minute-references]')||
  el.closest('[data-document-files]')||
  el.closest('[data-document-uploader]')||
  el.closest('[data-norm-section]')||
  el.closest('[data-minute-images]')
 );
 const syncAttachSummary=()=>{
  if(!dialog)return;
  const rows=fileEditor?.getRows()||[];
  const pending=fileEditor?.getPendingBytes()||0;
  const summary=dialog.querySelector<HTMLElement>('[data-minute-attach-summary]');
  if(summary){
   summary.textContent=`Arquivos: ${rows.length} de ${MAX_DOCUMENT_FILES} · Novos envios: ${formatFileSize(pending)} de 3,00 MiB · Links do Drive: ${referencesState.length} de ${MAX_REFERENCES}`;
  }
  const empty=dialog.querySelector<HTMLElement>('[data-minute-attach-empty]');
  if(empty)empty.hidden=rows.length>0||referencesState.length>0;
  const openBtn=dialog.querySelector<HTMLButtonElement>('[data-minute-open-drive-link]');
  if(openBtn)openBtn.disabled=referencesState.length>=MAX_REFERENCES&&editingRefId===null;
  docEditor?.syncAttachedFiles(rows.map(r=>({name:r.name,sha256:r.sha256||r.upload?.sha256||''})).filter(f=>Boolean(f.sha256)));
 };
 const renderReferences=()=>{
  const refs=dialog?.querySelector<HTMLElement>('[data-minute-references]');
  if(refs)refs.innerHTML=referencesState.map((x,i)=>renderReferenceFormCard(x,i,openRefTechIds.has(x._refId))).join('');
  syncAttachSummary();
 };
 const remember=()=>{
  const f=dialog?.querySelector<HTMLFormElement>('[data-minute-form]');
  if(!f||!draftKey||savingDraft)return;
  const fields=[...f.querySelectorAll<HTMLInputElement>('input[name],textarea[name],select[name]')]
   .filter(x=>x.type!=='file'&&!isDynamicSubcontrol(x))
   .map(x=>({name:x.name,value:x.value,checked:x.checked===true,type:x.type}));
  minuteDrafts.set(draftScope(),draftKey,{
   fields,
   references:referencesState.map(stripRef),
   images:images.map((im,i)=>({...im,caption:f.querySelector<HTMLInputElement>('[data-minute-caption="'+i+'"]')?.value||im.caption})),
   attachments:fileEditor?.snapshot(),
   documentary:docEditor?.snapshot()??null,
   revision:selected?.revision||0
  });
 };
 const close=()=>{
  remember();
  clearTimeout(compositionTimer);compositionTimer=undefined;
  compositionToken++;
  composerHashToken++;
  composerHashing=false;
  composerCanonicalFileUrl=null;
  composerBaseline=null;
  composerSavedHash='';
  composerPendingSavedHashRestore=false;
  openRefTechIds.clear();
  pdfUrls.splice(0).forEach(url=>URL.revokeObjectURL(url));
  fileEditor?.dispose();fileEditor=undefined;
  docEditor?.dispose();docEditor=undefined;
  disposeDownloads?.();disposeDownloads=undefined;
  const opened=dialog;dialog=undefined;dialogKind='';
  if(opened){closeDetailDialog(opened,true);opened.remove();}
  prepared=undefined;
  editingRefId=null;
 };
 const open=(title:string,content:string,draft=false)=>{
  close();
  dialog=document.createElement('div');
  dialog.className='modal-backdrop';
  dialog.hidden=true;
  dialog.dataset.minutesDialog='';
  if(draft)dialog.setAttribute('data-geapa-protect-draft','');
  dialog.innerHTML=`<section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="minute-title"><header class="modal-topbar"><h2 id="minute-title">${esc(title)}</h2><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header>${content}</section>`;
  document.body.append(dialog);
  const opened=dialog;
  openDetailDialog(opened,()=>{
   if(!savingDraft&&draftKey)minuteDrafts.remove(draftScope(),draftKey);
   opened.remove();
   if(dialog===opened){
    composerHashToken++;
    composerHashing=false;
    composerCanonicalFileUrl=null;
    composerBaseline=null;
    composerSavedHash='';
    composerPendingSavedHashRestore=false;
    openRefTechIds.clear();
    fileEditor?.dispose();fileEditor=undefined;
    docEditor?.dispose();docEditor=undefined;
    disposeDownloads?.();disposeDownloads=undefined;
    dialog=undefined;
    editingRefId=null;
   }
  });
  document.dispatchEvent(new CustomEvent('portal:institutional-dialog-opened'));
 };
 const call=async(phase:string,payload:unknown)=>{const r=await (window as Host).PortalGeapaApi?.apiPost('/admin/gestao-institucional/governanca/editar',{payload:JSON.stringify({phase,payload})});if(!r?.ok)throw Object.assign(Error(r?.message||'Não foi possível confirmar a operação.'),{code:(r as {errorCode?:string})?.errorCode});return r.data;};
 const describeActionReceipt=(action:string,data:any):string=>{
  const ver=data.contentRevision??selected?.minutes.contentRevision;
  const when=stamp(typeof data.at==='number'?data.at:Date.now());
  const rec=data.operationId?` Recibo: ${data.operationId}.`:'';
  if(action==='APPROVE_SIGN')return `Assinatura registrada com sucesso na versão ${ver} em ${when} (Cuiabá).${rec}`;
  if(action==='ACKNOWLEDGE')return `Ciência registrada com sucesso na versão ${ver} em ${when} (Cuiabá).${rec}`;
  if(action==='ARCHIVE')return `Ata arquivada com sucesso (versão ${ver}) em ${when} (Cuiabá).${rec}`;
  if(action==='MINUTE_SAVE_AND_SUBMIT'||action==='SUBMIT')return `Ata enviada para conferência (versão ${ver}) em ${when} (Cuiabá).${rec}`;
  if(action==='REQUEST_CORRECTION')return `Solicitação de correção registrada em ${when} (Cuiabá).${rec}`;
  if(action==='OBSERVE')return `Observação registrada em ${when} (Cuiabá).${rec}`;
  return `Operação confirmada.${rec}`;
 };
 const formatStatusReceipt=(data:any):string=>{
  if(!data||data.state==='NOT_ADMITTED')return 'Nenhum envio anterior confirmado encontrado nesta aba.';
  if(data.state!=='COMPLETED')return `Resultado ainda não confirmado (${data.state||'desconhecido'}). Aguarde antes de repetir.`;
  const matchesTarget=!lastRecoveryContext||(!data.recordId||data.recordId===lastRecoveryContext.recordId);
  if(data.recordId&&!matchesTarget){
   return `O último envio confirmado (${data.operationId}) pertence a outro registro (${data.recordId}${data.action?' · '+label(data.action):''}). Ele não confirma a operação atual.`;
  }
  if(lastRecoveryContext?.action&&data.action&&data.action!==lastRecoveryContext.action){
   return `O último envio confirmado (${data.operationId}) refere-se à ação “${label(data.action)}”, diferente da ação solicitada (${label(lastRecoveryContext.action)}).`;
  }
  return `Último envio confirmado${data.recordId?' ('+data.recordId+')':''}${data.action?' · '+label(data.action):''}${data.contentRevision?' · versão '+data.contentRevision:''}. Recibo: ${data.operationId}.`;
 };
 const renderRoster=(people:Person[],preserve:Map<string,string>=new Map())=>{
  const node=dialog?.querySelector('[data-minute-roster]');
  if(!node)return;
  node.innerHTML='<fieldset><legend>Diretoria na data da reunião</legend>'+people.map(p=>{
   const prev=preserve.get(p.personId)||selected?.minutes.attendance.find(x=>x.personId===p.personId)?.presence||'';
   return `<label>${esc(p.name)}<select data-minute-person="${esc(p.personId)}"><option value="">Informe a participação</option><option value="PRESENT" ${prev==='PRESENT'?'selected':''}>Presente</option><option value="ABSENT" ${prev==='ABSENT'?'selected':''}>Ausente</option></select></label>`;
  }).join('')+'</fieldset>';
 };
 const currentFormKey=()=>{
  const f=dialog?.querySelector<HTMLFormElement>('[data-minute-form]');
  if(!f)return '';
  return (f.querySelector<HTMLInputElement>('[name=meetingDate]')?.value||'')+'|'+(f.querySelector<HTMLSelectElement>('[name=boardId]')?.value||'');
 };
 const runComposition=async(boardId:string,meetingDate:string)=>{
  const requestedKey=meetingDate+'|'+boardId;
  const opToken=++compositionToken;
  const opened=dialog,feedback=opened?.querySelector<HTMLElement>('[data-minute-feedback]');
  if(feedback)feedback.textContent='Consultando a composição…';
  try{
   const data=await call('preview',{action:'COMPOSITION',boardId,meetingDate});
   if(!alive||opened!==dialog||opToken!==compositionToken)return;
   if(currentFormKey()!==requestedKey){scheduleAutoComposition();return;}
   const prevSel=new Map<string,string>();
   opened?.querySelectorAll<HTMLSelectElement>('[data-minute-person]').forEach(el=>{if(el.dataset.minutePerson&&el.value)prevSel.set(el.dataset.minutePerson,el.value);});
   roster=data.preview.composition.people;
   rosterKey=requestedKey;
   renderRoster(roster,prevSel);
   if(feedback)feedback.textContent='Composição conferida. Informe quem esteve presente ou ausente.';
  }catch(e){
   if(!alive||opened!==dialog||opToken!==compositionToken)return;
   if(currentFormKey()!==requestedKey){scheduleAutoComposition();return;}
   const rawMsg=e instanceof Error?e.message:'Não foi possível consultar a composição.';
   if(feedback)feedback.textContent=rawMsg;
  }
 };
 const perform=async(phase:string,payload:unknown,composition=false,direct=false,ctxAction='')=>{
  if(composition){
   const p=payload as {boardId?:string;meetingDate?:string};
   if(p?.boardId&&p?.meetingDate)await runComposition(p.boardId,p.meetingDate);
   return;
  }
  if(busy)return;busy=true;
  const opened=dialog,feedback=opened?.querySelector<HTMLElement>('[data-minute-feedback]')||area.querySelector<HTMLElement>('[data-minute-result]'),controls=[...(opened?.querySelectorAll<HTMLInputElement>('button,input,select,textarea')||[])].map(e=>({e,disabled:e.disabled}));
  opened?.setAttribute('aria-busy','true');controls.forEach(({e})=>e.disabled=true);
  if(feedback)feedback.textContent=direct?'Registrando operação…':phase==='execute'?'Registrando operação…':'Conferindo dados…';
  try{
   let data=await call(phase,payload);if(!alive||opened!==dialog)return;
   if(phase==='preview'&&direct){if(opened?.dataset.geapaSuspended==='true')throw Error('Acesso em revalidação. Seu rascunho está preservado.');prepared=data.request;data=await call('execute',prepared);phase='execute';if(!alive||opened!==dialog)return;}
   if(phase==='status'){
    if(feedback)feedback.textContent=formatStatusReceipt(data);
   }else if(phase==='preview'){
    prepared=data.request;
    if(feedback)feedback.innerHTML='<strong>Confira antes de confirmar</strong>'+prose(data.preview.value)+'<p>Esta operação não publica a ata nem executa deliberações.</p><button type="button" data-minute-confirm>Confirmar operação</button>';
   }else if(data.state==='COMPLETED'){
    lastRecoveryContext={recordId:data.recordId||selected?.id||'',action:data.action||ctxAction};
    minuteDrafts.remove(draftScope(),draftKey);draftKey='';close();
    document.dispatchEvent(new CustomEvent('portal:notifications-refresh'));
    const msg=describeActionReceipt(data.action||ctxAction,data);
    let reloadedOk=true;
    try{if(await reload()===false)reloadedOk=false;}catch{reloadedOk=false;}
    const p=document.createElement('p');p.setAttribute('role','status');
    p.textContent=reloadedOk?msg:`${msg} Atenção: a operação foi concluída no Core, mas não foi possível atualizar a listagem automaticamente. Atualize a página.`;
    receiptHost.prepend(p);
   }else if(feedback){
    feedback.textContent='Resultado ainda não confirmado ('+(data.state||'desconhecido')+'). Seu texto está preservado. Consulte o último envio antes de repetir.';
    feedback.insertAdjacentHTML('beforeend',' <button type="button" data-minute-recover>Consultar último envio</button>');
   }
  }catch(e){
   prepared=undefined;
   const rawMsg=e instanceof Error?e.message:'Falha na operação.';
   const rawCode=typeof (e as {code?:unknown})?.code==='string'?(e as {code:string}).code:'';
   const codeKey=`${rawCode} ${rawMsg}`;
   const friendly=/GRANT_REVOKED/.test(codeKey)?'Esta delegação foi revogada antes do salvamento. Nenhuma alteração foi gravada; seu texto permanece nesta tela apenas para consulta.':/GRANT_SUSPENDED/.test(codeKey)?'Esta delegação está suspensa no momento. Nenhuma alteração foi gravada.':/MINUTE_NOT_ASSIGNED/.test(codeKey)?'Esta minuta não está mais atribuída à sua conta. Nenhuma alteração foi gravada.':/MINUTE_RESTRICTED_FOR_ADVISOR/.test(codeKey)?'Esta minuta foi reclassificada como restrita à composição e não pode mais ser editada por assessoria. Nenhuma alteração foi gravada.':/GRANT_EXPIRED/.test(codeKey)?'O prazo desta delegação expirou. Nenhuma alteração foi gravada.':/NO_EFFECTIVE_CHANGE/.test(codeKey)?'Nenhuma alteração efetiva foi encontrada em relação à versão atual. Altere algum campo antes de criar nova versão.':/ACK_DEADLINE_EXPIRED/.test(codeKey)?'O prazo operacional para registrar ciência nesta versão já foi encerrado. A ata aguarda arquivamento.':/COMPOSITION_CHANGED/.test(codeKey)?'A composição histórica da Diretoria nesta data diverge da versão registrada na ata. Nenhuma alteração foi gravada; revise os vínculos ou solicite análise administrativa antes de arquivar.':/MANIFESTATIONS_PENDING/.test(codeKey)?'Ainda há manifestações obrigatórias pendentes ou uma solicitação de correção em aberto para esta versão da ata. Atualize a consulta para conferir o quadro atual.':/MINUTE_IMMUTABLE/.test(codeKey)?'Esta ata já está arquivada e não pode ser alterada. Para corrigir um texto arquivado, registre uma retificação.':/DUPLICATE_MANIFESTATION/.test(codeKey)?'Sua manifestação já foi registrada para esta versão da ata. Atualize a consulta.':rawMsg;
   const noRecover=/GRANT_REVOKED|GRANT_SUSPENDED|MINUTE_NOT_ASSIGNED|MINUTE_RESTRICTED_FOR_ADVISOR|GRANT_EXPIRED|NO_EFFECTIVE_CHANGE|ACK_DEADLINE_EXPIRED|COMPOSITION_CHANGED|MANIFESTATIONS_PENDING|MINUTE_IMMUTABLE|MINUTE_STATE_INVALID|DUPLICATE_MANIFESTATION|NOT_MEETING_DIRECTOR|ABSENT_SIGNATURE_DENIED|PRESENT_REQUIRES_SIGNATURE|CORRECTION_EXCERPT_REQUIRED/.test(codeKey);
   if(alive&&feedback){feedback.setAttribute('role','alert');feedback.textContent=friendly+(noRecover?'':' Se a confirmação foi enviada, consulte o último envio antes de repetir.');}
   if(alive&&feedback&&!noRecover)feedback.insertAdjacentHTML('beforeend',' <button type="button" data-minute-recover>Consultar último envio</button>');
  }finally{busy=false;opened?.removeAttribute('aria-busy');controls.forEach(({e,disabled})=>e.disabled=disabled);}
 };
 const scheduleAutoComposition=()=>{
  clearTimeout(compositionTimer);
  if(v.delegatedMinuteView===true)return;
  const f=dialog?.querySelector<HTMLFormElement>('[data-minute-form]');
  if(!f)return;
  const date=f.querySelector<HTMLInputElement>('[name=meetingDate]')?.value||'';
  const board=f.querySelector<HTMLSelectElement>('[name=boardId]')?.value||'';
  const key=date+'|'+board;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!board||key===rosterKey)return;
  const today=new Date(Date.now()-4*3600000).toISOString().slice(0,10);
  if(date>today)return;
  compositionTimer=setTimeout(()=>{
   if(!alive||!dialog?.contains(f))return;
   void runComposition(board,date);
  },350);
 };
 const renderDetailContent=(r:Minute)=>minuteDocument(r)+
  (r.minutes.state==='IN_REVIEW'?detailSection('Manifestações obrigatórias pendentes',prose(r.pending?.join(', ')||'Nenhuma')):'')+
  (r.myStatus?.authUnavailable?'<p class="minute-inline-error" role="alert">Sua manifestação está pendente, mas sua autorização de escrita para atas está indisponível ou expirada. Solicite renovação à Presidência ou Diretoria Administrativa.</p>':'')+
  '<div class="minute-toolbar">'+r.actions.map(a=>`<button type="button" class="${['APPROVE_SIGN','ACKNOWLEDGE','SUBMIT','ARCHIVE'].includes(a)?'primary-button':'secondary-button'}" data-minute-action="${a}">${esc(label(a))}</button>`).join('')+(r.minutes.state==='ARCHIVED'?'<button type="button" class="secondary-button" data-minute-print>Baixar PDF institucional</button>'+(v.canCreateMinute?'<button type="button" class="secondary-button" data-minute-rectify>Registrar retificação</button>':''):'')+'</div><div class="minute-pdf-result" data-minute-pdf-result hidden></div><details><summary>Histórico das versões anteriores</summary>'+(r.versions||[]).map((x,i)=>`<button type="button" class="secondary-button compact-button" data-minute-version="${i}">Consultar versão ${x.contentRevision}</button>`).join('')+'</details>';
 const show=(r:Minute)=>{
  selected=r;
  lastRecoveryContext={recordId:r.id};
  open('Ata '+r.minutes.number,renderDetailContent(r));
  dialogKind='detail';
  if(dialog)disposeDownloads=mountFileDownloads(dialog,r,call);
 };
 const renderImages=()=>{
  const node=dialog?.querySelector('[data-minute-images]');
  if(node)node.innerHTML=images.map((im,i)=>`<div class="minute-attach-card"><label>Legenda da fotografia ${i+1}<input data-minute-caption="${i}" required maxlength="500" value="${esc(im.caption)}"></label><button type="button" class="secondary-button compact-button" data-minute-remove-image="${i}">Remover fotografia ${i+1}</button></div>`).join('');
 };
 const setComposerHashStatus=(comp:HTMLElement,text:string,isWarn=false)=>{
  const st=comp.querySelector<HTMLElement>('[data-drive-link-hash-status]');
  if(!st)return;
  st.textContent=text;
  st.classList.toggle('minute-inline-error',isWarn&&Boolean(text));
 };
 const syncComposerDetection=()=>{
  const comp=dialog?.querySelector<HTMLElement>('[data-minute-drive-composer]');
  if(!comp)return;
  const raw=(comp.querySelector<HTMLInputElement>('[data-drive-link-url]')?.value||'').trim();
  const detect=comp.querySelector<HTMLElement>('[data-drive-link-detect]');
  const urlErr=comp.querySelector<HTMLElement>('[data-drive-link-url-error]');
  const integrity=comp.querySelector<HTMLElement>('[data-drive-file-integrity]');
  const hashEl=comp.querySelector<HTMLInputElement>('[data-drive-link-hash]');
  const hadFileOrHash=Boolean(composerCanonicalFileUrl||composerHashing||hashEl?.value.trim());
  const folder=raw?normalizeDriveFolderUrl(raw):null;
  const file=raw&&!folder?normalizeDriveFileUrl(raw):null;
  if(file!==composerCanonicalFileUrl){
   composerHashToken++;
   composerHashing=false;
   composerPendingSavedHashRestore=false;
   if(hashEl)hashEl.value='';
   if(file&&hadFileOrHash){
    setComposerHashStatus(comp,'O link do arquivo foi alterado. Confirme novamente a integridade usando a cópia local do novo arquivo.',true);
   }else{
    setComposerHashStatus(comp,'');
   }
   composerCanonicalFileUrl=file;
  }
  if(!raw){
   if(detect)detect.innerHTML='';
   if(urlErr){urlErr.hidden=true;urlErr.textContent='';}
   if(integrity)integrity.hidden=true;
   return;
  }
  if(folder){
   if(detect)detect.innerHTML=statusBadge('Pasta do Google Drive identificada','completed');
   if(urlErr){urlErr.hidden=true;urlErr.textContent='';}
   if(integrity)integrity.hidden=true;
  }else if(file){
   if(detect)detect.innerHTML=statusBadge('Arquivo do Google Drive identificado','info');
   if(urlErr){urlErr.hidden=true;urlErr.textContent='';}
   if(integrity)integrity.hidden=false;
  }else{
   if(detect)detect.innerHTML='';
   if(urlErr){
    urlErr.hidden=false;
    urlErr.textContent='Informe um link válido de pasta (/drive/folders/…) ou arquivo (/file/d/…/view) do Google Drive.';
   }
   if(integrity)integrity.hidden=true;
  }
 };
 const setComposerEnabled=(comp:HTMLElement,enabled:boolean)=>{
  comp.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea').forEach(el=>{el.disabled=!enabled;});
 };
 const readComposerValues=(comp:HTMLElement)=>({
  url:(comp.querySelector<HTMLInputElement>('[data-drive-link-url]')?.value||'').trim(),
  label:(comp.querySelector<HTMLInputElement>('[data-drive-link-label]')?.value||'').trim(),
  evidence:(comp.querySelector<HTMLTextAreaElement>('[data-drive-link-evidence]')?.value||'').trim(),
  sha256:(comp.querySelector<HTMLInputElement>('[data-drive-link-hash]')?.value||'').trim()
 });
 const composerIsDirty=():boolean=>{
  const comp=dialog?.querySelector<HTMLElement>('[data-minute-drive-composer]');
  if(!comp||comp.hidden)return false;
  if(composerHashing)return true;
  const cur=readComposerValues(comp);
  const base=composerBaseline||{refId:editingRefId,url:'',label:'',evidence:'',sha256:''};
  return cur.url!==base.url||cur.label!==base.label||cur.evidence!==base.evidence||cur.sha256!==base.sha256;
 };
 const composerHasPendingChanges=():boolean=>composerIsDirty();
 const syncComposerDirtyAttr=()=>{
  if(composerIsDirty())dialog?.setAttribute('data-geapa-dirty','true');
 };
 const confirmComposerDiscard=async(message?:string):Promise<boolean>=>{
  if(!composerIsDirty()||!dialog)return true;
  const opened=dialog;
  const ok=await confirmAdministrative({
   title:'Descartar alterações no link do Drive?',
   message:message||'Há alterações ainda não salvas neste link do Google Drive. Se continuar, elas serão perdidas.',
   confirmLabel:'Descartar alterações',
   cancelLabel:'Continuar editando',
   parent:opened
  });
  return ok&&alive&&dialog===opened;
 };
 const openComposer=(refId:string|null=null)=>{
  const comp=dialog?.querySelector<HTMLElement>('[data-minute-drive-composer]');
  if(!comp)return;
  composerHashToken++;
  composerHashing=false;
  composerPendingSavedHashRestore=false;
  editingRefId=refId;
  const existing=refId!==null?referencesState.find(r=>r._refId===refId):undefined;
  const existingFileUrl=existing?normalizeDriveFileUrl(existing.url):null;
  composerCanonicalFileUrl=existingFileUrl;
  const initialHash=existingFileUrl?(existing?.sha256||''):'';
  composerSavedHash=initialHash;
  composerBaseline={
   refId,
   url:(existing?.url||'').trim(),
   label:(existing?.label||'').trim(),
   evidence:(existing?.evidence||'').trim(),
   sha256:initialHash.trim()
  };
  const title=comp.querySelector<HTMLElement>('[data-drive-composer-title]');
  const saveBtn=comp.querySelector<HTMLButtonElement>('[data-drive-link-save]');
  const urlEl=comp.querySelector<HTMLInputElement>('[data-drive-link-url]');
  const labelEl=comp.querySelector<HTMLInputElement>('[data-drive-link-label]');
  const evEl=comp.querySelector<HTMLTextAreaElement>('[data-drive-link-evidence]');
  const hashEl=comp.querySelector<HTMLInputElement>('[data-drive-link-hash]');
  const errEl=comp.querySelector<HTMLElement>('[data-drive-link-error]');
  const manualBox=comp.querySelector<HTMLDetailsElement>('[data-drive-link-manual-hash-box]');
  setComposerEnabled(comp,true);
  if(title)title.textContent=existing?'Editar link do Google Drive':'Adicionar link do Google Drive';
  if(saveBtn)saveBtn.textContent=existing?'Salvar alterações':'Adicionar à ata';
  if(urlEl)urlEl.value=existing?.url||'';
  if(labelEl)labelEl.value=existing?.label||'';
  if(evEl)evEl.value=existing?.evidence||'';
  if(hashEl)hashEl.value=initialHash;
  if(existingFileUrl&&initialHash){
   setComposerHashStatus(comp,'Código de integridade preservado para este arquivo do Drive.');
  }else{
   setComposerHashStatus(comp,'');
  }
  if(errEl){errEl.hidden=true;errEl.textContent='';}
  if(manualBox)manualBox.open=false;
  comp.hidden=false;
  syncComposerDetection();
  urlEl?.focus();
 };
 const closeComposer=()=>{
  const comp=dialog?.querySelector<HTMLElement>('[data-minute-drive-composer]');
  composerHashToken++;
  composerHashing=false;
  composerCanonicalFileUrl=null;
  composerBaseline=null;
  composerSavedHash='';
  composerPendingSavedHashRestore=false;
  editingRefId=null;
  if(comp){
   comp.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea').forEach(el=>{el.value='';});
   const detect=comp.querySelector<HTMLElement>('[data-drive-link-detect]');
   const urlErr=comp.querySelector<HTMLElement>('[data-drive-link-url-error]');
   const errEl=comp.querySelector<HTMLElement>('[data-drive-link-error]');
   const integrity=comp.querySelector<HTMLElement>('[data-drive-file-integrity]');
   const manualBox=comp.querySelector<HTMLDetailsElement>('[data-drive-link-manual-hash-box]');
   if(detect)detect.innerHTML='';
   if(urlErr){urlErr.hidden=true;urlErr.textContent='';}
   if(errEl){errEl.hidden=true;errEl.textContent='';}
   setComposerHashStatus(comp,'');
   if(integrity)integrity.hidden=true;
   if(manualBox)manualBox.open=false;
   setComposerEnabled(comp,false);
   comp.hidden=true;
  }
  syncAttachSummary();
 };
 const saveComposer=()=>{
  const comp=dialog?.querySelector<HTMLElement>('[data-minute-drive-composer]');
  if(!comp)return;
  const errEl=comp.querySelector<HTMLElement>('[data-drive-link-error]');
  const showErr=(msg:string)=>{if(errEl){errEl.hidden=false;errEl.textContent=msg;}};
  if(composerHashing){showErr('Aguarde a conclusão do cálculo de integridade antes de adicionar o link.');return;}
  const rawUrl=(comp.querySelector<HTMLInputElement>('[data-drive-link-url]')?.value||'').trim();
  const refLabel=(comp.querySelector<HTMLInputElement>('[data-drive-link-label]')?.value||'').trim();
  const refEvidence=(comp.querySelector<HTMLTextAreaElement>('[data-drive-link-evidence]')?.value||'').trim();
  const refHash=(comp.querySelector<HTMLInputElement>('[data-drive-link-hash]')?.value||'').trim().toLowerCase();
  const folderUrl=normalizeDriveFolderUrl(rawUrl);
  const fileUrl=folderUrl?null:normalizeDriveFileUrl(rawUrl);
  if(!folderUrl&&!fileUrl){showErr('Informe um link válido de pasta (/drive/folders/…) ou arquivo (/file/d/…/view) do Google Drive.');return;}
  if(refLabel.length<3||refLabel.length>160){showErr('Informe um nome ou descrição com pelo menos 3 caracteres (máximo de 160).');return;}
  if(refEvidence.length<10||refEvidence.length>1500){showErr('Explique a relação com a ata com pelo menos 10 caracteres (máximo de 1500).');return;}
  const canonicalUrl=(folderUrl||fileUrl)!;
  const editIndex=editingRefId!==null?referencesState.findIndex(r=>r._refId===editingRefId):-1;
  if(editIndex<0&&referencesState.length>=MAX_REFERENCES){showErr(`Limite de ${MAX_REFERENCES} links externos atingido.`);return;}
  const dup=referencesState.some(r=>r._refId!==editingRefId&&safeExternalUrl(r.url)===canonicalUrl);
  if(dup){showErr('Esse link do Google Drive já foi adicionado a esta ata.');return;}
  if(fileUrl&&!/^[a-f0-9]{64}$/.test(refHash)){
   showErr('Para arquivos individuais do Drive, confirme a integridade usando uma cópia local ou informe o código SHA-256 (64 caracteres hexadecimais).');
   return;
  }
  const previous=editIndex>=0?referencesState[editIndex]:undefined;
  const previousTargetId=previous&&!folderUrl&&normalizeDriveFileUrl(previous.url)===fileUrl?previous.targetId:null;
  const next:MinuteReference={
   label:refLabel,
   url:canonicalUrl,
   sha256:folderUrl?'':refHash,
   targetId:previousTargetId,
   evidence:refEvidence
  };
  if(editIndex>=0&&previous){
   referencesState[editIndex]={...next,_refId:previous._refId};
  }else{
   referencesState.push(trackRef(next));
  }
  closeComposer();
  renderReferences();
  dialog?.setAttribute('data-geapa-dirty','true');
  prepared=undefined;
  remember();
 };
 const form=(r?:Minute,origin?:Minute)=>{
  draftKey='';selected=r;rectifies=origin;roster=[];rosterKey='';
  images=(r?.minutes.images||[]).map(x=>({...x}));
  referencesState=(r?.references||[]).map(trackRef);
  editingRefId=null;
  open(r?'Revisar ata em nova versão':origin?'Registrar retificação':'Registrar ata',minuteForm(v,r,origin),true);
  dialogKind='form';
  renderImages();
  if(v.delegatedMinuteView===true&&r?.minutes?.composition?.people?.length){
   roster=r.minutes.composition.people;
   rosterKey=r.meetingDate+'|'+r.minutes.boardId;
   renderRoster(roster);
  }
  if(dialog){
   const onMutation=()=>{syncAttachSummary();dialog?.setAttribute('data-geapa-dirty','true');prepared=undefined;remember();};
   fileEditor=mountFileFields(dialog,r?.attachments,v.documentFilesEnabled,{onChange:onMutation});
   docEditor=mountDocumentaryFields(dialog,v.normativeVersions||[],r?.documentaryEvidence,true,{onChange:onMutation});
   renderReferences();
  }
  draftKey=r?.id||('new:'+(origin?.id||''));
  const saved=minuteDrafts.get(draftScope(),draftKey);
  const f=dialog?.querySelector<HTMLFormElement>('[data-minute-form]');
  if(saved&&f){
   referencesState=(saved.references||[]).map(trackRef);
   const positions=new Map<string,number>();
   saved.fields.forEach(x=>{
    const index=positions.get(x.name)||0;positions.set(x.name,index+1);
    const input=[...f.querySelectorAll<HTMLInputElement>('input[name],textarea[name],select[name]')]
     .filter(e=>!isDynamicSubcontrol(e)&&e.name===x.name)[index];
    if(input){input.value=x.value;if(input.type==='checkbox'||input.type==='radio')input.checked=x.checked;}
   });
   images=structuredClone(saved.images||[]);
   renderImages();
   if(saved.attachments)fileEditor?.restore(saved.attachments);
   if(saved.documentary!==undefined)docEditor?.restore(saved.documentary);
   renderReferences();
   dialog?.setAttribute('data-geapa-dirty','true');
   const feedback=f.querySelector('[data-minute-feedback]');
   if(feedback)feedback.textContent='Rascunho recuperado nesta aba. Confira composição, anexos e revisão antes de enviar.';
  }
  scheduleAutoComposition();
 };
 const renewed=(event:Event)=>{
  const fresh=(event as CustomEvent).detail?.governance as MinutesView|undefined;
  if(!fresh||!alive)return;
  Object.assign(v,fresh);render();
  fileEditor?.setEnabled(Boolean(fresh.documentFilesEnabled));
  const record=selected?minuteRecords(fresh).find(r=>r.id===selected?.id):undefined;
  if(dialogKind==='detail'&&dialog&&record&&selected){
   const changed=JSON.stringify(record)!==JSON.stringify(selected);
   selected=record;
   if(changed){
    const panel=dialog.querySelector<HTMLElement>('.modal-panel');
    if(panel){
     disposeDownloads?.();disposeDownloads=undefined;
     const topbar=panel.querySelector('.modal-topbar')?.outerHTML||'';
     panel.innerHTML=topbar+renderDetailContent(record);
     disposeDownloads=mountFileDownloads(dialog,record,call);
    }
   }
   return;
  }
  const f=dialog?.querySelector('[data-minute-form]');if(!f)return;
  if(selected?(!record||!record.actions.includes('EDIT')):fresh.canCreateMinute!==true)suspendProtectedDialogs(true,'A permissão de edição não foi confirmada nesta atualização. Seu texto permanece nesta aba.');
  else if(record&&selected&&record.revision!==selected.revision){prepared=undefined;const fb=dialog?.querySelector('[data-minute-feedback]');if(fb)fb.textContent='Esta ata mudou desde a abertura. Seu texto está preservado; reabra a edição para comparar com a versão atual antes de salvar.';}
 };
 document.addEventListener('portal:institutional-view-renewed',renewed);
 const click=async(e:MouseEvent)=>{
  if(!alive||busy||!(e.target instanceof Element))return;
  const t=e.target;
  if(t.closest('[data-minute-new]')&&v.canCreateMinute){form();return;}
  if(t.closest('[data-minute-recover]')){void perform('status',{});return;}
  const b=t.closest<HTMLElement>('[data-minute-detail]'),card=t.closest<HTMLElement>('[data-minute-card]');
  if(card&&(b||!t.closest('button,a,input,select'))){const r=minuteRecords(v).find(x=>x.id===card.dataset.minuteCard);if(r)show(r);return;}
  if(!dialog)return;
  if(t.closest('[data-minute-composition]')){const date=dialog.querySelector<HTMLInputElement>('[name=meetingDate]')?.value,board=dialog.querySelector<HTMLSelectElement>('[name=boardId]')?.value;if(date&&board)void perform('preview',{action:'COMPOSITION',boardId:board,meetingDate:date},true);else dialog.querySelector('[data-minute-feedback]')!.textContent='Informe a data e a gestão antes de consultar a composição.';return;}
  if(t.closest('[data-minute-open-drive-link]')){
   const comp=dialog.querySelector<HTMLElement>('[data-minute-drive-composer]');
   if(comp&&!comp.hidden){
    if(composerIsDirty()){
     if(!await confirmComposerDiscard('Há um link do Google Drive com alterações não salvas. Deseja descartá-las para iniciar um novo link?')){
      comp.querySelector<HTMLInputElement>('[data-drive-link-url]')?.focus();
      return;
     }
    }
   }
   openComposer(null);
   return;
  }
  if(t.closest('[data-drive-link-cancel]')){
   if(composerIsDirty()&&!await confirmComposerDiscard()){
    dialog.querySelector<HTMLInputElement>('[data-drive-link-url]')?.focus();
    return;
   }
   closeComposer();
   return;
  }
  if(t.closest('[data-drive-link-save]')){saveComposer();return;}
  const upRef=t.closest<HTMLElement>('[data-minute-up-ref]');
  if(upRef){
   const refId=upRef.dataset.minuteUpRef||'';
   const idx=referencesState.findIndex(r=>r._refId===refId);
   if(idx>0){
    [referencesState[idx-1],referencesState[idx]]=[referencesState[idx]!,referencesState[idx-1]!];
    renderReferences();
    dialog.setAttribute('data-geapa-dirty','true');
    prepared=undefined;
    remember();
   }
   return;
  }
  const toggleTechRef=t.closest<HTMLElement>('[data-minute-toggle-tech-ref]');
  if(toggleTechRef){
   const refId=toggleTechRef.dataset.minuteToggleTechRef||'';
   if(refId){
    if(openRefTechIds.has(refId))openRefTechIds.delete(refId);
    else openRefTechIds.add(refId);
    renderReferences();
   }
   return;
  }
  const editRef=t.closest<HTMLElement>('[data-minute-edit-ref]');
  if(editRef){
   const refId=editRef.dataset.minuteEditRef||'';
   if(!referencesState.some(r=>r._refId===refId))return;
   const comp=dialog.querySelector<HTMLElement>('[data-minute-drive-composer]');
   if(comp&&!comp.hidden){
    if(editingRefId===refId){
     comp.querySelector<HTMLInputElement>('[data-drive-link-url]')?.focus();
     return;
    }
    if(composerIsDirty()){
     if(!await confirmComposerDiscard('Há alterações ainda não salvas no link atual. Deseja descartá-las para editar outro link?')){
      comp.querySelector<HTMLInputElement>('[data-drive-link-url]')?.focus();
      return;
     }
    }
   }
   openComposer(refId);
   return;
  }
  const remRef=t.closest<HTMLElement>('[data-minute-remove-ref]');
  if(remRef){
   const refId=remRef.dataset.minuteRemoveRef||'';
   const idx=referencesState.findIndex(r=>r._refId===refId);
   if(idx>=0){
    if(editingRefId===refId&&composerIsDirty()&&!await confirmComposerDiscard('Este link está sendo editado com alterações não salvas. Deseja descartar as alterações e removê-lo da ata?')){
     return;
    }
    referencesState.splice(idx,1);
    openRefTechIds.delete(refId);
    if(editingRefId===refId)closeComposer();
    renderReferences();
    dialog.setAttribute('data-geapa-dirty','true');
    prepared=undefined;
    remember();
   }
   return;
  }
  if(t.closest('[data-minute-submit-direct]')){
   const f=dialog.querySelector<HTMLFormElement>('[data-minute-form]');
   if(!f)return;
   if(!f.reportValidity())return;
   const val=(n:string)=>(f.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name="'+n+'"]')?.value||'').trim();
   const attendance=[...f.querySelectorAll<HTMLSelectElement>('[data-minute-person]')].map(x=>x.value);
   const presentCount=attendance.filter(x=>x==='PRESENT').length;
   const absentCount=attendance.filter(x=>x==='ABSENT').length;
   if(rosterKey!==val('meetingDate')+'|'+val('boardId')||!roster.length||attendance.some(x=>!x)){
    f.querySelector('[data-minute-feedback]')!.textContent='Consulte a Diretoria na data da reunião e informe quem esteve presente ou ausente.';
    return;
   }
   const rev=(selected?.minutes.contentRevision||0)+1;
   const dateBr=formatDatePtBr(val('meetingDate'),'Sem data');
   void confirmAdministrative({
    title:'Enviar ata para conferência?',
    message:`Ata ${val('number')} · ${dateBr} · versão ${rev}\n${presentCount} presente(s) · ${absentCount} ausente(s).\nFuturas alterações no texto gerarão nova versão e exigirão novas manifestações.`,
    confirmLabel:'Enviar para conferência',
    cancelLabel:'Continuar editando',
    parent:dialog
   }).then(ok=>{
    if(ok&&alive&&dialog?.contains(f))submitForm(f,true);
   });
   return;
  }
  if(t.closest('[data-minute-confirm]')&&prepared){void perform('execute',prepared);return;}
  if(t.closest('[data-minute-rectify]')&&selected&&v.canCreateMinute){form(undefined,selected);return;}
  const version=t.closest<HTMLElement>('[data-minute-version]');
  if(version&&selected){const old=selected.versions[Number(version.dataset.minuteVersion)];if(old){open('Versão histórica '+old.contentRevision,minuteDocument(old.record));if(dialog)disposeDownloads=mountFileDownloads(dialog,{id:selected.id,revision:selected.revision,contentRevision:old.contentRevision,attachments:old.record.attachments||[]},call);}return;}
  if(t.closest('[data-minute-print]')&&selected?.minutes.state==='ARCHIVED'){const r=selected;busy=true;const button=t.closest<HTMLButtonElement>('button');if(button)button.disabled=true;const hostBox=dialog.querySelector<HTMLElement>('[data-minute-pdf-result]');void (async()=>{try{const d=await call('document',{id:r.id,revision:r.revision});if(!alive||!dialog)return;const bytes=Uint8Array.from(atob(d.contentBase64),c=>c.charCodeAt(0)),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');if(bytes.length!==d.size||hash!==d.sha256||d.mime!=='application/pdf')throw Error('Não foi possível conferir a integridade do PDF.');const url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),a=document.createElement('a');pdfUrls.push(url);a.href=url;a.download=d.name;a.textContent='Salvar PDF conferido';a.className='primary-button';const p=document.createElement('p');p.setAttribute('role','status');p.textContent=d.legacy?'PDF gerado a partir dos campos preservados; esta ata não possui texto integral aprovado.':'PDF conferido. Use “Salvar PDF conferido” para concluir o download.';if(hostBox){hostBox.replaceChildren(a,p);hostBox.hidden=false;}else dialog.querySelector('.modal-panel')?.append(a,p);}catch(e){if(alive&&dialog){const p=document.createElement('p');p.setAttribute('role','alert');p.textContent=e instanceof Error?e.message:'Não foi possível gerar o PDF.';if(hostBox){hostBox.replaceChildren(p);hostBox.hidden=false;}else dialog.querySelector('.modal-panel')?.append(p);}}finally{busy=false;if(button)button.disabled=false;}})();return;}
  if(t.closest('[data-minute-suggest]')){const f=dialog.querySelector<HTMLFormElement>('form');if(f){const value=(n:string)=>f.querySelector<HTMLInputElement|HTMLTextAreaElement>('[name="'+n+'"]')?.value||'',target=f.querySelector<HTMLTextAreaElement>('[name=fullText]');if(target){if(target.value.trim()&&!await confirmAdministrative({title:'Substituir a redação?',message:'A sugestão usará somente os campos preenchidos. O texto atual será substituído.',confirmLabel:'Substituir redação',cancelLabel:'Manter texto',parent:dialog}))return;if(!dialog?.contains(f))return;const attendance=[...f.querySelectorAll<HTMLSelectElement>('[data-minute-person]')].map(x=>({personId:x.dataset.minutePerson,presence:x.value}));target.value=suggestMinuteNarrative({date:value('meetingDate'),start:value('startTime'),end:value('endTime'),location:value('location'),agenda:value('agenda'),body:value('body'),decisions:value('decisions'),outcomes:value('outcomes'),present:roster.filter(p=>attendance.some(a=>a.personId===p.personId&&a.presence==='PRESENT')).map(p=>p.name),absent:roster.filter(p=>attendance.some(a=>a.personId===p.personId&&a.presence==='ABSENT')).map(p=>p.name)});prepared=undefined;dialog?.setAttribute('data-geapa-dirty','true');remember();}}return;}
  const removeImage=t.closest<HTMLElement>('[data-minute-remove-image]');
  if(removeImage){images.splice(Number(removeImage.dataset.minuteRemoveImage),1);dialog?.setAttribute('data-geapa-dirty','true');prepared=undefined;renderImages();remember();return;}
  const a=t.closest<HTMLElement>('[data-minute-action]')?.dataset.minuteAction;
  if(!a||!selected?.actions.includes(a))return;
  if(a==='EDIT'){form(selected);return;}
  lastRecoveryContext={recordId:selected.id,action:a};
  if(a==='APPROVE_SIGN'){
   open('Aprovar e assinar ata',`<p><strong>Ata ${esc(selected.minutes.number)}</strong> — ${esc(selected.title)} · versão ${selected.minutes.contentRevision}</p><p>Declaro que participei da reunião e conferi a fidelidade do texto desta ata.</p><p class="minute-inline-hint">Esta assinatura eletrônica interna não equivale a voto favorável em todas as deliberações e não constitui certificação ICP-Brasil.</p><form data-minute-action-form data-action="APPROVE_SIGN"><input type="hidden" name="excerpt" value=""><input type="hidden" name="reason" value=""><p data-minute-feedback role="status" aria-live="polite"></p><div class="minute-actions-row"><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button><button type="submit" class="primary-button">Assinar ata</button></div></form>`,false);
   dialogKind='action';
   return;
  }
  if(a==='ACKNOWLEDGE'){
   open('Registrar ciência',`<p><strong>Ata ${esc(selected.minutes.number)}</strong> — ${esc(selected.title)} · versão ${selected.minutes.contentRevision}</p><p>Declaro ter tomado conhecimento do conteúdo desta ata na condição de diretor(a) ausente.</p><p class="minute-inline-hint">Este registro não altera sua ausência, não registra presença e não representa voto retroativo nas deliberações.</p><form data-minute-action-form data-action="ACKNOWLEDGE"><input type="hidden" name="excerpt" value=""><input type="hidden" name="reason" value=""><p data-minute-feedback role="status" aria-live="polite"></p><div class="minute-actions-row"><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button><button type="submit" class="primary-button">Confirmar ciência</button></div></form>`,false);
   dialogKind='action';
   return;
  }
  if(a==='ARCHIVE'){
   const unacked=selected.summary?selected.summary.absentTotal-selected.summary.absentAcked:0;
   open('Arquivar ata',`<p><strong>Ata ${esc(selected.minutes.number)}</strong> — ${esc(selected.title)} · versão ${selected.minutes.contentRevision}</p><p>${unacked>0?`O prazo de ciência encerrou com ${unacked} ausência(s) sem ciência registrada; nenhuma ciência fictícia será criada.`:'Todas as manifestações obrigatórias desta versão foram concluídas.'}</p><p class="minute-inline-hint">Após o arquivamento, esta ata torna-se imutável e qualquer ajuste futuro exigirá retificação em documento separado.</p><form data-minute-action-form data-action="ARCHIVE"><input type="hidden" name="excerpt" value=""><input type="hidden" name="reason" value=""><p data-minute-feedback role="status" aria-live="polite"></p><div class="minute-actions-row"><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button><button type="submit" class="primary-button">Arquivar ata</button></div></form>`,false);
   dialogKind='action';
   return;
  }
  if(a==='SUBMIT'){
   const presentCount=selected.minutes.attendance.filter(x=>x.presence==='PRESENT').length;
   const absentCount=selected.minutes.attendance.filter(x=>x.presence==='ABSENT').length;
   open('Enviar para conferência',`<p><strong>Ata ${esc(selected.minutes.number)}</strong> · ${esc(formatDatePtBr(selected.meetingDate,'Sem data'))} · versão ${selected.minutes.contentRevision}</p><p>${presentCount} presente(s) · ${absentCount} ausente(s).</p><p class="minute-inline-hint">Após o envio, alterações futuras no texto criarão uma nova versão e exigirão novas manifestações de todos os integrantes.</p><form data-minute-action-form data-action="SUBMIT"><input type="hidden" name="excerpt" value=""><input type="hidden" name="reason" value=""><p data-minute-feedback role="status" aria-live="polite"></p><div class="minute-actions-row"><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button><button type="submit" class="primary-button">Enviar para conferência</button></div></form>`,false);
   dialogKind='action';
   return;
  }
  open(label(a),'<p><strong>Ata '+esc(selected.minutes.number)+'</strong> — '+esc(selected.title)+' · versão '+selected.minutes.contentRevision+'</p>'+`<form data-minute-action-form data-action="${a}">`+(a==='REQUEST_CORRECTION'?textfield('excerpt','Trecho que exige correção','',1500):'<input type="hidden" name="excerpt" value="">')+textfield('reason',a==='REQUEST_CORRECTION'?'Motivo da correção':'Observação','',1500)+'<p data-minute-feedback role="status" aria-live="polite"></p><div class="minute-actions-row"><button type="button" class="secondary-button" data-admin-modal-close>Cancelar</button><button type="submit" class="primary-button">'+(a==='REQUEST_CORRECTION'?'Solicitar correção':'Registrar observação')+'</button></div></form>',true);
  dialogKind='action';
 };
 const submitForm=(f:HTMLFormElement,submitAfterSave=false)=>{
  const value=(n:string)=>(f.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name="'+n+'"]')?.value||'').trim();
  const comp=f.querySelector<HTMLElement>('[data-minute-drive-composer]');
  if(comp&&!comp.hidden){
   if(composerHasPendingChanges()){
    const msg='Há um link do Google Drive em preenchimento ou edição. Conclua em “Adicionar à ata” / “Salvar alterações” ou clique em “Cancelar” antes de salvar a ata.';
    const errEl=comp.querySelector<HTMLElement>('[data-drive-link-error]');
    if(errEl){errEl.hidden=false;errEl.textContent=msg;}
    f.querySelector('[data-minute-feedback]')!.textContent=msg;
    comp.scrollIntoView?.({block:'center'});
    comp.querySelector<HTMLButtonElement>('[data-drive-link-save]')?.focus();
    return;
   }
   closeComposer();
  }
  const key=value('meetingDate')+'|'+value('boardId'),attendance=[...f.querySelectorAll<HTMLSelectElement>('[data-minute-person]')].map(x=>({personId:x.dataset.minutePerson,presence:x.value}));
  if(rosterKey!==key||!roster.length||attendance.length!==roster.length||attendance.some(p=>!p.presence)){f.querySelector('[data-minute-feedback]')!.textContent='Consulte a Diretoria na data da reunião e informe quem esteve presente ou ausente.';return;}
  let attachments;
  try{attachments=fileEditor?.input()||[];}catch(err){f.querySelector('[data-minute-feedback]')!.textContent=(err as Error).message;return;}
  const omitDoc=shouldOmitDocumentaryEvidence(f,selected?.documentaryEvidence);
  let documentaryEvidence;
  if(!omitDoc){
   try{documentaryEvidence=documentaryInput(f,v.normativeVersions||[],selected?.documentaryEvidence);}catch(err){f.querySelector('[data-minute-feedback]')!.textContent=(err as Error).message;return;}
  }
  let catalogDecision:MinuteCatalogDecision|undefined;
  const cdMode=value('catalogDecisionMode');
  if(cdMode&&v.catalogDeliberationOptions&&!v.delegatedMinuteView){
   if(value('access')!=='BOARD'){f.querySelector('[data-minute-feedback]')!.textContent='Deliberações de catálogo exigem ata acessível à Diretoria da gestão.';return;}
   const cdOutcome=(value('catalogDecisionOutcome')||'AGENDA_ONLY') as MinuteCatalogDecision['outcome'];
   if(cdMode==='CATALOG_ENACT'){
    const pid=value('catalogDecisionProposalId');
    const prop=v.catalogDeliberationOptions.proposals.find(p=>p.proposalId===pid);
    if(!prop){f.querySelector('[data-minute-feedback]')!.textContent='Selecione uma proposta aberta para vincular à deliberação.';return;}
    catalogDecision={schemaVersion:'catalog-collegial-decision-v1',action:'CATALOG_ENACT',outcome:cdOutcome,proposalId:prop.proposalId,proposalRevision:prop.revision,sourceVersionId:prop.sourceVersionId,targetVersionId:prop.targetVersionId,approvedContentHash:prop.approvedContentHash,effectiveFrom:prop.effectiveFrom,expiresAt:prop.expiresAt};
   }else if(cdMode==='CATALOG_ROLLBACK'){
    const srcId=value('catalogDecisionSourceVersionId'),rbId=value('catalogDecisionRollbackToVersionId'),tgtId=value('catalogDecisionTargetVersionId');
    const priorCat=v.catalogDeliberationOptions.catalogs.find(c=>c.versionId===rbId);
    if(!srcId||!rbId||srcId===rbId||!tgtId||!priorCat){f.querySelector('[data-minute-feedback]')!.textContent='Informe versão atual, versão anterior distinta e ID da nova versão de reversão.';return;}
    catalogDecision={schemaVersion:'catalog-collegial-decision-v1',action:'CATALOG_ROLLBACK',outcome:cdOutcome,sourceVersionId:srcId,rollbackToVersionId:rbId,targetVersionId:tgtId,approvedContentHash:priorCat.approvalHash};
   }
  }
  const routine=v.routineDraftSaveEnabled===true&&!selected?.sourceRecordId&&!rectifies&&!selected?.minutes.rectifiesId&&(!selected||selected.documentaryState==='DRAFT'&&selected.minutes.state==='DRAFT');
  const payload:Record<string,unknown>={
   attachments,
   ...(omitDoc?{}:{documentaryEvidence}),
   ...(catalogDecision?{catalogDecision}:{}),
   ...(submitAfterSave?{submitAfterSave:true}:{}),
   id:selected?.id||'',
   expectedRevision:v.revision,
   expectedRecordRevision:selected?.revision||0,
   title:value('title'),
   meetingDate:value('meetingDate'),
   body:value('body'),
   documentaryState:'DRAFT',
   sourceRecordId:selected?.sourceRecordId||null,
   references:referencesState.map(stripRef),
   reason:value('reason'),
   minutes:{
    fullText:value('fullText'),
    documentLayoutVersion:'GEAPA_MINUTE_PDF_1',
    images:images.map((im,i)=>({...im,caption:f.querySelector<HTMLInputElement>('[data-minute-caption="'+i+'"]')?.value.trim()||''})),
    number:value('number'),
    meetingType:value('meetingType'),
    boardId:value('boardId'),
    startTime:value('startTime'),
    endTime:value('endTime'),
    location:value('location'),
    modality:value('modality'),
    agenda:value('agenda'),
    decisions:value('decisions'),
    outcomes:value('outcomes'),
    attendance,
    access:value('access'),
    rectifiesId:selected?.minutes.rectifiesId||rectifies?.id||null
   }
  };
  lastRecoveryContext={recordId:selected?.id||'',action:submitAfterSave?'MINUTE_SAVE_AND_SUBMIT':'MINUTE_SAVE'};
  void perform('preview',payload,false,routine||submitAfterSave,submitAfterSave?'MINUTE_SAVE_AND_SUBMIT':'MINUTE_SAVE');
 };
 const submit=(e:SubmitEvent)=>{
  if(!alive||busy||!(e.target instanceof HTMLFormElement)||!e.target.matches('[data-minute-form],[data-minute-action-form]'))return;
  e.preventDefault();
  const f=e.target,value=(n:string)=>(f.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[name="'+n+'"]')?.value||'').trim();
  if(f.matches('[data-minute-action-form]')){
   if(selected){
    const act=f.dataset.action||'';
    lastRecoveryContext={recordId:selected.id,action:act};
    void perform('preview',{action:act,id:selected.id,expectedRevision:v.revision,expectedRecordRevision:selected.revision,reason:value('reason'),excerpt:value('excerpt')},false,true,act);
   }
   return;
  }
  submitForm(f,false);
 };
 const fileHashChange=async(e:Event)=>{
  if(!(e.target instanceof HTMLInputElement))return;
  if(e.target.matches('[data-drive-link-hash-file]')){
   const file=e.target.files?.[0];
   e.target.value='';
   if(!file||!dialog)return;
   const comp=dialog.querySelector<HTMLElement>('[data-minute-drive-composer]');
   if(!comp||comp.hidden)return;
   const targetUrl=composerCanonicalFileUrl;
   if(!targetUrl){
    setComposerHashStatus(comp,'Informe primeiro um link válido de arquivo do Google Drive.',true);
    return;
   }
   const hi=comp.querySelector<HTMLInputElement>('[data-drive-link-hash]');
   const prevHash=(hi?.value||'').trim();
   const sameSavedFile=Boolean(editingRefId&&composerSavedHash&&targetUrl===normalizeDriveFileUrl(composerBaseline?.url||''));
   const isReplacingSaved=sameSavedFile&&(prevHash===composerSavedHash||composerPendingSavedHashRestore);
   composerPendingSavedHashRestore=isReplacingSaved;
   if(!isReplacingSaved&&prevHash&&hi)hi.value='';
   const token=++composerHashToken;
   composerHashing=true;
   dialog.setAttribute('data-geapa-dirty','true');
   setComposerHashStatus(comp,'Calculando código de integridade…');
   try{
    const sha=await computeFileSha256(file);
    if(!alive||!dialog||comp.hidden||token!==composerHashToken||targetUrl!==composerCanonicalFileUrl)return;
    const currentHi=comp.querySelector<HTMLInputElement>('[data-drive-link-hash]');
    if(currentHi)currentHi.value=sha;
    composerPendingSavedHashRestore=false;
    setComposerHashStatus(comp,`Integridade obtida de “${file.name}” (nenhum arquivo foi enviado ao Portal).`);
    syncComposerDirtyAttr();
   }catch{
    if(alive&&dialog&&!comp.hidden&&token===composerHashToken&&targetUrl===composerCanonicalFileUrl){
     const currentHi=comp.querySelector<HTMLInputElement>('[data-drive-link-hash]');
     if(isReplacingSaved&&composerSavedHash){
      if(currentHi)currentHi.value=composerSavedHash;
      composerPendingSavedHashRestore=false;
      setComposerHashStatus(comp,`Não foi possível ler o novo arquivo. O código de integridade já salvo para este link permanece válido (SHA-256 ${composerSavedHash.slice(0,12)}…); selecione outra cópia válida se desejar substituí-lo.`,true);
     }else{
      if(currentHi)currentHi.value='';
      setComposerHashStatus(comp,'Não foi possível ler o novo arquivo selecionado. O código anterior foi limpo para evitar reutilização indevida; selecione uma cópia válida.',true);
     }
    }
   }finally{
    if(token===composerHashToken)composerHashing=false;
   }
   return;
  }
  if(e.target.matches('[data-minute-image]')){
   const file=e.target.files?.[0];e.target.value='';if(!file||!dialog)return;
   const feedback=dialog.querySelector<HTMLElement>('[data-minute-feedback]');
   try{
    if(images.length>=2||file.size>67500||!['image/jpeg','image/png'].includes(file.type))throw Error('Use até duas imagens PNG ou JPEG de até 65 KiB cada.');
    const bytes=new Uint8Array(await file.arrayBuffer()),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(!alive||!dialog)return;
    images.push({mime:file.type,base64:btoa(String.fromCharCode(...bytes)),sha256,caption:''});
    prepared=undefined;renderImages();dialog.setAttribute('data-geapa-dirty','true');remember();
   }catch(err){if(feedback)feedback.textContent=err instanceof Error?err.message:'Falha ao carregar imagem.';}
  }
 };
 const change=(e:Event)=>{
  if(!(e.target instanceof Element))return;
  if(e.target.matches('[data-minute-state]')){filter=(e.target as HTMLSelectElement).value;render();return;}
  if(e.target.closest('[data-minutes-dialog]')){
   if(e.target.matches('[data-drive-link-url]'))syncComposerDetection();
   if(e.target.matches('[data-drive-link-hash]')){
    const comp=dialog?.querySelector<HTMLElement>('[data-minute-drive-composer]');
    if(comp){
     composerHashToken++;
     composerHashing=false;
     composerPendingSavedHashRestore=false;
     const val=(e.target as HTMLInputElement).value.trim();
     setComposerHashStatus(comp,val?'Código SHA-256 informado manualmente.':'');
    }
   }
   if(e.target.closest('[data-minute-drive-composer]'))syncComposerDirtyAttr();
   if(e.target.matches('[name=number]')){
    const title=dialog?.querySelector<HTMLInputElement>('[name=title]'),number=(e.target as HTMLInputElement).value.trim();
    if(title&&number&&(!title.value||title.value===title.dataset.suggestedTitle)){title.value='Ata '+number+' da Diretoria';title.dataset.suggestedTitle=title.value;}
   }
   if(e.target.matches('[name=meetingDate],[name=boardId]')){
    compositionToken++;
    roster=[];rosterKey='';
    const rosterEl=dialog?.querySelector('[data-minute-roster]');
    if(rosterEl)rosterEl.replaceChildren();
    scheduleAutoComposition();
   }
   remember();
   prepared=undefined;
   dialog?.querySelector('[data-minute-feedback]')?.replaceChildren();
  }
 };
 document.addEventListener('change',fileHashChange);
 document.addEventListener('click',click);
 document.addEventListener('submit',submit);
 document.addEventListener('input',change);
 document.addEventListener('change',change);
 if(initialMinuteId){
  const target=minuteRecords(v).find(r=>r.id===initialMinuteId);
  if(target)show(target);
 }
 return ()=>{
  remember();
  savingDraft=true;alive=false;close();savingDraft=false;
  area.remove();
  document.removeEventListener('portal:institutional-view-renewed',renewed);
  document.removeEventListener('click',click);
  document.removeEventListener('submit',submit);
  document.removeEventListener('input',change);
  document.removeEventListener('change',change);
  document.removeEventListener('change',fileHashChange);
 };
}
export function suggestMinuteNarrative(v:{date:string;start:string;end:string;location:string;agenda:string;body:string;decisions:string;outcomes:string;present:string[];absent:string[]}):string{const parts:string[]=[];if(v.date)parts.push('Em '+v.date.split('-').reverse().join('/')+(v.start?', às '+v.start:'')+(v.location?', em '+v.location:'')+', reuniu-se a Diretoria do GEAPA.');if(v.present.length)parts.push('Participaram: '+v.present.join('; ')+'.');if(v.absent.length)parts.push('Registraram-se as ausências de: '+v.absent.join('; ')+'.');if(v.agenda)parts.push('A pauta registrada foi: '+v.agenda);if(v.body)parts.push(v.body);if(v.decisions)parts.push('Decisões e resultados registrados: '+v.decisions);if(v.outcomes)parts.push('Encaminhamentos registrados: '+v.outcomes);if(v.end)parts.push('O horário de término registrado foi '+v.end+'.');return parts.join('\n\n');}
