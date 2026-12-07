// Lifecycle orchestration only. The normal readers still validate current access.
export function createVisibleRecovery({visible,clear:_clear,refresh,read,isReady}) {
  let pending=null;
  return function recover() {
    if (!visible()) return Promise.resolve();
    if (pending) return pending;
    pending=(async()=>{
      await refresh({background:true});
      if (visible() && isReady()) await read();
    })().finally(()=>{pending=null;});
    return pending;
  };
}
