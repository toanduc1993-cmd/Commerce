'use client';

/**
 * /inventory — Danh mục vật tư (read-only catalog)
 *
 * Track real-time inventory được thực hiện bởi ERP khác.
 * Module này chỉ làm catalog tra cứu mã vật tư từ PrDetail.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { fetchMaterialCatalog, type MaterialCatalogRow } from '@/lib/api';
import { toast, Toaster } from 'react-hot-toast';

const fmtNum = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

const GROUP_COLORS: Record<string, string> = {
  VTC: 'bg-blue-100 text-blue-800',
  VPK: 'bg-purple-100 text-purple-800',
  VDK: 'bg-amber-100 text-amber-800',
  VBP: 'bg-pink-100 text-pink-800',
  VTH: 'bg-cyan-100 text-cyan-800',
  VTS: 'bg-emerald-100 text-emerald-800',
  VTP: 'bg-slate-100 text-slate-800',
};

export default function InventoryPage() {
  const router = useRouter();
  const [catalog, setCatalog] = useState<MaterialCatalogRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  // Lỗi của lượt NẠP danh mục — chỉ gán trong catch của nap(), không gán ở đâu khác.
  const [loi, setLoi] = useState<string | null>(null);

  const nap = useCallback(async () => {
    setIsLoading(true);
    setLoi(null);
    try {
      const cat = await fetchMaterialCatalog();
      setCatalog(cat);
    } catch (err) {
      const chiTiet = err instanceof Error ? err.message : 'unknown';
      toast.error(`Lỗi tải catalog: ${chiTiet}`);
      setLoi(`Không tải được danh mục vật tư — /api/v1/material-catalog (${chiTiet})`);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('ibshi_authed')) {
      router.push('/login');
      return;
    }
    void nap();
  }, [router, nap]);

  const groups = Array.from(
    new Set(catalog.map((c) => c.materialGroupCode).filter(Boolean))
  ) as string[];

  const filtered = catalog.filter((c) => {
    if (groupFilter !== 'all' && c.materialGroupCode !== groupFilter) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.itemCode.toLowerCase().includes(q) ||
      c.itemName.toLowerCase().includes(q) ||
      (c.profile && c.profile.toLowerCase().includes(q)) ||
      (c.grade && c.grade.toLowerCase().includes(q))
    );
  });

  const totalWeight = catalog.reduce((s, c) => s + (c.unitWeight || 0), 0);

  return (
    <AppShell
      eyebrow="Dữ liệu chủ"
      title="Danh Mục Vật Tư"
      subtitle="Sổ vật tư gốc — tra mã, quy cách, mác, đơn trọng. Chỉ đọc; tồn kho thời gian thực nằm ở ERP riêng."
      error={catalog.length === 0 ? loi : null}
      onRetry={() => void nap()}
      actions={
        <input
          type="search"
          placeholder="Tìm mã, tên, quy cách, mác…"
          aria-label="Tìm vật tư"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input w-72"
        />
      }
    >
      <Toaster position="top-right" />


        {/* KPI cards */}
        <div className="grid grid-cols-4 gap-4">
          {[
            {
              label: 'Tổng mã VT',
              value: catalog.length,
              sub: 'trong danh mục',
              icon: 'inventory',
              color: '#1B365D',
            },
            {
              label: 'Số nhóm',
              // 26/08/2026 — thẻ này hiện 0 vì cột nhóm chưa ai nhập (PrDetail
              // .materialGroupCode rỗng 995/995), không phải vì đếm sai. Nói ra ở
              // dòng phụ để không ai tưởng phần mềm đếm hỏng.
              value: groups.length,
              sub: groups.length === 0 ? 'chưa mã nào được gán nhóm' : 'nhóm vật tư',
              icon: 'category',
              color: '#0d6efd',
            },
            {
              label: 'Có quy cách',
              value: catalog.filter((c) => c.profile).length,
              sub: 'đã khai quy cách',
              icon: 'straighten',
              color: '#198754',
            },
            {
              label: 'Có đơn trọng',
              value: catalog.filter((c) => c.unitWeight > 0).length,
              sub: `Trung bình: ${fmtNum(totalWeight / Math.max(1, catalog.length))} kg`,
              icon: 'scale',
              color: '#fd7e14',
            },
          ].map((k) => (
            <div
              key={k.label}
              className="bg-white border-l-4 rounded-lg p-4 shadow-sm flex items-start gap-3"
              style={{ borderLeftColor: k.color }}
            >
              <span
                className="material-symbols-outlined text-[28px] shrink-0"
                style={{ color: k.color }}
              >
                {k.icon}
              </span>
              <div className="min-w-0">
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  {k.label}
                </div>
                <div className="text-2xl font-black text-[#1B365D] leading-tight mt-0.5">
                  {k.value}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">{k.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Group filter */}
        <div className="flex items-center gap-1 flex-wrap">
          <button
            onClick={() => setGroupFilter('all')}
            className={`px-2 py-1 rounded text-[11px] font-bold border transition-all ${
              groupFilter === 'all'
                ? 'bg-[#1B365D] text-white border-[#1B365D]'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#1B365D]'
            }`}
          >
            Tất cả ({catalog.length})
          </button>
          {groups.map((g) => {
            const count = catalog.filter((c) => c.materialGroupCode === g).length;
            return (
              <button
                key={g}
                onClick={() => setGroupFilter(g)}
                className={`px-2 py-1 rounded text-[11px] font-bold border transition-all ${
                  groupFilter === g
                    ? 'bg-[#1B365D] text-white border-[#1B365D]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[#1B365D]'
                }`}
              >
                {g} ({count})
              </button>
            );
          })}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-[11px] border-collapse">
            <thead className="bg-[#1B365D] text-white">
              <tr>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider w-10">
                  #
                </th>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Mã VT
                </th>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Tên vật tư
                </th>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Quy cách
                </th>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Mác
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  ĐVT
                </th>
                <th className="px-3 py-2 text-right text-[11px] font-black uppercase tracking-wider">
                  Đ.Trọng (kg)
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Nhóm
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Nhóm con
                </th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={9} className="text-center py-8 text-slate-400 text-xs">
                    <span className="material-symbols-outlined animate-spin text-[20px] align-middle mr-2">
                      progress_activity
                    </span>
                    Đang tải catalog…
                  </td>
                </tr>
              )}
              {!isLoading && filtered.length === 0 && (
                <tr>
                  <td colSpan={9} className="text-center py-12 text-slate-400 text-xs">
                    <span className="material-symbols-outlined text-[40px] block mx-auto opacity-30">
                      inventory
                    </span>
                    Không có vật tư nào phù hợp
                  </td>
                </tr>
              )}
              {filtered.map((c, idx) => (
                <tr
                  key={c.itemCode}
                  className={`border-t border-slate-100 hover:bg-slate-50 ${idx % 2 ? 'bg-slate-50/30' : ''}`}
                >
                  <td className="px-3 py-2 text-center text-slate-400 font-mono">{idx + 1}</td>
                  <td className="px-3 py-2 font-mono font-bold text-[#1B365D]">
                    {/* 26/08/2026 — bấm mã là xem được lịch sử mua của chính mã đó. */}
                    <Link
                      href={`/lich-su-mua-hang?itemCodes=${encodeURIComponent(c.itemCode)}`}
                      className="hover:underline"
                      title={`Xem lịch sử mua ${c.itemCode}`}
                    >
                      {c.itemCode}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{c.itemName}</td>
                  <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                    {c.profile || '—'}
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] font-bold text-[#1B365D]">
                    {c.grade || '—'}
                  </td>
                  <td className="px-3 py-2 text-center text-slate-500">{c.uom}</td>
                  <td className="px-3 py-2 text-right font-mono text-slate-500">
                    {c.unitWeight ? fmtNum(c.unitWeight) : '—'}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {c.materialGroupCode && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[11px] font-bold ${
                          GROUP_COLORS[c.materialGroupCode] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.materialGroupCode}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center text-[11px] text-slate-500 font-mono">
                    {c.materialSubGroupCode || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      
    </AppShell>
  );
}
