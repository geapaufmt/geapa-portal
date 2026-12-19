import {esc,icon,statusBadge,techDetails,detailSection} from './design-system.mjs';
export type DocumentFile={fileId:string;name:string;mime:string;size:number;sha256:string;caption:string;order:number;origin:string;documentId:string;documentVersion:number;actorPersonId:string;addedAt:number};
type ImportEvidence={method:'ASSISTED_LOCAL_COPY';confirmedOriginal:true;sourceSha256:string;sourceUrl:string};
type Upload={importEvidence?:ImportEvidence;name:string;mime:string;base64:string;sha256:string;origin:string;caption:string};
export type DocumentFileRow={fileId?:string;name:string;mime:string;size:number;caption:string;sha256?:string;origin?:string;documentVersion?:number;upload?:Upload};
type AllowedMime='application/pdf'|'image/png'|'image/jpeg'|'image/webp';
export const MAX_DOCUMENT_FILES=6;
export const MAX_DOCUMENT_BYTES=3145728;
const ALLOWED_MIME_HINTS=new Set(['','application/octet-stream','application/pdf','application/x-pdf','image/png','image/jpeg','image/jpg','image/webp']);
const INVALID_NAME_CHARS=/[\x00-\x1f\\/]/;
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
export function formatFileSize(bytes:number):string{
 const safe=Number.isFinite(bytes)&&bytes>0?bytes:0;
 if(safe>=1048576)return (safe/1048576).toFixed(2).replace('.',',')+' MiB';
 return Math.ceil(safe/1024)+' KiB';
}
export function friendlyMimeLabel(mime:string):string{
 if(mime==='application/pdf')return 'PDF';
 if(mime==='image/png')return 'Imagem PNG';
 if(mime==='image/jpeg')return 'Imagem JPEG';
 if(mime==='image/webp')return 'Imagem WebP';
 return 'Documento';
}
function friendlyOriginLabel(origin?:string):string{
 if(!origin||origin==='LOCAL_UPLOAD')return 'Enviado pelo dispositivo';
 return 'Cópia do Google Drive';
}
export async function computeFileSha256(file:File):Promise<string>{
 const bytes=new Uint8Array(await file.arrayBuffer());
 return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
function rowHash(r:DocumentFileRow):string{return r.sha256||r.upload?.sha256||'';}
function rowSize(r:DocumentFileRow):number{return r.upload?base64ByteLength(r.upload.base64):(Number.isFinite(r.size)?r.size:0);}
function isDriveOrigin(origin?:string):boolean{return Boolean(origin&&origin!=='LOCAL_UPLOAD');}
function rowKey(r:DocumentFileRow,i:number):string{return r.fileId||rowHash(r)||('row_'+i);}
function renderItemCard(
 f:DocumentFileRow,
 i:number,
 opts:{showHashInline:boolean;previewOpen:boolean;captionOpen:boolean;techOpen:boolean}
):string{
 const isImage=f.mime.startsWith('image/');
 const hash=rowHash(f);
 const origin=f.upload?.origin||f.origin||'LOCAL_UPLOAD';
 const sizeLabel=formatFileSize(rowSize(f));
 const statusHtml=f.fileId
  ?`<span>Versão ${esc(String(f.documentVersion||1))}</span>`
  :statusBadge('Novo envio','info');
 const driveBadge=isDriveOrigin(origin)?statusBadge('Cópia do Drive','neutral'):'';
 const captionLabel=isImage?'Descrição da imagem (obrigatória)':'Descrição ou legenda (opcional)';
 const hasCaption=Boolean(f.caption&&f.caption.trim());
 const captionVisible=isImage||opts.captionOpen||hasCaption;
 const previewBtn=f.upload
  ?`<button type="button" class="secondary-button compact-button" data-document-preview="${i}">${opts.previewOpen?'Ocultar':'Visualizar'}</button>`:'';
 const editCaptionItem=!isImage
  ?`<button type="button" role="menuitem" data-document-edit-caption="${i}">${hasCaption?'Editar descrição':'Adicionar descrição'}</button>`:'';
 const techMenuItem=!opts.showHashInline
  ?`<button type="button" role="menuitem" data-document-toggle-tech="${i}">${opts.techOpen?'Ocultar detalhes técnicos':'Detalhes técnicos'}</button>`:'';
 const menuHtml=`<details class="geapa-record-options minute-row-menu" data-geapa-options>
  <summary aria-label="Mais ações para ${esc(f.name)}" title="Mais ações">${icon('moreVertical',18)}</summary>
  <div class="geapa-record-options-panel" role="menu" aria-label="Ações de ${esc(f.name)}">
   ${editCaptionItem}
   <button type="button" role="menuitem" data-document-up="${i}" ${i===0?'disabled':''}>Mover para cima</button>
   ${techMenuItem}
   <button type="button" role="menuitem" class="minute-menu-danger" data-document-remove="${i}">Remover desta versão</button>
  </div>
 </details>`;
 const techBlock=opts.showHashInline
  ?`<small class="institutional-hash">SHA-256 ${esc(hash)}</small>`
  :`<div class="minute-attach-tech" data-document-tech-panel="${i}" ${opts.techOpen?'':'hidden'}>
   <div><strong>Origem:</strong> ${esc(friendlyOriginLabel(origin))}</div>
   <div class="institutional-hash"><strong>SHA-256:</strong> ${esc(hash||'Não informado')}</div>
  </div>`;
 return `<article class="minute-attach-row" data-document-item="${i}">
  <div class="minute-attach-row-main">
   <span class="minute-attach-icon">${icon(isImage?'camera':'fileText',16)}</span>
   <div class="minute-attach-info">
    <strong class="minute-attach-name" title="${esc(f.name)}">${esc(f.name)}</strong>
    <div class="minute-attach-meta">
     <span>${esc(friendlyMimeLabel(f.mime))}</span>
     <span>· ${esc(sizeLabel)}</span>
     ${statusHtml}
     ${driveBadge}
    </div>
   </div>
   <div class="minute-attach-row-actions">
    ${previewBtn}
    ${menuHtml}
   </div>
  </div>
  <label class="minute-attach-caption" data-document-caption-wrap="${i}" ${captionVisible?'':'hidden'}>${captionLabel}<input type="text" data-geapa-draft-key="${esc(f.fileId||f.upload?.sha256||'')}" data-document-caption="${i}" maxlength="500" ${isImage?'required minlength="3"':''} placeholder="${isImage?'Ex.: Registro fotográfico da reunião':'Ex.: Lista de presença assinada'}" value="${esc(f.caption)}"></label>
  <div class="minute-attach-preview" data-document-local-preview="${i}" ${opts.previewOpen?'':'hidden'}></div>
  ${techBlock}
 </article>`;
}
export function fileFields(options?:{allowDriveFolderLink?:boolean;showHashInline?:boolean;compactHeader?:boolean;extraToolbarHtml?:string}):string{
 const allowFolder=options?.allowDriveFolderLink===true;
 const compact=options?.compactHeader===true;
 const extraToolbar=options?.extraToolbarHtml||'';
 const driveSummary=allowFolder?'Importar cópia ou vincular pasta do Google Drive (ação complementar)':'Importar cópia de arquivo do Google Drive (ação complementar)';
 const driveHelp=allowFolder
  ?'Use esta opção somente se quiser guardar no Portal uma cópia baixada de um arquivo do Google Drive, mantendo a referência original. Para apenas vincular o link de uma pasta sem enviar arquivos, informe o link da pasta abaixo e acione o botão.'
  :'Use esta opção somente se quiser guardar no Portal uma cópia baixada de um arquivo do Google Drive, preservando o link original. Baixe o arquivo na sua conta Google, cole o link abaixo, confirme que é o mesmo documento e selecione o arquivo baixado.';
 const folderButton=allowFolder?'<button type="button" class="secondary-button compact-button" data-document-link-folder>Vincular pasta do Drive como referência</button>':'';
 const headerHtml=compact?'':`<div class="minute-quota-bar" data-document-file-summary role="status"></div>`;
 return `<div class="minute-file-uploader" data-document-uploader>
  ${headerHtml}
  <p class="minute-inline-hint" data-document-disabled-note hidden>O envio de novos arquivos está temporariamente indisponível nesta autorização.</p>
  <div class="minute-actions-row minute-attach-toolbar">
   <label class="secondary-button minute-upload-trigger" data-document-upload-label>${icon('upload',16)}<span>Enviar arquivo</span><input type="file" multiple class="minute-upload-input" data-document-upload accept="application/pdf,image/png,image/jpeg,image/webp"></label>
   ${extraToolbar}
  </div>
  <p class="minute-inline-hint">Formatos aceitos: PDF, PNG, JPEG ou WebP (seleção múltipla).</p>
  <p class="minute-inline-feedback" data-document-file-feedback role="status" aria-live="polite"></p>
  <details class="minute-assisted-disclosure" data-document-drive-copy-box>
   <summary>${icon('upload',14)}<span>${driveSummary}</span></summary>
   <div class="minute-subpanel-body">
    <p class="minute-inline-hint">${driveHelp}</p>
    <label>Link do arquivo original no Google Drive<input type="url" data-document-drive-url placeholder="https://drive.google.com/file/d/…/view"></label>
    <label class="geapa-checkbox-row"><input type="checkbox" data-document-drive-confirm> Conferi que a cópia selecionada corresponde ao documento original do Drive</label>
    <div class="minute-actions-row">
     <label class="secondary-button minute-upload-trigger" data-document-drive-upload-label>${icon('upload',16)}<span>Selecionar cópia baixada</span><input type="file" class="minute-upload-input" data-document-drive-upload accept="application/pdf,image/png,image/jpeg,image/webp"></label>
     ${folderButton}
    </div>
   </div>
  </details>
  <div class="minute-attach-list" data-document-files></div>
 </div>`;
}
export function mountFileFields(
 form:HTMLElement,
 old:DocumentFile[]=[],
 initialEnabled=false,
 options?:{onLinkDriveFolder?:(folderUrl:string)=>boolean|void;showHashInline?:boolean;onChange?:()=>void}
){
 const rows:DocumentFileRow[]=old.map(f=>({
  fileId:f.fileId,
  name:f.name,
  mime:f.mime,
  size:Number.isFinite(f.size)?f.size:0,
  caption:f.caption||'',
  sha256:f.sha256,
  origin:f.origin,
  documentVersion:f.documentVersion
 }));
 let enabled=initialEnabled;
 let reading=false;
 let alive=true;
 let sessionToken=0;
 let openPreviewIdx:number|null=null;
 const openCaptionKeys=new Set<string>();
 const openTechKeys=new Set<string>();
 const previewUrls:string[]=[];
 const revokePreviews=()=>{while(previewUrls.length){const u=previewUrls.pop();if(u)URL.revokeObjectURL(u);}};
 const dispatchFormInput=()=>{(form.querySelector('form')||form).dispatchEvent(new Event('input',{bubbles:true}));};
 const pendingBytes=()=>rows.reduce((n,r)=>n+(r.upload?base64ByteLength(r.upload.base64):0),0);
 const setFeedback=(text:string,isError=false)=>{
  const fb=form.querySelector<HTMLElement>('[data-document-file-feedback]');
  if(!fb)return;
  fb.textContent=text;
  fb.classList.toggle('minute-inline-error',isError&&Boolean(text));
 };
 const syncDisabledState=()=>{
  const upload=form.querySelector<HTMLInputElement>('[data-document-upload]');
  const driveUpload=form.querySelector<HTMLInputElement>('[data-document-drive-upload]');
  const uploadLabel=form.querySelector<HTMLElement>('[data-document-upload-label]');
  const driveLabel=form.querySelector<HTMLElement>('[data-document-drive-upload-label]');
  const disabledNote=form.querySelector<HTMLElement>('[data-document-disabled-note]');
  const locked=!enabled||rows.length>=MAX_DOCUMENT_FILES||reading;
  if(upload)upload.disabled=locked;
  if(driveUpload)driveUpload.disabled=locked;
  if(uploadLabel)uploadLabel.classList.toggle('is-disabled',locked);
  if(driveLabel)driveLabel.classList.toggle('is-disabled',locked);
  if(disabledNote)disabledNote.hidden=enabled;
 };
 const renderPreviewSlot=()=>{
  if(openPreviewIdx===null)return;
  const r=rows[openPreviewIdx];
  const slot=form.querySelector<HTMLElement>('[data-document-local-preview="'+openPreviewIdx+'"]');
  if(!r?.upload||!slot)return;
  revokePreviews();
  const bytes=Uint8Array.from(atob(r.upload.base64),c=>c.charCodeAt(0));
  const blob=new Blob([bytes],{type:r.mime});
  const url=URL.createObjectURL(blob);
  previewUrls.push(url);
  slot.replaceChildren();
  if(r.mime.startsWith('image/')){
   const img=document.createElement('img');
   img.src='data:'+r.mime+';base64,'+r.upload.base64;
   img.alt=r.caption||r.name;
   img.className='minute-local-preview-img';
   slot.append(img);
  }
  const a=document.createElement('a');
  a.href=url;
  a.download=r.name;
  a.textContent='Baixar cópia ('+r.name+')';
  a.className='secondary-button compact-button';
  slot.append(a);
 };
 const render=()=>{
  const root=form.querySelector('[data-document-files]');
  if(root)root.innerHTML=rows.map((f,i)=>{
   const k=rowKey(f,i);
   return renderItemCard(f,i,{
    showHashInline:options?.showHashInline===true,
    previewOpen:openPreviewIdx===i,
    captionOpen:openCaptionKeys.has(k),
    techOpen:openTechKeys.has(k)
   });
  }).join('');
  const summary=form.querySelector('[data-document-file-summary]');
  if(summary)summary.textContent=`${rows.length} de ${MAX_DOCUMENT_FILES} arquivo(s) na versão · ${formatFileSize(pendingBytes())} de 3,00 MiB em novos envios neste salvamento`;
  syncDisabledState();
  renderPreviewSlot();
 };
 const captions=()=>{
  rows.forEach((f,i)=>{
   const el=form.querySelector<HTMLInputElement>('[data-document-caption="'+i+'"]');
   if(el)f.caption=el.value.trim();
  });
 };
 const notify=()=>{options?.onChange?.();dispatchFormInput();};
 const clearFileInputs=()=>{
  const u=form.querySelector<HTMLInputElement>('[data-document-upload]');
  const du=form.querySelector<HTMLInputElement>('[data-document-drive-upload]');
  if(u)u.value='';
  if(du)du.value='';
 };
 const processFiles=async(files:File[],fromDriveBox:boolean)=>{
  if(!files.length||reading)return;
  if(!enabled){setFeedback('O envio de arquivos está temporariamente indisponível nesta autorização.',true);return;}
  captions();
  let driveOrigin='LOCAL_UPLOAD';
  if(fromDriveBox){
   const raw=form.querySelector<HTMLInputElement>('[data-document-drive-url]')?.value.trim()||'';
   if(isDriveFolderUrl(raw)){
    setFeedback('Esse link aponta para uma pasta do Google Drive. Use “Adicionar link do Drive” (sem envio de arquivos) ou informe o link de um arquivo (/file/d/…/view) para cópia assistida.',true);
    return;
   }
   const normalized=normalizeDriveFileUrl(raw);
   const confirmed=form.querySelector<HTMLInputElement>('[data-document-drive-confirm]')?.checked===true;
   if(!normalized||!confirmed){
    setFeedback('Informe um link válido de arquivo do Google Drive (/file/d/…/view) e confirme que a cópia corresponde ao original.',true);
    return;
   }
   driveOrigin=normalized;
  }
  const token=sessionToken;
  reading=true;
  setFeedback(files.length===1?'Lendo arquivo…':`Lendo ${files.length} arquivos…`);
  syncDisabledState();
  const added:string[]=[];
  const rejected:string[]=[];
  try{
   for(const file of files){
    if(!alive||token!==sessionToken)return;
    if(rows.length>=MAX_DOCUMENT_FILES){
     rejected.push(`${file.name}: limite de ${MAX_DOCUMENT_FILES} arquivos por versão atingido.`);
     continue;
    }
    if(file.name.length===0||file.name.length>180||INVALID_NAME_CHARS.test(file.name)){
     rejected.push(`${file.name||'arquivo'}: nome inválido (máximo de 180 caracteres, sem barras).`);
     continue;
    }
    if(file.size<=0){
     rejected.push(`${file.name}: o arquivo está vazio.`);
     continue;
    }
    if(file.size>MAX_DOCUMENT_BYTES){
     rejected.push(`${file.name}: ultrapassa o limite de 3,00 MiB por salvamento (${formatFileSize(file.size)}).`);
     continue;
    }
    const used=pendingBytes();
    if(used+file.size>MAX_DOCUMENT_BYTES){
     rejected.push(`${file.name}: a soma dos novos arquivos ultrapassa 3,00 MiB (restam ${formatFileSize(Math.max(0,MAX_DOCUMENT_BYTES-used))}).`);
     continue;
    }
    if(!ALLOWED_MIME_HINTS.has(file.type)){
     rejected.push(`${file.name}: formato não suportado. Use PDF, PNG, JPEG ou WebP.`);
     continue;
    }
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(!alive||token!==sessionToken)return;
    const mime=detectAllowedMime(bytes);
    if(!mime){
     rejected.push(`${file.name}: formato não suportado ou arquivo corrompido. Use PDF, PNG, JPEG ou WebP.`);
     continue;
    }
    let binary='';
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
    const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(!alive||token!==sessionToken)return;
    if(rows.some(r=>rowHash(r)===hash)){
     rejected.push(`${file.name}: este arquivo já foi adicionado nesta versão.`);
     continue;
    }
    rows.push({
     name:file.name,
     mime,
     size:bytes.length,
     caption:'',
     sha256:hash,
     origin:driveOrigin,
     upload:{
      name:file.name,
      mime,
      base64:btoa(binary),
      sha256:hash,
      origin:driveOrigin,
      ...(fromDriveBox?{importEvidence:{method:'ASSISTED_LOCAL_COPY' as const,confirmedOriginal:true as const,sourceSha256:hash,sourceUrl:driveOrigin}}:{}),
      caption:''
     }
    });
    added.push(file.name);
   }
   if(fromDriveBox&&added.length){
    const urlInput=form.querySelector<HTMLInputElement>('[data-document-drive-url]');
    const confirmInput=form.querySelector<HTMLInputElement>('[data-document-drive-confirm]');
    if(urlInput)urlInput.value='';
    if(confirmInput)confirmInput.checked=false;
   }
   if(added.length&&!rejected.length){
    setFeedback(added.length===1
     ?'Arquivo pronto para envio. Salve a ata para concluir o registro.'
     :`${added.length} arquivos prontos para envio. Salve a ata para concluir o registro.`);
   }else if(added.length&&rejected.length){
    setFeedback(`${added.length} adicionado(s). Não incluído(s): ${rejected.join(' ')}`,true);
   }else if(rejected.length){
    setFeedback(rejected.join(' '),true);
   }
  }catch(error){
   if(alive&&token===sessionToken)setFeedback(error instanceof Error?error.message:'Não foi possível ler o arquivo selecionado.',true);
  }finally{
   if(token===sessionToken){
    reading=false;
    clearFileInputs();
    if(alive){render();notify();}
   }
  }
 };
 const click=(e:Event)=>{
  if(!(e.target instanceof Element))return;
  const linkFolder=e.target.closest<HTMLElement>('[data-document-link-folder]');
  if(linkFolder&&options?.onLinkDriveFolder){
   const urlInput=form.querySelector<HTMLInputElement>('[data-document-drive-url]');
   const confirmInput=form.querySelector<HTMLInputElement>('[data-document-drive-confirm]');
   const folderUrl=normalizeDriveFolderUrl(urlInput?.value||'');
   if(!folderUrl){setFeedback('Informe um link válido de pasta do Google Drive (ex.: https://drive.google.com/drive/folders/…).',true);return;}
   const added=options.onLinkDriveFolder(folderUrl);
   if(added!==false){
    if(urlInput)urlInput.value='';
    if(confirmInput)confirmInput.checked=false;
    setFeedback('Pasta do Drive adicionada como link externo.');
   }
   return;
  }
  const previewBtn=e.target.closest<HTMLElement>('[data-document-preview]');
  if(previewBtn){
   const idx=Number(previewBtn.dataset.documentPreview);
   if(!Number.isInteger(idx)||idx<0||idx>=rows.length)return;
   captions();
   openPreviewIdx=openPreviewIdx===idx?null:idx;
   if(openPreviewIdx===null)revokePreviews();
   render();
   return;
  }
  const editCapBtn=e.target.closest<HTMLElement>('[data-document-edit-caption]');
  if(editCapBtn){
   const idx=Number(editCapBtn.dataset.documentEditCaption);
   if(!Number.isInteger(idx)||idx<0||idx>=rows.length)return;
   captions();
   const k=rowKey(rows[idx]!,idx);
   openCaptionKeys.add(k);
   render();
   const input=form.querySelector<HTMLInputElement>('[data-document-caption="'+idx+'"]');
   input?.focus();
   return;
  }
  const toggleTechBtn=e.target.closest<HTMLElement>('[data-document-toggle-tech]');
  if(toggleTechBtn){
   const idx=Number(toggleTechBtn.dataset.documentToggleTech);
   if(!Number.isInteger(idx)||idx<0||idx>=rows.length)return;
   captions();
   const k=rowKey(rows[idx]!,idx);
   if(openTechKeys.has(k))openTechKeys.delete(k);
   else openTechKeys.add(k);
   render();
   return;
  }
  const remove=e.target.closest<HTMLElement>('[data-document-remove]');
  const up=e.target.closest<HTMLElement>('[data-document-up]');
  if(!remove&&!up)return;
  captions();
  if(remove){
   const idx=Number(remove.dataset.documentRemove);
   if(!Number.isInteger(idx)||idx<0||idx>=rows.length)return;
   const removedKey=rowKey(rows[idx]!,idx);
   openCaptionKeys.delete(removedKey);
   openTechKeys.delete(removedKey);
   rows.splice(idx,1);
   openPreviewIdx=null;
   revokePreviews();
   clearFileInputs();
   setFeedback('Arquivo removido desta versão. Você pode adicionar outro ou selecionar o mesmo novamente.');
  }else{
   const i=Number(up!.dataset.documentUp);
   if(!Number.isInteger(i)||i<=0||i>=rows.length)return;
   [rows[i-1],rows[i]]=[rows[i]!,rows[i-1]!];
   openPreviewIdx=null;
   revokePreviews();
   setFeedback('');
  }
  render();
  notify();
 };
 const change=(e:Event)=>{
  if(!(e.target instanceof HTMLInputElement))return;
  const isMain=e.target.matches('[data-document-upload]');
  const isDrive=e.target.matches('[data-document-drive-upload]');
  if(!isMain&&!isDrive)return;
  const files=Array.from(e.target.files||[]);
  // Clear immediately so choosing the exact same file again always fires change.
  e.target.value='';
  if(isDrive&&files.length>1){
   void processFiles([files[0]!],true);
   return;
  }
  void processFiles(files,isDrive);
 };
 const captionInput=(e:Event)=>{
  if(e.target instanceof HTMLInputElement&&e.target.matches('[data-document-caption]')){
   captions();
   options?.onChange?.();
  }
 };
 form.addEventListener('click',click);
 form.addEventListener('change',change);
 form.addEventListener('input',captionInput);
 render();
 return {
  snapshot:()=>{captions();return structuredClone(rows);},
  getRows:()=>{captions();return rows.map(r=>({...r}));},
  getPendingBytes:()=>pendingBytes(),
  setEnabled:(next:boolean)=>{enabled=next;syncDisabledState();},
  restore:(saved:DocumentFileRow[])=>{
   sessionToken++;
   reading=false;
   openPreviewIdx=null;
   openCaptionKeys.clear();
   openTechKeys.clear();
   revokePreviews();
   clearFileInputs();
   rows.splice(0,rows.length,...structuredClone(saved));
   setFeedback('');
   render();
  },
  input:()=>{
   if(reading)throw Error('Aguarde a leitura dos arquivos selecionados.');
   captions();
   return rows.map(f=>f.fileId?{fileId:f.fileId,caption:f.caption}:{...f.upload!,caption:f.caption});
  },
  dispose:()=>{
   alive=false;
   sessionToken++;
   revokePreviews();
   form.removeEventListener('click',click);
   form.removeEventListener('change',change);
   form.removeEventListener('input',captionInput);
  }
 };
}
export function filesDetail(files:DocumentFile[]=[]):string{
 return detailSection('Arquivos anexados',files.length?`<div class="minute-attach-list">${files.map(f=>{
  const isImage=f.mime.startsWith('image/');
  return `<article class="minute-attach-row">
   <div class="minute-attach-row-main">
    <span class="minute-attach-icon">${icon(isImage?'camera':'fileText',16)}</span>
    <div class="minute-attach-info">
     <strong class="minute-attach-name" title="${esc(f.name)}">${esc(f.name)}</strong>
     <div class="minute-attach-meta">
      <span>${esc(friendlyMimeLabel(f.mime))}</span>
      <span>· ${esc(formatFileSize(f.size))}</span>
      <span>· Versão ${esc(String(f.documentVersion||1))}</span>
      <span>· ${esc(friendlyOriginLabel(f.origin))}</span>
     </div>
    </div>
    <div class="minute-attach-row-actions">
     <button type="button" class="secondary-button compact-button" data-document-download="${esc(f.fileId)}">${isImage?'Visualizar':'Baixar'}</button>
    </div>
   </div>
   ${f.caption?`<p class="minute-attach-detail-caption">${esc(f.caption)}</p>`:''}
   <div data-document-delivery="${esc(f.fileId)}"></div>
   ${f.sha256?techDetails('Detalhes técnicos',[['Código de integridade (SHA-256)',f.sha256]]):''}
  </article>`;
 }).join('')}</div>`:'<p>Nenhum arquivo anexado nesta versão.</p>');
}
export async function checkedBlob(d:{contentBase64:string;size:number;sha256:string;mime:string}):Promise<Blob>{const bytes=Uint8Array.from(atob(d.contentBase64),c=>c.charCodeAt(0)),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');if(bytes.length!==d.size||hash!==d.sha256||!['application/pdf','image/png','image/jpeg','image/webp'].includes(d.mime))throw Error('Integridade do arquivo não confirmada.');return new Blob([bytes],{type:d.mime});}
export function mountFileDownloads(root:HTMLElement,r:{id:string;revision:number;contentRevision?:number;attachments?:DocumentFile[]},call:(phase:string,payload:unknown)=>Promise<any>){let alive=true,busy=false;const urls:string[]=[];const click=async(e:Event)=>{if(!(e.target instanceof Element)||busy)return;const b=e.target.closest<HTMLButtonElement>('[data-document-download]');if(!b)return;const file=r.attachments?.find(f=>f.fileId===b.dataset.documentDownload),slot=root.querySelector('[data-document-delivery="'+b.dataset.documentDownload+'"]');if(!file||!slot)return;busy=true;b.disabled=true;slot.textContent='Conferindo acesso e integridade…';try{const d=await call('attachment',{id:r.id,revision:r.revision,fileId:file.fileId,...(r.contentRevision?{contentRevision:r.contentRevision}:{})}),blob=await checkedBlob(d);if(!alive)return;const url=URL.createObjectURL(blob);urls.push(url);slot.replaceChildren();if(d.mime.startsWith('image/')){const img=document.createElement('img');img.src="data:"+d.mime+";base64,"+d.contentBase64;img.alt=file.caption||file.name;img.className='minute-local-preview-img';slot.append(img);}const a=document.createElement('a');a.href=url;a.download=d.name;a.className='secondary-button compact-button';a.textContent='Salvar '+d.name;slot.append(a);}catch(error){if(alive)slot.textContent=(error as Error).message;}finally{busy=false;b.disabled=false;}};root.addEventListener('click',click);return ()=>{alive=false;root.removeEventListener('click',click);urls.forEach(u=>URL.revokeObjectURL(u));};}
