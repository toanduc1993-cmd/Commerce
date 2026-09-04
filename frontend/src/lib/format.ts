// ============================================================
// F-BID-A: Shared format helpers (extract từ 4 BID pages)
// ============================================================

export function fmtMoney(value: number | null | undefined, currency: string = 'VND'): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(value);
  }
  // VND default
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(value);
}

export function fmtNum(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function fmtDate(value: string | Date | null | undefined, withTime = false): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  if (withTime) {
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function fmtPct(value: number | null | undefined, decimals = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${(value * 100).toFixed(decimals)}%`;
}

// ============================================================
// 26/08/2026 — cộng tiền THEO TỪNG LOẠI, không gộp
//
// Vì sao cần: bốn màn hình đang cộng thẳng mọi dòng tiền vào một con số rồi
// dán một nhãn loại tiền cố định lên đó — /hop-dong cộng cả hợp đồng ngoại tệ
// rồi ghi "VND (chưa VAT)", /thanh-toan cộng cả tiền Việt rồi ghi "(USD)".
// Con số đó SAI, không phải xấu. Cộng 1.000 USD với 1.000 VND ra 2.000 là vô nghĩa.
//
// Cùng lỗi này từng xuất hiện ở trang so sánh báo giá: so 0,667 USD/kg với
// 15.000 đ/kg rồi kết luận cái nào rẻ hơn.
// ============================================================

/** Một dòng tiền: số tiền và loại tiền của chính nó. */
export interface DongTien {
  value: number | null | undefined;
  currency?: string | null;
}

/**
 * Cộng theo từng loại tiền. Trả về danh sách đã xếp: loại nhiều tiền nhất lên trước.
 * Dòng không ghi loại tiền thì coi là VND — đúng thói quen dữ liệu của dự án này.
 */
export function congTheoTien(rows: DongTien[]): Array<{ loai: string; tong: number; soDong: number }> {
  const gom = new Map<string, { tong: number; soDong: number }>();
  for (const r of rows) {
    const loai = (r.currency || 'VND').toUpperCase();
    const v = typeof r.value === 'number' && !Number.isNaN(r.value) ? r.value : 0;
    const cu = gom.get(loai) || { tong: 0, soDong: 0 };
    gom.set(loai, { tong: cu.tong + v, soDong: cu.soDong + 1 });
  }
  return [...gom.entries()]
    .map(([loai, x]) => ({ loai, ...x }))
    .sort((a, b) => b.tong - a.tong);
}

/**
 * Chuỗi cho thẻ số liệu. Một loại tiền thì in thẳng; nhiều loại thì in loại lớn nhất
 * và nói rõ còn bao nhiêu loại nữa, thay vì im lặng gộp chúng lại.
 *
 * `dinhDang` cho phép trang truyền BỘ ĐỊNH DẠNG CỦA CHÍNH NÓ. Có tham số này vì việc
 * gộp sáu bản định dạng tiền về một mối là chuyện khác, đang chờ anh Hưng chốt hiện
 * đủ số hay rút gọn. Sửa lỗi cộng lẫn loại tiền không được phép đổi luôn cách hiện số
 * — hai việc tách bạch, làm lẫn thì anh mở ra không biết cái gì vừa đổi.
 */
export function tomTatTheoTien(
  rows: DongTien[],
  dinhDang: (v: number, currency: string) => string = fmtMoney
): { chinh: string; phu: string } {
  const ds = congTheoTien(rows);
  if (ds.length === 0) return { chinh: dinhDang(0, 'VND'), phu: 'chưa có dòng nào' };
  if (ds.length === 1) {
    return { chinh: dinhDang(ds[0].tong, ds[0].loai), phu: `${ds[0].soDong} dòng · ${ds[0].loai}` };
  }
  const conLai = ds
    .slice(1)
    .map((x) => `${dinhDang(x.tong, x.loai)} ${x.loai} (${x.soDong} dòng)`)
    .join(' · ');
  return {
    chinh: `${dinhDang(ds[0].tong, ds[0].loai)} ${ds[0].loai}`,
    phu: `${ds[0].soDong} dòng · còn ${conLai} — KHÔNG cộng chung`,
  };
}
