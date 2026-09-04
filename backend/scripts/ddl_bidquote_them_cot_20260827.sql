-- ddl_bidquote_them_cot_20260827.sql
--
-- VÌ SAO
-- Anh Hưng chốt phương án ③ ngày 27/08/2026: BidAnalysis là sổ chính thức, cụm da_*
-- là nơi soạn và soát. Đẩy 1.287 dòng chào giá từ da_bao_gia_chi_tiet sang thì ba
-- thông tin NGHIỆP VỤ dưới đây không có chỗ chứa ở BidQuoteOffer — mất chúng là làm
-- sống lại đúng ba lỗi mà bản rà soát 13/08/2026 đã nêu:
--     §4.2  không quy về cùng đơn vị tính  → cần co_so
--     §4.3  so chéo loại tiền, "lỗi nặng"  → cần biết cơ sở tính đi kèm loại tiền
--     §4.4  không xác định trước/sau VAT   → cần truoc_vat
-- Thêm xep_hang vì đó là thứ hạng PHÒNG TM TỰ CHẤM, dữ liệu của người, không phải
-- máy suy ra — mất đi là mất chứng cứ đối chứng.
--
-- KHÔNG chạy prisma migrate (luật anh Hưng). Dựng bằng psql, y như đợt nạp 22/08.
-- Cả ba cột đều CHO PHÉP RỖNG: 1.287 dòng nguồn chỉ có co_so ở 646 dòng, truoc_vat ở
-- 487 dòng. Rỗng nghĩa là "sheet gốc không ghi", KHÔNG phải 0 hay false.
--
-- Đường lùi: ALTER TABLE "BidQuoteOffer" DROP COLUMN ... (cột rỗng được, bỏ vô hại).
-- Sao lưu trước: backups/truoc_them_cot_bidquote_20260827_1809.sql.gz

BEGIN;

ALTER TABLE "BidQuoteOffer"
  ADD COLUMN IF NOT EXISTS "priceBasis" text,      -- KG · PSC · CIF (cơ sở tính đơn giá)
  ADD COLUMN IF NOT EXISTS "beforeVat"  boolean,   -- true = giá chưa gồm VAT · NULL = sheet không ghi
  ADD COLUMN IF NOT EXISTS "tmRank"     integer;   -- thứ hạng phòng Thương mại tự chấm

COMMENT ON COLUMN "BidQuoteOffer"."priceBasis" IS
  'Cơ sở tính đơn giá: KG/PSC/CIF. Chỉ được so giá TRONG CÙNG một cơ sở.';
COMMENT ON COLUMN "BidQuoteOffer"."beforeVat" IS
  'true = giá chưa gồm VAT. NULL = sheet gốc không ghi, KHÔNG suy ra false.';
COMMENT ON COLUMN "BidQuoteOffer"."tmRank" IS
  'Thứ hạng do phòng Thương mại tự chấm trên tracker. Giữ để đối chứng, máy không sửa.';

-- Chốt an toàn: ba cột phải tồn tại và phải cho rỗng.
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'BidQuoteOffer'
     AND column_name IN ('priceBasis','beforeVat','tmRank')
     AND is_nullable = 'YES';
  IF n <> 3 THEN
    RAISE EXCEPTION 'Chốt an toàn hỏng: cần 3 cột cho phép rỗng, đếm được %', n;
  END IF;
END $$;

COMMIT;
