// ============================================================
// PAGE: /warehouse — Theo dõi hàng về kho + QC + Bàn giao SX
// Source: ContractDetail (arrivedDate, qcInvitationDate, handoverToProductDate)
//         + InspectionRecord (QC results)
// Không track real-time inventory — chỉ track milestones
// ============================================================

'use client';

import { Suspense, useEffect, useState, useCallback, Fragment } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import {
  fetchArrivals,
  fetchArrivalStats,
  updateArrival,
  addInspection,
  deleteInspectionRecord,
  type ArrivalRow,
  type ArrivalStats,
} from '@/lib/api';
import { toast, Toaster } from 'react-hot-toast';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';

const QC_CFG: Record<string, { label: string; cls: string; icon: string }> = {
  PENDING: {
    label: 'Chờ QC',
    cls: 'bg-amber-50 text-amber-700 border-amber-300',
    icon: 'hourglass_empty',
  },
  PASSED: {
    label: 'Đạt',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-300',
    icon: 'verified',
  },
  FAILED: {
    label: 'Không đạt',
    cls: 'bg-red-50 text-red-700 border-red-300',
    icon: 'cancel',
  },
  PARTIAL: {
    label: 'Đạt một phần',
    cls: 'bg-orange-50 text-orange-700 border-orange-300',
    icon: 'warning',
  },
};

const fmtNum = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString('vi-VN') : '—');
const fmtWeight = (kg: number) =>
  kg >= 1000 ? `${(kg / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}t` : `${fmtNum(kg)}kg`;

// Người dùng gõ tay ngày trong hộp prompt nên phải kiểm trước khi gọi API:
// đúng khuôn YYYY-MM-DD và phải là ngày có thật (loại 2026-02-31, 2026-13-01).
const laNgayHopLe = (s: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
};

// 26/08/2026 — inspForm là state DÙNG CHUNG cho mọi dòng vật tư, mà form chỉ
// hiện ở dòng đang mở. Trước đây chỉ lượt lưu thành công mới trả nó về mặc định,
// nên gõ dở biên bản ở lô A rồi mở form ở lô B là số liệu lô A còn nguyên trong ô —
// bấm "Lưu QC" là ghi nhầm số của lô A sang lô B. Gom giá trị mặc định vào một chỗ
// để mọi lối mở và đóng form đều xoá sạch được.
const mauQCTrong = () => ({
  reportNo: '',
  inspectionDate: new Date().toISOString().slice(0, 10),
  inspectedQty: '',
  inspectedWeight: '',
  acceptedQty: '',
  acceptedWeight: '',
  result: 'Pass',
  remarks: '',
});

function WarehouseNoiDung() {
  // 26/08/2026 — bộ soi hàng/cột/ô, xem hooks/useSoiBangLon.ts.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon({ bamChon: false });
  const router = useRouter();
  const [arrivals, setArrivals] = useState<ArrivalRow[]>([]);
  // Tham số ?contractNo= do màn Theo dõi mua hàng truyền sang (đợt 3, 15/08/2026)
  const searchParams = useSearchParams();
  const [loHopDong, setLoHopDong] = useState(searchParams.get('contractNo') ?? '');
  const [stats, setStats] = useState<ArrivalStats | null>(null);
  const [loading, setLoading] = useState(true);
  // Lỗi của lượt NẠP dữ liệu (load). Không gán từ catch của các thao tác ghi.
  const [loi, setLoi] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterQC, setFilterQC] = useState<string>('all');
  const [filterType, setFilterType] = useState<'all' | 'DOMESTIC' | 'IMPORT'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Inspection form
  const [showInspForm, setShowInspForm] = useState<string | null>(null);
  const [inspForm, setInspForm] = useState(mauQCTrong());
  // Đang gửi biên bản QC lên máy chủ — dùng để khoá nút "Lưu QC".
  const [dangLuuQC, setDangLuuQC] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoi(null);
    try {
      const [list, st] = await Promise.all([fetchArrivals(), fetchArrivalStats()]);
      setArrivals(list);
      setStats(st);
    } catch (err) {
      const m = err instanceof Error ? err.message : 'unknown';
      setLoi(`Máy chủ không phản hồi — /api/v1/arrivals (${m})`);
      toast.error(`Lỗi tải dữ liệu: ${m}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('ibshi_authed')) {
      router.push('/login');
      return;
    }
    load();
  }, [router, load]);

  const filtered = arrivals.filter((a) => {
    if (filterQC !== 'all' && a.qcStatus !== filterQC) return false;
    if (filterType !== 'all' && a.contractType !== filterType) return false;
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      (a.contractNo || '').toLowerCase().includes(q) ||
      (a.vendorName || '').toLowerCase().includes(q) ||
      (a.item.itemCode || '').toLowerCase().includes(q) ||
      (a.item.itemName || '').toLowerCase().includes(q)
    );
  });

  const hienThi = loHopDong
    ? filtered.filter((a) => (a.contractNo ?? '') === loHopDong)
    : filtered;

  // 26/08/2026 — bọc try/catch cho CẢ HAI nhánh. updateArrival NÉM khi máy chủ
  // không trả 2xx (apiRequest ở lib/api.ts throw), nó không bao giờ trả về
  // { success: false }; nhánh `else { toast.error(r.error) }` cũ vì thế là mã chết,
  // còn lượt hỏng thật (500, mất mạng, quá 8 giây) rơi thành unhandled rejection —
  // im lặng tuyệt đối. Bỏ luôn `if (r.success)` vì tới được dòng đó thì nó luôn true.
  const handleHandover = async (a: ArrivalRow) => {
    try {
      if (a.isHandedOver) {
        if (!confirm('Huỷ trạng thái bàn giao sản xuất?')) return;
        await updateArrival(a.id, { handoverToProductDate: null });
        toast.success('Đã huỷ bàn giao');
        load();
      } else {
        const today = new Date().toISOString().slice(0, 10);
        const date = prompt('Ngày bàn giao sản xuất (YYYY-MM-DD):', today);
        if (!date) return;
        if (!laNgayHopLe(date.trim())) {
          toast.error('Ngày không hợp lệ. Nhập đúng dạng YYYY-MM-DD, ví dụ 2026-08-24.');
          return;
        }
        await updateArrival(a.id, { handoverToProductDate: date.trim() });
        toast.success('Đã đánh dấu bàn giao SX');
        load();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật bàn giao sản xuất');
    }
  };

  const handleSetArrived = async (a: ArrivalRow) => {
    const today = new Date().toISOString().slice(0, 10);
    const date = prompt('Ngày hàng về kho (YYYY-MM-DD):', a.arrivedDate?.slice(0, 10) || today);
    if (!date) return;
    if (!laNgayHopLe(date.trim())) {
      toast.error('Ngày không hợp lệ. Nhập đúng dạng YYYY-MM-DD, ví dụ 2026-08-24.');
      return;
    }
    // 26/08/2026 — updateArrival NÉM khi máy chủ hỏng, không trả { success: false }.
    // Không bắt ở đây thì lượt hỏng im lặng hoàn toàn: hộp prompt đã đóng, ngày trên
    // bảng không đổi, người dùng tưởng mình gõ nhầm chỗ và gõ lại mãi.
    try {
      await updateArrival(a.id, { arrivedDate: date.trim() });
      toast.success('Đã cập nhật');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi cập nhật ngày hàng về');
    }
  };

  const submitInspection = async (cdId: string) => {
    // 26/08/2026 — chặn ghi biên bản rỗng: trước đây bấm "Lưu QC" ngay khi vừa mở
    // form vẫn tạo được một biên bản không số báo cáo, SL kiểm 0, kết quả Đạt.
    if (!inspForm.reportNo.trim()) {
      toast.error('Chưa nhập số báo cáo QC.');
      return;
    }
    if (!(Number(inspForm.inspectedQty) > 0)) {
      toast.error('Số lượng kiểm phải lớn hơn 0.');
      return;
    }
    // 26/08/2026 — đây là lượt POST TẠO MỚI bản ghi. Mạng chậm mà bấm hai lần là
    // hai biên bản QC cho cùng một lô hàng, không có cách nào gộp lại.
    if (dangLuuQC) return;
    setDangLuuQC(true);
    try {
      await addInspection(cdId, {
        reportNo: inspForm.reportNo.trim(),
        inspectionDate: inspForm.inspectionDate || null,
        inspectedQty: Number(inspForm.inspectedQty) || 0,
        inspectedWeight: Number(inspForm.inspectedWeight) || 0,
        acceptedQty: Number(inspForm.acceptedQty) || 0,
        acceptedWeight: Number(inspForm.acceptedWeight) || 0,
        result: inspForm.result,
        remarks: inspForm.remarks || null,
      });
      toast.success('Đã ghi nhận QC');
      setShowInspForm(null);
      setInspForm(mauQCTrong());
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lỗi ghi biên bản QC');
    } finally {
      setDangLuuQC(false);
    }
  };

  const removeInspection = async (id: string) => {
    if (!confirm('Xoá biên bản QC này?')) return;
    // 26/08/2026 — deleteInspectionRecord NÉM khi xoá hỏng (bản ghi đã bị người khác
    // xoá, mất mạng, máy chủ lỗi). Không bắt thì dòng biên bản vẫn nằm nguyên trên
    // bảng sau load() mà không một lời báo, người dùng bấm lại lần nữa rồi lần nữa.
    try {
      await deleteInspectionRecord(id);
      toast.success('Đã xoá');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không xoá được biên bản QC');
    }
  };

  return (
    <AppShell
      step="5"
      eyebrow="Quy trình mua sắm"
      title="Tồn Kho — Hàng Về & QC"
      subtitle="Theo mốc: hàng về → mời QC → kết quả → bàn giao sản xuất."
      // Chỉ treo màn lỗi khi không còn dữ liệu cũ để bày.
      error={arrivals.length === 0 ? loi : null}
      onRetry={load}
      actions={
        <input
          type="search"
          placeholder="Tìm HĐ, nhà cung cấp, mã vật tư…"
          aria-label="Tìm lô hàng"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input w-72"
        />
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

        {/* KPI cards */}
        <div className="grid grid-cols-5 gap-4">
          {[
            {
              label: 'Tổng hàng về',
              value: stats?.totalArrivals || 0,
              sub: `${fmtWeight(stats?.totalWeight || 0)}`,
              icon: 'local_shipping',
              color: '#1B365D',
            },
            {
              label: 'QC Đạt',
              value: stats?.passed || 0,
              sub: 'đã nghiệm thu đạt',
              icon: 'verified',
              color: '#198754',
            },
            {
              label: 'QC Không đạt',
              value: stats?.failed || 0,
              sub: 'cần xử lý',
              icon: 'cancel',
              color: '#dc3545',
            },
            {
              label: 'Chờ QC',
              value: stats?.pending || 0,
              sub: 'Chưa kiểm tra',
              icon: 'hourglass_empty',
              color: '#fd7e14',
            },
            {
              label: 'Bàn giao SX',
              value: stats?.handedOver || 0,
              sub: 'Đã chuyển sản xuất',
              icon: 'engineering',
              color: '#6610f2',
            },
          ].map((k) => (
            <div
              key={k.label}
              className="bg-white border-l-4 rounded-lg p-4 shadow-sm flex items-start gap-3"
              style={{ borderLeftColor: k.color }}
            >
              <span
                className="material-symbols-outlined text-[26px] shrink-0"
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

        {/* Filter tabs */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {(['all', 'PENDING', 'PASSED', 'FAILED', 'PARTIAL'] as const).map((s) => {
              const cfg = QC_CFG[s];
              const count =
                s === 'all' ? arrivals.length : arrivals.filter((a) => a.qcStatus === s).length;
              return (
                <button
                  key={s}
                  onClick={() => setFilterQC(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                    filterQC === s
                      ? 'bg-[#1B365D] text-white border-[#1B365D]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#1B365D]'
                  }`}
                >
                  {s === 'all' ? 'Tất cả' : cfg?.label || s}{' '}
                  <span className="opacity-60">({count})</span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-2">
            {(
              [
                { k: 'all', l: 'Cả hai' },
                { k: 'DOMESTIC', l: 'Trong nước' },
                { k: 'IMPORT', l: 'Nhập khẩu' },
              ] as const
            ).map((t) => (
              <button
                key={t.k}
                onClick={() => setFilterType(t.k)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                  filterType === t.k
                    ? 'bg-slate-700 text-white border-slate-700'
                    : 'bg-white text-slate-500 border-slate-200 hover:border-slate-700'
                }`}
              >
                {t.l}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table
            ref={gtSoi}
            data-soi={maSoi}
            data-soi-re=""
            className={`w-full text-[11px] border-collapse bang-ghim ${lopSoi}`}
          >
            <thead className="bg-[#1B365D] text-white">
              <tr>
                <th className="w-8 px-2 py-2"></th>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  HĐ / Nhà cung cấp
                </th>
                <th className="px-3 py-2 text-left text-[11px] font-black uppercase tracking-wider">
                  Vật tư
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Loại
                </th>
                <th className="px-3 py-2 text-right text-[11px] font-black uppercase tracking-wider">
                  SL / Trọng lượng
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Hàng về
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Mời QC
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  KQ QC
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider">
                  Bàn giao SX
                </th>
                <th className="px-3 py-2 text-center text-[11px] font-black uppercase tracking-wider w-20">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={10} className="text-center py-8 text-slate-400 text-xs">
                    <span className="material-symbols-outlined animate-spin text-[20px] align-middle mr-2">
                      progress_activity
                    </span>
                    Đang tải…
                  </td>
                </tr>
              )}
              {/* Không còn dòng spinner tự dựng ở đây: khi loading, AppShell đã thay
                  toàn bộ thân trang bằng màn "Đang tải dữ liệu…" nên nó không bao giờ hiện. */}
              {!loading && hienThi.length === 0 && (
                <tr>
                  <td colSpan={10} className="text-center py-12 text-slate-400 text-xs">
                    <span className="material-symbols-outlined text-[40px] block mx-auto opacity-30">
                      garage_home
                    </span>
                    Không có hàng nào về kho khớp bộ lọc
                  </td>
                </tr>
              )}
              {hienThi.map((a, idx) => {
                const status = QC_CFG[a.qcStatus] || QC_CFG.PENDING;
                const isExp = expandedId === a.id;
                return (
                  <Fragment key={a.id}>
                    <tr
                      data-d={a.id}
                      className={`border-t border-slate-100 hover:bg-slate-50 cursor-pointer ${idx % 2 ? 'bg-slate-50/30' : ''}`}
                      onClick={() => setExpandedId(isExp ? null : a.id)}
                    >
                      <td className="px-2 py-2 text-center text-slate-400">
                        <span className="material-symbols-outlined text-[14px]">
                          {isExp ? 'expand_less' : 'expand_more'}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-mono font-bold text-[#1B365D]">
                          {a.contractNo || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {a.vendorName || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-mono text-[11px] text-[#1B365D] font-bold">
                          {a.item.itemCode || '—'}
                        </div>
                        <div
                          className="text-[11px] text-slate-500 truncate max-w-[200px]"
                          title={a.item.itemName || ''}
                        >
                          {a.item.itemName || ''}
                        </div>
                        {/* Mác vật tư: ưu tiên mác trên yêu cầu, thiếu thì lấy mác thực nhận */}
                        {(a.item.grade || a.actualGrade) && (
                          <div className="text-[10px] text-slate-400 truncate max-w-[200px]">
                            Mác: {a.item.grade || a.actualGrade}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            a.contractType === 'IMPORT'
                              ? 'bg-indigo-50 text-indigo-700 border border-indigo-300'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                          }`}
                        >
                          {a.contractType === 'IMPORT' ? 'NK' : 'TN'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-[11px]">
                        <div className="font-semibold text-slate-700">{fmtNum(a.contractQty)}</div>
                        <div className="text-slate-400">{fmtWeight(a.contractWeight)}</div>
                      </td>
                      <td className="px-3 py-2 text-center text-[11px] text-slate-500">
                        {fmtDate(a.arrivedDate)}
                      </td>
                      <td className="px-3 py-2 text-center text-[11px] text-slate-500">
                        {fmtDate(a.qcInvitationDate)}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${status.cls}`}
                        >
                          <span className="material-symbols-outlined text-[11px]">
                            {status.icon}
                          </span>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center text-[11px]">
                        {a.isHandedOver ? (
                          <span className="text-emerald-700 font-bold">
                            {fmtDate(a.handoverToProductDate)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td
                        className="px-3 py-2 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleSetArrived(a)}
                            className="p-1 rounded hover:bg-blue-100 text-blue-600"
                            title="Đặt ngày hàng về"
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              event_available
                            </span>
                          </button>
                          <button
                            onClick={() => handleHandover(a)}
                            className={`p-1 rounded ${
                              a.isHandedOver
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'hover:bg-emerald-100 text-emerald-600'
                            }`}
                            // 26/08/2026 — tooltip cũ ghi "Đã bàn giao" là TRẠNG THÁI,
                            // không phải việc nút làm: bấm vào là XOÁ mốc bàn giao.
                            title={
                              a.isHandedOver
                                ? `Huỷ bàn giao SX (đã bàn giao ${fmtDate(a.handoverToProductDate)})`
                                : 'Bàn giao SX'
                            }
                          >
                            <span className="material-symbols-outlined text-[14px]">
                              engineering
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExp && (
                      <tr className="bg-blue-50/30 border-t border-dashed border-slate-200">
                        <td></td>
                        <td colSpan={9} className="px-4 py-3">
                          <div className="space-y-3">
                            {/* Project info */}
                            {a.project && (
                              <div className="text-[11px] text-slate-500">
                                <span className="font-bold">Dự án:</span>{' '}
                                <span className="text-[#1B365D] font-bold">
                                  {a.project.code}
                                </span>{' '}
                                — {a.project.name}
                                {a.prRef && (
                                  <span className="ml-3">
                                    <span className="font-bold">PR:</span> {a.prRef}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Inspections list */}
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <div className="text-[11px] font-black uppercase text-slate-500">
                                  Biên bản QC ({a.inspections.length})
                                </div>
                                <button
                                  // 26/08/2026 — xoá sạch form TRƯỚC khi mở. expandedId chỉ
                                  // giữ một dòng nên mở lô B là lô A tự thu lại, form biến mất
                                  // mà inspForm vẫn giữ số liệu lô A: không xoá ở đây thì form
                                  // lô B hiện lên đã điền sẵn số của lô A.
                                  onClick={() => {
                                    setInspForm(mauQCTrong());
                                    setShowInspForm(a.id);
                                  }}
                                  className="text-[11px] font-bold text-[#1B365D] hover:underline flex items-center gap-1"
                                >
                                  <span className="material-symbols-outlined text-[12px]">
                                    add_circle
                                  </span>
                                  Thêm QC
                                </button>
                              </div>
                              {a.inspections.length === 0 ? (
                                <div className="text-[11px] text-slate-400 italic">
                                  Chưa có biên bản QC
                                </div>
                              ) : (
                                <table className="w-full text-[11px] bg-white rounded">
                                  <thead className="bg-slate-100 text-slate-600">
                                    <tr>
                                      <th className="px-2 py-1 text-left font-black">Báo cáo</th>
                                      <th className="px-2 py-1 text-left font-black">Ngày</th>
                                      <th className="px-2 py-1 text-right font-black">SL kiểm</th>
                                      <th className="px-2 py-1 text-right font-black">SL đạt</th>
                                      <th className="px-2 py-1 text-center font-black">KQ</th>
                                      <th className="px-2 py-1 text-left font-black">Ghi chú</th>
                                      <th className="w-8"></th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {a.inspections.map((insp) => (
                                      <tr key={insp.id} className="border-t border-slate-100">
                                        <td className="px-2 py-1 font-mono text-[#1B365D]">
                                          {insp.reportNo || '—'}
                                        </td>
                                        <td className="px-2 py-1 text-slate-500">
                                          {fmtDate(insp.inspectionDate)}
                                        </td>
                                        <td className="px-2 py-1 text-right font-mono">
                                          {fmtNum(insp.inspectedQty)}
                                        </td>
                                        <td className="px-2 py-1 text-right font-mono text-emerald-700">
                                          {fmtNum(insp.acceptedQty)}
                                        </td>
                                        <td className="px-2 py-1 text-center font-bold">
                                          {insp.result || '—'}
                                        </td>
                                        <td className="px-2 py-1 text-slate-500 truncate max-w-[200px]">
                                          {insp.remarks || '—'}
                                        </td>
                                        <td className="px-2 py-1">
                                          <button
                                            onClick={() => removeInspection(insp.id)}
                                            className="text-red-500 hover:text-red-700"
                                          >
                                            <span className="material-symbols-outlined text-[12px]">
                                              close
                                            </span>
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              )}
                            </div>

                            {/* Add inspection inline form */}
                            {showInspForm === a.id && (
                              <div className="bg-white border border-blue-300 rounded p-3 space-y-2">
                                <div className="grid grid-cols-4 gap-2">
                                  <input
                                    type="text"
                                    placeholder="Số báo cáo"
                                    value={inspForm.reportNo}
                                    onChange={(e) =>
                                      setInspForm({ ...inspForm, reportNo: e.target.value })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px] focus:outline-none focus:border-[#1B365D]"
                                  />
                                  <input
                                    type="date"
                                    value={inspForm.inspectionDate}
                                    onChange={(e) =>
                                      setInspForm({
                                        ...inspForm,
                                        inspectionDate: e.target.value,
                                      })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  />
                                  <input
                                    type="number"
                                    placeholder="SL kiểm"
                                    value={inspForm.inspectedQty}
                                    onChange={(e) =>
                                      setInspForm({ ...inspForm, inspectedQty: e.target.value })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  />
                                  <input
                                    type="number"
                                    placeholder="SL đạt"
                                    value={inspForm.acceptedQty}
                                    onChange={(e) =>
                                      setInspForm({ ...inspForm, acceptedQty: e.target.value })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  />
                                  <input
                                    type="number"
                                    placeholder="TL kiểm (kg)"
                                    value={inspForm.inspectedWeight}
                                    onChange={(e) =>
                                      setInspForm({
                                        ...inspForm,
                                        inspectedWeight: e.target.value,
                                      })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  />
                                  <input
                                    type="number"
                                    placeholder="TL đạt (kg)"
                                    value={inspForm.acceptedWeight}
                                    onChange={(e) =>
                                      setInspForm({
                                        ...inspForm,
                                        acceptedWeight: e.target.value,
                                      })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  />
                                  <select
                                    value={inspForm.result}
                                    onChange={(e) =>
                                      setInspForm({ ...inspForm, result: e.target.value })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  >
                                    <option value="Pass">Đạt</option>
                                    <option value="Fail">Không đạt</option>
                                    <option value="Partial">Đạt một phần</option>
                                    <option value="Pending">Chờ QC</option>
                                  </select>
                                  <input
                                    type="text"
                                    placeholder="Ghi chú"
                                    value={inspForm.remarks}
                                    onChange={(e) =>
                                      setInspForm({ ...inspForm, remarks: e.target.value })
                                    }
                                    className="px-2 py-1 border border-slate-200 rounded text-[11px]"
                                  />
                                </div>
                                <div className="flex justify-end gap-2">
                                  <button
                                    // 26/08/2026 — đóng form thì phải trả inspForm về mặc định,
                                    // nếu không số liệu gõ dở còn lại cho lô kế tiếp.
                                    onClick={() => {
                                      setShowInspForm(null);
                                      setInspForm(mauQCTrong());
                                    }}
                                    className="px-3 py-1 border border-slate-200 rounded text-[11px] font-bold text-slate-600"
                                  >
                                    Huỷ
                                  </button>
                                  <button
                                    onClick={() => submitInspection(a.id)}
                                    disabled={dangLuuQC}
                                    className="px-3 py-1 bg-[#1B365D] text-white rounded text-[11px] font-bold disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {dangLuuQC ? 'Đang lưu…' : 'Lưu QC'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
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
  );
}

// Next 16: useSearchParams() phải nằm trong ranh giới Suspense, nếu không thì
// bước dựng trang tĩnh của `next build` ném lỗi và dừng cả build.
export default function WarehousePage() {
  return (
    <Suspense fallback={<AppShell step="5" eyebrow="Quy trình mua sắm" title="Tồn Kho — Hàng Về & QC" loading>{null}</AppShell>}>
      <WarehouseNoiDung />
    </Suspense>
  );
}
