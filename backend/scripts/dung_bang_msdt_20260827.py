#!/usr/bin/env python3
"""
dung_bang_msdt_20260827.py — dựng cấu trúc So sánh báo giá từ toạ độ ô đã OCR.

Đầu vào : bang_cuc_bo.ndjson (do ocr_bang_msdt_20260826.py sinh, có `o_tho` kèm toạ độ)
Đầu ra  : cấu trúc giống lược đồ v2 — có nccs_chao_gia kèm đơn giá / thành tiền / lựa chọn.

VÌ SAO DỰNG BẰNG HÌNH HỌC CHỨ KHÔNG BẰNG BIỂU THỨC CHÍNH QUY
Biểu mẫu MSDT xếp cột theo NHÓM: mỗi nhà cung cấp chiếm một cụm ba cột con
"Phạm vi · Đơn giá · Thành tiền", tên hãng in ở hàng trên đè lên cả cụm. Đọc bằng
biểu thức chính quy trên văn bản phẳng thì mất hết quan hệ cột — đó đúng là lý do bộ
extract_msdt_from_text.py sẵn có chỉ nhận ra nhà cung cấp trúng thầu 19/153 phiếu (12%)
và không dựng nổi dòng nào. Có toạ độ thì quan hệ đó lấy lại được nguyên vẹn.

CÁCH LÀM
 1. Khoanh DẢI TIÊU ĐỀ: các hàng chứa từ khoá cột.
 2. Trong dải đó tìm mọi ô "Đơn giá" và "Thành tiền", ghép từ trái sang phải thành
    từng CẶP — mỗi cặp là một nhà cung cấp.
 3. Tên hãng = ô nằm PHÍA TRÊN cặp đó và chồng ngang với nó; bỏ qua ô là từ khoá.
 4. Mỗi dòng dữ liệu: đọc số ở đúng dải x của từng cột, và tìm dấu tích chọn.

KHÔNG suy số thay người: ô đọc không ra thì để trống. Việc đối chiếu
đơn giá × khối lượng = thành tiền là của bước soát, không phải của bước dựng.
"""
import argparse, json, re, sys, unicodedata
from collections import defaultdict

TU_KHOA = ['đơn giá', 'don gia', 'thành tiền', 'thanh tien', 'khối lượng', 'khoi luong',
           'đvt', 'dvt', 'số lượng', 'so luong', 'description', 'profile', 'grade',
           'mác', 'item', 'phạm vi', 'pham vi', 'lựa chọn', 'lua chon', 'ghi chú',
           'ghi chu', 'chi tiết', 'chi tiet', 'vật tư', 'vat tu', 'vnd', 'no.', 'content',
           'dự toán', 'du toan', 'đã mua', 'da mua', 'không có', 'khong co', 'vat',
           'đơn vị cung cấp', 'don vi cung cap', 'chào giá', 'chao gia', 'tổng', 'tng']

def kd(s):
    """Bỏ dấu tiếng Việt để so khớp.

    27/08/2026 — BẪY ĐÃ LÀM HỎNG CẢ 36 TỆP: chữ Đ/đ (U+0110/U+0111) là CHỮ CÁI RIÊNG,
    KHÔNG phải D có dấu. NFD không tách nó ra, nên "Đơn giá" bỏ dấu vẫn còn "đon gia",
    không khớp với "don gia" ⇒ không nhận ra một ô tiêu đề "Đơn giá" nào, không ghép
    được cặp cột nhà cung cấp nào. Phải thay tay trước khi chuẩn hoá.
    (Cùng họ với bẫy Ð U+00D0 ≠ Đ U+0110 đã gặp ở bảng MatCodeMap.)
    """
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower().strip()

# 27/08/2026 — PaddleOCR rụng dấu KHÔNG ĐỀU: cùng một chữ "Thành tiền" trên một trang
# ra bốn kiểu "Thành tin" · "Thành Tin" · "Thành Tièn" · "Thành Tiền". Bỏ dấu xong vẫn
# còn "thanh tin" ≠ "thanh tien" ⇒ khớp đúng chữ là trượt. Đo được: 36/38 tệp tìm thấy
# ô "Đơn giá" nhưng KHÔNG tệp nào tìm thấy "Thành tiền", nên không ghép nổi cặp cột nào.
# Hai mẫu dưới chấp nhận phần đuôi bị nuốt.
RE_DON_GIA = re.compile(r'd[o0][nm]?\s*gia')
RE_THANH_TIEN = re.compile(r'thanh\s*t\w{0,3}n\b')

def la_don_gia(t):
    return bool(RE_DON_GIA.search(kd(t)))

def la_thanh_tien(t):
    return bool(RE_THANH_TIEN.search(kd(t)))

def la_tu_khoa(t):
    k = kd(t)
    if RE_DON_GIA.search(k) or RE_THANH_TIEN.search(k):
        return True
    return any(x in k for x in (kd(w) for w in TU_KHOA))

def so(s):
    """Đọc số tiền / số lượng. Trả None nếu không phải số."""
    if s is None: return None
    t = str(s).strip()
    if not re.search(r'\d', t): return None
    t = re.sub(r'[^\d,.\-]', '', t)
    # kiểu Việt "1.234.567,89" và kiểu Anh "1,234,567.89" — chọn theo dấu cuối cùng
    if ',' in t and '.' in t:
        t = t.replace('.', '').replace(',', '.') if t.rfind(',') > t.rfind('.') else t.replace(',', '')
    elif ',' in t:
        t = t.replace(',', '') if len(t.split(',')[-1]) == 3 else t.replace(',', '.')
    elif t.count('.') > 1 or (t.count('.') == 1 and len(t.split('.')[-1]) == 3):
        t = t.replace('.', '')
    try:
        v = float(t)
    except Exception:
        return None
    return v

def gom_hang(o, he_so=0.55):
    if not o: return []
    cao = sorted(c['y1'] - c['y0'] for c in o)
    nguong = max(6.0, cao[len(cao)//2] * he_so)
    o = sorted(o, key=lambda c: (c['y0'] + c['y1']) / 2)
    hang, hien = [], [o[0]]
    for c in o[1:]:
        tam = (c['y0'] + c['y1']) / 2
        truoc = sum((x['y0'] + x['y1']) / 2 for x in hien) / len(hien)
        if abs(tam - truoc) <= nguong: hien.append(c)
        else: hang.append(sorted(hien, key=lambda x: x['x0'])); hien = [c]
    hang.append(sorted(hien, key=lambda x: x['x0']))
    return hang

def dai_tieu_de(hang):
    """Trả (chỉ số hàng cuối của dải tiêu đề, danh sách ô trong dải)."""
    diem = [sum(1 for c in h if la_tu_khoa(c['t'])) for h in hang]
    if not diem: return None, []
    # tâm dải = hàng nhiều từ khoá nhất trong 30 hàng đầu
    tam = max(range(min(len(hang), 30)), key=lambda i: diem[i])
    if diem[tam] < 2: return None, []
    dau = tam
    while dau > 0 and diem[dau-1] >= 2: dau -= 1
    cuoi = tam
    while cuoi + 1 < len(hang) and diem[cuoi+1] >= 2: cuoi += 1
    o = [c for h in hang[dau:cuoi+1] for c in h]
    return cuoi, o

def cap_ncc(o_td, hang, i_cuoi):
    """Ghép ô 'Đơn giá' với ô 'Thành tiền' kề phải → mỗi cặp một nhà cung cấp."""
    dg = sorted([c for c in o_td if la_don_gia(c['t'])], key=lambda c: c['x0'])
    tt = sorted([c for c in o_td if la_thanh_tien(c['t'])], key=lambda c: c['x0'])
    cap = []
    for d in dg:
        sau = [t for t in tt if t['x0'] >= d['x0'] and t not in [c[1] for c in cap]]
        if sau: cap.append((d, sau[0]))
    # tên hãng: ô phía TRÊN cặp, chồng ngang, không phải từ khoá
    y_td = min(c['y0'] for c in o_td)
    ket = []
    for d, t in cap:
        x0, x1 = d['x0'] - 90, t['x1'] + 40
        ung = [c for h in hang for c in h
               if c['y1'] <= y_td + 6 and c['x1'] > x0 and c['x0'] < x1
               and not la_tu_khoa(c['t']) and len(c['t'].strip()) >= 3
               and not re.fullmatch(r'[\d\s.,/-]+', c['t'].strip())]
        ung.sort(key=lambda c: -c['y0'])
        ket.append({'ten': ung[0]['t'].strip() if ung else None,
                    'dg': (d['x0'], d['x1']), 'tt': (t['x0'], t['x1'])})
    return ket

def trong(c, dai, no=26):
    return c['x1'] > dai[0] - no and c['x0'] < dai[1] + no

def dung_trang(t):
    o = t.get('o_tho') or []
    if not o: return None
    hang = gom_hang(o)
    i_cuoi, o_td = dai_tieu_de(hang)
    if i_cuoi is None: return None
    ncc = cap_ncc(o_td, hang, i_cuoi)
    if not ncc: return None
    # cột mô tả = ô 'Description' trong dải tiêu đề
    mo_ta = next((c for c in o_td if 'description' in kd(c['t'])), None)
    dong = []
    for h in hang[i_cuoi+1:]:
        gop = kd(' '.join(c['t'] for c in h))
        if any(x in gop for x in ('nguoi de nghi', 'recommendation', 'approved by', 'page ')):
            break
        stt = None
        m = re.match(r'^(\d{1,3})\b', (h[0]['t'] or '').strip()) if h else None
        if m: stt = m.group(1)
        ten = None
        if mo_ta:
            oo = [c['t'] for c in h if trong(c, (mo_ta['x0'], mo_ta['x1']), 40)]
            if oo: ten = ' '.join(oo).strip()
        gia = []
        for v in ncc:
            dg = next((so(c['t']) for c in h if trong(c, v['dg']) and so(c['t'])), None)
            tt = next((so(c['t']) for c in h if trong(c, v['tt']) and so(c['t'])), None)
            gia.append({'ten_ncc': v['ten'], 'don_gia_vnd': dg, 'thanh_tien': tt})
        if any(g['don_gia_vnd'] or g['thanh_tien'] for g in gia) or ten:
            dong.append({'stt': stt, 'ten_vat_tu': ten, 'gia': gia})
    return {'ncc': [v['ten'] for v in ncc], 'dong': dong}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--vao', required=True)
    ap.add_argument('--ra')
    a = ap.parse_args()
    tong = {'tep': 0, 'co_ncc': 0, 'dong': 0, 'ncc_ten': 0, 'ncc_khuyet': 0, 'gia': 0}
    ra = open(a.ra, 'w', encoding='utf-8') if a.ra else None
    for l in open(a.vao, encoding='utf-8'):
        o = json.loads(l); tong['tep'] += 1
        gop = {'tep': o['tep'], 'ten': o['ten'], 'ncc': [], 'dong': []}
        for t in o['trang']:
            k = dung_trang(t)
            if not k: continue
            for n in k['ncc']:
                if n not in gop['ncc']: gop['ncc'].append(n)
            gop['dong'].extend(k['dong'])
        if gop['ncc']: tong['co_ncc'] += 1
        tong['ncc_ten'] += sum(1 for n in gop['ncc'] if n)
        tong['ncc_khuyet'] += sum(1 for n in gop['ncc'] if not n)
        tong['dong'] += len(gop['dong'])
        tong['gia'] += sum(1 for d in gop['dong'] for g in d['gia'] if g['don_gia_vnd'] or g['thanh_tien'])
        if ra: ra.write(json.dumps(gop, ensure_ascii=False) + '\n')
    if ra: ra.close()
    print(f"tệp                    : {tong['tep']}")
    print(f"tệp dựng được cụm NCC  : {tong['co_ncc']}")
    print(f"cột NCC đọc được tên   : {tong['ncc_ten']}")
    print(f"cột NCC KHUYẾT tên     : {tong['ncc_khuyet']}  → phải xem lại tay")
    print(f"dòng vật tư            : {tong['dong']}")
    print(f"ô giá bắt được         : {tong['gia']}")

main()
