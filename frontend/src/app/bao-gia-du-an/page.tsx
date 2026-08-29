'use client';

/**
 * /bao-gia-du-an — Báo giá nhà cung cấp theo dự án
 *
 * Mạch màn hình theo lệnh anh Hưng 23/08: "làm theo danh sách các báo giá đã up,
 * phần này là danh sách các báo giá đã có. Sau đó chuyển sang chọn NCC căn cứ vào báo giá."
 *   Thẻ 1 · DANH SÁCH BÁO GIÁ — các đợt chào giá đã có, đây là hồ sơ đầu vào.
 *   Thẻ 2 · CHỌN NHÀ CUNG CẤP — chốt từng item, căn cứ chính các báo giá ở thẻ 1.
 *
 * Vì sao không dùng Module 3 (/duyet): BidAnalysis/BidQuoteItem/BidQuoteVendor/BidQuoteOffer
 * đều 0 dòng sau đợt nạp lại 22/08. Giá thật nằm ở da_bao_gia_chi_tiet.
 *
 * "Rẻ nhất" chỉ tô TRONG CÙNG một đơn vị tiền + cơ sở tính, và bỏ dòng gắn cờ nghi vấn
 * nhãn đơn vị. So 0,667 với 15.000 rồi bảo cái nào rẻ hơn là vô nghĩa.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import { AppShell, EmptyState, StatCard } from '@/components/layout/AppShell';
import { useWorkspace } from '@/context/WorkspaceContext';
import { maNganDuAn } from '@/lib/duAnHienTai';
import { OMaVatTu } from '@/components/OMaVatTu';
import { useSoiBangLon } from '@/hooks/useSoiBangLon';
import {
  fetchBaoGiaDuAn,
  chonNccTheoBaoGia,
  chonNccHangLoat,
  type BaoGiaDuAnResponse,
  type BaoGiaItem,
  type BaoGiaDong,
  type DotBaoGia,
} from '@/lib/api';

type The = 'DANH-SACH' | 'CHON-NCC';
type LocItem = 'CHUA-CHON' | 'SO-SANH' | 'DA-CHON' | 'TAT-CA';

/** Nhãn trục vật liệu. Suy từ mác bằng lib_van_tay, không phải cột thứ hai người nhập. */
const NHAN_VAT_LIEU: Record<string, string> = {
  THEP: 'Thép cacbon',
  INOX: 'Inox',
  MAKEM: 'Mạ kẽm',
};
/** Giá trị riêng cho ô lọc "chưa ghi mác" — không trùng được với mác thật nào. */
const KHONG_MAC = '\u0000chua-ghi-mac';

function soVN(v: number | null | undefined, le = 0) {
  if (v === null || v === undefined) return '—';
  return v.toLocaleString('vi-VN', { minimumFractionDigits: le, maximumFractionDigits: le });
}
const donVi = (b: BaoGiaDong) => (b.coSo ? `${b.tienTe ?? '?'}/${b.coSo}` : (b.tienTe ?? '?'));

export default function BaoGiaDuAnPage() {
  // 26/08/2026 — bộ soi hàng/cột/ô. TẮT bấm-chọn: bấm dòng đợt là mở/đóng danh sách
  // item của đợt đó, bật cả hai thì một cú bấm mang hai nghĩa.
  const { ref: gtSoi, id: maSoi, lopBang: lopSoi } = useSoiBangLon({ bamChon: false });
  // Dự án lấy từ bộ chọn ở thanh menu. Trước 24/08 ghi cứng '095' vì chỉ có
  // một dự án; nay có thêm 25-BRA-I-090 nên ghi cứng là mất một nửa dữ liệu.
  const { project } = useWorkspace();
  const duAn = maNganDuAn(project?.code);

  const [d, setD] = useState<BaoGiaDuAnResponse | null>(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState<string | null>(null);
  const [the, setThe] = useState<The>('DANH-SACH');

  const [dotMo, setDotMo] = useState<string | null>(null);
  const [timDot, setTimDot] = useState('');

  const [locItem, setLocItem] = useState<LocItem>('CHUA-CHON');
  const [phanMuc, setPhanMuc] = useState('');
  const [timItem, setTimItem] = useState('');
  const [locTheoDot, setLocTheoDot] = useState('');
  const [moItem, setMoItem] = useState<Set<string>>(new Set());
  const [dangLuu, setDangLuu] = useState<string | null>(null);

  // ── Lọc theo MÁC và VẬT LIỆU (anh Hưng 25/08) ──────────────────────────────
  // Thép tấm SS400 và thép tấm SUS304 cùng cỡ là hai thứ khác nhà cung cấp, khác
  // giá. Không tách được theo mác thì chốt hàng loạt sẽ gộp nhầm.
  const [locMac, setLocMac] = useState<Set<string>>(new Set());
  const [locVatLieu, setLocVatLieu] = useState<Set<string>>(new Set());
  const [daTick, setDaTick] = useState<Set<string>>(new Set());
  const [dangChotLoat, setDangChotLoat] = useState(false);
  const [ketQuaLoat, setKetQuaLoat] = useState<string | null>(null);

  const nap = useCallback(async () => {
    setDangTai(true);
    setLoi(null);
    try {
      setD(await fetchBaoGiaDuAn(duAn));
      setLoi(null);
    } catch (e) {
      setLoi(
        `Máy chủ không phản hồi — /api/v1/bao-gia-du-an (${
          e instanceof Error ? e.message : 'không rõ nguyên nhân'
        })`
      );
    } finally {
      setDangTai(false);
    }
    // [duAn]: đổi dự án ở thanh menu thì phải nạp lại, không giữ số cũ.
  }, [duAn]);

  useEffect(() => {
    void nap();
  }, [nap]);

  async function chon(item: string, dot: string, o: string) {
    setDangLuu(item);
    try {
      await chonNccTheoBaoGia({ duAn, item, dot, o });
      await nap();
      // 26/08/2026 — nói ra kết quả. Trước đây bấm xong không có một chữ nào; riêng
      // lượt bỏ chốt thì dấu hiệu duy nhất là dòng "Chốt bởi …" lặng lẽ biến mất.
      toast.success(o ? `Đã chốt nhà cung cấp cho ${item}` : `Đã bỏ chốt ${item}`);
    } catch (e) {
      // 26/08/2026 — trước đây chỉ setLoi, mà dải lỗi nằm tận đầu trang. Thẻ item đang
      // thao tác có thể ở dòng thứ 200 của danh sách nên người dùng không thấy gì, nút
      // chỉ sáng lại như chưa từng bấm. Báo bằng toast để nổi ngay tại chỗ vừa bấm và
      // tự tắt; `loi` nay chỉ còn mang lỗi của lượt NẠP.
      toast.error(e instanceof Error ? e.message : 'Không lưu được lựa chọn');
    } finally {
      setDangLuu(null);
    }
  }

  const dsPhanMuc = useMemo(() => {
    const s = new Set<string>();
    d?.item.forEach((i) => i.phanMuc && s.add(i.phanMuc));
    return [...s].sort();
  }, [d]);

  /** Các bộ lọc KHÁC bộ lọc mác/vật liệu — nền để đếm số trên từng thẻ lọc.
   *
   *  Đếm trên toàn bộ 382 item thì chip ghi "SUZ304 9" mà danh sách chỉ ra 4,
   *  vì bộ lọc trạng thái "Còn phải chọn" đang thu hẹp sẵn. Số không khớp cái
   *  người ta nhìn thấy là số gây mất tin. Đếm theo kiểu phân diện: mỗi trục lọc
   *  đếm trên tập đã áp MỌI trục khác, TRỪ chính nó. */
  const nenLoc = useMemo(() => {
    if (!d) return [];
    const q = timItem.trim().toLowerCase();
    return d.item.filter((i) => {
      if (locItem === 'CHUA-CHON' && (i.daChon || i.soNcc < 2)) return false;
      if (locItem === 'SO-SANH' && i.soNcc < 2) return false;
      if (locItem === 'DA-CHON' && !i.daChon) return false;
      if (phanMuc && i.phanMuc !== phanMuc) return false;
      if (locTheoDot && !i.baoGia.some((b) => b.dot === locTheoDot)) return false;
      if (q && !`${i.item} ${i.ten ?? ''} ${i.profile ?? ''} ${i.grade ?? ''}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [d, locItem, phanMuc, locTheoDot, timItem]);

  // Mác GIỮ NGUYÊN VĂN, không gom: sổ viết A312-TP304 · JIS.G4304_SUS304 ·
  // SUS304 cho cùng một thứ, gom lại là mất đường tra ngược về dòng PR gốc.
  // Muốn lọc thô thì dùng trục vật liệu bên trên.
  const dsMac = useMemo(() => {
    const m = new Map<string, number>();
    nenLoc
      .filter((i) => !locVatLieu.size || (i.vatLieu && locVatLieu.has(i.vatLieu)))
      .forEach((i) => {
        const k = i.grade?.trim() ? i.grade.trim() : KHONG_MAC;
        m.set(k, (m.get(k) ?? 0) + 1);
      });
    // Mác đang được chọn phải LUÔN hiện, kể cả khi trục khác lọc nó về 0 —
    // không thì người dùng không còn nút nào để bỏ chọn nó.
    locMac.forEach((k) => { if (!m.has(k)) m.set(k, 0); });
    return [...m.entries()].sort((a, b) =>
      a[0] === KHONG_MAC ? 1 : b[0] === KHONG_MAC ? -1 : b[1] - a[1] || a[0].localeCompare(b[0])
    );
  }, [nenLoc, locVatLieu, locMac]);

  const dsVatLieu = useMemo(() => {
    const m = new Map<string, number>();
    nenLoc
      .filter((i) => !locMac.size || locMac.has(i.grade?.trim() ? i.grade.trim() : KHONG_MAC))
      .forEach((i) => i.vatLieu && m.set(i.vatLieu, (m.get(i.vatLieu) ?? 0) + 1));
    locVatLieu.forEach((k) => { if (!m.has(k)) m.set(k, 0); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [nenLoc, locMac, locVatLieu]);

  const dotHienThi = useMemo(() => {
    if (!d) return [];
    const q = timDot.trim().toLowerCase();
    if (!q) return d.dot;
    return d.dot.filter(
      (x) => x.dot.toLowerCase().includes(q) || x.ncc.some((n) => n.toLowerCase().includes(q))
    );
  }, [d, timDot]);

  // Danh sách hiện = nền lọc + hai trục mác/vật liệu. Không chép lại điều kiện
  // ở hai nơi, kẻo sửa một chỗ quên chỗ kia rồi số trên chip lệch số dưới bảng.
  const itemHienThi = useMemo(
    () =>
      nenLoc.filter((i) => {
        if (locMac.size && !locMac.has(i.grade?.trim() ? i.grade.trim() : KHONG_MAC)) return false;
        if (locVatLieu.size && !(i.vatLieu && locVatLieu.has(i.vatLieu))) return false;
        return true;
      }),
    [nenLoc, locMac, locVatLieu]
  );

  // ── Chốt hàng loạt ─────────────────────────────────────────────────────────
  // Chỉ tick được item ĐANG HIỆN. Đổi bộ lọc là bỏ tick những item vừa biến mất,
  // để không bao giờ chốt trúng dòng người dùng không nhìn thấy.
  useEffect(() => {
    const hien = new Set(itemHienThi.map((i) => i.item));
    setDaTick((truoc) => {
      const sau = new Set([...truoc].filter((x) => hien.has(x)));
      return sau.size === truoc.size ? truoc : sau;
    });
  }, [itemHienThi]);

  /** Item chốt hàng loạt được: đang hiện, chưa chốt, có ĐÚNG MỘT dòng rẻ nhất.
   *
   *  Dùng cờ reNhat của máy chủ, KHÔNG tự tính lại: máy chủ đã so trong CÙNG một
   *  loại tiền và CÙNG cơ sở tính, và đã bỏ dòng gắn cờ nghi vấn đơn vị. Tự tính
   *  min trên donGiaVnd ở đây là so 0,667 USD/kg với 15.000 đ/kg — vô nghĩa.
   *  Hai NCC cùng rẻ nhất thì KHÔNG tự chốt, để người quyết. */
  const chotDuoc = useMemo(
    () =>
      itemHienThi
        .filter((i) => !i.daChon)
        .map((i) => {
          const re = i.baoGia.filter((b) => b.reNhat && !b.nghiVan && !b.chuaCoGia);
          return re.length === 1 ? { i, b: re[0] } : null;
        })
        .filter(Boolean) as { i: BaoGiaItem; b: BaoGiaDong }[],
    [itemHienThi]
  );
  const chotDuocMap = useMemo(
    () => new Map(chotDuoc.map((x) => [x.i.item, x.b])),
    [chotDuoc]
  );

  async function chotLoat() {
    const gui = [...daTick]
      .map((it) => ({ it, b: chotDuocMap.get(it) }))
      .filter((x) => x.b)
      .map((x) => ({ item: x.it, dot: (x.b as BaoGiaDong).dot, o: (x.b as BaoGiaDong).o }));
    if (!gui.length) return;
    setDangChotLoat(true);
    setKetQuaLoat(null);
    try {
      const r = await chonNccHangLoat(duAn, gui);
      setKetQuaLoat(
        `Chốt ${r.soChot}/${gui.length} item` +
          (r.soBoQua ? ` · bỏ qua ${r.soBoQua}: ${r.boQua.slice(0, 3).map((x) => `${x.item} (${x.vi})`).join(' · ')}` : '')
      );
      setDaTick(new Set());
      await nap();
    } catch (e) {
      setKetQuaLoat(e instanceof Error ? e.message : 'Không chốt được');
    } finally {
      setDangChotLoat(false);
    }
  }

  const itemTheoDot = useCallback(
    (dot: string) => (d?.item ?? []).filter((i) => i.baoGia.some((b) => b.dot === dot)),
    [d]
  );

  return (
    <AppShell
      step="2b"
      eyebrow="Quy trình mua sắm"
      title={`Báo giá nhà cung cấp — dự án ${duAn}`}
      subtitle={
        <>
          Bóc từ tracker phòng Thương mại · {d?.tong.soDot} đợt chào giá. Thứ hạng là do phòng TM
          tự chấm — giữ nguyên để đối chứng, máy không sửa.
          {/* Bộ chọn ở thanh menu ghi "Tất cả dự án" nhưng tiêu đề vẫn ghi một mã dự án —
              nói thẳng ra là đang xem mã mặc định, đừng để trang tự cãi nhau với bộ chọn. */}
          {!project && (
            <span className="ml-1 text-caption text-[var(--color-warning)]">
              · Chưa chọn dự án, đang xem {duAn}
            </span>
          )}
        </>
      }
      loading={dangTai && !d}
      loadingText="Đang tải báo giá…"
      // 26/08/2026 — `loi` NAY chỉ mang lỗi của lượt nạp (hàm nap); lỗi chốt hoặc bỏ
      // chốt NCC đã chuyển hẳn sang toast. Vẫn giữ điều kiện !d vì nguyên tắc chung:
      // đang có bảng để bày thì không được treo màn lỗi đè lên.
      error={!d ? loi : null}
      onRetry={nap}
      toolbar={
        <div className="flex items-center gap-1" role="tablist">
          {([
            ['DANH-SACH', '1 · Danh sách báo giá', `${d?.tong.soDot ?? 0} đợt`],
            ['CHON-NCC', '2 · Chọn nhà cung cấp', `${d?.tong.daChonSoSanh ?? 0}/${d?.tong.soItemSoSanh ?? 0} item`],
          ] as [The, string, string][]).map(([k, nhan, phu]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={the === k}
              onClick={() => setThe(k)}
              className={`px-4 h-[var(--control-md)] text-body font-semibold border-b-2 -mb-2.5 transition ${
                the === k
                  ? 'border-[var(--color-brand)] text-[var(--color-brand)]'
                  : 'border-transparent text-[var(--color-muted)] hover:text-[var(--color-brand)]'
              }`}
            >
              {nhan} <span className="text-caption font-normal opacity-70">({phu})</span>
            </button>
          ))}
        </div>
      }
    >
      {d && <DaiBuoc buoc={d.buoc} />}

      {loi && <div className="note note-danger" role="alert">{loi}</div>}

          {/* ══ THẺ 1 · DANH SÁCH BÁO GIÁ ═════════════════════════════════ */}
          {the === 'DANH-SACH' && d && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <StatCard label="Đợt chào giá" value={soVN(d.tong.soDot)} hint="đã có báo giá" />
                <StatCard label="Dòng giá" value={soVN(d.tong.dongGia)} hint={`${d.tong.soItem} item`} />
                <StatCard label="Có xếp hạng TM" value={soVN(d.tong.coXepHang)} hint="phòng TM tự chấm" />
                <StatCard
                  label="Cần soát"
                  value={soVN(d.tong.nghiVan + d.tong.ngoaiSo)}
                  hint={`${d.tong.nghiVan} nghi nhãn · ${d.tong.ngoaiSo} NCC ngoài sổ`}
                  tone="warning"
                />
              </div>

              <input
                value={timDot}
                onChange={(e) => setTimDot(e.target.value)}
                aria-label="Tìm đợt báo giá"
                placeholder="Tìm tên đợt hoặc nhà cung cấp…"
                className="input self-start w-80"
              />

              <div className="tbl-wrap">
                <table
                  ref={gtSoi}
                  data-soi={maSoi}
                  data-soi-re=""
                  className={`tbl min-w-max bang-ghim ${lopSoi}`}
                >
                  <thead>
                    <tr>
                      <th>Đợt báo giá</th>
                      <th>Nhà cung cấp chào</th>
                      <th className="num">Mục</th>
                      <th className="num">Dòng giá</th>
                      <th>Tiền</th>
                      <th className="num">Đã chốt NCC</th>
                      <th>Cờ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dotHienThi.map((x) => (
                      <DongDot
                        key={x.dot}
                        maDong={x.dot}
                        x={x}
                        mo={dotMo === x.dot}
                        onBat={() => setDotMo(dotMo === x.dot ? null : x.dot)}
                        items={dotMo === x.dot ? itemTheoDot(x.dot) : []}
                        onSangChon={() => {
                          setLocTheoDot(x.dot);
                          setLocItem('SO-SANH');
                          setThe('CHON-NCC');
                        }}
                      />
                    ))}
                    {dotHienThi.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-0">
                          <EmptyState
                            icon="search_off"
                            title="Không có đợt nào khớp"
                            hint="Xoá từ khoá tìm kiếm để xem lại toàn bộ đợt chào giá."
                          />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ══ THẺ 2 · CHỌN NHÀ CUNG CẤP ═════════════════════════════════ */}
          {the === 'CHON-NCC' && d && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {/* 27/08/2026 — hai ô này từng đặt daChon (MỌI lượt chọn) cạnh
                    soItemSoSanh (chỉ item có từ 2 hãng). Tử số không nằm trong mẫu số
                    nên "còn phải chọn" tính ra thiếu: 095 hiện 92 trong khi thật ra
                    còn 137. Nay dùng daChonSoSanh, và tách riêng item một hãng chào. */}
                <StatCard
                  label="Đã chốt"
                  value={soVN(d.tong.daChonSoSanh)}
                  hint={
                    d.tong.daChonMotHang
                      ? `trên ${d.tong.soItemSoSanh} item so sánh được · thêm ${d.tong.daChonMotHang} item chỉ một hãng chào`
                      : `trên ${d.tong.soItemSoSanh} item so sánh được`
                  }
                  tone="success"
                />
                <StatCard
                  label="Còn phải chọn"
                  value={soVN(d.tong.soItemSoSanh - d.tong.daChonSoSanh)}
                  hint="item có từ 2 NCC"
                  tone="warning"
                />
                <StatCard
                  label="Item có giá"
                  value={soVN(d.tong.soItem)}
                  hint={`trên ${soVN(d.tong.soDongPr)} dòng PR`}
                />
                <StatCard label="Dòng giá" value={soVN(d.tong.dongGia)} hint={`${d.tong.soDot} đợt`} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {([
                  ['CHUA-CHON', 'Còn phải chọn', d.tong.soItemSoSanh - d.tong.daChonSoSanh],
                  ['SO-SANH', 'Có từ 2 NCC', d.tong.soItemSoSanh],
                  ['DA-CHON', 'Đã chốt', d.tong.daChon],
                  ['TAT-CA', 'Tất cả item có giá', d.tong.soItem],
                ] as [LocItem, string, number][]).map(([k, nhan, dem]) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={locItem === k}
                    onClick={() => setLocItem(k)}
                    className="chip"
                  >
                    {nhan} <span className="opacity-60 tabular-nums">{dem}</span>
                  </button>
                ))}

                <select
                  value={locTheoDot}
                  onChange={(e) => setLocTheoDot(e.target.value)}
                  aria-label="Lọc theo đợt báo giá"
                  className="select max-w-[16rem]"
                >
                  <option value="">Mọi đợt báo giá</option>
                  {d.dot.map((x) => (
                    <option key={x.dot} value={x.dot}>
                      {x.dot}
                    </option>
                  ))}
                </select>

                <select
                  value={phanMuc}
                  onChange={(e) => setPhanMuc(e.target.value)}
                  aria-label="Lọc theo phân mục"
                  className="select"
                >
                  <option value="">Mọi phân mục</option>
                  {dsPhanMuc.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>

                <input
                  value={timItem}
                  onChange={(e) => setTimItem(e.target.value)}
                  aria-label="Tìm item"
                  placeholder="Tìm mã item, tên, quy cách…"
                  className="input ml-auto w-60"
                />
                <button
                  type="button"
                  onClick={() =>
                    setMoItem(moItem.size ? new Set() : new Set(itemHienThi.map((i) => i.item)))
                  }
                  className="btn btn-secondary"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    {moItem.size ? 'unfold_less' : 'unfold_more'}
                  </span>
                  {moItem.size ? 'Thu gọn' : 'Mở hết'}
                </button>
              </div>

              {/* Lọc theo VẬT LIỆU — bộ lọc thô. Mác trong sổ viết 168 kiểu nên
                  lọc thẳng theo mác ra danh sách quá dài; trục này gom sẵn. */}
              {dsVatLieu.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="label">Vật liệu</span>
                  {dsVatLieu.map(([k, n]) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={locVatLieu.has(k)}
                      onClick={() => {
                        const x = new Set(locVatLieu);
                        x.has(k) ? x.delete(k) : x.add(k);
                        setLocVatLieu(x);
                      }}
                      className={`chip ${locVatLieu.has(k) ? 'chip-active' : ''}`}
                    >
                      {NHAN_VAT_LIEU[k] ?? k} <span className="opacity-60 tabular-nums">{n}</span>
                    </button>
                  ))}
                  {locVatLieu.size > 0 && (
                    <button type="button" onClick={() => setLocVatLieu(new Set())} className="chip">
                      <span className="material-symbols-outlined text-[14px]">close</span>bỏ lọc
                    </button>
                  )}
                </div>
              )}

              {/* Lọc theo MÁC — chọn nhiều. Giữ NGUYÊN VĂN mác của PR, không gom,
                  để tra ngược về dòng gốc được. Ô cuối là nhóm PR chưa ghi mác. */}
              {dsMac.length > 0 && (
                <details className="card px-3 py-2" open={locMac.size > 0}>
                  <summary className="cursor-pointer text-caption font-semibold">
                    Mác vật tư
                    {locMac.size > 0 && (
                      <span className="badge badge-brand ml-2">đang lọc {locMac.size}</span>
                    )}
                    <span className="text-[var(--color-muted)] font-normal ml-2">
                      {dsMac.length} giá trị · viết nguyên văn như PR
                    </span>
                  </summary>
                  <div className="flex flex-wrap gap-1.5 mt-2 max-h-40 overflow-y-auto">
                    {dsMac.map(([k, n]) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={locMac.has(k)}
                        onClick={() => {
                          const x = new Set(locMac);
                          x.has(k) ? x.delete(k) : x.add(k);
                          setLocMac(x);
                        }}
                        className={`chip ${locMac.has(k) ? 'chip-active' : ''} ${
                          k === KHONG_MAC ? 'italic' : 'mono'
                        }`}
                      >
                        {k === KHONG_MAC ? 'chưa ghi mác' : k}{' '}
                        <span className="opacity-60 tabular-nums">{n}</span>
                      </button>
                    ))}
                  </div>
                  {locMac.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setLocMac(new Set())}
                      className="chip mt-2"
                    >
                      <span className="material-symbols-outlined text-[14px]">close</span>
                      bỏ lọc mác
                    </button>
                  )}
                </details>
              )}

              {/* Thanh chốt hàng loạt. Chỉ thao tác trên phần ĐANG HIỆN — "chọn
                  tất cả" không bao giờ vượt ra ngoài kết quả lọc. */}
              <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)]
                              border border-[var(--color-outline)] px-3 py-2">
                <label className="flex items-center gap-2 text-caption cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chotDuoc.length > 0 && daTick.size === chotDuoc.length}
                    ref={(el) => {
                      if (el) el.indeterminate = daTick.size > 0 && daTick.size < chotDuoc.length;
                    }}
                    onChange={(e) =>
                      setDaTick(e.target.checked ? new Set(chotDuoc.map((x) => x.i.item)) : new Set())
                    }
                    disabled={chotDuoc.length === 0}
                  />
                  Chọn tất cả <strong>{chotDuoc.length}</strong> item chốt được
                  <span className="text-[var(--color-muted)]">
                    (trong {itemHienThi.length} item đang hiện)
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => void chotLoat()}
                  disabled={daTick.size === 0 || dangChotLoat}
                  className="btn btn-primary ml-auto"
                >
                  <span className="material-symbols-outlined text-[16px]">done_all</span>
                  {dangChotLoat ? 'Đang chốt…' : `Chốt NCC rẻ nhất cho ${daTick.size} item`}
                </button>
              </div>

              {ketQuaLoat && (
                <div className="note note-info">
                  <span className="material-symbols-outlined text-[18px] shrink-0">info</span>
                  <span>{ketQuaLoat}</span>
                </div>
              )}

              {locTheoDot && (
                <div className="text-caption text-[var(--color-muted)] flex items-center gap-2">
                  Đang lọc theo đợt <strong className="text-[var(--color-on-surface)]">{locTheoDot}</strong>
                  <button type="button" onClick={() => setLocTheoDot('')} className="chip">
                    <span className="material-symbols-outlined text-[14px]">close</span>
                    bỏ lọc
                  </button>
                </div>
              )}

              <div className="flex flex-col gap-2">
                {itemHienThi.map((i) => (
                  <TheItem
                    key={i.item}
                    i={i}
                    mo={moItem.has(i.item)}
                    dangLuu={dangLuu === i.item}
                    onBat={() => {
                      const s = new Set(moItem);
                      if (s.has(i.item)) s.delete(i.item);
                      else s.add(i.item);
                      setMoItem(s);
                    }}
                    tickDuoc={chotDuocMap.has(i.item)}
                    daTick={daTick.has(i.item)}
                    onTick={() => {
                      const x = new Set(daTick);
                      x.has(i.item) ? x.delete(i.item) : x.add(i.item);
                      setDaTick(x);
                    }}
                    onChon={(dot, o) => void chon(i.item, dot, o)}
                    onBoChon={() => {
                      // 26/08/2026 — một cú bấm này XOÁ HẲN bản ghi quyết định trong
                      // da_chon_ncc, mang theo cả người chốt và thời điểm chốt — đúng
                      // hai thứ dùng để đối chứng về sau (đang in ở dải "Chốt bởi …").
                      // Chốt lại được, nhưng dấu vết người chốt cũ mất vĩnh viễn.
                      // Nút "Chọn" ngay cạnh cố ý KHÔNG hỏi: nó ghi đè bằng một quyết
                      // định mới, vẫn còn người chịu trách nhiệm; nút này thì không để
                      // lại gì cả — bất đối xứng ở đây là có lý do.
                      const nguoi = i.daChon?.nguoiChon ?? 'người chốt trước';
                      const dongY = window.confirm(
                        `Bỏ chốt nhà cung cấp cho ${i.item}?\n\n` +
                          `Ghi nhận "chốt bởi ${nguoi}" sẽ bị xoá và không lấy lại được.`,
                      );
                      if (!dongY) return;
                      void chon(i.item, '', '');
                    }}
                  />
                ))}
                {itemHienThi.length === 0 && (
                  <div className="card">
                    <EmptyState
                      icon={locItem === 'CHUA-CHON' ? 'task_alt' : 'filter_alt_off'}
                      title={
                        locItem === 'CHUA-CHON'
                          ? 'Đã chốt hết các item so sánh được'
                          : 'Không có item nào trong mục này'
                      }
                      hint="Đổi bộ lọc phía trên để xem các item khác."
                    />
                  </div>
                )}
              </div>
            </>
          )}
    </AppShell>
  );
}

function DaiBuoc({ buoc }: { buoc: BaoGiaDuAnResponse['buoc'] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {buoc.map((b, idx) => {
        const noiDung = (
          <>
            <div className="flex items-center gap-1.5">
              <span
                className={`w-5 h-5 rounded-full grid place-items-center text-caption font-bold ${
                  b.xong
                    ? 'bg-[var(--color-success)] text-white'
                    : 'bg-[var(--color-surface-container-high)] text-[var(--color-muted)]'
                }`}
              >
                {b.xong ? '✓' : b.ma}
              </span>
              <span className="text-body font-semibold">{b.ten}</span>
            </div>
            <span
              className={`text-caption ${
                b.canhBao ? 'text-[var(--color-warning)]' : 'text-[var(--color-muted)]'
              }`}
            >
              {b.soLieu}
            </span>
          </>
        );
        const lop = `flex flex-col gap-0.5 px-3 py-2 rounded-[var(--radius-lg)] border ${
          b.xong
            ? 'border-[var(--color-success)]/40 bg-[var(--color-success-soft)]/50'
            : 'border-[var(--color-border)] bg-[var(--color-surface-card)]'
        }`;
        return (
          <div key={b.ma} className="flex items-center gap-2">
            {b.duongDan ? (
              <Link href={b.duongDan} className={`${lop} hover:border-[var(--color-brand)] transition`}>
                {noiDung}
              </Link>
            ) : (
              <div className={lop}>{noiDung}</div>
            )}
            {idx < buoc.length - 1 && (
              <span className="material-symbols-outlined text-[16px] text-[var(--color-border-strong)]">
                arrow_forward
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DongDot({
  maDong,
  x,
  mo,
  onBat,
  items,
  onSangChon,
}: {
  /** Khoá dòng cho bộ soi hàng/cột — chỉ đặt ở dòng dữ liệu thật. */
  maDong: string;
  x: DotBaoGia;
  mo: boolean;
  onBat: () => void;
  items: BaoGiaItem[];
  onSangChon: () => void;
}) {
  return (
    <>
      <tr
        data-d={maDong}
        className={`cursor-pointer ${mo ? 'bg-[var(--color-surface-container-low)]' : ''}`}
        onClick={onBat}
      >
        <td>
          <span className="material-symbols-outlined text-[16px] align-middle text-[var(--color-muted)] mr-1">
            {mo ? 'expand_more' : 'chevron_right'}
          </span>
          <span className="font-medium">{x.dot}</span>
        </td>
        <td className="text-[var(--color-muted)] max-w-[22rem] truncate" title={x.ncc.join(' · ')}>
          {x.ncc.join(' · ')}
        </td>
        <td className="num">{x.soItem}</td>
        <td className="num">{x.dongGia}</td>
        <td className="text-[var(--color-muted)]">{x.tienTe.join(' / ')}</td>
        <td className="num">
          {x.daChon > 0 ? (
            <span className="text-[var(--color-success)] font-semibold">{x.daChon}</span>
          ) : (
            <span className="text-[var(--color-muted)]">—</span>
          )}
        </td>
        <td>
          <div className="flex gap-1">
            {x.nghiVan > 0 && <span className="badge badge-warning">{x.nghiVan} nghi nhãn</span>}
            {x.ngoaiSo > 0 && <span className="badge badge-danger">{x.ngoaiSo} ngoài sổ</span>}
            {x.soNcc >= 2 && <span className="badge badge-success">{x.soNcc} NCC</span>}
          </div>
        </td>
      </tr>

      {mo && (
        <tr>
          <td colSpan={7} className="px-3 pb-3 bg-[var(--color-surface-container-low)]">
            <div className="flex items-center justify-between gap-3 py-2">
              <span className="text-caption text-[var(--color-muted)]">
                {items.length} item được chào trong đợt này
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSangChon();
                }}
                className="btn btn-sm btn-secondary"
              >
                Chọn nhà cung cấp cho đợt này
                <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
              </button>
            </div>
            <div className="tbl-wrap">
              <table className="tbl min-w-max">
                <thead>
                  <tr>
                    <th>Mục</th>
                    <th>Mô tả</th>
                    <th>Nhà cung cấp</th>
                    <th className="num">Đơn giá</th>
                    <th>Đơn vị</th>
                    <th className="text-center">Hạng</th>
                    <th>Ô nguồn</th>
                  </tr>
                </thead>
                <tbody>
                  {items.flatMap((i) =>
                    i.baoGia
                      .filter((b) => b.dot === x.dot)
                      .map((b, k) => (
                        <tr
                          key={`${i.item}-${b.o}-${k}`}
                          className={
                            b.nghiVan
                              ? 'bg-[var(--color-warning-soft)]/60'
                              : b.duocChon
                                ? 'bg-[var(--color-success-soft)]/60'
                                : ''
                          }
                        >
                          <td className="mono">{i.item}</td>
                          <td
                            className="text-[var(--color-muted)] max-w-[16rem] truncate"
                            title={i.ten ?? undefined}
                          >
                            {i.ten}
                          </td>
                          <td>{b.nccTen}</td>
                          <td className="num mono">{soVN(b.donGia, b.donGia < 100 ? 2 : 0)}</td>
                          <td className="text-[var(--color-muted)]">{donVi(b)}</td>
                          <td className="text-center">{b.xepHang ?? '—'}</td>
                          <td className="mono text-[var(--color-muted)]">{b.o}</td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/**
 * Một ô VNĐ suy ra. Ba trạng thái, và ba trạng thái đó PHẢI nhìn khác nhau:
 *   · dòng vốn là VNĐ      → in số, ghi rõ "gốc" để không ai tưởng đã quy đổi
 *   · đã quy đổi           → in số kèm tỷ giá đã dùng
 *   · chưa quy đổi được    → in "—" chứ KHÔNG in 0. Số 0 là mời người ta cộng
 *     nhầm thành thiếu tiền; 57 dòng của 095 đang nằm ở cột lẫn hai loại tiền,
 *     chờ phòng TM xác nhận từng dòng thuộc loại tiền nào.
 */
function CotVnd({ giaTri, b }: { giaTri: number | null; b: BaoGiaDong }) {
  // Dòng đã gắn cờ nghi vấn thì KHÔNG hiện số quy đổi. Ví dụ thật: NGỌC HIẾU
  // báo 0,67 dưới tiêu đề "VND/KG" — máy tin nhãn nên chép sang cột VNĐ rồi làm
  // tròn thành "1", trông như giá 1 đồng/kg. Thà để trống còn hơn hiện một con
  // số mà chính mình không tin.
  if (b.nghiVan) {
    return (
      <td className="num text-[var(--color-warning)]" title={b.nghiVan}>
        ?
      </td>
    );
  }
  if (giaTri === null || giaTri === undefined) {
    return (
      <td
        className="num text-[var(--color-warning)]"
        title={
          b.tienTe === 'VND'
            ? 'Không có thành tiền trong nguồn'
            : 'Chưa quy đổi được — dòng này nằm ở cột lẫn cả USD lẫn VNĐ, đang chờ phòng TM xác nhận'
        }
      >
        —
      </td>
    );
  }
  const goc = b.tienTe === 'VND';
  return (
    <td
      className={`num mono ${goc ? 'text-[var(--color-muted)]' : ''}`}
      title={goc ? 'Dòng vốn đã là VNĐ, không quy đổi' : `Quy đổi ở tỷ giá ${soVN(b.tyGiaApDung)}`}
    >
      {soVN(giaTri, giaTri < 1000 ? 2 : 0)}
      {!goc && <span className="ml-1 font-sans text-[var(--color-muted)]">@{soVN(b.tyGiaApDung)}</span>}
    </td>
  );
}

function TheItem({
  i,
  mo,
  dangLuu,
  tickDuoc,
  daTick,
  onTick,
  onBat,
  onChon,
  onBoChon,
}: {
  i: BaoGiaItem;
  mo: boolean;
  dangLuu: boolean;
  /** Có đúng một dòng rẻ nhất sạch ⇒ chốt hàng loạt được. */
  tickDuoc: boolean;
  daTick: boolean;
  onTick: () => void;
  onBat: () => void;
  onChon: (dot: string, o: string) => void;
  onBoChon: () => void;
}) {
  const chon = i.baoGia.find((b) => b.duocChon);
  return (
    <div
      className={`card overflow-hidden ${
        i.daChon ? 'border-[var(--color-success)]' : ''
      } ${dangLuu ? 'opacity-50' : ''}`}
    >
      <div className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3
                      hover:bg-[var(--color-surface-container-low)]">
        <input
          type="checkbox"
          checked={daTick}
          onChange={onTick}
          disabled={!tickDuoc}
          aria-label={`Chọn ${i.item} để chốt hàng loạt`}
          title={tickDuoc ? 'Chốt hàng loạt được' : 'Không có đúng một dòng rẻ nhất — phải chốt lẻ'}
          className="shrink-0"
        />
        <button
          type="button"
          onClick={onBat}
          aria-expanded={mo}
          className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-left min-w-0"
        >
        <span className="material-symbols-outlined text-[18px] text-[var(--color-muted)]">
          {mo ? 'expand_more' : 'chevron_right'}
        </span>
        <span className="mono text-body font-semibold">{i.item}</span>
        {/* Mã kho đứng ngay cạnh mã item — máy chủ đã trả sẵn matCode (mã kế toán,
            dấu chấm). KHÔNG tự suy mã gạch nối, để OMaVatTu lo phần trình bày. */}
        <OMaVatTu matCode={i.matCode} co="md" className="max-w-[12rem]" />
        {i.phanMuc && <span className="badge badge-brand">{i.phanMuc}</span>}
        <span className="text-body truncate max-w-[20rem]" title={i.ten ?? undefined}>
          {i.ten}
        </span>
        {i.profile && <span className="text-caption text-[var(--color-muted)] mono">{i.profile}</span>}
        {/* MÁC — đứng ngay cạnh Quy cách. PR không ghi mác thì hiện "—", KHÔNG
            suy đoán và KHÔNG mượn mác của dòng khác (anh Hưng 25/08). */}
        <span
          className={`text-caption mono ${
            i.grade ? 'text-[var(--color-on-surface)]' : 'text-[var(--color-muted)]'
          }`}
          title={i.grade ? `Mác: ${i.grade}` : 'PR không ghi mác'}
        >
          {i.grade || '—'}
        </span>
        {i.vatLieu && i.vatLieu !== 'THEP' && (
          <span className="badge badge-info">{NHAN_VAT_LIEU[i.vatLieu] ?? i.vatLieu}</span>
        )}

        <span className="ml-auto flex items-center gap-2">
          {i.coNghiVan && <span className="badge badge-warning">có dòng nghi vấn</span>}
          {chon ? (
            <span className="badge badge-success">
              đã chốt {chon.nccTen} · {soVN(chon.donGia, chon.donGia < 100 ? 2 : 0)} {donVi(chon)}
            </span>
          ) : (
            <span className="badge badge-brand">chưa chốt</span>
          )}
          <span className="text-caption text-[var(--color-muted)]">
            {i.soNcc} NCC · {i.baoGia.length} báo giá
            {!!i.soChuaCoGia && (
              <span className="text-[var(--color-warning)]"> · {i.soChuaCoGia} chưa có giá</span>
            )}
          </span>
        </span>
        </button>
      </div>

      {mo && (
        <div className="border-t border-[var(--color-border)] overflow-x-auto">
          <table className="tbl min-w-max">
            <thead>
              <tr>
                <th>Đợt báo giá</th>
                <th>Nhà cung cấp</th>
                <th>Phạm vi</th>
                <th className="num">Đơn giá gốc</th>
                <th>Đơn vị</th>
                <th className="num">Đơn giá VNĐ</th>
                <th className="num">Thành tiền gốc</th>
                <th className="num">Thành tiền VNĐ</th>
                <th className="text-center">Hạng TM</th>
                <th>Ô nguồn</th>
                <th className="num">Chốt</th>
              </tr>
            </thead>
            <tbody>
              {i.baoGia.map((b, k) => (
                <tr
                  key={`${b.dot}-${b.o}-${k}`}
                  className={
                    b.duocChon
                      ? 'bg-[var(--color-success-soft)]'
                      : b.nghiVan
                        ? 'bg-[var(--color-warning-soft)]/60'
                        : b.reNhat
                          ? 'bg-[var(--color-success-soft)]/40'
                          : ''
                  }
                >
                  <td className="text-[var(--color-muted)]">{b.dot}</td>
                  <td>
                    <span>{b.nccTen}</span>
                    {b.nccKhop === 'NGOAI-SO' && (
                      <span className="badge badge-danger ml-1.5">ngoài sổ</span>
                    )}
                    {b.vendorCodes.length > 1 && (
                      <span className="badge badge-info ml-1.5">chào chung</span>
                    )}
                  </td>
                  <td>
                    {b.phamVi === 'X' ? (
                      <span className="text-[var(--color-danger)]" title="Không chào mục này">
                        ✕
                      </span>
                    ) : (
                      <span className="text-[var(--color-success)]">{b.phamVi ?? '—'}</span>
                    )}
                  </td>
                  <td
                    className={`num mono ${
                      b.chuaCoGia
                        ? 'text-[var(--color-muted)] line-through'
                        : b.reNhat
                          ? 'font-bold text-[var(--color-success)]'
                          : ''
                    }`}
                    title={b.chuaCoGia ? b.nghiVan ?? undefined : undefined}
                  >
                    {soVN(b.donGia, b.donGia < 100 ? 2 : 0)}
                    {b.reNhat && <span className="ml-1 font-sans font-normal">rẻ nhất</span>}
                    {b.chuaCoGia && (
                      <span className="ml-1.5 badge badge-warning font-sans">chưa có giá</span>
                    )}
                  </td>
                  <td className="text-[var(--color-muted)]">
                    {donVi(b)}
                    {b.truocVat && <span> · trước VAT</span>}
                    {b.tyGia && <span> · sổ quy ở {soVN(b.tyGia)}</span>}
                  </td>
                  <CotVnd giaTri={b.donGiaVnd} b={b} />
                  <td className="num mono text-[var(--color-muted)]">{soVN(b.thanhTien)}</td>
                  <CotVnd giaTri={b.thanhTienVnd} b={b} />
                  <td className="text-center">
                    {b.xepHang ? (
                      <span
                        className={`inline-grid place-items-center w-5 h-5 rounded-full text-caption font-bold ${
                          b.xepHang === 1
                            ? 'bg-[var(--color-success)] text-white'
                            : 'bg-[var(--color-surface-container-high)] text-[var(--color-muted)]'
                        }`}
                      >
                        {b.xepHang}
                      </span>
                    ) : (
                      <span className="text-[var(--color-muted)]">—</span>
                    )}
                  </td>
                  <td className="mono text-[var(--color-muted)]">{b.o}</td>
                  <td className="text-right">
                    {b.duocChon ? (
                      <button
                        type="button"
                        onClick={onBoChon}
                        disabled={dangLuu}
                        className="btn btn-sm btn-success"
                      >
                        <span className="material-symbols-outlined text-[14px]">check</span>
                        đã chốt · bỏ
                      </button>
                    ) : b.nccKhop === 'NGOAI-SO' ? (
                      <span
                        className="text-[var(--color-muted)]"
                        title="Nhà cung cấp chưa có mã trong sổ — cần DA cấp mã trước"
                      >
                        chưa có mã
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onChon(b.dot, b.o)}
                        disabled={dangLuu}
                        className="btn btn-sm btn-secondary hover:!border-[var(--color-success)] hover:!text-[var(--color-success)] hover:!bg-[var(--color-success-soft)]"
                      >
                        Chọn
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {i.coNghiVan && (
            <div className="note note-warning rounded-none border-x-0 border-b-0 border-l-0 border-t">
              Dòng tô vàng: nhãn đơn vị trong tracker nghi sai — giá cùng độ lớn với báo giá
              USD của nhà cung cấp khác trong cùng đợt. Đã loại khỏi phép so “rẻ nhất”,
              giữ nguyên số gốc, chờ phòng TM xác nhận.
            </div>
          )}
          {i.daChon && (
            <div className="note note-success rounded-none border-x-0 border-b-0 border-l-0 border-t">
              Chốt bởi <strong>{i.daChon.nguoiChon}</strong> · căn cứ ô{' '}
              <span className="mono">{i.daChon.o}</span> của đợt “{i.daChon.dot}”.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
