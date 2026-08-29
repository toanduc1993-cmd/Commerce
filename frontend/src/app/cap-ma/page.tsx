'use client';

/**
 * /cap-ma — Duyệt đề xuất cấp mã vật tư cho item chưa có mã
 *
 * Mã vật tư là mã ĐÃ KHOÁ. Máy chỉ đề xuất theo đúng luật đầu sổ cấp mã DA
 * (<TIỀN TỐ>.<CỤM>.<SỐ>, dùng lại cụm có sẵn, số nối tiếp dải đang dùng);
 * anh Hưng bấm duyệt thì mới thành mã, và vào danh mục ở trạng thái DE-XUAT.
 *
 * Máy KHÔNG đẻ cụm mới và KHÔNG chọn giữa các cụm đang cạnh tranh — hai việc đó
 * là phân loại nghiệp vụ, phải người quyết.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell, EmptyState, StatCard } from '@/components/layout/AppShell';
import { useWorkspace } from '@/context/WorkspaceContext';
import { maNganDuAn } from '@/lib/duAnHienTai';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';
import {
  fetchCapMa,
  capNhatCapMa,
  duyetHangLoatCapMa,
  type CapMaResponse,
  type DongCapMa,
} from '@/lib/api';

type Loc = 'CHAC' | 'CUM-MO-HO' | 'CHUA-CO-QUY-UOC' | 'NHIEU-UNG-VIEN' | 'DA-DUYET' | 'TAT-CA';

const NHAN_CHAC: Record<string, { chu: string; lop: string; ta: string }> = {
  // Ba mức = ba dải TIN CẬY đã hiệu chuẩn bằng kiểm chéo 5 phần trên 5.087 cặp
  // (mô tả → mã) học từ chính sổ. Con số trong ngoặc là độ chính xác THỰC ĐO.
  CHAC: {
    chu: 'Tin cao',
    lop: 'badge-success',
    ta: 'Tin cậy ≥ 0,8 — đo thực tế đúng 90%. Luật kích thước thì đúng 100%. Duyệt hàng loạt được.',
  },
  'CUM-MO-HO': {
    chu: 'Tin vừa',
    lop: 'badge-warning',
    ta: 'Tin cậy 0,4–0,8 — đo thực tế đúng 37–61%. Có đề xuất nhưng anh nên liếc qua trước khi duyệt.',
  },
  'CHUA-CO-QUY-UOC': {
    chu: 'Tin thấp',
    lop: 'badge-danger',
    ta: 'Tin cậy < 0,4 — đo thực tế chỉ đúng 13%. Vẫn có đề xuất và các vật tư giống nhất, nhưng phải xem kỹ.',
  },
  'THIEU-CUM': {
    chu: 'Thiếu cụm',
    lop: 'badge-danger',
    ta: 'Suy được loại và kích thước nhưng cụm tương ứng chưa tồn tại.',
  },
  // 25/08/2026 — nhóm này trước KHÔNG hiện ở đâu cả. Bộ nối vân tay treo chúng ở
  // bảng da_noi_item_matcode, còn màn hình này đọc da_cap_ma_de_xuat, nên 105 dòng
  // rơi vào khoảng không: vừa trống mã ở /mua-hang, vừa không duyệt được ở đây.
  // Anh Hưng phát hiện qua cột "Mã kho/anh Huyến".
  'NHIEU-UNG-VIEN': {
    chu: 'Nhiều ứng viên',
    lop: 'badge-info',
    ta: 'Máy nối được theo CỠ nhưng sổ kho chưa ghi MÁC, nên nhiều mã cùng khớp. '
      + 'Cùng cỡ khác mác là hai vật tư khác nhau về mua sắm — máy không tự chọn, anh chọn một.',
  },
};

export default function CapMaPage() {
  // 26/08/2026 — bộ soi hàng/cột/ô, xem hooks/useSoiBangLon.ts.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon();
  // Dự án lấy từ bộ chọn ở thanh menu. Trước 24/08 ghi cứng '095' vì chỉ có
  // một dự án; nay có thêm 25-BRA-I-090 nên ghi cứng là mất một nửa dữ liệu.
  const { project } = useWorkspace();
  const duAn = maNganDuAn(project?.code);

  const [d, setD] = useState<CapMaResponse | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  /* 26/08/2026 — cờ sắc thái cho dải thông báo. Trước đây câu THÀNH CÔNG ('Đã duyệt 5 mã
     vào danh mục vật tư.') dùng chung state `loi` với câu LỖI, nên nó hiện trong khung
     cảnh báo vàng kèm role="alert" — trình đọc màn hình đọc lên như báo động. */
  const [laLoi, setLaLoi] = useState(true);
  // Tách riêng: `loi` là dải thông báo kết quả duyệt/lưu (trang vẫn còn dữ liệu);
  // `loiNap` chỉ do lượt NẠP hỏng, và chỉ nó mới được dựng khung lỗi cả trang.
  const [loiNap, setLoiNap] = useState<string | null>(null);
  const [loc, setLoc] = useState<Loc>('CHAC');
  const [phanMuc, setPhanMuc] = useState('');
  const [tim, setTim] = useState('');
  const [dangLuu, setDangLuu] = useState<string | null>(null);
  const [nhapTay, setNhapTay] = useState<Record<string, string>>({});

  const nap = useCallback(async () => {
    setDangTai(true);
    setLoiNap(null);
    try {
      setD(await fetchCapMa(duAn));
      setLoi(null);
    } catch (e) {
      setLoiNap(
        `${e instanceof Error ? e.message : 'Máy chủ không phản hồi'} — /api/v1/cap-ma?duAn=${duAn}`
      );
    } finally {
      setDangTai(false);
    }
    // [duAn]: đổi dự án ở thanh menu thì phải nạp lại, không giữ số cũ.
  }, [duAn]);

  useEffect(() => {
    void nap();
  }, [nap]);

  /* 26/08/2026 — thêm tham số `baoKhiXong`. Lưu xong trước đây im hoàn toàn
     (setLoi(null)), trong khi "Bỏ duyệt" không chỉ lùi dòng về hàng chờ: máy chủ còn
     GỠ mã vừa cấp khỏi bảng "MatCode". Người bấm không biết mã nào vừa rời danh mục.
     Dùng đúng dải thông báo sẵn có, không thêm hộp xác nhận — "Duyệt" ngay cạnh cũng
     không hỏi, bắt phép nghịch đảo phải qua hộp thoại là dạy người dùng rằng sửa sai
     đắt hơn làm sai, mà đây lại là màn duyệt chạy theo hàng, bấm liên tục. */
  async function luu(
    item: string,
    trangThai: DongCapMa['trangThai'],
    maChot?: string | null,
    baoKhiXong?: string
  ) {
    setDangLuu(item);
    try {
      await capNhatCapMa({ duAn, item, trangThai, maChot });
      await nap();
      setLaLoi(false);
      setLoi(baoKhiXong ?? null);
    } catch (e) {
      setLaLoi(true);
      setLoi(e instanceof Error ? e.message : 'Lưu không được');
    } finally {
      setDangLuu(null);
    }
  }

  async function duyetHet() {
    setDangLuu('__hangloat__');
    try {
      const r = await duyetHangLoatCapMa(duAn);
      await nap();
      /* 26/08/2026 — duyệt sạch cả nhóm thì trước đây setLoi(null): màn hình im bặt.
         Đây là nút TẠO MÃ THẬT trong danh mục cho hàng chục dòng một lượt, im lặng thì
         người bấm không biết đã chạy hay chưa chạy. Luôn báo số mã đã duyệt. */
      setLaLoi(false);
      setLoi(
        r.boQua.length
          ? `Đã duyệt ${r.soDuyet} mã · bỏ qua ${r.boQua.length} vì mã đã tồn tại`
          : `Đã duyệt ${r.soDuyet} mã vào danh mục vật tư.`
      );
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Duyệt hàng loạt không được');
    } finally {
      setDangLuu(null);
    }
  }

  const dsPhanMuc = useMemo(() => {
    const s = new Set<string>();
    d?.dong.forEach((x) => x.phanMuc && s.add(x.phanMuc));
    return [...s].sort();
  }, [d]);

  const hienThi = useMemo(() => {
    if (!d) return [];
    const q = tim.trim().toLowerCase();
    return d.dong.filter((x) => {
      if (loc === 'DA-DUYET') {
        if (x.trangThai !== 'DA-DUYET') return false;
      } else if (loc !== 'TAT-CA') {
        if (x.trangThai !== 'CHO-DUYET') return false;
        if (loc === 'CHUA-CO-QUY-UOC') {
          if (x.doChac !== 'CHUA-CO-QUY-UOC' && x.doChac !== 'THIEU-CUM') return false;
        } else if (x.doChac !== loc) return false;
      }
      if (phanMuc && x.phanMuc !== phanMuc) return false;
      if (q && !`${x.item} ${x.tenVatTu} ${x.profile ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [d, loc, phanMuc, tim]);

  const t = d?.tong;
  const soChac = t?.theoDoChac['CHAC'] ?? 0;
  const soMoHo = t?.theoDoChac['CUM-MO-HO'] ?? 0;
  const soChuaCo = (t?.theoDoChac['CHUA-CO-QUY-UOC'] ?? 0) + (t?.theoDoChac['THIEU-CUM'] ?? 0);
  const soUngVien = t?.theoDoChac['NHIEU-UNG-VIEN'] ?? 0;

  /* 26/08/2026 — chip mặc định là "Tin cao". Đợt cấp mã nào không có dòng tin cao
     thì trang mở ra trống trơn, trông như không có việc gì, trong khi cả đợt vẫn
     còn dòng chờ duyệt. Nạp xong mà chip đang chọn đếm 0 trong khi đợt còn dòng
     thì tự chuyển về "Tất cả". Chỉ chạy sau mỗi lượt NẠP — anh Hưng tự bấm sang
     chip rỗng thì vẫn được ở lại đó. */
  useEffect(() => {
    if (!t || t.dong === 0) return;
    const demTheoChip: Record<Loc, number> = {
      CHAC: soChac,
      'CUM-MO-HO': soMoHo,
      'CHUA-CO-QUY-UOC': soChuaCo,
      'NHIEU-UNG-VIEN': soUngVien,
      'DA-DUYET': t.daDuyet,
      'TAT-CA': t.dong,
    };
    if (demTheoChip[loc] === 0) setLoc('TAT-CA');
    // Chỉ theo [d]: đổi chip bằng tay không được kích hoạt lại nhánh này.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  /* 26/08/2026 — màn đang tải trước đây là `dangTai && !d`: đổi dự án ở thanh menu
     thì tiêu đề đã sang dự án mới mà số liệu bên dưới vẫn là của dự án cũ, bày ra
     như số thật. Nay so `d.duAn` với dự án đang chọn — lệch nhau thì che. */
  return (
    <AppShell
      eyebrow="Dọn danh mục"
      title={`Cấp mã vật tư — dự án ${duAn}`}
      subtitle={
        <>
          Mã vật tư là mã đã khoá. Máy học từ <strong>5.087 mô tả của các mã đã có</strong> để đề
          xuất cụm, rồi nối tiếp số theo dải đang dùng —{' '}
          <span className="mono">&lt;TIỀN TỐ&gt;.&lt;CỤM&gt;.&lt;SỐ&gt;</span>. Mỗi dòng kèm điểm
          tin cậy đã hiệu chuẩn. <strong>Anh bấm duyệt thì mới thành mã</strong>; mã duyệt xong vào
          danh mục ở trạng thái <span className="mono">DE-XUAT</span>, chờ nhập master.
        </>
      }
      loading={dangTai && d?.duAn !== duAn}
      loadingText="Đang tải đề xuất cấp mã…"
      /* 26/08/2026 — dùng CÙNG phép so với cổng tải ở dòng trên. Bản cũ `!d` khiến
         lượt nạp dự án B hỏng mà `d` còn giữ dữ liệu dự án A thì KHÔNG báo lỗi, và
         màn hình bày số của A dưới tiêu đề B. Cùng loại lỗi đã bắt ở /duyet. */
      error={d?.duAn !== duAn ? loiNap : null}
      onRetry={() => void nap()}
      actions={
        <button
          type="button"
          onClick={() => void duyetHet()}
          disabled={dangLuu === '__hangloat__' || soChac === 0}
          className="btn btn-success"
          title="Chỉ duyệt nhóm tin cậy ≥ 0,8 — đo thực tế đúng 90%, đã kiểm 0 va chạm"
        >
          <span className="material-symbols-outlined text-[16px]">done_all</span>
          Duyệt hết nhóm tin cao ({soChac})
        </button>
      }
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          {([
            ['CHAC', 'Tin cao — duyệt ngay', soChac],
            ['CUM-MO-HO', 'Tin vừa', soMoHo],
            ['CHUA-CO-QUY-UOC', 'Tin thấp', soChuaCo],
            ['NHIEU-UNG-VIEN', 'Nhiều ứng viên — anh chọn', soUngVien],
            ['DA-DUYET', 'Đã duyệt', t?.daDuyet ?? 0],
            ['TAT-CA', 'Tất cả', t?.dong ?? 0],
          ] as [Loc, string, number][]).map(([k, nhan, dem]) => (
            <button
              key={k}
              type="button"
              aria-pressed={loc === k}
              onClick={() => setLoc(k)}
              className="chip"
            >
              {nhan} <span className="opacity-60 tabular-nums">{dem}</span>
            </button>
          ))}

          <select
            value={phanMuc}
            onChange={(e) => setPhanMuc(e.target.value)}
            aria-label="Lọc theo phân mục"
            className="select"
          >
            <option value="">Mọi phân mục</option>
            {dsPhanMuc.map((pm) => (
              <option key={pm} value={pm}>
                {pm}
              </option>
            ))}
          </select>

          <input
            value={tim}
            onChange={(e) => setTim(e.target.value)}
            aria-label="Tìm item"
            placeholder="Tìm item, tên, quy cách…"
            className="input ml-auto w-60"
          />
        </div>
      }
    >
      {t && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* 26/08/2026 — nhãn cũ "Item chưa có mã" nói sai về con số: t.dong là TỔNG
              dòng của đợt cấp mã, gồm cả dòng đã duyệt. Con số giữ nguyên, đổi nhãn. */}
          <StatCard label="Item trong đợt cấp mã" value={t.dong} hint={`của dự án ${duAn}`} />
          <StatCard label="Tin cao — duyệt ngay" value={soChac} hint="đo thực tế đúng 90%" tone="success" />
          <StatCard
            label="Cần anh liếc qua"
            value={soMoHo + soChuaCo}
            hint={`${soMoHo} tin vừa · ${soChuaCo} tin thấp`}
            tone="warning"
          />
          <StatCard label="Đã duyệt" value={t.daDuyet} hint="đã vào danh mục" tone="brand" />
        </div>
      )}

      {/* Đang có bảng cũ mà lượt làm mới hỏng: không xoá bảng, chỉ báo dai ở đây. */}
      {d && loiNap && (
        <div className="note note-danger" role="alert">
          {loiNap}
          <button type="button" className="btn btn-secondary btn-sm ml-2" onClick={() => void nap()}>
            <span className="material-symbols-outlined text-[14px]">refresh</span>
            Thử lại
          </button>
        </div>
      )}

      {loi && (
        <div
          className={`note ${laLoi ? 'note-warning' : 'note-success'}`}
          role={laLoi ? 'alert' : 'status'}
        >
          {loi}
        </div>
      )}

      {loc !== 'TAT-CA' && loc !== 'DA-DUYET' && NHAN_CHAC[loc] && (
        <p className="text-caption text-[var(--color-muted)]">{NHAN_CHAC[loc].ta}</p>
      )}

      <div className="tbl-wrap">
            <table
              ref={gtSoi}
              data-soi={maSoi}
              className={`tbl min-w-max bang-ghim ${lopSoi}`}
            >
              <thead>
                <tr>
                  <th>Mục</th>
                  <th>Vật tư</th>
                  <th>Quy cách</th>
                  <th>Mã đề xuất</th>
                  <th>Căn cứ</th>
                  <th className="num">Duyệt</th>
                </tr>
              </thead>
              <tbody>
                {hienThi.map((x) => (
                  <Dong
                    key={x.item}
                    maDong={x.item}
                    x={x}
                    dangLuu={dangLuu === x.item}
                    nhapTay={nhapTay[x.item] ?? ''}
                    setNhapTay={(v) => setNhapTay({ ...nhapTay, [x.item]: v })}
                    onDuyet={(ma) => void luu(x.item, 'DA-DUYET', ma)}
                    onTuChoi={() => void luu(x.item, 'TU-CHOI')}
                    /* 26/08/2026 — nói rõ mã nào vừa bị gỡ. Câu để ngỏ vế "trừ khi đã
                       có nơi dùng tới" vì máy chủ chỉ gỡ mã do chính đợt cấp này sinh
                       ra và chưa nơi nào tham chiếu; nó không báo lại đã gỡ hay chưa. */
                    onBoDuyet={() => {
                      /* 26/08/2026 — nạp lại mã vừa gỡ vào ô nhập tay, để lời hứa
                         'Bấm "Duyệt" lại là cấp lại đúng mã đó' thành SỰ THẬT. Nút Duyệt
                         gửi `x.maDeXuat ?? nhapTay`; dòng KHÔNG có maDeXuat mà ô nhập
                         trống thì bấm Duyệt lại sẽ không cấp lại được mã cũ. */
                      if (x.maChot) setNhapTay({ ...nhapTay, [x.item]: x.maChot });
                      void luu(
                        x.item,
                        'CHO-DUYET',
                        null,
                        x.maChot
                          ? `Đã bỏ duyệt ${x.item} — mã ${x.maChot} được gỡ khỏi danh mục vật tư, trừ khi đã có nơi dùng tới. Bấm "Duyệt" lại là cấp lại đúng mã đó.`
                          : `Đã bỏ duyệt ${x.item}.`
                      );
                    }}
                  />
                ))}
                {hienThi.length === 0 && (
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
    </AppShell>
  );
}

function Dong({
  maDong,
  x,
  dangLuu,
  nhapTay,
  setNhapTay,
  onDuyet,
  onTuChoi,
  onBoDuyet,
}: {
  /** Khoá dòng cho bộ soi hàng/cột/ô — chỉ đặt ở dòng dữ liệu thật. */
  maDong: string;
  x: DongCapMa;
  dangLuu: boolean;
  nhapTay: string;
  setNhapTay: (v: string) => void;
  onDuyet: (ma: string) => void;
  onTuChoi: () => void;
  onBoDuyet: () => void;
}) {
  const chac = NHAN_CHAC[x.doChac];
  const daXong = x.trangThai !== 'CHO-DUYET';
  return (
    <tr
      data-d={maDong}
      className={`align-top ${
        x.trangThai === 'DA-DUYET'
          ? 'bg-[var(--color-success-soft)]/60'
          : x.trangThai === 'TU-CHOI'
            ? 'bg-[var(--color-surface-container-low)] text-[var(--color-muted)]'
            : ''
      } ${dangLuu ? 'opacity-50' : ''}`}
    >
      <td className="mono whitespace-nowrap">
        {x.item}
        {x.phanMuc && (
          <div className="mt-0.5">
            <span className="badge badge-brand">{x.phanMuc}</span>
          </div>
        )}
      </td>
      {/* 26/08/2026 — hai ô này cắt chữ bằng `truncate`: 25 tên vật tư và 89 quy cách
          dài hơn khung, đọc không ra. Thêm title để rê chuột xem đủ. */}
      <td className="max-w-[16rem]">
        <div className="truncate" title={x.tenVatTu}>
          {x.tenVatTu}
        </div>
        {x.grade && <div className="text-[var(--color-muted)]">{x.grade}</div>}
      </td>
      <td
        className="mono text-[var(--color-muted)] max-w-[18rem] truncate"
        title={x.profile ?? ''}
      >
        {x.profile}
      </td>

      <td>
        {x.maChot ? (
          <span className="mono text-body font-semibold text-[var(--color-success)]">{x.maChot}</span>
        ) : x.maDeXuat ? (
          <span className="mono text-body font-medium">{x.maDeXuat}</span>
        ) : (
          <div className="flex flex-col gap-1">
            {x.ungVien.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {x.ungVien.map((u) => (
                  <button
                    key={u.cum}
                    type="button"
                    onClick={() => setNhapTay(`${u.cum}.`)}
                    title={`${u.soMa} mã đang có · ví dụ ${u.vidu ?? '—'}`}
                    className="chip mono"
                  >
                    {u.cum} <span className="opacity-60">{u.soMa}</span>
                  </button>
                ))}
              </div>
            )}
            {!daXong && (
              <input
                value={nhapTay}
                onChange={(e) => setNhapTay(e.target.value.toUpperCase())}
                placeholder="VLC.P010.314"
                aria-label="Nhập mã bằng tay"
                className="input mono w-40" style={{ height: 'var(--control-sm)' }}
              />
            )}
          </div>
        )}
      </td>

      <td className="max-w-[20rem]">
        <span className={`badge ${chac.lop}`}>{chac.chu}</span>
        <div className="text-[var(--color-muted)] mt-0.5">{x.lyDo}</div>
        {x.nguoiDuyet && (
          <div className="text-[var(--color-muted)] mt-0.5">
            {x.trangThai === 'DA-DUYET' ? 'duyệt bởi' : 'từ chối bởi'} {x.nguoiDuyet}
          </div>
        )}
      </td>

      <td className="text-right whitespace-nowrap">
        {daXong ? (
          <button type="button" onClick={onBoDuyet} disabled={dangLuu} className="btn btn-ghost btn-sm">
            Bỏ duyệt
          </button>
        ) : (
          <div className="flex gap-1 justify-end">
            <button
              type="button"
              onClick={() => onDuyet(x.maDeXuat ?? nhapTay.trim())}
              disabled={dangLuu || !(x.maDeXuat || nhapTay.trim())}
              className="btn btn-success btn-sm"
            >
              <span className="material-symbols-outlined text-[14px]">check</span>
              Duyệt
            </button>
            <button
              type="button"
              onClick={onTuChoi}
              disabled={dangLuu}
              className="btn btn-secondary btn-sm"
              title="Không cấp mã cho item này"
            >
              Không cấp
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
