# -*- coding: utf-8 -*-
"""Áp BẢNG CỤM CHUẨN để sinh mã cho item chưa có mã.           24/08/2026

Anh Hưng chốt: lấy cụm trội của sổ làm cụm CHUẨN. Từ đó mã là HÀM TẤT ĐỊNH của quy cách,
không còn là phép đoán — cùng quy cách luôn ra cùng mã, chạy lại bao nhiêu lần cũng thế.

Ba lớp, lớp nào khớp trước thì dừng, mỗi lớp để lại MỘT CÂU CĂN CỨ đọc trong một giây:
  1. Luật kích thước — quy cách PL/CHS/RB/L/C/U/RHS/SHS/H + số → cụm = hình dáng + cỡ
  2. Tra bảng cụm chuẩn qua láng giềng gần nhất, rồi quy về ĐẠI DIỆN CHUẨN của nhóm
  3. Cấp số = số tiếp theo của dải đang dùng trong cụm

Chạy: python3 scripts/ap_cum_chuan_20260824.py [--du-an 095] [--ghi]
"""
import io, os, re, sys, csv, json, collections, psycopg2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib_suy_cum import BoPhanLoai, luat_kich_thuoc, danh_tu_cum, HO_CO_SO

GHI   = '--ghi' in sys.argv
SAN_GIONG = 0.25   # dưới ngưỡng này coi như sổ chưa có cụm hợp
MA_DA = sys.argv[sys.argv.index('--du-an')+1] if '--du-an' in sys.argv else '095'
G = os.path.dirname(os.path.abspath(__file__))

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    with io.open(os.path.join(G, '..', '.env'), encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

# ── Bảng cụm chuẩn ──────────────────────────────────────────────────────────
CHUAN = {}
with io.open(os.path.join(G, '..', '..', 'docs', 'BANG-CUM-CHUAN-20260824.tsv'),
             encoding='utf-8') as f:
    for r in csv.DictReader(f, delimiter='\t'):
        CHUAN[r['cum_chuan']] = r['cum_chuan']
        for g in (r['cac_cum_gop_vao'] or '').split():
            CHUAN[g] = r['cum_chuan']
print(f'Bảng cụm chuẩn: {len(set(CHUAN.values()))} cụm chuẩn · {len(CHUAN)-len(set(CHUAN.values()))} cụm gộp')

cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()
cur.execute("""
  SELECT "matCode", name         FROM "MatCode" WHERE name<>'(chưa có tên)' AND "matCode" ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT "matCode", "nameKetoan" FROM "MatCode" WHERE "nameKetoan" IS NOT NULL AND "matCode" ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT mat_code, ten_vat_tu    FROM da_phieu_nhap_ke_toan
   WHERE mat_code IS NOT NULL AND ten_vat_tu IS NOT NULL AND mat_code ~ '^[A-Z]+\\.[A-Z0-9]+\\.'
  UNION ALL
  SELECT n.mat_code, COALESCE(p."itemName",'')||' | '||COALESCE(p.profile,'')||' | '||COALESCE(p.grade,'')
    FROM da_noi_item_matcode n JOIN "PrDetail" p ON p."itemCode"=n.item WHERE n.ket_qua='NOI-DUY-NHAT'""")
def ho(ma):
    p = ma.split('.'); m = re.match(r'^([A-Z]+)(\d+)$', p[1])
    h = f'{p[0]}.{m.group(1)}' if m else f'{p[0]}.{p[1]}'
    return CHUAN.get(h, h)
cap = [(t, ho(m)) for m, t in cur.fetchall() if t and t.strip()]
bpl = BoPhanLoai(cap)
print(f'Bộ học: {len(cap)} cặp · {len(set(l for _, l in cap))} cụm chuẩn')

cur.execute('SELECT "matCode" FROM "MatCode"')
DAI = collections.defaultdict(list)
for (ma,) in cur.fetchall():
    p = ma.split('.')
    if len(p) >= 3 and p[2].isdigit(): DAI[f'{p[0]}.{p[1]}'].append(p[2])

def so_tiep(cum, lech=0):
    """Số tiếp theo của dải đang dùng. Cụm CHƯA có mã nào thì mở dải mới từ 001 —
    đó là chuyện bình thường: một cỡ vật tư lần đầu được mua."""
    t = DAI.get(cum, [])
    if not t: return f'{1+lech:03d}'
    rong = collections.Counter(len(s) for s in t).most_common(1)[0][0]
    song = [int(s) for s in t if len(s) == rong]
    return f'{max(song)+1+lech:0{rong}d}' if song else f'{1+lech:03d}'

def so_dau(txt, ho=None):
    """Kích thước chính. Với họ bu lông hệ mét thì phải lấy CỠ REN (M10), không lấy
    số đầu tiên — "UBOLT_DN40_M10" số đầu là 40 (đường kính ống) chứ không phải cỡ ren."""
    t = re.sub(r'\([^)]*\)', ' ', txt).replace(',', '.')
    if ho in ('BL.M', 'BL.RE'):
        m = re.search(r'(?<![a-z0-9])M\s*(\d{1,2})(?![0-9])', t, re.I)
        if m: return int(m.group(1))
    m = re.search(r'(\d+(?:[.,]\d+)?)', t)
    return int(float(m.group(1))) if m else None

cur.execute("""SELECT item, ten_vat_tu, COALESCE(profile,''), COALESCE(phan_muc,'')
               FROM da_cap_ma_de_xuat WHERE du_an=%s AND trang_thai='CHO-DUYET' ORDER BY item""",
            (MA_DA,))
items = cur.fetchall()

dem = collections.Counter(); rows = []; tk = collections.Counter()
for item, ten, prof, pm in items:
    cum, lop = luat_kich_thuoc(prof)
    dt, dt_ly = (None, None) if cum else danh_tu_cum(ten, prof)
    if cum:
        cum = CHUAN.get(cum, cum); can_cu = f'Luật kích thước · {lop} · quy cách "{prof[:26]}"'
        chac = 'CHAC'
    elif dt:
        # Danh từ chỉ loại thắng độ-giống: NUT là ê cu, không thể là bu lông.
        h = CHUAN.get(dt, dt); lop = 'danh từ'
        if h in HO_CO_SO:
            # Họ này phân theo cỡ (BL.M → BL.M014), phải gắn thêm kích thước.
            d = so_dau(f'{prof} {ten}', h)
            if d is None:
                rows.append((MA_DA, item, None, None,
                             f'Cụm chuẩn {h} ({dt_ly}) cần kích thước, mô tả không có',
                             'CUM-MO-HO', '[]')); tk['thiếu số'] += 1; continue
            cum = f'{h}{d:03d}'
        else:
            cum = h
        can_cu = f'Cụm chuẩn {cum} · {dt_ly}'
        chac = 'CHAC'
    else:
        h, tin, lang = bpl.doan(f'{ten} {prof}')
        # SÀN ĐỘ GIỐNG. Lớp này luôn trả về một cụm, kể cả khi sổ không có chỗ nào hợp —
        # đo thật: "LINER CLAMP" bị đẩy vào VLP.SON (sơn), "ladder tread" vào BAH.KIBH
        # (kính bảo hộ), cả 5 ca đều nằm dưới 0,25. Thà kết luận "sổ chưa có cụm hợp,
        # cần đặt cụm mới" — đó cũng là một kết luận ĐÚNG — còn hơn gán bậy.
        if h is None or tin < SAN_GIONG:
            rows.append((MA_DA, item, None, None,
                         f'Sổ chưa có cụm nào hợp loại này (giống nhất chỉ {tin:.2f}'
                         + (f' — "{lang[0][2][:26]}"' if lang else '') + ') → cần đặt cụm mới',
                         'CHUA-CO-QUY-UOC',
                         json.dumps([{'cum': c, 'soMa': len(DAI.get(c, [])), 'vidu': t[:40]}
                                     for c, sm, t in lang[:3]], ensure_ascii=False)))
            tk['sổ chưa có cụm hợp'] += 1; continue
        h = CHUAN.get(h, h)
        if h in HO_CO_SO:
            d = so_dau(f'{prof} {ten}', h)
            if d is None:
                rows.append((MA_DA, item, None, None,
                             f'Cụm chuẩn {h} cần kích thước, mô tả không có số',
                             'CUM-MO-HO', json.dumps([{'cum': h, 'soMa': len(DAI.get(h, [])), 'vidu': None}],
                                                     ensure_ascii=False)))
                tk['thiếu số'] += 1; continue
            cum = f'{h}{d:03d}'
        else:
            cum = h
        giong = lang[0][2] if lang else ''
        can_cu = f'Cụm chuẩn {h} · giống "{giong[:30]}" · tin {tin:.2f}'
        chac = 'CHAC' if tin >= 0.8 else 'CUM-MO-HO' if tin >= 0.4 else 'CHUA-CO-QUY-UOC'

    ke = so_tiep(cum, dem[cum]); dem[cum] += 1
    ma = f'{cum}.{ke}' if ke else None
    if not ke: can_cu += f' · cụm {cum} chưa có dải số để nối tiếp'
    rows.append((MA_DA, item, cum, ma, can_cu, chac if ma else 'THIEU-CUM',
                 json.dumps([{'cum': c, 'soMa': len(DAI.get(c, [])), 'vidu': t[:40]}
                             for c, s, t in (lang[:3] if not lop else [])], ensure_ascii=False)))
    tk[{'danh từ':'danh từ chỉ loại'}.get(lop, 'luật kích thước' if lop else 'độ giống')] += 1

n = len(items); co = sum(1 for r in rows if r[3])
print('\n⚠  GHI THẬT' if GHI else '\n○  CHẠY THỬ — thêm --ghi để ghi thật')
print(f'   {n} dòng · sinh được mã đầy đủ {co}/{n} = {100*co/n:.1f}%')
for k, v in tk.most_common(): print(f'     {v:>4}  {k}')

if GHI:
    cur.executemany("""UPDATE da_cap_ma_de_xuat
         SET cum=%s, ma_de_xuat=%s, ly_do=%s, do_chac=%s, ung_vien=%s::jsonb, nap_luc=now()
       WHERE du_an=%s AND item=%s AND trang_thai='CHO-DUYET'""",
       [(r[2], r[3], r[4], r[5], r[6], r[0], r[1]) for r in rows])
    cn.commit()
    print('   ✓ đã ghi')
cn.close()
