import DataTable from '../../components/ui/DataTable'
import { roles } from '../../context/AuthContext'
export default function Permissions() {
  const rows = [
    {name:'Xem dữ liệu, dashboard, export, thông báo',allow:Object.keys(roles)},
    {name:'Quản lý danh mục, hồ sơ sinh viên, import',allow:['super_admin','training']},
    {name:'Quản lý tài khoản, phân quyền, cài đặt',allow:['super_admin']}]
  return <><h1>Phân quyền</h1><DataTable rows={rows} columns={[['Quyền','name'],...Object.entries(roles).map(([key,title])=>[title,row=>row.allow.includes(key)?'Có':'—'])]}/></>
}
