// ============================================================
// COMPONENT: Sidebar.tsx — UI-1-2: Workflow-first navigation
// Restructured per UI/UX assessment 2026-05-25:
//   - Workspace selector at top (UI-1-3)
//   - Quy trình Mua sắm 7 bước (numbered) thay vì entity-flat
//   - Dữ liệu chủ (master data) tách riêng
//   - Hệ thống ở bottom
// Reference: UI_DESIGN_SYSTEM.md + ASSESSMENT (CHANGES_LOG 23:55)
// ============================================================

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import { WorkspaceSelector } from './WorkspaceSelector';

interface NavItem {
  icon: string;
  label: string;
  path: string;
  // 15/08/2026 (M-09) — đổi từ số sang chuỗi để ghi được 1a / 1b / 1c.
  // Ba việc của bước 1 song song chứ không nối tiếp, nhưng vẫn cần phân biệt được
  // với nhau. Dải chỉ đường trong hai trang phụ đã ghi "1b." và "1c." từ trước —
  // giờ menu ghi giống hệt, hết cảnh một bước ba cách gọi.
  step?: string;
  badge?: string | number;
  badgeTone?: 'info' | 'warning' | 'danger' | 'success';
}

interface NavGroup {
  groupLabel: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupLabel: 'Tổng Quan',
    items: [
      { icon: 'view_comfy', label: 'Bảng Điều Khiển', path: '/dashboard' },
      { icon: 'folder_open', label: 'Thông Tin Dự Án', path: '/projects' },
      // 26/08/2026 — trang này vốn KHÔNG có trong menu, không có đường nào bấm tới,
      // trong khi sau nó là 79 cảnh báo đối soát tiền (28 mức HIGH) giữa dự toán bid,
      // dự toán PQLDA và hoá đơn thực xuất.
      { icon: 'notification_important', label: 'Trung Tâm Cảnh Báo', path: '/alerts' },
    ],
  },
  {
    groupLabel: 'Quy Trình Mua Sắm',
    items: [
      { step: '1a', icon: 'description', label: 'Yêu cầu mua (PR)', path: '/mua-hang' },
      // 15/08/2026 — mục con của Yêu cầu mua hàng (anh Hưng chốt phương án B).
      // Không đánh số vì nó là danh mục nền của 1a, không phải một bước quy trình.
      { icon: 'category', label: 'Hạng mục chế tạo', path: '/hang-muc-che-tao' },
      { icon: 'grid_on', label: 'Phân bổ chế tạo', path: '/phan-bo-che-tao' },
      { step: '1b', icon: 'inventory_2', label: 'Kiểm tra tồn kho', path: '/kiem-tra-ton-kho' },
      { step: '1c', icon: 'engineering', label: 'Làm rõ kỹ thuật', path: '/lam-ro-ky-thuat' },
      { step: '2', icon: 'forward_to_inbox', label: 'Yêu cầu & Báo giá', path: '/bao-gia' },
      // 23/08/2026 — báo giá bóc từ tracker phòng TM, đọc thẳng da_bao_gia_chi_tiet.
      // Module 3 (/duyet) đọc BidAnalysis — bốn bảng đó đang 0 dòng sau đợt nạp lại
      // 22/08 nên mở ra trắng; đây là chỗ xem giá thật của dự án.
      { step: '2b', icon: 'request_quote', label: 'Báo giá dự án', path: '/bao-gia-du-an' },
      { step: '3', icon: 'how_to_reg', label: 'So sánh & Duyệt', path: '/duyet' },
      // 20/08/2026 — anh Hưng chốt: PO là BƯỚC RIÊNG, không phải hợp đồng.
      // Trước đó tạo PO xong không có chỗ nào xem lại: poCode chỉ hiện đúng một
      // dòng thông báo nổi rồi biến mất, và nút lại chỉ sang /hop-dong — nơi
      // chắc chắn không có nó (module 4 lọc contractNo, mà PO không sinh contractNo).
      { step: '3b', icon: 'receipt_long', label: 'Đơn hàng (PO)', path: '/don-hang' },
      { step: '4', icon: 'handshake', label: 'Hợp đồng', path: '/hop-dong' },
      { step: '5', icon: 'warehouse', label: 'Hàng về & QC', path: '/warehouse' },
      { step: '6', icon: 'payments', label: 'Thanh toán', path: '/thanh-toan' },
      // 15/08/2026 — module Theo dõi mua hàng, tách khỏi /mua-hang.
      // KHÔNG đánh số (anh Hưng chốt 14a): nó cắt ngang cả sáu bước chứ không nằm
      // trong chuỗi, nhét vào dãy 1→6 là sai logic quy trình.
      { icon: 'fact_check', label: 'Theo dõi mua hàng', path: '/theo-doi-mua-hang' },
    ],
  },
  {
    // 24/08/2026 — ba mục này trước nằm lẫn trong chuỗi 1→6 và không đánh số,
    // nên đọc như thể có 16 bước. Chúng là việc dọn dữ liệu làm MỘT LẦN cho mỗi
    // dự án trước khi chạy quy trình, tách hẳn ra thì chuỗi bước mới đọc được.
    groupLabel: 'Dọn Dữ Liệu Dự Án',
    items: [
      { icon: 'rule', label: 'Ánh xạ nhà cung cấp', path: '/anh-xa-ncc' },
      { icon: 'tag', label: 'Cấp mã vật tư', path: '/cap-ma' },
      { icon: 'manage_search', label: 'Check mã vật tư', path: '/check-ma' },
    ],
  },
  {
    groupLabel: 'Dữ Liệu Chủ',
    items: [
      { icon: 'domain', label: 'Nhà Cung Cấp', path: '/vendors' },
      { icon: 'inventory', label: 'Danh Mục Vật Tư', path: '/inventory' },
      { icon: 'history', label: 'Lịch Sử Mua Hàng', path: '/lich-su-mua-hang' },
    ],
  },
];

// 26/08/2026 — gỡ mục "Hỗ Trợ" (/support). Thư mục src/app/support KHÔNG tồn tại
// nên bấm vào là 404: một mục menu luôn dẫn tới trang lỗi còn tệ hơn không có mục
// nào. Cùng lý do mà dấu hỏi help ở TopNav đã bị gỡ trước đó. Chỉ đưa lại khi đã
// dựng trang /support thật.
const BOTTOM_ITEMS: NavItem[] = [{ icon: 'settings', label: 'Cài Đặt', path: '/settings' }];

const TONE_CLASS: Record<NonNullable<NavItem['badgeTone']>, string> = {
  info: 'badge-info',
  warning: 'badge-warning',
  danger: 'badge-danger',
  success: 'badge-success',
};

// Khoá lưu trạng thái gấp/mở. Thanh menu có 21 mục, màn 800px chỉ hiện được 13 —
// gấp nhóm không dùng tới là cách duy nhất thấy hết một nhóm mà không phải cuộn.
const KHOA_GAP = 'ibshi_sidebar_gap';

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [dangGap, setDangGap] = useState<string[]>([]);

  useEffect(() => {
    try {
      const luu = localStorage.getItem(KHOA_GAP);
      if (luu) setDangGap(JSON.parse(luu) as string[]);
    } catch {
      /* hỏng thì mở hết, không chặn điều hướng */
    }
  }, []);

  const gapMo = (nhan: string) => {
    setDangGap((truoc) => {
      const sau = truoc.includes(nhan) ? truoc.filter((x) => x !== nhan) : [...truoc, nhan];
      try {
        localStorage.setItem(KHOA_GAP, JSON.stringify(sau));
      } catch {
        /* không lưu được thì thôi, phiên này vẫn dùng được */
      }
      return sau;
    });
  };

  const handleLogout = async () => {
    try {
      const { logoutAPI } = await import('@/lib/api');
      await logoutAPI();
    } catch {
      /* ignore — client-side clear is enough */
    }
    localStorage.removeItem('ibshi_authed');
    localStorage.removeItem('ibshi_user');
    localStorage.removeItem('ibshi_token');
    router.push('/login');
  };

  return (
    <aside className="h-screen w-64 fixed left-0 top-0 bg-[var(--color-surface-container-low)] flex flex-col pt-4 pb-3 z-50 border-r border-[var(--color-border)]">
      {/* Thương hiệu — logo thay cho khối chữ cũ (14/08/2026).
          Tệp gốc: LOGO/Logo IBS-02.png, bản duy nhất nền trong suốt chữ tối. */}
      <div className="px-6 mb-3 shrink-0">
        <Image
          src="/brand/ibs-logo.png"
          alt="IBS Heavy Industry"
          width={989}
          height={587}
          priority
          className="h-11 w-auto object-contain object-left"
        />
      </div>

      {/* Workspace selector (UI-1-3) */}
      <div className="mb-2 shrink-0">
        <WorkspaceSelector />
      </div>

      {/* Nav Groups */}
      <nav
        className="flex-1 min-h-0 overflow-y-auto px-3 space-y-3 [scrollbar-width:thin]"
        style={{
          // Hai dải mờ ở mép trên/dưới, chỉ hiện khi còn nội dung khuất.
          maskImage:
            'linear-gradient(to bottom, transparent 0, #000 12px, #000 calc(100% - 16px), transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0, #000 12px, #000 calc(100% - 16px), transparent 100%)',
        }}
      >
        {NAV_GROUPS.map((group) => {
          // Nhóm chứa trang đang mở thì luôn bung ra, kể cả người dùng đã gấp nó —
          // gấp mất mục đang đứng thì không biết mình đang ở đâu.
          const coTrangDangMo = group.items.some(
            (i) => pathname === i.path || pathname.startsWith(i.path + '/')
          );
          const gap = dangGap.includes(group.groupLabel) && !coTrangDangMo;
          return (
          <div key={group.groupLabel}>
            <button
              type="button"
              onClick={() => gapMo(group.groupLabel)}
              aria-expanded={!gap}
              className="w-full px-3 mb-1 flex items-center gap-1 rounded hover:bg-[var(--color-brand-soft)]/60 transition-colors"
            >
              <span className="label">{group.groupLabel}</span>
              <span
                className={`material-symbols-outlined text-[14px] text-[var(--color-muted)] ml-auto transition-transform ${
                  gap ? '-rotate-90' : ''
                }`}
                aria-hidden="true"
              >
                expand_more
              </span>
              {gap && (
                <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
                  {group.items.length}
                </span>
              )}
            </button>
            <div className={`space-y-0.5 ${gap ? 'hidden' : ''}`}>
              {group.items.map((item) => {
                const isActive =
                  pathname === item.path || pathname.startsWith(item.path + '/');
                return (
                  <Link
                    key={item.path}
                    href={item.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-2.5 px-3 h-9 rounded-lg transition-colors ${
                      isActive
                        ? 'bg-[var(--color-brand)] text-white shadow-sm'
                        : 'text-[var(--color-on-surface-variant)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand)]'
                    }`}
                  >
                    {item.step !== undefined && (
                      <span
                        className={`shrink-0 min-w-5 h-5 px-1 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--color-brand)]/10 text-[var(--color-brand)]'
                        }`}
                        aria-hidden="true"
                      >
                        {item.step}
                      </span>
                    )}
                    <span
                      className={`material-symbols-outlined text-[18px] shrink-0 ${
                        isActive ? 'text-white' : 'text-[var(--color-muted)]'
                      }`}
                    >
                      {item.icon}
                    </span>
                    <span className="text-body font-medium flex-1 truncate">{item.label}</span>
                    {item.badge !== undefined && item.badge !== null && (
                      <span
                        className={`${TONE_CLASS[item.badgeTone || 'info']} text-caption font-semibold`}
                      >
                        {item.badge}
                      </span>
                    )}
                    {isActive && !item.badge && (
                      <span className="w-1.5 h-1.5 rounded-full bg-white/60" aria-hidden="true" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
          );
        })}
      </nav>

      {/* Bottom */}
      <div className="px-3 pt-2.5 mt-1 border-t border-[var(--color-border)] space-y-0.5 shrink-0">
        {BOTTOM_ITEMS.map((item) => (
          <Link
            key={item.path}
            href={item.path}
            className="flex items-center gap-2.5 px-3 h-8 rounded-lg text-[var(--color-muted)] hover:bg-[var(--color-brand-soft)] hover:text-[var(--color-brand)] transition-colors text-body"
          >
            <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
            <span>{item.label}</span>
          </Link>
        ))}

        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 h-8 rounded-lg text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors text-body mt-0.5"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
          <span className="font-semibold">Đăng Xuất</span>
        </button>
      </div>
    </aside>
  );
}
