-- ============================================================================
-- Nối NHU CẦU (PrDetail) ↔ BÁO GIÁ (BidQuoteItem) — module 2. 18/08/2026.
-- Chạy lại nhiều lần không hỏng (ON CONFLICT DO NOTHING trên khoá duy nhất).
--
-- ĐÃ BỎ so với thiết kế ban đầu, vì vòng phản biện bác bỏ:
--  · Bậc 1B "ưu tiên dòng CÓ quy cách" để gỡ mã đa nghĩa — chọn SAI bản PR 15/15 ca.
--    Hai bản không phải nhập trùng mà là hai PHIÊN BẢN khác nhau (số lượng khác nhau);
--    giá sẽ dính vào bản CŨ còn bản MỚI nằm lại vĩnh viễn trong "chưa có giá".
--    => mã đa nghĩa thì KHÔNG NỐI, để người quyết.
--  · Lọc rác theo "itemCode chỉ là số" — xoá oan 4 gói thầu THẬT (gói sơn, gói kẹp sàn)
--    chỉ vì NCC đánh số thứ tự 1,2,3 ở cột mã. => chỉ loại khi mã là số VÀ dòng
--    không có báo giá kèm theo.
--  · Chặn cứng khi lệch mác — đo thật thì phần lớn là khác cách ghi. => vẫn nối, gắn cờ.
-- ============================================================================
BEGIN;

WITH bg AS (
  SELECT i.id AS bid, vt_ma(i."itemCode") AS k, a."projectId" AS proj, vt_ma(i.grade) AS g
  FROM "BidQuoteItem" i
  JOIN "BidAnalysis" a ON a.id = i."bidId"
  WHERE i."itemCode" IS NOT NULL
    AND length(btrim(i."itemCode")) <= 40                    -- câu văn chân biểu mẫu
    AND btrim(i."itemCode") !~ '^[IVXLC]+$'                  -- số La Mã: tiêu đề mục
    AND NOT (                                                -- số thứ tự, NHƯNG giữ lại nếu có giá
          btrim(i."itemCode") ~ '^[0-9]+([.][0-9]+)?$'
      AND NOT EXISTS (SELECT 1 FROM "BidQuoteOffer" o WHERE o."itemId" = i.id)
    )
    AND vt_ma(i."itemCode") IS NOT NULL
),
nc AS (
  SELECT d.id AS pid, vt_ma(d."itemCode") AS k, r."projectId" AS proj, vt_ma(d.grade) AS g
  FROM "PrDetail" d JOIN "PurchaseRequisition" r ON r.id = d."prId"
),
-- BẬC 1 — mã trùng, CÙNG dự án. Bắt buộc cùng dự án: 2.101 dòng mang mã ngắn
-- (A-1, B-18) trùng chéo giữa các dự án nên mã một mình không phải khoá.
t1 AS (
  SELECT bg.bid, nc.pid, (nc.g IS NOT NULL AND bg.g IS NOT NULL AND nc.g <> bg.g) AS lech
  FROM bg JOIN nc ON nc.k = bg.k AND nc.proj = bg.proj
  WHERE bg.proj IS NOT NULL
),
t1_duynhat AS (
  SELECT * FROM t1 WHERE bid IN (SELECT bid FROM t1 GROUP BY bid HAVING count(*) = 1)
),
-- BẬC 1B — đợt báo giá chưa gắn dự án (15/251 đợt). Không có dự án để ràng buộc nên
-- yêu cầu chặt hơn: mã phải ra duy nhất MỘT dòng trên TOÀN hệ.
t1b AS (
  SELECT bg.bid, nc.pid, (nc.g IS NOT NULL AND bg.g IS NOT NULL AND nc.g <> bg.g) AS lech
  FROM bg JOIN nc ON nc.k = bg.k
  WHERE bg.proj IS NULL
),
t1b_duynhat AS (
  SELECT * FROM t1b WHERE bid IN (SELECT bid FROM t1b GROUP BY bid HAVING count(*) = 1)
)
INSERT INTO "PrQuoteLink" ("prDetailId","bidQuoteItemId","tier","gradeMismatch")
SELECT pid, bid, 'MA_CUNG_DU_AN',  lech FROM t1_duynhat
UNION ALL
SELECT pid, bid, 'MA_THIEU_DU_AN', lech FROM t1b_duynhat
ON CONFLICT ("prDetailId","bidQuoteItemId") DO NOTHING;

DO $$
DECLARE n int; n1 int; n1b int; nl int; np int;
BEGIN
  SELECT count(*) INTO n   FROM "PrQuoteLink";
  SELECT count(*) INTO n1  FROM "PrQuoteLink" WHERE tier = 'MA_CUNG_DU_AN';
  SELECT count(*) INTO n1b FROM "PrQuoteLink" WHERE tier = 'MA_THIEU_DU_AN';
  SELECT count(*) INTO nl  FROM "PrQuoteLink" WHERE "gradeMismatch";
  SELECT count(DISTINCT "prDetailId") INTO np FROM "PrQuoteLink";
  RAISE NOTICE 'Nối: % (cùng dự án %, thiếu dự án %) · cảnh báo lệch mác % · phủ % dòng nhu cầu',
    n, n1, n1b, nl, np;
END $$;

COMMIT;
