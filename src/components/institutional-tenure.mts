import {esc,statusBadge,statusToneFor,formatDatePtBr,detailFacts,detailSection} from './design-system.mjs';
export type TenureSegment={idVigencia:string;idTermo:string|null;startDate:string;endDate:string|null;status:string};
export type Tenure={id:string;sourceKind?:string;idVinculo?:string;roleKey:string;group:string;idDiretoria:string;boardName:string;boardStartDate:string;boardEndDate:string;startDate:string;endDate:string|null;status:string;responsibleDirectorName?:string|null;segments:TenureSegment[]};
export type InstitutionalLink={id:string;type:string;startDate:string;endDate:string|null;status:string;state?:string|null};
export type TenurePresentation={schemaVersion:'member-tenure-presentation-v1';asOf:string;links?:InstitutionalLink[];tenures:Tenure[]};
export type TenureRenderOptions={hideTechnicalIds?:boolean};
export const institutionalDate=(v:string|null)=>formatDatePtBr(v,'Não informado');
export const tenureStatus=(v:string)=>({CURRENT:'Em exercício',FUTURE:'Previsto',ENDED:'Encerrado',INACTIVE:'Sem exercício vigente'}[v]||'Situação a conferir');
export function tenureSegments(t:Tenure,options:TenureRenderOptions={}):string {
 const hideIds=options.hideTechnicalIds===true;
 const hasDecoupled=t.segments.some(s=>s.idTermo===null);
 const note=hideIds?'':(t.sourceKind==='CANONICAL_OCCUPATION'?'<p class="geapa-detail-note">Ocupação contínua: '+esc(t.id)+'. '+(hasDecoupled?'Os segmentos abaixo organizam o mesmo exercício.':'Os semestres abaixo organizam o mesmo exercício.')+'</p>':'');
 return note+'<details class="geapa-tenure-segments"><summary>Segmentos de exercício ('+t.segments.length+')</summary>'+t.segments.map(s=>'<div class="geapa-tenure-segment">'+detailFacts([['Semestre de Diretoria',s.idTermo??'Não vinculado a termo semestral'],['Início',institutionalDate(s.startDate)],['Término',institutionalDate(s.endDate)],['Situação temporal',tenureStatus(s.status)]])+(hideIds?'':'<small class="geapa-record-subid">Vigência: '+esc(s.idVigencia)+'</small>')+'</div>').join('')+'</details>';
}
export function tenureCard(t:Tenure,label:(v:string)=>string,options:TenureRenderOptions={}):string {
 const statusTxt=tenureStatus(t.status);
 return '<article class="geapa-tenure"><header class="geapa-record-head"><h4>'+esc(label(t.roleKey))+'</h4>'+statusBadge(statusTxt,statusToneFor(t.status,'board'))+'</header>'+detailFacts([['Gestão',t.boardName||t.idDiretoria],['Exercício individual',institutionalDate(t.startDate)+' – '+institutionalDate(t.endDate)],...(t.responsibleDirectorName?[['Diretor responsável',t.responsibleDirectorName] as [string,string]]:[])])+'<p class="geapa-detail-note">Mandato da gestão: '+esc(institutionalDate(t.boardStartDate)+' – '+institutionalDate(t.boardEndDate))+'</p>'+tenureSegments(t,options)+'</article>';
}
export function institutionalLinks(links:InstitutionalLink[],label:(v:string)=>string,options:TenureRenderOptions={}):string {
 const hideIds=options.hideTechnicalIds===true;
 return '<div class="geapa-record-grid">'+links.map(v=>{
  const badgeText=v.status==='CURRENT'?'Atual':v.status==='ENDED'?'Histórico':'Previsto';
  const badgeTone=v.status==='CURRENT'?'completed':v.status==='ENDED'?'neutral':'info';
  return '<article class="geapa-tenure geapa-institutional-link"><header class="geapa-record-head"><div><h4>'+esc(label(v.type))+'</h4>'+(hideIds?'':'<small class="geapa-link-id">Vínculo <span>'+esc(v.id)+'</span></small>')+'</div>'+statusBadge(badgeText,badgeTone)+'</header>'+detailFacts([['Situação',v.state?label(v.state):v.status==='ENDED'?'Vínculo encerrado':v.status==='FUTURE'?'Vínculo previsto':'Não informada'],['Início',institutionalDate(v.startDate)],...(v.endDate?[['Término documentado',institutionalDate(v.endDate)] as [string,string]]:[])])+'</article>';
 }).join('')+'</div>';
}
type Activity={membership:{state:string};presentation?:TenurePresentation;board:Tenure[];advisory:Tenure[];council:Tenure[];other:Tenure[];history:Tenure[];upcoming?:Tenure[]};
export function renderInstitutionalActivity(data:Activity,labels:Record<string,string>):string {
 const label=(v:string)=>labels[v]||({PRESIDENTE:'Presidência',VICE_PRESIDENTE:'Vice-Presidência',DIRETOR_EVENTOS:'Diretoria de Eventos',TESOUREIRO:'Diretoria Financeira',DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de Recursos Humanos'}[v])||v.replaceAll('_',' ');
 const sections:[string,Tenure[]][]=[['Diretoria atual',data.board],['Assessorias',data.advisory],['Conselho',data.council],['Outras funções',data.other],['Exercícios previstos ou sem vigência atual',data.upcoming||[]],['Histórico de atuação',data.history]];
 const linksHtml=data.presentation?.links?.length?detailSection('Vínculos com o GEAPA',institutionalLinks(data.presentation.links,label)):'';
 const tenuresHtml=sections.filter(([,v])=>v.length).map(([title,v])=>title==='Histórico de atuação'?'<details class="geapa-personal-history"><summary>'+esc(title)+' ('+v.length+')</summary>'+v.map(t=>tenureCard(t,label)).join('')+'</details>':detailSection(title,v.map(t=>tenureCard(t,label)).join(''))).join('');
 return linksHtml+tenuresHtml||(data.membership.state?detailSection('Atuação institucional','<p class="section-note">Nenhuma função diretiva ou de assessoria ativa registrada no momento.</p>'):'');
}
declare global {var PortalInstitutionalTenure:{activity:typeof renderInstitutionalActivity};}
if(typeof window!=='undefined')globalThis.PortalInstitutionalTenure={activity:renderInstitutionalActivity};
