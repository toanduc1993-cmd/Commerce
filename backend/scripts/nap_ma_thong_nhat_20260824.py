# -*- coding: utf-8 -*-
"""NGUỒN 5 — nạp mã thống nhất từ cả bốn nguồn.               24/08/2026

Mỗi nguồn đưa mã của mình về VÂN TAY VẬT TƯ. Cùng vân tay ⇒ cùng vật tư, dù bốn
nguồn đặt bốn mã khác nhau. Nhờ đó tra ngược được từ bất kỳ nguồn nào.

Mã hệ thống của một vân tay = mã Huyến nếu có (ngắn, ổn định, đã có sổ), không thì
mã kế toán, không nữa thì mã ERP vừa cấp. Không đẻ khuôn mã thứ ba.

Chạy: python3 scripts/nap_ma_thong_nhat_20260824.py [--ghi]
"""
import io, os, sys, collections, psycopg2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_van_tay import van_tay

GHI = '--ghi' in sys.argv

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    with io.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env'),
                 encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()

# nguồn → [(mã, mô tả, quy cách, ghi chú)]
NG = collections.defaultdict(list)

# 1 · anh Huyến — xref master
cur.execute("""SELECT "matCode", name, "nameKetoan", source FROM "MatCode" """)
for ma, ten, tenkt, src in cur.fetchall():
    tag = 'SO_DA' if (src or '').startswith('SO_CAP_MA') else \
          'ERP'   if src == 'CAP_MA_DA_20260823' else 'HUYEN'
    NG[tag].append((ma, ten if ten != '(chưa có tên)' else (tenkt or ''), '', src or ''))

# 2 · Kế toán — tên và mã trong phiếu nhập (kể cả mã BT.xxxxx ngoài sổ Huyến)
cur.execute("""SELECT DISTINCT mat_code, ten_vat_tu FROM da_phieu_nhap_ke_toan
               WHERE mat_code IS NOT NULL AND ten_vat_tu IS NOT NULL""")
for ma, ten in cur.fetchall():
    NG['KETOAN'].append((ma, ten, '', 'phiếu nhập kế toán'))

# 3 · PR kỹ thuật — mã tự mô tả do phòng Kỹ thuật đặt
#
# 24/08/2026 — PHẢI LỌC THEO HÌNH DẠNG, không lấy cả cột remarks.
# Cột remarks mang HAI thứ khác nhau tuỳ dự án và tuỳ dòng:
#   095: phần lớn là mã kỹ thuật  "VLC-PL10x2000x12000-SS400"
#        nhưng cũng có ghi chú     "REV40-IBS"
#   090: TOÀN BỘ 437 dòng là ghi chú của người lập PR
#        "Rev01-IBS bổ sung mới", "Thông số kỹ thuật theo bản vẽ..."
#        — PR 090 vốn KHÔNG có cột mã kỹ thuật nào.
# Lấy nguyên cột là đổ 437 câu ghi chú vào nguồn 3 như thể chúng là mã.
#
# Khuôn: TIỀN TỐ 2-4 CHỮ HOA + gạch nối + phần đặc tả (cho phép tối đa một dấu
# cách, vì có mã ghi "A-312 TP304"). Đã đo: 095 giữ 204 mã thật và chỉ loại đúng
# chuỗi "VLC" cụt; 090 ra 0 và không lọt dòng nào.
cur.execute("""SELECT DISTINCT p.remarks, p."itemName", p.profile, p.grade
               FROM "PrDetail" p
               WHERE p.remarks ~ '^[A-Z]{2,4}-\\S+( \\S+)?$'""")
for ma, ten, prof, grade in cur.fetchall():
    NG['PR'].append((ma, f'{ten or ""} {grade or ""}'.strip(), prof or '', 'mã kỹ thuật PR'))

tong = {k: len(v) for k, v in NG.items()}
print('Đầu vào: ' + ' · '.join(f'{k} {v}' for k, v in sorted(tong.items())))

# ── Tính vân tay ────────────────────────────────────────────────────────────
vt_ma = collections.defaultdict(list); vt_info = {}; khong = collections.Counter()
for nguon, ds in NG.items():
    for ma, ten, prof, gc in ds:
        # CHỈ nguồn PR mới được dùng MÃ làm quy cách, vì mã kỹ thuật tự mô tả vật tư
        # (VLC-PL10x2000x12000-SS400). Các nguồn khác mã là khoá vô nghĩa: lấy nó làm
        # quy cách thì chữ số trong mã lọt vào kích thước —
        # đo thật: "VLC.P008.001" đẻ ra vân tay PL|8x1500x12000x008.001|…
        quy_cach = prof or (ma if nguon == 'PR' else '')
        v, loai, co, mac, vl = van_tay(ten, quy_cach)
        if not v:
            khong[nguon] += 1; continue
        vt_ma[v].append((nguon, ma, ten, gc))
        vt_info.setdefault(v, (loai, co, mac, vl, ten))

print(f'\nVân tay tính được: {len(vt_ma)} vật tư khác nhau')
print('Không đọc được loại: ' + ' · '.join(f'{k} {v}' for k, v in sorted(khong.items())))

nhieu = {v: ms for v, ms in vt_ma.items() if len({m for _, m, _, _ in ms}) > 1}
cheo  = {v: ms for v, ms in vt_ma.items() if len({n for n, _, _, _ in ms}) > 1}
print(f'\n  Vật tư đang mang NHIỀU MÃ  : {len(nhieu)}  '
      f'({sum(len({m for _,m,_,_ in ms}) for ms in nhieu.values())} mã dính)')
print(f'  Vật tư nối được ≥2 NGUỒN  : {len(cheo)}')

UT = ['HUYEN', 'KETOAN', 'ERP', 'SO_DA', 'PR']
rows_vt, rows_ng = [], []
for v, ms in vt_ma.items():
    loai, co, mac, vl, ten = vt_info[v]
    ma_ht = next((m for u in UT for n, m, _, _ in ms if n == u), None)
    ten_ch = next((t for n, _, t, _ in ms if n == 'KETOAN' and t), None) or ten
    rows_vt.append((v, loai, co, mac, vl, ten_ch[:200], ma_ht))
    for n, m, t, gc in {(n, m, t, gc) for n, m, t, gc in ms}:
        rows_ng.append((v, n, m, (t or '')[:200], gc[:120]))

print(f'\n  → {len(rows_vt)} dòng ma_thong_nhat · {len(rows_ng)} dòng tra chéo')
if GHI:
    # Dọn sạch trước khi nạp: đổi luật tính vân tay thì vân tay CŨ thành rác,
    # ON CONFLICT chỉ cập nhật chứ không xoá được chúng.
    cur.execute('TRUNCATE ma_thong_nhat_nguon, ma_thong_nhat')
    cur.executemany("""INSERT INTO ma_thong_nhat
        (van_tay,loai,co,mac,vat_lieu,ten_chuan,ma_he_thong) VALUES (%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (van_tay) DO UPDATE SET loai=EXCLUDED.loai, co=EXCLUDED.co,
          mac=EXCLUDED.mac, vat_lieu=EXCLUDED.vat_lieu, ten_chuan=EXCLUDED.ten_chuan,
          ma_he_thong=EXCLUDED.ma_he_thong, nap_luc=now()""", rows_vt)
    cur.executemany("""INSERT INTO ma_thong_nhat_nguon (van_tay,nguon,ma,ten,ghi_chu)
        VALUES (%s,%s,%s,%s,%s)
        ON CONFLICT (nguon,ma) DO UPDATE SET van_tay=EXCLUDED.van_tay,
          ten=EXCLUDED.ten, ghi_chu=EXCLUDED.ghi_chu""", rows_ng)
    # Một mã chỉ thuộc ĐÚNG MỘT vân tay (khoá chính là nguon+ma). Nếu hai vân tay
    # cùng giành một mã thì vân tay thua sẽ không còn mã nào — dọn đi cho sạch.
    cur.execute('''DELETE FROM ma_thong_nhat v WHERE NOT EXISTS
                   (SELECT 1 FROM ma_thong_nhat_nguon n WHERE n.van_tay = v.van_tay)''')
    mo_coi = cur.rowcount
    cn.commit()
    if mo_coi: print(f'   dọn {mo_coi} vân tay mồ côi (mã bị vân tay khác giành)')
    cur.execute('SELECT count(*) FROM ma_thong_nhat'); a = cur.fetchone()[0]
    cur.execute('SELECT nguon, count(*) FROM ma_thong_nhat_nguon GROUP BY 1 ORDER BY 2 DESC')
    print(f'\n  ✓ ma_thong_nhat {a} · tra chéo: ' + ' · '.join(f'{n} {c}' for n, c in cur.fetchall()))
else:
    print('\n○  Chạy thử — chưa ghi gì.')
cn.close()
