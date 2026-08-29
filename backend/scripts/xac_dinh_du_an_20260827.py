#!/usr/bin/env python3
"""
xac_dinh_du_an_20260827.py — xác định dự án của từng tệp THEO NỘI DUNG, không theo nhãn.

VÌ SAO
Khi dựng danh sách 143 tệp hoá đơn/thanh toán, tôi gán cứng du_an='095' cho CẢ LOẠT,
chỉ vì chúng nằm trong hai thư mục 06-HOA-DON và 10-THANH-TOAN. Mở tên tệp ra thì 73/143
không hề nhắc 090 hay 095 — chúng là VOGT 059/060/063/070/078, tức công trình khác.
Nạp theo nhãn ấy là đưa hợp đồng thầu phụ của VOGT 070 vào dự án 095.

Anh Hưng: "chỉ tập trung 090 và 095". Muốn làm đúng thì phải ĐỌC CHỮ TRONG TỆP.

CÁCH LÀM — không đoán, chỉ đếm bằng chứng:
  · Bắt mã dự án đầy đủ dạng  YY-XXX-C-NNN  (25-VPI-I-095, 25-BRA-I-090…)
    Đây là bằng chứng MẠNH: mã chuẩn của IBSHI, không lẫn với gì khác.
  · Bắt thêm dạng rút gọn VOGT <số tổ máy> — bằng chứng cho biết KHÔNG phải 090/095.
    Lưu ý bẫy: 095 CHÍNH LÀ dự án VOGT ("BISON (VOGT POWER PROJECT) — SCR System"),
    nên "VOGT" trơ trọi KHÔNG kết luận được gì; phải có SỐ TỔ MÁY đi kèm.
  · OCR hay đọc nhầm chữ/số, nên chấp nhận vài biến dạng quen thuộc (I↔1, O↔0, -↔ ).

Tệp nào không có bằng chứng nào thì xếp 'KHÔNG RÕ' — KHÔNG gán bừa về 095.

    python3 xac_dinh_du_an_20260827.py
"""
import json, re, sys, collections
from pathlib import Path

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
NGUON = [TM / 'tt_hd_tesseract.ndjson', TM / 'tt_hd_chu_nhung.ndjson']

# 25-VPI-I-095 · 26-WNC-I-111 · chấp nhận OCR đọc 'I' thành '1'/'l', '-' thành ' '
RE_MA = re.compile(r'\b(\d{2})\s*[-–]\s*([A-Z]{3})\s*[-–]\s*([A-Z1lI])\s*[-–]\s*(\d{2,3})\b')
# VOGT 070 · VOGT-70 · VOGTV059 — phải CÓ SỐ, "VOGT" trơ trọi không tính.
#
# BẪY: "MRIR-VOGT-006" KHÔNG phải tổ máy 006. MRIR = Material Receiving Inspection
# Report, và 006 là SỐ THỨ TỰ BIÊN BẢN. Dự án 095 tên đầy đủ là "BISON (VOGT POWER
# PROJECT) — SCR System", nên biên bản nghiệm thu của nó đặt tên MRIR-VOGT-NNN là
# đúng. Đọc số đó thành tổ máy là đẩy nhầm 11 biên bản của 095 sang công trình khác.
# Vì vậy loại hẳn tiền tố MRIR (và các tiền tố biên bản tương tự) ra khỏi luật này.
RE_VOGT = re.compile(r'(?<!MRIR)(?<!MRIR-)\bVOGT\s*V?\s*[-_]?\s*(\d{2,3})\b', re.I)
RE_MRIR = re.compile(r'\bMRIR\s*[-_ ]\s*VOGT\s*[-_ ]\s*\d{2,3}\b', re.I)

# Số hiệu tài liệu nội bộ: "1-095-ENG:001-REV 20" · "VPI-095-003" · "I-095-PM".
# Bằng chứng VỪA: có dấu gạch bao quanh nên không lẫn với số lượng hay đơn giá.
RE_REF = re.compile(r'(?<![0-9])(?:[0-9A-Z]{1,4}\s*[-–]\s*)?(090|095)\s*[-–]\s*[0-9A-Z]{1,8}')
# Chuỗi 090/095 đứng riêng. Bằng chứng YẾU: có thể là số lượng, chỉ dùng khi không còn gì.
RE_TRO = re.compile(r'(?<![0-9])(090|095)(?![0-9])')

def chu_cua(d):
    return '\n'.join(t.get('chu', '') for t in d.get('trang', []))

def main():
    ds = []
    for f in NGUON:
        if not f.exists():
            print(f'! thiếu {f.name}', file=sys.stderr); continue
        for l in f.open():
            d = json.loads(l)
            chu = RE_MRIR.sub(' BIEN-BAN-NGHIEM-THU ', chu_cua(d).upper())
            ma = collections.Counter()
            for yy, xxx, c, nnn in RE_MA.findall(chu):
                ma[f'{yy}-{xxx}-I-{int(nnn):03d}'] += 1
            vogt = collections.Counter(f'VOGT-{int(n):03d}' for n in RE_VOGT.findall(chu))
            ten_up = RE_MRIR.sub(' BIEN-BAN-NGHIEM-THU ', d['ten'].upper())
            ds.append({
                'tep': d['tep'], 'ten': d['ten'], 'khu': d.get('khu') or d.get('loai'),
                'nhan_cu': d.get('du_an'), 'so_ky_tu': d.get('so_ky_tu') or len(chu),
                'ma': dict(ma), 'vogt': dict(vogt),
                'ref': dict(collections.Counter(RE_REF.findall(chu))),
                'tro': dict(collections.Counter(RE_TRO.findall(chu))),
                # Tên tệp do phòng nghiệp vụ đặt — bằng chứng THẬT, chỉ yếu hơn nội dung.
                # (Cái KHÔNG được dùng làm căn cứ là THƯ MỤC, vì nó chỉ nói tệp được xếp
                #  vào rổ nào, không nói tệp thuộc dự án nào.)
                'ten_ma': sorted({f'{y}-{x}-I-{int(n):03d}'
                                  for y, x, c, n in RE_MA.findall(ten_up)}),
                'ten_tro': sorted({m for m in RE_TRO.findall(ten_up)}),
                'ten_vogt': sorted({f'VOGT-{int(n):03d}' for n in RE_VOGT.findall(ten_up)}),
            })

    # ── xếp loại theo BẬC BẰNG CHỨNG, ghi rõ bậc nào quyết định ──────────────
    def gan(r, ket, bac):
        r['ket'], r['bac'] = ket, bac

    for r in ds:
        ma090 = any(k.endswith('-090') for k in r['ma'])
        ma095 = any(k.endswith('-095') for k in r['ma'])
        khac  = [k for k in r['ma'] if not k.endswith('-090') and not k.endswith('-095')]

        if ma090 and ma095:  gan(r, 'CẢ 090 VÀ 095', 1)
        elif ma095:          gan(r, '095', 1)
        elif ma090:          gan(r, '090', 1)
        elif '095' in r['ref'] and '090' in r['ref']: gan(r, 'CẢ 090 VÀ 095', 2)
        elif '095' in r['ref']: gan(r, '095', 2)
        elif '090' in r['ref']: gan(r, '090', 2)
        elif khac:           gan(r, 'DỰ ÁN KHÁC', 1)
        # Tên tệp — chỉ xét khi nội dung không nói gì. Số tổ máy VOGT trong tên là
        # bằng chứng NGƯỢC: đó là công trình khác, không phải 090/095.
        elif r['ten_ma']:
            t = r['ten_ma']
            if any(k.endswith('-090') for k in t) and any(k.endswith('-095') for k in t):
                gan(r, 'CẢ 090 VÀ 095', 3)
            elif any(k.endswith('-095') for k in t): gan(r, '095', 3)
            elif any(k.endswith('-090') for k in t): gan(r, '090', 3)
            else: gan(r, 'DỰ ÁN KHÁC', 3)
        elif r['ten_vogt'] or r['vogt']: gan(r, 'VOGT TỔ MÁY KHÁC', 3)
        elif r['ten_tro']:
            gan(r, 'CẢ 090 VÀ 095' if len(r['ten_tro']) > 1 else r['ten_tro'][0], 3)
        # Chuỗi trơ trọi trong NỘI DUNG là bằng chứng yếu nhất — chỉ dùng khi
        # xuất hiện nhiều lần, để loại trường hợp trùng với một con số lẻ.
        elif r['tro'] and max(r['tro'].values()) >= 3:
            t = [k for k, v in r['tro'].items() if v >= 3]
            gan(r, 'CẢ 090 VÀ 095' if len(t) > 1 else t[0], 4)
        else: gan(r, 'KHÔNG RÕ', 0)

    dem = collections.Counter(r['ket'] for r in ds)
    print(f'\n═══ XÁC ĐỊNH DỰ ÁN · {len(ds)} tệp ═══\n')
    NHAN_BAC = {1: 'mã đầy đủ trong nội dung', 2: 'số hiệu tài liệu trong nội dung',
                3: 'tên tệp', 4: 'chuỗi 090/095 lặp ≥3 lần trong nội dung', 0: '—'}
    for k, v in dem.most_common():
        theo = collections.Counter(r['bac'] for r in ds if r['ket'] == k)
        chi = ' · '.join(f'{n} theo {NHAN_BAC[b]}' for b, n in sorted(theo.items()))
        print(f'  {v:3}  {k:18} ({chi})')

    sai = [r for r in ds if r['nhan_cu'] == '095' and r['ket'] not in ('095', 'CẢ 090 VÀ 095')]
    print(f'\n  → {len(sai)} tệp bị tôi gán nhãn 095 SAI')

    print('\n── mã dự án gặp nhiều nhất ──')
    tong = collections.Counter()
    for r in ds:
        for k, v in r['ma'].items(): tong[k] += v
    for k, v in tong.most_common(12):
        print(f'  {v:5} lần   {k}')

    print('\n── tổ máy VOGT khác ──')
    tv = collections.Counter()
    for r in ds:
        for k, v in r['vogt'].items(): tv[k] += v
    print('  ' + (' · '.join(f'{k}({v})' for k, v in tv.most_common(10)) or '(không có)'))

    ra = TM / 'du_an_theo_noi_dung.json'
    ra.write_text(json.dumps(ds, ensure_ascii=False, indent=1))
    print(f'\n✓ ghi {ra}')

main()
