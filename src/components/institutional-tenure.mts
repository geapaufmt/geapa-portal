import {esc,statusBadge,statusToneFor,formatDatePtBr,detailFacts,detailSection,type StatusTone} from './design-system.mjs';
export type TenureEndKind='PLANNED'|'SCHEDULED'|'REALIZED';
export type TenureTemporalState='FUTURE'|'CURRENT'|'CURRENT_ENDING'|'ENDED';
export type TenureDuration={months:number;residualDays:number;totalDays:number};
export type TenureTransitionMarker={eligibleByDate:boolean;applied:boolean;verificationDate:string;regimentalEndDate:string;transitionalDays?:number};
export type TenureSegment={idVigencia:string;idTermo:string|null;startDate:string;endDate:string|null;status:string;revision?:number};
export type Tenure={id:string;sourceKind?:string;idVinculo?:string;roleKey:string;roleName?:string|null;group:string;scopeKey?:string|null;idDiretoria:string;boardName:string;boardStartDate:string;boardEndDate:string;startDate:string;endDate:string|null;endDatePlanned?:string|null;endDateReal?:string|null;endKind?:TenureEndKind;duration?:TenureDuration|null;transition?:TenureTransitionMarker|null;status:string;responsibleDirectorName?:string|null;segments:TenureSegment[]};
export type InstitutionalLink={id:string;type:string;startDate:string;endDate:string|null;status:string;state?:string|null};
export type TenurePresentation={schemaVersion:'member-tenure-presentation-v1';asOf:string;links?:InstitutionalLink[];tenures:Tenure[]};
export type TenureRenderOptions={hideTechnicalIds?:boolean;showTechnicalAudit?:boolean;asOf?:string|number|null|undefined};
export const institutionalDate=(v:string|null)=>formatDatePtBr(v,'Não informado');
export function cuiabaCivilDate(ref?:string|number|null):string{
 if(typeof ref==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(ref.trim()))return ref.trim();
 const ms=typeof ref==='number'&&Number.isFinite(ref)?ref:(typeof ref==='string'&&ref.trim()?Date.parse(ref):Date.now());
 const safe=Number.isFinite(ms)?ms:Date.now();
 return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Cuiaba',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(safe));
}
export function resolveTenureTemporalState(
 t:{status?:string|undefined;endKind?:TenureEndKind|string|undefined;startDate?:string|null|undefined;endDate?:string|null|undefined;endDateReal?:string|null|undefined;boardStatus?:string|undefined},
 refIsoDate?:string|number|null
):{state:TenureTemporalState;badgeLabel:string;badgeTone:StatusTone;endLabel:string}{
 const ref=cuiabaCivilDate(refIsoDate);
 const isIso=(v:string|null|undefined):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
 const effectiveEnd=isIso(t.endDateReal)?t.endDateReal:(isIso(t.endDate)?t.endDate:null);
 const hasFutureScheduledEnd=t.endKind==='SCHEDULED'||(isIso(t.endDateReal)&&t.endDateReal>=ref);
 if(t.status==='ENDED'||(t.boardStatus==='ENDED'&&t.status!=='FUTURE')||(effectiveEnd&&effectiveEnd<ref&&t.status!=='FUTURE'&&t.boardStatus!=='PLANNED')){
  return {state:'ENDED',badgeLabel:'Encerrado',badgeTone:statusToneFor('ENDED','board'),endLabel:'Término realizado'};
 }
 if(t.status==='FUTURE'||t.boardStatus==='PLANNED'||(isIso(t.startDate)&&t.startDate>ref)){
  return {state:'FUTURE',badgeLabel:'Exercício previsto',badgeTone:statusToneFor('FUTURE','board'),endLabel:hasFutureScheduledEnd?'Término definido':'Término previsto'};
 }
 if(hasFutureScheduledEnd){
  return {state:'CURRENT_ENDING',badgeLabel:'Em exercício · término definido',badgeTone:statusToneFor('PENDING','board'),endLabel:'Término definido'};
 }
 return {state:'CURRENT',badgeLabel:'Em exercício',badgeTone:statusToneFor('CURRENT','board'),endLabel:'Término previsto'};
}
export const tenureStatus=(v:string)=>({CURRENT:'Em exercício',CURRENT_ENDING:'Em exercício · término definido',FUTURE:'Exercício previsto',ENDED:'Encerrado',INACTIVE:'Sem exercício vigente'}[v]||'Situação a conferir');
export function formatTenureDuration(d:TenureDuration|null|undefined):string{
 if(!d||!Number.isFinite(d.totalDays)||d.totalDays<0)return '';
 const parts:string[]=[];
 if(d.months>0)parts.push(d.months+(d.months===1?' mês':' meses'));
 if(d.residualDays>0||parts.length===0)parts.push(d.residualDays+(d.residualDays===1?' dia':' dias'));
 return `${parts.join(' e ')} (${d.totalDays} ${d.totalDays===1?'dia':'dias'})`;
}
export function formatTenureEndLabel(t:{endKind?:TenureEndKind|string|undefined;endDateReal?:string|null|undefined;endDate?:string|null|undefined;startDate?:string|null|undefined;status?:string|undefined;boardStatus?:string|undefined},refIsoDate?:string|number|null):string{
 return resolveTenureTemporalState(t,refIsoDate).endLabel;
}
export function renderTransitionNote(tr:TenureTransitionMarker|null|undefined):string{
 if(!tr||!tr.eligibleByDate||tr.applied)return '';
 return `<p class="geapa-detail-note geapa-transition-note">Continuidade regimental até ${esc(institutionalDate(tr.regimentalEndDate))} condicionada à verificação de exercício regular em ${esc(institutionalDate(tr.verificationDate))}.</p>`;
}
export function tenureSegments(t:Tenure,options:TenureRenderOptions={}):string {
 // Common user-facing views stay clean: technical IDs, internal semesters and segment lists
 // are rendered ONLY when an authorized audit surface explicitly passes showTechnicalAudit: true.
 if(options.showTechnicalAudit!==true||options.hideTechnicalIds===true)return '';
 const hasDecoupled=t.segments.some(s=>s.idTermo===null);
 const note=t.sourceKind==='CANONICAL_OCCUPATION'?'<p class="geapa-detail-note">Ocupação contínua: '+esc(t.id)+'. '+(hasDecoupled?'Os segmentos abaixo organizam o mesmo exercício.':'Os semestres abaixo organizam o mesmo exercício.')+'</p>':'';
 return note+'<details class="geapa-tenure-segments"><summary>Segmentos de exercício ('+t.segments.length+')</summary>'+t.segments.map(s=>'<div class="geapa-tenure-segment">'+detailFacts([['Semestre de Diretoria',s.idTermo??'Não vinculado a termo semestral'],['Início',institutionalDate(s.startDate)],['Término',institutionalDate(s.endDate)],['Situação temporal',tenureStatus(s.status)]])+'<small class="geapa-record-subid">Vigência: '+esc(s.idVigencia)+'</small></div>').join('')+'</details>';
}
export function tenureCard(t:Tenure,label:(v:string)=>string,options:TenureRenderOptions={}):string {
 const temporal=resolveTenureTemporalState(t,options.asOf);
 const isInactive=t.status==='INACTIVE';
 const statusTxt=isInactive?tenureStatus('INACTIVE'):temporal.badgeLabel;
 const statusTone=isInactive?statusToneFor('INACTIVE','board'):temporal.badgeTone;
 const roleLabel=t.roleName||label(t.roleKey);
 const dur=formatTenureDuration(t.duration);
 const facts:[string,string][]=[
  ['Gestão',t.boardName||t.idDiretoria],
  ['Início',institutionalDate(t.startDate)],
  [temporal.endLabel,institutionalDate(t.endDate)],
  ...(dur?[['Duração',dur] as [string,string]]:[]),
  ...(t.responsibleDirectorName?[['Diretor responsável',t.responsibleDirectorName] as [string,string]]:[])
 ];
 return '<article class="geapa-tenure"><header class="geapa-record-head"><h4>'+esc(roleLabel)+'</h4>'+statusBadge(statusTxt,statusTone)+'</header>'+detailFacts(facts)+renderTransitionNote(t.transition)+tenureSegments(t,options)+'</article>';
}
export function institutionalLinks(links:InstitutionalLink[],label:(v:string)=>string,options:TenureRenderOptions={}):string {
 const showIds=options.showTechnicalAudit===true&&options.hideTechnicalIds!==true;
 return '<div class="geapa-record-grid">'+links.map(v=>{
  const badgeText=v.status==='CURRENT'?'Atual':v.status==='ENDED'?'Histórico':'Previsto';
  const badgeTone=v.status==='CURRENT'?'completed':v.status==='ENDED'?'neutral':'info';
  return '<article class="geapa-tenure geapa-institutional-link"><header class="geapa-record-head"><div><h4>'+esc(label(v.type))+'</h4>'+(showIds?'<small class="geapa-link-id">Vínculo <span>'+esc(v.id)+'</span></small>':'')+'</div>'+statusBadge(badgeText,badgeTone)+'</header>'+detailFacts([['Situação',v.state?label(v.state):v.status==='ENDED'?'Vínculo encerrado':v.status==='FUTURE'?'Vínculo previsto':'Não informada'],['Início',institutionalDate(v.startDate)],...(v.endDate?[['Término documentado',institutionalDate(v.endDate)] as [string,string]]:[])])+'</article>';
 }).join('')+'</div>';
}
type Activity={membership:{state:string};presentation?:TenurePresentation;board:Tenure[];advisory:Tenure[];council:Tenure[];other:Tenure[];history:Tenure[];upcoming?:Tenure[]};
export function renderInstitutionalActivity(data:Activity,labels:Record<string,string>):string {
 const label=(v:string)=>labels[v]||({PRESIDENTE:'Presidência',VICE_PRESIDENTE:'Vice-Presidência',DIRETOR_EVENTOS:'Diretoria de Eventos',TESOUREIRO:'Diretoria Financeira',DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de Recursos Humanos',DIRETOR_COMUNICACAO:'Diretoria de Comunicação',DIRETOR_EXTENSAO:'Diretoria de Extensão',SECRETARIO_GERAL:'Secretaria Geral',SECRETARIO_EXECUTIVO:'Secretaria Executiva'}[v])||v.replaceAll('_',' ');
 const cardOpts:TenureRenderOptions={hideTechnicalIds:true,asOf:data.presentation?.asOf};
 const sections:[string,Tenure[]][]=[['Diretoria atual',data.board],['Assessorias',data.advisory],['Conselho',data.council],['Outras funções',data.other],['Exercícios previstos ou sem vigência atual',data.upcoming||[]],['Histórico de atuação',data.history]];
 const linksHtml=data.presentation?.links?.length?detailSection('Vínculos com o GEAPA',institutionalLinks(data.presentation.links,label,{hideTechnicalIds:true})):'';
 const tenuresHtml=sections.filter(([,v])=>v.length).map(([title,v])=>title==='Histórico de atuação'?'<details class="geapa-personal-history"><summary>'+esc(title)+' ('+v.length+')</summary>'+v.map(t=>tenureCard(t,label,cardOpts)).join('')+'</details>':detailSection(title,v.map(t=>tenureCard(t,label,cardOpts)).join(''))).join('');
 return linksHtml+tenuresHtml||(data.membership.state?detailSection('Atuação institucional','<p class="section-note">Nenhuma função diretiva ou de assessoria ativa registrada no momento.</p>'):'');
}
declare global {var PortalInstitutionalTenure:{activity:typeof renderInstitutionalActivity};}
if(typeof window!=='undefined')globalThis.PortalInstitutionalTenure={activity:renderInstitutionalActivity};
