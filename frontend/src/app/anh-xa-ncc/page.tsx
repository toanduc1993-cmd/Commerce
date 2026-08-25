'use client';

/**
 * /anh-xa-ncc — Duyệt ánh xạ tên NCC trong tracker → mã NCC đã khoá
 *
 * Tên NCC trong tracker của anh Đức là chữ gõ tay: "hOÀNG HÀ" / "HOÀNG HÀ" /
 * "Hoàng Hà" là cùng một nhà cung cấp; lại có cột chào CHUNG của 2-3 NCC
 * ("NGỌC HIẾU/APEC"). Sổ mã NCC đã khoá — không cấp mã mới.
 *
 * Máy chỉ ĐỀ XUẤT. Anh Hưng bấm duyệt. Cột chào chung chọn được nhiều mã.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, EmptyState, StatCard } from '@/components/layout/AppShell';
import { useWorkspace } from '@/context/WorkspaceContext';
import { maNganDuAn } from '@/lib/duAnHienTai';
import {
  fetchAnhXaNcc,
  capNhatAnhXaNcc,
  duyetHangLoatAnhXaNcc,
  type AnhXaNccResponse,
  type DongAnhXaNcc,
  type SoNccItem,
} from '@/lib/api';

type Loc = 'TAT-CA' | 'CHO-DUYET' | 'DA-DUYET' | 'NGOAI-SO' | 'GHEP';

const NHAN_TRANG_THAI: Record<string, { chu: string; lop: string }> = {
  'CHO-DUYET': { chu: 'Chờ duyệt', lop: 'badge-warning' },
  'DA-DUYET': { chu: 'Đã duyệt', lop: 'badge-success' },
  'NGOAI-SO': { chu: 'Ngoài sổ', lop: 'badge-danger' },
};

function mauDiem(diem: number) {
  // Bốn dải điểm khớp tên. Màu lấy từ 5 kênh ngữ nghĩa, không tự chọn sắc độ.
  if (diem >= 96) return 'bg-[var(--color-success-soft)] text-[var(--color-success)]';
  if (diem >= 90) return 'bg-[var(--color-success-soft)]/60 text-[var(--color-success)]';
  if (diem >= 78) return 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]';
  return 'bg-[var(--color-surface-container-high)] text-[var(--color-muted)]';
}

export default function AnhXaNccPage() {
  // Dự án lấy từ bộ chọn ở thanh menu. Trước 24/08 ghi cứng '095' vì chỉ có
  // một dự án; nay có thêm 25-BRA-I-090 nên ghi cứng là mất một nửa dữ liệu.
  const { project } = useWorkspace();
  const duAn = maNganDuAn(project?.code);

  const [duLieu, setDuLieu] = useState<AnhXaNccResponse | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  // Lỗi của LƯỢT NẠP — tách hẳn khỏi `loi` (lỗi thao tác lưu/duyệt, hiện ở dải
  // trong thân trang). Gộp chung thì một lần lưu hỏng sẽ xoá trắng cả bảng.
  const [loiNap, setLoiNap] = useState<string | null>(null);
  const [loc, setLoc] = useState<Loc>('CHO-DUYET');
  const [timKiem, setTimKiem] = useState('');
  const [dangLuu, setDangLuu] = useState<string | null>(null);
  const [moChonTay, setMoChonTay] = useState<string | null>(null);
  const [timNcc, setTimNcc] = useState('');
  const [chonTam, setChonTam] = useState<string[]>([]);

  const nap = useCallback(async () => {
    setDangTai(true);
    setLoiNap(null);
    try {
      setDuLieu(await fetchAnhXaNcc(duAn));
      setLoi(null);
    } catch (e) {
      setLoiNap(
        e instanceof Error
          ? `${e.message} — /api/v1/anh-xa-ncc`
          : 'Máy chủ không phản hồi — /api/v1/anh-xa-ncc'
      );
    } finally {
      setDangTai(false);
    }
    // [duAn]: đổi dự án ở thanh menu thì phải nạp lại, không giữ số cũ.
  }, [duAn]);

  useEffect(() => {
    void nap();
  }, [nap]);

  async function luu(
    ten: string,
    vendorCodes: string[],
    trangThai: 'DA-DUYET' | 'NGOAI-SO' | 'CHO-DUYET'
  ) {
    setDangLuu(ten);
    try {
      await capNhatAnhXaNcc({ duAn, tenTrongSheet: ten, vendorCodes, trangThai });
      await nap();
      setMoChonTay(null);
      setChonTam([]);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Lưu không được');
    } finally {
      setDangLuu(null);
    }
  }

  async function duyetHangLoat() {
    setDangLuu('__hangloat__');
    try {
      const r = await duyetHangLoatAnhXaNcc(duAn, 92);
      await nap();
      setLoi(r.soDuyet === 0 ? 'Không còn dòng nào đủ chắc để duyệt hàng loạt' : null);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Duyệt hàng loạt không được');
    } finally {
      setDangLuu(null);
    }
  }

  const dongHienThi = useMemo(() => {
    if (!duLieu) return [];
    const q = timKiem.trim().toLowerCase();
    return duLieu.dong.filter((d) => {
      if (loc === 'GHEP' && d.loai !== 'GHEP') return false;
      if (loc !== 'TAT-CA' && loc !== 'GHEP' && d.trangThai !== loc) return false;
      if (q && !d.tenTrongSheet.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [duLieu, loc, timKiem]);

  const nccLoc = useMemo(() => {
    if (!duLieu) return [];
    const q = timNcc.trim().toLowerCase();
    const ds = duLieu.soNcc;
    if (!q) return ds.slice(0, 40);
    return ds
      .filter(
        (v) =>
          v.code.toLowerCase().includes(q) ||
          v.name.toLowerCase().includes(q) ||
          (v.shortName ?? '').toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [duLieu, timNcc]);

  const tenTheoMa = useMemo(() => {
    const m = new Map<string, SoNccItem>();
    duLieu?.soNcc.forEach((v) => m.set(v.code, v));
    return m;
  }, [duLieu]);

  const soDem: Record<Loc, number> = useMemo(() => {
    const d = duLieu?.dong ?? [];
    return {
      'TAT-CA': d.length,
      'CHO-DUYET': d.filter((x) => x.trangThai === 'CHO-DUYET').length,
      'DA-DUYET': d.filter((x) => x.trangThai === 'DA-DUYET').length,
      'NGOAI-SO': d.filter((x) => x.trangThai === 'NGOAI-SO').length,
      GHEP: d.filter((x) => x.loai === 'GHEP').length,
    };
  }, [duLieu]);

  // Nạp xong mà chip đang chọn không còn dòng nào, trong khi bảng vẫn có dữ liệu:
  // màn hình trông y như mất sạch dữ liệu. Lùi về chip "Tất cả" để thấy ngay
  // dự án này thực sự có gì. Chỉ chạy khi đã nạp xong, tránh nhảy chip giữa chừng.
  /* 26/08/2026 — chỉ tự lùi chip MỘT LẦN cho mỗi lượt nạp dữ liệu.
     Bản đầu để `loc` trong mảng phụ thuộc nên hiệu ứng chạy lại mỗi khi người dùng
     đổi chip: ai CỐ Ý bấm vào một chip đang đếm 0 sẽ bị kéo ngược về "Tất cả" ngay,
     không bao giờ xem được chip rỗng đó. Nay chỉ sửa khi dữ liệu mới về. */
  const daLuiChip = useRef<unknown>(null);
  useEffect(() => {
    if (dangTai) return;
    if (daLuiChip.current === soDem) return;
    daLuiChip.current = soDem;
    if (soDem[loc] === 0 && soDem['TAT-CA'] > 0) setLoc('TAT-CA');
    // `loc` cố ý KHÔNG nằm trong mảng phụ thuộc — xem chú thích trên.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dangTai, soDem]);

  const t = duLieu?.tong;
  const phanTram = t && t.dongGia ? Math.round((t.dongGiaDaDuyet / t.dongGia) * 100) : 0;

  return (
    <AppShell
      eyebrow="Dọn dữ liệu"
      title={`Ánh xạ nhà cung cấp — dự án ${duAn}`}
      subtitle={
        <>
          Tên nhà cung cấp trong tracker là chữ gõ tay nên có nhiều biến thể của cùng một người.
          Sổ mã đã khoá, không cấp mã mới. Máy chỉ đề xuất ứng viên — <strong>anh bấm duyệt</strong>.
          Cột chào chung của nhiều nhà cung cấp thì chọn nhiều mã.
        </>
      }
      // Đổi dự án ở thanh menu: giữ khung "đang tải" cho tới khi số của ĐÚNG dự án
      // mới về, đừng bày số của dự án cũ dưới tiêu đề dự án mới.
      loading={dangTai && duLieu?.duAn !== duAn}
      loadingText="Đang tải bảng ánh xạ…"
      error={!duLieu ? loiNap : null}
      onRetry={() => void nap()}
      actions={
        <button
          type="button"
          onClick={() => void duyetHangLoat()}
          disabled={dangLuu === '__hangloat__' || soDem['CHO-DUYET'] === 0}
          className="btn btn-success"
          title="Chỉ duyệt các dòng có đúng một ứng viên đạt từ 92 điểm và bỏ xa ứng viên sau"
        >
          <span className="material-symbols-outlined text-[16px]">bolt</span>
          Duyệt nhanh các dòng chắc chắn
        </button>
      }
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          {(['CHO-DUYET', 'DA-DUYET', 'NGOAI-SO', 'GHEP', 'TAT-CA'] as Loc[]).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={loc === k}
              onClick={() => setLoc(k)}
              className="chip"
            >
              {k === 'TAT-CA'
                ? 'Tất cả'
                : k === 'GHEP'
                  ? 'Cột chào chung'
                  : NHAN_TRANG_THAI[k].chu}{' '}
              <span className="opacity-60 tabular-nums">{soDem[k]}</span>
            </button>
          ))}

          <input
            value={timKiem}
            onChange={(e) => setTimKiem(e.target.value)}
            aria-label="Tìm tên nhà cung cấp trong tracker"
            placeholder="Tìm tên…"
            className="input ml-auto w-56"
          />
        </div>
      }
    >
      {t && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard label="Tên trong tracker" value={t.dong} hint={`${t.dongGia} dòng giá`} />
          <StatCard
            label="Đã duyệt"
            value={t.daDuyet}
            hint={`${t.dongGiaDaDuyet} dòng giá · ${phanTram}%`}
            tone="success"
          />
          <StatCard label="Chờ duyệt" value={t.choDuyet} hint="cần anh quyết" tone="warning" />
          <StatCard label="Ngoài sổ" value={t.ngoaiSo} hint="trả về DA cấp mã" tone="danger" />
        </div>
      )}

      {/* Dải này vẫn là dải thông báo THAO TÁC. Thêm `duLieu && loiNap` chỉ để
          không nuốt mất lỗi của lượt LÀM MỚI khi bảng cũ đang bày — lúc đó khung
          chung không hiện lỗi (đúng luật: có dữ liệu thì đừng xoá trắng trang). */}
      {(loi || (duLieu && loiNap)) && (
        <div className="note note-warning" role="alert">{loi ?? loiNap}</div>
      )}

      <div className="tbl-wrap max-h-[68vh]">
        <table className="tbl min-w-max">
          <thead>
            <tr>
              <th>Tên trong tracker</th>
              <th className="num">Đợt</th>
              <th className="num">Dòng giá</th>
              <th>Máy đề xuất — bấm để duyệt</th>
              <th>Đã chốt</th>
              <th>Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {dongHienThi.map((d) => (
              <Dong
                key={d.tenTrongSheet}
                d={d}
                tenTheoMa={tenTheoMa}
                dangLuu={dangLuu === d.tenTrongSheet}
                moChonTay={moChonTay === d.tenTrongSheet}
                onMoChonTay={() => {
                  setMoChonTay(moChonTay === d.tenTrongSheet ? null : d.tenTrongSheet);
                  setChonTam(d.vendorCodes);
                  setTimNcc('');
                }}
                onDuyet={(codes) => void luu(d.tenTrongSheet, codes, 'DA-DUYET')}
                onNgoaiSo={() => void luu(d.tenTrongSheet, [], 'NGOAI-SO')}
                onBoDuyet={() => void luu(d.tenTrongSheet, [], 'CHO-DUYET')}
              />
            ))}
            {dongHienThi.length === 0 && (
              <tr>
                <td colSpan={6} className="p-0">
                  <EmptyState
                    icon="filter_alt_off"
                    title="Không có dòng nào trong mục này"
                    hint="Đổi bộ lọc phía trên, hoặc xoá từ khoá tìm kiếm."
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {moChonTay && (
        <div className="card">
          <div className="card-head">
            <span className="card-title">Chọn tay cho “{moChonTay}”</span>
            <span className="card-note">{chonTam.length} mã đang chọn</span>
            <div className="card-actions">
              <button
                type="button"
                onClick={() => void luu(moChonTay, chonTam, 'DA-DUYET')}
                disabled={chonTam.length === 0}
                className="btn btn-success"
              >
                Duyệt {chonTam.length > 1 ? `${chonTam.length} mã` : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoChonTay(null);
                  setChonTam([]);
                }}
                className="btn btn-secondary"
              >
                Đóng
              </button>
            </div>
          </div>
          <div className="card-body flex flex-col gap-3">

          <input
            value={timNcc}
            onChange={(e) => setTimNcc(e.target.value)}
            aria-label="Tìm nhà cung cấp trong sổ mã"
            placeholder="Gõ mã hoặc tên nhà cung cấp…"
            className="input input-lg"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-72 overflow-auto">
            {nccLoc.map((v) => {
              const dangChon = chonTam.includes(v.code);
              return (
                <button
                  key={v.code}
                  type="button"
                  onClick={() =>
                    setChonTam(
                      dangChon ? chonTam.filter((c) => c !== v.code) : [...chonTam, v.code]
                    )
                  }
                  aria-pressed={dangChon}
                  className={`text-left px-3 py-2 rounded-[var(--radius-md)] border text-caption transition ${
                    dangChon
                      ? 'border-[var(--color-success)] bg-[var(--color-success-soft)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface-card)] hover:border-[var(--color-brand)]'
                  }`}
                >
                  <div className="mono font-semibold">{v.code}</div>
                  <div className="text-[var(--color-muted)] truncate">{v.name}</div>
                </button>
              );
            })}
            {nccLoc.length === 0 && (
              <div className="text-caption text-[var(--color-muted)] px-2 py-3">
                Không tìm thấy nhà cung cấp nào.
              </div>
            )}
          </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

function Dong({
  d,
  tenTheoMa,
  dangLuu,
  moChonTay,
  onMoChonTay,
  onDuyet,
  onNgoaiSo,
  onBoDuyet,
}: {
  d: DongAnhXaNcc;
  tenTheoMa: Map<string, SoNccItem>;
  dangLuu: boolean;
  moChonTay: boolean;
  onMoChonTay: () => void;
  onDuyet: (codes: string[]) => void;
  onNgoaiSo: () => void;
  onBoDuyet: () => void;
}) {
  const tt = NHAN_TRANG_THAI[d.trangThai];
  return (
    <tr
      className={`${moChonTay ? 'bg-[var(--color-info-soft)]' : ''} ${
        dangLuu ? 'opacity-50' : ''
      }`}
    >
      <td className="align-top">
        <div className="font-medium">{d.tenTrongSheet}</div>
        {d.loai === 'GHEP' && <span className="badge badge-info mt-0.5">cột chào chung</span>}
      </td>
      <td className="num align-top text-[var(--color-muted)]">{d.soDot}</td>
      <td className="num align-top font-medium">{d.soDongGia}</td>

      <td className="align-top">
        <div className="flex flex-wrap gap-1.5 items-center">
          {d.loai === 'GHEP' ? (
            <span className="text-[var(--color-muted)] italic">
              Nhiều nhà cung cấp chào chung — chọn tay từng mã
            </span>
          ) : d.ungVien.length === 0 ? (
            <span className="text-[var(--color-muted)] italic">Máy không tìm được ứng viên</span>
          ) : (
            d.ungVien.map((u) => (
              <button
                key={u.code}
                type="button"
                disabled={dangLuu}
                onClick={() => onDuyet([u.code])}
                title={`${u.name} — ${u.ly_do}`}
                className="chip hover:border-[var(--color-success)] hover:text-[var(--color-success)] disabled:opacity-40"
              >
                <span className={`px-1 rounded tabular-nums font-semibold ${mauDiem(u.diem)}`}>
                  {u.diem}
                </span>
                <span className="mono">{u.code}</span>
              </button>
            ))
          )}
          <button
            type="button"
            onClick={onMoChonTay}
            className="chip border-dashed"
          >
            <span className="material-symbols-outlined text-[14px]">edit</span>
            Chọn tay…
          </button>
        </div>
      </td>

      <td className="align-top">
        {d.vendorCodes.length === 0 ? (
          <span className="text-[var(--color-muted)]">—</span>
        ) : (
          <div className="flex flex-col gap-0.5">
            {d.vendorCodes.map((c) => (
              <div key={c}>
                <span className="mono font-semibold">{c}</span>
                <span className="text-[var(--color-muted)]">
                  {' '}· {tenTheoMa.get(c)?.name ?? '(không rõ)'}
                </span>
              </div>
            ))}
          </div>
        )}
      </td>

      <td className="align-top">
        <div className="flex flex-col gap-1.5 items-start">
          <span className={`badge ${tt.lop}`}>{tt.chu}</span>
          {d.nguoiDuyet && <span className="text-[var(--color-muted)]">{d.nguoiDuyet}</span>}
          <div className="flex gap-1">
            {d.trangThai === 'CHO-DUYET' && (
              <button
                type="button"
                onClick={onNgoaiSo}
                disabled={dangLuu}
                className="btn btn-sm btn-secondary hover:!border-[var(--color-danger)] hover:!text-[var(--color-danger)] hover:!bg-[var(--color-danger-soft)]"
                title="Không có trong sổ mã — trả về DA cấp mã"
              >
                Ngoài sổ
              </button>
            )}
            {d.trangThai !== 'CHO-DUYET' && (
              <button
                type="button"
                onClick={onBoDuyet}
                disabled={dangLuu}
                className="btn btn-sm btn-ghost"
              >
                Bỏ duyệt
              </button>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}
