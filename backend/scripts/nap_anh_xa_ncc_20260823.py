# -*- coding: utf-8 -*-
"""Rút tên NCC từ tracker Đức và dựng bảng ánh xạ chờ anh Hưng duyệt.  23/08/2026

Máy CHỈ đề xuất ứng viên — không tự chốt mã nào. Mọi dòng vào bảng ở trạng thái
CHO-DUYET; anh Hưng bấm duyệt trên màn hình /anh-xa-ncc.

Chạy: python3 scripts/nap_anh_xa_ncc_20260823.py [--du-an 095] [--ghi]
"""
import io
import os
import openpyxl, re, sys, json, unicodedata, collections, psycopg2

GHI   = '--ghi' in sys.argv
MA_DA = sys.argv[sys.argv.index('--du-an')+1] if '--du-an' in sys.argv else '095'
V   = '/Users/trinhhuuhung/Desktop/HUNGAI/HUNGTH OBSIDIAN V/HUNGTH OBSIDIAN'
TRK = (f'{V}/IBSHI/mua-hang/00.DATA/10 TH-MUA SẮM CÁC GÓI/Cập nhật 07-08-2026'
       f'/2026 08 07 Theo dõi dự án {MA_DA}_Rev D1.xlsx')
def _dsn():
    """Đọc DATABASE_URL từ backend/.env — KHÔNG chép mật khẩu vào mã nguồn
    (kho này công khai trên GitHub)."""
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
    with io.open(env, encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL trong môi trường hoặc backend/.env')

DSN = _dsn()

# ── 1. Rút tên NCC + đếm đợt / dòng giá ────────────────────────────────────
wb = openpyxl.load_workbook(TRK, data_only=True)
ncc = collections.defaultdict(lambda: {'dot': set(), 'dong': 0})
for s in wb.sheetnames:
    ws = wb[s]
    if 'BID ANALYSIS' not in str(ws.cell(1, 1).value or '').upper():
        continue
    hr = next((r for r in range(8, 13)
               if any('đơn giá' in str(ws.cell(r, c).value or '').lower()
                      for c in range(10, ws.max_column + 1))), None)
    if not hr:
        continue
    for c in range(10, ws.max_column + 1):
        if 'đơn giá' not in str(ws.cell(hr, c).value or '').lower():
            continue
        nm = next((str(ws.cell(hr - 1, cc).value).strip()
                   for cc in (c - 1, c - 2, c)
                   if ws.cell(hr - 1, cc).value
                   and len(str(ws.cell(hr - 1, cc).value).strip()) > 2
                   and 'phạm vi' not in str(ws.cell(hr - 1, cc).value).lower()), None)
        if not nm or 'dự toán' in nm.lower():
            continue                       # cột dự toán KHÔNG phải nhà cung cấp
        nm = ' '.join(nm.split())
        ncc[nm]['dot'].add(s)
        for r in range(hr + 1, ws.max_row + 1):
            v = ws.cell(r, c).value
            if isinstance(v, (int, float)) and v > 0:
                ncc[nm]['dong'] += 1

# ── 2. Đề xuất ứng viên từ sổ mã NCC đã khoá ───────────────────────────────
cn = psycopg2.connect(DSN); cn.set_client_encoding('UTF8'); cur = cn.cursor()
cur.execute('SELECT code, name, "shortName", "accountingCode" FROM "Vendor"')

DUOI   = re.compile(r'\b(co\.?,?\s*ltd|co\.?,?\s*limited|joint stock company|jsc|gmbh|pte\.?\s*ltd|inc)\b\.?', re.I)
PREFIX = re.compile(r'^(công ty|cty|c\.ty)\s*(tnhh|cổ phần|cp|mtv)?\s*', re.I)
def chuan(s):
    s = ' '.join(str(s or '').split()).lower()
    s = DUOI.sub(' ', s); s = PREFIX.sub('', s)
    return ' '.join(re.sub(r'[^\w\s]', ' ', s, flags=re.UNICODE).split())
def bo_dau(s):
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').replace('đ', 'd')

KHO = [dict(code=c, name=n, k_name=chuan(n), k_short=chuan(sh), k_acc=chuan(a),
            a_name=bo_dau(chuan(n)), a_short=bo_dau(chuan(sh)))
       for c, n, sh, a in cur.fetchall()]

def de_xuat(ten):
    k = chuan(ten); a = bo_dau(k)
    if not k: return []
    ra = []
    for v in KHO:
        d = ly = 0, ''
        if   k == v['k_name']:  d, ly = 100, 'trùng tên pháp lý'
        elif k == v['k_short']: d, ly = 98,  'trùng tên gọi tắt'
        elif k == v['k_acc']:   d, ly = 96,  'trùng mã kế toán'
        elif a == v['a_name']:  d, ly = 94,  'trùng tên (bỏ dấu)'
        elif a == v['a_short']: d, ly = 92,  'trùng tên gọi tắt (bỏ dấu)'
        elif len(a) >= 4 and v['a_short'] and (a in v['a_short'] or v['a_short'] in a):
                                d, ly = 82,  'chứa nhau ở tên gọi tắt'
        elif len(a) >= 5 and v['a_name'] and (a in v['a_name'] or v['a_name'] in a):
                                d, ly = 78,  'chứa nhau ở tên pháp lý'
        else:
            t1, t2 = set(a.split()), set(v['a_name'].split())
            if t1 and t2 and len(t1 & t2) / len(t1 | t2) >= 0.5:
                j = len(t1 & t2) / len(t1 | t2)
                d, ly = int(60 * j + 20), f'trùng {len(t1&t2)}/{len(t1|t2)} từ'
            else:
                continue
        ra.append(dict(diem=d, code=v['code'], name=v['name'], ly_do=ly))
    return sorted(ra, key=lambda x: -x['diem'])[:3]

GHEP = re.compile(r'/|(?<=\s)\+(?=\s)')
rows = []
for ten, v in sorted(ncc.items(), key=lambda x: -x[1]['dong']):
    ghep = bool(GHEP.search(ten))
    rows.append((MA_DA, ten, 'GHEP' if ghep else 'DON',
                 len(v['dot']), v['dong'],
                 json.dumps([] if ghep else de_xuat(ten), ensure_ascii=False)))

print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để ghi thật')
print(f'   Dự án {MA_DA} · {len(rows)} tên NCC · '
      f'{sum(r[4] for r in rows)} dòng giá · {sum(r[3] for r in rows)} lượt xuất hiện\n')
don  = [r for r in rows if r[2] == 'DON']
ghep = [r for r in rows if r[2] == 'GHEP']
manh = [r for r in don if (json.loads(r[5]) or [{}])[0].get('diem', 0) >= 92]
print(f'   tên đơn {len(don)} · tên ghép {len(ghep)}')
print(f'   trong tên đơn: {len(manh)} có ứng viên mạnh (≥92đ) · '
      f'{len(don)-len(manh)} máy không chắc')
print(f'   → TẤT CẢ vào bảng ở trạng thái CHO-DUYET, máy không tự chốt mã nào')

if GHI:
    cur.executemany("""
      INSERT INTO da_anh_xa_ncc (du_an, ten_trong_sheet, loai, so_dot, so_dong_gia, ung_vien)
      VALUES (%s,%s,%s,%s,%s,%s::jsonb)
      ON CONFLICT (du_an, ten_trong_sheet) DO UPDATE SET
        so_dot=EXCLUDED.so_dot, so_dong_gia=EXCLUDED.so_dong_gia,
        ung_vien=EXCLUDED.ung_vien, loai=EXCLUDED.loai
    """, rows)                      # KHÔNG đụng trang_thai/vendor_codes: giữ nguyên việc anh đã duyệt
    cn.commit()
    cur.execute('SELECT trang_thai, count(*) FROM da_anh_xa_ncc WHERE du_an=%s GROUP BY 1', (MA_DA,))
    print('\n   trong bảng: ' + ' · '.join(f'{t} {n}' for t, n in cur.fetchall()))
cn.close()
