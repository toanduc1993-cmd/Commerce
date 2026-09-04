// Suy ra mã nhóm vật tư cho 1 dòng BID — dùng cho chế độ chọn thầu PER_GROUP.
//
// Vì sao cần: BidQuoteItem KHÔNG có khoá ngoại sang Material nên không đọc thẳng
// được materialSubGroupCode. Quy ước mã vật tư của phòng đặt mã nhóm ở token giữa:
//   I95-VTC01-12  → VTC01 (thép carbon)
//   I95-VPK-019   → VPK   (bu lông, đai ốc)
// Đối chiếu 2.188 dòng thực tế: VPK 546 · VTC01 406 · VDK 261 · VTC04 139 · VTC02 58 · VTC03 18.
//
// ⚠️ Đây là suy luận từ mã, KHÔNG phải quan hệ dữ liệu thật. Hướng lâu dài vẫn là
// nối BidQuoteItem → Material.materialSubGroupCode (mục P2-6 trong báo cáo rà soát 13/08).

const MA_NHOM = /^V[A-Z]{2}\d{0,2}$/; // VPK · VTC01 · VDK03 …
const KHAC = 'KHAC';

// ⚠️ 20/08/2026 — từ khi mã vật tư đổi sang dấu gạch nối, hai hệ mã cùng hình dạng
//    <CHỮ>-<X>-<Y>. Mã DÒNG DỰ ÁN (I95-VTC01-071) đặt mã nhóm ở token giữa; mã VẬT TƯ
//    (VLC-VBP-001 "Văng biện pháp") đặt CỤM ở đó — đọc nhầm thì cụm vật tư biến thành
//    mã nhóm. Đo được 33 nhóm giả, trong đó VLC-VBP-001 rơi trúng mã nhóm THẬT "VBP"
//    rồi đi thẳng vào chia lô chọn thầu PER_GROUP.
//    Phân biệt bằng ĐOẠN ĐẦU: 36 tiền tố mã vật tư giao RỖNG với tiền tố mã dòng dự án.
const TIEN_TO_VAT_TU = new Set([
  'VLC', 'VLP', 'BL', 'VTT', 'VTS', 'COC', 'DG', 'VLH',
  'BAH', 'NLG', 'TBV', 'MTB', 'MAY', 'VTP', 'HH', 'KHA', // 16 tiền tố Master v1.0
  'BT', 'MRO',                                            // hai tiền tố chỉ có ở sổ kế toán
]);

/**
 * @param {{itemCode?: string|null, grade?: string|null}} item
 * @returns {string} mã nhóm, hoặc 'KHAC' nếu không suy được
 */
function groupCodeOf(item) {
  const code = (item?.itemCode || '').trim().toUpperCase();
  if (code && !TIEN_TO_VAT_TU.has(code.split('-')[0])) {
    const token = code.split('-')[1];
    if (token && MA_NHOM.test(token)) return token;
  }
  // Không có mã nhóm trong mã vật tư → gom theo mác thép để vẫn chia được lô
  const grade = (item?.grade || '').trim().toUpperCase();
  if (grade) return `MAC:${grade}`;
  return KHAC;
}

/** Nhãn hiển thị cho người dùng. */
function groupLabel(groupCode) {
  if (!groupCode || groupCode === KHAC) return 'Chưa phân nhóm';
  if (groupCode.startsWith('MAC:')) return `Mác ${groupCode.slice(4)}`;
  return groupCode;
}

module.exports = { groupCodeOf, groupLabel, KHAC };
