-- ═══════════════════════════════════════════════════════════════════════════
-- NGUỒN 5 — MÃ THỐNG NHẤT                                     24/08/2026
-- ═══════════════════════════════════════════════════════════════════════════
-- Lệnh anh Hưng: bốn nguồn logic cấp mã đang chạy song song, dựng nguồn thứ 5
-- sửa lỗi của cả bốn, giữ thế mạnh từng nguồn, phủ 100% vật tư, và tra ngược
-- được về BẤT KỲ nguồn nào đã có mã.
--
-- BỐN NGUỒN VÀ ĐIỂM MẠNH / YẾU (đo trên dữ liệu thật):
--   1 anh Huyến  VLC.P008.001   9.653 mã · ngắn, ổn định, có sổ
--                               · YẾU: mờ nghĩa, 74% không tên, cụm trùng nghĩa
--   2 Kế toán    dùng mã Huyến + 139 mã BT.xxxxx riêng cho máy móc dụng cụ
--                               · MẠNH: tên chuẩn hoá đọc được, có đơn vị tính
--                               · YẾU: khuôn BT.<tài sản> chỉ 2 đoạn, lệch hệ
--   3 PR kỹ thuật VLC-PL10x2000x12000-SS400
--                               · MẠNH: TỰ MÔ TẢ, suy thẳng từ quy cách, không cần sổ
--                               · YẾU: 1–5 đoạn, lẫn tiếng Việt và khoảng trắng
--   4 Sổ DA      như Huyến + căn cứ, người cấp, ngày, trạng thái DE-XUAT
--                               · MẠNH: có VẾT KIỂM TOÁN
--                               · YẾU: thủ công
--
-- NGUỒN 5 LẤY GÌ:
--   · VÂN TAY VẬT TƯ (từ nguồn 3) — <LOẠI>|<CỠ>|<MÁC>|<VẬT LIỆU>, suy TẤT ĐỊNH
--     từ quy cách nên phủ 100% và không cần sổ để tính.
--   · Mã hệ thống ngắn (từ nguồn 1) — giữ khuôn PREFIX.CỤM.SỐ đang dùng, không
--     đẻ khuôn thứ ba.
--   · Tên chuẩn hoá (từ nguồn 2).
--   · Vết kiểm toán (từ nguồn 4) — nguồn nào cấp, khi nào, căn cứ gì.
--
-- SỬA ĐƯỢC LỖI GÌ: vân tay giống nhau ⇒ CÙNG một vật tư. Nhờ đó phát hiện được
-- các mã trùng nghĩa mà bốn nguồn cũ tự sinh ra (đo thật: 110 vật tư đang mang
-- 270 mã khác nhau) — thứ mà không nguồn nào tự thấy được.
-- ═══════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP on
BEGIN;

CREATE TABLE IF NOT EXISTS ma_thong_nhat (
  van_tay        text NOT NULL,          -- <LOẠI>|<CỠ>|<MÁC>|<VẬT LIỆU>
  loai           text NOT NULL,
  co             text,
  mac            text,
  vat_lieu       text,                   -- THEP | INOX | MAKEM
  ten_chuan      text,                   -- tên chuẩn hoá, ưu tiên tên kế toán
  ma_he_thong    text,                   -- mã đại diện, chọn trong các mã cùng vân tay
  nap_luc        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (van_tay)
);

-- Một vân tay có thể ứng nhiều mã ở nhiều nguồn — đây là chỗ TRA NGƯỢC.
CREATE TABLE IF NOT EXISTS ma_thong_nhat_nguon (
  van_tay   text NOT NULL REFERENCES ma_thong_nhat(van_tay) ON DELETE CASCADE,
  nguon     text NOT NULL,               -- HUYEN | KETOAN | PR | SO_DA | ERP
  ma        text NOT NULL,               -- mã theo đúng khuôn của nguồn đó
  ten       text,
  ghi_chu   text,
  PRIMARY KEY (nguon, ma),
  CONSTRAINT mtn_nguon_hop_le CHECK (nguon IN ('HUYEN','KETOAN','PR','SO_DA','ERP'))
);

CREATE INDEX IF NOT EXISTS mtn_nguon_van_tay_idx ON ma_thong_nhat_nguon (van_tay);
CREATE INDEX IF NOT EXISTS mtn_nguon_ma_idx      ON ma_thong_nhat_nguon (ma);
CREATE INDEX IF NOT EXISTS mtn_loai_idx          ON ma_thong_nhat (loai, co);

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_tables WHERE tablename IN ('ma_thong_nhat','ma_thong_nhat_nguon')) <> 2
  THEN RAISE EXCEPTION 'DỪNG — chưa dựng đủ 2 bảng'; END IF;
  RAISE NOTICE 'ĐẠT — ma_thong_nhat + ma_thong_nhat_nguon sẵn sàng';
END $$;

COMMIT;
