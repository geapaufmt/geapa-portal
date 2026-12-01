const {test}=require('node:test'),a=require('node:assert/strict'),{JSDOM}=require('jsdom');
const {registerHooks}=require('node:module'),{pathToFileURL}=require('node:url'),path=require('node:path');
test('axis UI discards delayed reads and unsaved private data when the session changes',async()=>{
 const dom=new JSDOM('<main id="placeholder-content"></main>',{url:'https://synthetic.invalid',pretendToBeVisual:true}),{window}=dom;
 for(const key of ['window','document','HTMLElement','Element','HTMLInputElement','HTMLFormElement','HTMLSelectElement','FormData','CustomEvent','MutationObserver','requestAnimationFrame'])globalThis[key]=key==='window'?window:window[key];
 const hook=registerHooks({resolve(specifier,context,next){
  if(specifier.startsWith('/assets/'))return {url:pathToFileURL(path.resolve('dist/dev',specifier.slice(1))).href,shortCircuit:true};
  return next(specifier,context);
 }});
 const requests=[];let route='admin-eixos-tematicos';
 window.PortalGeapaNavigation={getRotaAtual:()=>route};
 window.PortalGeapaApi={apiGet:()=>new Promise(resolve=>requests.push(resolve))};
 const turn=()=>new Promise(resolve=>setImmediate(resolve));
 const dispatch=name=>document.dispatchEvent(new window.Event(name));
 const response=name=>({ok:true,data:{schemaVersion:'axis-directory-v1',revision:1,contentHash:'a'.repeat(64),validUntil:Date.now()+60000,draftRevision:0,rights:{canManage:true,canPublish:true,canVote:true},history:[],items:[{code:'EIXO_01',order:1,roman:'I',name,shortName:'Solo',formLabel:'Solo',summary:'Resumo',active:true,documentedUpdatedAt:'2026-11-27',examples:[],keywords:[],disciplines:[],guide:{scope:'Solo',examples:[],keywords:[],disciplines:[]},administrativeNotes:'PRIVATE_OLD_SESSION'}]}});
 try{
  await import(pathToFileURL(path.resolve('dist/dev/assets/act-ui/axis-directory.mjs')).href);
  a.equal(requests.length,1);dispatch('portal:act-session-cleared');requests.shift()(response('STALE_ACCOUNT'));await turn();
  a.equal(document.getElementById('placeholder-content').textContent,'');
  dispatch('portal:navigationchange');requests.shift()(response('Conta sintetica B'));await turn();
  a.match(document.body.textContent,/Conta sintetica B/);a.doesNotMatch(document.body.textContent,/STALE_ACCOUNT/);
  document.querySelector('[data-axis-edit]').click();a.match(document.querySelector('[data-axis-edit-form]').textContent,/PRIVATE_OLD_SESSION/);
  dispatch('portal:act-session-cleared');
  a.equal(document.querySelector('[data-axis-edit-form]'),null);a.doesNotMatch(document.body.innerHTML,/PRIVATE_OLD_SESSION|Conta sintetica B/);
  dispatch('portal:navigationchange');route='login';dispatch('portal:navigationchange');requests.shift()(response('LATE_NAVIGATION'));await turn();
  a.doesNotMatch(document.body.textContent,/LATE_NAVIGATION/);

  // F6: portal:act-session-suspended also closes modal, clears private notes and invalidates stale reads
  route='admin-eixos-tematicos';dispatch('portal:navigationchange');requests.shift()(response('Conta sintetica C'));await turn();
  document.querySelector('[data-axis-edit]').click();a.match(document.querySelector('[data-axis-edit-form]').textContent,/PRIVATE_OLD_SESSION/);
  dispatch('portal:act-session-suspended');
  a.equal(document.querySelector('[data-axis-edit-form]'),null);a.doesNotMatch(document.body.innerHTML,/PRIVATE_OLD_SESSION|Conta sintetica C/);
  dispatch('portal:navigationchange');const delayed=requests.shift();dispatch('portal:act-session-suspended');delayed(response('STALE_SUSPENDED'));await turn();
  a.doesNotMatch(document.body.textContent,/STALE_SUSPENDED/);

  // F6 / canPublish: canManage=true without canPublish cannot invoke PUBLISH (enact or editorial)
  const posts=[];window.PortalGeapaApi={apiGet:()=>new Promise(resolve=>requests.push(resolve)),apiPost:(r,p)=>{posts.push({r,p});return Promise.resolve({ok:true});}};
  dispatch('portal:navigationchange');
  requests.shift()({ok:true,data:{schemaVersion:'axis-directory-v1',revision:1,contentHash:'a'.repeat(64),validUntil:Date.now()+60000,draftRevision:1,rights:{canManage:true,canPublish:false,canVote:false},history:[],draft:{changeType:'EDITORIAL',contentHash:'b'.repeat(64),items:[{code:'EIXO_01',order:1,roman:'I',name:'Eixo',shortName:'Solo',formLabel:'Solo',summary:'Resumo',active:true,documentedUpdatedAt:'2026-11-27',examples:[],keywords:[],disciplines:[],guide:{scope:'Solo',examples:[],keywords:[],disciplines:[]}}]},proposal:{id:'p1',effectiveState:'APPROVED',basis:'Fundamento valido para teste',deadline:Date.now()+60000,electorate:{people:[{personId:'P1'}]},votes:[{personId:'P1',choice:'YES'}],contentHash:'b'.repeat(64)},items:[{code:'EIXO_01',order:1,roman:'I',name:'Eixo',shortName:'Solo',formLabel:'Solo',summary:'Resumo',active:true,documentedUpdatedAt:'2026-11-27',examples:[],keywords:[],disciplines:[],guide:{scope:'Solo',examples:[],keywords:[],disciplines:[]}}]}});await turn();
  a.equal(document.querySelector('[data-axis-enact]'),null);
  a.equal(posts.length,0);
 }finally{route='login';dispatch('portal:navigationchange');hook.deregister();window.close();}
});

test('F5: act-browser-client places /admin/eixos-tematicos/salvar fail-closed guard in apiPost() (PROD and DEV)',()=>{
 const fs=require('node:fs');
 for(const file of ['src/services/act-browser-client.mjs','config/variants/dev/src/services/act-browser-client.mjs']){
  const source=fs.readFileSync(path.resolve(file),'utf8');
  const photoStart=source.indexOf('async function photoAction(');
  const apiPostStart=source.indexOf('async function apiPost(');
  const legacyCall=source.indexOf("core.act.portal-prepare.v13",apiPostStart);
  const guardIdx=source.indexOf("if(route==='/admin/eixos-tematicos/salvar')fail('CONTRACT_NOT_AVAILABLE');");
  a(photoStart>=0&&apiPostStart>photoStart);
  a(guardIdx>apiPostStart&&guardIdx<legacyCall,file+' guard must sit in apiPost() before core.act.portal-prepare.v13');
 }
});
