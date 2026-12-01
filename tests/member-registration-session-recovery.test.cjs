'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),{pathToFileURL}=require('node:url'),{JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setImmediate(r));
const root=p.resolve(__dirname,'..');

function deterministicClock(){
  let now=1000,nextId=0;
  const jobs=new Map();
  return {
    now:()=>now,
    setTimer:(fn,ms)=>{const id=++nextId;jobs.set(id,{at:now+ms,fn});return id;},
    clearTimer:id=>jobs.delete(id),
    async advance(to){
      now=to;
      for(const [id,job]of [...jobs].filter(([,v])=>v.at<=now)){
        jobs.delete(id);
        job.fn();
        await tick();
      }
    }
  };
}

async function createIntegratedFixture(options={}){
  const dom=new JSDOM('<div id="estado-acesso"></div><button type="button" data-member-registration-open>Pré-cadastrar membro</button>',{url:'https://test.invalid',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  w.HTMLElement.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{}];};
  w.eval(fs.readFileSync(p.join(root,'dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));

  const clock=deterministicClock();
  const state={
    uid:'USER_A',
    generation:0,
    canRegister:options.canRegister!==undefined?options.canRegister:true,
    canSuperviseEnrollment:true,
    memberReadError:false,
    contextError:false,
    events:[],
    toasts:[],
    posts:[]
  };
  let pendingContext=null,pendingMembers=null,pendingPost=null;

  const {createContextRefresh}=await import(pathToFileURL(p.join(root,'dist/prod/assets/physical-560120e5c1fbb33e/context-refresh.mjs')));
  const auth={
    get uid(){return state.uid;},
    get generation(){return state.generation;},
    capture:()=>({uid:state.uid,generation:state.generation}),
    assert:t=>{if(t.uid!==state.uid||t.generation!==state.generation)throw Object.assign(Error('STALE_AUTHORIZATION'),{code:'STALE_AUTHORIZATION'});},
    assertIdentity:t=>{if(t.uid!==state.uid||t.generation!==state.generation)throw Object.assign(Error('STALE_AUTHORIZATION'),{code:'STALE_AUTHORIZATION'});},
    clear(){state.generation++;}
  };

  const client={
    context:async()=>{
      if(options.holdContext){
        return new Promise((resolve,reject)=>{pendingContext={resolve,reject};});
      }
      if(state.contextError)throw Object.assign(Error('SERVICE_UNAVAILABLE'),{code:'SERVICE_UNAVAILABLE'});
      return {schemaVersion:'act-portal-context-v1',board:true,validUntil:clock.now()+60000,idPessoa:'P_SYN',nome:'Operador Sintético',accessProfile:'ROLE',navigation:{routes:[],director:true}};
    },
    apiGet:async(route)=>{
      if(route==='/members/operational-context'){
        if(options.holdMembers){
          return new Promise((resolve,reject)=>{pendingMembers={resolve,reject};});
        }
        if(state.memberReadError)throw Object.assign(Error('SERVICE_UNAVAILABLE'),{code:'SERVICE_UNAVAILABLE'});
        return {ok:true,data:{canRegister:state.canRegister,canSuperviseEnrollment:state.canSuperviseEnrollment,canReview:false,canReviewCorrections:false}};
      }
      return {ok:true,data:{items:[]}};
    },
    apiPost:async(route,params)=>{
      const parsed=JSON.parse(params.payload);
      state.posts.push({route,payload:parsed,uid:state.uid});
      if(options.holdPost){
        return new Promise((resolve,reject)=>{pendingPost={resolve,reject};});
      }
      if(options.onPost)return options.onPost(route,parsed);
      return {ok:true,data:{idIngresso:'SYN_ING_001'},message:'Pré-cadastro registrado. O vínculo ainda não está ativo.'};
    },
    clear(){},
    dispose(){},
    enrollment:{},
    memberOwn(){}
  };

  w.PortalDevContext={act:null,members:null};
  w.PortalGeapaNavigation={atualizarMenu(){},getRotaAtual:()=>'admin-membros',irPara(){},restoreCurrentRoute(){}};
  w.PortalGeapaUi={escaparHtml:String,mostrarToast:t=>state.toasts.push(t)};

  for(const ev of ['portal:act-session-suspended','portal:act-context-ready','portal:members-session-ready','portal:members-session-unavailable','portal:act-session-cleared','portal:memberregistered']){
    d.addEventListener(ev,e=>state.events.push({type:ev,detail:e.detail}));
  }

  let facade;
  const actSource=fs.readFileSync(p.join(root,'dist/prod/assets/physical-560120e5c1fbb33e/act-session.mjs'),'utf8')
    .replace(/^import .*;\r?\n/gm,'')
    .replace('export async function attachActivities','async function attachActivities')
    .replace(/await import\('[^']+'\);/g,'');

  const DateShim=Object.assign(function(){return new Date(clock.now());},{now:()=>clock.now()});
  const attach=new Function(
    'createContextRefresh','createMemberTracking','createActBrowserClient','memberReadRoutes','memberWriteRoutes','ACT_ENABLED','actUid','installActFacade','journalStorage','window','document','CustomEvent','Date','setTimeout','clearTimeout',
    actSource+';return attachActivities;'
  )(
    opts=>createContextRefresh({...opts,now:clock.now,setTimer:clock.setTimer,clearTimer:clock.clearTimer,visibility:{hidden:false,addEventListener(){},removeEventListener(){}}}),
    ()=>({clear(){},current:()=>false,dispose(){}}),
    ()=>client,
    ['/members/operational-context','/admin/ingressos-membros'],
    ['/admin/ingressos-membros/cadastrar','/admin/ingressos-membros/convite'],
    true,
    ()=>true,
    value=>{facade=value;w.PortalGeapaApi=value;},
    ()=>({}),
    w,d,w.CustomEvent,DateShim,clock.setTimer,clock.clearTimer
  );

  const session=await attach({auth},{},{});
  w.eval(fs.readFileSync(p.join(root,'src/modules/admin-cadastro-membros.js'),'utf8'));

  return {
    w,d,clock,state,auth,client,session,facade,
    openForm(){
      d.querySelector('[data-member-registration-open]').click();
      return d.querySelector('[data-member-registration-form]');
    },
    fillForm(form,values={}){
      const data={nomeCompleto:'Pessoa Sintética',emailPrincipal:'sintetica@example.invalid',telefone:'66999990000',rga:'202610001',...values};
      for(const [k,v]of Object.entries(data))form.elements[k].value=v;
      form.elements.nomeCompleto.dispatchEvent(new w.Event('input',{bubbles:true}));
      return data;
    },
    submitForm(form){
      form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    },
    resolveContext(){
      const p=pendingContext;pendingContext=null;
      p.resolve({schemaVersion:'act-portal-context-v1',board:true,validUntil:clock.now()+60000,idPessoa:'P_SYN',nome:'Operador Sintético',accessProfile:'ROLE',navigation:{routes:[],director:true}});
    },
    resolveMembers(data){
      const p=pendingMembers;pendingMembers=null;
      p.resolve({ok:true,data:data||{canRegister:state.canRegister,canSuperviseEnrollment:state.canSuperviseEnrollment,canReview:false,canReviewCorrections:false}});
    },
    rejectMembers(err){
      const p=pendingMembers;pendingMembers=null;
      p.reject(err||Object.assign(Error('SERVICE_UNAVAILABLE'),{code:'SERVICE_UNAVAILABLE'}));
    },
    resolvePost(res){
      const p=pendingPost;pendingPost=null;
      p.resolve(res);
    },
    rejectPost(err){
      const p=pendingPost;pendingPost=null;
      p.reject(err);
    },
    close(){session.dispose();w.close();}
  };
}

test('ACT recovered before Members keeps registration dialog suspended until Members confirms, then submits cleanly',async()=>{
  const f=await createIntegratedFixture({holdMembers:true});
  await f.session.refresh();
  await tick();
  f.resolveMembers({canRegister:true,canSuperviseEnrollment:true});
  await tick();

  const form=f.openForm();
  f.fillForm(form);
  const modal=f.d.getElementById('member-registration-modal');
  const submitBtn=form.querySelector('[data-member-registration-submit]');
  a.equal(submitBtn.disabled,false);

  // Soft clear (e.g., transient context outage) suspends dialog and clears both ACT and Members.
  f.session.clear('CONTEXT_READ:SERVICE_UNAVAILABLE');
  await tick();
  a.equal(modal.dataset.geapaSuspended,'true');
  a.equal(submitBtn.disabled,true);

  // Step 1: ACT recovers FIRST; Members is still in-flight (held).
  await f.session.refresh(true);
  await tick();
  // Dialog MUST remain suspended and button MUST remain disabled!
  a.equal(modal.dataset.geapaSuspended,'true');
  a.equal(submitBtn.disabled,true);
  a.equal(f.w.PortalGeapaAuth.hasPermissao('membros:cadastrar_novos_membros'),false);
  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,0);
  a.match(form.querySelector('[data-member-registration-feedback]').textContent,/Acesso em revalidação/i);

  // Step 2: Members recovers -> dialog unsuspends, draft preserved, submit succeeds!
  f.resolveMembers({canRegister:true,canSuperviseEnrollment:true});
  await tick();
  a.equal(modal.dataset.geapaSuspended,undefined);
  a.equal(submitBtn.disabled,false);
  a.equal(form.elements.nomeCompleto.value,'Pessoa Sintética');
  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,1);
  a.match(modal.textContent,/Pré-cadastro registrado/);
  a.match(modal.textContent,/SYN_ING_001/);
  f.close();
});

test('Members recovery with identical permissions after proof expiry re-enables registration button',async()=>{
  const f=await createIntegratedFixture({holdMembers:true});
  const initRefresh=f.session.refresh();
  await tick();
  f.resolveMembers({canRegister:true,canSuperviseEnrollment:true});
  await initRefresh;
  await tick();

  const form=f.openForm();
  f.fillForm(form);
  const modal=f.d.getElementById('member-registration-modal');
  const submitBtn=form.querySelector('[data-member-registration-submit]');
  a.equal(submitBtn.disabled,false);

  // Deterministic clock: expire proof while slow renewal hasn't finished Members.
  // First hold context so proactive renewal at t=31000 is in-flight when expiry hits at t=61000.
  f.state.events.length=0;
  f.client.context=()=>new Promise(resolve=>{
    setImmediate(()=>resolve({schemaVersion:'act-portal-context-v1',board:true,validUntil:f.clock.now()+60000,idPessoa:'P_SYN',nome:'Operador Sintético',accessProfile:'ROLE',navigation:{routes:[],director:true}}));
  });
  await f.clock.advance(61001);
  a.equal(modal.dataset.geapaSuspended,'true');
  a.equal(submitBtn.disabled,true);
  // ACT recovered, Members still pending -> button stays disabled!
  a.equal(f.w.PortalGeapaAuth.hasPermissao('membros:cadastrar_novos_membros'),false);

  // Resolve Members with IDENTICAL permissions (changed === false)!
  f.resolveMembers({canRegister:true,canSuperviseEnrollment:true});
  await tick();
  a(f.state.events.some(e=>e.type==='portal:members-session-ready'));
  a.equal(modal.dataset.geapaSuspended,undefined);
  a.equal(submitBtn.disabled,false);
  a.equal(form.elements.rga.value,'202610001');

  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,1);
  a.match(modal.textContent,/Pré-cadastro registrado/);
  f.close();
});

test('in-flight registration surviving proof suspension delivers confirmed receipt without duplicate',async()=>{
  const f=await createIntegratedFixture({holdPost:true});
  await f.session.refresh();
  await f.session.refreshMembers();

  const form=f.openForm();
  f.fillForm(form);
  const modal=f.d.getElementById('member-registration-modal');
  const submitBtn=form.querySelector('[data-member-registration-submit]');

  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,1);
  a.equal(submitBtn.disabled,true);
  a.equal(modal.getAttribute('aria-busy'),'true');
  a.match(form.querySelector('[data-member-registration-feedback]').textContent,/Operação em processamento/i);

  // Proof suspends while apiPost is in-flight!
  f.session.clear('CONTEXT_READ:SERVICE_UNAVAILABLE');
  await tick();
  a.equal(modal.dataset.geapaSuspended,'true');

  // Server confirms while suspended -> MUST NOT be silently dropped!
  f.resolvePost({ok:true,data:{idIngresso:'SYN_INFLIGHT_OK'},message:'Pré-cadastro registrado.'});
  await tick();
  a.equal(modal.getAttribute('aria-busy'),null);
  a.match(modal.textContent,/Pré-cadastro registrado/);
  a.match(modal.textContent,/SYN_INFLIGHT_OK/);
  a.equal(f.state.posts.length,1);
  f.close();
});

test('in-flight registration returning COMMAND_PENDING during suspension unlocks after recovery without auto-resend and recovers receipt',async()=>{
  const f=await createIntegratedFixture({holdPost:true,holdMembers:true});
  await f.session.refresh();
  await tick();
  f.resolveMembers({canRegister:true,canSuperviseEnrollment:true});
  await tick();

  const form=f.openForm();
  const filled=f.fillForm(form);
  const modal=f.d.getElementById('member-registration-modal');
  const submitBtn=form.querySelector('[data-member-registration-submit]');

  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,1);

  // Suspend while in-flight (submitBtn.disabled was true due to busy!)
  f.session.clear('CONTEXT_READ:SERVICE_UNAVAILABLE');
  await tick();

  // Request finishes during suspension with lost-response / pending reconciliation!
  f.resolvePost({ok:false,errorCode:'COMMAND_PENDING',message:'O envio ainda está sendo confirmado.'});
  await tick();
  a.equal(modal.getAttribute('aria-busy'),null);
  a.equal(submitBtn.disabled,true); // still suspended!

  // Recover ACT first (Members still held) -> MUST stay disabled!
  await f.session.refresh(true);
  await tick();
  a.equal(submitBtn.disabled,true); // ACT alone must NOT unlock!
  // Now resolve Members with identical permissions!
  f.resolveMembers({canRegister:true,canSuperviseEnrollment:true});
  await tick();

  // MUST unlock without auto-resending, preserving draft and showing pending confirmation notice!
  a.equal(submitBtn.disabled,false);
  a.equal(f.state.posts.length,1);
  a.equal(form.elements.nomeCompleto.value,filled.nomeCompleto);
  a.equal(form.elements.emailPrincipal.value,filled.emailPrincipal);
  a.match(form.querySelector('[data-member-registration-feedback]').textContent,/pendente de confirmação/i);

  // Explicit user retry recovers original receipt!
  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,2);
  f.resolvePost({ok:true,data:{idIngresso:'SYN_RECOVERED_001'},message:'Pré-cadastro anterior recuperado. Nenhum cadastro duplicado foi criado.'});
  await tick();
  a.match(modal.textContent,/Pré-cadastro anterior recuperado/);
  a.match(modal.textContent,/SYN_RECOVERED_001/);
  f.close();
});

test('account switch during in-flight registration discards old response and clears private draft',async()=>{
  const f=await createIntegratedFixture({holdPost:true});
  await f.session.refresh();
  await f.session.refreshMembers();

  const form=f.openForm();
  f.fillForm(form,{nomeCompleto:'Dado Privado Conta A',emailPrincipal:'privado-a@example.invalid'});
  const modal=f.d.getElementById('member-registration-modal');

  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,1);

  // Switch account -> hard clear
  f.state.uid='USER_B';
  f.auth.clear('IDENTITY_CHANGED');
  await tick();
  a.equal(modal.hidden,true);
  a.equal(modal.querySelector('[data-member-registration-content]').childElementCount,0);

  // Late response for Account A arrives -> MUST be rejected/discarded!
  f.resolvePost({ok:true,data:{idIngresso:'SYN_STALE_A'}});
  await tick();
  a.equal(modal.hidden,true);
  a(!modal.textContent.includes('Dado Privado Conta A'));
  a(!modal.textContent.includes('SYN_STALE_A'));
  a.equal(f.state.toasts.filter(t=>t.type==='success').length,0);
  f.close();
});

test('effective loss of registration competency after renewal keeps submit disabled with explicit message',async()=>{
  const f=await createIntegratedFixture();
  await f.session.refresh();
  await f.session.refreshMembers();

  const form=f.openForm();
  f.fillForm(form);
  const submitBtn=form.querySelector('[data-member-registration-submit]');
  a.equal(submitBtn.disabled,false);

  f.session.clear('CONTEXT_READ:SERVICE_UNAVAILABLE');
  await tick();
  f.state.canRegister=false;
  await f.session.refresh(true);
  await f.session.refreshMembers();
  await tick();

  a.equal(submitBtn.disabled,true);
  a.match(form.querySelector('[data-member-registration-feedback]').textContent,/autorização não permite pré-cadastrar membros/i);
  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,0);
  f.close();
});

test('Members service outage shows explicit unavailable message and recovers when service returns',async()=>{
  const f=await createIntegratedFixture();
  await f.session.refresh();
  await f.session.refreshMembers();

  const form=f.openForm();
  f.fillForm(form);
  const modal=f.d.getElementById('member-registration-modal');
  const submitBtn=form.querySelector('[data-member-registration-submit]');

  f.state.memberReadError=true;
  await f.session.refreshMembers();
  await tick();

  a.equal(modal.dataset.geapaSuspended,'true');
  a.equal(submitBtn.disabled,true);
  a.match(form.querySelector('[data-member-registration-feedback]').textContent,/Serviço temporariamente indisponível/i);

  // Recover
  f.state.memberReadError=false;
  await f.session.refreshMembers();
  await tick();
  a.equal(modal.dataset.geapaSuspended,undefined);
  a.equal(submitBtn.disabled,false);
  f.close();
});

test('invalid fields show explicit inline validation message without calling apiPost and clear on input',async()=>{
  const f=await createIntegratedFixture();
  await f.session.refresh();
  await f.session.refreshMembers();

  const form=f.openForm();
  f.submitForm(form);
  await tick();
  a.equal(f.state.posts.length,0);
  const feedback=form.querySelector('[data-member-registration-feedback]');
  a.match(feedback.textContent,/Confira os campos obrigatórios/i);
  a(feedback.classList.contains('is-error'));

  form.elements.nomeCompleto.value='Pessoa Sintética';
  form.elements.nomeCompleto.dispatchEvent(new f.w.Event('input',{bubbles:true}));
  a.equal(feedback.textContent,'');
  f.close();
});

test('shared dialog controller preserves pre-disabled buttons, honors mutations during suspension, and respects dialog scopes',async()=>{
  const dom=new JSDOM('',{url:'https://test.invalid',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  w.HTMLElement.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{}];};
  w.eval(fs.readFileSync(p.join(root,'dist/dev/assets/act-ui/design-system.mjs'),'utf8').replace(/^export /gm,''));

  // 1. Generic protected dialog (e.g. vinculo-solicitacoes / admin-atividades)
  const generic=d.createElement('div');
  generic.className='modal-backdrop';
  generic.hidden=true;
  generic.setAttribute('data-geapa-protect-draft','');
  generic.innerHTML='<section role="dialog"><header class="modal-topbar"><h2>Outro formulário</h2></header><button type="button" id="pre-disabled" disabled>Pré-desabilitado</button><button type="button" id="inflight-btn" disabled>Enviando...</button><button type="button" id="normal-btn">Salvar</button></section>';
  d.body.appendChild(generic);
  w.PortalDesign.openDetailDialog(generic);

  // 2. Institutional dialog (must NOT unsuspend on act-context-ready or members-session-ready)
  const inst=d.createElement('div');
  inst.className='modal-backdrop';
  inst.hidden=true;
  inst.setAttribute('data-geapa-protect-draft','');
  inst.setAttribute('data-institutional-dialog','');
  inst.innerHTML='<section role="dialog"><header class="modal-topbar"><h2>Institucional</h2></header><button type="button" id="inst-btn">Salvar norma</button></section>';
  d.body.appendChild(inst);
  w.PortalDesign.openDetailDialog(inst);

  const preDisabled=generic.querySelector('#pre-disabled');
  const inflightBtn=generic.querySelector('#inflight-btn');
  const normalBtn=generic.querySelector('#normal-btn');
  const instBtn=inst.querySelector('#inst-btn');

  // Simulate in-flight command active when suspension starts
  generic.setAttribute('aria-busy','true');
  d.dispatchEvent(new w.Event('portal:act-session-suspended'));
  a.equal(preDisabled.disabled,true);
  a.equal(inflightBtn.disabled,true);
  a.equal(normalBtn.disabled,true);
  a.equal(instBtn.disabled,true);

  // While suspended, the in-flight command finishes and unlocks inflightBtn!
  generic.removeAttribute('aria-busy');
  inflightBtn.disabled=false;
  await tick();
  // While still suspended, inflightBtn stays disabled to user clicks
  a.equal(inflightBtn.disabled,true);

  // ACT context recovers -> generic dialog unsuspends, institutional dialog stays suspended!
  d.dispatchEvent(new w.Event('portal:act-context-ready'));
  a.equal(generic.dataset.geapaSuspended,undefined);
  a.equal(preDisabled.disabled,true);   // pre-disabled MUST stay disabled!
  a.equal(inflightBtn.disabled,false);  // unlocked during suspension -> MUST become enabled!
  a.equal(normalBtn.disabled,false);
  a.equal(inst.dataset.geapaSuspended,'true');
  a.equal(instBtn.disabled,true);

  // Members session ready MUST NOT unsuspend institutional dialog either!
  d.dispatchEvent(new w.Event('portal:members-session-ready'));
  a.equal(inst.dataset.geapaSuspended,'true');
  a.equal(instBtn.disabled,true);

  // If generic dialog is STILL aria-busy when resuming, buttons stay disabled
  generic.setAttribute('aria-busy','true');
  d.dispatchEvent(new w.Event('portal:act-session-suspended'));
  d.dispatchEvent(new w.Event('portal:act-context-ready'));
  a.equal(normalBtn.disabled,true);
  w.close();
});
