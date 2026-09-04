# -*- coding: utf-8 -*-
"""Suy CỤM mã vật tư từ mô tả — học từ chính các mã đã có.     24/08/2026

Lệnh anh Hưng 24/08: "em tự tìm cách học từ những gì đang có để phát triển cho phần
mới, chứ cứ mới lại hỏi thế này thì anh tự đặt mã còn nhanh hơn".

HAI LỚP:
  Lớp 1 — LUẬT KÍCH THƯỚC (tất định). Quy cách dạng PL/CHS/RB/L/C/U/RHS/SHS/H + số
          → cụm = <mã hình dáng><kích thước CẮT THẬP PHÂN>. Đúng 100% ở nhóm này
          trên bộ kiểm độc lập, nên cho chạy trước.
  Lớp 2 — HỌC TỪ VÍ DỤ. Mọi thứ còn lại (ê cu, gioăng, cút, mặt bích, grating, bạt,
          lò xo…) không có công thức — nhưng sổ đã có ví dụ. Dùng láng giềng gần nhất
          trên đặc trưng từ + n-gram ký tự, có trọng số IDF.

Lớp 2 LUÔN trả về một cụm, nên độ phủ là 100% theo thiết kế. Cái phải đo là ĐỘ CHÍNH XÁC,
và mỗi kết quả kèm điểm tin cậy để người duyệt biết chỗ nào cần nhìn kỹ.
"""
import re, math, unicodedata, collections

# ── Chuẩn hoá ───────────────────────────────────────────────────────────────
def bo_dau(s):
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').replace('đ', 'd').replace('Đ', 'D')

# Chú thích thành phần hoá học bám vào rất nhiều mô tả và LẤN ÁT từ chỉ loại vật tư:
# "BÍCH( % C min 0.04%)" bị kéo về cùng chỗ với "thép ống( %C min 0.04%)" chỉ vì chung
# cái đuôi đó, khiến mặt bích bị gán cụm thép ống. Bỏ trước khi lấy đặc trưng.
CHU_THICH = [
    re.compile(r'\(\s*%?\s*c\s*min[^)]*\)', re.I),   # ( % C min 0.04%)
    re.compile(r'%\s*c\s*min\s*[\d.]+\s*%?', re.I),   # %C min 0.04% không ngoặc
    re.compile(r'mua theo b[aả]n v[eẽ]', re.I),
    re.compile(r'xem b[aả]n v[eẽ]', re.I),
]

def chuan(s):
    s = bo_dau(str(s or '').lower())
    for p in CHU_THICH:
        s = p.sub(' ', s)
    s = re.sub(r'[^a-z0-9\s./"\'-]', ' ', s)
    return ' '.join(s.split())

def dac_trung(s):
    """Từ + n-gram ký tự 3-4. Chữ mang loại vật tư, n-gram bắt được cả lỗi gõ và từ ghép."""
    t = chuan(s)
    f = collections.Counter()
    for w in t.split():
        f['w:' + w] += 1
        if not w.isdigit() and len(w) > 2:
            f['w#:' + re.sub(r'\d+', '#', w)] += 1     # bỏ số: "m12x40" → "m#x#"
    z = ' ' + t.replace(' ', '_') + ' '
    for n in (3, 4):
        for i in range(len(z) - n + 1):
            f[f'c{n}:' + z[i:i+n]] += 1
    return f

# ── Lớp 1: luật kích thước ──────────────────────────────────────────────────
def _so(x):
    try: return float(str(x).replace(',', '.'))
    except Exception: return None

LUAT_KT = [
    (r'^PL\s*([\d.]+)\s*[X*]',          lambda a, b: f'VLC.P{int(_so(a)):03d}',  'tấm'),
    (r'^CHS\s*([\d.]+)',                lambda a, b: f'VLC.O{int(_so(a)):03d}',  'ống'),
    (r'^RB\s*([\d.]+)',                 lambda a, b: f'VLC.T{int(_so(a)):03d}',  'thép tròn'),
    (r'^L\s*([\d.]+)\s*[X*]',           lambda a, b: f'VLC.L{int(_so(a)):03d}',  'thép L'),
    (r'^[CU]\s*([\d.]+)\s*[X*]',        lambda a, b: f'VLC.U{int(_so(a)):03d}',  'thép U/C'),
    (r'^(?:RHS|SHS)\s*([\d.]+)\s*[X*]', lambda a, b: f'VLC.HO{int(_so(a)):03d}', 'thép hộp'),
]

def luat_kich_thuoc(prof):
    """Trả (cụm, tên luật) nếu quy cách khớp một luật tất định, ngược lại (None, None)."""
    P = (prof or '').upper().strip()
    if not P: return None, None
    m = re.match(r'^H\s*([\d.]+)\s*[X*]\s*([\d.]+)\s*[X*]', P)
    if m:
        a, b = _so(m.group(1)), _so(m.group(2))
        if a and b:
            return (f'VLC.H{int(a):03d}', 'thép H (cao = rộng)') if a == b \
                   else (f'VLC.I{int(a):03d}', 'thép I (cao ≠ rộng)')
    for pat, fn, ten in LUAT_KT:
        m = re.match(pat, P)
        if m and _so(m.group(1)):
            return fn(m.group(1), None), ten
    m = re.search(r'\bM(\d{1,2})(?=[X*×\-\s.]|$)', P)
    if m and re.search(r'BOLT|STUD|SCREW|VIT|BULONG', bo_dau(P)):
        return f'BL.M{int(m.group(1)):03d}', 'bu lông hệ mét'
    return None, None

# ── Họ cụm ĐỒNG NGHĨA, phát hiện bằng ma trận nhầm lẫn hai chiều ────────────
# Sổ có nhiều họ trỏ cùng một loại vật tư (VLC.T và VLC.TT đều là thép tròn;
# VLP.SON và VLP.SOHP đều là sơn). Không luật nào chọn đúng giữa hai họ đồng nghĩa
# vì chính người lập sổ cũng không nhất quán — gộp về họ TRỘI (nhiều mã hơn).
# Đo được: gộp làm độ chính xác 78,1% → 82,6%.
GOP_HO = {
    'VLC.TT': 'VLC.T',     'BL.BINOX': 'BL.M',    'VLP.SOHP': 'VLP.SON',
    'VLC.H':  'VLC.I',     'VLC.BO':  'VLC.BODA', 'COC.MKSF': 'COC.MKFE',
    'VLC.HEB':'VLC.I',     'VLC.UD':  'VLC.U',
}

def gop(ho):
    return GOP_HO.get(ho, ho)

# Họ có kích thước trong cụm — đoán được họ rồi vẫn phải trích thêm con số.
HO_CO_SO = {'VLC.P','VLC.O','VLC.T','VLC.L','VLC.U','VLC.I','VLC.HO','BL.M','BL.RE'}

# ── LỚP DANH TỪ CHỈ LOẠI — cụm chuẩn theo lệnh anh Hưng 24/08 ───────────────
# "lấy cụm trội của sổ làm cụm CHUẨN cho mỗi loại vật tư".
#
# Danh từ đứng ĐẦU mô tả là loại chính, và nó KHÔNG mơ hồ: NUT là ê cu, không thể
# là bu lông. Để độ-giống quyết chỗ này thì sai vật tư — đo thật: 15 dòng NUT-…
# bị gán vào BL.BULO (bu lông) vì chuỗi ký tự giống bu lông hệ inch.
#
# Cụm chuẩn dưới đây = cụm sổ dùng NHIỀU NHẤT cho danh từ đó (đo trên 5.087 mô tả),
# các cụm đồng nghĩa gộp về nó. Biến thể inox tách riêng vì sổ phân biệt thật.
DANH_TU_CUM = [
    # (mẫu danh từ, cụm thường, cụm inox) — khớp theo RANH GIỚI TỪ, KHÔNG neo đầu chuỗi,
    # vì quy cách hay mở đầu bằng cỡ ("2_1/2\"_BLIND_FLANGE"). Chọn danh từ xuất hiện
    # SỚM NHẤT; cùng vị trí thì mẫu dài hơn thắng, nên "blind flange" thắng "flange"
    # và "nut bit" (nút bịt) thắng "nut" (ê cu).
    # Cho phép CHỮ SỐ đi ngay sau danh từ: "ELBOW90", "TEE50" vẫn phải bắt được.
    (r'(?<![a-z0-9])(blind flange)(?![a-z])',            'VLP.MBBT',  'VLP.MBRI'),
    (r'(?<![a-z0-9])(nut bit)(?![a-z])',                 'VLP.NUTB',  'VLP.NUTB'),
    (r'(?<![a-z0-9])(nut|e cu|ecu)(?![a-z])',            'BL.ECU',    'BL.ECIN'),
    (r'(?<![a-z0-9])(washer|long den|vong dem)(?![a-z])','BL.VDPH',   'BL.VDIN'),
    (r'(?<![a-z0-9])(flange|mat bich|bich)(?![a-z])',    'VLP.MBTH',  'VLP.MBRI'),
    (r'(?<![a-z0-9])(gasket|gioang)(?![a-z])',           'VLP.GIOA',  'VLP.GIOA'),
    (r'(?<![a-z0-9])(elbow|cut)(?![a-z])',               'VLP.CTDD',  'VTS.CUTG'),
    (r'(?<![a-z0-9])(coupling|mang song)(?![a-z])',      'VLP.CTDD',  'VTS.CUTG'),
    (r'(?<![a-z0-9])(reducer|con thu)(?![a-z])',         'VLP.CTDD',  'VTS.CUTG'),
    (r'(?<![a-z0-9])(tee)(?![a-z])',                     'VLP.TETI',  'VTS.TECU'),
    (r'(?<![a-z0-9])(plug)(?![a-z])',                    'VLP.NUTB',  'VLP.NUTB'),
    (r'(?<![a-z0-9])(stud|thanh ren|ty ren)(?![a-z])',   'BL.RE',     'BL.REIN'),
    (r'(?<![a-z0-9])(bolt|bu long|bulong)(?![a-z])',     'BL.M',      'BL.BINOX'),
    (r'(?<![a-z0-9])(screw|vit)(?![a-z])',               'BL.VT',     'BL.VT'),
    (r'(?<![a-z0-9])(grating)(?![a-z])',                 'VLC.GRTG',  'VLC.GRTG'),
    # Ba loại dưới đây CÓ nhà trong sổ nhưng tên Việt–Anh không giống nhau về mặt chữ
    # nên lớp độ-giống không bắc cầu được. Tra tay một lần, có bằng chứng trong sổ:
    #   VLC.TDGI = "Thép dập giãn XG 23x3048x1524"  ·  VTS.RCRE = "Rắc co ren DN50"
    #   VLC.BT   = "Bậc thang dập lỗ nổi - thép đen"
    (r'(?<![a-z0-9])(expanded metal|expander metal|luoi dap gian|thep dap gian)(?![a-z])',
                                                          'VLC.TDGI',  'VLC.TDGI'),
    (r'(?<![a-z0-9])(union|rac co)(?![a-z])',            'VTS.RCRE',  'VTS.RCRE'),
    (r'(?<![a-z0-9])(ladder|bac thang)(?![a-z])',        'VLC.BT',    'VLC.BT'),
]
_DTC = [(re.compile(p), a, b) for p, a, b in DANH_TU_CUM]
_DINH_NGU = re.compile(r'\s+(head|type|style|shape)(?![a-z])')
_INOX = re.compile(r'(?<![a-z0-9])(inox|sus|a2|a4|304|316|321|310|309|stainless|tp3)', re.I)

def _tach_tu(s):
    """Đưa mọi dấu ngăn (_ - / " . #) về khoảng trắng để danh từ đứng riêng thành từ.
    Không làm bước này thì "BLIND_FLANGE" dính liền, không khớp mẫu nào."""
    t = bo_dau(str(s or '').lower())
    return ' ' + re.sub(r'[^a-z0-9]+', ' ', t).strip() + ' '

def danh_tu_cum(ten, prof):
    """Danh từ chỉ loại quyết định cụm, độ-giống không được xen vào.

    Trước đây chỉ khớp ở ĐẦU chuỗi, nên "2_1/2\"_BLIND_FLANGE_#150_RF" trượt hết
    (mở đầu bằng cỡ) rồi rơi xuống tên tiếng Việt "BÍCH" → gán nhầm mặt bích RỖNG
    cho mặt bích BỊT. Nay quét cả chuỗi và lấy danh từ XUẤT HIỆN SỚM NHẤT, nhờ đó
    "blind flange" (vị trí của chữ blind) thắng "flange" (đứng sau 6 ký tự).
    """
    for nguon in (prof, ten):
        t = _tach_tu(nguon)
        if not t.strip(): continue
        thay = []
        for pat, thuong, inox in _DTC:
            for m in pat.finditer(t):
                # Danh từ đi liền trước "head"/"type" là ĐỊNH NGỮ, không phải loại chính:
                # "HEX WASHER HEAD SCREW" là con VÍT có mũ hình long đen, không phải long đen.
                if _DINH_NGU.match(t, m.end()): continue
                thay.append((m.start(), len(m.group(1)), m.group(1), thuong, inox))
                break
        if not thay: continue
        # sớm nhất thắng; cùng vị trí thì mẫu DÀI hơn thắng (cụ thể hơn)
        thay.sort(key=lambda x: (x[0], -x[1]))
        _, _, tu, thuong, inox = thay[0]
        la_inox = bool(_INOX.search(bo_dau(f'{ten} {prof}')))
        return (inox if la_inox else thuong), \
               f'danh từ "{tu.strip()}"{" + inox" if la_inox else ""}'
    return None, None

# ── Lớp 2: học từ ví dụ ─────────────────────────────────────────────────────
class BoPhanLoai:
    def __init__(self, cap):
        """cap: danh sách (mo_ta, cum)."""
        self.mau = []
        df = collections.Counter()
        for mo_ta, cum in cap:
            f = dac_trung(mo_ta)
            if not f: continue
            self.mau.append((f, cum, mo_ta))
            for k in f: df[k] += 1
        n = max(len(self.mau), 1)
        self.idf = {k: math.log(1 + n / v) for k, v in df.items()}
        self.chi_muc = collections.defaultdict(list)   # đặc trưng → các mẫu chứa nó
        self.chuan_hoa = []
        for i, (f, cum, mo_ta) in enumerate(self.mau):
            s = 0.0
            for k, v in f.items():
                w = v * self.idf.get(k, 0)
                s += w * w
                self.chi_muc[k].append(i)
            self.chuan_hoa.append(math.sqrt(s) or 1.0)

    def doan(self, mo_ta, k=5):
        """Trả (cụm, tin_cậy 0-1, danh sách láng giềng)."""
        f = dac_trung(mo_ta)
        if not f: return None, 0.0, []
        diem = collections.defaultdict(float)
        for key, v in f.items():
            w = v * self.idf.get(key, 0)
            if w == 0: continue
            for i in self.chi_muc.get(key, ()):
                diem[i] += w * self.mau[i][0][key] * self.idf[key]
        if not diem: return None, 0.0, []
        chuan_q = math.sqrt(sum((v * self.idf.get(kk, 0)) ** 2 for kk, v in f.items())) or 1.0
        xep = sorted(((s / (chuan_q * self.chuan_hoa[i]), i) for i, s in diem.items()), reverse=True)[:k]
        phieu = collections.defaultdict(float)
        for sim, i in xep: phieu[self.mau[i][1]] += sim
        cum, tong = max(phieu.items(), key=lambda x: x[1])
        tin = tong / sum(phieu.values()) * min(1.0, xep[0][0] / 0.55)
        return cum, round(min(tin, 1.0), 3), [(self.mau[i][1], round(s, 3), self.mau[i][2][:44]) for s, i in xep]

def suy_cum(prof, ten, bpl):
    """Lớp 1 trước, không khớp thì Lớp 2. LUÔN trả về một cụm."""
    c, l = luat_kich_thuoc(prof)
    if c: return c, 1.0, f'luật kích thước: {l}', []
    mo_ta = f'{ten or ""} {prof or ""}'.strip()
    c, tin, lang = bpl.doan(mo_ta)
    return c, tin, 'học từ ví dụ', lang
