-- =====================================================================
-- ĐỔI MÃ VẬT TƯ SANG GẠCH NỐI — B1 (sao lưu) + B3 (thêm cột) + B4 (đổ mã)
-- Lệnh anh Hưng 20/08/2026: "chạy tiếp B3-B7".
-- B1 KHÔNG bỏ qua dù anh không nhắc: sao lưu là điều kiện để có đường lui.
--
-- KHÔNG đổi bất kỳ cột mã nào đang chạy. Chỉ THÊM cột song song.
-- Cột dấu chấm vẫn là khoá NHẬN dữ liệu; cột gạch nối là khoá HIỂN THỊ/XUẤT.
--
-- CẤM ĐỤNG (vũ trụ mã khác, cùng hình dạng):
--   "Vendor"."code" 302 dòng · "PrDetail"."itemCode" 49 · "BidQuoteItem"."itemCode" 7
--
-- Chạy thử : psql ... -f doi_ma_b1_b4_20260820.sql        (kết thúc bằng ROLLBACK)
-- Ghi thật : sed 's/^ROLLBACK;/COMMIT;/' rồi chạy lại
-- Đường lui: ALTER TABLE ... DROP COLUMN  (tức thời, dữ liệu gốc chưa bị chạm)
-- =====================================================================
\set ON_ERROR_STOP on
BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';
SET LOCAL idle_in_transaction_session_timeout = '300s';

-- ---------- guard 0: không có phiên nào khác đang ghi ----------
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM pg_stat_activity
   WHERE datname = current_database() AND pid <> pg_backend_pid() AND state <> 'idle';
  IF n <> 0 THEN RAISE EXCEPTION 'có % phiên khác đang hoạt động — dừng', n; END IF;
END $$;

-- ---------- guard 1: mốc đầu vào phải đúng ----------
DO $$
DECLARE a int; b int; c int; d int; e int;
BEGIN
  SELECT count(*) INTO a FROM "MatCode";
  SELECT count(*) INTO b FROM "Inventory";
  SELECT count(*) INTO c FROM "PrDetail";
  SELECT count(*) INTO d FROM "AccountingInbound";
  SELECT count(*) INTO e FROM "MatCodeMap";
  IF (a,b,c,d,e) IS DISTINCT FROM (2494,2147,6052,16576,11266) THEN
    RAISE EXCEPTION 'mốc đầu vào lệch: MatCode=% Inventory=% PrDetail=% AccIn=% Map=%', a,b,c,d,e;
  END IF;
END $$;

-- ---------- guard 2: từ điển phủ đủ, không mã nào mồ côi ----------
DO $$
DECLARE n int;
BEGIN
  SELECT (SELECT count(*) FROM "MatCode" t
            WHERE NOT EXISTS (SELECT 1 FROM "MatCodeMap" m WHERE m."maCu"=t."matCode"))
       + (SELECT count(*) FROM "Inventory" t
            WHERE t."itemCode" IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM "MatCodeMap" m WHERE m."maCu"=t."itemCode"))
       + (SELECT count(*) FROM "PrDetail" t
            WHERE t."matCode" IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM "MatCodeMap" m WHERE m."maCu"=t."matCode"))
       + (SELECT count(*) FROM "AccountingInbound" t
            WHERE t."matCode" IS NOT NULL
              AND NOT EXISTS (SELECT 1 FROM "MatCodeMap" m WHERE m."maCu"=t."matCode"))
    INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'từ điển thủng: % dòng mã cũ không tra được', n; END IF;
END $$;

-- ============ B1 — SAO LƯU ============
CREATE TABLE "_backup_MatCode_doima_20260820"           AS SELECT * FROM "MatCode";
CREATE TABLE "_backup_Inventory_doima_20260820"         AS SELECT * FROM "Inventory";
CREATE TABLE "_backup_PrDetail_doima_20260820"          AS SELECT * FROM "PrDetail";
CREATE TABLE "_backup_AccountingInbound_doima_20260820" AS SELECT * FROM "AccountingInbound";

-- ============ B3 — THÊM CỘT (NULL mặc định: tức thời, không viết lại bảng) ============
ALTER TABLE "MatCode"           ADD COLUMN "matCodeMoi"  text;
ALTER TABLE "Inventory"         ADD COLUMN "itemCodeMoi" text;
ALTER TABLE "PrDetail"          ADD COLUMN "matCodeMoi"  text;
ALTER TABLE "AccountingInbound" ADD COLUMN "matCodeMoi"  text;

-- ============ B4 — ĐỔ MÃ MỚI ============
-- Thứ tự: MatCode → Inventory → PrDetail → AccountingInbound.
-- Hai bảng đầu là hai bảng DUY NHẤT có ràng buộc duy nhất trên cột mã
-- (MatCode.matCode là PK, Inventory có UNIQUE itemCode) — va chạm phải nổ ở đó,
-- trên 4.641 dòng rẻ tiền, chứ không nổ sau khi đã đụng 16.576 dòng kế toán.
DO $$
DECLARE n int;
BEGIN
  UPDATE "MatCode" t SET "matCodeMoi" = m."maMoi"
    FROM "MatCodeMap" m WHERE m."maCu" = t."matCode";
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2494 THEN RAISE EXCEPTION 'MatCode: ghi % dòng, chờ 2494', n; END IF;

  UPDATE "Inventory" t SET "itemCodeMoi" = m."maMoi"
    FROM "MatCodeMap" m WHERE m."maCu" = t."itemCode";
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2147 THEN RAISE EXCEPTION 'Inventory: ghi % dòng, chờ 2147', n; END IF;

  UPDATE "PrDetail" t SET "matCodeMoi" = m."maMoi"
    FROM "MatCodeMap" m WHERE m."maCu" = t."matCode";
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 128 THEN RAISE EXCEPTION 'PrDetail: ghi % dòng, chờ 128', n; END IF;

  UPDATE "AccountingInbound" t SET "matCodeMoi" = m."maMoi"
    FROM "MatCodeMap" m WHERE m."maCu" = t."matCode";
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 16576 THEN RAISE EXCEPTION 'AccountingInbound: ghi % dòng, chờ 16576', n; END IF;
END $$;

-- ---------- guard 3: không dòng nào rỗng / sai hình dạng ----------
DO $$
DECLARE n int;
BEGIN
  SELECT (SELECT count(*) FROM "MatCode"
            WHERE "matCodeMoi" IS NULL OR "matCodeMoi" = ''
               OR "matCodeMoi" !~ '^[A-Z0-9]+(-[A-Z0-9]*)*$')
       + (SELECT count(*) FROM "Inventory" WHERE "itemCode" IS NOT NULL
            AND (COALESCE("itemCodeMoi",'') = '' OR "itemCodeMoi" !~ '^[A-Z0-9]+(-[A-Z0-9]*)*$'))
       + (SELECT count(*) FROM "PrDetail" WHERE "matCode" IS NOT NULL
            AND (COALESCE("matCodeMoi",'') = '' OR "matCodeMoi" !~ '^[A-Z0-9]+(-[A-Z0-9]*)*$'))
       + (SELECT count(*) FROM "AccountingInbound" WHERE "matCode" IS NOT NULL
            AND (COALESCE("matCodeMoi",'') = '' OR "matCodeMoi" !~ '^[A-Z0-9]+(-[A-Z0-9]*)*$'))
    INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'có % dòng mã mới rỗng hoặc sai hình dạng', n; END IF;
END $$;

-- ---------- guard 4: gộp đúng 3 nhóm đã chốt, không hơn ----------
DO $$
DECLARE a int; b int; c int; d int;
BEGIN
  SELECT count(DISTINCT "matCodeMoi")  INTO a FROM "MatCode";
  SELECT count(DISTINCT "itemCodeMoi") INTO b FROM "Inventory";
  SELECT count(DISTINCT "matCodeMoi")  INTO c FROM "PrDetail" WHERE "matCode" IS NOT NULL;
  SELECT count(DISTINCT "matCodeMoi")  INTO d FROM "AccountingInbound" WHERE "matCode" IS NOT NULL;
  IF (a,b,c,d) IS DISTINCT FROM (2494,2147,52,8698) THEN
    RAISE EXCEPTION 'số mã phân biệt lệch: MatCode=% Inventory=% PrDetail=% AccIn=% (chờ 2494/2147/52/8698)', a,b,c,d;
  END IF;
END $$;

-- ---------- guard 5: tiền và lượng không đổi so với bản sao lưu ----------
DO $$
DECLARE dt numeric; dl numeric; dd int; dk numeric;
BEGIN
  SELECT (SELECT count(*) FROM "AccountingInbound") - (SELECT count(*) FROM "_backup_AccountingInbound_doima_20260820"),
         (SELECT round(sum(amount)::numeric,2) FROM "AccountingInbound") - (SELECT round(sum(amount)::numeric,2) FROM "_backup_AccountingInbound_doima_20260820"),
         (SELECT round(sum(qty)::numeric,4)    FROM "AccountingInbound") - (SELECT round(sum(qty)::numeric,4)    FROM "_backup_AccountingInbound_doima_20260820"),
         (SELECT round(sum("onHandValue")::numeric,2) FROM "MatCode") - (SELECT round(sum("onHandValue")::numeric,2) FROM "_backup_MatCode_doima_20260820")
    INTO dd, dt, dl, dk;
  IF (dd, dt, dl, dk) IS DISTINCT FROM (0, 0::numeric, 0::numeric, 0::numeric) THEN
    RAISE EXCEPTION 'số liệu đổi: d_dòng=% d_tiền=% d_lượng=% d_tồn=%', dd, dt, dl, dk;
  END IF;
END $$;

-- ---------- guard 6: không rò sang vũ trụ mã khác ----------
DO $$
DECLARE n int;
BEGIN
  SELECT (SELECT count(*) FROM "Vendor" v JOIN "MatCodeMap" m ON m."maMoi" = v.code)
       + (SELECT count(*) FROM "PrDetail" p JOIN "MatCodeMap" m ON m."maMoi" = p."itemCode")
       + (SELECT count(*) FROM "BidQuoteItem" b JOIN "MatCodeMap" m ON m."maMoi" = b."itemCode")
    INTO n;
  IF n <> 0 THEN RAISE EXCEPTION 'mã mới rò sang vũ trụ mã khác: % dòng', n; END IF;
END $$;

\echo '>>> tất cả guard ĐẠT'

ROLLBACK;
