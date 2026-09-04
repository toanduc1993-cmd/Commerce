// ============================================================
// CONTEXT: ProjectContext.tsx
// Global state: dự án đang được chọn — dùng chung toàn app
// ============================================================

'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

export interface Project {
  id: string;
  code: string; // 25-VPI-I-095
  name: string; // BISON (VOGT POWER)
  client: string;
  refNo: string;
  status: 'active' | 'completed' | 'on-hold';
  updatedAt: string;
}

/**
 * Danh sách dự án ghi cứng.
 *
 * 26/08/2026 — gỡ hai mục 25-STV-I-082 (STEAM VESSEL MODULE) và 24-GAS-I-071
 * (GAS TURBINE SKID). Hai mã đó KHÔNG có trong cơ sở dữ liệu — bảng "Project"
 * chỉ có 090 và 095 — nên bảy chỗ dùng hằng số này đang mời người dùng chọn hai
 * dự án không tồn tại; chọn vào thì bảng rỗng mà không báo gì.
 *
 * VÌ SAO HẰNG SỐ NÀY CÒN SỐNG. Từ 17/08/2026 bộ chọn dự án ở thanh menu đã chuyển
 * sang `useWorkspace()` (WorkspaceContext), nạp thật từ GET /api/v1/projects. Hằng
 * số này lẽ ra chỉ còn là bản dự phòng, nhưng bảy chỗ vẫn dùng thẳng nó:
 *   /bao-gia · /hop-dong · /thanh-toan · CreateRfqModal · ImportRfqBatchModal
 *   · TrangVatTu · UpdateProcurementModal
 * Chừng nào bảy chỗ đó chưa chuyển sang useWorkspace thì tên và danh sách dự án
 * vẫn lệch nhau tuỳ theo anh đang đứng ở trang nào. Việc chuyển nốt nằm ở
 * docs/KE-HOACH-HIEU-CHINH-20260825.html, rổ A.
 */
export const PROJECTS: Project[] = [
  {
    id: 'p001',
    code: '25-VPI-I-095',
    name: 'BISON (VOGT POWER PROJECT)',
    client: 'VOGT POWER INTERNATIONAL',
    refNo: 'I-095-ENG-001-REV 08',
    status: 'active',
    updatedAt: '04/04/2026',
  },
  {
    id: 'p002',
    code: '25-BRA-I-090',
    name: 'BRADEN AIR COOLER',
    client: 'BRADEN GROUP',
    refNo: 'I-090-ENG-003-REV 05',
    status: 'active',
    updatedAt: '01/04/2026',
  },
];

interface ProjectContextType {
  selectedProjectIds: string[];
  setSelectedProjectIds: (ids: string[]) => void;
  activeUploadProject: Project | null;
  setActiveUploadProject: (p: Project | null) => void;
  projects: Project[];
  selectedProjects: Project[];
}

const ProjectContext = createContext<ProjectContextType | null>(null);

export function ProjectProvider({ children }: { children: ReactNode }) {
  // Mặc định chọn dự án đầu tiên
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(['p001']);
  const [activeUploadProject, setActiveUploadProject] = useState<Project | null>(PROJECTS[0]);

  const selectedProjects = PROJECTS.filter((p) => selectedProjectIds.includes(p.id));

  return (
    <ProjectContext.Provider
      value={{
        selectedProjectIds,
        setSelectedProjectIds,
        activeUploadProject,
        setActiveUploadProject,
        projects: PROJECTS,
        selectedProjects,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProjects() {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProjects must be used inside ProjectProvider');
  return ctx;
}
