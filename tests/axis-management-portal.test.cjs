const {test}=require('node:test'),a=require('node:assert/strict');
const ui=()=>import('../build/typescript/axis-directory.mjs');

test('both release environments admit the three axis commands',async()=>{
 const {ACT_TYPES}=await import('../src/services/command-contract.mjs');
 for(const file of ['../src/services/act-flow-contracts.mjs','../config/variants/dev/src/services/act-flow-contracts.mjs']){
  const {actFlowContracts}=await import(file);
  for(const command of ['SAVE','VOTE','PUBLISH']){
   a(ACT_TYPES.includes('ACT.AXIS_CONTENT_'+command));
   a(actFlowContracts.types.includes('ACT.AXIS_CONTENT_'+command));
  }
 }
});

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

test('publication submits structural changes to electronic voting and keeps editorial changes simple',async()=>{
 const m=await ui();
 const html=(changeType,rights={canManage:true,canPublish:true,canPropose:true})=>m.renderPublishModal({revision:2,draft:{changeType},...(rights?{rights}:{})});
 a.match(html('STRUCTURAL'),/maioria absoluta/);a.match(html('STRUCTURAL'),/name="days"/);
 a.match(html('STRUCTURAL'),/minlength="10"/);a.doesNotMatch(html('REVIEW_REQUIRED'),/minlength="10"/);
 a.match(html('REVIEW_REQUIRED',{canManage:true,canPublish:false}),/<option value="EDITORIAL" disabled>/);
 a.doesNotMatch(html('EDITORIAL'),/name="minutesRef"|name="days"/);
 const initial=item(1),next=item(1);next.guide.scope='Novo escopo';
 a.deepEqual(m.draftChanges([initial],[initial]),[]);
 const [patch]=m.draftChanges([initial],[next]);
 a.equal(patch.guide.scope,'Novo escopo');a(!('reference' in patch));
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
