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
import { LocNhomVatTu } from '@/components/LocNhomVatTu';
import { useSoiBang } from '@/hooks/useSoiBang';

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
  const [nhomConFilter, setNhomConFilter] = useState<string>('all');
  const soi = useSoiBang({ keDoc: true, soc: false });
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

  /* Đếm theo nhóm trên CHÍNH tập đang bày, để con số trên chip khớp với bảng bên
     dưới. Không truyền thì thành phần lọc dùng số toàn hệ thống. */
  const soDemNhom = catalog.reduce<Record<string, number>>((m, c) => {
    if (c.materialGroupCode) m[c.materialGroupCode] = (m[c.materialGroupCode] || 0) + 1;
    return m;
  }, {});

  /* Đổi nhóm gốc thì bỏ nhóm con: giữ lại sẽ lọc ra bảng rỗng vì nhóm con của
     nhóm cũ không thuộc nhóm mới. */
  useEffect(() => {
    setNhomConFilter('all');
  }, [groupFilter]);

  const filtered = catalog.filter((c) => {
    if (groupFilter !== 'all' && c.materialGroupCode !== groupFilter) return false;
    if (nhomConFilter !== 'all' && c.materialSubGroupCode !== nhomConFilter) return false;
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
              // 26/08/2026 (sửa lần 2) — cột materialGroupCode nay đã đầy 995/995 sau
              // khi nạp nhóm từ PR gốc, nên thẻ này đếm được thật. Đếm số nhóm CÓ MẶT
              // trong tập đang bày, không phải bảy nhóm khai sẵn — con số phải khớp
              // với số chip sáng ở dải lọc bên dưới.
              value: Object.keys(soDemNhom).length,
              sub: 'nhóm có hàng',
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

        {/* 26/08/2026 — thay dải chip tự dựng bằng LocNhomVatTu dùng chung.
            Dải cũ dựng danh sách nhóm TỪ CHÍNH dữ liệu đang bày (biến `groups`), nên
            nhóm nào chưa có dòng nào thì biến mất khỏi bộ lọc — nhìn vào tưởng phần
            mềm chỉ biết ba nhóm. Anh Hưng chốt hiện đủ bảy. Chip cũng in TÊN TIẾNG
            VIỆT thay vì mã máy VTC/VPK/VDK. */}
        <LocNhomVatTu
          giaTri={groupFilter}
          onDoi={setGroupFilter}
          soDem={soDemNhom}
          hienNhomCon
          nhomConDangChon={nhomConFilter}
          onDoiNhomCon={setNhomConFilter}
        />

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {/* 26/08/2026 — bật bộ làm rõ hàng/cột/ô. Bấm một ô là ô đó, hàng đó và
              cột đó cùng nổi lên; Escape bỏ chọn. Sọc dòng để TẮT ở đây vì bảng có
              995 dòng, sọc thêm là rối. */}
          <table className={`w-full text-[11px] border-collapse ${soi.lopBang}`}>
            <thead className="bg-[#1B365D] text-white">
              <tr>
                <th {...soi.thuocTinhCot(0)} className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider w-10">
                  #
                </th>
                <th {...soi.thuocTinhCot(1)} className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Mã VT
                </th>
                <th {...soi.thuocTinhCot(2)} className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Tên vật tư
                </th>
                <th {...soi.thuocTinhCot(3)} className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Quy cách
                </th>
                <th {...soi.thuocTinhCot(4)} className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Mác
                </th>
                <th {...soi.thuocTinhCot(5)} className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  ĐVT
                </th>
                <th {...soi.thuocTinhCot(6)} className="px-3 py-2 text-right text-[11px] font-black uppercase tracking-wider">
                  Đ.Trọng (kg)
                </th>
                <th {...soi.thuocTinhCot(7)} className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Nhóm
                </th>
                <th {...soi.thuocTinhCot(8)} className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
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
                  {...soi.thuocTinhDong(idx)}
                  className={`border-t border-slate-100 hover:bg-slate-50 ${idx % 2 ? 'bg-slate-50/30' : ''}`}
                >
                  <td {...soi.thuocTinhO(idx, 0)} className="px-3 py-2 text-center text-slate-400 font-mono">{idx + 1}</td>
                  <td {...soi.thuocTinhO(idx, 1)} className="px-3 py-2 font-mono font-bold text-[#1B365D]">
                    {/* 26/08/2026 — bấm mã là xem được lịch sử mua của chính mã đó. */}
                    <Link
                      href={`/lich-su-mua-hang?itemCodes=${encodeURIComponent(c.itemCode)}`}
                      className="hover:underline"
                      title={`Xem lịch sử mua ${c.itemCode}`}
                    >
                      {c.itemCode}
                    </Link>
                  </td>
                  <td {...soi.thuocTinhO(idx, 2)} className="px-3 py-2 text-slate-700">{c.itemName}</td>
                  <td {...soi.thuocTinhO(idx, 3)} className="px-3 py-2 font-mono text-[11px] text-slate-500">
                    {c.profile || '—'}
                  </td>
                  <td {...soi.thuocTinhO(idx, 4)} className="px-3 py-2 font-mono text-[11px] font-bold text-[#1B365D]">
                    {c.grade || '—'}
                  </td>
                  <td {...soi.thuocTinhO(idx, 5)} className="px-3 py-2 text-center text-slate-500">{c.uom}</td>
                  <td {...soi.thuocTinhO(idx, 6)} className="px-3 py-2 text-right font-mono text-slate-500">
                    {c.unitWeight ? fmtNum(c.unitWeight) : '—'}
                  </td>
                  <td {...soi.thuocTinhO(idx, 7)} className="px-3 py-2 text-center">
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
                  <td {...soi.thuocTinhO(idx, 8)} className="px-3 py-2 text-center text-[11px] text-slate-500 font-mono">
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
