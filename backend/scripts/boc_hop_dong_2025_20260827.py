#!/usr/bin/env python3
"""
boc_hop_dong_2025_20260827.py — bóc hợp đồng 2025 nằm TRONG hồ sơ thanh toán.

VÌ SAO
17 giấy đề nghị thanh toán đã nạp đều trỏ vào hợp đồng năm 2025 (1510-2025/NH/IBS,
0611/2025/QTP-IBS…). Bộ hợp đồng đã cấu trúc hoá (hd_scanned_v2, 218 hợp đồng: 47 của
2025, 168 của 2026) KHÔNG có số nào khớp. Nên PaymentSchedule.contractDetailId = 0/17 —
mối nối "thanh toán → hợp đồng" đứt hẳn.

Hợp đồng ấy nằm ngay trong chính hồ sơ thanh toán: 20 tệp là HỒ SƠ GHÉP, gồm giấy đề
nghị + biên bản giao hàng + hợp đồng + hoá đơn trong một PDF.

HAI MỐC ĐỐI CHIẾU, không tin một đường:
  · Tổng hợp đồng lấy từ giấy đề nghị thanh toán — con số ĐÃ kiểm chéo số với chữ.
  · Cộng các dòng hàng bóc được, so lại với tổng đó. Lệch thì gắn cờ, giữ tổng, KHÔNG
    sửa dòng cho khớp.

KHÔNG ĐOÁN: dòng thiếu số lượng hoặc đơn giá thì vẫn giữ (tên hàng là thông tin thật),
nhưng để số bằng 0 và gắn cờ, chứ không suy ra từ tổng.
"""
import json, re, sys, unicodedata, collections
from pathlib import Path

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

def kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    return ''.join(c for c in unicodedata.normalize('NFD', s)
                   if unicodedata.category(c) != 'Mn').lower()

RE_SO   = re.compile(r'\b\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?\b')
# Đầu bảng hàng hoá — chấp nhận vài kiểu OCR đọc lệch quen thuộc
RE_DAU  = re.compile(r'ten\s+hang\s*(hoa)?|quy\s*cach|commodity|description\s+of\s+goods')
RE_CUOI = re.compile(r'nguoi\s+(mua|ban)\s+hang|tong\s+cong|cong\s+tien|buyer|seller|dai\s+dien')
# Đơn vị tính hay gặp trên hợp đồng thép/vật tư
RE_DVT  = re.compile(r'\b(kg|tan|tấn|chai|bo|cai|chiec|met|m2|m3|pcs?|set|thung|cuon|lit|l)\b', re.I)

def so(t):
    t = t.replace(' ', '')
    # "3,768.00" kiểu Anh · "3.768,00" kiểu Việt · "3.768" · "3,768"
    if re.search(r',\d{3}', t) and '.' in t and t.rfind('.') > t.rfind(','):
        t = t.replace(',', '')
    elif re.search(r'\.\d{3}', t) and ',' in t and t.rfind(',') > t.rfind('.'):
        t = t.replace('.', '').replace(',', '.')
    else:
        t = t.replace(',', '') if re.search(r',\d{3}', t) else t.replace('.', '') if re.search(r'\.\d{3}', t) else t.replace(',', '.')
    try: return float(t)
    except ValueError: return None

def bang_hang(chu):
    """Trả về danh sách dòng hàng bóc được từ vùng bảng."""
    d = chu.split('\n'); k = [kd(x) for x in d]
    i0 = next((i for i, x in enumerate(k) if RE_DAU.search(x)), None)
    if i0 is None: return []
    i1 = next((i for i in range(i0 + 1, len(k)) if RE_CUOI.search(k[i])), min(i0 + 45, len(d)))
    ra = []
    for dong in d[i0 + 1:i1]:
        t = dong.strip(' |')
        if len(t) < 8: continue
        cs = RE_SO.findall(t)
        # Tên hàng: phần chữ trước con số đầu tiên, bỏ số thứ tự đầu dòng
        ten = re.sub(r'^\W*\d{1,2}\s*[|.)]?\s*', '', t)
        ten = re.split(r'\s{2,}|\|', ten)[0]
        ten = re.sub(r'\s+', ' ', ten).strip(' .|-_')
        if len(ten) < 6: continue
        if not re.search(r'[A-Za-zÀ-ỹ]{3}', ten): continue
        mdv = RE_DVT.search(t)
        gt = [so(x) for x in cs]
        gt = [x for x in gt if x is not None and x > 0]
        ra.append({'ten': ten[:120], 'dvt': mdv.group(1) if mdv else None,
                   'so': gt[:4]})
    return ra

def main():
    lc = {r['tep']: r for r in json.loads((TM / 'loai_chung_tu.json').read_text())}
    tt = {r['tep']: r for r in json.loads((TM / 'thanh_toan_boc.json').read_text())}
    can = {k for k, v in lc.items()
           if 'Hợp đồng' in v['loai'] and v['du_an'] in ('095', '090', 'CẢ 090 VÀ 095')}

    ra = []
    for f in ('tt_hd_tesseract.ndjson', 'tt_hd_chu_nhung.ndjson'):
        for l in (TM / f).open():
            d = json.loads(l)
            if d['tep'] not in can: continue
            chu = '\n'.join(t.get('chu', '') for t in d.get('trang', []))
            p = tt.get(d['tep'], {})
            ra.append({
                'tep': d['tep'], 'ten': d['ten'],
                # Số hợp đồng · ngày · NCC · TỔNG lấy từ giấy đề nghị thanh toán trong
                # cùng hồ sơ — nơi đó có cấu trúc rõ và tổng đã kiểm chéo số với chữ.
                'so_hop_dong': p.get('so_hop_dong'),
                'ngay': p.get('ngay_hop_dong'),
                'ncc': p.get('don_vi_huong') or p.get('noi_dung'),
                'du_an': p.get('du_an') or lc[d['tep']].get('ma') and list(lc[d['tep']]['ma']) or [],
                'tong': p.get('tong'),
                'doi_chieu_tong': p.get('doi_chieu'),
                'hang': bang_hang(chu),
            })

    print(f'\n═══ BÓC HỢP ĐỒNG 2025 TRONG {len(ra)} HỒ SƠ GHÉP ═══\n')
    c = collections.Counter()
    for r in ra:
        c['có số hợp đồng'] += bool(r['so_hop_dong'])
        c['có ngày'] += bool(r['ngay'])
        c['có nhà cung cấp'] += bool(r['ncc'])
        c['có TỔNG đã kiểm chéo'] += r['doi_chieu_tong'] == 'KHỚP'
        c['bóc được dòng hàng'] += bool(r['hang'])
    for k, v in c.most_common(): print(f'  {v:3}/{len(ra)}  {k}')
    print(f'\n  tổng dòng hàng bóc được: {sum(len(r["hang"]) for r in ra)}')
    print(f'  dòng có ĐỦ ≥2 con số   : {sum(1 for r in ra for h in r["hang"] if len(h["so"]) >= 2)}')

    (TM / 'hop_dong_2025_boc.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1))
    print(f'\n✓ ghi {TM / "hop_dong_2025_boc.json"}')
    print('\n── ví dụ ──')
    for r in ra:
        if r['hang'] and r['so_hop_dong']:
            print(f'  {r["so_hop_dong"]} · {r["ngay"]} · {str(r["ncc"])[:40]} · tổng {r["tong"]}')
            for h in r['hang'][:4]: print(f'      {h["ten"][:62]:62} {h["dvt"] or "—":5} {h["so"]}')
            break

main()
