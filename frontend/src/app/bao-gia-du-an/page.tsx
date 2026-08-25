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
import { AppShell, EmptyState, StatCard } from '@/components/layout/AppShell';
import { useWorkspace } from '@/context/WorkspaceContext';
import { maNganDuAn } from '@/lib/duAnHienTai';
import {
  fetchBaoGiaDuAn,
  chonNccTheoBaoGia,
  type BaoGiaDuAnResponse,
  type BaoGiaItem,
  type BaoGiaDong,
  type DotBaoGia,
} from '@/lib/api';

type The = 'DANH-SACH' | 'CHON-NCC';
type LocItem = 'CHUA-CHON' | 'SO-SANH' | 'DA-CHON' | 'TAT-CA';

function soVN(v: number | null | undefined, le = 0) {
  if (v === null || v === undefined) return '—';
  return v.toLocaleString('vi-VN', { minimumFractionDigits: le, maximumFractionDigits: le });
}
const donVi = (b: BaoGiaDong) => (b.coSo ? `${b.tienTe ?? '?'}/${b.coSo}` : (b.tienTe ?? '?'));

export default function BaoGiaDuAnPage() {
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

  const nap = useCallback(async () => {
    setDangTai(true);
    try {
      setD(await fetchBaoGiaDuAn(duAn));
      setLoi(null);
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không tải được báo giá');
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
    } catch (e) {
      setLoi(e instanceof Error ? e.message : 'Không lưu được lựa chọn');
    } finally {
      setDangLuu(null);
    }
  }

  const dsPhanMuc = useMemo(() => {
    const s = new Set<string>();
    d?.item.forEach((i) => i.phanMuc && s.add(i.phanMuc));
    return [...s].sort();
  }, [d]);

  const dotHienThi = useMemo(() => {
    if (!d) return [];
    const q = timDot.trim().toLowerCase();
    if (!q) return d.dot;
    return d.dot.filter(
      (x) => x.dot.toLowerCase().includes(q) || x.ncc.some((n) => n.toLowerCase().includes(q))
    );
  }, [d, timDot]);

  const itemHienThi = useMemo(() => {
    if (!d) return [];
    const q = timItem.trim().toLowerCase();
    return d.item.filter((i) => {
      if (locItem === 'CHUA-CHON' && (i.daChon || i.soNcc < 2)) return false;
      if (locItem === 'SO-SANH' && i.soNcc < 2) return false;
      if (locItem === 'DA-CHON' && !i.daChon) return false;
      if (phanMuc && i.phanMuc !== phanMuc) return false;
      if (locTheoDot && !i.baoGia.some((b) => b.dot === locTheoDot)) return false;
      if (q && !`${i.item} ${i.ten ?? ''} ${i.profile ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [d, locItem, phanMuc, timItem, locTheoDot]);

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
        </>
      }
      loading={dangTai && !d}
      loadingText="Đang tải báo giá…"
      toolbar={
        <div className="flex items-center gap-1" role="tablist">
          {([
            ['DANH-SACH', '1 · Danh sách báo giá', `${d?.tong.soDot ?? 0} đợt`],
            ['CHON-NCC', '2 · Chọn nhà cung cấp', `${d?.tong.daChon ?? 0}/${d?.tong.soItemSoSanh ?? 0} item`],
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
                <table className="tbl min-w-max">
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
                <StatCard
                  label="Đã chốt"
                  value={soVN(d.tong.daChon)}
                  hint={`trên ${d.tong.soItemSoSanh} item so sánh được`}
                  tone="success"
                />
                <StatCard
                  label="Còn phải chọn"
                  value={soVN(d.tong.soItemSoSanh - d.tong.daChon)}
                  hint="item có từ 2 NCC"
                  tone="warning"
                />
                <StatCard label="Item có giá" value={soVN(d.tong.soItem)} hint="trên 558 dòng PR" />
                <StatCard label="Dòng giá" value={soVN(d.tong.dongGia)} hint={`${d.tong.soDot} đợt`} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {([
                  ['CHUA-CHON', 'Còn phải chọn', d.tong.soItemSoSanh - d.tong.daChon],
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
                    onChon={(dot, o) => void chon(i.item, dot, o)}
                    onBoChon={() => void chon(i.item, '', '')}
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
  x,
  mo,
  onBat,
  items,
  onSangChon,
}: {
  x: DotBaoGia;
  mo: boolean;
  onBat: () => void;
  items: BaoGiaItem[];
  onSangChon: () => void;
}) {
  return (
    <>
      <tr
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
                          <td className="text-[var(--color-muted)] max-w-[16rem] truncate">{i.ten}</td>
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
  onBat,
  onChon,
  onBoChon,
}: {
  i: BaoGiaItem;
  mo: boolean;
  dangLuu: boolean;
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
      <button
        type="button"
        onClick={onBat}
        aria-expanded={mo}
        className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-[var(--color-surface-container-low)]"
      >
        <span className="material-symbols-outlined text-[18px] text-[var(--color-muted)]">
          {mo ? 'expand_more' : 'chevron_right'}
        </span>
        <span className="mono text-body font-semibold">{i.item}</span>
        {i.phanMuc && <span className="badge badge-brand">{i.phanMuc}</span>}
        <span className="text-body truncate max-w-[20rem]">{i.ten}</span>
        {i.profile && <span className="text-caption text-[var(--color-muted)] mono">{i.profile}</span>}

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
