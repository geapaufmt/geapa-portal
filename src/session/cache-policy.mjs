export function clearPrivateStorage(){
 const exact=['geapaPortal.sessionToken','geapaPortal.safeUserSummary'];
 for(const name of ['localStorage','sessionStorage'])try{const storage=globalThis[name],keys=Object.keys(storage);for(const key of keys)if(exact.includes(key)||key.startsWith('geapaPortal.atividadesLeitura.v17.'))storage.removeItem(key);}catch{/* Storage can be denied in embedded/private browsers. */}
 // Never remove Firebase credentials, unrelated databases, or operation journals.
}
export async function startPublicPwa(options){
 try{
  const mod=await import('../act-ui/pwa-updater.mjs');
  if(typeof mod?.startPwaUpdater==='function')return await mod.startPwaUpdater(options);
 }catch{/* Fallback para execucao isolada sem bundle DS compilado. */}
 if('serviceWorker'in navigator)await navigator.serviceWorker.register('/service-worker.js',{scope:'/',updateViaCache:'none'});
}
