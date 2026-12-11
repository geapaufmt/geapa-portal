const CODES=Object.freeze(['REQUEST_TIMEOUT','HUMAN_DECISION_REQUIRED','UNRESOLVED_DEPENDENCY','VALIDATION_ERROR','INCOMPLETE_REQUEST','STALE_REVISION','DEADLINE_VIOLATION','INVALID_STATE_TRANSITION','CAPACITY_EXHAUSTED','SCOPE_TOO_LARGE','SCOPE_INVALID','DESTINATION_INVALID','PILOT_RESOURCE_DENIED','PILOT_LIMIT_REACHED','AUTH_REQUIRED','BINDING_REQUIRED','ACCESS_REVOKED','STALE_AUTHORIZATION','FORBIDDEN','QUERY_NOT_ALLOWED','COMMAND_NOT_ADMITTED','COMMAND_PENDING','COMMAND_FAILED','COMMAND_RECONCILIATION_REQUIRED','OFFLINE_NOT_ALLOWED','SCHEMA_UNSUPPORTED','CONTRACT_NOT_AVAILABLE','NORM_ACKNOWLEDGEMENT_REQUIRED','NORMATIVE_VERSION_CONFLICT','SERVICE_UNAVAILABLE','APP_CHECK_UNAVAILABLE','RATE_LIMIT_EXCEEDED']);
class PortalError extends Error { constructor(code){super(CODES.includes(code)?code:'FORBIDDEN');this.name='PortalError';this.code=this.message;} toJSON(){return {code:this.code,...(typeof this.operationId==='string'&&/^[a-f0-9]{32}$/.test(this.operationId)?{operationId:this.operationId}:{})};} }
const fail=code=>{throw new PortalError(code)};
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,48}$/.test(v);
const operation=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const IN_FLIGHT_KEY='__geapaInFlightOps';
const IN_FLIGHT_LISTENERS_KEY='__geapaInFlightListeners';
const notifyInFlightListeners=()=>{const listeners=globalThis[IN_FLIGHT_LISTENERS_KEY];if(!(listeners instanceof Set))return;for(const listener of [...listeners]){try{listener();}catch{}}};
const trackInFlight=async(label,work)=>{const g=globalThis;const store=g[IN_FLIGHT_KEY]||(g[IN_FLIGHT_KEY]=new Map());const token=Symbol();store.set(token,label);notifyInFlightListeners();try{return await work();}finally{store.delete(token);notifyInFlightListeners();}};
export {CODES,PortalError,fail,id,operation,trackInFlight};
