-- =====================================================================
-- CHỐT TỰ ĐIỀN MÃ HỆ THỐNG — mọi đường ghi đều đi qua từ điển "MatCodeMap"
--
-- Vì sao cần: ngoài 3 script nạp, còn HAI ĐƯỜNG GHI SỐNG tạo dòng Inventory —
--   backend/src/controllers/inventoryCheckController.js:116 importStock
--   backend/src/controllers/poController.js:186 tx.inventory.create
-- Nối từng script không bịt được hai chỗ đó. Cài luật vào mã nguồn JS thì lại
-- sinh ra bản sao thứ hai của luật, dễ trôi lệch — đúng thứ đang cố tránh.
-- Để CSDL tự tra từ điển là cách duy nhất giữ MỘT nguồn sự thật.
--
-- Mã nào chưa có trong từ điển -> cột mới để NULL. NULL là trạng thái THẤY ĐƯỢC
-- (đếm được, lọc được), không phải sai âm thầm.
--
-- Chạy thử : psql ... -f chot_dien_ma_he_thong_20260820.sql   (kết thúc ROLLBACK)
-- Ghi thật : sed 's/^ROLLBACK;/COMMIT;/' rồi chạy lại
-- Đường lui: DROP TRIGGER ... ; DROP FUNCTION dien_ma_he_thong_matcode() ...
-- =====================================================================
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

CREATE OR REPLACE FUNCTION dien_ma_he_thong_matcode() RETURNS trigger AS $$
BEGIN
  IF NEW."matCode" IS NULL THEN
    NEW."matCodeMoi" := NULL;
  ELSIF TG_OP = 'INSERT'
     OR NEW."matCode" IS DISTINCT FROM OLD."matCode"
     OR NEW."matCodeMoi" IS NULL THEN
    SELECT m."maMoi" INTO NEW."matCodeMoi" FROM "MatCodeMap" m WHERE m."maCu" = NEW."matCode";
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION dien_ma_he_thong_itemcode() RETURNS trigger AS $$
BEGIN
  IF NEW."itemCode" IS NULL THEN
    NEW."itemCodeMoi" := NULL;
  ELSIF TG_OP = 'INSERT'
     OR NEW."itemCode" IS DISTINCT FROM OLD."itemCode"
     OR NEW."itemCodeMoi" IS NULL THEN
    SELECT m."maMoi" INTO NEW."itemCodeMoi" FROM "MatCodeMap" m WHERE m."maCu" = NEW."itemCode";
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "MatCode_dien_ma_moi"           ON "MatCode";
DROP TRIGGER IF EXISTS "PrDetail_dien_ma_moi"          ON "PrDetail";
DROP TRIGGER IF EXISTS "AccountingInbound_dien_ma_moi" ON "AccountingInbound";
DROP TRIGGER IF EXISTS "Inventory_dien_ma_moi"         ON "Inventory";

CREATE TRIGGER "MatCode_dien_ma_moi"           BEFORE INSERT OR UPDATE OF "matCode"
  ON "MatCode"           FOR EACH ROW EXECUTE FUNCTION dien_ma_he_thong_matcode();
CREATE TRIGGER "PrDetail_dien_ma_moi"          BEFORE INSERT OR UPDATE OF "matCode"
  ON "PrDetail"          FOR EACH ROW EXECUTE FUNCTION dien_ma_he_thong_matcode();
CREATE TRIGGER "AccountingInbound_dien_ma_moi" BEFORE INSERT OR UPDATE OF "matCode"
  ON "AccountingInbound" FOR EACH ROW EXECUTE FUNCTION dien_ma_he_thong_matcode();
CREATE TRIGGER "Inventory_dien_ma_moi"         BEFORE INSERT OR UPDATE OF "itemCode"
  ON "Inventory"         FOR EACH ROW EXECUTE FUNCTION dien_ma_he_thong_itemcode();

-- ---------- tự thử: bốn tình huống, mỗi tình huống phải ra đúng ----------
DO $$
DECLARE v text; n int;
BEGIN
  -- 1. chèn mã CÓ trong từ điển -> phải tự điền
  INSERT INTO "Inventory"("id","itemCode","itemName","uom","onHandQty","updatedAt")
    VALUES ('thu-chot-1','VLC.P010.202','thử chốt','Kg',0,now());
  SELECT "itemCodeMoi" INTO v FROM "Inventory" WHERE id='thu-chot-1';
  IF v IS DISTINCT FROM 'VLC-P010-202' THEN
    RAISE EXCEPTION 'chốt KHÔNG điền: được %, chờ VLC-P010-202', v; END IF;
  RAISE NOTICE '  1/4 chèn mã có sẵn      -> % ✓', v;

  -- 2. chèn mã KHÔNG có trong từ điển -> phải để NULL, không đoán
  INSERT INTO "Inventory"("id","itemCode","itemName","uom","onHandQty","updatedAt")
    VALUES ('thu-chot-2','ZZZ.KHONG.CO','thử chốt','Kg',0,now());
  SELECT "itemCodeMoi" INTO v FROM "Inventory" WHERE id='thu-chot-2';
  IF v IS NOT NULL THEN RAISE EXCEPTION 'chốt tự bịa mã: %', v; END IF;
  RAISE NOTICE '  2/4 chèn mã lạ          -> NULL ✓ (không đoán)';

  -- 3. đổi mã cũ -> mã mới phải đổi theo
  -- (mã thử phải THỰC SỰ có trong từ điển; 5 mã sổ cấp mã DA còn ở trạng thái
  --  DE-XUAT nên CHƯA vào từ điển, dùng chúng làm mã thử sẽ ra NULL và báo sai)
  UPDATE "Inventory" SET "itemCode"='BAH.AMUA.001' WHERE id='thu-chot-2';
  SELECT "itemCodeMoi" INTO v FROM "Inventory" WHERE id='thu-chot-2';
  IF v IS DISTINCT FROM 'BAH-AMUA-001' THEN
    RAISE EXCEPTION 'chốt không đổi theo: %', v; END IF;
  RAISE NOTICE '  3/4 đổi mã cũ           -> % ✓', v;

  -- 4. chèn vào AccountingInbound -> chốt thứ hai cũng phải cắn
  INSERT INTO "AccountingInbound"("docNo","docDate","matCode","qty","amount")
    VALUES ('THU-CHOT', now(), 'BL.BULO.008', 1, 0);
  SELECT "matCodeMoi" INTO v FROM "AccountingInbound" WHERE "docNo"='THU-CHOT';
  IF v IS DISTINCT FROM 'BL-BULO-008' THEN
    RAISE EXCEPTION 'chốt AccountingInbound không điền: %', v; END IF;
  RAISE NOTICE '  4/4 chèn dòng kế toán   -> % ✓', v;

  DELETE FROM "Inventory" WHERE id IN ('thu-chot-1','thu-chot-2');
  DELETE FROM "AccountingInbound" WHERE "docNo"='THU-CHOT';
  SELECT count(*) INTO n FROM "Inventory" WHERE id LIKE 'thu-chot-%';
  IF n <> 0 THEN RAISE EXCEPTION 'chưa dọn sạch dòng thử'; END IF;
  RAISE NOTICE '  đã dọn sạch dòng thử';
END $$;

-- ---------- mốc phải không đổi ----------
DO $$
DECLARE a int; b int; c int; d int;
BEGIN
  SELECT count(*) INTO a FROM "MatCode";
  SELECT count(*) INTO b FROM "Inventory";
  SELECT count(*) INTO c FROM "PrDetail";
  SELECT count(*) INTO d FROM "AccountingInbound";
  IF (a,b,c,d) IS DISTINCT FROM (2494,2147,6052,16576) THEN
    RAISE EXCEPTION 'mốc đổi: % % % %', a,b,c,d; END IF;
  RAISE NOTICE '  mốc không đổi: 2494 / 2147 / 6052 / 16576';
END $$;

\echo '>>> 4 phép tự thử ĐẠT'
ROLLBACK;
