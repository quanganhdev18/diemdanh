import { createContext, useContext } from 'react'
export const Workspace = createContext(null)
export const useWorkspace = () => useContext(Workspace)
export const roles = { super_admin: 'Super admin', training: 'Quản lý đào tạo', department_head: 'Trưởng bộ môn', lecturer:'Giảng viên' }
