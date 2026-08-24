# -*- coding: utf-8 -*-
"""Đề xuất mã vật tư cho item chưa có mã.                      23/08/2026

Lệnh anh Hưng: "danh mục vật tư chưa có mã thì em tạo đi."

Luật cấp mã chép từ đầu sổ DA (SO-CAP-MA-VAT-TU-DA.tsv):
  <TIỀN TỐ>.<CỤM>.<SỐ> · dùng lại CỤM có sẵn nếu hợp · SỐ = số tiếp theo của dải
  số-thuần trong cụm (kiểm không trùng) · đã có mã khớp spec thì KHÔNG cấp.

BA ĐIỀU MÁY KHÔNG LÀM:
  1. Không đẻ CỤM mới — cụm là phân loại nghiệp vụ, phải người đặt.
  2. Không chọn giữa các cụm đang cạnh tranh (thép tròn có cả T###/TT##; long đen có
     WSH lẫn LGCH mà LGCH thực ra đang chứa bu lông lục giác chìm). Liệt ứng viên,
     để người quyết.
  3. Không ghi vào sổ DA trong vault. Duyệt xong thì xuất tệp cho DA dán vào.

Chạy: python3 scripts/de_xuat_cap_ma_20260823.py [--du-an 095] [--ghi]
"""
import io, os, re, sys, json, collections, psycopg2

GHI   = '--ghi' in sys.argv
MA_DA = sys.argv[sys.argv.index('--du-an')+1] if '--du-an' in sys.argv else '095'

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
    with io.open(env, encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8'); cur = cn.cursor()

# ── Không gian mã đang có ───────────────────────────────────────────────────
cur.execute('SELECT "matCode", prefix, name FROM "MatCode"')
MOI_MA, CUM = set(), collections.defaultdict(list)
for ma, pre, ten in cur.fetchall():
    MOI_MA.add(ma.upper())
    p = ma.split('.')
    if len(p) >= 3:
        CUM[f'{p[0]}.{p[1]}'].append(p[2])

def so_tiep(cum):
    """Số tiếp theo của DẢI SỐ-THUẦN ĐANG DÙNG trong cụm.

    Bẫy đã vấp: 7.159 mã lịch sử không tên (LEGACY_REFERENCE_ONLY /
    HISTORICAL_PRE_2026) nạp ngày 22/08 mang số lạc khổ khác hẳn —
    BL.BULO có 59 mã 3 chữ số (008–364) là dải sống, cộng 4 mã 5 chữ số
    (14070–27130). Lấy max toàn cụm sẽ đẻ ra BL.BULO.27131, vô nghĩa và
    không bao giờ khớp sổ kế toán.

    Dải sống = nhóm số có BỀ RỘNG PHỔ BIẾN NHẤT. Đối chứng: sổ DA cấp gần nhất
    là BL.BULO.364 — đúng bằng max của dải 3 chữ số."""
    thuan = [s for s in CUM.get(cum, []) if s.isdigit()]
    if not thuan: return None, None
    rong = collections.Counter(len(s) for s in thuan).most_common(1)[0][0]
    song = [int(s) for s in thuan if len(s) == rong]
    if not song: return None, None
    return max(song) + 1, rong

# ── Suy cụm ─────────────────────────────────────────────────────────────────
def suy_cum(ten, prof):
    """Trả (cụm, độ_chắc, lý_do, ứng_viên[])."""
    P = (prof or '').upper(); T = (ten or '').lower()

    m = re.match(r'^PL\s*([\d.]+)\s*[Xx]', P)
    if m:
        d = int(round(float(m.group(1)))); k = f'VLC.P{d:03d}'
        return (k, 'CHAC', f'thép tấm dày {d}mm → cụm P{d:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (None, 'THIEU-CUM', f'tấm dày {d}mm — chưa có cụm P{d:03d}', [])

    m = re.match(r'^CHS\s*([\d.]+)', P)
    if m:
        d = int(round(float(m.group(1)))); k = f'VLC.O{d:03d}'
        return (k, 'CHAC', f'thép ống Ø{d} → cụm O{d:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (None, 'THIEU-CUM', f'ống Ø{d} — chưa có cụm O{d:03d}', [])

    la_bulong = bool(re.search(r'BOLT|STUD|SCREW|BULONG|BU L', P + ' ' + T.upper()))
    if la_bulong:
        m = re.search(r'\bM(\d{1,2})(?=[xX×\-\s.]|$)', P)
        if m:                                     # hệ mét → BL.M<cỡ>
            k = f'BL.M{int(m.group(1)):03d}'
            return (k, 'CHAC', f'bu lông hệ mét M{m.group(1)} → cụm đã có {len(CUM[k])} mã', []) \
                   if k in CUM else (None, 'THIEU-CUM', f'bu lông M{m.group(1)} — chưa có cụm', [])
        if re.search(r'\d\s*/\s*\d|"', P):        # hệ inch → BL.BULO (tiền lệ BL.BULO.364)
            return ('BL.BULO', 'CHAC',
                    f'bu lông hệ inch → cụm BULO đã có {len(CUM["BL.BULO"])} mã '
                    f'(tiền lệ sổ DA: BL.BULO.364)', [])

    if 'bông' in T or 'bảo ôn' in T:
        return ('VLC.BODA', 'CHAC', f'bông bảo ôn → cụm BODA đã có {len(CUM["VLC.BODA"])} mã', [])

    # ── Các nhóm CÓ nhiều cụm cạnh tranh: liệt ứng viên, KHÔNG tự chọn ───────
    def uv(*ks):
        return [{'cum': k, 'soMa': len(CUM.get(k, [])),
                 'vidu': next((f'{k}.{s}' for s in sorted(CUM.get(k, []))[:1]), None)}
                for k in ks if k in CUM]

    if re.match(r'^RB\s*[\d.]+', P) or 'thép tròn' in T:
        return (None, 'CUM-MO-HO', 'thép tròn — sổ đang dùng song song T###, TT##, không có luật chọn',
                uv('VLC.T012', 'VLC.T020', 'VLC.TT30'))
    if 'GRATING' in P:
        return (None, 'CUM-MO-HO', 'grating — GRTN và GRTG đều đang dùng',
                uv('VLC.GRTN', 'VLC.GRTG'))
    if 'NUT' in P:
        return (None, 'CUM-MO-HO', 'ê cu — có cả ECU (có tên) và NUT (cả cụm chưa có tên)',
                uv('BL.ECU', 'BL.NUT'))
    if 'WASHER' in P:
        return (None, 'CUM-MO-HO',
                'long đen — cụm WSH chưa có tên nào; LGCH thực ra đang chứa bu lông lục giác chìm',
                uv('BL.WSH', 'BL.LGCH'))
    if 'FLANGE' in P:
        return (None, 'CUM-MO-HO', 'mặt bích — MBBT (bịt) và MBTH (rỗng) tuỳ loại',
                uv('VLP.MBBT', 'VLP.MBTH'))
    if 'GASKET' in P:
        return (None, 'CUM-MO-HO', 'gioăng — GIOA và GDE3 đều đang dùng',
                uv('VLP.GIOA', 'VLP.GDE3'))
    if re.search(r'COUPLING|ELBOW|\bTEE\b|REDUCER', P):
        return (None, 'CUM-MO-HO', 'phụ kiện ống — nằm rải ở VLP và VTS',
                uv('VLP.CTDD', 'VLP.CT90', 'VTS.CUTG'))
    if 'VALVE' in P:
        return (None, 'CHUA-CO-QUY-UOC', 'van — chưa thấy cụm nào trong sổ', [])
    return (None, 'CHUA-CO-QUY-UOC', 'chưa suy được loại vật tư từ quy cách', [])

# ── Sinh đề xuất ────────────────────────────────────────────────────────────
cur.execute("""SELECT n.item, p."itemName", p.profile, p.grade, p.uom, n.phan_muc
               FROM da_noi_item_matcode n JOIN "PrDetail" p ON p."itemCode" = n.item
               WHERE n.du_an = %s AND n.ket_qua = 'CHUA-CO-MA' ORDER BY n.item""", (MA_DA,))
items = cur.fetchall()

dem_cum = collections.Counter()      # cấp nhiều mã trong cùng cụm thì số phải tăng dần
rows, thong_ke, va_cham = [], collections.Counter(), []
for item, ten, prof, grade, uom, pm in items:
    cum, chac, ly, uvs = suy_cum(ten, prof)
    ma = None
    if cum:
        ke, rong = so_tiep(cum)
        if ke is None:
            cum, chac, ly = None, 'THIEU-CUM', f'{cum} chưa có mã số-thuần nào để nối tiếp'
        else:
            ke += dem_cum[cum]; dem_cum[cum] += 1
            ma = f'{cum}.{ke:0{rong}d}'
            if ma.upper() in MOI_MA:            # chốt an toàn, không bao giờ đè mã cũ
                va_cham.append(ma); ma, chac = None, 'THIEU-CUM'
                ly = f'{ly} — nhưng số kế tiếp {ke} đã bị chiếm, cần người xử lý'
    thong_ke[chac] += 1
    rows.append((MA_DA, item, ten or item, prof, grade, uom, pm, cum, ma, ly, chac,
                 json.dumps(uvs, ensure_ascii=False)))

print('⚠  GHI THẬT' if GHI else '○  CHẠY THỬ — thêm --ghi để ghi thật')
print(f'   Dự án {MA_DA} · {len(items)} item chưa có mã\n')
for k in ('CHAC', 'CUM-MO-HO', 'CHUA-CO-QUY-UOC', 'THIEU-CUM'):
    if thong_ke[k]:
        nhan = {'CHAC': 'máy đề xuất được mã (cụm rõ, tiền lệ rõ)',
                'CUM-MO-HO': 'nhiều cụm cạnh tranh — người chọn',
                'CHUA-CO-QUY-UOC': 'chưa có cụm nào hợp — cần đặt cụm mới',
                'THIEU-CUM': 'cụm cần có nhưng chưa tồn tại'}[k]
        print(f'   {thong_ke[k]:>4}  {k:<18} {nhan}')
if va_cham:
    print(f'\n   ⚠ {len(va_cham)} mã bị va chạm số, đã chặn: {", ".join(va_cham[:5])}')

de = [r for r in rows if r[8]]
if de:
    print(f'\n   Mã đề xuất theo cụm:')
    for k, v in collections.Counter(r[7] for r in de).most_common(12):
        ms = sorted(r[8] for r in de if r[7] == k)
        print(f'     {v:>3} × {k:<12} {ms[0]} … {ms[-1]}' if v > 1 else f'     {v:>3} × {k:<12} {ms[0]}')

if GHI:
    cur.executemany("""
      INSERT INTO da_cap_ma_de_xuat
        (du_an,item,ten_vat_tu,profile,grade,uom,phan_muc,cum,ma_de_xuat,ly_do,do_chac,ung_vien)
      VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)
      ON CONFLICT (du_an,item) DO UPDATE SET
        cum=EXCLUDED.cum, ma_de_xuat=EXCLUDED.ma_de_xuat, ly_do=EXCLUDED.ly_do,
        do_chac=EXCLUDED.do_chac, ung_vien=EXCLUDED.ung_vien, nap_luc=now()
      """, rows)                 # KHÔNG đụng trang_thai/ma_chot: giữ nguyên việc đã duyệt
    cn.commit()
    cur.execute('SELECT trang_thai, count(*) FROM da_cap_ma_de_xuat WHERE du_an=%s GROUP BY 1', (MA_DA,))
    print('\n   trong bảng: ' + ' · '.join(f'{t} {n}' for t, n in cur.fetchall()))
else:
    print('\n○  Chạy thử — chưa ghi gì.')
cn.close()
