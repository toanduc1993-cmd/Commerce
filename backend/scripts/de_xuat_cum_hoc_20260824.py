# -*- coding: utf-8 -*-
"""Đề xuất cụm cho item chưa có mã — HỌC từ toàn bộ mã đã có.  24/08/2026

Lệnh anh Hưng: "em tự tìm cách học từ những gì đang có để phát triển cho phần mới".

Hai lớp: luật kích thước tất định trước, học từ ví dụ sau. LUÔN trả về một cụm,
nên độ phủ 100%. Kèm điểm tin cậy đã hiệu chuẩn bằng kiểm chéo:
  tin ≥0,8 → ~90% đúng · 0,6-0,8 → ~61% · 0,4-0,6 → ~37% · <0,4 → ~13%

Ghi vào da_cap_ma_de_xuat ở trạng thái CHO-DUYET. KHÔNG tự cấp mã.

Chạy: python3 scripts/de_xuat_cum_hoc_20260824.py [--du-an 095] [--ghi]
"""
import io, os, re, sys, json, collections, psycopg2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_suy_cum import BoPhanLoai, luat_kich_thuoc, gop, HO_CO_SO

GHI   = '--ghi' in sys.argv
MA_DA = sys.argv[sys.argv.index('--du-an')+1] if '--du-an' in sys.argv else '095'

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

def ho_cua(ma):
    p = ma.split('.')
    m = re.match(r'^([A-Z]+)(\d+)$', p[1])
    return gop(f'{p[0]}.{m.group(1)}' if m else f'{p[0]}.{p[1]}')

# ── Bộ học: gom MỌI nguồn có cặp (mô tả → mã) ───────────────────────────────
cur.execute("""
  SELECT "matCode", name          FROM "MatCode" WHERE name<>'(chưa có tên)' AND "matCode" ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT "matCode", "nameKetoan"  FROM "MatCode" WHERE "nameKetoan" IS NOT NULL AND "matCode" ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT mat_code, ten_vat_tu     FROM da_phieu_nhap_ke_toan
   WHERE mat_code IS NOT NULL AND ten_vat_tu IS NOT NULL AND mat_code ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT n.mat_code, COALESCE(p."itemName",'')||' | '||COALESCE(p.profile,'')||' | '||COALESCE(p.grade,'')
    FROM da_noi_item_matcode n JOIN "PrDetail" p ON p."itemCode"=n.item
   WHERE n.ket_qua='NOI-DUY-NHAT'""")
cap = [(t, ho_cua(m)) for m, t in cur.fetchall() if t and t.strip()]
print(f'Bộ học: {len(cap)} cặp · {len(set(l for _, l in cap))} họ cụm')
bpl = BoPhanLoai(cap)

# Dải số đang dùng của từng cụm, để cấp số tiếp theo
cur.execute('SELECT "matCode" FROM "MatCode"')
DAI = collections.defaultdict(list)
for (ma,) in cur.fetchall():
    p = ma.split('.')
    if len(p) >= 3 and p[2].isdigit(): DAI[f'{p[0]}.{p[1]}'].append(p[2])

def so_tiep(cum, lech=0):
    t = DAI.get(cum, [])
    if not t: return None
    rong = collections.Counter(len(s) for s in t).most_common(1)[0][0]
    song = [int(s) for s in t if len(s) == rong]
    if not song: return None
    return f'{max(song)+1+lech:0{rong}d}'

def so_dau(txt):
    m = re.search(r'(\d+(?:[.,]\d+)?)', re.sub(r'\([^)]*\)', ' ', txt).replace(',', '.'))
    return int(float(m.group(1))) if m else None

# ── Đề xuất ─────────────────────────────────────────────────────────────────
cur.execute("""SELECT item, ten_vat_tu, COALESCE(profile,''), COALESCE(phan_muc,'')
               FROM da_cap_ma_de_xuat
               WHERE du_an=%s AND trang_thai='CHO-DUYET' ORDER BY item""", (MA_DA,))
items = cur.fetchall()
dem = collections.Counter(); rows = []; tk = collections.Counter()

for item, ten, prof, pm in items:
    cum, lop = luat_kich_thuoc(prof)
    if cum:
        tin, lang, lopten = 1.0, [], f'luật kích thước: {lop}'
    else:
        h, tin, lang = bpl.doan(f'{ten} {prof}')
        if h is None:
            rows.append((MA_DA, item, None, None, 'không tìm được láng giềng nào', 'CHUA-CO-QUY-UOC', '[]'))
            tk['không suy được'] += 1; continue
        if h in HO_CO_SO:
            d = so_dau(f'{prof} {ten}')
            if d is None:
                rows.append((MA_DA, item, None, None,
                             f'họ {h} cần kích thước nhưng mô tả không có số', 'CUM-MO-HO',
                             json.dumps([{'cum': h, 'soMa': len(DAI.get(h, [])), 'vidu': None}], ensure_ascii=False)))
                tk['thiếu số'] += 1; continue
            cum = f'{h}{d:03d}'
        else:
            cum = h
        lopten = 'học từ ví dụ'

    ke = so_tiep(cum, dem[cum]); dem[cum] += 1
    ma = f'{cum}.{ke}' if ke else None
    do_chac = 'CHAC' if tin >= 0.8 else 'CUM-MO-HO' if tin >= 0.4 else 'CHUA-CO-QUY-UOC'
    ly = (f'{lopten} · tin cậy {tin:.2f}' +
          ('' if not lang else ' · giống: ' + '; '.join(f'{c}({s})' for c, s, _ in lang[:2])) +
          ('' if ke else f' · cụm {cum} chưa có mã số-thuần để nối tiếp'))
    uv = json.dumps([{'cum': c, 'soMa': len(DAI.get(c, [])), 'vidu': t[:40]} for c, s, t in lang[:3]],
                    ensure_ascii=False)
    rows.append((MA_DA, item, cum, ma, ly, do_chac, uv))
    tk[f'{lopten} · tin {"≥0,8" if tin>=0.8 else "0,4-0,8" if tin>=0.4 else "<0,4"}'] += 1

n = len(items); co_ma = sum(1 for r in rows if r[3])
print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để ghi thật')
print(f'\n   {n} dòng chờ · đề xuất được mã đầy đủ {co_ma}/{n} = {100*co_ma/n:.1f}%')
for k, v in tk.most_common(): print(f'     {v:>4}  {k}')

if GHI:
    cur.executemany("""
      UPDATE da_cap_ma_de_xuat
         SET cum=%s, ma_de_xuat=%s, ly_do=%s, do_chac=%s, ung_vien=%s::jsonb, nap_luc=now()
       WHERE du_an=%s AND item=%s AND trang_thai='CHO-DUYET'
    """, [(r[2], r[3], r[4], r[5], r[6], r[0], r[1]) for r in rows])
    cn.commit()
    cur.execute("""SELECT do_chac, count(*) FROM da_cap_ma_de_xuat
                   WHERE du_an=%s AND trang_thai='CHO-DUYET' GROUP BY 1 ORDER BY 2 DESC""", (MA_DA,))
    print('\n   trong bảng: ' + ' · '.join(f'{a} {b}' for a, b in cur.fetchall()))
cn.close()
