import {fail} from "./errors.mjs";
const models={
'portal-binding-v11':{uid:'string',idPessoa:'string',active:'boolean',bindingVersion:'integer',sourceRevision:'integer',policyVersion:'integer',technicalAccount:'boolean'},
'safe-profile-v11':{idPessoa:'string',displayLabel:'string',sourceRevision:'integer'},
'safe-status-v11':{idPessoa:'string',state:'string',egressEndsAtExclusive:'nullableTimestamp',sourceRevision:'integer'},
'access-binding-v12':{idPessoa:'string',active:'boolean',bindingVersion:'integer'},
'member-function-index-v12':{idPessoa:'string',kind:'string',ids:'ids',sourceRevision:'integer',asOf:'timestamp',validUntil:'timestamp'},
'member-function-index-v13':{idPessoa:'string',kind:'string',ids:'ids',sourceRevision:'integer',authorityEpoch:'integer',asOf:'timestamp',validUntil:'timestamp'},
'safe-member-function-v12':{idPessoa:'string',idVigencia:'string',roleKey:'string',group:'string',scopeKey:'string',idDiretoria:'string',idTermo:'string',startDate:'string',endDatePlanned:'nullableString',endDateReal:'nullableString'},
'safe-member-function-v13':{idPessoa:'string',idVigencia:'string',roleKey:'string',group:'string',scopeKey:'nullableString',idDiretoria:'string',idTermo:'string',startDate:'string',endDatePlanned:'nullableString',endDateReal:'nullableString'},
'safe-member-function-v14':{idPessoa:'string',idVigencia:'string',roleKey:'string',group:'string',scopeKey:'nullableString',idDiretoria:'string',idTermo:'nullableString',startDate:'string',endDatePlanned:'nullableString',endDateReal:'nullableString'}
};
const optional={
'safe-profile-v11':{preferredName:'nonEmptyString',institutionalCode:'institutionalCode'},
'safe-status-v11':{institutionalCode:'institutionalCode'}
};
const isId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(v);
function civilDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))fail('SCHEMA_UNSUPPORTED');const n=Date.parse(s+'T00:00:00Z');if(!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)fail('SCHEMA_UNSUPPORTED');return n;}
function checkValue(v,type){
 if(type==='ids'){if(!Array.isArray(v)||new Set(v).size!==v.length||v.some(x=>!isId(x)))fail('SCHEMA_UNSUPPORTED');return Object.freeze([...v]);}
 if(type==='institutionalCode'){if(typeof v!=='string'||!/^GEAPA-(?!000000$)[0-9]{6}$/.test(v))fail('SCHEMA_UNSUPPORTED');return v;}
 if(type==='nonEmptyString'){if(typeof v!=='string'||!v.trim()||v.length>120)fail('SCHEMA_UNSUPPORTED');return v;}
 if(type.startsWith('nullable')&&v===null)return null;
 const t=type==='nullableTimestamp'?'timestamp':type==='nullableString'?'string':type;
 if(t==='timestamp'?!v?.toMillis:t==='integer'?!Number.isSafeInteger(v):typeof v!==t)fail('SCHEMA_UNSUPPORTED');
 return t==='timestamp'?v.toDate().toISOString():v;
}
function decode(data){const model=models[data?.schemaVersion],opt=optional[data?.schemaVersion]||{};if(!model)fail('SCHEMA_UNSUPPORTED');for(const k of Object.keys(data))if(k!=='schemaVersion'&&!Object.hasOwn(model,k)&&!Object.hasOwn(opt,k))fail('SCHEMA_UNSUPPORTED');const out={schemaVersion:data.schemaVersion};for(const [key,type]of Object.entries(model)){if(!Object.hasOwn(data,key))fail('SCHEMA_UNSUPPORTED');out[key]=checkValue(data[key],type);}for(const [key,type]of Object.entries(opt)){if(Object.hasOwn(data,key))out[key]=checkValue(data[key],type);}
 if(out.schemaVersion==='member-function-index-v13'){
  if(!isId(out.idPessoa)||!['memberCurrentFunctions','memberCurrentDirectors'].includes(out.kind))fail('SCHEMA_UNSUPPORTED');
  if(out.sourceRevision<=0||out.authorityEpoch<=0||data.asOf.toMillis()>=data.validUntil.toMillis())fail('SCHEMA_UNSUPPORTED');
 }else if(out.schemaVersion==='safe-member-function-v13'||out.schemaVersion==='safe-member-function-v14'){
  if(!isId(out.idPessoa)||!isId(out.idVigencia)||!isId(out.idDiretoria))fail('SCHEMA_UNSUPPORTED');
  if(out.schemaVersion==='safe-member-function-v14'){if(out.idTermo!==null&&!isId(out.idTermo))fail('SCHEMA_UNSUPPORTED');}
  else if(!isId(out.idTermo))fail('SCHEMA_UNSUPPORTED');
  if(out.scopeKey===null){if(out.roleKey!=='CONSELHEIRO_CONSULTIVO'||out.group!=='CONSELHO')fail('SCHEMA_UNSUPPORTED');}
  else if(!isId(out.scopeKey)||['null','NO_FUNCTIONAL_SCOPE','CONSELHO'].includes(out.scopeKey)||!isId(out.roleKey)||!['DIRETORIA','ASSESSORIA','CONSELHO'].includes(out.group))fail('SCHEMA_UNSUPPORTED');
  const start=civilDate(out.startDate);if(out.endDatePlanned===null&&out.endDateReal===null)fail('SCHEMA_UNSUPPORTED');
  for(const k of ['endDatePlanned','endDateReal'])if(out[k]!==null&&civilDate(out[k])<start)fail('SCHEMA_UNSUPPORTED');
 }
 return Object.freeze(out)}
export {decode,models};
