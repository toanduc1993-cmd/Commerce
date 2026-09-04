# -*- coding: utf-8 -*-
"""Dựng BẢNG CỤM CHUẨN từ chính sổ mã.                          24/08/2026

Anh Hưng chốt 24/08: "lấy cụm trội của sổ làm cụm CHUẨN cho mỗi loại vật tư".

Sổ đang có nhiều cụm cho cùng một vật (ê cu nằm ở BL.ECU / BL.EC / BL.ECUH; thép tròn
ở VLC.T và VLC.TT). Vì thế "đoán đúng cụm người xưa chọn" không bao giờ đạt 100% —
đích đến không phải hàm của đầu vào.

Bảng này biến nó THÀNH hàm: mỗi nhóm cụm trùng nghĩa chốt một đại diện = cụm sổ dùng
nhiều nhất. Từ đó mã mới là hàm tất định của quy cách.

KHÔNG đụng mã cũ — chúng đã khoá. Bảng chỉ áp cho mã cấp mới.

Xuất ra: docs/BANG-CUM-CHUAN-20260824.tsv (đọc được bằng mắt, soát được từng dòng)
Chạy: python3 scripts/dung_bang_cum_chuan_20260824.py
"""
import io, os, re, sys, csv, collections, unicodedata, psycopg2

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    with io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env'),
                 encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

def bd(s):
    s = unicodedata.normalize('NFD', str(s or '').lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').replace('đ', 'd')

cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
cur.execute("""
  SELECT "matCode", name          FROM "MatCode" WHERE name<>'(chưa có tên)' AND "matCode" ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT "matCode", "nameKetoan"  FROM "MatCode" WHERE "nameKetoan" IS NOT NULL AND "matCode" ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT mat_code, ten_vat_tu     FROM da_phieu_nhap_ke_toan
   WHERE mat_code IS NOT NULL AND ten_vat_tu IS NOT NULL AND mat_code ~ '^[A-Z]+\\.[A-Z0-9]+\\.'""")
rows = [(m, t) for m, t in cur.fetchall() if t and t.strip()]

def tach(ma):
    p = ma.split('.'); m = re.match(r'^([A-Z]+)(\d+)$', p[1])
    return (f'{p[0]}.{m.group(1)}', True) if m else (f'{p[0]}.{p[1]}', False)

mo_ta = collections.defaultdict(list); co_so = {}
for ma, t in rows:
    h, cs = tach(ma); mo_ta[h].append(bd(t)); co_so[h] = cs

# ── Từ đặc trưng của mỗi họ: từ xuất hiện ở ≥50% mô tả của họ đó ────────────
def tu_dt(ts):
    c = collections.Counter()
    for t in ts:
        for w in set(re.findall(r'[a-z]{2,}', t)): c[w] += 1
    return {w for w, v in c.items() if v / len(ts) >= 0.5}
tu = {h: tu_dt(ts) for h, ts in mo_ta.items() if ts}

# ── Gộp họ trùng nghĩa. CHỈ họ CHỮ-THUẦN: họ có số phân biệt nhau bằng kích
#    thước nên trùng từ đặc trưng là bình thường, không phải đồng nghĩa. ─────
ung = [h for h, ts in mo_ta.items() if len(ts) >= 3 and not co_so[h]]
cha = {}
def tim(x):
    while cha.get(x, x) != x: x = cha[x]
    return x
cap = []
for i, a in enumerate(ung):
    for b in ung[i+1:]:
        A, B = tu[a], tu[b]
        if not A or not B: continue
        j = len(A & B) / len(A | B)
        if j >= 0.6: cap.append((a, b, j))
for a, b, j in sorted(cap, key=lambda x: -x[2]):
    ra, rb = tim(a), tim(b)
    if ra == rb: continue
    if len(mo_ta[ra]) >= len(mo_ta[rb]): cha[rb] = ra
    else: cha[ra] = rb

nhom = collections.defaultdict(list)
for h in mo_ta: nhom[tim(h)].append(h)

# ── Xuất bảng, soát được bằng mắt ──────────────────────────────────────────
ra = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..',
                  'docs', 'BANG-CUM-CHUAN-20260824.tsv')
n_gop = 0
with io.open(ra, 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, delimiter='\t', lineterminator='\n')
    w.writerow(['cum_chuan', 'so_ma_cua_cum_chuan', 'cac_cum_gop_vao', 'tu_dac_trung', 'vi_du_vat_tu'])
    for chuan, ds in sorted(nhom.items(), key=lambda x: -len(mo_ta[x[0]])):
        gop = sorted(h for h in ds if h != chuan)
        if gop: n_gop += len(gop)
        w.writerow([chuan, len(mo_ta[chuan]), ' '.join(gop),
                    ' '.join(sorted(tu.get(chuan, ()))[:8]),
                    (mo_ta[chuan][0] if mo_ta[chuan] else '')[:60]])

print(f'Bảng cụm chuẩn: {len(nhom)} cụm chuẩn · gộp {n_gop} cụm trùng nghĩa vào cụm trội')
print(f'  → {os.path.normpath(ra)}')
print('\n12 nhóm gộp lớn nhất:')
for chuan, ds in sorted(nhom.items(), key=lambda x: -len([h for h in x[1] if h != x[0]]))[:12]:
    gop = [h for h in ds if h != chuan]
    if gop:
        print(f'   {chuan:<13} ({len(mo_ta[chuan]):>3} mã)  ← {", ".join(gop)}')
cn.close()
