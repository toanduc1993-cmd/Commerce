-- sua_trang_thai_hopdong_20260828.sql
--
-- CĂN CỨ: anh Hưng, 28/08/2026 — "Trên thực tế, tất cả những gì đã có hợp đồng thì đều
-- đã được thực hiện xong đến bước nhập kho."
--
-- 592/592 dòng hợp đồng đang mang status='PENDING' — đó là giá trị MẶC ĐỊNH của bộ nạp,
-- không phải trạng thái thật. Để nguyên là màn hình nói với anh điều anh biết là sai.
--
-- CHỈ ĐỔI TRẠNG THÁI. KHÔNG đụng deliveredQty, deliveredWeight, arrivedDate,
-- qcInvitationDate — đó là những con số phải lấy từ PHIẾU NHẬP KHO thật (rổ
-- 09-NGHIEM-THU và các hồ sơ ghép của chị Ngần), chưa nạp. Suy chúng từ một câu nói
-- là biến lời khẳng định thành số liệu, hai thứ khác nhau.
--
-- Ghi rõ NGUỒN của trạng thái vào notes để sau này phân biệt được dòng nào có chứng từ
-- nhập kho thật, dòng nào mới chỉ có lời xác nhận.
--
-- Đường lùi: UPDATE "ContractDetail" SET status='PENDING' WHERE notes LIKE '%TT-THEO-LOI-XAC-NHAN%';

BEGIN;

UPDATE "ContractDetail"
   SET status = 'COMPLETED',
       notes  = left(coalesce(notes, ''), 1700)
              || ' | TT-THEO-LOI-XAC-NHAN: anh Hưng xác nhận 28/08/2026 rằng mọi hợp đồng '
              || 'đã thực hiện xong đến bước nhập kho. Số lượng giao và ngày về kho CHƯA có '
              || 'chứng từ, để trống chờ phiếu nhập kho.'
 WHERE status = 'PENDING';

DO $$
DECLARE n int; m int;
BEGIN
  SELECT count(*) INTO n FROM "ContractDetail" WHERE status = 'COMPLETED';
  SELECT count(*) INTO m FROM "ContractDetail" WHERE "deliveredQty" > 0 OR "arrivedDate" IS NOT NULL;
  RAISE NOTICE 'COMPLETED: % dòng · có số giao/ngày về (phải = 0): %', n, m;
  IF m <> 0 THEN RAISE EXCEPTION 'Chốt hỏng: không được điền số giao khi chưa có chứng từ'; END IF;
END $$;

COMMIT;
