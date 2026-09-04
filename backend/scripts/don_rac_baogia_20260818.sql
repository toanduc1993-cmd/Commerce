-- Dọn dòng RÁC trong "BidQuoteItem" — chữ chân biểu mẫu bị bóc nhầm vào cột mã vật tư.
-- Lệnh anh Hưng 18/08: "phần nào thiếu thông tin em loại ra khỏi cơ sở dữ liệu luôn".
--
-- GIỮ LẠI dòng nào CÓ báo giá kèm theo, dù mã trông như rác. Vòng phản biện đã chứng minh
-- bộ lọc thô xoá oan 4 GÓI THẦU THẬT (gói sơn, gói kẹp sàn) chỉ vì nhà cung cấp đánh số
-- thứ tự 1,2,3 ở cột mã. 12 dòng như vậy được giữ.
BEGIN;

DROP TABLE IF EXISTS "_backup_BidQuoteItem_rac_20260818";
CREATE TABLE "_backup_BidQuoteItem_rac_20260818" AS
SELECT i.* FROM "BidQuoteItem" i
WHERE (i."itemCode" IS NULL OR btrim(i."itemCode")=''
    OR btrim(i."itemCode") ~ '^[IVXLC]+$'
    OR btrim(i."itemCode") ~ '^[0-9]+([.][0-9]+)?$'
    OR length(btrim(i."itemCode")) > 40)
  AND NOT EXISTS (SELECT 1 FROM "BidQuoteOffer" o WHERE o."itemId" = i.id);

DELETE FROM "BidQuoteItem" i
WHERE (i."itemCode" IS NULL OR btrim(i."itemCode")=''
    OR btrim(i."itemCode") ~ '^[IVXLC]+$'
    OR btrim(i."itemCode") ~ '^[0-9]+([.][0-9]+)?$'
    OR length(btrim(i."itemCode")) > 40)
  AND NOT EXISTS (SELECT 1 FROM "BidQuoteOffer" o WHERE o."itemId" = i.id);

DO $$
DECLARE n_bk int; n_con int; n_lk int;
BEGIN
  SELECT count(*) INTO n_bk  FROM "_backup_BidQuoteItem_rac_20260818";
  SELECT count(*) INTO n_con FROM "BidQuoteItem";
  SELECT count(*) INTO n_lk  FROM "PrQuoteLink";
  IF n_bk <> 410 THEN RAISE EXCEPTION 'DUNG: chup % dong (cho 410)', n_bk; END IF;
  IF n_con <> 1778 THEN RAISE EXCEPTION 'DUNG: con % dong (cho 1778)', n_con; END IF;
  IF n_lk <> 1539 THEN RAISE EXCEPTION 'DUNG: PrQuoteLink con % (cho 1539 - khong duoc mat)', n_lk; END IF;
  RAISE NOTICE 'DAT: xoa % dong rac, con % dong, PrQuoteLink nguyen % lien ket', n_bk, n_con, n_lk;
END $$;

COMMIT;
