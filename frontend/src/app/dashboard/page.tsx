'use client';

/**
 * /dashboard — Bảng Điều Khiển tổng hợp
 *
 * KPI từ /api/v1/dashboard/stats:
 *  - Số dự án / PR / mã VT / khối lượng
 *  - PO breakdown theo status
 *  - Top 5 vendors
 *  - Group breakdown VTC/VPK/VDK/...
 */

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { fetchDashboardStats, type DashboardStats } from '@/lib/api';
import { toast, Toaster } from 'react-hot-toast';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';

const fmtNum = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 0 });
const fmtWeight = (v: number) =>
  `${(v / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}T`;
const fmtMoney = (v: number) => {
  if (v >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tỷ`;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} tr`;
  return v.toLocaleString('vi-VN');
};

const PO_STATUS_LABEL: Record<string, string> = {
  ISSUED: 'Đã phát',
  PARTIAL_RECEIVED: 'Nhận một phần',
  FULLY_RECEIVED: 'Đã nhận đủ',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
};

const PO_STATUS_COLOR: Record<string, string> = {
  ISSUED: '#0d6efd',
  PARTIAL_RECEIVED: '#fd7e14',
  FULLY_RECEIVED: '#198754',
  CLOSED: '#6c757d',
  CANCELLED: '#dc3545',
};

const GROUP_NAME: Record<string, string> = {
  VTC: 'Vật tư chính',
  VPK: 'Phụ kiện, bu lông',
  VDK: 'Vật tư đóng kiện',
  VBP: 'Vật tư biện pháp',
  VTH: 'Vật tư tiêu hao',
  VTS: 'Sơn & xử lý bề mặt',
  VTP: 'Vật tư dự phòng',
  OTHER: 'Khác',
};

export default function DashboardPage() {
  // 26/08/2026 — bộ soi hàng/cột/ô, xem hooks/useSoiBangLon.ts.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon();
  const router = useRouter();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);

  // Lượt nạp chính tách riêng để nút "Thử lại" của AppShell gọi lại được.
  const napLai = useCallback(async () => {
    setIsLoading(true);
    setLoi(null);
    try {
      const data = await fetchDashboardStats();
      setStats(data);
    } catch (err) {
      toast.error(`Lỗi tải stats: ${err instanceof Error ? err.message : 'unknown'}`);
      setLoi('Máy chủ không phản hồi — /api/v1/dashboard/stats');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('ibshi_authed')) {
      // 26/08/2026 — KHÔNG đặt lỗi ở đây. Chưa đăng nhập là điều hướng bình thường,
      // không phải máy hỏng; đặt lỗi thì AppShell dựng báo động đỏ kèm nút Thử lại,
      // mà bấm nút chỉ gọi API khi chưa có phiên rồi lại bị đẩy về /login lần nữa.
      // Giữ vòng quay cho tới khi chuyển trang xong.
      router.push('/login');
      return;
    }
    void napLai();
  }, [router, napLai]);

  // Hai trạng thái đang tải / không có số liệu do AppShell dựng, để mọi trang
  // hiện giống nhau thay vì mỗi trang một kiểu chữ xám.
  if (isLoading || !stats) {
    return (
      <AppShell
        eyebrow="Tổng quan"
        title="Bảng Điều Khiển"
        loading={isLoading}
        loadingText="Đang tải bảng điều khiển…"
        error={isLoading ? null : (loi ?? 'Máy chủ không phản hồi — /api/v1/dashboard/stats')}
        onRetry={napLai}
      >
        {null}
      </AppShell>
    );
  }

  // Prepare data for charts
  const maxPOValue = Math.max(...stats.pos.breakdown.map((b) => b.totalValue), 1);
  const maxGroupWeight = Math.max(...stats.groupBreakdown.map((g) => g.requestedWeight), 1);
  const maxVendorValue = Math.max(...stats.topVendors.map((v) => v.value), 1);

  return (
    <AppShell
      eyebrow="Tổng quan"
      title="Bảng Điều Khiển"
      subtitle={`Tổng hợp số liệu thời gian thực · ${new Date().toLocaleString('vi-VN')}`}
    >
      <Toaster position="top-right" />


        {/* Top KPI cards (4) */}
        <div className="grid grid-cols-4 gap-4">
          {[
            {
              label: 'Dự án',
              value: stats.projects.total,
              sub: `${stats.projects.active} đang hoạt động`,
              icon: 'folder_open',
              color: '#1B365D',
            },
            {
              label: 'Yêu cầu mua hàng',
              value: stats.prs.total,
              sub: `${fmtNum(stats.prs.items)} mã vật tư`,
              icon: 'description',
              color: '#0d6efd',
            },
            {
              label: 'Đơn đặt hàng',
              value: stats.pos.total,
              sub: `${stats.grns.total} phiếu nhập kho`,
              icon: 'shopping_cart',
              color: '#198754',
            },
            {
              label: 'Hợp đồng',
              value: stats.contracts.count,
              sub: `${fmtMoney(stats.contracts.totalNoVAT)} VND`,
              icon: 'handshake',
              color: '#fd7e14',
            },
          ].map((k) => (
            <div
              key={k.label}
              className="bg-white border-l-4 rounded-lg p-5 shadow-sm flex items-start gap-3"
              style={{ borderLeftColor: k.color }}
            >
              <span
                className="material-symbols-outlined text-[32px] shrink-0"
                style={{ color: k.color }}
              >
                {k.icon}
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  {k.label}
                </div>
                <div className="text-3xl font-black text-[#1B365D] leading-tight mt-0.5">
                  {k.value}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">{k.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Weight stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            {
              label: 'KL yêu cầu',
              value: fmtWeight(stats.weights.requested),
              icon: 'request_quote',
              color: '#0d6efd',
              detail: `${fmtNum(stats.weights.requested)} kg`,
            },
            {
              label: 'KL net (sau tận dụng)',
              value: fmtWeight(stats.weights.net),
              icon: 'recycling',
              color: '#198754',
              detail: `${fmtNum(stats.weights.net)} kg`,
            },
            {
              label: 'KL cần mua',
              value: fmtWeight(stats.weights.toBuy),
              icon: 'shopping_bag',
              color: '#fd7e14',
              detail: `${fmtNum(stats.weights.toBuy)} kg`,
            },
          ].map((k) => (
            <div
              key={k.label}
              className="bg-white rounded-lg p-4 shadow-sm flex items-center gap-4"
            >
              <span className="material-symbols-outlined text-[36px]" style={{ color: k.color }}>
                {k.icon}
              </span>
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  {k.label}
                </div>
                <div className="text-2xl font-black text-[#1B365D] leading-tight mt-1">
                  {k.value}
                </div>
                <div className="text-[11px] text-slate-400">{k.detail}</div>
              </div>
            </div>
          ))}
        </div>

        {/* 2 charts side-by-side */}
        <div className="grid grid-cols-2 gap-6">
          {/* PO Status Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-black text-[#1B365D]">PO theo trạng thái</h2>
              <span className="text-[11px] text-slate-400">Biểu đồ cột</span>
            </div>
            {stats.pos.breakdown.length === 0 ? (
              <div className="text-center py-8 text-slate-300 text-xs">Chưa có PO nào</div>
            ) : (
              <div className="space-y-3">
                {stats.pos.breakdown.map((p) => {
                  const pct = (p.totalValue / maxPOValue) * 100;
                  return (
                    <div key={p.status}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-slate-600">
                          {PO_STATUS_LABEL[p.status] || p.status}
                          <span className="ml-1 text-slate-400">({p.count})</span>
                        </span>
                        <span className="font-mono font-bold text-[#1B365D]">
                          {fmtMoney(p.totalValue)}
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: PO_STATUS_COLOR[p.status] || '#6c757d',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top Vendors */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-black text-[#1B365D]">Top 5 nhà cung cấp</h2>
              <span className="text-[11px] text-slate-400">Theo giá trị HĐ</span>
            </div>
            {stats.topVendors.length === 0 ? (
              <div className="text-center py-8 text-slate-300 text-xs">Chưa có nhà cung cấp nào</div>
            ) : (
              <div className="space-y-3">
                {stats.topVendors.map((v, idx) => {
                  const pct = (v.value / maxVendorValue) * 100;
                  return (
                    <div key={v.name}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-slate-600">
                          <span className="text-slate-400 mr-1">#{idx + 1}</span>
                          {v.name}
                        </span>
                        <span className="font-mono font-bold text-[#1B365D]">
                          {fmtMoney(v.value)}
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="h-full bg-[#1B365D] rounded-full transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Group breakdown table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-black text-[#1B365D]">Phân bổ theo nhóm vật tư</h2>
            {/* 26/08/2026 — khi mọi dòng đều rơi vào OTHER thì bảng này vô nghĩa:
                một dòng, một bộ lọc một lựa chọn. Nói thẳng ra là CHƯA GÁN NHÓM,
                đừng để người đọc tưởng đây là kết quả phân nhóm thật.
                Đây là khoảng trống DỮ LIỆU (PrDetail.materialGroupCode rỗng 995/995),
                không phải lỗi giao diện — việc nạp nhóm nằm ngoài màn hình này. */}
            {stats.groupBreakdown.every((g) => !g.groupCode || g.groupCode === 'OTHER') ? (
              <span className="text-[11px] font-semibold text-[#A84A16]">
                {stats.groupBreakdown.reduce((s, g) => s + g.itemCount, 0)} mã chưa gán nhóm —
                bảng phân nhóm chưa dùng được
              </span>
            ) : (
              <span className="text-[11px] text-slate-400">
                Tổng {stats.groupBreakdown.reduce((s, g) => s + g.itemCount, 0)} mã vật tư
              </span>
            )}
          </div>
          <table
            ref={gtSoi}
            data-soi={maSoi}
            className={`w-full text-[11px] bang-ghim ${lopSoi}`}
          >
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-2 text-left text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Nhóm
                </th>
                <th className="px-4 py-2 text-left text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Tên
                </th>
                <th className="px-4 py-2 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Số mã
                </th>
                <th className="px-4 py-2 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">
                  KL yêu cầu
                </th>
                <th className="px-4 py-2 text-right text-[11px] font-black uppercase tracking-wider text-slate-500">
                  KL cần mua
                </th>
                <th className="px-4 py-2 text-left text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Tỉ trọng
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.groupBreakdown.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-300 text-xs">
                    Chưa có dữ liệu phân nhóm
                  </td>
                </tr>
              )}
              {stats.groupBreakdown.map((g) => {
                const pct = (g.requestedWeight / maxGroupWeight) * 100;
                return (
                  <tr key={g.groupCode} data-d={g.groupCode} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-[#1B365D] text-white">
                        {g.groupCode}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {GROUP_NAME[g.groupCode] || g.groupCode}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-700">
                      {fmtNum(g.itemCount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-[#0d6efd]">
                      {fmtWeight(g.requestedWeight)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-amber-700">
                      {fmtWeight(g.purchasedWeight)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#1B365D] to-[#0d6efd] rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      
    </AppShell>
  );
}
