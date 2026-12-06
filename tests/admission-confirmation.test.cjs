const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),path=require('node:path'),{JSDOM}=require('jsdom');
const tick=()=>new Promise(r=>setImmediate(r));
async function fixture(allowed=true,options={}){
 const toasts=[];
 const dom=new JSDOM('<button data-member-invitations-open>Convites</button>',{url:'https://test.invalid',runScripts:'outside-only'}),w=dom.window,calls=[];let finish;
 w.HTMLElement.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{}];};
 w.eval(fs.readFileSync('dist/dev/assets/act-ui/design-system.mjs','utf8').replace(/^export /gm,''));
 w.PortalMemberDesign=await import(pathToFileURL(path.resolve('dist/dev/assets/act-ui/admin-panels.mjs')));
 w.PortalGeapaConfig={ENABLE_MEMBER_REGISTRATION:true};w.PortalGeapaAuth={hasPermissao:()=>true};w.PortalGeapaUi={escaparHtml:String,mostrarToast:t=>toasts.push(t)};
 const items=options.items||[{enrollmentId:'SYN',name:'Pessoa sintética',status:'PRE_REGISTERED',revision:3,canConfirmAdmission:allowed}];
 w.PortalGeapaApi={
  apiGet:async()=>({ok:true,data:{items}}),
  apiPost:(route,body)=>{calls.push({route,payload:JSON.parse(body.payload)});return new Promise(r=>finish=r);}
 };
 w.eval(fs.readFileSync('src/modules/admin-cadastro-membros.js','utf8'));w.document.querySelector('button').click();await tick();
 return {w,d:w.document,calls,toasts,finish:r=>finish(r)};
}
test('RH confirmation requires a deliberate category, date and acknowledgement, keeps failed decision and blocks duplicates',async()=>{
 const f=await fixture(),b=f.d.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]');
 const modal=f.d.getElementById('member-registration-modal');
 a(modal.querySelector('.modal-panel.geapa-dialog-shell'));
 a(modal.querySelector('.geapa-dialog-body'));
 a(modal.querySelector('.geapa-dialog-footer'));
 b.click();a.equal(f.calls.length,0);a(b.closest('form[data-admission-decision]'));a.equal(b.closest('details'),null);b.click();a.equal(f.calls.length,0);
 const fb=f.d.querySelector('[data-admission-feedback]');
 a.match(fb.textContent,/Selecione a categoria de entrada/i);
 a(fb.classList.contains('is-error'));
 f.d.querySelector('[data-admission-category]').value='MEMBRO_INGRESSANTE';
 f.d.querySelector('[data-admission-date]').value='2026-11-26';
 f.d.querySelector('[data-admission-reason]').value='Decisão exclusivamente sintética';
 b.click();a.equal(f.calls.length,0);
 a.match(fb.textContent,/Marque a caixa de confirmação/i);
 f.d.querySelector('[data-admission-confirmed]').checked=true;b.click();b.click();a.equal(f.calls.length,1);
 a.equal(modal.getAttribute('aria-busy'),'true');
 a.match(b.textContent,/Registrando confirmação/);
 a.match(fb.textContent,/Operação em processamento/i);
 a.deepEqual(f.calls[0],{route:'/admin/ingressos-membros/convite',payload:{enrollmentId:'SYN',revision:3,action:'CONFIRM_ADMISSION',reason:'Decisão exclusivamente sintética',membershipType:'MEMBRO_INGRESSANTE',approvedOn:'2026-11-26',confirmed:true}});
 f.finish({ok:false,errorCode:'SERVICE_UNAVAILABLE',message:'Resultado temporariamente indisponível'});await tick();
 a.equal(f.d.querySelector('[data-admission-category]').value,'MEMBRO_INGRESSANTE');
 a.equal(f.d.querySelector('[data-admission-date]').value,'2026-11-26');
 a.equal(f.d.querySelector('[data-admission-reason]').value,'Decisão exclusivamente sintética');
 a.equal(f.d.querySelector('[data-admission-confirmed]').checked,true);
 a.equal(b.disabled,false);a.equal(b.textContent,'Registrar confirmação');
 a.match(fb.textContent,/temporariamente indisponível/i);
 a.equal(f.toasts.filter(t=>t.type==='error').length,1);
 b.click();a.equal(f.calls.length,2);a.deepEqual(f.calls[1],f.calls[0]);
 f.finish({ok:true,message:'Decisão de admissão registrada.',data:{decisionRef:'DEC_SYN'}});await tick();
 a.equal(f.toasts.filter(t=>t.type==='success').length,1);
 a.match(f.d.querySelector('[data-member-registration-feedback]').textContent,/DEC_SYN/);
 f.w.close();
});
test('RH confirmation accepts date before pre-registration and rejects future/invalid dates and short reason with inline feedback',async()=>{
 const f=await fixture(),b=f.d.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]');
 b.click();
 const cat=f.d.querySelector('[data-admission-category]'),dt=f.d.querySelector('[data-admission-date]'),rs=f.d.querySelector('[data-admission-reason]'),ck=f.d.querySelector('[data-admission-confirmed]'),fb=f.d.querySelector('[data-admission-feedback]');
 cat.value='MEMBRO_INGRESSANTE';dt.value='2099-01-01';rs.value='Decisão sintética com tamanho suficiente';ck.checked=true;
 b.click();a.equal(f.calls.length,0);a.match(fb.textContent,/não pode ser posterior/i);a.equal(dt.getAttribute('aria-invalid'),'true');
 dt.value='2026-11-27';dt.dispatchEvent(new f.w.Event('input',{bubbles:true}));a.equal(dt.getAttribute('aria-invalid'),null);
 rs.value='   curta  ';b.click();a.equal(f.calls.length,0);a.match(fb.textContent,/pelo menos 10 caracteres/i);a.equal(rs.getAttribute('aria-invalid'),'true');
 rs.value='Decisão sintética anterior ao registro';rs.dispatchEvent(new f.w.Event('input',{bubbles:true}));
 b.click();a.equal(f.calls.length,1);a.equal(f.calls[0].payload.approvedOn,'2026-11-27');
 f.finish({ok:true,message:'Confirmada.'});await tick();f.w.close();
});
test('session renewal and temporary COMMAND_PENDING preserve admission draft, keep close working and recover receipt',async()=>{
 const f=await fixture(),b=f.d.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]'),modal=f.d.getElementById('member-registration-modal');
 b.click();
 f.d.querySelector('[data-admission-category]').value='MEMBRO_EFETIVO';
 f.d.querySelector('[data-admission-date]').value='2026-11-27';
 f.d.querySelector('[data-admission-reason]').value='Decisão sintética sob renovação de sessão';
 f.d.querySelector('[data-admission-confirmed]').checked=true;
 f.d.dispatchEvent(new f.w.Event('portal:act-session-suspended'));await tick();
 a.equal(modal.dataset.geapaSuspended,'true');
 a.equal(b.disabled,true);
 const closeBtn=modal.querySelector('[data-member-registration-close]');
 a.equal(closeBtn.disabled,false);
 f.d.dispatchEvent(new f.w.Event('portal:members-session-ready'));await tick();
 a.equal(modal.dataset.geapaSuspended,undefined);
 a.equal(b.disabled,false);
 a.equal(f.d.querySelector('[data-admission-category]').value,'MEMBRO_EFETIVO');
 a.equal(f.d.querySelector('[data-admission-date]').value,'2026-11-27');
 b.click();a.equal(f.calls.length,1);
 f.finish({ok:false,errorCode:'COMMAND_PENDING',message:'O envio ainda está sendo confirmado.'});await tick();
 a.match(f.d.querySelector('[data-admission-feedback]').textContent,/pendente de confirmação/i);
 b.click();a.equal(f.calls.length,2);
 f.finish({ok:true,message:'Decisão de admissão anterior recuperada.'});await tick();f.w.close();
});
test('absent canonical confirmation flag rejects a forged button and revocation discards the decision form',async()=>{
 const f=await fixture(false);a.equal(f.d.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]'),null);const card=f.d.querySelector('[data-enrollment-id]');card.insertAdjacentHTML('beforeend','<button data-invitation-action="CONFIRM_ADMISSION">Forjado</button>');card.querySelector('button').click();a.equal(f.d.querySelector('[data-admission-decision]'),null);a.equal(f.calls.length,0);
 a.match(f.d.querySelector('[data-member-registration-feedback]').textContent,/não permite confirmar/i);f.w.close();
 const g=await fixture();g.d.querySelector('[data-invitation-action="CONFIRM_ADMISSION"]').click();g.d.dispatchEvent(new g.w.Event('portal:act-session-cleared'));a.equal(g.d.querySelector('[data-admission-decision]'),null);a.equal(g.d.querySelector('.modal-backdrop').hidden,true);g.w.close();
});
