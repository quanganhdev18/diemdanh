export function historyActor({by,username=by,fullName,email}){
  const address=email || (username?.includes('@') ? username : '')
  const name=fullName || (username!==address && username) || 'Chưa có họ tên'
  return name+' · '+(address || 'Chưa có email')
}
