-- ═══════════════════════════════════════════════════════════════════════════
--  nap_ngoai_le_cum_20260825.sql — NẠP SỔ NGOẠI LỆ GÁN CỤM
--
--  Mỗi dòng dưới đây là một vật tư KHÔNG có con số nào để suy ra cụm — chỉ nhận
--  ra được bằng từ khoá. Cụm đích đều ĐÃ TRA TRONG SỔ, không bịa: cột "ly_do"
--  ghi rõ mã mẫu đã đối chiếu.
--
--  Chữ trong cột "mau" viết THƯỜNG và BỎ DẤU — trình so khớp cũng bỏ dấu, để
--  "Cóc cáp", "CÓC CÁP", "cóc cáp" đều khớp cùng một dòng.
--
--  Nạp lại được: ON CONFLICT cập nhật.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

INSERT INTO ngoai_le_cum_vat_tu (mau, khop_o, cum, do_chac, ly_do, nguoi_dat) VALUES
  -- ── Phụ kiện chằng buộc, đóng kiện ─────────────────────────────────────
  ('coc cap',      'CA_HAI', 'VLP.CKCA', 'CHAC',      'sổ có "Cóc kẹp cáp phi 13" (VLP.CKCA)',        'may-25/08'),
  ('cap thep',     'CA_HAI', 'VTS.CLTH', 'CHAC',      'sổ có "Cáp thép lõi thép 22mm 6x29" (VTS.CLTH)','may-25/08'),
  ('tang do',      'CA_HAI', 'VLP.TDCA', 'CHAC',      'sổ có "Tăng đơ M12" (VLP.TDCA, 2 mã); BLTD chỉ 1 mã', 'may-25/08'),
  ('turnbuckle',   'CA_HAI', 'VLP.TDCA', 'CHAC',      'turnbuckle = tăng đơ, cùng cụm TDCA',          'may-25/08'),
  ('polyme belt',  'CA_HAI', 'VLP.DDVP', 'CHAC',      'sổ có "Dây đai vải Polyester 32mm" (VLP.DDVP)','may-25/08'),
  ('dai chang',    'CA_HAI', 'VLP.DDVP', 'CHAC',      'đai chằng = dây đai vải, cụm DDVP',            'may-25/08'),

  -- ── Chi tiết cơ khí nhỏ ────────────────────────────────────────────────
  ('chot che',     'CA_HAI', 'BL.CHCH',  'CHAC',      'sổ có "Chốt chẻ 3.2x25L" (BL.CHCH)',           'may-25/08'),
  ('cotter pin',   'CA_HAI', 'BL.CHCH',  'CHAC',      'cotter pin = chốt chẻ, cụm CHCH',              'may-25/08'),
  ('chot then',    'CA_HAI', 'BL.CHOTH', 'CHAC',      'sổ có "Chốt then D8x70" (BL.CHOTH)',           'may-25/08'),
  ('pin (straight',
                   'QUY_CACH','BL.CHOTH','CHAC',      'PIN straight ISO8752 = chốt trụ, cụm CHOTH',   'may-25/08'),
  ('then',         'TEN',    'VLP.THEN', 'CHAC',      'sổ có "Then 80x340 - thk 40" (VLP.THEN)',      'may-25/08'),
  ('lo xo',        'CA_HAI', 'VTS.LOXO', 'CHAC',      'sổ có "Lò xo 3x22x76" (VTS.LOXO)',             'may-25/08'),
  ('lo so',        'CA_HAI', 'VTS.LOXO', 'CHAC',      'người lập ghi "lò so", cùng vật tư',           'may-25/08'),
  ('spring',       'CA_HAI', 'VTS.LOXO', 'CHAC',      'spring = lò xo, cụm LOXO',                     'may-25/08'),

  -- ── Lưới ───────────────────────────────────────────────────────────────
  -- Ba loại lưới KHÁC NHAU, sổ tách ba cụm. Không gộp.
  ('luoi dap gian','CA_HAI', 'VLC.TDGI', 'CHAC',      'sổ có "LƯỚI DẬP GIÃN Expander metal" (VLC.TDGI)','may-25/08'),
  ('expander metal','CA_HAI','VLC.TDGI', 'CHAC',      'cùng vật tư với lưới dập giãn',                'may-25/08'),
  ('luoi b40',     'CA_HAI', 'VLC.LB40', 'CHAC',      'sổ có "Lưới thép B40 phi 2.7mm" (VLC.LB40)',   'may-25/08'),
  ('luoi',         'TEN',    'VLC.LUOI', 'CUM-MO-HO', 'sổ có "Lưới sắt XS52" (VLC.LUOI); còn LB40 và '
                                                      'TDGI là loại khác — người liếc lại',           'may-25/08'),

  -- ── Van, kẹp, bậc thang ────────────────────────────────────────────────
  ('ball valve',   'CA_HAI', 'VTS.VBGI', 'CHAC',      'sổ có "Van bi 3 thân 1000 WOG inox" (VTS.VBGI)','may-25/08'),
  ('van bi',       'CA_HAI', 'VTS.VBGI', 'CHAC',      'cùng cụm van bi',                              'may-25/08'),
  ('bac thang',    'CA_HAI', 'VLC.BT',   'CHAC',      'sổ có "Bậc thang dập lỗ nổi" (VLC.BT)',       'may-25/08'),
  ('ladder rung',  'CA_HAI', 'VLC.BT',   'CHAC',      'grip strut ladder rungs = bậc thang, cụm BT',  'may-25/08'),
  ('kep san',      'CA_HAI', 'VLC.KSMK', 'CHAC',      'sổ có "Kẹp sàn A30" (VLC.KSMK)',               'may-25/08'),
  ('kep ton',      'CA_HAI', 'COC.KTNG', 'CHAC',      'sổ có "Kẹp tôn ngang 2 tấn" (COC.KTNG)',      'may-25/08'),

  -- ── Vật tư đóng kiện ───────────────────────────────────────────────────
  ('xop',          'TEN',    'VTT.CUMX', 'CHAC',      'sổ có "Cuộn mút xốp Foam dày 5mm" (VTT.CUMX)','may-25/08'),
  ('thung go',     'CA_HAI', 'NLG.THUG', 'CHAC',      'sổ có "Thùng gỗ 1000x1000x1000" (NLG.THUG)',  'may-25/08'),
  ('go dong kien', 'CA_HAI', 'NLG.THUG', 'CHAC',      'cùng cụm thùng gỗ',                            'may-25/08'),
  ('ma ni',        'CA_HAI', 'COC.MANI', 'CHAC',      'sổ có "Ma ní D- 5.3 tấn" (COC.MANI)',         'may-25/08')
ON CONFLICT (mau, khop_o) DO UPDATE
  SET cum = EXCLUDED.cum, do_chac = EXCLUDED.do_chac, ly_do = EXCLUDED.ly_do;

-- ─── Chốt: mọi cụm ngoại lệ phải CÓ THẬT trong sổ mã ──────────────────────
DO $$
DECLARE ma_coi text; n int;
BEGIN
  SELECT string_agg(DISTINCT nl.cum, ', ') INTO ma_coi
    FROM ngoai_le_cum_vat_tu nl
   WHERE NOT EXISTS (
     SELECT 1 FROM "MatCode" m
      WHERE split_part(m."matCode",'.',1)||'.'||split_part(m."matCode",'.',2) = nl.cum);
  IF ma_coi IS NOT NULL THEN
    RAISE EXCEPTION 'HUỶ — ngoại lệ trỏ vào cụm KHÔNG CÓ trong sổ: %', ma_coi;
  END IF;
  SELECT count(*) INTO n FROM ngoai_le_cum_vat_tu;
  RAISE NOTICE 'Sổ ngoại lệ: % dòng, mọi cụm đều có thật trong sổ mã.', n;
END $$;

COMMIT;
