#!/usr/bin/env python3
"""
boc_hop_dong_ngan_20260828.py — bóc 113 hợp đồng trong rổ 01-HOP-DONG của chị Ngần.

HAI PHÉP KIỂM ĐỘC LẬP, SẴN TRONG CHỨNG TỪ — không tin một đường:
  1. TỪNG DÒNG:  số lượng × đơn giá = thành tiền   (chứng từ in cả ba số)
  2. TOÀN PHIẾU: tổng bằng SỐ  ↔  tổng bằng CHỮ    (99/113 hợp đồng có "Bằng chữ")
Dòng nào không qua phép 1 thì giữ nguyên số đọc được nhưng GẮN CỜ, không sửa cho khớp.
Hợp đồng nào lệch ở phép 2 thì không nạp tiền, chờ người soát.

VÌ SAO KHÔNG SỬA SỐ CHO KHỚP: OCR đọc "46:000,00" (nhầm dấu chấm thành hai chấm) là
chuyện thường. Nếu thấy lệch rồi tự chỉnh một số cho phép nhân đúng thì ta đang BỊA ra
con số hợp lý, và mất luôn dấu hiệu để người soát biết chỗ nào cần xem.

Số tiếng Việt: "405.000,00" · "46:000,00" · "2.760.000" · kiểu Anh "1,638,000".
"""
import json, pickle, re, sys, unicodedata, collections
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from so_bang_chu import doc_so

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

def kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    return ''.join(c for c in unicodedata.normalize('NFD', s)
                   if unicodedata.category(c) != 'Mn').lower()

# Số tiền/số lượng: cho phép OCR đọc '.' thành ':' hoặc ';'.
# TUYỆT ĐỐI KHÔNG cho dấu cách vào lớp ký tự này: "46:000,00 2.760.000" sẽ dính thành
# MỘT số 46 nghìn tỷ, và phép kiểm SL × đơn giá hỏng hết — đo được 2% qua thay vì 90%.
# Số trên chứng từ luôn cách nhau bằng khoảng trắng; đó chính là ranh giới cần giữ.
RE_SO = re.compile(r'\d[\d.,:;]{0,18}\d|\d')

def so(t):
    """Chuỗi số kiểu Việt/Anh → float. Trả None nếu không ra số hợp lệ."""
    t = str(t).strip().replace(' ', '').replace(':', '.').replace(';', '.')
    if not re.fullmatch(r'[\d.,]+', t or ''): return None
    # phần thập phân là cụm CUỐI có 1-2 chữ số sau dấu phân cách
    m = re.fullmatch(r'(.*)[.,](\d{1,2})', t)
    if m and re.search(r'[.,]\d{3}', m.group(1) + '.000'):
        nguyen, le = m.group(1), m.group(2)
    else:
        nguyen, le = t, ''
    nguyen = re.sub(r'[.,]', '', nguyen)
    if not nguyen.isdigit(): return None
    try: return float(f'{nguyen}.{le}') if le else float(nguyen)
    except ValueError: return None

RE_DAU  = re.compile(r'ten hang|ten vat tu|commodity|description of goods')
RE_CUOI = re.compile(r'cong tien hang|tong tien hang|tong cong|cong \(|total amount|'
                     r'thue suat|thue gtgt|nguoi mua hang|dai dien ben')

def bang_hang(chu):
    d = chu.split('\n'); k = [kd(x) for x in d]
    i0 = next((i for i, x in enumerate(k) if RE_DAU.search(x)), None)
    if i0 is None: return []
    i1 = next((i for i in range(i0 + 1, len(k)) if RE_CUOI.search(k[i])), min(i0 + 60, len(d)))
    ra = []
    for dong in d[i0 + 1:i1]:
        t = dong.strip(' |')
        if len(t) < 10: continue
        cs = [so(x) for x in RE_SO.findall(t)]
        cs = [x for x in cs if x is not None and x > 0]
        if len(cs) < 3: continue                     # cần ít nhất SL · đơn giá · thành tiền
        # Tên hàng: chữ trước con số lớn đầu tiên, bỏ số thứ tự dòng
        ten = re.sub(r'^\W*\d{1,2}\s*[|.)]?\s*', '', t)
        ten = re.split(r'\s{2,}|\|', ten)[0]
        ten = re.sub(r'\s+', ' ', ten).strip(' .|-_')
        if len(ten) < 5 or not re.search(r'[A-Za-zÀ-ỹ]{3}', ten): continue
        # ĐỂ PHÉP NHÂN TỰ CHỈ RA CỘT NÀO LÀ CỘT NÀO.
        # Đoán "ba số cuối" là sai: dòng còn có số thứ tự, số trong quy cách
        # (Ø0.8mm, SM-70), và cột trọng lượng ở nhiều mẫu hợp đồng. Đo được chỉ 16% qua.
        # Thay bằng: thử mọi bộ ba (a, b, c) theo đúng thứ tự xuất hiện, giữ bộ nào
        # thoả a × b = c. Chính phép tính trên chứng từ xác định cột, không phải tôi đoán.
        # Nếu nhiều bộ cùng thoả thì lấy bộ có c LỚN NHẤT — thành tiền là số lớn nhất dòng.
        tot = None
        for i in range(len(cs)):
            for j in range(i + 1, len(cs)):
                for m in range(j + 1, len(cs)):
                    a, b, c2 = cs[i], cs[j], cs[m]
                    if c2 < 1000: continue                 # thành tiền không thể vài trăm
                    if abs(a * b - c2) <= max(1.0, 0.01 * c2):
                        if tot is None or c2 > tot[2]: tot = (a, b, c2)
        if tot:
            sl, dg, tt = tot; bac = 'KHOP-3-SO'
        else:
            # BẬC 2 — SUY RA SỐ LƯỢNG. Nhiều dòng OCR bỏ sót hẳn cột số lượng:
            # "Thép tròn D14*6000 · 14.909,09 · 104.364" — 104.364 ÷ 14.909,09 = đúng 7,0.
            # Chia hai số ĐÃ ĐỌC ĐƯỢC không phải là bịa; nhưng vẫn gắn cờ riêng để phân
            # biệt với dòng chứng từ in đủ ba số. Chỉ nhận khi thương ra SỐ SẠCH
            # (tròn tới 2 chữ số thập phân) — thương lẻ nghĩa là ghép nhầm cột.
            tt = max(cs)
            sl = dg = None
            for g in sorted(cs, reverse=True):
                if g >= tt or g < 100: continue        # đơn giá phải nhỏ hơn thành tiền
                q = tt / g
                if q <= 0 or q > 1e6: continue
                if abs(q - round(q, 2)) <= 1e-9 and abs(tt - round(q, 2) * g) <= max(1.0, 0.005 * tt):
                    sl, dg = round(q, 2), g; break
            if sl is not None:
                bac = 'SUY-RA-SO-LUONG'
            else:
                sl, dg = cs[-3], cs[-2]; tt = cs[-1]; bac = 'CHUA-KIEM-DUOC'
        ra.append({'ten': ten[:130], 'so_luong': sl, 'don_gia': dg, 'thanh_tien': tt,
                   'bac': bac, 'nhan_khop': bac != 'CHUA-KIEM-DUOC', 'so_tho': cs[-6:]})
    return ra

def main():
    ban = pickle.load(open('/tmp/.hd_ban.pkl', 'rb'))
    ra = []
    for tep, v in ban.items():
        chu = v['chu']; k = kd(chu)
        r = {'tep': tep, 'ten': v['ten'], 'nguon': v['nguon'], 'so_trang': v['tr']}
        # SỐ HỢP ĐỒNG — phải bám vào chữ "hợp đồng/HĐKT/Contract No", KHÔNG bắt bừa
        # chữ sau từ "Số". Bản trước bắt cả "Số tài khoản" → "taikhoan", "Số tiền cần"
        # → "TIENCAN": 46/109 số bóc được là rác, mà đây là KHOÁ module 4 gom nhóm.
        # Thêm hai điều kiện bắt buộc: có CHỮ SỐ và có dấu "/" hoặc "-" — mọi số hợp
        # đồng thật ở đây đều có (1405-2026/HĐKT/NH-IBS · 01T5.26/IBSHI-PCH).
        r['so_hop_dong'] = None
        for rx in (r'(?i)h[oợ]p\s*[-–]?\s*[dđ][oồ]ng[^\n]{0,46}?s[oốô]\s*[:.]?\s*([0-9A-Za-zĐđ][0-9A-Za-zĐđ/\-. ]{4,32})',
                   r'(?i)\bH[ĐD]KT?\s*[:.]?\s*([0-9A-Za-zĐđ][0-9A-Za-zĐđ/\-. ]{4,32})',
                   r'(?i)contract\s*n[o0]\.?\s*[:.]?\s*([0-9A-Za-z][0-9A-Za-z/\-. ]{4,32})',
                   r'(?i)s[oốô]\s*[:.]?\s*(\d[0-9A-Za-zĐđ/\-.]{3,30}[/\-][0-9A-Za-zĐđ/\-.]{1,16})'):
            m = re.search(rx, chu)
            if not m: continue
            t = re.sub(r'\s+', '', m.group(1)).strip('.-')
            if re.search(r'\d', t) and re.search(r'[/\-]', t) and len(t) >= 5:
                r['so_hop_dong'] = t; break
        m = re.search(r'ng[aà]y\s+(\d{1,2})\s*[/\-. ]\s*(\d{1,2})\s*[/\-. ]\s*(20\d{2})', chu, re.I)
        r['ngay'] = f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}' if m else None
        m = re.search(r'(?i)(?:m[aã]\s*s[oốô]\s*thu[eế]|\bMST\b|tax\s*code)\s*:?\s*(\d[\d\- ]{8,16})', chu)
        r['mst'] = re.sub(r'\D', '', m.group(1)) if m else None
        # tổng bằng SỐ
        tong = None
        for rx in (r'(?i)t[oổô]ng\s+c[oộ]ng[^\n]{0,70}', r'(?i)total\s+payment[^\n]{0,60}',
                   r'(?i)t[oổô]ng\s+ti[eề]n[^\n]{0,60}'):
            mm = re.search(rx, chu)
            if mm:
                cs = [so(x) for x in RE_SO.findall(mm.group(0))]
                cs = [x for x in cs if x and x > 1000]
                if cs: tong = max(cs); break
        r['tong_bang_so'] = tong
        mc = re.search(r'(?i)(?:b[aằ]ng\s+ch[uữ]|amount\s+in\s+words)[^\n]{0,220}', chu)
        r['tong_bang_chu'] = doc_so(mc.group(0)) if mc else None
        a, b = r['tong_bang_so'], r['tong_bang_chu']
        r['doi_chieu'] = ('KHÔNG ĐỌC ĐƯỢC' if a is None and b is None else
                          'CHỈ CÓ BẰNG CHỮ' if a is None else 'CHỈ CÓ BẰNG SỐ' if b is None else
                          'KHỚP' if abs(a - b) <= 1 else 'LỆCH')
        r['hang'] = bang_hang(chu)
        r['tong_dong'] = round(sum(h['thanh_tien'] for h in r['hang']), 2) if r['hang'] else None
        ra.append(r)

    n = len(ra)
    print(f'\n═══ BÓC {n} HỢP ĐỒNG ═══\n')
    c = collections.Counter(r['doi_chieu'] for r in ra)
    print('  Đối chiếu tổng SỐ ↔ CHỮ:')
    for k2, v in c.most_common(): print(f'     {v:3}  {k2}')
    coH = [r for r in ra if r['hang']]
    dong = [h for r in ra for h in r['hang']]
    khop = [h for h in dong if h['nhan_khop']]
    print(f'\n  {len(coH):3}/{n}  hợp đồng bóc được bảng hàng')
    print(f'  {len(dong):3}     dòng hàng tổng cộng')
    bacs = collections.Counter(h.get('bac') for h in dong)
    for b, v in bacs.most_common():
        print(f'  {v:3}     {b}  ({100*v//max(len(dong),1)}%)')
    for nhan, khoa in (('có số hợp đồng', 'so_hop_dong'), ('có ngày ký', 'ngay'), ('có MST bên bán', 'mst')):
        print(f'  {sum(1 for r in ra if r[khoa]):3}/{n}  {nhan}')
    (TM / 'hop_dong_ngan_boc.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1))
    print(f'\n✓ ghi {TM / "hop_dong_ngan_boc.json"}')

main()
