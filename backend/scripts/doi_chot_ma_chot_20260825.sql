-- ═══════════════════════════════════════════════════════════════════════════
--  doi_chot_ma_chot_20260825.sql — ĐỔI CHỐT "ĐÚNG KHUÔN" THÀNH "CÓ THẬT TRONG SỔ"
--
--  Ràng buộc cũ:
--      da_cap_ma_dung_khuon  CHECK (ma_chot ~ '^[A-Z]{2,4}\.[A-Z0-9]{2,6}\.[0-9]+$')
--
--  Nó chặn máy chốt mã VLC.P001.I003 — một mã CÓ THẬT trong sổ, biến thể inox.
--  Đo trên toàn sổ 10.063 mã: 1.711 mã (17%) KHÔNG khớp khuôn này.
--        810 mã không đúng ba đoạn      BL.BINOX.012.25
--        653 mã đuôi chữ+số             BAH.TNCM.M1 · VLC.P001.I003
--        247 mã dạng khác               BL.BLLK.3/4X3
--          1 mã không có dấu chấm       CONVGB
--  Thử nới khuôn: nới đến đâu vẫn trượt 67 mã thật (có dấu cách "BL.VT1/4.1 1/2",
--  có chữ Ð của bản mojibake "COC.K38Ð.78"). Khuôn chữ là CÔNG CỤ SAI cho dữ
--  liệu này — sổ mã là dữ liệu lịch sử có thật, không phải dữ liệu do ta đặt luật.
--
--  Bất biến ĐÚNG không phải "đúng khuôn" mà là "mã chốt phải CÓ THẬT trong sổ".
--  Chốt mới mạnh hơn chốt cũ: khuôn đúng mà mã không tồn tại thì vẫn là rác,
--  còn khuôn lạ mà mã có thật thì hoàn toàn hợp lệ.
--
--  Dùng CONSTRAINT TRIGGER DEFERRABLE INITIALLY DEFERRED, kiểm lúc COMMIT —
--  để quy trình "đúc mã mới → ghi vào MatCode → chốt vào bảng đề xuất" chạy
--  trong cùng một giao dịch không bị chặn vì thứ tự câu lệnh.
--
--  Chạy: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/scripts/doi_chot_ma_chot_20260825.sql
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

ALTER TABLE da_cap_ma_de_xuat DROP CONSTRAINT IF EXISTS da_cap_ma_dung_khuon;

CREATE OR REPLACE FUNCTION da_cap_ma_kiem_ma_chot() RETURNS trigger AS $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n
    FROM da_cap_ma_de_xuat x
   WHERE x.ma_chot IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = x.ma_chot);
  IF n > 0 THEN
    RAISE EXCEPTION 'HUỶ: % dòng chốt mã KHÔNG có thật trong sổ MatCode', n;
  END IF;
  RETURN NULL;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS da_cap_ma_chot_phai_co_that ON da_cap_ma_de_xuat;
CREATE CONSTRAINT TRIGGER da_cap_ma_chot_phai_co_that
  AFTER INSERT OR UPDATE ON da_cap_ma_de_xuat
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION da_cap_ma_kiem_ma_chot();

-- Kiểm ngay trên dữ liệu đang có: mọi mã đã chốt phải có thật.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM da_cap_ma_de_xuat x
   WHERE x.ma_chot IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM "MatCode" m WHERE m."matCode" = x.ma_chot);
  IF n > 0 THEN RAISE EXCEPTION 'HUỶ: dữ liệu đang có đã vi phạm — % mã chốt không tồn tại', n; END IF;
  RAISE NOTICE 'chốt mới đã bật · dữ liệu đang có sạch';
END $$;

COMMIT;
