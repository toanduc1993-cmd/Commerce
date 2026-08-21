#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NƠI DUY NHẤT giữ luật đổi mã vật tư: dấu chấm -> gạch nối.

Hai hệ mã chạy SONG SONG vĩnh viễn (lệnh anh Hưng 20/08/2026):
  cột dấu chấm  = mã kế toán, là khoá NHẬN dữ liệu (sổ kế toán bên ngoài không đổi theo)
  cột gạch nối  = mã hệ thống, là khoá HIỂN THỊ / XUẤT

Mọi script nạp đều gọi `dong_bo(...)` ở đây. KHÔNG chép luật sang chỗ khác — bốn bản
sao là bốn cơ hội trôi lệch nhau, và một lần lệch là trộn nhầm hai mặt hàng.

======================= LUẬT (thứ tự cố định) =======================
 1 NFC + bỏ khoảng trắng đầu/cuối + viết hoa
 2 Ð (U+00D0) và Đ (U+0110) -> D
 3 bỏ mọi khoảng trắng bên trong
 4 '*' -> 'X'          5 ',' -> bỏ         6 '/' -> bỏ         7 '-' -> bỏ
 8 MỖI DẤU CHẤM ĐỔI THÀNH ĐÚNG MỘT GẠCH NỐI.
   Không gộp đoạn, không bỏ đoạn rỗng, không tách chữ/số, KHÔNG đệm số 0.

BỐN LUẬT ĐÃ THỬ RỒI BỎ — mỗi luật đều gộp nhầm HÀNG KHÁC NHAU. Đừng thêm lại:
 (a) đệm số 0 cho đoạn cuối -> 236 va chạm; BL.ECIN.1/2 (ren 1/2") nhập vào
     BL.ECIN.012 (số thứ tự 12).
 (b) bỏ đoạn rỗng khi gõ '..' -> COC.T050..022 (mũi khoan 22.0, tồn 6) nhập vào
     COC.T050.022 (22.5, tồn 7). Cả hai đều có trong MatCode lẫn Inventory.
 (c) tách chữ/số ở mã 2 đoạn -> VTT.KEO001 (kéo cắt tôn) nhập vào VTT.KEO.001
     (keo dán gioăng).
 (d) dùng bộ ba (prefix, cụm, số) làm khoá -> không đơn ánh, 43 nhóm bị gộp.

CẤM: parse mã mới bằng split('-') — 10,5% mã không có đúng 3 đoạn, 139 mã chứa '--'.
CẤM: chuẩn hoá dấu phân tách. Hằng số canh gác: gộp '--'->'-' đụng ĐÚNG 5 nhóm;
     bỏ hết gạch nối đụng ĐÚNG 19 nhóm.
CẤM ĐỤNG: "Vendor"."code" (302 mã cùng hình dạng, vũ trụ khác), "PrDetail"."itemCode",
     "BidQuoteItem"."itemCode", "Material"."itemCodeExamples".

Chi tiết: docs/DOI-MA-VAT-TU-SANG-GACH-NOI-20260820.md
"""
import re
import unicodedata

TIEN_TO_CHINH_THUC = {'VLC', 'VLP', 'BL', 'VTT', 'VTS', 'COC', 'DG', 'VLH',
                      'BAH', 'NLG', 'TBV', 'MTB', 'MAY', 'VTP', 'HH', 'KHA'}


def lam_sach(ma):
    """Bước 1-7. -> (chuỗi đã sạch, danh sách cờ)"""
    co = []
    s = unicodedata.normalize('NFC', ma).strip().upper()
    if 'Ð' in s or 'Đ' in s: co.append('DOI_D');           s = s.replace('Ð', 'D').replace('Đ', 'D')
    if ' ' in s:             co.append('CO_KHOANG_TRANG'); s = s.replace(' ', '')
    if '*' in s:             co.append('RAC_GO_TEN_HANG'); s = s.replace('*', 'X')
    if ',' in s:             co.append('CO_DAU_PHAY');     s = s.replace(',', '')
    if '/' in s:             co.append('MAT_PHAN_SO');     s = s.replace('/', '')
    if '-' in s:             co.append('CO_GACH_NOI_CU');  s = s.replace('-', '')
    return s, co


def doi_gach(s):
    """Bước 8. -> (maMoi, danh sách đoạn, cờ)"""
    p = s.split('.')
    co = []
    if '' in p:       co.append('CO_DOAN_RONG')
    if len(p) == 1:   co.append('KHONG_CO_CAU_TRUC')
    elif len(p) == 2: co.append('CHI_2_DOAN')
    elif len(p) >= 4: co.append('TREN_3_DOAN')
    return '-'.join(p), p, co


def doi_ma(ma):
    """Đổi một mã. -> (maMoi, danh sách đoạn, cờ)"""
    sach, co = lam_sach(ma)
    moi, doan, co2 = doi_gach(sach)
    co = co + co2
    if doan[0] not in TIEN_TO_CHINH_THUC:
        co.append('TIEN_TO_NGOAI_16')
    return moi, doan, co


HINH_DANG = re.compile(r'^[A-Z0-9]+(-[A-Z0-9]*)*$')
GOP = lambda m: re.sub(r'-+', '-', m)


class TuDien:
    """Từ điển "MatCodeMap". Tra được thì trả; chưa có thì tự thêm — NHƯNG chặn
    và báo nếu mã mới đụng một mã cũ KHÁC. Không bao giờ tự sửa để tránh đụng."""

    def __init__(self, cur):
        cur.execute('SELECT "maCu", "maMoi" FROM "MatCodeMap"')
        self.xuoi = {}
        self.nguoc = {}
        for cu, moi in cur.fetchall():
            self.xuoi[cu] = moi
            self.nguoc.setdefault(moi, []).append(cu)
        self.them = []      # (maCu, maMoi, doan, co)
        self.dung_ma = []   # (maCu, maMoi, [maCu đang giữ])
        self.sai_hinh_dang = []

    def tra(self, ma_cu):
        if ma_cu in self.xuoi:
            return self.xuoi[ma_cu]
        moi, doan, co = doi_ma(ma_cu)
        if not HINH_DANG.match(moi):
            self.sai_hinh_dang.append((ma_cu, moi)); return None
        giu = self.nguoc.get(moi)
        if giu and ma_cu not in giu:
            self.dung_ma.append((ma_cu, moi, list(giu))); return None
        co.append('TU_DONG_THEM')
        self.them.append((ma_cu, moi, doan, '|'.join(co)))
        self.xuoi[ma_cu] = moi
        self.nguoc.setdefault(moi, []).append(ma_cu)
        return moi

    def ghi_phan_them(self, cur, nguon):
        """Ghi các mã tự thêm vào "MatCodeMap". Gọi trong cùng giao dịch với script gọi."""
        if not self.them:
            return 0
        import json
        cur.executemany(
            'INSERT INTO "MatCodeMap"("maCu","maMoi","prefix","doan","soDoan","maMoiGop",'
            '"nguon","co") VALUES (%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT ("maCu") DO NOTHING',
            [(cu, moi, doan[0], json.dumps(doan, ensure_ascii=False), len(doan),
              GOP(moi), nguon, co) for cu, moi, doan, co in self.them])
        return len(self.them)

    def bao_cao(self):
        d = []
        d.append(f'    từ điển: {len(self.xuoi)} mã · tự thêm {len(self.them)}')
        if self.dung_ma:
            d.append(f'    ✗ CHẶN {len(self.dung_ma)} mã vì ĐỤNG mã đã có — không tự đổi, cần người quyết:')
            for cu, moi, giu in self.dung_ma[:10]:
                d.append(f'         {cu}  ->  {moi}   (đang là mã của {", ".join(giu)})')
            if len(self.dung_ma) > 10:
                d.append(f'         … còn {len(self.dung_ma) - 10}')
        if self.sai_hinh_dang:
            d.append(f'    ✗ {len(self.sai_hinh_dang)} mã ra hình dạng không hợp lệ: '
                     + ', '.join(f'{a}->{b}' for a, b in self.sai_hinh_dang[:5]))
        return '\n'.join(d)


def dong_bo(cur, bang, cot_cu, cot_moi, nguon, ghi=True):
    """Đồng bộ cột mã mới của MỘT bảng với từ điển.

    Ba bước: (1) tìm mã chưa có trong từ điển rồi thêm an toàn, (2) ghi phần thêm,
    (3) cập nhật cột mã mới. Trả về (số mã tự thêm, số mã bị chặn, số dòng cập nhật).
    """
    td = TuDien(cur)
    cur.execute(f'SELECT DISTINCT t."{cot_cu}" FROM "{bang}" t WHERE t."{cot_cu}" IS NOT NULL'
                f'  AND NOT EXISTS (SELECT 1 FROM "MatCodeMap" m WHERE m."maCu" = t."{cot_cu}")')
    thieu = [r[0] for r in cur.fetchall()]
    for ma in thieu:
        td.tra(ma)
    print(f'  ↳ {bang}."{cot_cu}": {len(thieu)} mã chưa có trong từ điển')
    print(td.bao_cao())
    if not ghi:
        print('    (chạy thử — chưa ghi)')
        return len(td.them), len(td.dung_ma), 0
    td.ghi_phan_them(cur, nguon)
    cur.execute(f'UPDATE "{bang}" t SET "{cot_moi}" = m."maMoi" FROM "MatCodeMap" m'
                f' WHERE m."maCu" = t."{cot_cu}" AND t."{cot_moi}" IS DISTINCT FROM m."maMoi"')
    n = cur.rowcount
    cur.execute(f'SELECT count(*) FROM "{bang}" WHERE "{cot_cu}" IS NOT NULL AND "{cot_moi}" IS NULL')
    con_trong = cur.fetchone()[0]
    print(f'    cập nhật {n} dòng · còn trống {con_trong}'
          + ('  ← đúng bằng số mã bị chặn ở trên' if con_trong else ''))
    return len(td.them), len(td.dung_ma), n
