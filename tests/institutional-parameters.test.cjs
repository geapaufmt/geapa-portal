const {test}=require('node:test'),a=require('assert/strict'),fs=require('fs'),vm=require('vm'),{pathToFileURL}=require('url'),p=require('path');
const load=()=>import(pathToFileURL(p.resolve(__dirname,'../dist/prod/assets/act-ui/institutional-parameters.mjs')));
const value={id:'ATIVIDADES_DESTACAR_PROXIMA',title:'Destacar próxima atividade',description:'Destaque visual',module:'Atividades',type:'BOOLEAN',documentaryValue:'SIM',value:true,revision:1,mode:'AWARENESS',limits:'Somente visual',consumer:'Agenda',actions:{PROPOSE:true},history:[],proposals:[],updatedAt:null,competentRoles:['PRESIDENTE','DIRETOR_ADMINISTRATIVO']};
test('operational view exposes documentary/effective values and filters without security catalog',async()=>{const m=await load(),s=m.parameterCards([{parameter:value,status:'INTEGRATED'}]);for(const x of ['Parâmetros operacionais','Ciência de outro responsável','Presidência','Administração','parameterStatus','parameterType','parameterCompetence'])a(s.includes(x));a(!s.includes('AUTH_PROVIDER'));a(!m.parameterCards([{parameter:value,status:'INTEGRATED'}],'','',{status:'NOT_INTEGRATED'}).includes('data-institutional-card'));});
test('blocked actions cannot acquire rights through the UI; preview uses exact proposal revision',async()=>{const m=await load();a(!m.parameterDetail({...value,actions:{}}).includes('data-parameter-action'));a(m.parameterDetail(value).includes('data-parameter-action="PROPOSE"'));const form=m.parameterForm({...value,proposals:[{id:'a'.repeat(32),revision:2,value:false,state:'PROPOSED',actions:['ACKNOWLEDGE']}]},'ACKNOWLEDGE','a'.repeat(32));a(form.includes('data-proposal-revision="2"'));a(form.includes('select name="value" disabled'));a(form.includes('minlength="10"'));});
test('normative evidence remains read-only and never translates a document into an approval',async()=>{const m=await load(),s=m.parameterEvidenceDetail({documentedValue:'30',effectiveValue:'30',unit:'DIAS',integration:'INTEGRATED',conflicts:['<script>'],consumers:['Membros']});a(s.includes('ativação separada'));a(s.includes('&lt;script&gt;'));a(!s.includes('<button'));});
test('PORTAL_MIDIA parameters map to PORTAL category, expose Area Publica filter and avoid items-per-page copy for KB/px/% settings',async()=>{
 const m=await load();
 const kb={id:'PORTAL_MIDIA_TAMANHO_MAX_KB',title:'Tamanho máximo de imagem',description:'Teto em KB',module:'Área Pública',type:'INTEGER',documentaryValue:'1536',value:1536,allowedValues:[512,1024,1536,2048],revision:1,mode:'DIRECT',limits:'512–2048 KB',consumer:'Editorial',actions:{PROPOSE:true},history:[],proposals:[],updatedAt:null,competentRoles:['DIRETOR_COMUNICACAO']};
 a.equal(m.parameterCategory(kb),'PORTAL');
 const cards=m.parameterCards([{parameter:kb,status:'INTEGRATED'}],'','Área Pública');
 a(cards.includes('PORTAL_MIDIA_TAMANHO_MAX_KB'));
 a(cards.includes('>Área Pública</option>'));
 const form=m.parameterForm(kb,'PROPOSE');
 a(form.includes('Alterar configuração: Tamanho máximo de imagem'));
 a(!form.includes('itens por página'));
});
test('CICLOS_ITENS_POR_PAGINA maps to PORTAL category and Ciclos filter option',async()=>{
 const m=await load();
 const cyc={id:'CICLOS_ITENS_POR_PAGINA',title:'Quantidade de ciclos por página',description:'Paginação de ciclos',module:'Ciclos',type:'INTEGER',documentaryValue:'15',value:15,allowedValues:[10,15,20,25],revision:1,mode:'DIRECT',limits:'10, 15, 20 ou 25',consumer:'Ciclos',actions:{PROPOSE:true},history:[],proposals:[],updatedAt:null,competentRoles:['DIRETOR_ADMINISTRATIVO']};
 a.equal(m.parameterCategory(cyc),'PORTAL');
 const cards=m.parameterCards([{parameter:cyc,status:'INTEGRATED'}],'','Ciclos');
 a(cards.includes('CICLOS_ITENS_POR_PAGINA'));
 a(cards.includes('>Ciclos</option>'));
});
test('ATAS_PRAZO_CIENCIA_AUSENTES_HORAS maps to GEAPA category with Horas corridas unit and forward-only copy',async()=>{
 const m=await load();
 const dl={id:'ATAS_PRAZO_CIENCIA_AUSENTES_HORAS',title:'Prazo para ciência dos diretores ausentes',description:'Prazo operacional',module:'Atas da Diretoria',type:'INTEGER',documentaryValue:'72',value:72,allowedValues:[24,48,72,96,120,168],revision:1,mode:'DIRECT',limits:'24, 48, 72, 96, 120 ou 168 horas corridas',consumer:'Atas da Diretoria',effect:'GEAPA',actions:{PROPOSE:true},history:[],proposals:[],updatedAt:null,competentRoles:['PRESIDENTE','DIRETOR_ADMINISTRATIVO']};
 a.equal(m.parameterCategory(dl),'GEAPA');
 const cards=m.parameterCards([{parameter:dl,status:'INTEGRATED'}],'','Atas da Diretoria',{},'GEAPA');
 a(cards.includes('ATAS_PRAZO_CIENCIA_AUSENTES_HORAS'));
 a(cards.includes('>Atas da Diretoria</option>'));
 const form=m.parameterForm(dl,'PROPOSE');
 a(form.includes('Alterar prazo: Prazo para ciência dos diretores ausentes'));
 a(form.includes('72 h'));
 a(form.includes('Prazos já em andamento não são modificados'));
});
