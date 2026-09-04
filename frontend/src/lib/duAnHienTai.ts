/**
 * duAnHienTai — đổi dự án đang chọn ở thanh menu thành mã ngắn mà API dùng.
 *
 * Vì sao cần. Backend nhận `?duAn=090` / `?duAn=095` (mã ngắn, khớp cột du_an
 * của các bảng da_*), còn bộ chọn dự án ở thanh menu giữ mã đầy đủ
 * `25-BRA-I-090` / `25-VPI-I-095`. Trước 24/08 chỉ có một dự án nên ba màn hình
 * ghi cứng '095'; nay có 090 nữa, ghi cứng là mở lên chỉ thấy một nửa dữ liệu.
 *
 * Quy tắc: lấy cụm SỐ CUỐI CÙNG trong mã dự án. Không tách theo dấu gạch vì mã
 * dự án có 4 đoạn và số nằm ở đoạn cuối, nhưng cũng có mã kiểu 25-GEN-G-07.
 */

/** Mã ngắn mặc định khi chưa chọn dự án nào (chế độ "Tất cả dự án"). */
export const DU_AN_MAC_DINH = '095';

export function maNganDuAn(maDayDu: string | null | undefined): string {
  if (!maDayDu) return DU_AN_MAC_DINH;
  const m = String(maDayDu).match(/(\d+)\s*$/);
  return m ? m[1] : DU_AN_MAC_DINH;
}
