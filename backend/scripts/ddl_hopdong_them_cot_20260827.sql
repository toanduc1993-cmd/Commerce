-- ddl_hopdong_them_cot_20260827.sql
--
-- VÌ SAO
-- Anh Hưng 27/08/2026: "Phần Hợp đồng anh không thấy hiện thông tin danh mục hàng hoá,
-- cái này là vô lý." Đo ra thì đúng: module 4 bày bảng "CHI TIẾT LINE ITEMS" với các cột
-- Mã VT · Tên · Profile · Mác · SL · KL · Đơn giá — nhưng MỌI Ô ĐỀU LÀ "—".
--
-- Hai nguyên nhân tách bạch:
--   1. ContractDetail KHÔNG CÓ trường chứa tên hàng, mã hàng, đơn vị tính. Nguồn OCR có
--      ten_vat_tu/description và don_vi/unit, nhưng không có chỗ đổ vào nên bị vứt.
--      Giao diện thì vẫn bày cột "Mã VT" và "Tên" — hứa thứ mô hình không lưu được.
--   2. Bộ nạp chỉ đọc 6 khoá kiểu Việt (contractQty, unitPriceNoVAT…) trong khi 80%
--      dòng nguồn dùng khoá kiểu Anh (quantity/qty, unitPrice, description, unit).
--      Vá ở đây là (1); (2) sửa trong nap_hop_dong_20260827.js.
--
-- Cả ba cột CHO PHÉP RỖNG — hợp đồng OCR ra thiếu trường là chuyện thường, rỗng nghĩa là
-- "chứng từ không ghi / máy không đọc được", không phải 0 hay chuỗi trống.
--
-- Đường lùi: ALTER TABLE "ContractDetail" DROP COLUMN "itemName", "uom", "itemCode";

BEGIN;

ALTER TABLE "ContractDetail"
  ADD COLUMN IF NOT EXISTS "itemName" text,   -- tên hàng hoá ghi trên hợp đồng
  ADD COLUMN IF NOT EXISTS "uom"      text,   -- đơn vị tính: Chai · Kg · Bộ · Cái…
  ADD COLUMN IF NOT EXISTS "itemCode" text;   -- mã vật tư nếu hợp đồng có ghi

COMMENT ON COLUMN "ContractDetail"."itemName" IS
  'Tên hàng hoá theo hợp đồng (ten_vat_tu/description/name ở nguồn OCR).';
COMMENT ON COLUMN "ContractDetail"."uom" IS
  'Đơn vị tính theo hợp đồng (don_vi/unit ở nguồn OCR).';
COMMENT ON COLUMN "ContractDetail"."itemCode" IS
  'Mã vật tư nếu hợp đồng ghi (ibsCode ở nguồn OCR). Không tự suy từ tên.';

DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM information_schema.columns
   WHERE table_name = 'ContractDetail'
     AND column_name IN ('itemName','uom','itemCode') AND is_nullable = 'YES';
  IF n <> 3 THEN RAISE EXCEPTION 'Chốt an toàn hỏng: cần 3 cột cho phép rỗng, đếm được %', n; END IF;
END $$;

COMMIT;
