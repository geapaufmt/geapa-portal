export const DEFAULT_ACADEMIC_ID_LABEL='Código de identificação acadêmica';
export const CONTESTATION_EVIDENCE_OPTIONS=Object.freeze([
 {value:'ACADEMIC_DECLARATION',label:'Declaração acadêmica / comprovante de matrícula'},
 {value:'ACADEMIC_TRANSCRIPT',label:'Histórico escolar'},
 {value:'LEAVE_OR_RETURN_PROOF',label:'Comprovante de trancamento ou retorno'},
 {value:'EQUIVALENT_ACADEMIC_PROOF',label:'Outro comprovante acadêmico equivalente'}
]);
export const SEMESTER_REVIEW_STATUS_LABELS=Object.freeze({
 NONE:'Sem contestação',
 PENDING_CONTESTATION:'Contestação pendente',
 APPROVED_OVERRIDE:'Corrigido por contestação deferida',
 REJECTED:'Contestação indeferida'
});
export function resolveAcademicIdLabel(source){
 if(typeof source==='string'&&source.trim())return source.trim();
 if(source&&typeof source==='object'){
  if(typeof source.academicIdLabel==='string'&&source.academicIdLabel.trim())return source.academicIdLabel.trim();
  if(source.academicIdMeta&&typeof source.academicIdMeta.label==='string'&&source.academicIdMeta.label.trim())return source.academicIdMeta.label.trim();
  if(typeof source.label==='string'&&source.label.trim())return source.label.trim();
 }
 return DEFAULT_ACADEMIC_ID_LABEL;
}
export const editableProfileFields=Object.freeze(['contactEmail','phone','phoneConfirmationStatus','preferredName','nickname','socialName','instagram','lattes','orcid','linkedin','website','photoUrl','academicBio','academicHistory','interestAxisIds','optionalCommunications','sex','birthplace','declinedComplementary','stateCode','city','municipalityCode','birthCity']);
export const sensitiveProfileFields=Object.freeze(['birthDate','countryCode','courseId','entrySemester','entrySemesterSource','phoneConfirmedAt','academicSemesterOverride']);
const check=ok=>{if(!ok)throw Object.assign(Error('SCHEMA_UNSUPPORTED'),{code:'SCHEMA_UNSUPPORTED'});};
const COMPLEMENTARY_KEYS=new Set(['sex','birthDate','birthplace']);
const LEGACY_OPT_DETAIL_FIELDS=new Set(['birthCity','sex','nickname','phoneConfirmationStatus','socialName','academicHistory','birthplace','declinedComplementary','entrySemester','entrySemesterSource','phoneConfirmedAt','academicSemesterOverride']);
const ALLOWED_MISSING=new Set(['givenNames','cpf','rga','courseId','entrySemester','phone','contactEmail','sex','birthDate','birthplace','countryCode','city','stateCode']);
export function validateProfilePatch(p,self=true){
 check(p&&Object.getPrototypeOf(p)===Object.prototype&&Object.keys(p).length>0);
 const keys=self?editableProfileFields:[...editableProfileFields,...sensitiveProfileFields,'displayName','givenNames','familyNames','academicReference'];
 for(const [k,v]of Object.entries(p)){
  check(keys.includes(k));
  if(k==='optionalCommunications')check(typeof v==='boolean');
  else if(k==='interestAxisIds')check(Array.isArray(v)&&v.length<=20&&new Set(v).size===v.length&&v.every(s=>/^[A-Za-z0-9_-]{1,48}$/.test(s)));
  else if(k==='declinedComplementary')check(Array.isArray(v)&&v.length<=3&&new Set(v).size===v.length&&v.every(s=>COMPLEMENTARY_KEYS.has(s)));
  else if(k==='birthplace'){
   if(v!==null){
    check(v&&Object.getPrototypeOf(v)===Object.prototype);
    for(const [bk,bv] of Object.entries(v)){
     check(['countryCode','stateCode','subdivisionName','municipalityCode','municipalityName','regionCode','isCustom'].includes(bk));
     if(bk==='isCustom')check(typeof bv==='boolean');
     else check(bv===null||(typeof bv==='string'&&bv.length<=180&&!/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(bv)));
    }
   }
  }else if(k==='phoneConfirmedAt')check(v===null||(Number.isSafeInteger(v)&&v>0));
  else if(k==='academicSemesterOverride'){
   check(v===null||(v&&Object.getPrototypeOf(v)===Object.prototype&&v.schemaVersion==='academic-semester-override-v1'&&Number.isInteger(v.baseSemester)&&v.baseSemester>=1&&v.baseSemester<=20&&/^\d{4}\/[12]$/.test(String(v.referencePeriod||''))&&typeof v.decisionRef==='string'&&Number.isSafeInteger(v.approvedAt)));
  }
  else if(k==='familyNames'||k==='socialName')check(v===null||(typeof v==='string'&&v.length<=(k==='socialName'?180:120)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(v)));
  else if(k==='entrySemester'){check(typeof v==='string'&&(v===''||/^\d{4}\/[12]$/.test(v)));}
  else if(k==='entrySemesterSource'){check(v===null||['RGA_DERIVED','DECLARED','MIGRATED','HISTORICAL'].includes(v));}
  else if(k==='phoneConfirmationStatus'){check(v===null||['HISTORICAL_UNCONFIRMED','CONFIRMED','UNCONFIRMED','MISSING'].includes(v));}
  else {check(typeof v==='string'&&v.length<=(k==='academicHistory'?3000:k==='academicBio'?3000:['lattes','linkedin','website','photoUrl'].includes(k)?2000:k==='nickname'?80:180)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f<>]/.test(v));
   if(['lattes','linkedin','website','photoUrl'].includes(k)&&v)check(/^https:\/\/[^\s/@]+(?:\/[^\s]*)?$/.test(v));
   if(k==='sex')check(v.length<=60);
   if(k==='contactEmail')check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v));
  }
 }
 return p;
}
export function decodeProfileDetails(v){
 const optKeys=v&&typeof v==='object'?['institutionalCode','preferredName','fullName','givenNames','familyNames','nickname','socialName','everydayName','greetingName'].filter(k=>Object.hasOwn(v,k)):[];
 check(v&&Object.keys(v).sort().join()===['schemaVersion','idPessoa','displayLabel','sourceRevision','profileDetails',...optKeys].sort().join()&&v.schemaVersion==='safe-own-profile-v2'&&typeof v.displayLabel==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(v.idPessoa)&&Number.isSafeInteger(v.sourceRevision)&&v.sourceRevision>0);
 if(Object.hasOwn(v,'institutionalCode'))check(typeof v.institutionalCode==='string'&&/^GEAPA-(?!000000$)[0-9]{6}$/.test(v.institutionalCode));
 for(const sk of ['preferredName','fullName','givenNames','nickname','socialName','everydayName','greetingName'])if(Object.hasOwn(v,sk))check(typeof v[sk]==='string'&&v[sk].trim().length>0&&v[sk].length<=180);
 if(Object.hasOwn(v,'familyNames'))check(v.familyNames===null||(typeof v.familyNames==='string'&&v.familyNames.length<=120));
 const d=v.profileDetails;
 const dOpt=d&&typeof d==='object'?['completeness','declinedComplementary','naturalness','derivedEntrySemester','courseInstitution','courseCampus','purgedIdentifiers','academicIdLabel','academicIdMeta','academicSemester'].filter(k=>Object.hasOwn(d,k)):[];
 check(d&&Object.keys(d).sort().join()===['schemaVersion','profileRevision','personRevision','cpf','rga','fields','missing','editableFields','courseLabel',...dOpt].sort().join()&&d.schemaVersion==='member-own-profile-details-v1'&&Number.isSafeInteger(d.profileRevision)&&d.profileRevision>=0&&d.personRevision===v.sourceRevision);
 if(Object.hasOwn(d,'academicIdLabel'))check(typeof d.academicIdLabel==='string'&&d.academicIdLabel.trim().length>0&&d.academicIdLabel.length<=160);
 if(Object.hasOwn(d,'academicIdMeta'))check(d.academicIdMeta&&typeof d.academicIdMeta==='object'&&d.academicIdMeta.schemaVersion==='academic-id-nomenclature-v1'&&typeof d.academicIdMeta.label==='string');
 if(Object.hasOwn(d,'academicSemester'))check(d.academicSemester&&typeof d.academicSemester==='object'&&d.academicSemester.schemaVersion==='academic-semester-evaluation-v1'&&d.academicSemester.isRegularEnrollmentProof===false);
 if(Object.hasOwn(d,'purgedIdentifiers'))check(Array.isArray(d.purgedIdentifiers)&&new Set(d.purgedIdentifiers).size===d.purgedIdentifiers.length&&d.purgedIdentifiers.every(k=>k==='CPF'||k==='RGA'));
 check(d.courseLabel===null||typeof d.courseLabel==='string'&&d.courseLabel.length<=240);
 check(d.cpf===null||typeof d.cpf==='string'&&/^\d{1,30}$/.test(d.cpf));
 check(d.rga===null||typeof d.rga==='string'&&/^[A-Z0-9]{5,30}$/.test(d.rga));
 check(Array.isArray(d.editableFields)&&new Set(d.editableFields).size===d.editableFields.length&&d.editableFields.every(k=>editableProfileFields.includes(k)));
 const keys=[...editableProfileFields,...sensitiveProfileFields,'academicReference'];check(d.fields&&Object.keys(d.fields).every(k=>keys.includes(k))&&keys.filter(k=>!LEGACY_OPT_DETAIL_FIELDS.has(k)).every(k=>Object.hasOwn(d.fields,k)));
 for(const [k,x]of Object.entries(d.fields))if(x!==null&&!(k==='contactEmail'&&x===''))validateProfilePatch({[k]:x},false);
 check(Array.isArray(d.missing)&&new Set(d.missing).size===d.missing.length&&d.missing.every(k=>ALLOWED_MISSING.has(k)));return v;
}
