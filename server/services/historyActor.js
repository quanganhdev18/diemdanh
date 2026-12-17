// Snapshot only the public identity fields at the time of the change.
export function historyActor({username,fullName,email}){
  return {by:username,fullName:fullName||'',email:email||''}
}
