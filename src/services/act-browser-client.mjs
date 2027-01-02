import {createInstitutionalEditor} from '../act-ui/institutional-editor-client.mjs';
import {createDocumentManifestationsClient} from '../act-ui/document-manifestations-client.mjs';
import {createPrivacySelfClient} from '../act-ui/privacy-self-client.mjs';
import {createPrivacyGovernanceClient} from '../act-ui/privacy-governance-client.mjs';
import {createPermissionsClient} from '../act-ui/permissions-client.mjs';
import {createCommunicationsClient} from '../act-ui/communications-client.mjs';
import {trackInFlight} from './errors.mjs';
import {devAppCheck as institutionalAppCheck} from './dev-app-check.mjs';
import {deploymentProfile as deployment} from '../deployment-profile.mjs';
import {historicalFileRoutes} from './historical-files.mjs';
import {createMemberNode} from './member-node.mjs';
import {memberNodeConfig} from './member-node-config.mjs';
import {createOwnRecovery} from './own-recovery.mjs';
import {createStorageClient} from './storage-client.mjs';
import {bootstrapRequest} from './member-bootstrap.mjs';
import {createStorageFlow} from './storage-flow.mjs';
import {storageConfig} from './storage-config.mjs';
import {createSpecializedReaders} from './specialized-readers.mjs';
import {workspaceReadersConfig} from './workspace-readers-config.mjs';
import {specializedReadersConfig} from './specialized-readers-config.mjs';
import {createProjectionRecovery} from './projection-recovery.mjs';
import {projectionRecoveryConfig} from './projection-recovery-config.mjs';
import {actFlowContracts} from './act-flow-contracts.mjs';
import {createControlledSave} from './controlled-save.mjs';
import {createMaterialReviewNode} from './material-review-node.mjs';
import {dataPrefix,isolatedFixtureUid as fixtureUid} from './dev-scope.mjs';
import {decodeOwnRead} from './own-reader.mjs';
import {AdmissionTransport,sanitized} from './admission-transport.mjs';
import {CommandService} from './command-service.mjs';
import {canonical,exact,need,frozen,MEMBER_OPERATIONAL_TYPES} from './command-contract.mjs';
import {fail} from './errors.mjs';
import {createMemberOperations,readAttendanceCase,memberReadRoutes,memberWriteRoutes} from './member-operations.mjs';
import {createDirectReaders} from './direct-readers.mjs';
import {createActivityReader} from './activity-reader.mjs';

const PROJECT=deployment.projectId,ROOT='';
const ENDPOINT=deployment.legacyEndpoint;
const hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const proofMimeTypes={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'};
const operation=()=>crypto.randomUUID().replaceAll('-','');
const terminal=v=>!!v.businessState||['COMPLETED','FAILED'].includes(v.receipt?.state);
const reasonMessages={D20:'O envio de título e eixos exige a antecedência configurada no ciclo. O Core não encontrou uma exceção individual válida para este envio. Consulte a Diretoria.',AXIS_DUPLICATE:'O eixo secundário deve ser diferente do principal.',AXIS_INACTIVE:'Um dos eixos selecionados está inativo. Atualize as opções.',AXIS_NOT_CONFIGURED:'O eixo selecionado não está disponível neste ciclo.',DISPLAYED_THEME_CHANGED:'O título ou os eixos mudaram desde a abertura. Atualize o formulário antes de confirmar.',MATERIAL_MODEL_REQUIRED:'Este modelo exige material. Selecione ao menos um formato e informe um limite maior que zero; ou desmarque Exige material. Nenhum registro foi salvo.',PRINCIPAL_TYPES_REQUIRED:'Selecione os tipos de pessoa principal ou desmarque Exige pessoa principal. Nenhum registro foi salvo.',MODEL_DURATION:'Informe uma duração inteira entre 1 e 1440 minutos. Nenhum registro foi salvo.',ABSENCE_REQUIRES_ATTENDANCE:'Contabilizar falta exige contabilizar presença. Nenhum registro foi salvo.',JUSTIFICATION_REQUIRES_ABSENCE:'Permitir justificativas exige contabilizar falta. Nenhum registro foi salvo.',ATTENDANCE_POLICY_REQUIRED:'Selecione uma política de chamada válida para contabilizar frequência. Nenhum registro foi salvo.',ADMISSION_EXPIRED:'O envio anterior expirou sem gravar a alteração. Confira os dados e envie novamente.',NORMATIVE_CHANGE_NOT_OPERATIONAL:'Esta configuração alteraria uma regra institucional. Use os critérios já aprovados.',APPROVED_OPERATIONAL_TEMPLATE_REQUIRED:'Não há modelo canônico aprovado para esses critérios. A configuração permanece desabilitada.',"INITIAL_QUOTA_SUM":"A soma dos limites iniciais precisa corresponder às obrigações incidentes aprovadas para o ciclo.","QUOTA_EXISTING_RIGHTS":"O limite informado é menor que as ocupações existentes. Confira as reservas antes de reduzir a cota.","INITIAL_QUOTA_BEFORE_OPEN":"A configuração inicial de cotas deve ser registrada antes da abertura do ciclo.","WAIT_ADMISSION_POLICY_REQUIRED":"A admissão da espera ainda não foi habilitada na configuração do ciclo.","PRIORITY_TIE":"Há pedidos com a mesma prioridade. Registre a decisão de desempate antes de admitir.","PRIORITY_TIE_CHANGED":"A fila mudou ou não há empate pendente. Atualize os pedidos e confira a decisão.","EARLIER_PRIORITY":"Há pedido anterior com precedência nesta cota.","PRIORITY_UNRESOLVED":"A prioridade de uma alteração temática ainda depende de decisão da Diretoria.","WAITING_MATERIALITY":"A alteração temática precisa de decisão sobre sua natureza antes da admissão.","QUOTA_NOT_CONFIGURED":"Os limites temáticos deste ciclo ainda precisam ser configurados.","THEMATIC_QUOTA_EXHAUSTED":"Não há cota temática disponível para esta admissão.",SESSION_HAS_COMMITMENTS:'Esta atividade tem apresentações agendadas. Remarque ou cancele os agendamentos antes de cancelar a atividade.',SESSION_RESIDUAL_FEASIBILITY:'A alteração deixaria participantes sem vaga elegível. Revise a agenda antes de confirmar.',DRAFT_SESSION_OCCUPIED:'Há apresentações vinculadas a esta sessão. Confira o planejamento antes de alterar a data.',D30:'A nova data precisa respeitar a antecedência mínima configurada para apresentações.',ACTIVITY_ALREADY_COLLECTING:'A chamada ou a realização já tem registros. A data e o modelo da atividade não podem ser alterados por este formulário.',ACTIVITY_MODEL_SNAPSHOT_REQUIRED:'O modelo original desta atividade precisa ser conferido pela administração antes da edição.',LEVEL3_AUTHORIZATION_REQUIRED:'Alteração pós-realização de Nível 3 requer proposta formal e autorização da Presidência.',FIELD_PROTECTED_LEVEL4:'Este campo é protegido (Nível 4) e não pode ser alterado.',PROPOSAL_INVALIDATED:'A proposta foi invalidada porque a atividade foi alterada após a submissão. Revise e crie uma nova proposta.',SELF_APPROVAL_DENIED:'Não é permitido aprovar uma retificação proposta por si mesmo.',PRESIDENTIAL_SUBSTITUTION_REQUIRED:'Apenas a Presidência em exercício (Presidente ou Vice-Presidente em substituição vigente/vacância) pode decidir esta autorização.',REASON_REQUIRED:'Informe a justificativa administrativa antes de confirmar.',ATTENDANCE_COMPETENCE_REQUIRED:'Seu acesso atual permite confirmar a realização, mas finalizar a chamada na mesma operação exige competência vigente de frequência/chamada.',PAST_PRESENTATION_REQUIRES_REALIZATION:'Reconheça primeiro a realização da atividade antes de regularizar apresentações passadas.',EXISTING_THEME_REQUIRES_CHANGE_PROCEDURE:'O tema ou eixo já informado não pode ser substituído diretamente por este formulário.',MATERIAL_REQUIRES_SEPARATE_PROCEDURE:'O slide desta apresentação já foi enviado ou regularizado e requer o fluxo específico de revisão.',NO_MISSING_THEME_FIELD:'Preencha ao menos um campo pendente do tema ou selecione envio de arquivo.'};
export function actDomainFailure(error){return {ok:false,errorCode:error?.code||'COMMAND_FAILED',reasonCode:error?.reasonCode||error?.code||'COMMAND_FAILED',message:reasonMessages[error?.reasonCode]||({CONTRACT_NOT_AVAILABLE:'Este recurso não está habilitado neste ambiente.',DOCUMENT_MANIFESTATION_REQUIRED:'Aceite da versão vigente dos Termos de Uso pendente para módulos gerais. Seus dados pessoais, correções, frequência, justificativas e envios de apresentação permanecem liberados.',MANIFESTATION_VERSION_CONFLICT:'Uma nova versão material entrou em vigor durante sua leitura. Revise o documento atualizado antes de confirmar.',MANIFESTATION_NOT_REVOCABLE:'Apenas consentimentos específicos opcionais podem ser revogados diretamente.',PUBLIC_AVAILABILITY_CHOICE_REQUIRED:'Informe sua decisão sobre a autorização individual de disponibilização pública do material.',PUBLIC_AVAILABILITY_VERSION_CHANGED:'A política de disponibilização pública de materiais mudou. Reabra o formulário para conferir a versão vigente.',SCOPE_TOO_LARGE:'Não foi possível preparar este envio por um limite técnico. Nenhuma alteração foi confirmada. Informe o suporte do Portal.',SCOPE_INVALID:'Este registro está fora do escopo operacional habilitado para esta operação neste ambiente. Nenhuma alteração foi salva.',DEADLINE_VIOLATION:'O prazo desta ação não está aberto. Consulte as condições da apresentação.',VALIDATION_ERROR:'Os campos enviados não atendem ao contrato. Confira os valores e requisitos do formulário. Nenhum registro foi salvo.',INCOMPLETE_REQUEST:'Preencha os campos e requisitos obrigatórios. Nenhum registro foi salvo.',STALE_REVISION:'Os dados mudaram desde a abertura. Atualize o formulário antes de tentar novamente.',FORBIDDEN:'Seu acesso não permite concluir esta operação.'})[error?.code]||'Não foi possível concluir a ação. Atualize os dados e confira as condições informadas.'};}

// The HTTP port uses the already published shared Core endpoint. The only direct
// browser write is its existing, Rules-protected atomic request/use pair.
export function createActBrowserClient({auth,db,sdk,storage,fetchImpl=fetch,enabled=false}){
 need(db.app.options.projectId===PROJECT);const active=new Set(),generations=new Map(),presentationGenerations=new Map(),materialGenerations=new Map();
 async function http(action,request,token){
  if(deployment.environment==='PROD')fail('CONTRACT_NOT_AVAILABLE');
  if(!enabled)fail('CONTRACT_NOT_AVAILABLE');const controller=new AbortController(),timeout=['core.admit.v13','core.act.portal-prepare.v13','core.act.material-review.v13','core.act.workspace-upload.v13','core.act.workspace-reconcile.v13','core.members.enrollment.open.v13','core.members.enrollment.read.v13','core.act.portal-read.v13','core.members.portal-read.v13'].includes(action)?120000:55000,timer=setTimeout(()=>controller.abort(),timeout);auth.pending?.add(controller);
  let stage='FETCH',status=null;const started=Date.now();
  try{const response=await fetchImpl(ENDPOINT,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({action,idToken:token,request}),credentials:'omit',redirect:'follow',cache:'no-store',signal:controller.signal});
   stage='HTTP';status=Number.isInteger(response.status)?response.status:null;
   if(!response.ok)fail('COMMAND_RECONCILIATION_REQUIRED');if(response.url&&!['script.google.com','script.googleusercontent.com'].includes(new URL(response.url).hostname))fail('COMMAND_RECONCILIATION_REQUIRED');
   stage='DECODE';const value=await response.json();stage='DOMAIN';if(value?.error)throw Object.assign(Error(value.error.code),{code:value.error.code});return value;
  }catch(error){console.warn(JSON.stringify({stage:'CORE_HTTP_FAILURE',phase:stage,action:/^core\.[a-z.-]+\.v13$/.test(action)?action:'OTHER',status,elapsedMs:Date.now()-started,code:sanitized(error).code,cause:['AbortError','TypeError','SyntaxError'].includes(error?.name)?error.name:'OTHER'}));throw error;
  }finally{clearTimeout(timer);auth.pending?.delete(controller)}
 }
 async function request(action,value){const ticket=auth.capture();try{if(['core.members.enrollment.open.v13','core.members.enrollment.read.v13'].includes(action)){const v=await memberNode.enrollment(action.includes('.open.')?'open':'read');if(v!==null)return v;}const bootstrap=bootstrapRequest(action,value,fixtureUid(ticket.uid));if(bootstrap&&specializedReaders.scope(bootstrap.route)){const result=await specializedReaders.read(bootstrap);auth.assert(ticket);return result;}const token=await auth.token(ticket),result=await http(action,value,token);auth.assert(ticket);return result;}catch(e){throw sanitized(e)}}
 const transport=new AdmissionTransport(auth,{clock:Date.now,admit:(action,v,token)=>http(action,v,token),status:(key,token)=>http('core.status.v13',key,token),process:(key,token)=>http(key.commandType==='members.onboarding.complete'?'core.members.enrollment.process.v13':MEMBER_OPERATIONAL_TYPES.includes(key.commandType)?'core.members.process.v13':'core.act.process.v13',key,token),commitRequestUse:async pair=>{
  const ticket=auth.capture(),batch=sdk.writeBatch(db);batch.set(sdk.doc(db,dataPrefix(ticket.uid)+'commandRequests/'+pair.request.operationId),{...pair.request,receivedAt:sdk.serverTimestamp()});batch.set(sdk.doc(db,dataPrefix(ticket.uid)+'memberAdmissionUses/'+pair.use.ticketId),{...pair.use,reservedAt:sdk.serverTimestamp()});auth.assert(ticket);let timer;try{await Promise.race([batch.commit(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(Error('COMMAND_PENDING'),{code:'COMMAND_PENDING'})),20000)})]);}finally{clearTimeout(timer)}auth.assert(ticket);
 }},{environment:deployment.environment,projectId:PROJECT});
 const commands=new CommandService(auth,transport);
 const institutionalEditor=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl});
 const institutionalParameter=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl,mode:'parameter'});
 const institutionalGovernance=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl,mode:'governance'});
 const institutionalNorm=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl,mode:'norm'});
 const institutionalVisibility=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl,mode:'visibility'});
 const editorialEditor=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl,mode:'editorial'});
 const institutionalRegistry=createInstitutionalEditor({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl,mode:'registry'});
 const documentManifestations=createDocumentManifestationsClient({auth,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl});
 const privacySelf=createPrivacySelfClient({auth,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl});
 const privacyGov=createPrivacyGovernanceClient({auth,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl});
 const permissionsClient=createPermissionsClient({auth,storage,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl});
 const communicationsClient=createCommunicationsClient({auth,config:specializedReadersConfig,projectId:PROJECT,endpoint:deployment.endpoint,attest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey),fetchImpl});
 const memberNode=createMemberNode({auth,db,storage,config:memberNodeConfig,fetchImpl});
 const controlledSave=createControlledSave({auth,db,storage,fetchImpl});
 const flowCommands=createControlledSave({auth,db,storage,fetchImpl,flowOperations:actFlowContracts});
 const materialReviewNode=createMaterialReviewNode({auth,db,storage,fetchImpl});
 const activityCommands=createControlledSave({auth,db,storage,fetchImpl,activityOperations:true});
 const projectionRecovery=createProjectionRecovery({auth,db,storage,fetchImpl,config:projectionRecoveryConfig,record:v=>console.info(JSON.stringify({stage:'PROJECTION_RECOVERY_DEV',...v}))});
 const specializedReaders=createSpecializedReaders({auth,db,config:specializedReadersConfig,fetchImpl,record:v=>console.info(JSON.stringify({stage:'ACT_READER_DEV',...v}))});
 const storageFiles=createStorageClient({auth,db,config:storageConfig,editorialConfig:specializedReadersConfig,fetchImpl,editorialAttest:()=>institutionalAppCheck(db.app,specializedReadersConfig.siteKey)});
 const storageFlow=createStorageFlow({auth,db,storage,fetchImpl,files:storageFiles});
 const workspaceReaders=createSpecializedReaders({auth,db,config:workspaceReadersConfig,fetchImpl,action:'workspaceDownload'});
 const portalRead=q=>specializedReaders.scope(q.route)?specializedReaders.read(q):request('core.act.portal-read.v13',q);
 const contextRead=()=>specializedReaders.scope('/act/context')?specializedReaders.read({route:'/act/context',params:{}}):request('core.act.context.v13',{});
 async function journalName(slot){const t=auth.capture();const name='geapa.act.pending.v1.'+await hash(PROJECT+'|'+t.uid+'|'+slot);auth.assert(t);return {name,t};}
 function load(name){const raw=storage.getItem(name);if(!raw)return null;let value;try{value=JSON.parse(raw);exact(value,['operationId','intentHash','selector']);need(/^[a-f0-9]{32}$/.test(value.operationId)&&/^[a-f0-9]{64}$/.test(value.intentHash));if(value.selector){exact(value.selector,['operationId','commandType','digest']);need(value.selector.operationId===value.operationId&&/^[a-f0-9]{64}$/.test(value.selector.digest)&&(value.selector.commandType.startsWith('ACT.')||MEMBER_OPERATIONAL_TYPES.includes(value.selector.commandType)));}}catch{fail('COMMAND_RECONCILIATION_REQUIRED')}return value;}
 function save(name,value){try{storage.setItem(name,JSON.stringify(value));}catch{fail('COMMAND_RECONCILIATION_REQUIRED')}}
 async function recover(entry){try{const state=await commands.recover(entry.selector);if(terminal(state))return state;}catch(e){if(['FORBIDDEN','ACCESS_REVOKED','STALE_AUTHORIZATION','AUTH_REQUIRED'].includes(e.code))throw e;}
  // Retrieve the original protected intent, never recalculate a stale operation.
  const original=await request(entry.selector.commandType==='members.onboarding.complete'?'core.members.enrollment.resume.v13':MEMBER_OPERATIONAL_TYPES.includes(entry.selector.commandType)?'core.members.resume.v13':'core.act.resume.v13',entry.selector);return commands.execute(original);
 }
 async function execute(slot,intent,prepare,retain=false){
  if(!enabled)fail('CONTRACT_NOT_AVAILABLE');const {name,t}=await journalName(slot);if(active.has(name))fail('COMMAND_PENDING');active.add(name);
  try{return await trackInFlight(slot.startsWith('enrollment:')?'cadastro de membro':'operação de atividade',async()=>{const mark=await hash(canonical(intent));auth.assert(t);let entry=load(name);
   if(!entry&&(slot.startsWith('members:')||slot.startsWith('enrollment:'))){const routed=await memberNode.execute(slot,intent,retain);if(routed!==null)return routed;}
   if(entry&&entry.intentHash!==mark){if(!entry.selector){storage.removeItem(name);entry=null;}else{const prior=await recover(entry);auth.assert(t);if(!terminal(prior))fail('COMMAND_PENDING');storage.removeItem(name);fail('COMMAND_NOT_ADMITTED');}}
   if(entry?.selector){
    try{const answer=await recover(entry);auth.assert(t);if(terminal(answer)&&!retain)storage.removeItem(name);return answer;}
    catch(error){if(error.code!=='COMMAND_NOT_ADMITTED')throw error;}
    // The selector is saved before admission. A failed admission can leave no
    // protected request to resume. Re-prepare the SAME ID and require the exact
    // original digest before retrying admission; never silently create a new ID.
    const raw=await prepare(entry.operationId);auth.assert(t);
    const retryTransport={submit:(v,prepared)=>transport.submit(v,key=>{if(canonical(key)!==canonical(entry.selector))fail('STALE_REVISION');prepared(key)}),status:key=>transport.status(key),process:key=>transport.process(key)};
    const retry=new CommandService(auth,retryTransport);
    try{const answer=await retry.execute(raw);auth.assert(t);if(terminal(answer)&&!retain)storage.removeItem(name);return answer;}finally{retry.dispose();}
   }
   // Without a persisted selector, admission has not started. A fresh attempt
   // must not reuse an expired preparation left by a reload or validation error.
   entry={operationId:operation(),intentHash:mark,selector:null};save(name,entry);
   let raw;try{raw=await prepare(entry.operationId);auth.assert(t);}catch(e){storage.removeItem(name);const error=sanitized(e);if(['COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT'].includes(error.code))fail('COMMAND_NOT_ADMITTED');throw e;}
   // Store the opaque recovery selector before admission can reach the Core.
   const originalSubmit=transport.submit.bind(transport);
   const wrapped={submit:(v,prepared)=>originalSubmit(v,key=>{auth.assert(t);entry.selector=key;save(name,entry);prepared(key)}),status:key=>transport.status(key),process:key=>transport.process(key)};
   const single=new CommandService(auth,wrapped);
   try{const answer=await single.execute(raw);auth.assert(t);if(terminal(answer)&&!retain)storage.removeItem(name);return answer;}catch(e){if(!entry.selector)storage.removeItem(name);throw e;}finally{single.dispose();}
  });}finally{active.delete(name)}
 }
 async function readChamada(activityId,readOnly=false){const query={route:'/atividades/chamada',activityId,...(readOnly?{readOnly:true}:{})};let result=await portalRead(query);if(result.needsRoster){need(!readOnly,'READ_ONLY_ROSTER_UNAVAILABLE');need(result.activityId===activityId&&Number.isInteger(result.membersEpoch));const applied=await flowCommands.execute('/atividades/chamada/preparar',{activityRef:{kind:'activity',id:activityId}})||await execute('roster:'+activityId,{activityId,membersEpoch:result.membersEpoch},operationId=>request('core.act.roster-prepare.v13',{operationId,activityRef:{kind:'activity',id:activityId}}));if(applied.businessState!=='COMMIT_APPLIED')fail('COMMAND_PENDING');result=await portalRead(query);}need(result.ok&&Number.isInteger(result.canonical?.collectionRevision));const t=auth.capture();generations.set(activityId,{revision:result.canonical.collectionRevision,uid:t.uid,generation:t.generation});return result;}
 async function saveChamada(payload){const t=auth.capture(),v=generations.get(payload.idAtividade);if(!v||v.uid!==t.uid||v.generation!==t.generation)fail('STALE_AUTHORIZATION');const answer=await flowCommands.execute('/atividades/chamada/salvar',payload,{collectionRevision:v.revision})||await execute('chamada:'+payload.idAtividade,payload,operationId=>request('core.act.portal-prepare.v13',{operationId,payload,collectionRevision:v.revision}));auth.assert(t);if(answer.businessState==='COMMIT_APPLIED'&&Number.isInteger(answer.result?.collectionRevision))generations.set(payload.idAtividade,{...v,revision:answer.result.collectionRevision});return answer;}
 function legacyResult(answer){if(answer.receipt?.state==='FAILED')return actDomainFailure({code:answer.receipt.code==='REVISION_CONFLICT'?'STALE_REVISION':'FORBIDDEN'});if(answer.businessState==='REJECTED')return actDomainFailure(answer.error);if(answer.businessState!=='COMMIT_APPLIED')return {ok:false,errorCode:'COMMAND_PENDING',message:'Aguardando confirmação da operação. Tente novamente para consultar o mesmo envio.'};return {ok:true,data:answer.result,...(answer.projection?.state==='PENDING'?{projection:answer.projection}:{})};}
 const directReaders=createDirectReaders({auth,db,sdk,record:v=>{if(projectionRecoveryConfig.enabled)console.info(JSON.stringify({stage:'DIRECT_READER_DEV',...v}));if(typeof window!=='undefined'){const rows=window.__geapaReadTimings||(window.__geapaReadTimings=[]);rows.push({...v,at:Date.now()});if(rows.length>30)rows.shift();}}});
 if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){document.addEventListener('portal:institutional-parameter-updated',()=>{directReaders.clear();specializedReaders.clearCache?.();});document.addEventListener('portal:privacy-self-updated',()=>{directReaders.clear();specializedReaders.clearCache?.();});}
 const activityReader=createActivityReader({auth,db,sdk,root:ROOT,request});
 const ownRecovery=createOwnRecovery({auth,repair:view=>request('core.members.own-read.v13',{view}),read:()=>directReaders.read('self',true)});
 const memberOperations=createMemberOperations({request,execute,auth,read:async(route,params)=>{if(route==='/admin/ingressos-membros/aprovacao')return memberNode.approval(params);if(route==='/admin/ingressos-membros/rga')return memberNode.inspectRga(params);const skipDirect=globalThis.PortalDocumentManifestations?.isBlocked?.()===true&&route==='/admin/ingressos-membros/catalogos';const direct=skipDirect?null:await directReaders.route(route,params,async()=>{const result=await request('core.members.portal-read.v13',{route,params});need(result?.ok===true);});return direct||request('core.members.portal-read.v13',{route,params});}});
 function registerPresentationGenerations(route,answer,ticket){
  if(!['/v2/minhas-apresentacoes','/v2/apresentacoes/pendencias','/admin/atividades/detalhe'].includes(route)||!answer?.ok||!answer.data)return;
  auth.assert(ticket);
  for(const row of answer.data.apresentacoes||answer.data.pendencias||[]){
   if(row.recordMode==='HISTORICAL_PARTIAL'&&!row.canonicalBasis){
    need(row.somenteConsulta===true&&Object.values(row.acoesMembro||{}).every(v=>v===false)&&Object.keys(row.acoesGestao||{}).length===0);
    presentationGenerations.delete(row.idApresentacao);materialGenerations.delete(row.idApresentacao);continue;
   }
   if(!row.canonicalBasis){presentationGenerations.delete(row.idApresentacao);materialGenerations.delete(row.idApresentacao);continue;}
   exact(row.canonicalBasis,['unitRevision','thematicRevision']);need(Number.isInteger(row.canonicalBasis.unitRevision)&&Number.isInteger(row.canonicalBasis.thematicRevision));
   presentationGenerations.set(row.idApresentacao,{basis:row.canonicalBasis,photoRevision:row.canonicalPhotoRevision,uid:ticket.uid,generation:ticket.generation});
   if(row.canonicalMaterialBasis){exact(row.canonicalMaterialBasis,['unitRevision','requirementRevision']);materialGenerations.set(row.idApresentacao,{basis:row.canonicalMaterialBasis,opportunityId:row.canonicalMaterialOpportunityId||null,termsRevision:row.canonicalCorrectionTermsRevision||null,uid:ticket.uid,generation:ticket.generation});}
   else materialGenerations.delete(row.idApresentacao);
  }
 }
 async function apiGet(...args){return historicalFileRoutes(await apiGetRaw(...args));}
 async function apiGetRaw(route,params={},context){
  if(route==='/meu-vinculo/notificacoes'){exact(params,[]);return specializedReaders.read({route,params});}
  if(route==='/admin/comunicacoes')return communicationsClient.query(params);
  if(route==='/admin/comunicacoes/executar')fail('CONTRACT_NOT_AVAILABLE');
  if(route==='/documentos/manifestacoes/status'){exact(params,[]);return {ok:true,data:await documentManifestations.status()};}
  if(route==='/documentos/manifestacoes/historico'){exact(params,[]);return {ok:true,data:await documentManifestations.history()};}
  if(route==='/documentos/manifestacoes/arquivo'){exact(params,['instrumentId','versionId','fileId']);return {ok:true,data:await documentManifestations.attachment(params)};}
  if(route==='/admin/gestao-institucional/manifestacoes/resumo'){exact(params,[]);return {ok:true,data:await documentManifestations.summary()};}
  if(route==='/privacidade/resumo'){exact(params,[]);return {ok:true,data:await privacySelf.summary()};}
  if(route==='/privacidade/exportar'){exact(params,[]);return {ok:true,data:await privacySelf.exportData()};}
  if(route==='/privacidade/solicitacoes'){exact(params,[]);return {ok:true,data:await privacyGov.selfList()};}
  if(route==='/admin/gestao-institucional/privacidade/resumo'){exact(params,[]);return {ok:true,data:await privacyGov.adminSummary()};}
  if(route==='/meu-vinculo/notificacoes/leitura')fail('CONTRACT_NOT_AVAILABLE');
  const isDirectCycleCandidate=['/atividades/listar','/atividades/bundle','/atividades/detalhes-preload','/admin/atividades'].includes(route)&&(params?.catalogOnly===true||((params?.cycleId||params?.unclassified===true)&&!Object.hasOwn(params,'pageSize')&&!params.cursor&&!params.search&&!params.texto&&!params.semesterId&&!params.order&&!params.pageSize&&!params.statusOperacional&&!params.statusPublicacao&&!params.visibilidade&&!params.modelo&&!params.tipo&&!params.subtipo&&!params.pendencia&&!params.modo&&!params.filtros));
  const skipDirectForBlockedTerms=globalThis.PortalDocumentManifestations?.isBlocked?.()===true&&['/admin/atividades','/atividades/listar','/atividades/bundle','/admin/ingressos-membros/catalogos'].includes(route);
  if(!isDirectCycleCandidate&&['/admin/atividades','/atividades/listar','/atividades/bundle','/atividades/detalhes-preload','/atividades/detalhe'].includes(route)&&specializedReaders.scope(route))return specializedReaders.read({route,params});if(memberReadRoutes.includes(route))return memberOperations.get(route,params);const directTicket=enabled&&!fixtureUid(auth.uid)&&!skipDirectForBlockedTerms?auth.capture():null;const direct=directTicket?await directReaders.route(route,params,projectionRecovery.scope(route)?projectionRecovery.recover:null).catch(e=>{if(projectionRecovery.scope(route)||e.nodeProjection)return projectionRecovery.failure(e);if(['permission-denied','not-found','SCHEMA_UNSUPPORTED'].includes(e.code))return null;throw e;}):null;if(direct){auth.assert(directTicket);registerPresentationGenerations(route,direct,directTicket);return direct;}if(isDirectCycleCandidate&&specializedReaders.scope(route))return specializedReaders.read({route,params});if(['/v2/apresentacoes/material/arquivo','/v2/justificativas/documento/arquivo','/v2/apresentacoes/foto/arquivo'].includes(route)){const proof=route==='/v2/justificativas/documento/arquivo',photo=route==='/v2/apresentacoes/foto/arquivo';exact(params,[proof?'idJustificativa':'idApresentacao',...(!proof&&'idArquivo'in params?['idArquivo']:[])]);if('idArquivo'in params)need(/^APR-/.test(params.idApresentacao)&&/^[A-Za-z0-9_-]{1,48}$/.test(params.idArquivo));const ticket=auth.capture();let answer=storageFiles.scopeDownload(route,params)?await storageFiles.download(route,params):null;if(!answer||answer.legacyDrive===true)answer=workspaceReaders.scope(route)?await workspaceReaders.read({route,params}):await request(proof||photo?'core.act.portal-read.v13':'core.act.material-download.v13',proof||photo?{route,params}:params);auth.assert(ticket);need(answer.ok&&answer.data);const d=answer.data;exact(d,['name','mime','size','sha256','contentBase64']);need(typeof d.name==='string'&&d.name.length<=240&&['application/pdf','application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.oasis.opendocument.presentation','image/jpeg','image/png','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(d.mime)&&Number.isSafeInteger(d.size)&&d.size>0&&d.size<=50*1024*1024&&typeof d.contentBase64==='string'&&d.contentBase64.length===Math.ceil(d.size/3)*4);need(proof?proofMimeTypes[d.name.split('.').pop().toLowerCase()]===d.mime:photo?['image/jpeg','image/png','image/webp'].includes(d.mime):!['application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/webp'].includes(d.mime));const bytes=Uint8Array.from(atob(d.contentBase64),c=>c.charCodeAt(0));need(bytes.length===d.size&&[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('')===d.sha256);auth.assert(ticket);return answer;}if(route==='/atividades/chamada')return readChamada(params.idAtividade,params.readOnly===true);const ticket=auth.capture(),answer=await portalRead({route,params});auth.assert(ticket);registerPresentationGenerations(route,answer,ticket);return answer;}
 async function photoAction(route,payload){
  delete payload.requestId;const ticket=auth.capture(),shown=presentationGenerations.get(payload.idApresentacao);need(shown&&shown.uid===ticket.uid&&shown.generation===ticket.generation&&Number.isSafeInteger(shown.photoRevision));const basis={photoRevision:shown.photoRevision};
  if(route==='/v2/apresentacoes/foto/revisar'){const previous=load((await journalName('photo-review:'+payload.idApresentacao)).name);if(!previous){const routed=await flowCommands.execute(route,payload,{basis});if(routed)return legacyResult(routed);}}
  if(route==='/v2/apresentacoes/foto/revisar')return legacyResult(await execute('photo-review:'+payload.idApresentacao,payload,operationId=>request('core.act.portal-prepare.v13',{operationId,route,payload,basis})));
  exact(payload,['idApresentacao','nomeArquivoOriginal','mimeType','conteudoBase64','linkArquivo','reenvio','observacoes']);need(typeof payload.conteudoBase64==='string'&&payload.conteudoBase64.length<=69905068);const submit={idApresentacao:payload.idApresentacao,observacoes:payload.observacoes};
  if(!payload.conteudoBase64){const previous=load((await journalName('photo-link:'+payload.idApresentacao)).name);if(!previous){const routed=await flowCommands.execute(route,{...submit,linkArquivo:payload.linkArquivo},{basis});if(routed)return legacyResult(routed);}}
  if(!payload.conteudoBase64)return legacyResult(await execute('photo-link:'+payload.idApresentacao,{...submit,linkArquivo:payload.linkArquivo},operationId=>request('core.act.portal-prepare.v13',{operationId,route,payload:{...submit,linkArquivo:payload.linkArquivo},basis})));
  const mime={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[String(payload.nomeArquivoOriginal).split('.').pop().toLowerCase()];need(mime&&(!payload.mimeType||payload.mimeType===mime));let bytes;try{bytes=Uint8Array.from(atob(payload.conteudoBase64),c=>c.charCodeAt(0))}catch{fail('VALIDATION_ERROR')}need(bytes.length>0&&bytes.length<=50*1024*1024);const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');auth.assert(ticket);
  const descriptor={name:payload.nomeArquivoOriginal,mime,size:bytes.length,sha256};
  if(!load((await journalName('photo:'+payload.idApresentacao+':upload')).name)){const routed=await storageFlow.execute({kind:'photo',resourceId:payload.idApresentacao,descriptor,bytes,context:{basis},begin:{route:'/v2/apresentacoes/foto/iniciar',payload:{idApresentacao:payload.idApresentacao,fileDescriptor:descriptor}},submit:{route:'/v2/apresentacoes/foto/registrar',payload:submit}});if(routed)return legacyResult(routed);}
  const fileDescriptor={name:payload.nomeArquivoOriginal,mime,size:bytes.length,sha256},intent={...submit,fileDescriptor},slot='photo:'+payload.idApresentacao,uploadSlot=slot+':upload',submitSlot=slot+':submit',lock=(await journalName('flow:'+slot)).name;if(active.has(lock))fail('COMMAND_PENDING');active.add(lock);
  try{let answer;const pending=load((await journalName(submitSlot)).name);if(pending?.selector)answer=await execute(submitSlot,intent,()=>fail('COMMAND_RECONCILIATION_REQUIRED'),true);else{
   const started=await execute(uploadSlot,intent,operationId=>request('core.act.portal-prepare.v13',{operationId,route:'/v2/apresentacoes/foto/iniciar',payload:{idApresentacao:payload.idApresentacao,fileDescriptor},basis}),true);
   if(started.businessState!=='COMMIT_APPLIED'){if(terminal(started))storage.removeItem((await journalName(uploadSlot)).name);return legacyResult(started);}const effectRef=started.result.effectRef;need(effectRef?.kind==='outbox');const uploaded=await request('core.act.workspace-upload.v13',{effectRef,contentBase64:payload.conteudoBase64});if(uploaded.state!=='CONFIRMED')return {ok:false,errorCode:'COMMAND_PENDING',message:'A foto está sendo confirmada. Repita o envio para consultar a mesma operação.'};
   answer=await execute(submitSlot,intent,operationId=>request('core.act.portal-prepare.v13',{operationId,route,payload:{...submit,effectRef},basis}),true);
  }auth.assert(ticket);if(terminal(answer))for(const stage of [uploadSlot,submitSlot])storage.removeItem((await journalName(stage)).name);return legacyResult(answer);}finally{active.delete(lock)}
 }
 async function sendJustificationProof(payload){
  delete payload.requestId;const file=payload.documentoComprobatorio;exact(file,['nomeArquivo','mimeType','conteudoBase64']);
  const ticket=auth.capture(),mime=proofMimeTypes[String(file.nomeArquivo).split('.').pop().toLowerCase()];need(typeof file.nomeArquivo==='string'&&file.nomeArquivo.length<=240&&mime&&(!file.mimeType||file.mimeType===mime)&&typeof file.conteudoBase64==='string'&&file.conteudoBase64.length<=69905068);
  let binary;try{binary=atob(file.conteudoBase64);}catch{fail('VALIDATION_ERROR')}need(binary.length>0&&binary.length<=50*1024*1024);const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0)),sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');auth.assert(ticket);
  const fileDescriptor={name:file.nomeArquivo,mime,size:bytes.length,sha256},finalPayload={...payload,linkDocumentoComprobatorio:''};delete finalPayload.documentoComprobatorio;
  if(!load((await journalName('justification-proof:'+payload.idAtividade+':upload')).name)){const routed=await storageFlow.execute({kind:'proof',resourceId:payload.idAtividade,descriptor:fileDescriptor,bytes,begin:{route:'/v2/justificativas/documento/iniciar',payload:{idAtividade:payload.idAtividade,idRegistroPresenca:payload.idRegistroPresenca||'',fileDescriptor,confirmouCienciaForaPrazo:payload.confirmouCienciaForaPrazo}},submit:{route:'/v2/justificativas/enviar',payload:finalPayload}});if(routed)return legacyResult(routed);}
  const intent={payload:finalPayload,fileDescriptor},slot='justification-proof:'+payload.idAtividade,uploadSlot=slot+':upload',submitSlot=slot+':submit',lock=(await journalName('flow:'+slot)).name;
  if(active.has(lock))fail('COMMAND_PENDING');active.add(lock);
  try{let answer;const prior=load((await journalName(submitSlot)).name);
   if(prior?.selector)answer=await execute(submitSlot,intent,()=>fail('COMMAND_RECONCILIATION_REQUIRED'),true);
   else{const started=await execute(uploadSlot,intent,operationId=>request('core.act.portal-prepare.v13',{operationId,route:'/v2/justificativas/documento/iniciar',payload:{idAtividade:payload.idAtividade,idRegistroPresenca:payload.idRegistroPresenca||'',fileDescriptor,confirmouCienciaForaPrazo:payload.confirmouCienciaForaPrazo}}),true);
    if(started.businessState!=='COMMIT_APPLIED')return legacyResult(started);need(started.result?.effectRef?.kind==='outbox');const proofUploadRef=started.result.effectRef;
    const uploaded=await request('core.act.workspace-upload.v13',{effectRef:proofUploadRef,contentBase64:file.conteudoBase64});if(uploaded.state!=='CONFIRMED')return {ok:false,errorCode:'COMMAND_PENDING',message:'O comprovante está sendo confirmado. Repita o envio para consultar a mesma operação.'};
    answer=await execute(submitSlot,intent,operationId=>request('core.act.portal-prepare.v13',{operationId,route:'/v2/justificativas/enviar',payload:{...finalPayload,proofUploadRef}}),true);
   }
   auth.assert(ticket);if(terminal(answer))for(const key of [uploadSlot,submitSlot]){const journal=await journalName(key);storage.removeItem(journal.name);}return legacyResult(answer);
  }finally{active.delete(lock)}
 }
 async function sendMaterial(payload){
  delete payload.requestId;exact(payload,['idApresentacao','nomeArquivoOriginal','mimeType','conteudoBase64','observacoes',...('correctionNotice'in payload?['correctionNotice']:[]),...('publicAvailability'in payload?['publicAvailability']:[])]);
  if(payload.publicAvailability!==undefined){exact(payload.publicAvailability,['authorized','instrumentId','versionId','versionBindingKey','purposeId',...('versionNumber'in payload.publicAvailability?['versionNumber']:[])]);need(typeof payload.publicAvailability.authorized==='boolean');}
  const ticket=auth.capture(),shown=materialGenerations.get(payload.idApresentacao);
  if(!shown||shown.uid!==ticket.uid||shown.generation!==ticket.generation)fail('STALE_AUTHORIZATION');
  need(typeof payload.conteudoBase64==='string'&&payload.conteudoBase64.length<=69905068&&typeof payload.nomeArquivoOriginal==='string'&&payload.nomeArquivoOriginal.length<=240);
  let binary;try{binary=atob(payload.conteudoBase64);}catch{fail('VALIDATION_ERROR')}
  need(binary.length>0&&binary.length<=50*1024*1024);const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');auth.assert(ticket);
  const mimeByExtension={pdf:'application/pdf',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',odp:'application/vnd.oasis.opendocument.presentation'};
  const mime=mimeByExtension[payload.nomeArquivoOriginal.split('.').pop().toLowerCase()];need(mime&&(!payload.mimeType||payload.mimeType===mime));
  const paOpt=payload.publicAvailability!==undefined?{publicAvailability:payload.publicAvailability}:{};
  if(!load((await journalName('material:'+payload.idApresentacao+':upload')).name)){const descriptor={name:payload.nomeArquivoOriginal,mime,size:bytes.length,sha256},routed=await storageFlow.execute({kind:'material',resourceId:payload.idApresentacao,descriptor,bytes,begin:{route:'/v2/apresentacoes/material/iniciar',payload:{idApresentacao:payload.idApresentacao,basis:shown.basis,fileDescriptor:descriptor}},submit:{route:'/v2/apresentacoes/material/submeter',payload:{notes:payload.observacoes||'',...paOpt}},...(payload.correctionNotice?{notice:{idApresentacao:payload.idApresentacao,...payload.correctionNotice}}:{})});if(routed)return legacyResult(routed);}
  const intent={idApresentacao:payload.idApresentacao,opportunityId:shown.opportunityId||null,fileDescriptor:{name:payload.nomeArquivoOriginal,mime,size:bytes.length,sha256},notes:payload.observacoes||'',...paOpt},slot='material:'+payload.idApresentacao,{name:lockName}=await journalName('flow:'+slot);
  if(active.has(lockName))fail('COMMAND_PENDING');active.add(lockName);
  const uploadSlot=slot+':upload',submitSlot=slot+':submit';
  try{
   const submitJournal=await journalName(submitSlot),prior=load(submitJournal.name);let answer;
   // A lost final response is recovered before rechecking a now-consumed upload
   // or an answered correction opportunity. Only opaque selectors are stored.
   if(prior?.selector)answer=await execute(submitSlot,intent,()=>fail('COMMAND_RECONCILIATION_REQUIRED'),true);
   else{
    let basis=shown.basis;const pendingUpload=load((await journalName(uploadSlot)).name);if(payload.correctionNotice&&!pendingUpload?.selector){exact(payload.correctionNotice,['opportunityId','opportunityRevision','dueAt','acknowledged']);need(payload.correctionNotice.acknowledged===true);const notice=await request('core.act.material-notice.v13',{idApresentacao:payload.idApresentacao,...payload.correctionNotice});need(notice.ok&&notice.opportunityId===payload.correctionNotice.opportunityId);basis=notice.basis;auth.assert(ticket);}
    const started=await execute(uploadSlot,intent,operationId=>request('core.act.material-begin.v13',{operationId,idApresentacao:intent.idApresentacao,basis,fileDescriptor:intent.fileDescriptor}),true);
    if(started.businessState!=='COMMIT_APPLIED')return legacyResult(started);
    need(started.result?.effectRef?.kind==='outbox');
    const effectRef=started.result.effectRef,result=await request('core.act.workspace-upload.v13',{effectRef,contentBase64:payload.conteudoBase64});
    if(result.state!=='CONFIRMED')return {ok:false,errorCode:'COMMAND_PENDING',message:'O arquivo está sendo confirmado. Repita o envio para consultar a mesma operação.'};
    answer=await execute(submitSlot,intent,operationId=>request('core.act.material-submit.v13',{operationId,effectRef,notes:intent.notes,...paOpt}),true);
   }
   auth.assert(ticket);if(terminal(answer)){for(const key of [uploadSlot,submitSlot]){const journal=await journalName(key);auth.assert(ticket);storage.removeItem(journal.name);}}
   return legacyResult(answer);
  }finally{active.delete(lockName)}
 }
 async function reviewMaterial(payload){
  delete payload.requestId;exact(payload,['idApresentacao','decisao','observacaoPublica','observacaoInterna',...('prazoCorrecao'in payload?['prazoCorrecao']:[])]);need(['APROVAR','DISPENSAR','SOLICITAR_AJUSTE'].includes(payload.decisao));if(payload.decisao==='SOLICITAR_AJUSTE')need(typeof payload.prazoCorrecao==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(payload.prazoCorrecao));
  const ticket=auth.capture(),shown=materialGenerations.get(payload.idApresentacao);if(!shown||shown.uid!==ticket.uid||shown.generation!==ticket.generation)fail('STALE_AUTHORIZATION');
  const root='material-review:'+payload.idApresentacao,{name:lockName}=await journalName('flow:'+root);if(active.has(lockName))fail('COMMAND_PENDING');active.add(lockName);
  const stages=payload.decisao==='DISPENSAR'?['REVIEW']:payload.decisao==='SOLICITAR_AJUSTE'?(shown.termsRevision?['TERMS']:['REVIEW','REQUEST','OPPORTUNITY']):['REVIEW','RECEIVE','EVALUATE'];let priorSelector,answer;
  try{let legacyPending=false;for(const stage of stages)if(load((await journalName(root+':'+stage)).name))legacyPending=true;
   if(!legacyPending){const routed=await materialReviewNode.execute(payload,shown);if(routed)return legacyResult(routed);}
   for(const stage of stages){
    answer=await execute(root+':'+stage,payload,operationId=>request('core.act.material-review.v13',{operationId,idApresentacao:payload.idApresentacao,basis:shown.basis,decision:payload.decisao,publicReason:payload.observacaoPublica,internalReason:payload.observacaoInterna,stage,...(payload.decisao==='SOLICITAR_AJUSTE'?{dueCivilDate:payload.prazoCorrecao,...(shown.termsRevision?{opportunityRevision:shown.termsRevision}:{})}:{}),...(priorSelector?{priorSelector}:{})}),true);
    if(answer.businessState!=='COMMIT_APPLIED')break;
    const journal=await journalName(root+':'+stage);priorSelector=load(journal.name)?.selector;need(priorSelector);
   }
   auth.assert(ticket);if(terminal(answer)){for(const stage of stages){const journal=await journalName(root+':'+stage);auth.assert(ticket);storage.removeItem(journal.name);}}
   return legacyResult(answer);
  }finally{active.delete(lockName)}
 }
 async function apiPost(route,params={}){
  if(route==='/meu-vinculo/notificacoes/leitura')return specializedReaders.read({route,params});
  if(route==='/admin/comunicacoes/executar')return communicationsClient.command(params);
  if(route==='/admin/comunicacoes')fail('CONTRACT_NOT_AVAILABLE');
  if(route==='/documentos/manifestacoes/registrar'){const q=JSON.parse(params.payload);return {ok:true,data:await documentManifestations.record(q)};}
  if(route==='/privacidade/preferencias'){const q=JSON.parse(params.payload);return {ok:true,data:await privacySelf.updatePreferences(q)};}
  if(route==='/privacidade/imagem'){const q=JSON.parse(params.payload);return {ok:true,data:await privacySelf.recordImageManifestation(q)};}
  if(route==='/privacidade/apresentacoes/revogar'){const q=JSON.parse(params.payload);return {ok:true,data:await privacySelf.revokePresentationAvailability(q)};}
  if(route==='/privacidade/solicitacoes'){const q=JSON.parse(params.payload);return {ok:true,data:await privacyGov.selfSubmit(q)};}
  if(route==='/admin/gestao-institucional/privacidade/solicitacoes/criar'){const q=JSON.parse(params.payload);return {ok:true,data:await privacyGov.createRequest(q)};}
  if(route==='/admin/gestao-institucional/privacidade/solicitacoes/atualizar'){const q=JSON.parse(params.payload);return {ok:true,data:await privacyGov.updateRequest(q)};}
  if(route==='/admin/gestao-institucional/privacidade/incidentes/criar'){const q=JSON.parse(params.payload);return {ok:true,data:await privacyGov.createIncident(q)};}
  if(route==='/admin/gestao-institucional/privacidade/incidentes/atualizar'){const q=JSON.parse(params.payload);return {ok:true,data:await privacyGov.updateIncident(q)};}
  if(route==='/admin/pessoas/contas'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);return {ok:true,data:await memberNode.binding(q.phase,q.payload)};}
  if(route==='/admin/ingressos-membros/cursos/salvar'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status'].includes(q.phase));return {ok:true,data:await memberNode.courseCatalog(q.phase,q.payload)};}
  if(route==='/admin/gestao-institucional/governanca/editar'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status','document','attachment'].includes(q.phase));return {ok:true,data:await institutionalGovernance.run(q.phase,q.payload)};}
  if(route==='/admin/gestao-institucional/normas/editar'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status','attachment'].includes(q.phase));return {ok:true,data:await institutionalNorm.run(q.phase,q.payload)};}
  if(route==='/admin/gestao-institucional/parametros/editar'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status'].includes(q.phase));return {ok:true,data:await institutionalParameter.run(q.phase,q.payload)};}
  if(route==='/admin/gestao-institucional/visibilidade'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status'].includes(q.phase));return {ok:true,data:await institutionalVisibility.run(q.phase,q.payload)};}
  if(route==='/admin/gestao-institucional/editar'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status'].includes(q.phase));return {ok:true,data:await institutionalEditor.run(q.phase,q.payload)};}
  if(route==='/admin/gestao-institucional/registro'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status'].includes(q.phase));const data=await institutionalRegistry.run(q.phase,q.payload);if(typeof document!=='undefined'&&data?.publicUpdate)document.dispatchEvent(new CustomEvent('portal:public-content-updated',{detail:data}));return {ok:true,data};}
  if(route==='/admin/conteudo-publico/editar'){const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['preview','execute','status'].includes(q.phase));const data=await editorialEditor.run(q.phase,q.payload);if(typeof document!=='undefined'&&data?.publicUpdate)document.dispatchEvent(new CustomEvent('portal:public-content-updated',{detail:data}));return {ok:true,data};}
  if(route==='/admin/conteudo-publico/midia'){if(params?.phase==='transfer'){exact(params,['phase','outboxId','bytes',...('onProgress'in params?['onProgress']:[]),...('signal'in params?['signal']:[])]);return {ok:true,data:await storageFiles.uploadEditorial(params.outboxId,params.bytes,{onProgress:params.onProgress||null,signal:params.signal||null})};}const q=JSON.parse(params.payload);exact(q,['phase','payload']);need(['asset','progress','finalize'].includes(q.phase));if(q.phase==='asset')return {ok:true,data:await storageFiles.fetchEditorialAsset(q.payload)};if(q.phase==='progress')return {ok:true,data:await storageFiles.editorialProgress(q.payload.outboxId)};return {ok:true,data:await storageFiles.finalizeEditorial(q.payload)};}

  let payload;try{payload=memberWriteRoutes.includes(route)&&params&&Object.getPrototypeOf(params)===Object.prototype&&!Object.hasOwn(params,'payload')?params:JSON.parse(params.payload);}catch{fail('SCHEMA_UNSUPPORTED')}
  if(route==='/v2/apresentacoes/titulo-eixo/registrar'&&payload.arquivo){
   const {arquivo,requestId,...registration}=payload,id=registration.idApresentacao,t=auth.capture(),shown=presentationGenerations.get(id);
   if(!shown||shown.uid!==t.uid||shown.generation!==t.generation)fail('STALE_AUTHORIZATION');
   need(typeof arquivo.conteudoBase64==='string'&&arquivo.conteudoBase64.length<=69905068);
   const bytes=Uint8Array.from(atob(arquivo.conteudoBase64),c=>c.charCodeAt(0));
   need(bytes.length>0&&bytes.length<=50*1024*1024);
   const sha256=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
   auth.assert(t);
   const descriptor={name:arquivo.name,mime:arquivo.mime,size:bytes.length,sha256};
   const answer=await storageFlow.execute({kind:'administrative-'+registration.section,resourceId:id,descriptor,bytes,context:{basis:shown.basis},
    begin:{route,payload:{...registration,fileDescriptor:descriptor}},submit:{route,payload:registration},
    uploadFile:(provider,effectRef)=>{
     auth.assert(t);
     if(provider==='GOOGLE_DRIVE_V3')return request('core.act.workspace-upload.v13',{effectRef,contentBase64:arquivo.conteudoBase64});
     need(provider==='GOOGLE_CLOUD_STORAGE');
     return storageFiles.upload(effectRef,bytes);
    }});
   return legacyResult(answer);
  }
  if(memberWriteRoutes.includes(route))return memberOperations.post(route,payload);
  if(controlledSave.scope(route,payload)){const answer=await controlledSave.execute(route,payload);if(answer)return legacyResult(answer);}
  if(activityCommands.scope(route,payload)){const answer=await activityCommands.execute(route,payload);if(answer)return route==='/atividades/modelo/validar'?answer:legacyResult(answer);}
  if(['/v2/apresentacoes/foto/registrar','/v2/apresentacoes/foto/revisar'].includes(route))return photoAction(route,payload);
  if(route==='/v2/justificativas/enviar'&&payload.documentoComprobatorio)return sendJustificationProof(payload);
  if(route==='/v2/apresentacoes/material/registrar')return sendMaterial(payload);
  if(route==='/v2/apresentacoes/material/revisar')return reviewMaterial(payload);
  if(route==='/atividades/modelo/validar'&&flowCommands.scope(route,payload)){const preview=await flowCommands.execute(route,payload);if(preview)return preview;}
  if(route==='/atividades/modelo/validar')return request('core.act.portal-preview.v13',{route,payload});
  if(route==='/atividades/chamada/salvar')return legacyResult(await saveChamada(payload));
  // Legacy requestId is a UI correlation hint. The shared journal owns recovery,
  // so a reload-generated hint must not change the protected business intent.
  let basis;if(route.startsWith('/v2/apresentacoes/')){delete payload.requestId;const ticket=auth.capture(),prior=presentationGenerations.get(payload.idApresentacao);if(!prior||prior.uid!==ticket.uid||prior.generation!==ticket.generation)fail('STALE_AUTHORIZATION');basis=prior.basis;}
  if(flowCommands.scope(route,payload)){const routed=await flowCommands.execute(route,payload,basis?{basis}:{});if(routed)return legacyResult(routed);}
  if(route==='/admin/eixos-tematicos/salvar')fail('CONTRACT_NOT_AVAILABLE');
  const answer=await execute((route.startsWith('/v2/apresentacoes/')?'presentation:':route.startsWith('/v2/justificativas/')?'justification:':'activity:')+(payload.idApresentacao||payload.idJustificativa||payload.idAtividade||'new'),{route,payload},operationId=>request('core.act.portal-prepare.v13',{operationId,route,payload,...(basis?{basis}:{})}));
  return legacyResult(answer);
 }
 async function invalidateAfter(work){try{return await work()}finally{directReaders.clear();specializedReaders.clearCache?specializedReaders.clearCache():specializedReaders.clear()}}
 function clear(){communicationsClient.clear();specializedReaders.clear();memberOperations.clear();directReaders.clear();generations.clear();presentationGenerations.clear();materialGenerations.clear();commands.clear();}
 const enrollmentClient={
  open:()=>request('core.members.enrollment.open.v13',{}),
  read:()=>request('core.members.enrollment.read.v13',{}),
  submit:(revision,action,payload={})=>execute('enrollment:'+action,{revision,action,payload},operationId=>request('core.members.enrollment.prepare.v13',{operationId,revision,action,payload})),
  pending:async(action)=>{
   const actions=action?[action]:['COMPLETE','ACKNOWLEDGE','IMAGE','SAVE','ACCEPT','DECLINE'];
   for(const kind of actions){
    const nodePending=await memberNode.pendingEnrollment(kind);
    if(nodePending)return nodePending;
    const {name}=await journalName('enrollment:'+kind);
    const entry=load(name);
    if(entry?.selector)return {action:kind,operationId:entry.operationId,commandType:entry.selector.commandType,updatedAt:null};
   }
   return null;
  },
  recover:(action='COMPLETE')=>trackInFlight('recuperação de cadastro',async()=>{
   const nodeRec=await memberNode.recoverEnrollment(action);
   if(nodeRec?.found)return {status:nodeRec.dto.receipt?.state==='COMPLETED'?'COMPLETED':nodeRec.dto.receipt?.state==='FAILED'?'FAILED':'PENDING',dto:nodeRec.dto};
   if(nodeRec?.notFound){
    const current=await enrollmentClient.read();
    if(current?.ok&&current.data?.terminal){nodeRec.clear();return {status:current.data.status,data:current.data};}
    if(current?.ok&&current.data){return {status:'NOT_PERSISTED',data:current.data};}
   }
   const {name}=await journalName('enrollment:'+action);
   const entry=load(name);
   if(entry?.selector){
    const answer=await recover(entry);
    if(terminal(answer))storage.removeItem(name);
    return {status:answer.receipt?.state==='COMPLETED'?'COMPLETED':answer.receipt?.state==='FAILED'?'FAILED':'PENDING',dto:answer};
   }
   const current=await enrollmentClient.read();
   if(current?.ok&&current.data?.terminal)return {status:current.data.status,data:current.data};
   return {status:'NOT_PERSISTED',data:current?.data||null};
  })
 };
 return frozen({permissionsClient,isBlockedReadRoute:route=>Boolean(specializedReadersConfig?.blockedRoutes?.includes(route)),readAttendanceCase:(cycleId,personId)=>readAttendanceCase(specializedReaders,cycleId,personId),memberTracking:()=>request('core.members.portal-read.v13',{route:'/meu-vinculo/acompanhamento',params:{}}),enrollment:enrollmentClient,invalidateReads:()=>{directReaders.clear();specializedReaders.clearCache?specializedReaders.clearCache():specializedReaders.clear()},memberOwn:async view=>{if(fixtureUid(auth.uid))return decodeOwnRead(await request('core.members.own-read.v13',{view}),view);try{return decodeOwnRead((await directReaders.read('self'))[view],view)}catch(e){if(['permission-denied','not-found','SCHEMA_UNSUPPORTED'].includes(e.code))return decodeOwnRead(await ownRecovery.recover(view),view);throw e;}},context:async force=>{if(fixtureUid(auth.uid))return contextRead();try{return await directReaders.read('context',force,null,true)}catch(e){if(['permission-denied','not-found','SCHEMA_UNSUPPORTED'].includes(e.code))return contextRead();throw e;}},apiGet,apiPost:(...args)=>invalidateAfter(()=>apiPost(...args)),read:input=>request('core.act.read.v13',input),command:input=>invalidateAfter(()=>execute(input.commandType+':'+canonical(input.payload),input,operationId=>request('core.act.prepare.v13',{...input,operationId}))),readChamada,saveChamada:payload=>invalidateAfter(()=>saveChamada(payload)),clear,dispose:()=>{clear();specializedReaders.dispose();workspaceReaders.dispose();storageFiles.dispose();memberNode.dispose();memberOperations.dispose();ownRecovery.dispose();directReaders.dispose();projectionRecovery.dispose();commands.dispose();}});
}


