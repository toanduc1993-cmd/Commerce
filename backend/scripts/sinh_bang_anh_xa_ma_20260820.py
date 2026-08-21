#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sinh BẢNG ÁNH XẠ mã vật tư: dạng chấm -> dạng gạch nối.
Lệnh anh Hưng 20/08/2026: "đổi hẳn sang gạch nối và dựng bảng ánh xạ cho 21.345 dòng".

CHỈ ĐỌC + GHI 1 BẢNG MỚI ("MatCodeMap"). Không đụng bất kỳ cột mã nào đang có.
Mặc định chạy thử (in ra + xuất CSV). Thêm --ghi mới tạo bảng.

======================= LUẬT CHUYỂN ĐỔI =======================
 1 NFC + bỏ khoảng trắng đầu/cuối + viết hoa
 2 Ð (U+00D0) và Đ (U+0110) -> D      [39 mã; gộp 3 cặp mã trùng thật, có cờ DOI_D]
 3 bỏ mọi khoảng trắng bên trong      [22 mã, 0 va chạm]
 4 '*' -> 'X'                         [4 mã rác, cờ RAC_GO_TEN_HANG]
 5 ',' -> bỏ  (24,5 -> 245)           [2 mã, 0 va chạm]
 6 '/' -> bỏ  (3/4 -> 34)             [68 mã, 0 va chạm, cờ MAT_PHAN_SO]
 7 '-' -> bỏ  (3/4-01 -> 3401)        [35 mã, 0 va chạm]
 8 MỖI DẤU CHẤM ĐỔI THÀNH ĐÚNG MỘT GẠCH NỐI.
   Không gộp đoạn, không bỏ đoạn rỗng, không tách chữ/số, không đệm số 0.
 9 CHỈ ĐÁNH CỜ, KHÔNG GỘP: đồng âm nhìn-giống (O/0, I/1, L/1) và trùng tên hàng.

BA LUẬT ĐÃ THỬ RỒI BỎ — mỗi luật đều gộp nhầm HÀNG KHÁC NHAU:
 (a) đệm số 0 cho đoạn cuối -> 236 va chạm. BL.ECIN.1/2 (ren 1/2") nhập làm một
     với BL.ECIN.012 (số thứ tự 12).
 (b) bỏ đoạn rỗng khi gõ '..' -> 5 va chạm, đều là hàng khác nhau, cả hai vế đều
     có tồn kho riêng: COC.T050..022 = mũi khoan 22.0 (tồn 6) vs COC.T050.022 = 22.5
     (tồn 7); COC.MKIN..014 = D14.5 vs COC.MKIN.014 = D14.
 (c) tách chữ/số ở mã 2 đoạn -> VTT.KEO001 (kéo cắt tôn) nhập làm một với
     VTT.KEO.001 (keo dán gioăng).

MỘT LUẬT NỮA ĐÃ THỬ RỒI BỎ, phát hiện ở vòng phản biện 20/08:
 (d) xuất bộ ba (prefix, cum, so) như một khoá -> KHÔNG đơn ánh, 43 nhóm / 115 mã
     mới / 211 dòng CSDL bị gộp, và 5 nhóm tái lập đúng luật (b). Nguyên nhân:
     lấy cum = đoạn 2 và so = đoạn cuối thì VỨT MẤT các đoạn giữa của 348 mã ≥4 đoạn.
     Nay thay bằng cột "doan" giữ ĐỦ mọi đoạn + "soDoan"; maMoi là khoá DUY NHẤT.

======================= CẤM =======================
* maMoi là CHUỖI MỜ. CẤM parse bằng split('-') ở bất kỳ đâu — 1.188/11.266 mã
  (10,5%) không có đúng 3 đoạn, và 139 mã chứa gạch nối đôi '--'.
* CẤM CHUẨN HOÁ dấu phân tách. Hai hằng số canh gác, phải luôn đúng:
    - gộp '--' thành '-'   -> đúng 5 nhóm đụng nhau, không hơn không kém
    - bỏ hết gạch nối      -> đúng 19 nhóm đụng nhau
  Giảm đi nghĩa là có nơi đã chuẩn hoá và trộn mất hàng.
* CẤM ĐỤNG các cột dùng chung hình dạng nhưng là VŨ TRỤ MÃ KHÁC:
    - "Vendor"."code"            302/302 giá trị đúng dạng PREFIX.CUM.SO, 9 mã tiền tố VLH
    - "PrDetail"."itemCode"      4.976 giá trị mã dòng dự án; chỉ 5 giá trị là mã vật tư
    - "BidQuoteItem"."itemCode"  1.080 giá trị, 0 giao với vũ trụ này
    - "Material"."itemCodeExamples"  0 giao
  Một migration kiểu "tìm mọi chuỗi có dấu chấm rồi đổi" sẽ phá 302 mã nhà cung cấp.

CỤM GIỮ NGUYÊN, KHÔNG ĐỔI SANG TAM/HINH/ONG (đã đo và báo anh Hưng 20/08):
 74,2% mã trong sổ không có tên hàng -> không suy ra được cụm ngữ nghĩa;
 nhóm VLC-TAM sẽ chứa 992 mã trên trần 999; đoạn giữa đang chở KÍCH THƯỚC
 (P010 = tấm dày 10mm), đổi là mất 264 tổ hợp. Cột "cumDeXuat" chỉ ghi cụm
 ngữ nghĩa cho mã CÓ tên, để anh Hưng xem tầm với — không dùng để sinh mã.
"""
import argparse, csv, collections, json, os, re, sys, unicodedata
import psycopg2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# LUẬT CHUYỂN ĐỔI nằm ở lib_ma_vat_tu.py — nơi DUY NHẤT. Ba script nạp cũng dùng chung
# mô-đun đó, nên không có chuyện bốn bản sao trôi lệch nhau.
from lib_ma_vat_tu import TIEN_TO_CHINH_THUC, lam_sach, doi_gach, GOP

DB = os.environ.get('VATTU_DB',
     'postgresql://vpi_user:VpiProcurement2026!@127.0.0.1:54321/vpi_procurement')
SO = ('/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN/'
      'IBSHI/mua-hang/04.DATA-CHUAN-SCMS/mat_code_xref_FINAL.csv')

CUM_NGU_NGHIA = [
    ('GRTG', r'grating|gratting'), ('BULO', r'bu long|bulong|\bbolt\b'),
    ('ECU',  r'\be cu\b|dai oc\b|\bnut\b'), ('VDEM', r'vong dem|washer'),
    ('REN',  r'thanh ren|ty ren'), ('BICH', r'\bbich\b|flange'),
    ('TAM',  r'thep tam|\bton\b|\bplate\b'), ('ONG', r'thep ong|\bpipe\b|\btube\b'),
    ('HINH', r'thep hinh|\bbeam\b|channel|thep [huilv]\d'),
    ('DEP',  r'thep dep|flat bar|thep la'), ('SON', r'\bson\b|\bpaint\b|primer|topcoat'),
    ('HAN',  r'que han|day han|thuoc han|\bflux\b'), ('GO', r'go xe|go dan|thung go|palet'),
    ('BHLD', r'bao ho|gang tay|khau trang|mu bao ho|kinh bao ho'),
]

def khong_dau(s):
    s = unicodedata.normalize('NFD', s or '')
    s = ''.join(ch for ch in s if unicodedata.category(ch) != 'Mn')
    return s.replace('đ','d').replace('Đ','D').replace('Ð','D').lower()

BO   = lambda m: m.replace('-', '')                          # hằng số canh gác: 19 nhóm
DONG_AM = lambda m: m.replace('O','0').replace('I','1').replace('L','1')

def cum_de_xuat(ten):
    if not ten: return ''
    t = khong_dau(ten)
    for cum, pat in CUM_NGU_NGHIA:
        if re.search(pat, t): return cum
    return ''

def ten_chuan(t):
    return re.sub(r'[^a-z0-9]', '', khong_dau(t or ''))

def nap_nguon():
    nguon, ten = collections.defaultdict(set), {}
    with open(SO, encoding='utf-8-sig') as f:
        for r in csv.DictReader(f):
            m = r['mat_code']; nguon[m].add('SO_HUYEN')
            t = (r.get('name_kho') or '').strip() or (r.get('name_ketoan') or '').strip()
            if t: ten.setdefault(m, t)
    cn = psycopg2.connect(DB); cn.set_client_encoding('UTF8'); cu = cn.cursor()
    for q, tag in [
        ('SELECT "matCode", name FROM "MatCode"', 'MAT_CODE'),
        ('SELECT DISTINCT ON ("matCode") "matCode", "matNameRaw" FROM "AccountingInbound"'
         ' WHERE "matCode" IS NOT NULL', 'KE_TOAN'),
        ('SELECT DISTINCT ON ("itemCode") "itemCode", "itemName" FROM "Inventory"'
         ' WHERE "itemCode" IS NOT NULL', 'INVENTORY'),
        ('SELECT DISTINCT "matCode", NULL FROM "PrDetail" WHERE "matCode" IS NOT NULL', 'PR_DETAIL'),
    ]:
        cu.execute(q)
        for m, t in cu.fetchall():
            nguon[m].add(tag)
            if t and t.strip(): ten.setdefault(m, t.strip())
    cu.execute('SELECT (SELECT count(*) FROM "MatCode"),'
               ' (SELECT count(*) FROM "AccountingInbound" WHERE "matCode" IS NOT NULL),'
               ' (SELECT count(*) FROM "Inventory" WHERE "itemCode" IS NOT NULL),'
               ' (SELECT count(*) FROM "PrDetail" WHERE "matCode" IS NOT NULL)')
    dong = cu.fetchone()
    # cot dung chung hinh dang nhung la VU TRU KHAC — chi de canh bao
    cu.execute('''SELECT
        (SELECT count(*) FROM "Vendor" WHERE code LIKE '%%.%%'),
        (SELECT count(*) FROM "PrDetail" WHERE "itemCode" LIKE '%%.%%'),
        (SELECT count(*) FROM "BidQuoteItem" WHERE "itemCode" LIKE '%%.%%')''')
    ngoai = cu.fetchone()
    cn.close()
    return nguon, ten, dong, ngoai

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ghi', action='store_true', help='tạo bảng "MatCodeMap"')
    ap.add_argument('--csv', default='exports/bang_anh_xa_ma_20260820.csv')
    a = ap.parse_args()

    nguon, ten, dong, ngoai = nap_nguon()
    print(f"Dòng đang giữ chuỗi mã (4 cột trong phạm vi): MatCode {dong[0]} · KeToan {dong[1]}"
          f" · Inventory {dong[2]} · PrDetail.matCode {dong[3]}  =  TỔNG {sum(dong)}")
    print(f"NGOÀI PHẠM VI, cấm đụng: Vendor.code {ngoai[0]} dòng ·"
          f" PrDetail.itemCode {ngoai[1]} dòng · BidQuoteItem.itemCode {ngoai[2]} dòng")
    print(f"Vũ trụ mã phân biệt: {len(nguon)}\n")

    hang = []
    for ma in sorted(nguon):
        sach, co = lam_sach(ma)
        moi, doan, co2 = doi_gach(sach)
        co += co2
        if doan[0] not in TIEN_TO_CHINH_THUC: co.append('TIEN_TO_NGOAI_16')
        hang.append(dict(maCu=ma, maMoi=moi, prefix=doan[0],
                         doan=json.dumps(doan, ensure_ascii=False), soDoan=len(doan),
                         maMoiGop=GOP(moi), ten=ten.get(ma,''),
                         cumDeXuat=cum_de_xuat(ten.get(ma,'')),
                         nghiTrungVoi='', nguon='|'.join(sorted(nguon[ma])), co='|'.join(co)))

    # --- buoc 9: chi danh co, khong gop ---
    for khoa, cot, nhan in [(DONG_AM, 'maMoi', 'NGHI_DONG_AM')]:
        g = collections.defaultdict(list)
        for h in hang: g[khoa(h[cot])].append(h)
        for v in g.values():
            if len({x['maMoi'] for x in v}) > 1:
                for h in v:
                    h['co'] += '|' + nhan
                    h['nghiTrungVoi'] = ','.join(sorted({x['maMoi'] for x in v} - {h['maMoi']}))
    gt = collections.defaultdict(list)
    for h in hang:
        if h['ten']: gt[ten_chuan(h['ten'])].append(h)
    so_ten_trung = 0
    for v in gt.values():
        if len(v) > 1:
            so_ten_trung += len(v)
            for h in v:
                h['co'] += '|NGHI_TRUNG_TEN'
                khac = sorted({x['maMoi'] for x in v} - {h['maMoi']})
                h['nghiTrungVoi'] = (h['nghiTrungVoi'] + ',' + ','.join(khac)).strip(',')

    # --- kiem tra ---
    g = collections.defaultdict(list)
    for h in hang: g[h['maMoi']].append(h['maCu'])
    dung = {k: v for k, v in g.items() if len(v) > 1}
    for h in hang:
        if len(g[h['maMoi']]) > 1: h['co'] += '|DUNG_MA'
    for h in hang: h['co'] = h['co'].strip('|')

    loi = 0
    for h in hang:                                    # tự kiểm: đoạn ghép lại phải ra maMoi
        if '-'.join(json.loads(h['doan'])) != h['maMoi']:
            print('!! ĐOẠN KHÔNG GHÉP LẠI ĐƯỢC:', h['maCu']); loi += 1
    n_gop = sum(1 for k, v in collections.Counter(h['maMoiGop'] for h in hang).items() if v > 1)
    n_bo  = len([1 for k, v in collections.defaultdict(set,
                 {k: set() for k in ()}).items()])   # tinh lai ben duoi
    tmp = collections.defaultdict(set)
    for h in hang: tmp[BO(h['maMoi'])].add(h['maMoi'])
    n_bo = sum(1 for v in tmp.values() if len(v) > 1)
    tmp2 = collections.defaultdict(set)
    for h in hang: tmp2[h['maMoiGop']].add(h['maMoi'])
    n_gop = sum(1 for v in tmp2.values() if len(v) > 1)

    print(f"Mã mới phân biệt: {len(g)}  (từ {len(hang)} mã cũ) · tự kiểm ghép đoạn: {loi} lỗi")
    print(f"Nhóm đụng mã: {len(dung)}")
    for k, v in sorted(dung.items()): print(f"   {k:24} <= {v}")
    print(f"\nHẰNG SỐ CANH GÁC (đưa vào tài liệu bàn giao, phải luôn đúng):")
    print(f"   gộp '--'->'-'  đụng {n_gop} nhóm   |   bỏ hết gạch nối  đụng {n_bo} nhóm")

    print("\nCờ:")
    for c, n in collections.Counter(x for h in hang for x in h['co'].split('|') if x).most_common():
        print(f"   {c:22} {n:6}")
    print(f"\nSố đoạn: {dict(sorted(collections.Counter(h['soDoan'] for h in hang).items()))}"
          f"  ({sum(1 for h in hang if h['soDoan']!=3)} mã không đúng 3 đoạn)")
    print("Tiền tố ngoài 16:",
          dict(collections.Counter(h['prefix'] for h in hang
                                   if h['prefix'] not in TIEN_TO_CHINH_THUC).most_common(6)), '…')
    co_cum = sum(1 for h in hang if h['cumDeXuat'])
    print(f"Tầm với cụm ngữ nghĩa: {co_cum}/{len(hang)} ({100*co_cum//len(hang)}%)"
          f" · nghi trùng tên: {so_ten_trung} mã")

    os.makedirs(os.path.dirname(a.csv), exist_ok=True)
    with open(a.csv, 'w', newline='', encoding='utf-8-sig') as f:
        w = csv.DictWriter(f, fieldnames=list(hang[0].keys())); w.writeheader(); w.writerows(hang)
    print(f"\n-> đã xuất {a.csv}")

    if loi:
        print('!! có lỗi tự kiểm — KHÔNG ghi CSDL'); sys.exit(1)
    if not a.ghi:
        print('\n(chạy thử — chưa ghi CSDL. Thêm --ghi để tạo bảng "MatCodeMap")'); return

    cn = psycopg2.connect(DB); cn.set_client_encoding('UTF8'); cu = cn.cursor()
    cu.execute('''
      CREATE TABLE IF NOT EXISTS "MatCodeMap" (
        "maCu" text PRIMARY KEY, "maMoi" text NOT NULL, "prefix" text NOT NULL,
        "doan" jsonb NOT NULL, "soDoan" int NOT NULL, "maMoiGop" text NOT NULL,
        "ten" text, "cumDeXuat" text, "nghiTrungVoi" text, "nguon" text NOT NULL, "co" text,
        "createdAt" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "MatCodeMap_maMoi_hinhdang"
          CHECK ("maMoi" ~ '^[A-Z0-9]+(-[A-Z0-9]*)*$')
      );
      CREATE INDEX IF NOT EXISTS "MatCodeMap_maMoi_idx" ON "MatCodeMap"("maMoi");
      CREATE INDEX IF NOT EXISTS "MatCodeMap_co_idx"    ON "MatCodeMap"("co");
    ''')
    cu.execute('SELECT count(*) FROM "MatCodeMap"')
    if cu.fetchone()[0]:
        print('!! "MatCodeMap" đã có dữ liệu — dừng, không ghi đè.'); cn.close(); sys.exit(1)
    cu.executemany('INSERT INTO "MatCodeMap"'
        '("maCu","maMoi","prefix","doan","soDoan","maMoiGop","ten","cumDeXuat","nghiTrungVoi","nguon","co")'
        ' VALUES (%(maCu)s,%(maMoi)s,%(prefix)s,%(doan)s,%(soDoan)s,%(maMoiGop)s,%(ten)s,'
        '%(cumDeXuat)s,%(nghiTrungVoi)s,%(nguon)s,%(co)s)', hang)
    cn.commit()
    cu.execute('SELECT count(*), count(DISTINCT "maMoi") FROM "MatCodeMap"')
    print('\n-> đã ghi "MatCodeMap": %d dòng, %d mã mới phân biệt' % cu.fetchone())
    cn.close()

if __name__ == '__main__':
    main()
