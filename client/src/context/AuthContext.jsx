import { createContext, useContext } from 'react'
export const Workspace = createContext(null)
export const useWorkspace = () => useContext(Workspace)
export const roles = { super_admin: 'Super admin', training: 'Phòng Đào tạo', student_affairs: 'Phòng QLSV' }
