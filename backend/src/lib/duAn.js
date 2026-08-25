/**
 * src/lib/duAn.js — đọc mã dự án từ một yêu cầu GHI, không cho phép đoán.
 *
 * VÌ SAO CÓ TỆP NÀY
 * Sáu hàm ghi dữ liệu từng viết `String(req.body.duAn || '095')`. Thiếu tham số là
 * ghi thẳng vào dự án 095 mà không ai biết — duyệt ánh xạ nhà cung cấp, chọn NCC,
 * sửa mã vật tư, tất cả có thể rơi nhầm dự án. Đó là rủi ro toàn vẹn dữ liệu, không
 * phải chuyện tiện lợi, nên bỏ hẳn giá trị mặc định trên đường ghi.
 *
 * Đường ĐỌC thì khác: ở đó `duAn` vắng mặt còn có nghĩa là "tất cả dự án", và nghĩa
 * của nó đang chờ chốt. Đừng dùng hàm này cho GET.
 *
 * Phát hiện 25/08/2026 khi đo chi phí sửa cho việc "Tất cả dự án".
 */

/** Mã dự án hợp lệ: 2–4 chữ số, khớp cột du_an của nhóm bảng da_*. */
const DANG_MA = /^\d{2,4}$/;

/**
 * Lấy mã dự án từ thân yêu cầu ghi.
 * @returns {{ duAn: string } | { loi: string }} — có `loi` thì hàm gọi phải trả 400.
 */
function duAnBatBuoc(body) {
  const tho = body && body.duAn;
  if (tho === undefined || tho === null || String(tho).trim() === '') {
    return { loi: 'Thiếu mã dự án (duAn). Thao tác ghi phải nói rõ ghi vào dự án nào.' };
  }
  const duAn = String(tho).trim();
  if (!DANG_MA.test(duAn)) {
    return { loi: `Mã dự án không hợp lệ: "${duAn}". Cần 2–4 chữ số, ví dụ 090 hoặc 095.` };
  }
  return { duAn };
}

module.exports = { duAnBatBuoc, DANG_MA };
