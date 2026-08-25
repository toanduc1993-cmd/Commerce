# -*- coding: utf-8 -*-
"""VÂN TAY VẬT TƯ — nền của nguồn mã thứ 5.                    24/08/2026

Vân tay = <LOẠI>|<CỠ>|<MÁC>|<VẬT LIỆU>, suy TẤT ĐỊNH từ mô tả/quy cách.

Ý tưởng lấy từ NGUỒN 3 (mã kỹ thuật trong PR): `VLC-PL10x2000x12000-SS400` tự mô tả
vật tư nên tính được mà không cần tra sổ nào. Nhược của nó là dài và không ổn định;
vân tay giữ phần tự-mô-tả, bỏ phần làm khoá.

Hai vật tư cùng vân tay = CÙNG MỘT VẬT TƯ, dù bốn nguồn cấp cho chúng bốn mã khác nhau.
Đó là cách phát hiện mã trùng nghĩa mà không nguồn nào tự thấy được.

CHIỀU VẬT LIỆU là bắt buộc: thiếu nó thì long đen inox (BL.VDIN) và long đen thường
(BL.VDPH) bị gộp làm một — đo thật, sai.
"""
import re, unicodedata

def bo_dau(s):
    s = unicodedata.normalize('NFD', str(s or '').lower())
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').replace('đ', 'd')

# Thứ tự có ý nghĩa: mẫu cụ thể đứng trước mẫu chung.
LOAI = [
    ('blind flange|mat bich bit',                'BICHBIT'),
    ('mat bich|flange',                          'BICH'),
    ('thep tam|ton tam|plate|(?<![a-z])pl\\d',   'PL'),
    ('thep ong|pipe|tubing|(?<![a-z])chs\\d',    'ONG'),
    ('thep tron|round bar|(?<![a-z])rb\\d',      'TRON'),
    ('thep hop|(?<![a-z])rhs\\d|(?<![a-z])shs\\d','HOP'),
    # ── BA CẶP TÊN GỌI CÙNG MỘT LOẠI THÉP HÌNH ──────────────────────────────
    # Anh Hưng 25/08/2026: "nhiều khái niệm trong phần thép hình bị trùng nhau:
    # thép U và C hay lẫn nhau, 2 cái này là 1 / thép H và I hay lẫn nhau, 2 cái
    # này là 1 / thép L và V hay trùng nhau, 2 cái này là 1."
    #
    # Đo trước khi gộp, trên 9.966 mã có tên:
    #   · U đã gộp sẵn C từ trước (mẫu [uc]) — nhưng chỉ bắt 'c100x50', KHÔNG bắt
    #     chữ 'thép C' viết ra. Nay bắt cả hai.
    #   · I đang là loại RIÊNG, 51 mã. Gộp vào H.
    #   · V chưa có trong bảng. Thêm, nhưng phải neo \d+x\d để khỏi nuốt
    #     "Cốt kim thông V2508" — bút dạ, không phải thép. Đã vấp đúng ca này.
    #
    # Gộp xong sinh ra ĐÚNG 10 va chạm vân tay mới, và cả 10 đều là CẶP TRÙNG
    # THẬT, ví dụ VLC.H100.002 "Thép H100x55x4.5x7x6000" ≡ VLC.I100.002
    # "Thép I100x55x4.5x7x6000". Đây là cái lợi của việc gộp: nó lộ ra 10 vật tư
    # đang mang hai mã mà không nguồn nào tự thấy.
    ('thep hinh h|thep h(?![a-z])|thep hinh i|thep i(?![a-z])|(?<![a-z])[hi]\\d+x', 'H'),
    ('thep u(?![a-z])|thep c(?![a-z])|thep hinh [uc](?![a-z])|(?<![a-z])[uc]\\d+x', 'U'),
    ('thep l(?![a-z])|thep v(?![a-z])|thep goc|(?<![a-z])[lv]\\d+x\\d',           'L'),
    ('thep dap gian|expanded metal|expander metal','LUOIDG'),
    ('grating',                                  'GRATING'),
    ('bu long|bolt|vit|screw',                   'BULONG'),
    ('e cu|(?<![a-z])nut(?![a-z])',              'ECU'),
    ('long den|washer|vong dem',                 'LONGDEN'),
    ('thanh ren|stud',                           'THANHREN'),
    ('gioang|gasket',                            'GIOANG'),
    ('cut|elbow|coupling|reducer|(?<![a-z])tee', 'PHUKIEN'),
    ('son(?![a-z])|paint',                       'SON'),
    ('que han|welding',                          'QUEHAN'),
    ('bong|bao on|insulation',                   'BONG'),
]
_L = [(re.compile(p), k) for p, k in LOAI]
_INOX  = re.compile(r'(?<![a-z0-9])(inox|sus|stainless|a2|a4|304|316|321|310|309|tp3)')
_MAKEM = re.compile(r'(ma kem|hdg|galv|mkn|nhung nong)')
# 24/08/2026 — thêm ba họ mác mà dự án 090 (BRADEN, hồ sơ châu Âu) dùng:
#   1.0577 / 1.4401  số vật liệu EN (Werkstoffnummer), luôn dạng 1.xxxx hoặc 2.xxxx
#   S355J2 / S235JR  mác kết cấu EN
#   8.8 / 10.9       cấp bền bu lông
# Không có ba họ này thì mác của 090 để trống, mà tệ hơn: các CON SỐ trong đó bị
# đọc thành kích thước — "1.4122/C45" biến RB90-L4500 thành cỡ 1.4122x45x90x4500.
_MAC   = re.compile(r'(sa\s*-?\s*\d{2,3}[a-z-]*|ss\d{3}|a\d{3}[a-z0-9-]*|sus\d{3}[a-z]?|q\d{3}[a-z]?|s\d{2}c'
                    r'|cb\d{3}|tp\d{3}[a-z]?|gr\s?\d+'
                    r'|[12]\.\d{4}|s\d{3}j[r0-9]|s\d{3}jr|c\d{2}(?![\d.])'
                    r'|(?<![\d.])(?:8\.8|10\.9|12\.9|4\.6|5\.6)(?![\d.]))', re.I)
# Chú thích thành phần hoá học chứa số nhưng KHÔNG phải kích thước — bỏ trước khi đo cỡ.
_BO = [re.compile(r'\(\s*%?\s*c\s*min[^)]*\)', re.I), re.compile(r'%\s*c\s*min\s*[\d.]+\s*%?', re.I)]

# Ký hiệu TIÊU CHUẨN chứa số nhưng KHÔNG phải kích thước. Không bỏ thì
# "NUT-3/4\"-A194-A479-TP309S" ra cỡ "3x4x194" — vô nghĩa.
_TIEU_CHUAN = re.compile(
    r'(?<![a-z0-9])('
    r'sa\s*-?\s*\d{2,4}[a-z]*|a\s*-?\s*\d{2,4}[a-z]*|tp\d{3}[a-z]*|sus\d{3}[a-z]*'
    r'|ss\d{3}|s\d{2}c|cb\d{3}|q\d{3}[a-z]?'
    r'|asme\s*b?\s*[\d.]+|iso\s*\d+|din\s*\d+|astm\s*[a-z]?\d*|jis\s*[a-z]?\d*'
    r'|gr\.?\s?\d+|sch\s*\d+|#\s*\d+|\d+#|nps'
    # 24/08/2026 — hồ sơ châu Âu của dự án 090:
    #   [12].xxxx  số vật liệu EN   1.0577 · 1.4122 · 1.4401 · 1.0038
    #   Sxxx J.    mác kết cấu EN   S355J2 · S235JR
    #   Cxx        thép cacbon      C45 · C22
    #   8.8 …      cấp bền bu lông  8.8 · 10.9 · 12.9 · 4.6 · 5.6
    # Tất cả đều CHỨA CHỮ SỐ nhưng KHÔNG phải kích thước. Không bỏ thì
    # "Thép tròn RB90-L4500 mác 1.4122/C45" ra cỡ 1.4122x45x90x4500.
    r'|[12]\.\d{4}|s\d{3}j[r0-9]?|c\d{2}(?![\d.])'
    r'|(?:8\.8|10\.9|12\.9|4\.6|5\.6)(?![\d.])'
    r')', re.I)

def _inch(t):
    """Đổi cỡ hệ inch về số thập phân: 2 1/2" → 2.5 · 3/4" → 0.75.
    Không làm thì phân số bị đọc thành hai số rời."""
    t = re.sub(r'(?<![\d.])(\d+)[ _-](\d+)\s*/\s*(\d+)\s*"',
               lambda m: f' {int(m.group(1)) + int(m.group(2))/int(m.group(3)):g} ', t)
    t = re.sub(r'(?<![\d.])(\d+)\s*/\s*(\d+)\s*"',
               lambda m: f' {int(m.group(1))/int(m.group(2)):g} ', t)
    return t

def van_tay(mo_ta, quy_cach=None):
    """Trả (van_tay, loai, co, mac, vat_lieu) — hoặc (None,)*5 nếu không đọc được loại."""
    t = bo_dau(f'{mo_ta or ""} {quy_cach or ""}')
    t = re.sub(r'[_/\\]', lambda m: ' ' if m.group(0) != '/' else '/', t)  # _ → khoảng trắng, giữ /
    for p in _BO:
        t = p.sub(' ', t)
    loai = next((k for p, k in _L if p.search(t)), None)
    if not loai:
        return (None,) * 5

    # MÁC đọc TRƯỚC khi bỏ ký hiệu tiêu chuẩn, vì mác chính là một trong số đó.
    m = _MAC.search(t)
    mac = re.sub(r'\s+', '', m.group(1)).upper() if m else ''
    vl = 'INOX' if _INOX.search(t) else ('MAKEM' if _MAKEM.search(t) else 'THEP')

    tk = _tieu_chuan_bo(_inch(t))
    # Lấy tới BỐN số: quy cách thép hình là <cao>x<rộng>x<dày>x<DÀI>, bỏ số thứ tư
    # thì thép L dài 6000 và dài 12000 bị gộp làm một — đo thật trên VLC.L100.003
    # (x6000) và VLC.L100.006 (x12000), hai vật tư khác nhau.
    so = re.findall(r'\d+(?:\.\d+)?', tk.replace(',', '.'))
    co = 'x'.join(so[:4])
    if not co:
        return (None,) * 5
    return f'{loai}|{co}|{mac}|{vl}', loai, co, mac, vl

def _tieu_chuan_bo(t):
    return _TIEU_CHUAN.sub(' ', t)
