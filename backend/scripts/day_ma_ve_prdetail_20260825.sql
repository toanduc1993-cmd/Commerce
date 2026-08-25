-- ═══════════════════════════════════════════════════════════════════════════
--  day_ma_ve_prdetail_20260825.sql — ĐẨY MÃ ĐÃ CHỐT NGƯỢC VỀ DÒNG PR
--
--  Anh Hưng: "anh thấy mã kho/anh Huyến chưa hiện hết".
--
--  LỖ HỔNG: bước cấp mã ghi kết quả vào da_cap_ma_de_xuat.ma_chot và
--  da_noi_item_matcode.mat_code, nhưng KHÔNG ghi ngược vào "PrDetail"."matCode".
--  Màn hình vật tư đọc PrDetail, nên mã cấp xong mà không hiện.
--  Đo được trước khi vá:
--        090 : 140 mã ở bảng nối →   0 sang PrDetail
--        095 : 438 mã ở bảng nối → 320 sang PrDetail  (thiếu đúng 118 mã
--              duyệt ngày 24/08)
--
--  HAI CỘT MÃ CHẠY SONG SONG, phải điền cả hai:
--    matCode    dấu chấm  VLC.P010.001  — khoá NHẬN dữ liệu, sổ kế toán dùng
--    matCodeMoi gạch nối  VLC-P010-001  — khoá HIỂN THỊ/XUẤT
--  matCodeMoi KHÔNG tự suy bằng replace('.','-') — 10,5% mã không có đúng ba
--  đoạn và 139 mã chứa '--'. Phải tra qua "MatCodeMap".
--
--  matCodeSource ghi rõ mã này ai đặt, để sau còn truy được.
--
--  Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/scripts/day_ma_ve_prdetail_20260825.sql
-- ═══════════════════════════════════════════════════════════════════════════

\set ON_ERROR_STOP on
BEGIN;

-- ─── Chốt 1: mọi mã sắp đẩy phải CÓ THẬT trong sổ ─────────────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM da_noi_item_matcode n
   WHERE n.mat_code IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = n.mat_code);
  IF n > 0 THEN RAISE EXCEPTION 'HUỶ: % mã trong bảng nối KHÔNG có trong sổ', n; END IF;
END $$;

-- ─── Chốt 2: một item không được mang hai mã khác nhau ────────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM (
    SELECT du_an, item FROM da_noi_item_matcode
     WHERE mat_code IS NOT NULL GROUP BY 1,2 HAVING count(DISTINCT mat_code) > 1) t;
  IF n > 0 THEN RAISE EXCEPTION 'HUỶ: % item mang hai mã khác nhau', n; END IF;
END $$;

-- ─── Đẩy ──────────────────────────────────────────────────────────────────
-- Chỉ ghi đè khi PrDetail đang TRỐNG hoặc mã khác. Không đụng dòng đã đúng.
UPDATE "PrDetail" d
   SET "matCode"       = n.mat_code,
       "matCodeMoi"    = mm."maMoi",
       "matCodeSource" = CASE n.ket_qua
                           WHEN 'CAP-MOI'      THEN 'ERP_CAP_MA_DA_DUYET'
                           WHEN 'NOI-DUY-NHAT' THEN 'NOI_MAY_VAN_TAY'
                           ELSE 'KHONG_RO' END,
       "updatedAt"     = now()
  FROM da_noi_item_matcode n
  JOIN "PurchaseRequisition" r ON r."prRef" LIKE '%-' || n.du_an || '-%'
  JOIN "Project" p ON p.id = r."projectId" AND p.code LIKE '%-' || n.du_an
  LEFT JOIN "MatCodeMap" mm ON mm."maCu" = n.mat_code
 WHERE d."prId" = r.id
   AND d."itemCode" = n.item
   AND n.mat_code IS NOT NULL
   AND d."matCode" IS DISTINCT FROM n.mat_code;

-- ─── Kiểm trong giao dịch ─────────────────────────────────────────────────
DO $$
DECLARE r RECORD; thieu int; mo_coi int;
BEGIN
  -- Mã nào ở bảng nối cũng phải có mặt ở PrDetail.
  SELECT count(*) INTO thieu
    FROM da_noi_item_matcode n
    JOIN "Project" p ON p.code LIKE '%-' || n.du_an
    JOIN "PurchaseRequisition" q ON q."projectId" = p.id
    JOIN "PrDetail" d ON d."prId" = q.id AND d."itemCode" = n.item
   WHERE n.mat_code IS NOT NULL AND d."matCode" IS DISTINCT FROM n.mat_code;
  IF thieu > 0 THEN
    RAISE EXCEPTION 'HUỶ: còn % dòng PR chưa nhận được mã', thieu;
  END IF;

  -- Không dòng nào được trỏ vào mã không có trong sổ.
  SELECT count(*) INTO mo_coi FROM "PrDetail" d
   WHERE d."matCode" IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = d."matCode");
  IF mo_coi > 0 THEN
    RAISE EXCEPTION 'HUỶ: % dòng PR trỏ vào mã không có trong sổ', mo_coi;
  END IF;

  FOR r IN
    SELECT p.code AS du_an, count(*) AS dong,
           count(d."matCode") AS co_ma, count(d."matCodeMoi") AS co_ma_gach_noi
      FROM "PrDetail" d
      JOIN "PurchaseRequisition" q ON q.id = d."prId"
      JOIN "Project" p ON p.id = q."projectId" GROUP BY 1 ORDER BY 1
  LOOP
    RAISE NOTICE '% : %/% dòng có mã kho (% có mã gạch nối)',
                 r.du_an, r.co_ma, r.dong, r.co_ma_gach_noi;
  END LOOP;
END $$;

COMMIT;
