const {test}=require('node:test'),a=require('node:assert/strict'),{pathToFileURL}=require('node:url'),p=require('node:path');
const load=n=>import(pathToFileURL(p.resolve(__dirname,'../dist/dev/assets/act-ui/'+n+'.mjs')));
test('documentary modalities are distinct, omit dev notices and preserve institutional separation',async()=>{
 const m=await load('institutional-documentary-links');
 const opt=[{id:'REG_V3',label:'Regimento · v3',revision:3,hash:'a'.repeat(64)}];
 const form=m.documentaryFields(opt,undefined,false);
 a(form.includes('Vinculação de normas (opcional)'));
 a(form.includes('Vincular norma'));
 a(form.includes('Ata de reunião'));
 a(form.includes('Termo de deliberação eletrônica'));
 a(!form.includes('Votação eletrônica não implementada'));
 a(!form.includes('nesta V1'));
 a(!form.includes('data-norm-fill-authors'));
 a(!form.includes('Preencher com presentes da reunião'));
 a(form.includes('Presença na reunião, redação da ata, assinatura e voto são registros distintos'));
 a(form.includes('Não substitui votação nem altera a vigência da norma'));
 const minForm=m.documentaryFields(opt,undefined,true);
 a(!minForm.includes('<option value="ELECTRONIC_DELIBERATION_TERM"'));
 a(minForm.includes('name="documentaryModality" value="MEETING_MINUTES"'));
 const emptyForm=m.documentaryFields([],undefined,true);
 a(emptyForm.includes('Nenhuma versão normativa disponível para vinculação no momento.'));
 a(!emptyForm.includes('data-norm-link-open'));
 a(m.documentaryDetails().includes('Pendente de vinculação'));
 a(m.documentaryDetails({modality:'MEETING_MINUTES',documentDate:'2026-11-04',documentDatePrecision:'DAY',documentAuthors:['Pessoa A'],sourceDescription:'Ata sintética',sourceSha256:'a'.repeat(64),relations:[{normVersionId:'REG_V3',expectedNormRevision:3,expectedNormHash:'a'.repeat(64),relation:'APPROVAL',evidence:'Aprovada conforme item 3'}]}).includes('04/11/2026'));
});
test('attachment rendering escapes names and uses only authenticated delivery controls',async()=>{
 const m=await load('institutional-document-files');
 const s=m.filesDetail([{fileId:'a'.repeat(32),name:'<img src=x>',caption:'<script>',size:100,documentVersion:1,mime:'application/pdf',origin:'LOCAL_UPLOAD'}]);
 a(!s.includes('<img'));a(!s.includes('<script>'));a(s.includes('data-document-download'));a(!s.includes('https://'));
 a(s.includes('Enviado pelo dispositivo'));a(!s.includes('LOCAL_UPLOAD'));
 const d={contentBase64:Buffer.from('synthetic').toString('base64'),mime:'application/pdf',size:9,sha256:'0'.repeat(64)};
 await a.rejects(m.checkedBlob(d),/Integridade/);
});
test('combined search retains canonical filters and exposes explicit reset and paging',async()=>{const m=await load('institutional-governance-search'),q={...m.emptyGovernanceQuery(),query:'Texto & prova',meetingType:'Ordinária',state:'ARCHIVED',page:2},s=m.governanceSearch(q,[],[],{page:2,pages:3,total:23});a(s.includes('Texto &amp; prova'));a(s.includes('value="ARCHIVED" selected'));a(s.includes('data-governance-page="3"'));a(s.includes('data-governance-clear'));});
test('long documentary forms renew the same filtered canonical view without extending a policy',()=>{const s=require('fs').readFileSync(p.resolve(__dirname,'../src/components/institutional-directory.mts'),'utf8');a(s.includes('suspendProtectedDialogs(true'));a(s.includes('expiryTimer=setTimeout'));a(s.includes('governanceQuery:JSON.stringify(governanceQuery())'));a(s.includes('JSON.stringify(r.data.governance)!==JSON.stringify(current?.governance)'));a(s.includes('r.data.validUntil<=Date.now()'));});
test('norm custody exposes scoped actions and historical files separately from approval',async()=>{const m=await load('institutional-document-management'),norm={id:'SYN',revision:1,hash:'a'.repeat(64)},ctx={documentManagement:{revision:1,norm,canManageNormFiles:false,canVerifyLinks:false,documentFilesEnabled:true},documentaryProofs:[]};a(!m.managementDetail(ctx).includes('data-norm-files-edit'));ctx.documentManagement.canManageNormFiles=true;a(m.managementDetail(ctx).includes('data-norm-files-edit'));a(m.managementDetail(ctx).includes('não altera aprovação'));const s=m.reviewSummary({reviews:[{actorPersonId:'SYN',updatedAt:1,review:{decision:'REVOKED',evidence:'<script>',relation:'APPROVAL'}}]});a(s.includes('Conferência revogada'));a(!s.includes('<script>'));});
test('authenticated image delivery uses verified data allowed by the existing CSP and releases download URLs',async()=>{const m=await load('institutional-document-files'),bytes=Buffer.from('synthetic'),sha=require('crypto').createHash('sha256').update(bytes).digest('hex'),file={fileId:'1'.repeat(32),caption:'Imagem sintética',name:'fixture.png'},slot={children:[],replaceChildren(){this.children=[]},append(x){this.children.push(x)}},button={dataset:{documentDownload:file.fileId},disabled:false},target={closest:()=>button},root={addEventListener:(n,f)=>root.listener=f,removeEventListener(){},querySelector:()=>slot};const previous={document:global.document,Element:global.Element};global.Element=Object;global.document={createElement:tag=>({tag,style:{},className:''})};try{const dispose=m.mountFileDownloads(root,{id:'SYN',revision:1,attachments:[file]},async()=>({mime:'image/png',size:bytes.length,sha256:sha,contentBase64:bytes.toString('base64'),name:'fixture.png'}));await root.listener({target});a.equal(slot.children[0].src,'data:image/png;base64,'+bytes.toString('base64'));a.equal(slot.children[0].alt,file.caption);a.match(slot.children[1].href,/^blob:/);dispose();}finally{global.document=previous.document;global.Element=previous.Element;}});
test('Drive URL normalizers accept canonical files/folders, strip query/account prefix and reject invalid origins',async()=>{
 const m=await load('institutional-document-files');
 a.equal(m.normalizeDriveFileUrl('https://drive.google.com/file/d/SYN_FILE-01/view?usp=sharing'),'https://drive.google.com/file/d/SYN_FILE-01/view');
 a.equal(m.normalizeDriveFileUrl('https://drive.google.com/file/d/SYN_FILE-01'),'https://drive.google.com/file/d/SYN_FILE-01/view');
 a.equal(m.normalizeDriveFileUrl('https://drive.google.com/drive/folders/SYN_FOLDER'),null);
 a.equal(m.normalizeDriveFolderUrl('https://drive.google.com/drive/folders/SYN_FOLDER-01?usp=drive_link'),'https://drive.google.com/drive/folders/SYN_FOLDER-01');
 a.equal(m.normalizeDriveFolderUrl('https://drive.google.com/drive/u/0/folders/SYN_FOLDER-01?usp=drive_link'),'https://drive.google.com/drive/folders/SYN_FOLDER-01');
 a.equal(m.normalizeDriveFolderUrl('https://example.com/drive/folders/SYN_FOLDER-01'),null);
 a.equal(m.normalizeDriveFolderUrl('javascript:alert(1)'),null);
 a.equal(m.isDriveFolderUrl('https://drive.google.com/drive/folders/SYN_FOLDER-01?usp=drive_link'),true);
 a.equal(m.isDriveFolderUrl('https://drive.google.com/file/d/SYN_FILE-01/view'),false);
});
test('multi-file upload, remove 3, re-upload same file, assisted Drive copy and clear errors work seamlessly',async()=>{
 const fs=require('node:fs'),{JSDOM}=require('jsdom');
 const dom=new JSDOM('<div id="host"><form></form></div>',{url:'http://localhost',runScripts:'outside-only'});
 const w=dom.window,d=w.document;
 if(!w.crypto?.subtle){Object.defineProperty(w,'crypto',{value:require('node:crypto').webcrypto,configurable:true});}
 w.esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 w.icon=()=>'';
 w.statusBadge=t=>`<span>${t}</span>`;
 w.techDetails=(t,rows)=>`<details><summary>${t}</summary>${rows.length}</details>`;
 w.detailSection=(t,b)=>`<section><h3>${t}</h3>${b}</section>`;
 const mod=fs.readFileSync(p.resolve(__dirname,'../dist/dev/assets/act-ui/institutional-document-files.mjs'),'utf8')
  .replace(/^import .*;$/mg,'').replace(/^export /gm,'')+'\nwindow.docFiles={fileFields,mountFileFields};';
 w.eval(mod);
 const form=d.querySelector('form');
 form.innerHTML=w.docFiles.fileFields({allowDriveFolderLink:true});
 const linkedFolders=[];
 const editor=w.docFiles.mountFileFields(d.getElementById('host'),[],true,{onLinkDriveFolder:u=>{linkedFolders.push(u);return true;}});
 const makePdf=(tag,size)=>{
  const buf=Buffer.alloc(size,0x20);
  const header=Buffer.from(`%PDF-1.4\n% ${tag}\n`);
  header.copy(buf,0);
  Buffer.from('\n%%EOF').copy(buf,size-6);
  return buf;
 };
 const upload=form.querySelector('[data-document-upload]');
 const driveUpload=form.querySelector('[data-document-drive-upload]');
 const feedback=form.querySelector('[data-document-file-feedback]');
 const summary=form.querySelector('[data-document-file-summary]');
 const attachMany=async(inputEl,items)=>{
  const files=items.map(({name,bytes,type='application/pdf'})=>({name,size:bytes.length,type,arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)}));
  Object.defineProperty(inputEl,'files',{value:files,configurable:true});
  inputEl.dispatchEvent(new w.Event('change',{bubbles:true}));
  const deadline=Date.now()+5000;
  while(feedback.textContent.startsWith('Lendo ')&&Date.now()<deadline)await new Promise(r=>setTimeout(r,10));
 };
 const pdfA=makePdf('A',1000000),pdfB=makePdf('B',1000000),pdfC=makePdf('C',1000000);
 await attachMany(upload,[{name:'a.pdf',bytes:pdfA},{name:'b.pdf',bytes:pdfB},{name:'c.pdf',bytes:pdfC}]);
 a.equal(editor.input().length,3,`multi attach failed: ${feedback.textContent}`);
 a.match(summary.textContent,/^3 de 6 arquivo\(s\)/);
 // 4th exceeds 3 MiB combined
 await attachMany(upload,[{name:'d.pdf',bytes:makePdf('D',200000)}]);
 a.equal(editor.input().length,3);
 a.match(feedback.textContent,/ultrapassa 3,00 MiB/);
 // Remove all 3 files
 for(let i=0;i<3;i++)form.querySelector('[data-document-remove="0"]').click();
 a.equal(editor.input().length,0);
 a.match(summary.textContent,/^0 de 6 arquivo\(s\).*0 KiB/);
 a.equal(upload.disabled,false);
 a.match(feedback.textContent,/Arquivo removido desta versão/);
 // Re-select exact same PDF A with empty browser MIME
 await attachMany(upload,[{name:'a.pdf',bytes:pdfA,type:''}]);
 a.equal(editor.input().length,1,`re-upload same file failed: ${feedback.textContent}`);
 a.equal(editor.input()[0].mime,'application/pdf');
 // Drive copy box: folder URL gives clear guidance; file URL + confirm succeeds
 form.querySelector('[data-document-drive-url]').value='https://drive.google.com/drive/folders/SYN_FOLDER_01?usp=drive_link';
 await attachMany(driveUpload,[{name:'copia.pdf',bytes:makePdf('COPY',1024)}]);
 a.match(feedback.textContent,/aponta para uma pasta do Google Drive/);
 a.equal(editor.input().length,1);
 form.querySelector('[data-document-link-folder]').click();
 a.deepEqual(linkedFolders,['https://drive.google.com/drive/folders/SYN_FOLDER_01']);
 // Valid assisted Drive file copy
 form.querySelector('[data-document-drive-url]').value='https://drive.google.com/file/d/SYN_FILE_01/view?usp=sharing';
 form.querySelector('[data-document-drive-confirm]').checked=true;
 await attachMany(driveUpload,[{name:'copia-drive.pdf',bytes:makePdf('DRIVE_COPY',2048)}]);
 a.equal(editor.input().length,2,`assisted drive copy failed: ${feedback.textContent}`);
 a.equal(editor.input()[1].origin,'https://drive.google.com/file/d/SYN_FILE_01/view');
 a.equal(editor.input()[1].importEvidence.method,'ASSISTED_LOCAL_COPY');
 const src=fs.readFileSync(p.resolve(__dirname,'../src/components/institutional-document-files.mts'),'utf8');
 a(src.includes("img.src='data:'+r.mime+';base64,'+r.upload.base64"));
 editor.dispose();
 w.close();
});
