-- ddl_thanh_toan_chi_tiet_20260827.sql
--
-- Tầng SOẠN cho bước 6 Thanh toán, theo phương án ③ anh Hưng chốt 27/08/2026:
--   PaymentSchedule           = sổ chính thức (phần đầu hồ sơ, đã kiểm chéo số–chữ)
--   da_thanh_toan_chi_tiet    = dòng bóc từ bảng chi tiết, KÈM MỨC TIN CẬY
--
-- VÌ SAO KHÔNG NẠP THẲNG DÒNG CHI TIẾT VÀO SỔ CHÍNH
-- Bóc thử 24 giấy đề nghị: chỉ 4/10 hồ sơ có tổng dòng KHỚP tổng hồ sơ. Sai thật:
-- hồ sơ Ngọc Hiếu bắt 2/3 dòng (dòng 090 bị OCR đọc thành "#5222"), hồ sơ Quang Thịnh
-- Phát bắt trùng một dòng nên tổng gấp đôi. Đưa số đó vào sổ chính là đưa tiền sai vào.
-- Giữ lại ở tầng soạn, ghi rõ hồ sơ nào tổng dòng khớp — để người soát biết tin cái nào.
--
-- Đường lùi: DROP TABLE da_thanh_toan_chi_tiet; (bảng mới, không ai phụ thuộc)

BEGIN;

CREATE TABLE IF NOT EXISTS da_thanh_toan_chi_tiet (
  id            bigserial PRIMARY KEY,
  nguon_tep     text    NOT NULL,          -- đường dẫn tệp gốc, để truy ngược
  ten_tep       text    NOT NULL,
  du_an         text,                      -- mã dự án của DÒNG, trống nếu dòng không ghi
  so_hoa_don    text,
  mo_ta         text,
  so_tien       numeric NOT NULL,
  -- Mức tin cậy tính ở MỨC HỒ SƠ, không ở mức dòng: một dòng đọc đúng nằm trong hồ sơ
  -- có tổng lệch thì vẫn chưa chắc đủ dòng, nên cả hồ sơ phải bị coi là chưa soát.
  tong_dong_khop boolean NOT NULL,         -- tổng các dòng có bằng tổng hồ sơ không
  doi_chieu_tong text   NOT NULL,          -- KHỚP · LỆCH · CHỈ CÓ BẰNG SỐ · …
  nap_luc       timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS da_ttct_tep_idx  ON da_thanh_toan_chi_tiet (nguon_tep);
CREATE INDEX IF NOT EXISTS da_ttct_duan_idx ON da_thanh_toan_chi_tiet (du_an);

COMMENT ON TABLE da_thanh_toan_chi_tiet IS
  'Dòng bóc từ bảng chi tiết của Giấy đề nghị thanh toán (BM QT19-TC-01). TẦNG SOẠN — '
  'chỉ tin dòng thuộc hồ sơ có tong_dong_khop = true. Sổ chính là PaymentSchedule.';

COMMIT;
