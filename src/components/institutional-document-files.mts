import {esc,detailSection} from './design-system.mjs';
export type DocumentFile={fileId:string;name:string;mime:string;size:number;sha256:string;caption:string;order:number;origin:string;documentId:string;documentVersion:number;actorPersonId:string;addedAt:number};
type ImportEvidence={method:'ASSISTED_LOCAL_COPY';confirmedOriginal:true;sourceSha256:string;sourceUrl:string};
type Upload={importEvidence?:ImportEvidence;name:string;mime:string;base64:string;sha256:string;origin:string;caption:string};
type AllowedMime='application/pdf'|'image/png'|'image/jpeg'|'image/webp';
const MAX_FILES=6;
const MAX_BYTES=3145728;
const ALLOWED_MIME_HINTS=new Set(['','application/octet-stream','application/pdf','application/x-pdf','image/png','image/jpeg','image/jpg','image/webp']);
export function normalizeDriveFileUrl(raw:string):string|null{
 try{
  const url=new URL(raw.trim());
  if(url.origin!=='https://drive.google.com')return null;
  const match=url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]+)(?:\/view)?\/?$/);
  return match?'https://drive.google.com/file/d/'+match[1]+'/view':null;
 }catch{return null;}
}
export function normalizeDriveFolderUrl(raw:string):string|null{
 try{
  const url=new URL(raw.trim());
  if(url.origin!=='https://drive.google.com')return null;
  const match=url.pathname.match(/^\/drive(?:\/u\/\d+)?\/folders\/([A-Za-z0-9_-]+)\/?$/);
  return match?'https://drive.google.com/drive/folders/'+match[1]:null;
 }catch{return null;}
}
export function isDriveFolderUrl(raw:string):boolean{return normalizeDriveFolderUrl(raw)!==null;}
function detectAllowedMime(bytes:Uint8Array):AllowedMime|null{
 if(bytes.length<12)return null;
 if(bytes[0]===0x25&&bytes[1]===0x50&&bytes[2]===0x44&&bytes[3]===0x46&&bytes[4]===0x2d)return 'application/pdf';
 if(bytes[0]===0x89&&bytes[1]===0x50&&bytes[2]===0x4e&&bytes[3]===0x47&&bytes[4]===0x0d&&bytes[5]===0x0a&&bytes[6]===0x1a&&bytes[7]===0x0a)return 'image/png';
 if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';
 if(bytes[0]===0x52&&bytes[1]===0x49&&bytes[2]===0x46&&bytes[3]===0x46&&bytes[8]===0x57&&bytes[9]===0x45&&bytes[10]===0x42&&bytes[11]===0x50)return 'image/webp';
 return null;
}
function base64ByteLength(b64:string):number{
 if(!b64)return 0;
 const pad=b64.endsWith('==')?2:b64.endsWith('=')?1:0;
 return Math.max(0,Math.floor(b64.length*3/4)-pad);
}
function formatSize(bytes:number):string{
 if(bytes>=1048576)return (bytes/1048576).toFixed(2).replace('.',',')+' MiB';
 return Math.ceil(bytes/1024)+' KiB';
}
export function fileFields(options?:{allowDriveFolderLink?:boolean}):string{
 const allowFolder=options?.allowDriveFolderLink===true;
 const driveSummary=allowFolder?'Importar cópia ou vincular pasta do Drive':'Importar cópia do Drive';
 const driveHelp=allowFolder
  ?'Para enviar uma cópia local de um arquivo do Drive, cole o link do arquivo (/file/d/…/view), confirme a correspondência e selecione o arquivo abaixo. Para apenas vincular uma pasta do Drive como referência externa (sem envio de arquivos ao Storage), cole o link da pasta (/drive/folders/…) e clique no botão abaixo.'
  :'Abra o documento original na sua conta Google, baixe o PDF e selecione a cópia abaixo. O link original será preservado. O Portal verifica o hash dos bytes enviados; a correspondência com a fonte exige sua conferência.';
 const folderButton=allowFolder?'<button type="button" class="secondary-button" data-document-link-folder>Vincular pasta do Drive como referência</button>':'';
 return `<details open><summary>Arquivos privados da versão</summary><p>PDF, PNG, JPEG ou WebP. Até seis arquivos; novos arquivos somam até 3 MiB por salvamento. Fotografias são opcionais e não comprovam presença. O envio é confirmado junto ao recibo do salvamento.</p><label>Origem do próximo arquivo<select data-document-origin><option value="LOCAL_UPLOAD">Arquivo local</option><option value="DRIVE">Cópia assistida do Drive</option></select></label><details><summary>${driveSummary}</summary><p>${driveHelp}</p><label>Link original no Drive<input type="url" data-document-drive-url></label><label><input type="checkbox" data-document-drive-confirm> Conferi que o arquivo selecionado corresponde ao documento original do Drive</label>${folderButton}</details><label>Adicionar arquivo<input type="file" data-document-upload accept="application/pdf,image/png,image/jpeg,image/webp"></label><p data-document-file-summary role="status"></p><div data-document-files></div><p data-document-file-feedback role="status"></p></details>`;
}
export function mountFileFields(form:HTMLElement,old:DocumentFile[]=[],enabled=false,options?:{onLinkDriveFolder?:(folderUrl:string)=>boolean|void}){
 const rows:Array<{fileId?:string;name:string;mime:string;caption:string;sha256?:string;upload?:Upload}>=old.map(f=>({...f}));let reading=false,alive=true;
 const dispatchFormInput=()=>{(form.querySelector('form')||form).dispatchEvent(new Event('input',{bubbles:true}));};
 const pendingBytes=()=>rows.reduce((n,r)=>n+(r.upload?base64ByteLength(r.upload.base64):0),0);
 const render=()=>{
  const root=form.querySelector('[data-document-files]');
  if(root)root.innerHTML=rows.map((f,i)=>`<fieldset><legend>${esc(f.name)}</legend><small class="institutional-hash">SHA-256 ${esc(f.sha256||f.upload?.sha256||'')}</small><label>Legenda / descrição<input data-geapa-draft-key="${esc(f.fileId||f.upload?.sha256)}" data-document-caption="${i}" maxlength="500" ${f.mime.startsWith('image/')?'required minlength="3"':''} value="${esc(f.caption)}"></label><button type="button" data-document-up="${i}" ${i===0?'disabled':''}>Mover para cima</button><button type="button" data-document-remove="${i}">Retirar desta versão</button></fieldset>`).join('');
  const summary=form.querySelector('[data-document-file-summary]');
  if(summary)summary.textContent=`${rows.length} de ${MAX_FILES} arquivo(s) na versão · ${formatSize(pendingBytes())} de 3,00 MiB em novos envios neste salvamento`;
  const upload=form.querySelector<HTMLInputElement>('[data-document-upload]');
  if(upload)upload.disabled=!enabled||rows.length>=MAX_FILES||reading;
 };
 const captions=()=>rows.forEach((f,i)=>f.caption=form.querySelector<HTMLInputElement>('[data-document-caption="'+i+'"]')?.value.trim()||'');
 const click=(e:Event)=>{
  if(!(e.target instanceof Element))return;
  const feedback=form.querySelector('[data-document-file-feedback]');
  const linkFolder=e.target.closest<HTMLElement>('[data-document-link-folder]');
  if(linkFolder&&options?.onLinkDriveFolder){
   const urlInput=form.querySelector<HTMLInputElement>('[data-document-drive-url]');
   const confirmInput=form.querySelector<HTMLInputElement>('[data-document-drive-confirm]');
   const folderUrl=normalizeDriveFolderUrl(urlInput?.value||'');
   if(!folderUrl){if(feedback)feedback.textContent='Informe um link válido de pasta do Google Drive (ex.: https://drive.google.com/drive/folders/...).';return;}
   const added=options.onLinkDriveFolder(folderUrl);
   if(added!==false){
    if(urlInput)urlInput.value='';
    if(confirmInput)confirmInput.checked=false;
    if(feedback)feedback.textContent='Pasta do Drive vinculada em “Anexos e documentos relacionados”. Informe a descrição e a evidência antes de salvar.';
   }
   return;
  }
  const remove=e.target.closest<HTMLElement>('[data-document-remove]'),up=e.target.closest<HTMLElement>('[data-document-up]');
  if(!remove&&!up)return;
  captions();
  if(remove){
   const idx=Number(remove.dataset.documentRemove);
   if(!Number.isInteger(idx)||idx<0||idx>=rows.length)return;
   rows.splice(idx,1);
   const upload=form.querySelector<HTMLInputElement>('[data-document-upload]');
   if(upload)upload.value='';
   if(feedback)feedback.textContent='Arquivo retirado desta versão.';
  }else{
   const i=Number(up!.dataset.documentUp);
   if(!Number.isInteger(i)||i<=0||i>=rows.length)return;
   [rows[i-1],rows[i]]=[rows[i]!,rows[i-1]!];
   if(feedback)feedback.textContent='';
  }
  render();
  dispatchFormInput();
 };
 const change=async(e:Event)=>{
  if(!(e.target instanceof HTMLInputElement)||!e.target.matches('[data-document-upload]'))return;
  const file=e.target.files?.[0],feedback=form.querySelector('[data-document-file-feedback]');
  if(!file||!enabled||reading)return;
  captions();
  reading=true;
  if(feedback)feedback.textContent='Lendo arquivo…';
  render();
  try{
   if(rows.length>=MAX_FILES)throw Error(`Limite de ${MAX_FILES} arquivos por versão atingido. Remova um arquivo antes de adicionar outro.`);
   if(file.size<=0)throw Error('O arquivo selecionado está vazio.');
   if(file.size>MAX_BYTES)throw Error('O arquivo selecionado excede o limite de 3 MiB por salvamento.');
   const used=pendingBytes();
   if(used+file.size>MAX_BYTES)throw Error(`A soma dos novos arquivos excede 3 MiB neste salvamento (restam ${formatSize(Math.max(0,MAX_BYTES-used))}). Remova um arquivo ou salve antes de enviar mais.`);
   if(!ALLOWED_MIME_HINTS.has(file.type))throw Error('Formato não suportado. Use apenas PDF, PNG, JPEG ou WebP.');
   const bytes=new Uint8Array(await file.arrayBuffer());
   const mime=detectAllowedMime(bytes);
   if(!mime)throw Error('Formato não suportado. Use apenas PDF, PNG, JPEG ou WebP.');
   let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
   const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
   if(!alive)return;
   if(old.some(f=>rows.some(r=>r.fileId===f.fileId)&&f.sha256===hash)||rows.some(r=>r.upload?.sha256===hash))throw Error('Esse arquivo já está associado à versão.');
   captions();
   const drive=form.querySelector<HTMLSelectElement>('[data-document-origin]')?.value==='DRIVE',raw=form.querySelector<HTMLInputElement>('[data-document-drive-url]')?.value.trim()||'';
   let origin='LOCAL_UPLOAD';
   if(drive){
    if(isDriveFolderUrl(raw))throw Error('Esse link aponta para uma pasta do Drive. Use “Vincular pasta do Drive como referência” (sem upload) ou informe o link de um arquivo (/file/d/.../view) para cópia assistida.');
    const normalized=normalizeDriveFileUrl(raw);
    if(!normalized||!form.querySelector<HTMLInputElement>('[data-document-drive-confirm]')?.checked)throw Error('Informe o link original do arquivo no Drive e confirme a correspondência da cópia.');
    origin=normalized;
   }
   rows.push({name:file.name,mime,caption:'',upload:{name:file.name,mime,base64:btoa(binary),sha256:hash,origin,...(drive?{importEvidence:{method:'ASSISTED_LOCAL_COPY' as const,confirmedOriginal:true as const,sourceSha256:hash,sourceUrl:origin}}:{}),caption:''}});
   if(feedback)feedback.textContent='Arquivo preparado. Revise e confirme o salvamento para registrar o anexo.';
  }catch(error){if(feedback)feedback.textContent=(error as Error).message;}
  finally{reading=false;e.target.value='';if(alive){render();dispatchFormInput();}}
 };
 form.addEventListener('click',click);form.addEventListener('change',change);render();
 return {
  snapshot:()=>{captions();return structuredClone(rows);},
  restore:(saved:typeof rows)=>{rows.splice(0,rows.length,...structuredClone(saved));const feedback=form.querySelector('[data-document-file-feedback]');if(feedback)feedback.textContent='';render();},
  input:()=>{if(reading)throw Error('Aguarde a leitura do arquivo.');captions();return rows.map(f=>f.fileId?{fileId:f.fileId,caption:f.caption}:{...f.upload!,caption:f.caption});},
  dispose:()=>{alive=false;form.removeEventListener('click',click);form.removeEventListener('change',change);}
 };
}
export function filesDetail(files:DocumentFile[]=[]):string{return detailSection('Arquivos privados',files.length?files.map(f=>`<article><strong>${esc(f.name)}</strong><p>${esc(f.caption)} · ${Math.ceil(f.size/1024)} KiB · versão de inclusão ${f.documentVersion}</p><p>Origem: ${esc(f.origin)}</p><button type="button" data-document-download="${esc(f.fileId)}">${f.mime.startsWith('image/')?'Visualizar fotografia':'Preparar download'}</button><div data-document-delivery="${esc(f.fileId)}"></div></article>`).join(''):'<p>Nenhum anexo nesta versão. Fotografias são opcionais.</p>');}
export async function checkedBlob(d:{contentBase64:string;size:number;sha256:string;mime:string}):Promise<Blob>{const bytes=Uint8Array.from(atob(d.contentBase64),c=>c.charCodeAt(0)),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');if(bytes.length!==d.size||hash!==d.sha256||!['application/pdf','image/png','image/jpeg','image/webp'].includes(d.mime))throw Error('Integridade do arquivo não confirmada.');return new Blob([bytes],{type:d.mime});}
export function mountFileDownloads(root:HTMLElement,r:{id:string;revision:number;contentRevision?:number;attachments?:DocumentFile[]},call:(phase:string,payload:unknown)=>Promise<any>){let alive=true,busy=false;const urls:string[]=[];const click=async(e:Event)=>{if(!(e.target instanceof Element)||busy)return;const b=e.target.closest<HTMLButtonElement>('[data-document-download]');if(!b)return;const file=r.attachments?.find(f=>f.fileId===b.dataset.documentDownload),slot=root.querySelector('[data-document-delivery="'+b.dataset.documentDownload+'"]');if(!file||!slot)return;busy=true;b.disabled=true;slot.textContent='Conferindo acesso e integridade…';try{const d=await call('attachment',{id:r.id,revision:r.revision,fileId:file.fileId,...(r.contentRevision?{contentRevision:r.contentRevision}:{})}),blob=await checkedBlob(d);if(!alive)return;const url=URL.createObjectURL(blob);urls.push(url);slot.replaceChildren();if(d.mime.startsWith('image/')){const img=document.createElement('img');img.src="data:"+d.mime+";base64,"+d.contentBase64;img.alt=file.caption;img.style.cssText='max-width:100%;max-height:360px;object-fit:contain';slot.append(img);}const a=document.createElement('a');a.href=url;a.download=d.name;a.textContent='Salvar '+d.name;slot.append(a);}catch(error){if(alive)slot.textContent=(error as Error).message;}finally{busy=false;b.disabled=false;}};root.addEventListener('click',click);return ()=>{alive=false;root.removeEventListener('click',click);urls.forEach(u=>URL.revokeObjectURL(u));};}

