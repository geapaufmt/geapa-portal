import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-app.js';
import {initializeFirestore,doc,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.18.0/firebase-firestore.js';
import {loadConfig,PROJECT} from '../physical-560120e5c1fbb33e/config.mjs';
import {devAppCheck} from './dev-app-check.mjs';
import {specializedReadersConfig} from './specialized-readers-config.mjs';
let ready;
async function database(){return ready??=(async()=>{const config=await loadConfig();if(config.projectId!==PROJECT)throw Error('DESTINATION_INVALID');const app=getApps().find(a=>a.name==='GEAPA_PUBLIC_AXES')||initializeApp(config,'GEAPA_PUBLIC_AXES');await devAppCheck(app,specializedReadersConfig.siteKey);return initializeFirestore(app,{experimentalForceLongPolling:true});})().catch(e=>{ready=null;throw e;});}
// No Firebase Auth instance or administrative credentials in this public client.
export async function readPublicAxes(){
 const db=await database();
 const read=async id=>{
  const snapshot=await getDocFromServer(doc(db,'publicPages/'+id));
  if(!snapshot.exists())throw Error('Conteúdo ainda não publicado.');
  return snapshot.data();
 };
 // A publication can commit between the index and detail reads.
 for(let attempt=0;attempt<2;attempt++){
  const index=await read('eixos-tematicos');
  if(!Array.isArray(index.sections)||index.sections.length<1||index.sections.length>30||
     index.sections.some(s=>!/^EIXOS_[0-9A-Za-z_-]{1,32}_EIXO_[A-Z0-9_]{1,27}$/.test(s.id)))throw Error('PROJECTION_INVALID');
  const pages=await Promise.all(index.sections.map(section=>read(section.id)));
  if(pages.every(page=>page.revision===index.revision&&page.sourceHash===index.sourceHash))return {index,pages};
 }
 throw Error('O catálogo foi atualizado durante a consulta. Atualize a página.');
}
