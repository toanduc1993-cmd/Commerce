-- ═══════════════════════════════════════════════════════════════════════════
--  dong_bo_ma_chot_20260825.sql — MÃ ĐÃ DUYỆT MÀ CHƯA LÊN MÀN HÌNH
--
--  Anh Hưng: "mã hoàn thiện thì update vào đi, anh thấy ở page Mã kho/Anh Huyến
--  vẫn còn hàng trống chưa có mã."
--
--  LỖ HỔNG THỨ HAI, khác lỗ hổng ngày 25/08 buổi sáng.
--  Buổi sáng vá: da_noi_item_matcode → "PrDetail"."matCode".
--  Nhưng còn một mắt xích TRƯỚC đó chưa nối:
--
--      da_cap_ma_de_xuat.ma_chot   ──✗──>   da_noi_item_matcode.mat_code
--      (nơi người DUYỆT ghi vào)            (nơi bước đẩy ĐỌC ra)
--
--  Đo được: 095 có 350 mã ma_chot, trong đó 19 mã dòng bảng nối TỒN TẠI nhưng
--  mat_code vẫn NULL. Bước đẩy đọc mat_code nên không thấy chúng → 19 dòng PR
--  trống mã dù người đã duyệt xong.
--
--  Chỉ đụng dòng trang_thai='DA-DUYET'. Không tự chốt hộ ai.
--
--  Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/scripts/dong_bo_ma_chot_20260825.sql
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

-- ─── Chốt 1: mã sắp đồng bộ phải CÓ THẬT trong sổ ─────────────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM da_cap_ma_de_xuat x
   WHERE x.trang_thai='DA-DUYET' AND x.ma_chot IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode"=x.ma_chot);
  IF n>0 THEN RAISE EXCEPTION 'HUỶ: % mã đã duyệt KHÔNG có trong sổ MatCode', n; END IF;
END $$;

-- ─── Chốt 2: không ghi đè mã khác đang có ─────────────────────────────────
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM da_cap_ma_de_xuat x JOIN da_noi_item_matcode n2
      ON n2.du_an=x.du_an AND n2.item=x.item
   WHERE x.trang_thai='DA-DUYET' AND x.ma_chot IS NOT NULL
     AND n2.mat_code IS NOT NULL AND n2.mat_code <> x.ma_chot;
  IF n>0 THEN
    RAISE EXCEPTION 'HUỶ: % dòng bảng nối đang mang mã KHÁC với mã đã duyệt — phải xem tay', n;
  END IF;
END $$;

-- ─── Đồng bộ ma_chot → bảng nối ───────────────────────────────────────────
-- ket_qua PHẢI đổi sang 'CAP-MOI' cùng lúc, không được COALESCE giữ giá trị cũ.
-- Ràng buộc da_noi_chinh_thuc_phai_co_ma bắt: ket_qua ∈ {NOI-DUY-NHAT, CAP-MOI}
-- ĐÚNG BẰNG (mat_code IS NOT NULL). Giữ 'CHUA-CO-MA' mà điền mã là vi phạm —
-- và đúng là nó đã chặn tôi ở lần chạy đầu, chặn đúng.
UPDATE da_noi_item_matcode n
   SET mat_code = x.ma_chot,
       ket_qua  = 'CAP-MOI'
  FROM da_cap_ma_de_xuat x
 WHERE n.du_an = x.du_an AND n.item = x.item
   AND x.trang_thai = 'DA-DUYET' AND x.ma_chot IS NOT NULL
   AND n.mat_code IS NULL;

-- Dòng nào đã duyệt mà CHƯA CÓ trong bảng nối thì thêm mới.
INSERT INTO da_noi_item_matcode (du_an, item, mat_code, ket_qua)
SELECT x.du_an, x.item, x.ma_chot, 'CAP-MOI'
  FROM da_cap_ma_de_xuat x
 WHERE x.trang_thai='DA-DUYET' AND x.ma_chot IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM da_noi_item_matcode n
                    WHERE n.du_an=x.du_an AND n.item=x.item)
ON CONFLICT DO NOTHING;

-- ─── Kiểm trong giao dịch ─────────────────────────────────────────────────
DO $$
DECLARE r RECORD; sot int;
BEGIN
  SELECT count(*) INTO sot FROM da_cap_ma_de_xuat x
   WHERE x.trang_thai='DA-DUYET' AND x.ma_chot IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM da_noi_item_matcode n
                      WHERE n.du_an=x.du_an AND n.item=x.item AND n.mat_code=x.ma_chot);
  IF sot>0 THEN RAISE EXCEPTION 'HUỶ: còn % mã đã duyệt chưa vào bảng nối', sot; END IF;
  FOR r IN SELECT du_an, count(*) n FROM da_noi_item_matcode
            WHERE mat_code IS NOT NULL GROUP BY 1 ORDER BY 1
  LOOP RAISE NOTICE 'bảng nối %: % mã', r.du_an, r.n; END LOOP;
END $$;

COMMIT;
