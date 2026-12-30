import {esc,statusBadge,statusToneFor,formatDatePtBr,detailFacts,detailSection} from './design-system.mjs';
import {formatTenureDuration,resolveTenureTemporalState,renderTransitionNote,type TenureDuration,type TenureEndKind,type TenureTransitionMarker} from './institutional-tenure.mjs';
export type HistoricalFunction={occupationId?:string;cancelled?:boolean;termId?:string|null;personId:string;name:string;functionId:string;linkId:string;roleId:string;roleName:string;roleKey:string;group:string;scopeKey?:string|null;startDate:string;endDate:string|null;endDatePlanned?:string|null;endDateReal?:string|null;revision:number};
export type HistoricalOccupation={occupationId:string;explicit:boolean;sourceKind?:string;personId?:string;name?:string;roleId?:string;roleName?:string;roleKey?:string;group?:string;scopeKey?:string|null;startDate:string;endDate:string|null;endDatePlanned?:string|null;endDateReal?:string|null;endKind?:TenureEndKind;duration?:TenureDuration|null;status?:string;hasTransitionalExtension?:boolean;transition?:TenureTransitionMarker|null;segmentIds?:string[];segments:HistoricalFunction[];cancelledSegments?:HistoricalFunction[]};
export type BoardTransitionInfo={applicable:boolean;applied:boolean;documentedBoardEndDate:string;regimentalEndDate:string;verificationDate:string;transitionalWindowStart:string;transitionalWindowEnd:string;transitionalDays:number;countTransitionalDaysInLimit:boolean};
export type CompositionChange={date:string;enactedDate?:string|null;effectiveDate?:string|null;resultingPeriod?:{startDate?:string|null;endDate?:string|null}|null;kind:string;label:string;roleName:string;roleKey:string;group:string;scopeKey?:string|null;personName?:string|null;source:'PROCEDURE'|'RECORD_DATE'};
export type HistoricalBoard={asOf?:string;occupations?:HistoricalOccupation[];id:string;name:string;startDate:string;endDate:string;revision:number;status:'PLANNED'|'ENDED'|'CURRENT';slogan:string|null;presidents:string[];directors:number;advisors:number;directorExercises?:number;advisorExercises?:number;totalExercises?:number;regimentoTransition?:BoardTransitionInfo|null;compositionChanges?:CompositionChange[];functions:HistoricalFunction[];terms:{associationId:string;id:string;name:string;startDate:string;endDate:string}[];documents:{kind:string;label:string;url:string;sha256:string}[];issues:string[]};
export type BoardHistory={schemaVersion:'board-history-v1';asOf?:string;validUntil:number;records:HistoricalBoard[];notice:string};
export type BoardHistoryRenderOptions={showTechnicalAudit?:boolean;asOf?:string|number|null|undefined};
const states:Record<string,string>={PLANNED:'Planejada',ENDED:'Encerrada',CURRENT:'Em exercício'};
const date=(s:string|null)=>formatDatePtBr(s,'Não documentado');
const roleOrder=['PRESIDENTE','VICE_PRESIDENTE','DIRETOR_ADMINISTRATIVO','SECRETARIO_GERAL','SECRETARIO_EXECUTIVO','DIRETOR_RECURSOS_HUMANOS','DIRETOR_FINANCEIRO','TESOUREIRO','DIRETOR_COMUNICACAO','DIRETOR_EXTENSAO','DIRETOR_EVENTOS','DIRETOR_TEMPORARIO'];
const roleRank=(k:string)=>{const i=roleOrder.indexOf(k);return i<0?99:i;};
const areaLabels:Record<string,string>={
 PRESIDENCIA:'Presidência',
 ADMINISTRACAO:'Administração',
 RECURSOS_HUMANOS:'Recursos Humanos',
 FINANCAS:'Finanças',
 COMUNICACAO:'Comunicação',
 EXTENSAO:'Extensão',
 EVENTOS:'Eventos'
};
const fallbackRoleLabel=(roleKey:string,roleName?:string|null)=>{
 if(roleName&&roleName!==roleKey&&!/^[A-Z0-9_]+$/.test(roleName))return roleName;
 const map:Record<string,string>={
  PRESIDENTE:'Presidência',VICE_PRESIDENTE:'Vice-Presidência',
  DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de Recursos Humanos',
  DIRETOR_FINANCEIRO:'Diretoria Financeira',TESOUREIRO:'Tesouraria (Diretoria Financeira)',
  DIRETOR_COMUNICACAO:'Diretoria de Comunicação',DIRETOR_EXTENSAO:'Diretoria de Extensão',
  DIRETOR_EVENTOS:'Diretoria de Eventos',SECRETARIO_GERAL:'Secretaria Geral',
  SECRETARIO_EXECUTIVO:'Secretaria Executiva'
 };
 return map[roleKey]||roleName||roleKey.replaceAll('_',' ');
};
export type HistoryFilter={query:string;state:string};
export function filterBoardHistory(records:HistoricalBoard[],filter:HistoryFilter):HistoricalBoard[]{
 const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const query=normalize(filter.query.trim());
 return records.filter(b=>(!filter.state||b.status===filter.state)&&(!query||normalize([b.name,b.id,...b.presidents].join(' ')).includes(query)));
}
function normalizedOccupations(b:HistoricalBoard):HistoricalOccupation[]{
 const source:HistoricalOccupation[]=b.occupations||b.functions.filter(f=>!f.cancelled).map(f=>({
  occupationId:f.functionId,explicit:false,personId:f.personId,name:f.name,roleId:f.roleId,
  roleName:f.roleName,roleKey:f.roleKey,group:f.group,scopeKey:f.scopeKey??null,
  startDate:f.startDate,endDate:f.endDate,endDatePlanned:f.endDatePlanned??null,endDateReal:f.endDateReal??null,
  endKind:(f.endDateReal?'REALIZED':'PLANNED') as 'PLANNED'|'REALIZED',segments:[f]
 }));
 return source.map(o=>{
  const first=o.segments[0];
  return {
   ...o,
   personId:o.personId||first?.personId||'',
   name:o.name||first?.name||'Não informado',
   roleId:o.roleId||first?.roleId||'',
   roleName:o.roleName||first?.roleName||'',
   roleKey:o.roleKey||first?.roleKey||'',
   group:o.group||first?.group||'',
   scopeKey:o.scopeKey??first?.scopeKey??null
  };
 });
}
function countLabel(n:number,singular:string,plural:string):string{
 return `${n} ${n===1?singular:plural}`;
}
export function boardHistoryCards(data:BoardHistory|null|undefined,filter:HistoryFilter={query:'',state:''}):string{
 if(!data)return '<p role="status">O histórico ainda não está disponível nesta autorização. A consulta de cargos permanece preservada.</p>';
 const filtered=filterBoardHistory(data.records,filter);
 return `<p class="geapa-board-notice">${esc(data.notice)}</p><div class="geapa-list-toolbar geapa-list-toolbar-box"><label>Buscar gestão<input type="search" data-board-history-query value="${esc(filter.query)}"></label><label>Situação<select data-board-history-state>${[["","Todas"],["CURRENT","Em exercício"],["ENDED","Encerrada"],["PLANNED","Planejada"]].map(([value,label])=>'<option value="'+value+'"'+(filter.state===value?' selected':'')+'>'+label+'</option>').join('')}</select></label><button type="button" data-board-history-clear>Limpar filtros</button></div><div data-board-history-results><p class="geapa-results" role="status">${esc(countLabel(filtered.length,'gestão','gestões'))}</p><div class="geapa-record-grid">${filtered.map(b=>{
  const occs=normalizedOccupations(b);
  const dirEx=typeof b.directorExercises==='number'?b.directorExercises:occs.filter(o=>o.group==='DIRETORIA').length;
  const advEx=typeof b.advisorExercises==='number'?b.advisorExercises:occs.filter(o=>o.group==='ASSESSORIA').length;
  const tr=b.regimentoTransition;
  const periodLine=tr?.applicable&&!tr.applied
   ?`<p>Período regimental: ${esc(date(b.startDate))} a ${esc(date(tr.regimentalEndDate))}</p><p class="geapa-detail-note">Término documental registrado: ${esc(date(tr.documentedBoardEndDate))} (verificação de continuidade).</p>`
   :`<p>${esc(date(b.startDate))} a ${esc(date(b.endDate))}</p>`;
  return `<article class="geapa-record geapa-board-card geapa-board-history-card" data-board-history-card="${esc(b.id)}"><header class="geapa-record-head"><h3>${esc(b.name)}</h3>${statusBadge(states[b.status]||b.status,statusToneFor(b.status,'board'))}</header>${periodLine}${b.slogan?`<p>${esc(b.slogan)}</p>`:''}<p>Presidência: ${esc(b.presidents.join('; ')||'Não documentada')}</p><p>${esc(countLabel(b.directors,'diretor','diretores'))} (${esc(countLabel(dirEx,'exercício','exercícios'))}) · ${esc(countLabel(b.advisors,'assessor','assessores'))}${advEx!==b.advisors?' ('+esc(countLabel(advEx,'exercício','exercícios'))+')':''}</p><button type="button" class="secondary-button" data-board-history-detail="${esc(b.id)}" aria-haspopup="dialog">Consultar gestão</button></article>`;
 }).join('')}</div></div>`;
}
function renderExerciseCard(o:HistoricalOccupation,b:HistoricalBoard,options:BoardHistoryRenderOptions):string{
 const roleLabel=fallbackRoleLabel(o.roleKey||'',o.roleName);
 const temporal=resolveTenureTemporalState({
  status:o.status,endKind:o.endKind,startDate:o.startDate,endDate:o.endDate,endDateReal:o.endDateReal,boardStatus:b.status
 },options.asOf||b.asOf);
 const dur=formatTenureDuration(o.duration);
 const facts:[string,string][]=[
  ['Cargo histórico',roleLabel],
  ['Início',date(o.startDate)],
  [temporal.endLabel,date(o.endDate)],
  ...(dur?[['Duração',dur] as [string,string]]:[])
 ];
 const showAudit=options.showTechnicalAudit===true;
 const auditBlock=showAudit
  ?`<details class="geapa-tenure-segments"><summary>Referências técnicas (${o.segments.length})</summary>${o.explicit?`<p class="geapa-detail-note">Ocupação contínua: ${esc(o.occupationId)}</p>`:''}${o.segments.map(s=>`<p>${esc(s.functionId)}${s.linkId?' · '+esc(s.linkId):''} · ${esc(s.termId||'Sem termo semestral')} · ${esc(date(s.startDate))} a ${esc(date(s.endDate))} · rev. ${s.revision}${s.cancelled?' · Cancelado antes do exercício':''}</p>`).join('')}</details>`
  :'';
 return `<article class="geapa-record geapa-history-exercise-card"><header class="geapa-record-head"><h4>${esc(o.name||'Não informado')}</h4>${statusBadge(temporal.badgeLabel,temporal.badgeTone)}</header>${detailFacts(facts)}${renderTransitionNote(o.transition)}${auditBlock}</article>`;
}
function renderAdvisorsByArea(advisors:HistoricalOccupation[],b:HistoricalBoard,options:BoardHistoryRenderOptions):string{
 if(!advisors.length)return '<p>Nenhuma assessoria registrada nesta gestão.</p>';
 const byArea=new Map<string,HistoricalOccupation[]>();
 for(const o of advisors){
  const key=o.scopeKey||'SEM_AREA';
  if(!byArea.has(key))byArea.set(key,[]);
  byArea.get(key)!.push(o);
 }
 return [...byArea.entries()].sort(([a],[z])=>(areaLabels[a]||a).localeCompare(areaLabels[z]||z)).map(([area,rows])=>{
  rows.sort((a,z)=>a.startDate.localeCompare(z.startDate)||String(a.name||'').localeCompare(String(z.name||'')));
  const title=areaLabels[area]||(area==='SEM_AREA'?'Área não especificada':area.replaceAll('_',' '));
  return `<section class="geapa-history-area-group"><h4>${esc(title)}</h4><div class="geapa-record-grid geapa-history-exercise-grid">${rows.map(o=>renderExerciseCard(o,b,options)).join('')}</div></section>`;
 }).join('');
}
function formatCompositionDetail(c:CompositionChange):string{
 const isExt=c.kind==='ORDINARY_EXTENSION'||c.kind==='EXTRAORDINARY_EXTENSION';
 const period=c.resultingPeriod;
 const periodTxt=period?.startDate&&period?.endDate
  ?`Vigência resultante: ${date(period.startDate)} a ${date(period.endDate)}`
  :(period?.endDate?`Novo término: ${date(period.endDate)}`:'');
 const parts:string[]=[];
 if(c.source==='PROCEDURE'&&c.enactedDate)parts.push(`Efetivado em ${date(c.enactedDate)}`);
 if(isExt){
  if(periodTxt)parts.push(periodTxt);
  else if(c.effectiveDate)parts.push(`Novo término: ${date(c.effectiveDate)}`);
 }else if(c.source==='PROCEDURE'&&c.effectiveDate&&c.effectiveDate!==c.enactedDate){
  parts.push(`${c.kind==='VOLUNTARY_EXIT'||c.kind==='ADMINISTRATIVE_DISMISSAL'||c.kind==='ADVISOR_END'?'Término definido para':'Início em'} ${date(c.effectiveDate)}`);
 }else if(c.source==='RECORD_DATE'&&periodTxt&&c.kind!=='ENTRY'&&c.kind!=='EXIT'&&c.kind!=='SCHEDULED_EXIT'){
  parts.push(periodTxt);
 }
 return parts.length?`<span class="geapa-detail-note">${esc(parts.join(' · '))}</span>`:'';
}
function renderCompositionChanges(changes:CompositionChange[]|undefined):string{
 if(!changes||!changes.length)return '<p>Nenhuma alteração de composição comprovada além dos registros da própria gestão.</p>';
 return `<ul class="geapa-history-changes-list">${changes.map(c=>{
  const primaryDate=c.source==='PROCEDURE'?(c.enactedDate||c.effectiveDate||c.date):(c.effectiveDate||c.date);
  const detail=formatCompositionDetail(c);
  return `<li><span class="geapa-history-change-date">${esc(date(primaryDate))}</span> <strong>${esc(c.label)}</strong> · ${esc(fallbackRoleLabel(c.roleKey,c.roleName))}${c.personName?` — ${esc(c.personName)}`:''}${detail?' '+detail:''}</li>`;
 }).join('')}</ul>`;
}
export function boardHistoryDetail(b:HistoricalBoard,options:BoardHistoryRenderOptions={}):string{
 const occs=normalizedOccupations(b);
 const directors=occs.filter(o=>o.group==='DIRETORIA').sort((a,z)=>roleRank(a.roleKey||'')-roleRank(z.roleKey||'')||a.startDate.localeCompare(z.startDate)||String(a.name||'').localeCompare(String(z.name||'')));
 const advisors=occs.filter(o=>o.group==='ASSESSORIA');
 const dirEx=typeof b.directorExercises==='number'?b.directorExercises:directors.length;
 const advEx=typeof b.advisorExercises==='number'?b.advisorExercises:advisors.length;
 const tr=b.regimentoTransition;
 const generalFacts:[string,string][]=[
  ['Gestão',b.name],
  ['Situação',states[b.status]||b.status],
  ...(tr?.applicable
   ?[
     ['Período regimental',`${date(b.startDate)} a ${date(tr.regimentalEndDate)}`] as [string,string],
     ...(!tr.applied?[['Término documental registrado',`${date(tr.documentedBoardEndDate)} (data de verificação da continuidade)`] as [string,string]]:[])
    ]
   :[['Período institucional',`${date(b.startDate)} a ${date(b.endDate)}`] as [string,string]]),
  ['Presidência',b.presidents.join('; ')||'Não documentada'],
  ['Diretoria',`${countLabel(b.directors,'pessoa','pessoas')} · ${countLabel(dirEx,'exercício','exercícios')}`],
  ['Assessorias',`${countLabel(b.advisors,'pessoa','pessoas')} · ${countLabel(advEx,'exercício','exercícios')}`],
  ...(b.slogan?[['Lema',b.slogan] as [string,string]]:[])
 ];
 const transitionBanner=tr?.applicable&&!tr.applied
  ?`<p class="geapa-detail-note geapa-transition-note">Continuidade de 19/05 a 31/05/2027 condicionada à verificação de exercício regular em ${esc(date(tr.verificationDate))}, preservando términos individuais anteriores já definidos.</p>`
  :(tr?.applicable&&tr.applied
   ?`<p class="geapa-detail-note">Transição regimental aplicada conforme art. 43 (período de 19/05 a 31/05/2027 registrado sem consumo dos limites individuais de 18 e 6 meses).</p>`
   :'');
 const docsHtml=b.documents.map(d=>/^https:\/\/drive\.google\.com\/file\/d\/[A-Za-z0-9_-]+\/view$/.test(d.url)?`<p><a href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${esc(d.label)}</a></p>`:'').join('')||'<p>Não há documentos institucionais vinculados a esta gestão.</p>';
 return `<section class="modal-panel geapa-board-panel" role="dialog" aria-modal="true" aria-labelledby="board-history-title"><header class="modal-topbar"><div><p class="geapa-eyebrow">Histórico de Diretorias</p><h2 id="board-history-title">${esc(b.name)}</h2></div><button type="button" data-admin-modal-close aria-label="Fechar">×</button></header>`
  +detailSection('Informações gerais',detailFacts(generalFacts)+transitionBanner)
  +detailSection('Diretoria',directors.length?`<div class="geapa-record-grid geapa-history-exercise-grid">${directors.map(o=>renderExerciseCard(o,b,options)).join('')}</div>`:'<p>Composição da Diretoria ainda não vinculada.</p>')
  +detailSection('Assessorias',renderAdvisorsByArea(advisors,b,options))
  +detailSection('Alterações da composição',renderCompositionChanges(b.compositionChanges))
  +detailSection('Documentos da gestão',docsHtml)
  +'</section>';
}
