import {journalStorage} from './journal-storage.mjs';
import {createContextRefresh} from './context-refresh.mjs';
import {createMemberTracking} from './member-tracking.mjs';
import {createActBrowserClient} from '../act-command/act-browser-client.mjs';
import {actFlowContracts} from '../act-command/act-flow-contracts.mjs';
import {memberReadRoutes,memberWriteRoutes} from '../act-command/member-operations.mjs';
import {ACT_ENABLED,actUid} from './act-environment.mjs';
import {installActFacade} from './guard.mjs';

// Current Portal screens receive their existing facade. UI hints never authorize a writer.
export async function attachActivities(portal,db,sdk){
 const {auth}=portal,client=createActBrowserClient({auth,db,sdk,storage:journalStorage(),enabled:ACT_ENABLED});
 const tracking=createMemberTracking({auth,read:()=>client.memberTracking()});
 let context=null,contextPaused=false,wasSuspended=false,refreshing=null,contextEpoch=0,members=null,membersReady=false,memberRefresh=null,contextError=null;
 const renewal=createContextRefresh({visibility:document,renew:async()=>{if(await refresh(true))await refreshMembers();},invalidate:()=>{wasSuspended=true;contextPaused=true;membersReady=false;window.PortalDevContext.act=null;window.PortalDevContext.members=null;document.dispatchEvent(new CustomEvent('portal:act-session-suspended',{detail:{reason:'PROOF_EXPIRED',transient:true}}));}});
 const current=()=>!contextPaused&&!!context&&actUid(auth.uid)&&Date.now()<context.validUntil;
 function badge(profile){let el=document.getElementById('dev-admin-profile');if(profile==='DEV_ADMIN'){if(!el){el=document.createElement('span');el.id='dev-admin-profile';el.className='status-pill';document.getElementById('estado-acesso')?.after(el);}el.textContent='Administrador DEV';}else el?.remove();}
 const HARD_CLEAR_REASONS=new Set(['EXPLICIT','AUTH_CLEAR:AUTH_REQUIRED','AUTH_CLEAR:ACCESS_REVOKED','AUTH_CLEAR:IDENTITY_CHANGED','CONTEXT_READ:ACCESS_REVOKED','CONTEXT_READ:AUTH_REQUIRED','CONTEXT_READ:IDENTITY_CHANGED']);
 const TRANSIENT_CONTEXT_CODES=new Set(['REQUEST_TIMEOUT','SERVICE_UNAVAILABLE','RECONCILIATION_REQUIRED','COMMAND_RECONCILIATION_REQUIRED','APP_CHECK_UNAVAILABLE','OFFLINE','OFFLINE_NOT_ALLOWED','READ_UNAVAILABLE']);
 function extractReasonCode(reason){const raw=String(reason||'');const idx=raw.indexOf(':');return idx>=0?raw.slice(idx+1):raw;}
 function isTransientReason(reason){
  const text=String(reason||'');
  if(HARD_CLEAR_REASONS.has(text))return false;
  if(text==='READ_UNAVAILABLE'||text==='PROOF_EXPIRED')return true;
  if(text.startsWith('AUTH_CLEAR:STALE')||text.startsWith('AUTH_CLEAR:OFFLINE'))return true;
  if(text.startsWith('CONTEXT_READ:')){
   const code=extractReasonCode(text);
   return TRANSIENT_CONTEXT_CODES.has(code)||code.startsWith('appCheck/');
  }
  return false;
 }
 function clear(reason="EXPLICIT"){
  if(typeof location!=="undefined"&&location.hostname==="geapa-convergencia-dev.web.app")console.warn("ACT_CONTEXT_INVALIDATION",String(reason).replace(/[^A-Za-z0-9_:/,-]/g,"_").slice(0,180));
  const reasonText=String(reason||'EXPLICIT');
  const code=extractReasonCode(reasonText);
  const hard=HARD_CLEAR_REASONS.has(reasonText);
  const transient=!hard&&isTransientReason(reasonText);
  if(transient){
   wasSuspended=true;
   contextPaused=true;
   contextError=null;
   membersReady=false;
   window.PortalDevContext.act=null;
   window.PortalDevContext.members=null;
   document.dispatchEvent(new CustomEvent('portal:act-session-suspended',{detail:{reason:reasonText,code,transient:true}}));
   return;
  }
  tracking.clear();badge(null);contextEpoch++;context=null;contextPaused=false;contextError=null;refreshing=null;memberRefresh=null;
  if(hard||!reasonText.startsWith('CONTEXT_READ:'))renewal.cancel();
  client.clear();window.PortalDevContext.act=null;members=null;membersReady=false;window.PortalDevContext.members=null;
  if(hard){wasSuspended=false;window.PortalDevContext.identityScope=null;}
  document.dispatchEvent(new CustomEvent(hard?'portal:act-session-cleared':'portal:act-session-suspended',{detail:{reason:reasonText,code,transient:false}}));
  window.PortalGeapaNavigation?.atualizarMenu();
 }
 async function refresh(force=false){
  if(!ACT_ENABLED||!actUid(auth.uid)){clear();return false;}
  if(current()&&!force)return true;
  if(refreshing)return refreshing.promise;
  const ticket=auth.capture(),epoch=contextEpoch,task={promise:null};refreshing=task;
  task.promise=(async()=>{try{
   let value=await client.context(force);auth.assert(ticket);
   // A native confirmation can suspend the tab past the server proof's expiry.
   // Fetch one fresh proof; never extend the old proof or retry a command.
   if(epoch===contextEpoch&&value?.schemaVersion==='act-portal-context-v1'&&Number.isFinite(value.validUntil)&&value.validUntil<=Date.now()){
    value=await client.context(true);auth.assert(ticket);
   }
   if(epoch!==contextEpoch)return false;
   if(value?.schemaVersion!=='act-portal-context-v1'||typeof value.board!=='boolean'||!Number.isFinite(value.validUntil))throw Object.assign(Error('ACT_CONTEXT_INVALID'),{code:'SCHEMA_UNSUPPORTED'});
   if(value.validUntil<=Date.now())throw Object.assign(Error('ACT_CONTEXT_EXPIRED'),{code:'AUTH_REFRESH_REQUIRED'});
   const hadSuspended=wasSuspended,sameIdentity=!!context&&context.idPessoa===value.idPessoa;
   const changed=!context||['accessProfile','idPessoa','board','materialOnly','canCreateActivity','canRegisterAttendance','canManageActivity','canRealizeActivity','canConfigureActivity'].some(k=>context[k]!==value[k])||JSON.stringify(context?.navigation?.routes)!==JSON.stringify(value.navigation?.routes)||context?.navigation?.director!==value.navigation?.director;
   if(context&&changed)clear("CONTEXT_CHANGED");
   window.PortalDevContext.identityScope=String(auth.auth?.app?.options?.projectId||'current-project')+':'+auth.uid+':'+auth.generation;context=value;contextPaused=false;wasSuspended=false;contextError=null;if(document.body)delete document.body.dataset.actContextError;badge(value.accessProfile);window.PortalDevContext.act={available:true,board:value.board,materialOnly:value.materialOnly===true,institutionalOnly:value.institutionalOnly===true,navigation:value.navigation,operationalPreferences:value.operationalPreferences,validUntil:value.validUntil};
   renewal.schedule(value.validUntil);
   document.dispatchEvent(new CustomEvent('portal:act-context-ready'));
   if(hadSuspended&&(!changed||sameIdentity))document.dispatchEvent(new CustomEvent('portal:act-context-restored',{detail:{idPessoa:value.idPessoa,changed}}));
   if(changed){const navigation=window.PortalGeapaNavigation;navigation?.atualizarMenu();const route=navigation?.getRotaAtual?.();const modalOpen=!!document.querySelector?.('#atividade-modal:not([hidden]),[role="dialog"]:not([hidden])');if(!document.querySelector?.('[data-geapa-protect-draft]')&&!modalOpen&&['atividades','historico-atividades','frequencia','minhas-apresentacoes','admin-apresentacoes','admin-justificativas','admin-atividades','admin-ciclos-semestres','admin-semestres-letivos'].includes(route))navigation.irPara(route,{atualizarHash:false});}
   return true;
  }catch(error){if(ticket.uid===auth.uid&&ticket.generation===auth.generation&&epoch===contextEpoch){if(error?.code==='AUTH_BINDING_INVALID')auth.requestTokenRefresh?.(ticket);clear("CONTEXT_READ:"+(error?.code||error?.message||"UNAVAILABLE"));contextError=error;if(document.body)document.body.dataset.actContextError=/^[A-Za-z_/-]{1,64}$/.test(error?.code||error?.message||'')?(error.code||error.message):'CONTEXT_UNAVAILABLE';}return false;}
  finally{if(refreshing===task)refreshing=null;}})();return task.promise;
 }
 async function refreshMembers(){
  if(memberRefresh)return memberRefresh.promise;
  if(!current()&&!await refresh())return false;
  const ticket=auth.capture(),epoch=contextEpoch,task={promise:null};memberRefresh=task;
  task.promise=(async()=>{try{
   const response=await client.apiGet('/members/operational-context',{});auth.assert(ticket);
   // A timer may expire ACT while the independent Members read is in flight.
   // Renew the server context before accepting the hint; expiry is not denial.
   if(!current()&&!await refresh())throw Error('MEMBERS_CONTEXT_INVALID');
   auth.assert(ticket);
   if(epoch!==contextEpoch)return false;
   if(!current()||!response?.ok||!response.data)throw Error('MEMBERS_CONTEXT_INVALID');
   const wasReady=membersReady,changed=!members||JSON.stringify(members)!==JSON.stringify(response.data);members=response.data;membersReady=true;
   window.PortalDevContext.members={available:true,...members};
   if(changed||!wasReady){
    const navigation=window.PortalGeapaNavigation;navigation?.atualizarMenu();
    const route=navigation?.getRotaAtual?.(),requested=navigation?.getRequestedRoute?.();
    if(!document.querySelector?.('[data-geapa-protect-draft]')){
     if(['admin-membros','admin-correcoes-cadastrais','admin-solicitacoes-vinculo'].includes(route))navigation.irPara(route,{atualizarHash:false});
     else if(['admin-membros','admin-correcoes-cadastrais','admin-solicitacoes-vinculo'].includes(requested)&&navigation?.isAccessGateVisible?.())navigation.restoreCurrentRoute?.();
    }
   }
   if(changed||!wasReady)document.dispatchEvent(new CustomEvent('portal:members-session-ready',{detail:{changed,recovered:!wasReady}}));
   return true;
  }catch(error){if(epoch===contextEpoch){members=null;membersReady=false;window.PortalDevContext.members=null;const nav=window.PortalGeapaNavigation;nav?.atualizarMenu();if(['admin-membros','admin-correcoes-cadastrais','admin-solicitacoes-vinculo'].includes(nav?.getRotaAtual?.()))nav.restoreCurrentRoute?.();document.dispatchEvent(new CustomEvent('portal:members-session-unavailable',{detail:{code:error?.code||'SERVICE_UNAVAILABLE'}}));}return false;}
  finally{if(memberRefresh===task)memberRefresh=null;}})();return task.promise;
 }
 const routes=new Set(["/documentos/manifestacoes/status","/documentos/manifestacoes/historico","/documentos/manifestacoes/registrar","/documentos/manifestacoes/arquivo","/admin/gestao-institucional/manifestacoes/resumo","/admin/conteudo-publico","/admin/conteudo-publico/editar","/admin/conteudo-publico/midia","/v2/apresentacoes/titulo-eixo/autorizar","/v2/apresentacoes/titulo-eixo/revogar","/v2/apresentacoes/titulo-eixo/regularizar","/v2/apresentacoes/titulo-eixo/registrar",'/admin/atividades/substituicao','/admin/frequencia-rh','/atividades/chamada/extraordinaria/autorizar','/atividades/chamada/extraordinaria/revogar','/admin/ciclos-semestres/parametros','/admin/ciclos-semestres/parametros/salvar','/admin/pessoas/contas','/admin/ingressos-membros/cursos/salvar','/admin/gestao-institucional/governanca/editar','/admin/gestao-institucional/normas/editar','/admin/atividades/modelos/original','/admin/atividades/modelos/aprovar','/admin/atividades/modelos/disponibilidade','/admin/atividades/modelos/uso','/admin/ciclos-semestres/frequencia/salvar','/admin/ciclos-semestres/frequencia/aprovar','/admin/ciclos-semestres/frequencia/reconhecer','/admin/gestao-institucional/editar','/admin/gestao-institucional/registro','/admin/gestao-institucional/parametros/editar','/admin/gestao-institucional/visibilidade','/admin/gestao-institucional','/admin/eixos-tematicos','/admin/eixos-tematicos/salvar','/admin/diretoria-competencias','/act/context','/admin/atividades/conferencia',...memberReadRoutes,...memberWriteRoutes,'/admin/ciclos-semestres','/admin/ciclos-semestres/semestre','/admin/ciclos-semestres/ciclo','/admin/justificativas/janelas','/admin/justificativas/janelas/abrir','/admin/justificativas/janelas/encerrar','/v2/apresentacoes/foto/registrar','/v2/apresentacoes/foto/revisar','/v2/apresentacoes/foto/arquivo','/v2/justificativas/documento/arquivo','/atividades/modelo/membros-apresentadores','/admin/apresentacoes/entrega-publicacao','/admin/apresentacoes/entrega-publicacao/salvar','/admin/apresentacoes/regras','/admin/apresentacoes/regras/salvar','/admin/apresentacoes/cotas','/admin/apresentacoes/cotas/salvar','/v2/apresentacoes/compatibilidade','/v2/apresentacoes/reorganizacao','/admin/apresentacoes/incidencia','/admin/apresentacoes/incidencia/salvar','/admin/apresentacoes/configuracao/salvar','/admin/apresentacoes/planejamento','/admin/apresentacoes/planejamento/salvar','/v2/apresentacoes/finalizacao','/v2/apresentacoes/agenda','/v2/apresentacoes/dinamica','/admin/atividades/configuracoes','/admin/atividades/configuracoes/salvar','/v2/apresentacoes/realizacao','/v2/apresentacoes/material/arquivo','/v2/apresentacoes/material/historico','/v2/apresentacoes/material/revisar','/v2/apresentacoes/material/registrar','/v2/minhas-apresentacoes','/v2/apresentacoes/pendencias','/v2/apresentacoes/eixos','/v2/apresentacoes/titulo-eixo/enviar','/v2/apresentacoes/titulo-eixo/revisar','/v2/apresentacoes/titulo-eixo/reprovar','/v2/apresentacoes/titulo-eixo/retirar','/v2/apresentacoes/titulo-eixo/natureza','/v2/minha-frequencia','/v2/justificativas/pendencias','/v2/justificativas/config','/v2/justificativas/enviar','/v2/justificativas/analisar','/atividades/listar','/atividades/bundle','/atividades/detalhes-preload','/atividades/detalhe','/atividades/modelos','/atividades/chamada','/atividades/chamada/salvar','/atividades/modelo/validar','/atividades/modelo/criar','/admin/atividades','/admin/atividades/detalhe','/admin/atividades/salvar','/admin/atividades/retificacao/propor','/admin/atividades/retificacao/decidir','/admin/atividades/retificacao/revogar','/admin/atividades/realizacao','/admin/atividades/publicar','/admin/atividades/ocultar','/admin/atividades/cancelar','/admin/atividades/reabrir']);
 const messages={APP_CHECK_UNAVAILABLE:'A verificação de segurança está temporariamente indisponível. Seu texto permanece nesta aba. Tente atualizar o acesso e consulte o último envio antes de repetir.',APP_CHECK_INVALID:'Não foi possível validar a verificação de segurança. Seu texto permanece nesta aba; atualize o acesso.',APP_CHECK_REQUIRED:'A verificação de segurança precisa ser concluída antes do envio. Seu texto permanece nesta aba.',SERVICE_UNAVAILABLE:'O serviço está temporariamente indisponível. Seu rascunho foi preservado.',AUTH_REFRESH_REQUIRED:'Atualize o acesso para revalidar sua sessão. Seu rascunho foi preservado.',SCOPE_TOO_LARGE:'Não foi possível preparar este envio por um limite técnico. Nenhuma alteração foi confirmada. Informe o suporte do Portal.',SCOPE_INVALID:'Este registro está fora do escopo operacional habilitado para esta operação neste ambiente. Nenhuma alteração foi salva.',DESTINATION_INVALID:'O destino de armazenamento operacional não corresponde ao ambiente publicado. Nenhuma alteração foi gravada; atualize a página ou acione a administração do Portal.',AUTHORIZATION_DENIED:'Seu acesso não permite consultar estas informações.',M13_AUTHZ_DENIED:'Seu acesso não permite consultar estas informações.',ACCESS_REVOKED:'Seu acesso institucional mudou. Atualize a sessão.',AUTH_BINDING_INVALID:'Sua sessão precisa ser validada novamente.',RECONCILIATION_REQUIRED:'O serviço de consulta está temporariamente indisponível. Tente atualizar mais tarde.',SCHEMA_UNSUPPORTED:'A projeção recebida não é válida. Atualize a consulta; nenhum dado desatualizado foi exibido.',READ_UNAVAILABLE:'A consulta está temporariamente indisponível. Tente atualizar mais tarde.',REQUEST_TIMEOUT:'O tempo de espera terminou. Tente novamente para recuperar o mesmo envio.',HUMAN_DECISION_REQUIRED:'Esta ação depende de uma decisão da Diretoria. Confira os dados e as condições da apresentação.',UNRESOLVED_DEPENDENCY:'Há uma etapa anterior ainda não confirmada. Atualize os dados para conferir a situação.',VALIDATION_ERROR:'Confira os campos informados.',COMMAND_PAYLOAD_INVALID:'Confira os campos informados. Verifique a categoria, a data da decisão (não pode ser futura) e a observação.',ADMISSION_CATEGORY_INVALID:'Selecione uma categoria de entrada válida (Membro ingressante ou Membro efetivo).',ADMISSION_APPROVAL_REQUIRED:'Esta ação depende de confirmação de admissão ou etapa institucional anterior.',ADMISSION_APPROVAL_INACTIVE:'A decisão de admissão vinculada não está mais ativa. Atualize a lista de convites.',ADMISSION_APPROVAL_AMBIGUOUS:'Há uma inconsistência na decisão de admissão deste registro. Atualize os dados e confira o histórico.',PILOT_DISABLED:'Esta operação está temporariamente indisponível neste ambiente.',INCOMPLETE_REQUEST:'Preencha os campos obrigatórios.',STALE_REVISION:'Os dados mudaram desde a abertura da tela. Atualize antes de confirmar.',REVISION_CONFLICT:'Os dados mudaram desde a preparação deste envio. Atualize a consulta antes de tentar novamente.',PILOT_LIMIT_REACHED:'Limite temporário de operações atingido para este ambiente. Aguarde antes de enviar novamente.',RATE_LIMIT_EXCEEDED:'Limite temporário de consultas cadastrais atingido. Aguarde alguns minutos antes de tentar novamente.',GEO_LOCALITY_INVALID:'Localidade geográfica inválida ou incompatível com o catálogo oficial.',COURSE_DUPLICATE_MASK:'Esta máscara de RGA já está cadastrada para outro curso vigente.',COURSE_MASK_OVERLAP:'A máscara informada sobrepõe outra máscara ativa sem exclusividade documental.',COURSE_PRIMARY_REQUIRED:'Defina ao menos um curso principal ativo antes de prosseguir.',COURSE_NOT_ELIGIBLE:'O curso selecionado não está elegível para ingresso no momento.',COURSE_IDENTIFICATION_MISMATCH:'O RGA informado não corresponde ao curso, instituição ou campus selecionado.',COURSE_AMBIGUOUS:'Mais de uma instituição ou curso corresponde a este RGA. Selecione a opção correta.',MASK_LENGTH_INVALID:'Comprimento de máscara de RGA inválido.',MASK_INVALID:'Máscara de RGA inválida.',MASK_INVALID_CHARACTERS:'A máscara aceita apenas #, @, * e caracteres literais alfanuméricos.',MASK_TOO_GENERIC:'A máscara de RGA é genérica demais; inclua identificadores literais específicos.',MASK_INCOMPATIBLE_FORMAT:'Formato de máscara incompatível com o padrão histórico do curso.',RGA_FORMAT_INVALID:'Formato de RGA inválido para o curso ou instituição selecionados.',DOCUMENTARY_IDENTIFICATION_NOT_ALLOWED:'Identificação documental não habilitada para a instituição informada.',PILOT_RESOURCE_DENIED:'Este recurso não está habilitado para esta operação neste ambiente.',DEADLINE_VIOLATION:'O prazo desta ação não está aberto.',FORBIDDEN:'Seu acesso não permite esta ação.',STALE_AUTHORIZATION:'O acesso mudou. Atualize a página para continuar.',COMMAND_PENDING:'A operação está sendo confirmada. Tente novamente para consultar o mesmo envio.',COMMAND_RECONCILIATION_REQUIRED:'Não foi possível confirmar a resposta. Tente novamente para recuperar o mesmo envio.',CONTRACT_NOT_AVAILABLE:'Esta função ainda não está habilitada neste ambiente.',COMMAND_NOT_ADMITTED:'Esta tentativa não foi admitida para execução. Atualize os dados antes de tentar novamente.',CONFIG_CAPABILITY_DISABLED:'Esta operação não está habilitada ou configurada para este recurso neste ambiente.',INVALID_STATE_TRANSITION:'Este registro não está mais no estado esperado para esta ação. Atualize os dados antes de tentar novamente.',CONFLICT:'Há um conflito com os dados atuais da atividade. Atualize a tela antes de tentar novamente.',LEVEL3_AUTHORIZATION_REQUIRED:'Alteração pós-realização de Nível 3 requer proposta formal e autorização da Presidência.',FIELD_PROTECTED_LEVEL4:'Este campo é protegido (Nível 4) e não pode ser alterado.',PROPOSAL_INVALIDATED:'A proposta foi invalidada porque a atividade foi alterada após o envio.',PRESIDENTIAL_AUTHORITY_REQUIRED:'Somente a Presidência (ou Vice-Presidência em substituição formal ou vacância) pode decidir esta retificação.',PRESIDENTIAL_SUBSTITUTION_REQUIRED:'A Vice-Presidência só pode exercer esta atribuição durante vacância presidencial ou substituição regularmente registrada no Core.',CHANNEL_VISIBILITY_RESTRICTED:'Este canal possui restrição de visibilidade ou link de grupo e não pode ser divulgado na Área Pública.',CUSTOM_FIELD_PROTECTED:'Esta chave pertence a campo institucional protegido ou reservado.',PUBLIC_URL_CORRESPONDENCE_CONFLICT:'A URL pública declarada entra em conflito com o registro ou validação institucional.',SELF_APPROVAL_FORBIDDEN:'Não é permitido aprovar ou decidir uma proposta de retificação enviada por você mesmo.',DOCUMENT_MANIFESTATION_REQUIRED:'Aceite da versão vigente dos Termos de Uso pendente para módulos gerais. Seus dados pessoais, correções, frequência, justificativas e envios de apresentação permanecem liberados.',MANIFESTATION_VERSION_CONFLICT:'Uma nova versão material entrou em vigor durante sua leitura. Revise o documento atualizado antes de confirmar.',MANIFESTATION_NOT_REVOCABLE:'Apenas consentimentos específicos opcionais podem ser revogados diretamente.'};
 async function call(method,route,params){try{if(tracking.current()&&route.startsWith('/meu-vinculo/')){if(method!=='apiGet')throw Object.assign(Error(),{code:'ACCESS_REVOKED'});return await tracking.get(route,params);}if(!routes.has(route))throw Object.assign(Error(),{code:'CONTRACT_NOT_AVAILABLE'});if(!await refresh())throw contextError||Object.assign(Error(),{code:'AUTH_REFRESH_REQUIRED'});const ticket=auth.capture(),epoch=contextEpoch;let answer;try{answer=await client[method](route,params,context);}catch(err){if(method==='apiGet'&&err?.code==='AUTH_BINDING_INVALID'&&typeof auth.requestTokenRefresh==='function'){await auth.requestTokenRefresh(ticket);auth.assert(ticket);answer=await client[method](route,params,context);}else throw err;}if(method==='apiGet')auth.assert(ticket);else (auth.assertIdentity||auth.assert).call(auth,ticket);if(method==='apiGet'&&(epoch!==contextEpoch||!current()))throw Object.assign(Error(),{code:'STALE_AUTHORIZATION'});if(answer?.ok===false&&answer?.errorCode==='DOCUMENT_MANIFESTATION_REQUIRED'&&typeof document!=='undefined'){document.dispatchEvent(new CustomEvent('portal:document-manifestation-required',{detail:{route}}));}return answer;}catch(e){const code=typeof e.code==='string'&&e.code.startsWith('appCheck/')?'APP_CHECK_UNAVAILABLE':e.code;if(code==='DOCUMENT_MANIFESTATION_REQUIRED'&&typeof document!=='undefined')document.dispatchEvent(new CustomEvent('portal:document-manifestation-required',{detail:{route}}));const readMessages={SCOPE_TOO_LARGE:'Não foi possível carregar todas as informações desta consulta por um limite técnico. Nenhum dado foi alterado. Atualize a consulta ou informe o suporte do Portal.',DOMAIN_STATE_INVALID:'Não foi possível carregar as informações no momento por uma inconsistência de leitura. Nenhum dado foi alterado. Atualize a consulta.'};return {ok:false,errorCode:code||'COMMAND_RECONCILIATION_REQUIRED',message:method==='apiGet'?(readMessages[code]||(['COMMAND_RECONCILIATION_REQUIRED','REQUEST_TIMEOUT','OFFLINE_NOT_ALLOWED'].includes(e.code)||!messages[code]?'Não foi possível carregar as informações. Atualize a consulta para tentar novamente.':messages[code])):(messages[code]||'Não foi possível concluir a ação. Atualize os dados e tente novamente.')};}}
 async function readAttendanceCase(cycleId,personId) {
  const session=window.PortalDevContext;
  if(!session.authenticated || session.enrollment || session.members?.restrictedTracking)throw Error('ACCESS_REVOKED');
  const ticket=auth.capture();
  const answer=await client.readAttendanceCase(cycleId,personId);
  auth.assert(ticket);
  return answer;
 }
 const contractOnlyWriteRoutes=new Set(['/admin/apresentacoes/regras/salvar','/admin/apresentacoes/configuracao/salvar','/admin/apresentacoes/entrega-publicacao/salvar','/v2/apresentacoes/dinamica']);
 const prodExcludedFlowRoutes=new Set(['/admin/ciclos-semestres/semestre','/admin/ciclos-semestres/frequencia/salvar','/admin/ciclos-semestres/frequencia/aprovar']);
 const alternateWriteTransportRoutes=new Set(['/v2/apresentacoes/foto/iniciar','/v2/apresentacoes/foto/registrar','/v2/apresentacoes/foto/revisar','/v2/justificativas/documento/iniciar']);
 let enabledFlowRoutes=null;
 void (typeof fetch==='function'?fetch('/assets/act-command/act-flow-executor-routes.json',{cache:'no-store',credentials:'omit',redirect:'error'}).then(r=>r.ok?r.json():null).then(cfg=>{if(Array.isArray(cfg?.routes))enabledFlowRoutes=new Set(cfg.routes);}).catch(()=>{}):Promise.resolve());
 const isReadRouteBlocked=route=>client.isBlockedReadRoute(route);
 const isWriteRouteAvailable=route=>{
  if(!routes.has(route)||contractOnlyWriteRoutes.has(route))return false;
  if(actFlowContracts.routes.includes(route)&&!alternateWriteTransportRoutes.has(route)){
   if(enabledFlowRoutes)return enabledFlowRoutes.has(route);
   if(window.PortalGeapaConfig?.DATA_ENVIRONMENT==='PROD'&&prodExcludedFlowRoutes.has(route))return false;
  }
  return true;
 };
 installActFacade({readAttendanceCase,apiGet:(route,params)=>call('apiGet',route,params),apiPost:(route,params)=>call('apiPost',route,params),isReadRouteBlocked,isWriteRouteAvailable});
 window.PortalGeapaConfig=Object.freeze({DATA_ENVIRONMENT:db?.app?.options?.projectId==='portal-geapa'?'PROD':db?.app?.options?.projectId==='geapa-convergencia-dev'?'DEV':'INVALID',READ_ONLY_MODE:false,MOCK_MODE:false,ENABLE_ACTIVITY_MANAGEMENT:true,ENABLE_JUSTIFICATIVAS:true,ENABLE_PROFILE_UPDATES:true,ENABLE_MEMBER_REGISTRATION:true,ENABLE_VINCULO_REQUESTS:true,ATIVIDADES_CACHE_TTL_MS:60000});
 window.PortalGeapaAuth=Object.freeze({hasPermissao:cap=>current()&&membersReady&&(cap==='membros:cadastrar_novos_membros'?members?.canRegister:cap==='membros:confirmar_admissao'?!!members?.canConfirmAdmission:cap==='membros:disponibilizar_convite'?!!members?.canRegister&&members?.canSendInvitation!==false:cap==='membros:supervisionar_ingressos'?members?.canSuperviseEnrollment:cap==='membros:analisar_solicitacoes_vinculo'?members?.canReview:cap==='membros:analisar_correcoes'?members?.canReviewCorrections:cap==='membros:gerenciar_cursos'?!!members?.canManageCourses:false),getUsuarioAtual:()=>current()?{idPessoa:context.idPessoa,nome:context.nome,autenticado:true,portalAtivo:true,perfilPortalEfetivo:context.board?'DIRETORIA':'MEMBRO',perfisPortal:[context.board?'DIRETORIA':'MEMBRO']}:null,canCreateActivity:()=>current()&&context.canCreateActivity,canRegisterAttendance:()=>current()&&context.canRegisterAttendance,canConfigureActivity:()=>current()&&context.canConfigureActivity,canViewActivityDetails:()=>current()});
 await import('../act-ui/ui.js');await import('../act-ui/atividades.js');await import('../act-ui/record-actions.mjs');await import('../act-ui/design-system.mjs');await import('../act-ui/admin-navigation.mjs');await import('../act-ui/admin-atividades.js');await import('../act-ui/portal-v2-readonly.js');await import('../act-ui/functional-governance.mjs');await import('../act-ui/ds-geo-picker.mjs');await import('../act-ui/course-catalog.mjs');await import('../act-ui/admin-cadastro-membros.js');await import('../act-ui/admin-membros.js');await import('../act-ui/admin-correcoes-cadastrais.js');await import('../act-ui/vinculo-solicitacoes.js');await import('../act-ui/document-manifestations-dialog.mjs');await import('../act-ui/member-manifestations-section.mjs');await import('../act-ui/admin-solicitacoes-vinculo.js');
 const onManifestationsUpdated=e=>{client.invalidateReads?.();if(e?.detail?.blocked===false&&(!membersReady||!window.PortalDevContext?.members)&&current())void refreshMembers();};
 if(typeof document!=='undefined'&&typeof document.addEventListener==='function'){document.addEventListener('portal:document-manifestations-updated',onManifestationsUpdated);}
 const originalClear=auth.clear.bind(auth);auth.clear=code=>{clear("AUTH_CLEAR:"+code);originalClear(code)};
 // False means this feature is not enabled for the session. A failed read is
 // different: propagate it so bootstrap cannot turn an outage into a denial.
 return {tracking,enrollment:client.enrollment,invalidateReads:client.invalidateReads,refreshMembers,refresh:async(...args)=>{const result=await refresh(...args);if(!result&&contextError)throw contextError;if(result)void refreshMembers();return result;},clear,memberOwn:client.memberOwn,dispose:()=>{if(typeof document!=='undefined'&&typeof document.removeEventListener==='function')document.removeEventListener('portal:document-manifestations-updated',onManifestationsUpdated);renewal.dispose();clear();tracking.dispose();client.dispose();}};
}
