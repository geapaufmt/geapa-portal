import {mountAccountBinding} from './account-binding.mjs';
import {esc,statusBadge,statusToneFor,formatDatePtBr,card,fact,detailHeader,detailSection,detailFacts,techDetails} from './design-system.mjs';
import {type TenurePresentation,tenureCard,institutionalLinks} from './institutional-tenure.mjs';
export type PersonRelation={id:string;type:string;label:string;startDate:string|null;endDate:string|null};
export type PersonFunction={roleKey:string;group?:string;startDate:string;endDate:string|null};
export type DirectoryPerson={idPessoa:string;displayLabel:string;state?:string;categories?:string[];functions?:PersonFunction[];relations?:PersonRelation[];history?:{links:{id:string;type:string;startDate:string;endDate:string|null}[];functions:PersonFunction[]};presentation?:TenurePresentation;privateFieldsAvailable?:boolean};
const labels:Record<string,string>={MEMBER:'Membros',EGRESS:'Egressos',ACADEMIC:'Colaboradores acadêmicos',EXTERNAL:'Participantes externos',UNCLASSIFIED:'Relação a conferir',MEMBRO_EFETIVO:'Membro efetivo',MEMBRO_INGRESSANTE:'Membro ingressante',MEMBRO_EM_ESPERA:'Membro em espera',SUSPENSO:'Suspenso',DESLIGADO:'Desligado',EGRESSO:'Egresso',SEM_VINCULO:'Sem vínculo de membro vigente',PRESIDENTE:'Presidente',VICE_PRESIDENTE:'Vice-Presidente',DIRETOR_ADMINISTRATIVO:'Diretoria Administrativa',DIRETOR_RECURSOS_HUMANOS:'Diretoria de Recursos Humanos',TESOUREIRO:'Diretoria Financeira',DIRETOR_COMUNICACAO:'Diretoria de Comunicação',DIRETOR_EXTENSAO:'Diretoria de Extensão',COORDINATOR:'Coordenação',ACADEMIC_COLLABORATOR:'Colaboração acadêmica',EXTERNAL_PARTICIPANT:'Participação externa',PROFESSOR:'Professor',ADVISOR:'Orientador',SPEAKER:'Palestrante'};
export const personLabel=(value:string)=>labels[value]||value.replaceAll('_',' ');
const date=(v:string|null)=>formatDatePtBr(v,'Não informado');
export function peopleCards(items:DirectoryPerson[]):string {
 return '<div class="geapa-record-grid">'+items.map(p=>card({id:p.idPessoa,title:p.displayLabel,titleAttribute:'data-admin-member-detail',headHtml:p.state?statusBadge(personLabel(p.state),statusToneFor(p.state,'tenure')):'',factsHtml:fact('Relações',(p.categories||[]).map(personLabel).join(' · ')||'Não classificadas')+(p.functions?.length?fact('Funções',p.functions.map(f=>personLabel(f.roleKey)).join(' · ')):''),footerHtml:'<button type="button" class="secondary-button compact-button" data-admin-member-detail="'+esc(p.idPessoa)+'">Ver pessoa</button>'})).join('')+'</div>';
}
export function peopleDetail(p:DirectoryPerson):string {
 const refTech=techDetails('Referência técnica',[['Identificador da pessoa',p.idPessoa]]);
 if(p.presentation?.schemaVersion==='member-tenure-presentation-v1'){
  const view=p.presentation,current=view.tenures.filter(t=>t.status==='CURRENT'),previous=view.tenures.filter(t=>t.status==='ENDED'),other=view.tenures.filter(t=>!['CURRENT','ENDED'].includes(t.status));
  const section=(title:string,rows:typeof current)=>rows.length?detailSection(title,rows.map(t=>tenureCard(t,personLabel)).join('')):'';
  const relations=(p.relations||[]).map(r=>detailFacts([['Relação',r.label||personLabel(r.type)],...(r.startDate?[['Início documentado',date(r.startDate)] as [string,string]]:[]),...(r.endDate?[['Término documentado',date(r.endDate)] as [string,string]]:[])])).join('');
  return detailHeader(p.idPessoa,[...(p.state?[personLabel(p.state)]:[]),...(p.categories||[]).map(personLabel)])+(view.links?.length?detailSection('Vínculo com o GEAPA',institutionalLinks(view.links,personLabel)):'')+section('Atuação atual',current)+section('Exercícios previstos ou sem vigência atual',other)+section('Histórico de atuação',previous)+(relations?detailSection('Relações complementares',relations):'')+refTech;
 }
 const relationHtml=(p.relations||[]).map(r=>detailFacts([['Relação',r.label||personLabel(r.type)],['Início documentado',date(r.startDate)],['Término documentado',date(r.endDate)]])).join('');
 const functions=(p.functions||[]).map(f=>detailFacts([['Função',personLabel(f.roleKey)],['Início',date(f.startDate)],['Término documentado',date(f.endDate)]])).join('');
 const history=p.history?detailSection('Histórico institucional',p.history.links.map(v=>detailFacts([['Vínculo',personLabel(v.type)],['Início',date(v.startDate)],['Término',date(v.endDate)]])).join('')+p.history.functions.map(f=>detailFacts([['Função',personLabel(f.roleKey)],['Início',date(f.startDate)],['Término',date(f.endDate)]])).join('')):'';
 return detailHeader(p.idPessoa,(p.categories||[]).map(personLabel))+detailSection('Identidade',detailFacts([['Nome',p.displayLabel],['Situação do vínculo',p.state?personLabel(p.state):null]]))+(relationHtml?detailSection('Relações documentadas',relationHtml):'<p class="geapa-detail-note">Nenhuma relação complementar disponível nesta consulta. Isso não significa ausência de cadastro.</p>')+(functions?detailSection('Funções atuais',functions):'')+history+refTech+detailSection('Cadastro e atuação','<p>Contatos, documentos e demais dados privados dependem de consulta específica autorizada. Indicadores de apresentações, frequência e acesso não são inferidos a partir do vínculo.</p>');
}
export function peopleFilters(values:Record<string,string>,options:{states?:string[];roles?:string[]}):string {
 const select=(name:string,label:string,rows:string[])=>'<label><span>'+esc(label)+'</span><select name="'+name+'"><option value="">'+(name==='category'?'Todas as pessoas':'Todos')+'</option>'+rows.map(v=>'<option value="'+esc(v)+'"'+(values[name]===v?' selected':'')+'>'+esc(personLabel(v))+'</option>').join('')+'</select></label>';
 return select('category','Categoria',['MEMBER','EGRESS','ACADEMIC','EXTERNAL','UNCLASSIFIED'])+select('state','Situação',options.states||[])+select('role','Função',options.roles||[]);
}
declare global {interface Window {PortalPeople: {cards:typeof peopleCards;detail:typeof peopleDetail;filters:typeof peopleFilters;accounts:typeof mountAccountBinding};}}
if(typeof window!=='undefined')window.PortalPeople={cards:peopleCards,detail:peopleDetail,filters:peopleFilters,accounts:mountAccountBinding};
