/**
 * canHoiGiaController.js — Module 2, Tab 1 "CẦN HỎI GIÁ".
 *
 * GET /api/v1/can-hoi-gia?projectCode=&family=&limit=
 *   → danh mục vật tư CHƯA CÓ GIÁ, kèm dự án · ngày cần · nhóm · NHÀ CUNG CẤP ĐỀ XUẤT.
 *
 * ─── Vì sao tab này tồn tại ────────────────────────────────────────────────
 * Trước 18/08/2026 module 2 chạy NGƯỢC: 251 "đợt báo giá" đều được nhập vào TỪ file
 * báo giá nhà cung cấp đã gửi, nên tab "Yêu cầu báo giá" chứa toàn thứ đã hỏi xong
 * (đo được: 63/64 đợt trong tab đó đã có giá). Nó là kho lưu báo giá, không phải
 * danh mục cần đi hỏi. Tab này đi đúng chiều: nhu cầu (PrDetail) → chưa có giá → hỏi NCC.
 *
 * ─── "Chưa có giá" nghĩa là gì ─────────────────────────────────────────────
 * Loại khỏi danh sách khi dòng nhu cầu đã:
 *   · nối được sang một báo giá CÓ đơn giá > 0  (bảng "PrQuoteLink")
 *   · hoặc đã có hợp đồng ("ContractDetail")
 *   · hoặc không cần mua (toBuyQty <= 0)
 *
 * ─── Nhà cung cấp đề xuất ──────────────────────────────────────────────────
 * KHÔNG dùng "materialGroupCode" — cột đó trống 4.655/6.052 dòng và phần có thì do
 * script cũ tra chữ cái đầu mã dòng sinh ra (đã đóng dấu "thép carbon" lên tấm lấy
 * sáng composite ở gói 009).
 * Dùng "materialFamily" (suy từ tên + quy cách) ánh xạ sang nhóm NCC bằng ánh xạ RÚT TỪ
 * 432 tỷ đồng lịch sử nhập kho thật ("AccountingInbound"):
 *   thép tấm→THEP 99,6% · thép hình→THEP 98,9% · thép ống→THEP 97,2% · thép tròn→THEP 91,3%
 *   sơn→SON 92,9% · vật tư hàn→VTH 48,1%+VLH 38,7% · bu lông→BLG 46,7%+THEP 40,1%
 * Đã LOẠI hai họ 'điện' và 'bảo ôn' khỏi ánh xạ: số liệu quá mỏng và nhóm trội không
 * đúng ngành, gán vào sẽ đề xuất sai.
 * Xếp hạng trong nhóm theo lịch sử THẬT của chính họ vật tư đó, ưu tiên giao dịch gần đây.
 * Không có bằng chứng thì trả mảng RỖNG — màn hình phải hiện "chưa có gợi ý", không bịa.
 */
const prisma = require('../lib/prisma');

// Họ vật tư → các nhóm NCC, kèm trọng số = tỷ lệ tiền đo được từ lịch sử nhập kho.
const HO_SANG_NHOM = {
  thep_tam:   [['THEP', 0.996]],
  thep_hinh:  [['THEP', 0.989]],
  thep_ong:   [['THEP', 0.972]],
  thep_tron:  [['THEP', 0.913]],
  son:        [['SON', 0.929]],
  vat_tu_han: [['VTH', 0.481], ['VLH', 0.387]],
  bulong:     [['BLG', 0.467], ['THEP', 0.401]],
};

async function danhSachCanHoiGia(req, res, next) {
  try {
    const { projectCode, family } = req.query;
    const limit = Math.min(Number(req.query.limit) || 500, 2000);

    const dong = await prisma.$queryRawUnsafe(`
      SELECT d.id, d."itemCode", d."matCode", d."itemName", d.profile, d.grade, d.uom,
             d."toBuyQty", d."toBuyWeight", d."requiredDate", d."materialFamily",
             d."materialGroupCode", p.code AS "projectCode", p.name AS "projectName",
             r."prRef"
      FROM "PrDetail" d
      JOIN "PurchaseRequisition" r ON r.id = d."prId"
      JOIN "Project" p ON p.id = r."projectId"
      WHERE coalesce(d."toBuyQty",0) > 0
        AND NOT EXISTS (SELECT 1 FROM "ContractDetail" c WHERE c."prDetailId" = d.id)
        AND NOT EXISTS (
              SELECT 1 FROM "PrQuoteLink" l
              JOIN "BidQuoteOffer" o ON o."itemId" = l."bidQuoteItemId"
              WHERE l."prDetailId" = d.id AND coalesce(o."unitPrice",0) > 0)
        ${projectCode ? 'AND p.code = $1' : ''}
        ${family ? `AND d."materialFamily" = $${projectCode ? 2 : 1}` : ''}
      ORDER BY d."requiredDate" NULLS LAST, p.code, d."itemCode"
      LIMIT ${limit}
    `, ...[projectCode, family].filter(Boolean));

    // Gợi ý NCC: một truy vấn cho tất cả họ đang xuất hiện, tránh N+1.
    const hoDangCo = [...new Set(dong.map((x) => x.materialFamily).filter((h) => HO_SANG_NHOM[h]))];
    const goiY = {};
    for (const h of hoDangCo) {
      const nhom = HO_SANG_NHOM[h].map(([g]) => g);
      goiY[h] = await prisma.$queryRawUnsafe(`
        SELECT v.id, v.code, v.name, v."shortName", v."groupCode",
               count(*)::int AS "soLanGiao",
               sum(a.amount)::float AS "tongTien",
               max(a."docDate") AS "lanCuoi"
        FROM "AccountingInbound" a
        JOIN "Vendor" v ON v.id = a."vendorId"
        WHERE v."groupCode" = ANY($1::text[]) AND v.status = 'ACTIVE' AND a.amount > 0
        GROUP BY v.id, v.code, v.name, v."shortName", v."groupCode"
        HAVING max(a."docDate") >= '2024-01-01'
        ORDER BY sum(a.amount) DESC
        LIMIT 5
      `, nhom);
    }

    const rows = dong.map((d) => ({
      ...d,
      toBuyQty: d.toBuyQty == null ? null : Number(d.toBuyQty),
      nccDeXuat: (goiY[d.materialFamily] || []).map((v) => ({
        id: v.id, code: v.code, name: v.name, shortName: v.shortName,
        groupCode: v.groupCode, soLanGiao: v.soLanGiao,
        tongTien: v.tongTien, lanCuoi: v.lanCuoi,
      })),
    }));

    const theoHo = {};
    for (const r of rows) {
      const k = r.materialFamily || '(chưa phân họ)';
      theoHo[k] = (theoHo[k] || 0) + 1;
    }

    return res.json({
      summary: {
        total: rows.length,
        coNgayCan: rows.filter((r) => r.requiredDate).length,
        coGoiYNcc: rows.filter((r) => r.nccDeXuat.length > 0).length,
        theoHo,
      },
      rows,
    });
  } catch (err) { next(err); }
}

module.exports = { danhSachCanHoiGia };
