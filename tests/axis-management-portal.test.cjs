const {test}=require('node:test'),a=require('node:assert/strict');
const ui=()=>import('../build/typescript/axis-directory.mjs');

function item(i=1,active=true){
 return {
  code:'EIXO_0'+i,
  order:i,
  roman:['I','II','III','IV','V','VI','VII','VIII','IX','X'][i-1]||String(i),
  name:'Eixo Temático '+i,
  shortName:'Eixo '+i,
  formLabel:i+' - Eixo '+i,
  summary:'Resumo do eixo '+i,
  active,
  documentedUpdatedAt:'2026-04-12',
  examples:['Exemplo '+i],
  keywords:['palavra'+i],
  disciplines:['Agronomia'],
  guide:{scope:'Escopo detalhado do eixo '+i,examples:['Exemplo guia '+i],keywords:['palavra guia '+i],disciplines:['Engenharia Agronômica']},
  administrativeNotes:'NOTA_CONFIDENCIAL_GESTAO_'+i
 };
}

test('renderAxes distinguishes public vs admin views', async()=>{
 const m=await ui();
 const items=[item(1,true),item(2,false)];
 
 // Public view
 const publicHtml=m.renderAxes(items,false);
 a(publicHtml.includes('Consultar eixo'));
 a(!publicHtml.includes('data-axis-edit'));
 a(!publicHtml.includes('data-axis-move-up'));
 a(!publicHtml.includes('data-axis-toggle-active'));
 
 // Admin view
 const adminHtml=m.renderAxes(items,true);
 a(adminHtml.includes('data-axis-edit="EIXO_01"'));
 a(adminHtml.includes('data-axis-toggle-active="EIXO_01"'));
 a(adminHtml.includes('Desativar')); // for active item 1
 a(adminHtml.includes('Ativar'));    // for inactive item 2
 a(adminHtml.includes('data-axis-move-up="EIXO_01"'));
 a(adminHtml.includes('data-axis-move-down="EIXO_01"'));
 a(adminHtml.includes('geapa-axis-card--inactive')); // item 2 is inactive
});

test('supports dynamic quantity of axes: 7, 8, 9, 10 axes', async()=>{
 const m=await ui();
 for(const n of [7,8,9,10]){
  const items=Array.from({length:n},(_,i)=>item(i+1));
  const html=m.renderAxes(items,true);
  a.equal(items.length,n);
  a(html.includes('EIXO_0'+n));
  
  // Public parsing with dynamic quantity
  const base={schemaVersion:'geapa-public-v2.1',published:true,sanitized:true,revision:1,sourceHash:'a'.repeat(64),title:'Title',subtitle:'Summary'};
  const sections=items.map(it=>({id:'EIXOS_20261102_'+it.code,subtitle:it.code,order:it.order}));
  const pages=sections.map(s=>({
   ...base,
   id:s.id,
   title:'Eixo '+s.order,
   subtitle:'Resumo '+s.order,
   sections:[
    {id:'identity',title:'Identificação',subtitle:'',text:s.subtitle+'\nI\nShort\nLabel\nAtivo\n2026-04-12',order:0},
    {id:'scope',title:'O que abrange',subtitle:'',text:'Escopo abrangente',order:1},
    {id:'guide-examples',title:'Exemplos guia',subtitle:'',text:'Ex 1',order:2},
    {id:'examples',title:'Exemplos planilha',subtitle:'',text:'Ex 2',order:3},
    {id:'keywords',title:'Palavras',subtitle:'',text:'kw 1',order:4},
    {id:'guide-keywords',title:'Palavras guia',subtitle:'',text:'kw 2',order:5},
    {id:'disciplines',title:'Disciplinas',subtitle:'',text:'disc 1',order:6},
    {id:'guide-disciplines',title:'Disciplinas guia',subtitle:'',text:'disc 2',order:7},
    {id:'provenance',title:'Proveniência',subtitle:'',text:'Guia Oficial',order:8}
   ]
  }));
  const parsed=m.parsePublicAxes({index:{...base,id:'eixos-tematicos',sections},pages});
  a.equal(parsed.items.length,n);
 }
});

test('renderAxisEditModal escapes all inputs and prepares new vs edit state', async()=>{
 const m=await ui();
 const xssItem=item(1);
 xssItem.name='<script>alert("xss")</script>';
 xssItem.administrativeNotes='<img src=x onerror=alert(1)>';
 
 // Edit modal
 const editHtml=m.renderAxisEditModal(xssItem,false);
 a(!editHtml.includes('<script>'));
 a(editHtml.includes('&lt;script&gt;'));
 a(!editHtml.includes('<img'));
 a(editHtml.includes('&lt;img'));
 a(editHtml.includes('readonly')); // code is readonly on edit
 a(editHtml.includes('data-axis-edit-form'));
 
 // New axis modal
 const newAxis=item(9);
 const newHtml=m.renderAxisEditModal(newAxis,true);
 a(!newHtml.includes('readonly')); // code is editable on creation
 a(newHtml.includes('Cadastrar Novo Eixo Temático'));
});

test('classifyChanges distinguishes editorial vs structural alterations', async()=>{
 const m=await ui();
 const current=[item(1,true),item(2,true)];
 
 // Editorial change: only summary and keywords updated
 const editorialItems=[item(1,true),item(2,true)];
 editorialItems[0].summary='Novo resumo';
 editorialItems[1].keywords=['novo'];
 const c1=m.classifyChanges(current,editorialItems);
 a.equal(c1.changeType,'EDITORIAL');
 a.equal(c1.details.length,0);
 
 // Structural change: added 3rd axis
 const structuralItems=[item(1,true),item(2,true),item(3,true)];
 const c2=m.classifyChanges(current,structuralItems);
 a.equal(c2.changeType,'STRUCTURAL');
 a(c2.details.some(d=>d.includes('Quantidade')));
 
 // Structural change: status toggled
 const toggledItems=[item(1,false),item(2,true)];
 const c3=m.classifyChanges(current,toggledItems);
 a.equal(c3.changeType,'STRUCTURAL');
 a(c3.details.some(d=>d.includes('Situação')));
 
 // Structural change: name altered
 const nameItems=[item(1,true),item(2,true)];
 nameItems[0].name='Nova Denominação Oficial';
 const c4=m.classifyChanges(current,nameItems);
 a.equal(c4.changeType,'STRUCTURAL');
 a(c4.details.some(d=>d.includes('Denominação')));
 
 // Structural change: shortName altered
 const shortNameItems=[item(1,true),item(2,true)];
 shortNameItems[0].shortName='Novo Curto';
 const c5=m.classifyChanges(current,shortNameItems);
 a.equal(c5.changeType,'STRUCTURAL');
 a(c5.details.some(d=>d.includes('Nome curto')));
});

test('renderProposalBanner displays deliberation states: OPEN, APPROVED, and REJECTED', async()=>{
 const m=await ui();
 const baseProp={
  id:'PROP_01',
  expectedRevision:1,
  targetRevision:2,
  proposer:'DIR_01',
  proposerName:'Diretor Presidente',
  title:'Proposta de Inclusão do Eixo IX',
  basis:'Necessidade de contemplar Biotecnologia',
  changeType:'STRUCTURAL',
  details:['Novo eixo cadastrado (EIXO_09)'],
  days:7,
  createdAt:Date.now()-1000,
  openedAt:Date.now()-1000,
  deadline:Date.now()+6*86400000,
  rule:'ABSOLUTE_MAJORITY',
  electorate:{
   people:[
    {personId:'DIR_01',name:'Presidente'},
    {personId:'DIR_02',name:'Secretária'},
    {personId:'DIR_03',name:'Tesoureiro'}
   ]
  },
  votes:[],
  proposedItems:[item(1),item(2),item(3)],
  contentHash:'a'.repeat(64)
 };
 
 // 1. OPEN state: shows vote options and quorum
 const openHtml=m.renderProposalBanner({...baseProp,state:'OPEN'},'DIR_02');
 a(openHtml.includes('Em deliberação'));
 a(openHtml.includes('data-axis-vote-form'));
 a(openHtml.includes('value="YES"'));
 a(openHtml.includes('value="NO"'));
 a(openHtml.includes('value="ABSTAIN"'));
 a(openHtml.includes('Maioria absoluta (2 de 3 diretores)'));
 
 // 2. APPROVED state: shows enactment button
 const approvedHtml=m.renderProposalBanner({
  ...baseProp,
  state:'APPROVED',
  votes:[
   {personId:'DIR_01',name:'Presidente',choice:'YES',at:1},
   {personId:'DIR_02',name:'Secretária',choice:'YES',at:2}
  ]
 });
 a(approvedHtml.includes('Aprovada pela maioria absoluta'));
 a(approvedHtml.includes('data-axis-enact-proposal="PROP_01"'));
 a(approvedHtml.includes('Efetivar e Publicar nova versão (2)'));
 
 // 3. REJECTED state: shows archive button
 const rejectedHtml=m.renderProposalBanner({
  ...baseProp,
  state:'REJECTED',
  votes:[
   {personId:'DIR_01',name:'Presidente',choice:'NO',at:1},
   {personId:'DIR_02',name:'Secretária',choice:'NO',at:2}
  ]
 });
 a(rejectedHtml.includes('Rejeitada pela Diretoria'));
 a(rejectedHtml.includes('data-axis-archive-proposal="PROP_01"'));
 a(rejectedHtml.includes('Nenhuma alteração foi realizada nos eixos oficiais vigentes'));
});

test('renderPublishModal displays structural deliberation flow vs editorial direct flow', async()=>{
 const m=await ui();
 const dir={
  schemaVersion:'axis-directory-v1',
  revision:2,
  contentHash:'b'.repeat(64),
  items:[item(1,true),item(2,true)]
 };
 
 // Editorial modal
 const editorialHtml=m.renderPublishModal(dir,'Ajuste de texto');
 a(editorialHtml.includes('Publicar Alterações Editoriais'));
 a(editorialHtml.includes('Editorial (publicação administrativa direta)'));
 a(editorialHtml.includes('confirmPublish'));
 
 // Structural modal (added item 3)
 const structuralNext=[item(1,true),item(2,true),item(3,true)];
 const structuralHtml=m.renderPublishModal(dir,'Proposta de novo eixo',structuralNext);
 a(structuralHtml.includes('Submeter Proposta de Alteração Estrutural'));
 a(structuralHtml.includes('Estrutural (requer deliberação coletiva)'));
 a(structuralHtml.includes('Submeter à Deliberação da Diretoria'));
 a(structuralHtml.includes('name="days"')); // voting days selection
 a(structuralHtml.includes('Atenção:'));
});

test('renderHistoryModal lists prior publications accurately', async()=>{
 const m=await ui();
 const history=[
  {revision:2,contentId:'EIXOS_2',publishedAt:'2026-11-22T14:00:00Z',publishedBy:'DIRETORIA',reason:'Adição do 9º eixo',itemCount:9},
  {revision:1,contentId:'EIXOS_1',publishedAt:'2026-04-12T10:00:00Z',publishedBy:'DIRETORIA',reason:'Cadastro inicial oficial',itemCount:8}
 ];
 const html=m.renderHistoryModal(history);
 a(html.includes('Revisão 2 · EIXOS_2'));
 a(html.includes('Revisão 1 · EIXOS_1'));
 a(html.includes('Adição do 9º eixo'));
 a(html.includes('Cadastro inicial oficial'));
});

test('buildOfficialAxisGuideDocument exports clean PDF-ready structure', async()=>{
 const m=await ui();
 const dir={
  schemaVersion:'axis-directory-v1',
  revision:3,
  contentHash:'d'.repeat(64),
  items:[item(1),item(2),item(3)]
 };
 const doc=m.buildOfficialAxisGuideDocument(dir);
 a.equal(doc.documentTitle,'Guia Oficial de Eixos Temáticos — GEAPA');
 a.equal(doc.revision,3);
 a.equal(doc.tableOfContents.length,3);
 a.equal(doc.sections.length,3);
 a.equal(doc.sections[0].code,'EIXO_01');
 a(!JSON.stringify(doc).includes('NOTA_CONFIDENCIAL_GESTAO'));
});
