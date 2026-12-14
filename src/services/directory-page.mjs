import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import {initializeFirestore,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {loadConfig} from '../physical-560120e5c1fbb33e/config.mjs';
import {startPublicPwa} from '../physical-560120e5c1fbb33e/cache-policy.mjs';
import {createPublicDirectory,renderPublicPeople} from './public-directory.mjs';
void startPublicPwa().catch(()=>{});
const button=document.getElementById('more'),message=document.getElementById('message'),node=document.getElementById('people');
let cursor=null,items=[];
try{
 const app=initializeApp(await loadConfig(),'MEMBERS_PUBLIC_DEV'),db=initializeFirestore(app,{experimentalForceLongPolling:true}),directory=createPublicDirectory({db,sdk:{doc,getDocFromServer}});
 void (async()=>{
  try{
   const snap=await getDocFromServer(doc(db,'publicInstitutional','current'));
   if(!snap.exists())return;
   const d=snap.data();
   if(!d||d.schemaVersion!=='geapa-public-institutional-v1'||d.published!==true||d.sanitized!==true)return;
   const acronym=d.identity?.officialAcronym||'GEAPA',univ=d.affiliation?.universityAcronym||'UFMT';
   const eyebrow=document.querySelector('.geapa-directory-hero .geapa-eyebrow'),h1=document.querySelector('.geapa-directory-hero h1');
   if(eyebrow)eyebrow.textContent=acronym+' · '+univ;
   if(h1)h1.textContent='Membros do '+acronym;
  }catch{}
 })();
 button.addEventListener('click',async()=>{button.disabled=true;message.textContent='Carregando…';try{const page=await directory.page(cursor);items.push(...page.items);renderPublicPeople(node,items);cursor=page.nextCursor;button.hidden=!cursor;message.textContent=items.length?'':'Nenhuma pessoa publicada no momento.';}catch{items=[];node.replaceChildren();cursor=null;button.hidden=false;message.textContent='Diretório temporariamente indisponível. Tente novamente.';}finally{button.disabled=false;}});button.click();
}catch{button.disabled=true;message.textContent='Não foi possível preparar o diretório.';}
