import DataTable from '../../components/ui/DataTable'
import { roles } from '../../context/AuthContext'
export default function Permissions() {
  const rows = [
    {name:'Xem dữ liệu và xuất báo cáo toàn trường',allow:['super_admin','training']},
    {name:'Xem và quản lý tất cả sự kiện',allow:['super_admin','training']},
    {name:'Xem và cập nhật ảnh sự kiện do phòng Đào tạo thêm và giao trực tiếp',allow:Object.keys(roles)},
    {name:'Giao sự kiện',allow:['super_admin','training']},
    {name:'Phân công bộ môn và chuyên ngành',allow:['super_admin']},
    {name:'Quản lý danh mục, hồ sơ sinh viên, import',allow:['super_admin','training']},
    {name:'Quản lý tài khoản, phân quyền, cài đặt',allow:['super_admin']}]
  return <><h1>Phân quyền</h1><DataTable rows={rows} columns={[['Quyền','name'],...Object.entries(roles).map(([key,title])=>[title,row=>row.allow.includes(key)?'Có':'—'])]}/></>
}
