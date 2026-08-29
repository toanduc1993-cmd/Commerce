'use client';

/**
 * /thanh-toan — Module 5: Kế Hoạch Thanh Toán
 *
 * UI giống sheet "Kế hoạch thanh toán" trong file Excel.
 * Group by tháng (Tháng 2, Tháng 3, ...).
 * Upload Excel để parse + import.
 */

import { Suspense, useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import {
  fetchPaymentSchedules,
  uploadPaymentSchedulesFile,
  updatePaymentScheduleStatus,
  type PaymentScheduleRow,
} from '@/lib/api';
import { useWorkspace } from '@/context/WorkspaceContext';
import { toast, Toaster } from 'react-hot-toast';
import { tomTatTheoTien } from '@/lib/format';
import { TableSearch, ColumnFilter, ActiveFilterChips } from '@/components/data-table';
import { useTableFilters } from '@/hooks/useTableFilters';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';

const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '—';
const fmtMoney = (v: number, currency = 'USD') => {
  if (!v) return '—';
  if (currency === 'USD') return `$${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (v >= 1e9) return `${(v / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`;
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 0 })} tr`;
  return v.toLocaleString('vi-VN');
};

/* 26/08/2026 — cột giá trị chứa cả USD lẫn VND, nên tiêu đề cột không được ghi
   cứng "(USD)". Mã tiền chuyển xuống in ngay trong ô, cạnh con số.
   Hàm này CHỈ dán mã tiền, không đụng tới cách hiện con số. */
const fmtMoneyCoMaTien = (v: number, currency = 'USD') => {
  const so = fmtMoney(v, currency);
  if (so === '—') return so;
  if (currency === 'USD') return so; // đã có dấu $ ở đầu
  if (currency === 'VND') return `${so} ₫`;
  return `${so} ${currency}`;
};

const STATUS_CFG: Record<string, { label: string; cls: string }> = {
  PLANNED: { label: 'Kế hoạch', cls: 'bg-blue-100 text-blue-700 border-blue-300' },
  DUE: { label: 'Sắp đến hạn', cls: 'bg-amber-100 text-amber-700 border-amber-300' },
  PAID: { label: 'Đã thanh toán', cls: 'bg-emerald-100 text-emerald-700 border-emerald-300' },
  OVERDUE: { label: 'Quá hạn', cls: 'bg-red-100 text-red-700 border-red-300' },
};

function ThanhToanNoiDung() {
  // 26/08/2026 — bộ soi hàng/cột/ô, xem hooks/useSoiBangLon.ts.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon();
  const router = useRouter();
  const [schedules, setSchedules] = useState<PaymentScheduleRow[]>([]);
  // Tham số ?contractNo= do màn Theo dõi mua hàng truyền sang (đợt 3, 15/08/2026)
  const searchParams = useSearchParams();
  const [loHopDong, setLoHopDong] = useState(searchParams.get('contractNo') ?? '');
  const [summary, setSummary] = useState<
    Array<{
      month: string;
      count: number;
      totalValue: number;
      theoTien?: Record<string, number>;
      nhieuLoaiTien?: boolean;
    }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [filterMonth, setFilterMonth] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  /* 26/08/2026 — nguồn dự án lấy từ WorkspaceContext, đúng cái thanh menu đang dùng. */
  const { project: duAnMenu, allProjects } = useWorkspace();
  const [filterProject, setFilterProject] = useState<string>('all');
  useEffect(() => {
    setFilterProject(duAnMenu?.code ?? 'all');
  }, [duAnMenu]);
  const [search, setSearch] = useState('');
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadProject, setUploadProject] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = async () => {
    setIsLoading(true);
    setLoi(null);
    try {
      const r = await fetchPaymentSchedules();
      setSchedules(r.data);
      setSummary(r.summary);
    } catch (err) {
      toast.error(`Lỗi: ${err instanceof Error ? err.message : 'unknown'}`);
      setLoi(
        `Máy chủ không phản hồi — /api/v1/payment-schedules (${
          err instanceof Error ? err.message : 'không rõ nguyên nhân'
        })`
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!localStorage.getItem('ibshi_authed')) {
      router.push('/login');
      return;
    }
    reload();
  }, [router]);

  // ─── Search + per-column filter ──────────────────────────────────────────
  const tableFilters = useTableFilters<PaymentScheduleRow>({
    searchFields: ['supplier', 'saleContract'],
    columns: {
      supplier: { type: 'text', label: 'NCC' },
      saleContract: { type: 'text', label: 'Hợp đồng bán' },
      projectCode: {
        type: 'select',
        label: 'Dự án',
        options: allProjects.map((p) => ({ value: p.code, label: p.code })),
      },
      paymentMonth: { type: 'text', label: 'Tháng TT' },
      status: {
        type: 'multiSelect',
        label: 'Trạng thái',
        options: [
          { value: 'PLANNED', label: 'Kế hoạch' },
          { value: 'DUE', label: 'Sắp đến hạn' },
          { value: 'PAID', label: 'Đã thanh toán' },
          { value: 'OVERDUE', label: 'Quá hạn' },
        ],
      },
      paymentMethod: { type: 'text', label: 'Phương thức' },
      value: { type: 'numberRange', label: 'Giá trị' },
      signDate: { type: 'dateRange', label: 'Ngày ký' },
      lcDeadline: { type: 'dateRange', label: 'Deadline L/C' },
    },
  });

  // Sync legacy pills
  useEffect(() => {
    tableFilters.setSearch(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);
  useEffect(() => {
    if (filterMonth === 'all') tableFilters.clearColumn('paymentMonth');
    else tableFilters.setColumnFilter('paymentMonth', { type: 'text', value: filterMonth });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterMonth]);
  useEffect(() => {
    if (filterStatus === 'all') tableFilters.clearColumn('status');
    else tableFilters.setColumnFilter('status', { type: 'multiSelect', values: [filterStatus] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStatus]);
  useEffect(() => {
    if (filterProject === 'all') tableFilters.clearColumn('projectCode');
    else tableFilters.setColumnFilter('projectCode', { type: 'select', value: filterProject });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterProject]);

  const filtered = tableFilters.apply(schedules);
  const hienThi = loHopDong
    ? filtered.filter((p) => ((p.contractDetail?.contractNo ?? p.saleContract) ?? '') === loHopDong)
    : filtered;

  // 26/08/2026 — đóng hộp thoại tải lên phải dọn luôn tệp và dự án đã chọn.
  // Vì sao: nếu chỉ tắt hộp thoại, lần mở sau vẫn thấy "✓ tên-tệp-cũ.xlsx" với nút
  // Upload đang sáng — bấm một cái là nạp đúng cái tệp người dùng vừa từ chối.
  const dongHopThoaiTaiLen = () => {
    setShowUpload(false);
    setUploadFile(null);
    setUploadProject('');
  };

  const handleUpload = async () => {
    if (!uploadFile) return;
    setIsUploading(true);
    const toastId = toast.loading(`Đang xử lý ${uploadFile.name}…`);
    try {
      const r = await uploadPaymentSchedulesFile(uploadFile, uploadProject || undefined);
      toast.dismiss(toastId);
      if (r.success) {
        toast.success(`✅ ${r.message}`, { duration: 5000 });
        setShowUpload(false);
        setUploadFile(null);
        await reload();
      } else {
        toast.error(`❌ ${r.error || 'Lỗi không xác định'}`);
      }
    } catch (err) {
      toast.dismiss(toastId);
      toast.error(`❌ ${err instanceof Error ? err.message : 'Lỗi mạng'}`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleMarkPaid = async (id: string) => {
    if (!confirm('Đánh dấu khoản này đã thanh toán?')) return;
    try {
      await updatePaymentScheduleStatus(id, {
        status: 'PAID',
        paidDate: new Date().toISOString(),
      });
      toast.success('✅ Đã đánh dấu thanh toán');
      reload();
    } catch (err) {
      toast.error(`Lỗi: ${err instanceof Error ? err.message : 'unknown'}`);
    }
  };

  /* 26/08/2026 — trước đây cộng thẳng value của MỌI dòng rồi dán nhãn "(USD)" và
     in bằng fmtMoney(_, 'USD'), trong khi dữ liệu có cả VND. Con số đó SAI.
     Nay cộng theo từng loại tiền; nhãn thẻ bỏ chữ (USD) ghi cứng. */
  /* 26/08/2026 — bốn thẻ số phía trên trước đây đếm trên ba tập khác nhau
     (schedules / filtered / summary của máy chủ), nên bốn con số không nói về
     cùng một tập dòng. Nay cả bốn đều đếm trên `hienThi` — đúng tập dòng đang
     bày trong bảng bên dưới và đúng con số TableSearch đang báo. */
  const tongTheoTien = tomTatTheoTien(
    hienThi.map((x) => ({ value: x.value, currency: x.currency })),
    fmtMoney // giữ cách hiện số của chính trang này
  );
  const paidCount = hienThi.filter((s) => s.status === 'PAID').length;
  const soThangCanTT = new Set(hienThi.map((s) => s.paymentMonth).filter(Boolean)).size;
  const soNccCanTT = new Set(hienThi.map((s) => s.supplier).filter(Boolean)).size;

  return (
    <AppShell
      step="6"
      eyebrow="Quy trình mua sắm"
      title="Kế Hoạch Thanh Toán"
      subtitle="Lịch thanh toán theo tháng · phương thức T/T, LC, DP · theo dõi hạn L/C."
      // Chỉ thế cả trang bằng màn lỗi khi CHƯA có dòng nào để bày; đang có bảng
      // mà lượt làm mới hỏng thì toast là đủ, không nuốt mất dữ liệu cũ.
      error={schedules.length === 0 ? loi : null}
      onRetry={reload}
      actions={
        <>
          <div className="w-72">
            <TableSearch
              value={search}
              onChange={setSearch}
              placeholder="Tìm NCC, hợp đồng bán…"
              resultCount={hienThi.length}
              totalCount={schedules.length}
            />
          </div>
          <button onClick={() => setShowUpload(true)} className="btn btn-success">
            <span className="material-symbols-outlined text-[16px]">upload</span>
            Tải lên
          </button>
        </>
      }
    >
      <Toaster position="top-right" />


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

        {/* Summary by month */}
        <div className="grid grid-cols-4 gap-4">
          {[
            {
              l: 'Số dòng thanh toán',
              v: hienThi.length,
              sub: `${paidCount} đã thanh toán · theo bộ lọc đang bật`,
              i: 'payments',
              c: '#1B365D',
            },
            {
              l: 'Tổng giá trị',
              v: tongTheoTien.chinh,
              sub: `${tongTheoTien.phu} · theo bộ lọc đang bật`,
              i: 'attach_money',
              c: '#198754',
            },
            {
              l: 'Tháng cần TT',
              v: soThangCanTT,
              sub: 'kỳ khác nhau · theo bộ lọc đang bật',
              i: 'calendar_month',
              c: '#0d6efd',
            },
            {
              l: 'NCC cần TT',
              v: soNccCanTT,
              sub: 'nhà cung cấp · theo bộ lọc đang bật',
              i: 'domain',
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

        {/* Month buckets summary */}
        {summary.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <h3 className="text-xs font-black text-[#1B365D] mb-2">Tổng quan theo tháng</h3>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => setFilterMonth('all')}
                className={`px-3 py-1.5 rounded-lg border transition-all ${
                  filterMonth === 'all'
                    ? 'bg-[#1B365D] text-white border-[#1B365D]'
                    : 'bg-slate-50 border-slate-200 hover:border-[#1B365D]'
                }`}
              >
                <div className="text-[11px] font-bold uppercase">Tất cả</div>
                <div className="text-sm font-black">{schedules.length} mục</div>
              </button>
              {summary.map((s) => (
                <button
                  key={s.month}
                  onClick={() => setFilterMonth(s.month)}
                  className={`px-3 py-1.5 rounded-lg border transition-all ${
                    filterMonth === s.month
                      ? 'bg-[#1B365D] text-white border-[#1B365D]'
                      : 'bg-slate-50 border-slate-200 hover:border-[#1B365D]'
                  }`}
                >
                  <div className="text-[11px] font-bold uppercase">{s.month}</div>
                  <div className="text-sm font-black">{s.count} mục</div>
                  <div className="text-[11px] opacity-70">
                    {s.theoTien
                      ? Object.entries(s.theoTien)
                          .sort((a, b) => b[1] - a[1])
                          .map(([loai, v]) => `${fmtMoney(v, loai)} ${loai}`)
                          .join(' · ')
                      : fmtMoney(s.totalValue, 'USD')}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Toolbar: Status pills + Project select + Per-column filters */}
        <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="label">Trạng thái</span>
            {['all', 'PLANNED', 'DUE', 'PAID', 'OVERDUE'].map((s) => (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`px-2 py-0.5 rounded text-[11px] font-bold border transition-all ${
                  filterStatus === s
                    ? 'bg-[var(--color-brand)] text-white border-[var(--color-brand)]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-[var(--color-brand)]'
                }`}
              >
                {s === 'all' ? 'Tất cả' : STATUS_CFG[s]?.label || s}
              </button>
            ))}
            <span className="label ml-3">Dự án</span>
            {/* 26/08/2026 — GỠ ô chọn dự án riêng. Hai mục thêm tay "DA 095" và "DA 090"
                cũng gỡ: chúng không phải mã dự án (mã thật là 25-VPI-I-095 / 25-BRA-I-090),
                chọn vào chỉ ra bảng rỗng. Nay chỉ còn bộ chọn ở thanh menu. */}
            {filterProject !== 'all' && (
              <span className="label text-slate-500">
                Dự án: <b className="font-mono text-slate-700">{filterProject}</b>
                <span className="ml-1 text-slate-400">(đổi ở thanh menu)</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 flex-wrap">
            <span className="label">Lọc cột:</span>
            {(
              ['supplier', 'saleContract', 'paymentMethod', 'value', 'signDate', 'lcDeadline'] as const
            ).map((col) => (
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
            ))}
          </div>

          {tableFilters.activeCount > 0 && <ActiveFilterChips filters={tableFilters} />}
        </div>

        {/* Table — y format Excel "Kế hoạch thanh toán" */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table
            ref={gtSoi}
            data-soi={maSoi}
            className={`w-full text-[11px] bang-ghim ${lopSoi}`}
          >
            <thead className="bg-[#1B365D] text-white">
              <tr>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">STT</th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Nhà cung cấp</th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">
                  Hợp đồng bán
                </th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Dự án</th>
                <th className="px-2 py-2 text-right text-[11px] font-black uppercase">
                  Giá trị
                </th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">Phương thức</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">Ngày ký</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">L/C</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">ETD</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">ETA</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">Chứng từ</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">KH TT</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">
                  Hạn L/C
                </th>
                <th className="px-2 py-2 text-left text-[11px] font-black uppercase">Ghi chú</th>
                <th className="px-2 py-2 text-center text-[11px] font-black uppercase">
                  Trạng thái
                </th>
                <th className="px-2 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={16} className="text-center py-8 text-slate-400">
                    <span className="material-symbols-outlined animate-spin">
                      progress_activity
                    </span>
                  </td>
                </tr>
              )}
              {/* 26/08/2026 — chép mẫu báo rỗng của /duyet. Câu cũ "Chưa có kế hoạch
                  thanh toán" trùng đúng chữ hiện ra khi máy chủ hỏng. */}
              {!isLoading && hienThi.length === 0 && (
                <tr>
                  <td colSpan={16} className="py-10 px-6 text-slate-500 text-xs">
                    <p className="font-semibold text-slate-700 text-body">
                      Chưa nạp kế hoạch thanh toán
                    </p>
                    <p className="mt-1.5 max-w-[68ch]">
                      Bảng <code>PaymentSchedule</code> đang trống. Kế hoạch thanh toán nạp vào
                      bằng tệp Excel — dùng nút <b>Tải lên</b> ở đầu trang. Kho scan cũng đang
                      giữ <b>76 tệp</b> ở mục <code>10-THANH-TOAN</code> (100&nbsp;MB) chưa bóc.
                    </p>
                  </td>
                </tr>
              )}
              {hienThi.map((s, idx) => {
                const status = STATUS_CFG[s.status] || STATUS_CFG['PLANNED'];
                return (
                  <tr
                    key={s.id}
                    data-d={s.id}
                    className={`border-t border-slate-100 hover:bg-slate-50 ${idx % 2 ? 'bg-slate-50/30' : ''}`}
                  >
                    <td className="px-2 py-1.5 text-center font-mono text-slate-400">{idx + 1}</td>
                    <td className="px-2 py-1.5 font-bold text-[#1B365D]">{s.supplier}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-slate-600">
                      {/* 26/08/2026 — bấm số hợp đồng bán là mở đúng hợp đồng. */}
                      {s.saleContract ? (
                        <Link
                          href={`/hop-dong?contractNo=${encodeURIComponent(s.saleContract)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:underline"
                        >
                          {s.saleContract}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[11px]">{s.projectCode || '—'}</td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-700">
                      {fmtMoneyCoMaTien(s.value, s.currency)}
                    </td>
                    <td className="px-2 py-1.5 text-center text-[11px]">
                      <span className="px-1.5 py-0.5 bg-slate-100 rounded font-bold">
                        {s.paymentMethod || '—'}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center text-[11px]">{fmtDate(s.signDate)}</td>
                    <td className="px-2 py-1.5 text-center text-[11px]">{fmtDate(s.lcDate)}</td>
                    <td className="px-2 py-1.5 text-center text-[11px]">{fmtDate(s.etd)}</td>
                    <td className="px-2 py-1.5 text-center text-[11px] font-bold">
                      {fmtDate(s.eta)}
                    </td>
                    <td className="px-2 py-1.5 text-center text-[11px]">
                      {fmtDate(s.documentDate)}
                    </td>
                    <td className="px-2 py-1.5 text-center text-[11px] font-bold text-[#0d6efd]">
                      {s.paymentMonth || '—'}
                    </td>
                    <td className="px-2 py-1.5 text-center text-[11px] text-red-600">
                      {fmtDate(s.lcDeadline)}
                    </td>
                    <td className="px-2 py-1.5 text-[11px] text-slate-500 max-w-[180px] truncate">
                      {s.notes || ''}
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${status.cls}`}
                      >
                        {status.label}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      {s.status !== 'PAID' && (
                        <button
                          onClick={() => handleMarkPaid(s.id)}
                          title="Đánh dấu đã thanh toán"
                          className="text-emerald-600 hover:text-emerald-800"
                        >
                          <span className="material-symbols-outlined text-[16px]">paid</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
            <div className="bg-[#1B365D] px-6 py-4 flex items-center justify-between">
              <div>
                <div className="text-white font-black text-sm">Tải lên kế hoạch thanh toán</div>
                <div className="text-blue-200 text-[11px]">
                  Excel có sheet &ldquo;Kế hoạch thanh toán&rdquo;
                </div>
              </div>
              <button
                onClick={dongHopThoaiTaiLen}
                aria-label="Đóng"
                className="text-white/60 hover:text-white"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <select
                value={uploadProject}
                onChange={(e) => setUploadProject(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded text-xs"
              >
                <option value="">— Tự động detect —</option>
                {/* Danh sách dự án THẬT từ máy chủ, không phải hằng số ghi cứng. */}
                {allProjects.map((p) => (
                  <option key={p.id} value={p.code}>
                    {p.code}
                  </option>
                ))}
              </select>
              <div
                onClick={() => fileRef.current?.click()}
                className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center cursor-pointer hover:border-[#1B365D]"
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setUploadFile(f);
                    e.target.value = '';
                  }}
                />
                {uploadFile ? (
                  <div className="text-emerald-600 text-xs font-bold">✓ {uploadFile.name}</div>
                ) : (
                  <div className="text-slate-400 text-xs">Click chọn file .xlsx</div>
                )}
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={dongHopThoaiTaiLen}
                  className="flex-1 px-4 py-2 text-xs font-bold border border-slate-200 rounded-lg"
                >
                  Hủy
                </button>
                <button
                  onClick={handleUpload}
                  disabled={!uploadFile || isUploading}
                  className="flex-1 px-4 py-2 text-xs font-bold rounded-lg text-white bg-[#1B365D] disabled:bg-slate-300"
                >
                  {isUploading ? 'Đang xử lý...' : 'Upload'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

// Next 16: useSearchParams() phải nằm trong ranh giới Suspense, nếu không thì
// bước dựng trang tĩnh của `next build` ném lỗi và dừng cả build.
export default function ThanhToanPage() {
  return (
    <Suspense fallback={<AppShell step="6" eyebrow="Quy trình mua sắm" title="Kế Hoạch Thanh Toán" loading>{null}</AppShell>}>
      <ThanhToanNoiDung />
    </Suspense>
  );
}
