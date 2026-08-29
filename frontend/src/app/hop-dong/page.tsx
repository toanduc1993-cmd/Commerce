'use client';

/**
 * /hop-dong — Module 4: Quản Lý Hợp Đồng
 *
 * List tất cả contracts được aggregate từ ContractDetail (group by contractNo).
 * Phân biệt DOM/IMP với fields đầy đủ.
 */

import { Fragment, Suspense, useCallback, useEffect, useState } from 'react';
import { KhungChuaCoDuLieu } from '@/components/KhungChuaCoDuLieu';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { fetchContracts, type ContractRow } from '@/lib/api';
import { useWorkspace } from '@/context/WorkspaceContext';
import { toast, Toaster } from 'react-hot-toast';
import { tomTatTheoTien } from '@/lib/format';
import { TableSearch, ColumnFilter, ActiveFilterChips } from '@/components/data-table';
import { useTableFilters } from '@/hooks/useTableFilters';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';

const fmtDate = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' })
    : '—';
const fmtMoney = (v: number, currency = 'VND') => {
  if (!v) return '—';
  if (currency === 'USD') return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (v >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} tr`;
  return v.toLocaleString('vi-VN');
};

function HopDongNoiDung() {
  // 26/08/2026 — bộ soi hàng/cột/ô. TẮT bấm-chọn: bấm dòng ở bảng này là mở/đóng
  // phần chi tiết hợp đồng, bật cả hai thì cú bấm mang hai nghĩa.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon({ bamChon: false });
  const router = useRouter();
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  // Tham số ?contractNo= do màn Theo dõi mua hàng truyền sang (đợt 3, 15/08/2026)
  const searchParams = useSearchParams();
  const [loHopDong, setLoHopDong] = useState(searchParams.get('contractNo') ?? '');
  const [isLoading, setIsLoading] = useState(true);
  // 26/08/2026 — máy chủ hỏng trước đây chỉ có toast vài giây rồi bảng rơi về
  // "Chưa có hợp đồng nào"; không phân biệt được kho rỗng với máy hỏng.
  const [loi, setLoi] = useState<string | null>(null);
  /* 26/08/2026 — GỠ hai state lọc riêng của trang (`search` và `filterType`).
     Trước đây trang giữ bản sao của mình rồi useEffect đẩy MỘT CHIỀU sang
     useTableFilters, nên mọi đường xoá lọc đi từ phía hook đều làm hai bên lệch:
     · Bấm X trên viên "Loại" (hoặc "Xóa tất cả") xoá lọc trong hook nhưng
       filterType vẫn giữ 'IMPORT' — viên nút vẫn sáng xanh trong khi bảng hết lọc,
       và bấm lại đúng viên đó thì setFilterType nhận giá trị trùng, React không
       dựng lại, useEffect không chạy, bộ lọc KHÔNG được áp lại: nút chết.
     · "Xóa tất cả" gọi setSearch('') của hook nhưng ô tìm kiếm của trang vẫn
       nguyên chữ vừa gõ.
     Nay chỉ còn MỘT nguồn sự thật là tableFilters — đúng cách dùng ghi ở đầu
     hooks/useTableFilters.ts. */
  /* 26/08/2026 — nguồn dự án lấy từ WorkspaceContext, tức ĐÚNG cái bộ chọn ở thanh
     menu đang dùng. Trước đây trang đọc hằng số PROJECTS ghi cứng trong
     ProjectContext — một hệ khác hẳn — nên anh chọn dự án ở menu mà trang không
     đổi gì, lại còn phải chọn lại lần nữa bằng ô riêng ngay bên dưới. */
  const { project: duAnMenu } = useWorkspace();
  const [filterProject, setFilterProject] = useState<string>('all');
  // Menu đổi dự án thì trang đi theo. Menu để 'Tất cả dự án' thì trang cũng 'all'.
  useEffect(() => {
    setFilterProject(duAnMenu?.code ?? 'all');
  }, [duAnMenu]);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const tai = useCallback(async () => {
    setIsLoading(true);
    setLoi(null);
    try {
      const data = await fetchContracts();
      setContracts(data);
    } catch (err) {
      toast.error(`Lỗi: ${err instanceof Error ? err.message : 'unknown'}`);
      setLoi(
        `Không tải được danh sách hợp đồng — /api/v1/contracts. ${
          err instanceof Error ? err.message : 'Máy chủ không phản hồi'
        }`
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('ibshi_authed')) {
      // Tắt cờ tải trước khi rời trang: để nguyên true thì trang đứng ở khung
      // "Đang tải dữ liệu…" trong lúc chuyển, trông như treo.
      setIsLoading(false);
      router.push('/login');
      return;
    }
    tai();
  }, [router, tai]);

  // ─── Search + per-column filter ──────────────────────────────────────────
  const tableFilters = useTableFilters<ContractRow>({
    searchFields: ['contractNo', 'vendorName'],
    columns: {
      contractNo: { type: 'text', label: 'Số HĐ' },
      vendorName: { type: 'text', label: 'Nhà cung cấp' },
      contractType: {
        type: 'select',
        label: 'Loại',
        options: [
          { value: 'DOMESTIC', label: 'Trong nước' },
          { value: 'IMPORT', label: 'Nhập khẩu' },
        ],
      },
      currency: { type: 'select', label: 'Tiền tệ', options: ['VND', 'USD', 'EUR'] },
      totalNoVAT: { type: 'numberRange', label: 'Giá trị (chưa VAT)' },
      contractDate: { type: 'dateRange', label: 'Ngày ký' },
    },
  });

  /* Viên lọc "Loại HĐ" đọc thẳng bộ lọc cột contractType của hook — không giữ
     bản sao nào. Xoá lọc bằng bất cứ đường nào thì viên nút tự tắt sáng theo. */
  const cotLoai = tableFilters.columnFilters.contractType;
  const loaiDangLoc: 'all' | 'DOMESTIC' | 'IMPORT' =
    cotLoai?.type === 'select' && (cotLoai.value === 'DOMESTIC' || cotLoai.value === 'IMPORT')
      ? cotLoai.value
      : 'all';
  const chonLoai = (t: 'all' | 'DOMESTIC' | 'IMPORT') => {
    if (t === 'all') tableFilters.clearColumn('contractType');
    else tableFilters.setColumnFilter('contractType', { type: 'select', value: t });
  };

  // projectCodes is array → custom filter via accessor
  const filtered = tableFilters.apply(contracts).filter((c) => {
    if (filterProject !== 'all' && !c.projectCodes.includes(filterProject)) return false;
    return true;
  });

  const hienThi = loHopDong
    ? filtered.filter((c) => (c.contractNo ?? '') === loHopDong)
    : filtered;

  const totalContracts = contracts.length;
  /* 26/08/2026 — trước đây cộng thẳng totalNoVAT của MỌI hợp đồng vào một số rồi dán
     nhãn "VND (chưa VAT)", trong khi chính trang này có bộ lọc tiền tệ VND/USD/EUR.
     Cộng lẫn loại tiền ra con số SAI, không phải con số xấu. Nay cộng theo từng loại. */
  const tongTheoTien = tomTatTheoTien(
    contracts.map((c) => ({ value: c.totalNoVAT, currency: c.currency })),
    fmtMoney // giữ cách hiện số của chính trang này; việc gộp định dạng chờ anh Hưng chốt
  );
  const domCount = contracts.filter((c) => c.contractType === 'DOMESTIC').length;
  const impCount = contracts.filter((c) => c.contractType === 'IMPORT').length;

  return (
    <>
      {/* Toaster nằm NGOÀI AppShell: lúc AppShell dựng khung tải/khung lỗi thì
          children bị thay, để trong đó thì toast mất chỗ hiện. */}
      <Toaster position="top-right" />
    <AppShell
      step="4"
      eyebrow="Quy trình mua sắm"
      title="Quản Lý Hợp Đồng"
      subtitle="Gộp từ dòng hợp đồng · phân biệt Trong nước (DOM) và Nhập khẩu (IMP)."
      actions={
        <div className="w-80">
          <TableSearch
            value={tableFilters.search}
            onChange={tableFilters.setSearch}
            placeholder="Tìm số HĐ, nhà cung cấp…"
            resultCount={hienThi.length}
            totalCount={contracts.length}
          />
        </div>
      }
      error={contracts.length === 0 ? loi : null}
      onRetry={tai}
    >


        {/* ── Lọc theo hợp đồng đến từ module Theo dõi mua hàng ─────────────────
            15/08/2026 (đợt 3) — trước đây trang này không nhận tham số nào, nên nút
            "xem hợp đồng" trên dòng vật tư chỉ mở được danh sách chung. Nay nhận
            `?contractNo=` và tự lọc về đúng hợp đồng đó. */}
        {loHopDong && (
          <div className="flex items-center gap-3 rounded-lg border border-[#1B365D]/25 bg-[#1B365D]/5 px-4 py-2.5">
            <span className="material-symbols-outlined text-[18px] text-[#1B365D]">filter_alt</span>
            <div className="flex-1 text-body">
              Đang lọc theo hợp đồng <b className="font-mono">{loHopDong}</b>
              <span className="text-slate-500"> — đến từ màn Theo dõi mua hàng</span>
            </div>
            <button
              onClick={() => setLoHopDong('')}
              className="text-caption text-[#1B365D] underline hover:opacity-70"
            >
              Bỏ lọc, xem tất cả
            </button>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-4 gap-4">
          {[
            {
              l: 'Tổng HĐ',
              v: totalContracts,
              sub: `${domCount} TN · ${impCount} NK`,
              i: 'description',
              c: '#1B365D',
            },
            {
              l: 'Trong nước (DOM)',
              v: domCount,
              sub: `${Math.round((domCount / totalContracts) * 100) || 0}%`,
              i: 'home_work',
              c: '#198754',
            },
            {
              l: 'Nhập khẩu (IMP)',
              v: impCount,
              sub: `${Math.round((impCount / totalContracts) * 100) || 0}%`,
              i: 'public',
              c: '#6f42c1',
            },
            {
              l: 'Tổng giá trị',
              v: tongTheoTien.chinh,
              sub: tongTheoTien.phu,
              i: 'payments',
              c: '#fd7e14',
            },
          ].map((k) => (
            <div
              key={k.l}
              className="bg-white border-l-4 rounded-lg p-4 shadow-sm flex items-start gap-3"
              style={{ borderLeftColor: k.c }}
            >
              <span className="material-symbols-outlined text-[28px]" style={{ color: k.c }}>
                {k.i}
              </span>
              <div>
                <div className="text-[11px] font-black uppercase text-slate-400">{k.l}</div>
                <div className="text-2xl font-black text-[#1B365D] leading-tight mt-0.5">{k.v}</div>
                <div className="text-[11px] text-slate-400">{k.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Toolbar: Type pills + Project select + Per-column filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="label">Loại HĐ</span>
            {(['all', 'DOMESTIC', 'IMPORT'] as const).map((t) => (
              <button
                key={t}
                onClick={() => chonLoai(t)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-all ${
                  loaiDangLoc === t
                    ? 'bg-[var(--color-brand)] text-white border-[var(--color-brand)]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[var(--color-brand)]'
                }`}
              >
                {t === 'all' ? 'Tất cả' : t === 'DOMESTIC' ? 'Trong nước' : 'Nhập khẩu'}
              </button>
            ))}
            {/* 26/08/2026 — GỠ ô chọn dự án riêng của trang. Trước đây màn hình có HAI bộ
                chọn dự án cùng lúc: một ở thanh menu, một ở đây, mà hai cái đọc hai nguồn
                khác nhau. Nay chỉ còn bộ ở thanh menu; đây chỉ hiện đang lọc theo gì. */}
            {filterProject !== 'all' && (
              <span className="label ml-3 text-slate-500">
                Dự án: <b className="font-mono text-slate-700">{filterProject}</b>
                <span className="ml-1 text-slate-400">(đổi ở thanh menu)</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <span className="label">Lọc cột:</span>
            {(['contractNo', 'vendorName', 'currency', 'totalNoVAT', 'contractDate'] as const).map(
              (col) => (
                <div key={col} className="flex items-center">
                  <span className="text-caption text-slate-500 mr-1">
                    {tableFilters.config[col]?.label ?? col}
                  </span>
                  <ColumnFilter
                    column={col}
                    config={tableFilters.config[col]}
                    value={tableFilters.columnFilters[col] ?? null}
                    onChange={(v) => tableFilters.setColumnFilter(col, v)}
                  />
                </div>
              )
            )}
          </div>

          {tableFilters.activeCount > 0 && <ActiveFilterChips filters={tableFilters} />}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table
            ref={gtSoi}
            data-soi={maSoi}
            data-soi-re=""
            className={`w-full text-[11px] bang-ghim ${lopSoi}`}
          >
            <thead className="bg-[#1B365D] text-white">
              <tr>
                <th className="w-6"></th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Loại</th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Số HĐ</th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Nhà cung cấp</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">Ngày ký</th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Dự án</th>
                <th className="px-2 py-2 text-right text-[11px] font-black uppercase">Số mục</th>
                <th className="px-2 py-2 text-right text-[11px] font-black uppercase">SL</th>
                <th className="px-2 py-2 text-right text-[11px] font-black uppercase">KL (kg)</th>
                <th className="px-2 py-2 text-right text-[11px] font-black uppercase">
                  Tổng (chưa VAT)
                </th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">Hàng về</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">QC</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={12} className="text-center py-8 text-slate-400 text-xs">
                    <span className="material-symbols-outlined animate-spin">
                      progress_activity
                    </span>
                  </td>
                </tr>
              )}
              {/* 26/08/2026 — chép mẫu báo rỗng của /duyet: nói rõ SỰ THẬT, nói dữ liệu
                  thật đang nằm ở đâu kèm số, rồi chỉ đường. Câu "Chưa có hợp đồng nào"
                  cụt lủn trước đây trùng đúng với chữ hiện ra khi máy chủ hỏng. */}
              {!isLoading && hienThi.length === 0 && (
                <tr>
                  <td colSpan={12} className="p-0">
                    <KhungChuaCoDuLieu
                      tieuDe="Chưa nạp hợp đồng nào vào hệ thống"
                      giaiThich={
                        <>
                          <p>
                            Bảng <code>ContractDetail</code> đang 0 dòng — hệ quả đúng của đợt
                            nạp lại dữ liệu ngày 22/08/2026, chỉ nạp nền dùng chung và dự án
                            095, không có bước nào nạp hợp đồng.
                          </p>
                          <p className="mt-1.5">
                            Hồ sơ hợp đồng thì đã có: kho scan của <b>095</b> giữ{' '}
                            <b>111 tệp</b> ở mục <code>01-HOP-DONG</code> (332&nbsp;MB), chưa
                            tệp nào chạy OCR nên chưa bóc được thành dòng hợp đồng.
                          </p>
                        </>
                      }
                      ghiChu={
                        <>
                          Dự án <b>090</b> chưa có tệp scan nào. Việc bóc hồ sơ thành dữ liệu
                          nằm ngoài màn hình này. Số tệp đo ngày 26/08/2026.
                        </>
                      }
                    />
                  </td>
                </tr>
              )}
              {hienThi.map((c) => {
                const key = `${c.contractNo}-${c.vendorName}-${c.contractType}`;
                const isExp = expandedKey === key;
                return (
                  <Fragment key={key}>
                    <tr
                      data-d={key}
                      onClick={() => setExpandedKey(isExp ? null : key)}
                      className="border-t border-slate-100 hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="px-1 py-1.5 text-center">
                        <span className="material-symbols-outlined text-[14px] text-slate-400">
                          {isExp ? 'expand_less' : 'expand_more'}
                        </span>
                      </td>
                      <td className="px-2 py-1.5">
                        <span
                          className={`px-1.5 py-0.5 text-[8px] font-black rounded ${
                            c.contractType === 'DOMESTIC'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-indigo-100 text-indigo-700'
                          }`}
                        >
                          {c.contractType === 'DOMESTIC' ? 'TN' : 'NK'}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 font-mono font-bold text-[#1B365D]">
                        {c.contractNo}
                      </td>
                      <td className="px-2 py-1.5 font-bold">{c.vendorName || '—'}</td>
                      <td className="px-2 py-1.5 text-center text-[11px]">
                        {fmtDate(c.contractDate)}
                      </td>
                      <td className="px-2 py-1.5 font-mono text-[11px]">
                        {c.projectCodes.join(', ')}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono">{c.itemCount}</td>
                      <td className="px-2 py-1.5 text-right font-mono">
                        {c.totalQty.toLocaleString('vi-VN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono">
                        {c.totalWeight.toLocaleString('vi-VN', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700">
                        {fmtMoney(c.totalNoVAT, c.currency || 'VND')}
                      </td>
                      <td className="px-2 py-1.5 text-center text-[11px]">
                        {c.arrivedDate ? fmtDate(c.arrivedDate) : '—'}
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        {c.inspectionCount > 0 ? (
                          <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-[8px] font-bold">
                            {c.inspectionCount}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                    {/* Expanded — line items + IMP details */}
                    {isExp && (
                      <tr className="bg-blue-50/30">
                        <td colSpan={12} className="p-4 border-t border-dashed border-blue-200">
                          {c.contractType === 'IMPORT' && (
                            <div className="mb-3 grid grid-cols-4 gap-3 text-[11px]">
                              <div>
                                <span className="text-slate-400">Quốc gia: </span>
                                <strong>{c.vendorCountry || '—'}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Cảng xuất: </span>
                                <strong>{c.exportPort || '—'}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Ngày mở L/C: </span>
                                <strong>{fmtDate(c.importLCDate)}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">CIF Hải Phòng: </span>
                                <strong>{fmtDate(c.cifDate)}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Ngày thanh toán: </span>
                                <strong>{fmtDate(c.paymentDate)}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Hải quan: </span>
                                <strong>{fmtDate(c.customsDate)}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Hàng về: </span>
                                <strong>{fmtDate(c.arrivedDate)}</strong>
                              </div>
                              <div>
                                <span className="text-slate-400">Mời QC: </span>
                                <strong>{fmtDate(c.qcInvitationDate)}</strong>
                              </div>
                            </div>
                          )}
                          <div className="text-[11px] font-black uppercase text-slate-500 mb-1">
                            Chi tiết line items ({c.lineItems.length})
                          </div>
                          <table className="w-full text-[11px]">
                            <thead>
                              <tr className="text-slate-500">
                                <th className="text-left py-1">Mã VT</th>
                                <th className="text-left py-1">Tên</th>
                                <th className="text-left py-1">Profile thực</th>
                                <th className="text-left py-1">Mác</th>
                                <th className="text-right py-1">SL</th>
                                <th className="text-right py-1">KL</th>
                                <th className="text-right py-1">Đơn giá</th>
                                <th className="text-right py-1">Tổng</th>
                                <th className="text-right py-1">SL giao</th>
                                <th className="text-right py-1">QC</th>
                              </tr>
                            </thead>
                            <tbody>
                              {c.lineItems.map((li) => (
                                <tr key={li.id} className="border-t border-slate-100">
                                  <td className="py-1 font-mono font-bold text-[#1B365D]">
                                    {li.itemCode || '—'}
                                  </td>
                                  <td className="py-1">{li.itemName || '—'}</td>
                                  <td className="py-1 font-mono text-[11px] text-slate-500">
                                    {li.actualProfile || '—'}
                                  </td>
                                  {/* Mác thép — máy chủ đã trả sẵn actualGrade, trước đây bảng bỏ không hiện. */}
                                  <td className="py-1 font-mono text-[11px] text-slate-500">
                                    {li.actualGrade || '—'}
                                  </td>
                                  <td className="py-1 text-right font-mono">
                                    {li.contractQty.toLocaleString('vi-VN')}
                                  </td>
                                  <td className="py-1 text-right font-mono">
                                    {li.contractWeight.toLocaleString('vi-VN', {
                                      maximumFractionDigits: 0,
                                    })}
                                  </td>
                                  <td className="py-1 text-right font-mono">
                                    {fmtMoney(li.unitPriceNoVAT, c.currency || 'VND')}
                                  </td>
                                  <td className="py-1 text-right font-mono font-bold text-emerald-700">
                                    {fmtMoney(li.totalNoVAT, c.currency || 'VND')}
                                  </td>
                                  <td className="py-1 text-right font-mono">
                                    {li.deliveredQty || '—'}
                                  </td>
                                  <td className="py-1 text-right">{li.inspectionCount || '—'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      
    </AppShell>
    </>
  );
}

// Next 16: useSearchParams() phải nằm trong ranh giới Suspense, nếu không thì
// bước dựng trang tĩnh của `next build` ném lỗi và dừng cả build.
export default function HopDongPage() {
  return (
    <Suspense fallback={<AppShell step="4" eyebrow="Quy trình mua sắm" title="Quản Lý Hợp Đồng" loading>{null}</AppShell>}>
      <HopDongNoiDung />
    </Suspense>
  );
}
