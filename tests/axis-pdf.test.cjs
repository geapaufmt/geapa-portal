'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs');
test('official axis guide emits a multipage PDF from published sanitized content',async()=>{
 const {jsPDF}=require('jspdf'),{renderOfficialAxisGuidePdf}=await import('../build/typescript/axis-directory.mjs');
 const items=Array.from({length:3},(_,i)=>({code:'EIXO_0'+(i+1),order:i+1,roman:['I','II','III'][i],name:['Solo e nutrição de plantas','Produção agrícola sustentável','Tecnologia e inovação'][i],shortName:'Eixo',formLabel:'Eixo',summary:'Referência sintética para verificação do guia.',active:i!==2,documentedUpdatedAt:'2026-11-27',examples:['Manejo integrado de culturas'],keywords:['produção','ciência'],disciplines:['Agronomia'],guide:{scope:('Conteúdo sintético de abrangência e conservação dos recursos naturais. ').repeat(i===1?90:3),examples:['Estudo sintético do solo'],keywords:['água','inovação'],disciplines:['Ciências agrárias']},administrativeNotes:'PRIVATE_SENTINEL'}));
 const pdf=renderOfficialAxisGuidePdf({schemaVersion:'axis-directory-v1',revision:4,contentHash:'a'.repeat(64),items},jsPDF),bytes=Buffer.from(pdf.output('arraybuffer'));
 a.equal(bytes.subarray(0,5).toString(),'%PDF-');a(pdf.getNumberOfPages()>4);a(!bytes.includes(Buffer.from('PRIVATE_SENTINEL')));
 if(process.env.GEAPA_AXIS_PDF_EVIDENCE==='1'){fs.mkdirSync('evidence/axis-consolidation',{recursive:true});fs.writeFileSync('evidence/axis-consolidation/guia-sintetico.pdf',bytes);}
});
