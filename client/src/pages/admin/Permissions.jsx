import DataTable from '../../components/ui/DataTable'
import { roles } from '../../context/AuthContext'
export default function Permissions() {
  const rows = [
    {name:'Xem dữ liệu và xuất báo cáo toàn trường',allow:['super_admin','training']},
    {name:'Xem và quản lý tất cả sự kiện',allow:['super_admin','training']},
    {name:'Thêm, sửa, xóa thư mục và ảnh trong sự kiện được phép truy cập',allow:Object.keys(roles)},
    {name:'Giao sự kiện cho trưởng bộ môn',allow:['super_admin','training']},
    {name:'Tạo, giao sự kiện cho giảng viên và duyệt kế hoạch',allow:['department_head']},
    {name:'Tải ZIP trong sự kiện được phép truy cập',allow:Object.keys(roles)},
    {name:'Gửi kế hoạch, xem cảnh báo và hồ sơ sinh viên lớp dạy',allow:['lecturer']},
    {name:'Cảnh báo và hồ sơ sinh viên của ngành',allow:['department_head']},
    {name:'Phân công ngành, chuyên ngành và xác nhận đổi mã hoặc học lại từ đầu',allow:['super_admin','training']},
    {name:'Quản lý danh mục, hồ sơ sinh viên, import',allow:['super_admin','training']},
    {name:'Quản lý tài khoản, phân quyền, cài đặt',allow:['super_admin']}]
  return <><h1>Phân quyền</h1><DataTable rows={rows} columns={[['Quyền','name'],...Object.entries(roles).map(([key,title])=>[title,row=>row.allow.includes(key)?'Có':'—'])]}/></>
}
