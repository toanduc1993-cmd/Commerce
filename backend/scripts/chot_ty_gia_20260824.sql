-- ═══════════════════════════════════════════════════════════════════════════
--  chot_ty_gia_20260824.sql — CHỐT TỶ GIÁ 26.500 CHO 090 VÀ 095
--
--  Anh Hưng: "áp dụng tỷ giá 1 USD = 26.500 VND", "đúng là 25-BRA-I-090",
--            "làm phương án b" (tính thêm cột VNĐ, giữ nguyên số gốc).
--
--  VÌ SAO KHÔNG ÁP CHO TẤT CẢ DÒNG USD:
--  Tiêu đề cột trong tracker ghi "Đơn giá (USD/KG)" nhưng 4 cột chứa LẪN cả
--  giá VNĐ. Đo được, không suy đoán — cột L đợt "Giải tình EYANG" (ĐÔNG NAM):
--        dòng sheet 21-25 : 1,65 - 6,40        → USD thật
--        dòng sheet 31-38 : 33.636 - 51.545    → VNĐ, thành tiền hàng trăm triệu
--  Một tiêu đề đè lên hai khối. Nhân 26.500 lên khối dưới thì 2,71 tỷ thành
--  71.861 tỷ — sai đúng 26.500 lần.
--
--  Nên: chỉ chốt tỷ giá cho 20 CỘT SẠCH (mọi giá < 500, tức chắc chắn là USD).
--  4 cột lẫn thì KHÔNG quy đổi, đánh dấu nghi vấn để hiện lên màn cho người quyết.
--  Cột suy ra trả NULL = "chưa quy đổi được", KHÔNG trả 0 — 0 là mời cộng nhầm.
--
--  Chạy:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/scripts/chot_ty_gia_20260824.sql
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── 1. Ghi vào sổ tỷ giá ─────────────────────────────────────────────────
INSERT INTO ty_gia_du_an (du_an, tien_te, ty_gia, ap_tu_ngay, nguon, nguoi_chot, ghi_chu)
VALUES
  ('090', 'USD', 26500, DATE '2026-08-24',
   'Anh Hưng chốt trực tiếp trong phiên làm việc 24/08/2026',
   'hungth',
   'Dự án 25-BRA-I-090 (BRADEN EUROPE B.V). Trước đó hệ thống dùng ba tỷ giá '
   'khác nhau: 25.000 (script kết xuất), 26.300 (Excel Tổng hợp), 26.400 '
   '(434 công thức Excel nhưng nhân với 0 nên chưa từng có tác dụng).'),
  ('095', 'USD', 26500, DATE '2026-08-24',
   'Anh Hưng chốt trực tiếp trong phiên làm việc 24/08/2026',
   'hungth',
   'Dự án 25-VPI-I-095. Áp cùng tỷ giá với 090 theo lệnh "cho cả 2 dự án này".')
ON CONFLICT (du_an, tien_te, ap_tu_ngay) DO UPDATE
  SET ty_gia = EXCLUDED.ty_gia, nguon = EXCLUDED.nguon, ghi_chu = EXCLUDED.ghi_chu;

-- ─── 2. Đánh dấu 4 cột lẫn tiền ───────────────────────────────────────────
-- Cột "sạch" = mọi đơn giá trong cột đều < 500. Thép nhập khẩu chào 0,06-30,60
-- USD/kg; không có mặt hàng nào trong sổ này chào tới 500 USD/kg, nên 500 là
-- ngưỡng rộng rãi chứ không sát nút.
WITH cot AS (
  SELECT du_an, dot, cot_don_gia, ten_ncc_sheet, max(don_gia) AS gia_lon_nhat
  FROM da_bao_gia_chi_tiet WHERE tien_te = 'USD'
  GROUP BY 1,2,3,4
)
UPDATE da_bao_gia_chi_tiet d
   SET nghi_van = 'Cột lẫn hai loại tiền: tiêu đề ghi USD/KG nhưng trong cùng cột '
                  'có cả giá cỡ vạn (là VNĐ). CHƯA quy đổi — chờ phòng TM xác nhận '
                  'từng dòng thuộc loại tiền nào.'
  FROM cot c
 WHERE d.du_an = c.du_an AND d.dot = c.dot
   AND d.cot_don_gia = c.cot_don_gia AND d.ten_ncc_sheet = c.ten_ncc_sheet
   AND d.tien_te = 'USD' AND c.gia_lon_nhat >= 500
   AND d.nghi_van IS NULL;

-- ─── 3. Chốt tỷ giá cho các cột SẠCH ──────────────────────────────────────
WITH cot_sach AS (
  SELECT du_an, dot, cot_don_gia, ten_ncc_sheet
  FROM da_bao_gia_chi_tiet WHERE tien_te = 'USD'
  GROUP BY 1,2,3,4 HAVING max(don_gia) < 500
)
-- 25/08/2026 — anh Hưng: "nếu đã có tỷ giá trong giá, dùng luôn tỷ giá có sẵn,
-- nếu chưa có thì áp 26500". Tỷ giá GHI TRONG NGUỒN thắng tỷ giá mặc định của
-- dự án: nguồn ghi 26.300 nghĩa là chính đợt chào đó đã chốt ở 26.300, quy lại
-- ở 26.500 là sửa số của người ta.
UPDATE da_bao_gia_chi_tiet d
   SET ty_gia_ap_dung = COALESCE(d.ty_gia, t.ty_gia)
  FROM cot_sach s
  JOIN ty_gia_du_an t ON t.du_an = s.du_an AND t.tien_te = 'USD'
 WHERE d.du_an = s.du_an AND d.dot = s.dot
   AND d.cot_don_gia = s.cot_don_gia AND d.ten_ncc_sheet = s.ten_ncc_sheet
   AND d.tien_te = 'USD';

-- ─── 4. Chốt, sai thì tự huỷ cả giao dịch ─────────────────────────────────
DO $$
DECLARE
  n_quy_doi int; n_treo int; n_vnd_dong int; n_am int;
BEGIN
  SELECT count(*) INTO n_quy_doi FROM da_bao_gia_chi_tiet
   WHERE tien_te='USD' AND ty_gia_ap_dung IS NOT NULL;
  SELECT count(*) INTO n_treo    FROM da_bao_gia_chi_tiet
   WHERE tien_te='USD' AND ty_gia_ap_dung IS NULL;

  -- Số gốc phải nguyên vẹn: mọi dòng VNĐ vẫn phải có don_gia_vnd = don_gia.
  SELECT count(*) INTO n_vnd_dong FROM da_bao_gia_chi_tiet
   WHERE tien_te='VND' AND don_gia_vnd IS DISTINCT FROM don_gia::numeric;
  IF n_vnd_dong > 0 THEN
    RAISE EXCEPTION 'HUỶ: % dòng VNĐ bị đổi số gốc', n_vnd_dong;
  END IF;

  -- Không dòng nào được quy đổi ra số âm hoặc bằng 0.
  SELECT count(*) INTO n_am FROM da_bao_gia_chi_tiet
   WHERE don_gia_vnd IS NOT NULL AND don_gia_vnd <= 0;
  IF n_am > 0 THEN
    RAISE EXCEPTION 'HUỶ: % dòng quy đổi ra <= 0', n_am;
  END IF;

  -- Cột lẫn tiền TUYỆT ĐỐI không được quy đổi.
  IF EXISTS (SELECT 1 FROM da_bao_gia_chi_tiet
              WHERE nghi_van LIKE 'Cột lẫn hai loại tiền%' AND ty_gia_ap_dung IS NOT NULL) THEN
    RAISE EXCEPTION 'HUỶ: có dòng thuộc cột lẫn tiền mà vẫn bị quy đổi';
  END IF;

  RAISE NOTICE 'Đã quy đổi % dòng USD. Treo % dòng chờ xác nhận loại tiền.',
               n_quy_doi, n_treo;
END $$;

COMMIT;
