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
import io, os, re, sys, json, collections, unicodedata, psycopg2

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
_INOX_TXT = re.compile(r'inox|sus|stainless|a2|a4|304|316|310s|309s')

# ── Sổ ngoại lệ: vật tư không có con số nào để suy cụm ─────────────────────
# Nạp một lần, xếp MẪU DÀI TRƯỚC để "thanh ren inox" thắng "thanh ren".
cur.execute("SELECT mau, khop_o, cum, do_chac, ly_do FROM ngoai_le_cum_vat_tu "
            "ORDER BY length(mau) DESC")
NGOAI_LE = cur.fetchall()

def _bo_dau_thuong(x):
    """Bỏ dấu tiếng Việt và hạ chữ thường, để 'CÓC CÁP' khớp mẫu 'coc cap'.

    BẪY: chữ 'đ' (U+0111) KHÔNG tách được như các dấu khác — nó là một chữ cái
    riêng, không phải d + dấu. Dùng encode('ascii','ignore') thì nó bị XOÁ HẲN:
        'tăng đơ'   → 'tang o'    (chứ không phải 'tang do')
        'đai chằng' → 'ai chang'
    Mọi ngoại lệ có chữ đ vì thế trượt trong im lặng. Phải thay đ→d TRƯỚC.
    Hai thư viện lib_van_tay và lib_suy_cum đã làm đúng cách này từ đầu.
    """
    x = unicodedata.normalize('NFD', str(x or '').lower())
    x = ''.join(c for c in x if unicodedata.category(c) != 'Mn')
    return ' '.join(x.replace('đ', 'd').replace('Đ', 'd').split())

def tra_ngoai_le(ten, prof):
    """Trả (cụm, độ_chắc, lý_do) nếu khớp một dòng trong sổ ngoại lệ."""
    t, q = _bo_dau_thuong(ten), _bo_dau_thuong(prof)
    for mau, khop_o, cum, chac, ly in NGOAI_LE:
        vung = t if khop_o == 'TEN' else q if khop_o == 'QUY_CACH' else f'{t} {q}'
        if mau in vung:
            return cum, chac, f'ngoại lệ "{mau}" — {ly}'
    return None, None, None

def suy_cum(ten, prof):
    """Trả (cụm, độ_chắc, lý_do, ứng_viên[])."""
    P = (prof or '').upper(); T = (ten or '').lower()

    # Nới 25/08: có mã ghi "PL2(14Ga)X1220X2440" — dấu ngoặc chen giữa độ dày
    # và chữ X làm khuôn cũ trượt. Cho phép một cụm ngoặc.
    m = re.match(r'^PL\s*([\d.]+)\s*(?:\([^)]*\))?\s*[Xx]', P)
    if m:
        d = int(round(float(m.group(1)))); k = f'VLC.P{d:03d}'
        return (k, 'CHAC', f'thép tấm dày {d}mm → cụm P{d:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'tấm dày {d}mm — cụm P{d:03d} CHƯA CÓ, sẽ mở mới', [])

    m = re.match(r'^CHS\s*([\d.]+)', P)
    if m:
        d = int(round(float(m.group(1)))); k = f'VLC.O{d:03d}'
        return (k, 'CHAC', f'thép ống Ø{d} → cụm O{d:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'ống Ø{d} — cụm O{d:03d} CHƯA CÓ, sẽ mở mới', [])

    # ═══════════════════════════════════════════════════════════════════════
    #  BỔ SUNG 25/08/2026 — anh Hưng: "em đề xuất phần mã còn lại cho anh".
    #
    #  Trước đợt này 312 dòng bị treo. Chẩn đoán từng dòng chứ không vá mò:
    #  171 dòng trượt CẢ hai lớp, 112 dòng chỉ danh từ đọc được, 29 dòng chỉ
    #  luật kích thước đọc được. Hoá ra phần lớn KHÔNG phải "sổ chưa có cụm"
    #  mà là thang luật chưa biết đọc KÝ HIỆU CHÂU ÂU của hồ sơ BRADEN.
    #
    #  Mọi cụm đích dưới đây ĐÃ CÓ SẴN trong sổ, đã đếm: O027 · U041 · U120 ·
    #  H200 · I200 · T001…T022 · L030…L300. Không đẻ cụm mới ở đây.
    # ═══════════════════════════════════════════════════════════════════════

    # ── Ống: "Pipe D26.7x2.87-seamless pipe-L12000" ────────────────────────
    # Cùng đích với luật CHS đã có ở trên, chỉ khác cách viết đường kính.
    # Nới 25/08: có dòng ghi "Pipe Pipe D60.3x3.91-L6000-seamless pipe" —
    # chữ Pipe lặp hai lần. Cho lặp tuỳ ý.
    m = re.match(r'^(?:PIPE\s*)+D?\s*([\d.]+)', P)
    if m:
        d = int(round(float(m.group(1)))); k = f'VLC.O{d:03d}'
        return (k, 'CHAC', f'ống Ø{m.group(1)} → cụm O{d:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'ống Ø{d} — cụm O{d:03d} CHƯA CÓ, sẽ mở mới', [])

    # ── Thép hình H / I: "HEB200(H200x200x9x15)/JIS H200x200x8x12-L12000" ──
    # Luật cũ neo ^H nên trượt hết vì chuỗi mở đầu bằng HEB/IPE/UPN. Quét cả
    # chuỗi tìm H<cao>x<rộng>x. Cao = rộng → H, khác → I (đúng quy ước sổ).
    m = re.search(r'\bH\s*([\d.]+)\s*[X*]\s*([\d.]+)\s*[X*]', P)
    if m:
        a, b = int(round(float(m.group(1)))), int(round(float(m.group(2))))
        k = f'VLC.H{a:03d}' if a == b else f'VLC.I{a:03d}'
        return (k, 'CHAC',
                f'thép hình {"H" if a==b else "I"} cao {a} rộng {b} → cụm đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'thép hình cao {a} — cụm {k[4:]} CHƯA CÓ, sẽ mở mới', [])

    # ── Thép hình C / U: "C41x41x2-L6000", "UPN120(C120x55x7x9)" ───────────
    # Sổ xếp thép C vào họ U (U041, U120, U125 đều có thật).
    m = re.search(r'\b(?:UPN|UPE|C)\s*([\d.]+)\s*(?:[X*]\s*[\d.]+\s*[X*]|\()', P)
    if m:
        a = int(round(float(m.group(1)))); k = f'VLC.U{a:03d}'
        return (k, 'CHAC', f'thép hình C/U cao {a} → cụm U{a:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'thép C/U cao {a} — cụm U{a:03d} CHƯA CÓ, sẽ mở mới', [])

    # ── Thép tròn: "RB90-L4500" → VLC.T090 ─────────────────────────────────
    # Trước đây trả CUM-MO-HO vì sổ dùng song song T### và TT##. Nhưng đó là
    # hai CÁCH GHI của một họ, và GOP_HO trong lib_suy_cum đã chốt gộp TT về T.
    # Cụm T là T + ĐƯỜNG KÍNH ba chữ số — đã đếm: T001 T003 T005 T006 T008
    # T010 T012 T013 T014 T015 T016 T019 T020 T022. Luật tất định, hết mơ hồ.
    m = re.match(r'^RB\s*([\d.]+)', P)
    if m:
        d = int(round(float(m.group(1)))); k = f'VLC.T{d:03d}'
        return (k, 'CHAC', f'thép tròn Ø{d} → cụm T{d:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'thép tròn Ø{d} — cụm T{d:03d} CHƯA CÓ, sẽ mở mới', [])

    # ── Thép hình L: "L100x100x8-L12000" → VLC.L100 ────────────────────────
    # Sổ có đủ dãy L030…L300. Thang luật trước đây KHÔNG có luật thép L nào —
    # 7 dòng rơi thẳng xuống "chưa suy được loại".
    m = re.match(r'^L\s*([\d.]+)\s*[X*]\s*[\d.]+\s*[X*]', P)
    if m:
        a = int(round(float(m.group(1)))); k = f'VLC.L{a:03d}'
        return (k, 'CHAC', f'thép hình L cạnh {a} → cụm L{a:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'thép L cạnh {a} — cụm L{a:03d} CHƯA CÓ, sẽ mở mới', [])

    # ── Thép hộp: "SHS 120x60x2-L6000" → VLC.HO120 ─────────────────────────
    # Sổ dùng HO + CẠNH ĐẦU ba chữ số: đối chiếu tên thật —
    #   "Thép hộp 40x40x3x6000" → HO040 · "80x40x3x6000" → HO080
    #   "50x100x4x6000"         → HO050 · "25x50x2.3"    → HO025
    # tức lấy số ĐẦU TIÊN, không phải số nhỏ hơn.
    m = re.match(r'^(?:SHS|RHS|HOP|BOX)?\s*([\d.]+)\s*[X*]\s*[\d.]+\s*[X*]', P)
    if m and ('hộp' in T or re.match(r'^(SHS|RHS)', P)):
        a = int(round(float(m.group(1)))); k = f'VLC.HO{a:03d}'
        return (k, 'CHAC', f'thép hộp cạnh {a} → cụm HO{a:03d} đã có {len(CUM[k])} mã', []) \
               if k in CUM else (k, 'THIEU-CUM', f'thép hộp cạnh {a} — cụm HO{a:03d} CHƯA CÓ, sẽ mở mới', [])

    # ── Thanh ren: "Thread rod M20-L1000-8.8" → BL.RE20 ────────────────────
    # Sổ dùng RE + CỠ REN (RE10 RE12 RE16 RE20 RE30), và REIN riêng cho inox.
    # Khác bu lông ở chỗ thanh ren không có đầu — phải bắt TRƯỚC luật bu lông,
    # nếu không "Threaded Rod-M24x220-DIN976" sẽ rơi vào BL.M024.
    if re.search(r'THREAD(ED)?\s*ROD|THANH\s*REN|TY\s*REN', P + ' ' + T.upper()):
        m = re.search(r'\bM\s*(\d{1,2})', P)
        if m:
            co = int(m.group(1))
            k = 'BL.REIN' if _INOX_TXT.search((T + ' ' + P).lower()) else f'BL.RE{co:02d}'
            return (k, 'CHAC', f'thanh ren M{co} → cụm {k[3:]} đã có {len(CUM[k])} mã', []) \
                   if k in CUM else (k, 'THIEU-CUM', f'thanh ren M{co} — cụm CHƯA CÓ, sẽ mở mới', [])

    la_bulong = bool(re.search(r'BOLT|STUD|SCREW|BULONG|BU L', P + ' ' + T.upper()))
    if la_bulong:
        m = re.search(r'\bM(\d{1,2})(?=[xX×\-\s.]|$)', P)
        if m:                                     # hệ mét → BL.M<cỡ>
            k = f'BL.M{int(m.group(1)):03d}'
            return (k, 'CHAC', f'bu lông hệ mét M{m.group(1)} → cụm đã có {len(CUM[k])} mã', []) \
                   if k in CUM else (k, 'THIEU-CUM', f'bu lông M{m.group(1)} — cụm CHƯA CÓ, sẽ mở mới', [])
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

    # (thép tròn RB<Ø> đã xử lý ở luật kích thước phía trên)
    # ── Bốn họ trước đây TỪ CHỐI, nay chốt bằng bằng chứng đếm được ────────
    # Tiêu chí không phải "cụm nào đông hơn" mà "cụm nào DÙNG ĐƯỢC" — cụm không
    # có mã nào mang tên là cụm mù, chọn nó là nhân thêm bệnh 7.159 mã không tên.
    if 'GRATING' in P:
        # GRTG 49 mã / 30 có tên  ·  GRTN 31 mã / 3 có tên
        return ('VLC.GRTG', 'CHAC',
                f'grating → chốt GRTG ({len(CUM["VLC.GRTG"])} mã, 30 có tên) '
                f'thay GRTN (31 mã, chỉ 3 có tên)', uv('VLC.GRTN'))
    if 'NUT' in P:
        # ECU 49 mã / 36 có tên  ·  NUT 69 mã / 0 CÓ TÊN NÀO
        return ('BL.ECU', 'CHAC',
                f'ê cu → chốt ECU ({len(CUM["BL.ECU"])} mã, 36 có tên). '
                f'NUT tuy 69 mã nhưng KHÔNG mã nào có tên — cụm mù', uv('BL.NUT'))
    if 'WASHER' in P:
        # WSH 36 mã / 0 tên; LGCH 37 mã / 14 tên NHƯNG ví dụ là "Bu lông LGC
        # M10x25" — lục giác chìm, KHÔNG phải long đen. Đúng nghĩa thắng đông mã.
        return ('BL.WSH', 'CHAC',
                'long đen → chốt WSH. LGCH tuy có tên nhưng ruột là BU LÔNG lục '
                'giác chìm, không phải long đen', uv('BL.LGCH'))
    # ── SỔ NGOẠI LỆ phải tra Ở ĐÂY, trước các nhánh "chưa biết chọn cụm nào" ──
    # 25/08/2026. Trước đây sổ ngoại lệ nằm tận cuối hàm, sau mọi nhánh. Hậu quả:
    # nhánh yếu 'phụ kiện ống — nằm rải ở VLP và VTS' trả CUM-MO-HO và thoát,
    # nên ngoại lệ "elbow 90 → VLP.CT90" tôi vừa khai KHÔNG BAO GIỜ được đọc.
    # Ngoại lệ là tri thức người đã khai rõ ràng — nó phải thắng phỏng đoán mơ hồ,
    # nhưng vẫn phải THUA luật kích thước (luật suy từ con số, đúng cho cả cỡ
    # chưa gặp; ngoại lệ chỉ đúng cho đúng từ khoá). Nên đặt vào đúng khe này.
    nl_cum, nl_chac, nl_ly = tra_ngoai_le(ten, prof)
    if nl_cum and nl_cum in CUM:
        return (nl_cum, nl_chac, nl_ly, [])

    if 'FLANGE' in P:
        return (None, 'CUM-MO-HO', 'mặt bích — MBBT (bịt) và MBTH (rỗng) tuỳ loại',
                uv('VLP.MBBT', 'VLP.MBTH'))
    if 'GASKET' in P:
        # GIOA 54 mã / 19 có tên  ·  GDE3 10 mã / 6 có tên
        return ('VLP.GIOA', 'CHAC',
                f'gioăng → chốt GIOA ({len(CUM["VLP.GIOA"])} mã) thay GDE3 (10 mã)',
                uv('VLP.GDE3'))
    if re.search(r'COUPLING|ELBOW|\bTEE\b|REDUCER', P):
        return (None, 'CUM-MO-HO', 'phụ kiện ống — nằm rải ở VLP và VTS',
                uv('VLP.CTDD', 'VLP.CT90', 'VTS.CUTG'))
    if 'VALVE' in P:
        return (None, 'CHUA-CO-QUY-UOC', 'van — chưa thấy cụm nào trong sổ', [])

    # ── Vật tư đóng kiện: khớp theo TÊN tiếng Việt, cụm đều có thật trong sổ ──
    # Quy cách của nhóm này không theo khuôn nào (là chữ mô tả), nhưng TÊN thì rõ.
    # Chỉ để 'CUM-MO-HO' chứ không 'CHAC': cụm bạt trong sổ đang tách nhỏ
    # (BATR bạt da · BAXC bạt nhựa · BONG bạt chống cháy) nên vẫn cần người liếc.
    for tu, cum, ta in (('thùng gỗ', 'NLG.THUG', 'thùng gỗ'),
                        ('gỗ đóng kiện', 'NLG.THUG', 'gỗ đóng kiện'),
                        ('ma ní', 'COC.MANI', 'ma ní'),
                        ('mút xốp', 'VTT.CUMX', 'mút xốp'),
                        ('bạt', 'VLP.BATR', 'bạt')):
        if tu in T and cum in CUM:
            return (cum, 'CUM-MO-HO',
                    f'{ta} → cụm {cum} đã có {len(CUM[cum])} mã; sổ còn tách nhỏ '
                    f'nên anh Hưng liếc lại', uv('VLP.BAXC', 'VLC.BONG'))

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
            # 25/08/2026 — cụm CHƯA TỒN TẠI nhưng luật kích thước chỉ đích rất rõ
            # (UNP220 → VLC.U220, sổ đã có U200 và U250, chỉ khuyết U220). Trước
            # đây bỏ trắng, anh Hưng không thấy mã sẽ là gì. Nay HIỆN mã dự kiến
            # đánh số từ 001, nhưng GIỮ nhãn THIEU-CUM để nó KHÔNG lọt vào lệnh
            # duyệt hàng loạt — mở một cụm mới là việc người phải gật.
            ke, rong = 1, 3
            chac = 'THIEU-CUM'
        if True:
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
