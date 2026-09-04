#!/usr/bin/env python3
"""
bao_cao_pr_20260828.py — báo cáo CÓ GÌ / THIẾU GÌ cho 177 phiếu PR rổ 04-YEU-CAU-MUA-PR.

Anh Hưng 28/08/2026: "xuất file báo cáo PR và Hợp Đồng ra để anh đi lấy bản excel
hoặc bản rõ hơn."

Mục đích của báo cáo này KHÔNG phải khoe cái đã bóc được, mà chỉ đúng chỗ CẦN TÌM:
tệp nào bóc ra rỗng, tệp nào thiếu số lượng, tệp nào không có mã vật tư — để anh biết
đi xin bản Excel hay bản scan rõ hơn của đúng những tệp đó.

Hai loại phiếu trong rổ này KHÁC HẲN NHAU, không gộp:
  · PR THIẾT KẾ (.xlsx) — Department: ENGINEERING, mã I95-VTC01-xxx. Đã có trong sổ
    (995 dòng PrDetail nạp từ 095-PR-ITEMS.tsv).
  · PR DỰ ÁN / TIÊU HAO (.pdf scan) — sơn, que hàn, giẻ lau, lưỡi cưa. Mã kiểu KẾ TOÁN
    (VLP.CTRU.001). Đây mới là phần CHƯA có trong sổ.
"""
import json, re, collections
from pathlib import Path
import psycopg2, psycopg2.extras, os

TM = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'
def _dsn():
    """Đọc DATABASE_URL từ backend/.env — KHÔNG chép mật khẩu vào mã nguồn
    (kho này công khai trên GitHub)."""
    v = os.environ.get('DATABASE_URL')
    if v: return v
    env = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '.env')
    with open(env, encoding='utf-8') as f:
        for d in f:
            if d.strip().startswith('DATABASE_URL='):
                return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

DSN = _dsn()

RE_MA_KT = re.compile(r'\b([A-Z]{2,4})\s*[.\-]\s*([A-Z][A-Z0-9]{1,6})\s*[.\-]\s*(\d{2,3})\b')
RE_BO    = re.compile(r'^(DATE|BRA|REV|PAGE|NO|VPI|WNC|SED|SHI)$')
RE_MA_TK = re.compile(r'\bI9[05]\s*[-–]\s*[A-Z]{2,6}\d{0,2}\s*[-–]\s*\d{1,3}\b')

def ma_kt(s):
    ra = []
    for a, b, c in RE_MA_KT.findall(s.upper()):
        if RE_BO.match(a): continue
        ra.append(f'{a}.{b}.{int(c):03d}')
    return sorted(set(ra))

def _gop_du_an(v):
    """Gộp mã dự án thành chuỗi. Trường này LÚC là danh sách LÚC là CHUỖI —
       '/'.join trên chuỗi duyệt từng KÝ TỰ nên '090' hoá '0/9/0'.
       75/177 dòng của báo cáo giao ngày 28/08 đã hỏng vì đúng lỗi này."""
    if v is None: return ''
    if isinstance(v, str): return v
    try: return '/'.join(str(x) for x in v)
    except TypeError: return str(v)

def main():
    cn = psycopg2.connect(DSN); cn.set_client_encoding('UTF8')
    cur = cn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute('select "matCode", name, uom from "MatCode"')
    so = {r['matCode']: r for r in cur.fetchall()}
    cn.close()

    ban = {}
    for l in (TM / 'pr_ngan_chu_nhung.ndjson').open():
        d = json.loads(l)
        if not d.get('can_ocr'):
            ban[d['tep']] = {**d, 'chu': d['chu'], 'tr': 1, 'nguon': 'chữ nhúng (.xlsx/.docx)'}
    for l in (TM / 'pr_ngan_ocr.ndjson').open():
        d = json.loads(l)
        chu = '\n'.join(t.get('chu', '') for t in d.get('trang', []))
        ban[d['tep']] = {**d, 'chu': chu, 'tr': len(d.get('trang', [])), 'nguon': 'OCR 500dpi'}

    # Tên tệp Excel gốc in ở CHÂN TRANG phiếu scan — bóc riêng bằng
    # boc_ten_tep_goc_20260828.py (cắt dải chân trang, OCR 600 dpi). Đây là thứ
    # anh Hưng cần nhất để đi xin bản Excel, nên đưa thẳng vào báo cáo.
    goc = {}
    f = TM / 'ten_tep_goc_pr.json'
    if f.exists():
        for x in json.loads(f.read_text()):
            if x.get('ten_goc'): goc[x['tep']] = x['ten_goc']

    hang = []
    for tep, v in ban.items():
        chu = v['chu']; U = chu.upper()
        kt   = ma_kt(chu)
        khop = [m for m in kt if m in so]
        tk   = sorted(set(re.sub(r'\s+', '', x) for x in RE_MA_TK.findall(U)))
        thiet_ke = bool(re.search(r'ENGINEERING', U)) or len(tk) >= 3

        m = re.search(r'(?i)project\s*code[!/]?\s*m[aã]\s*d[uự]\s*[aá]n\s*:?\s*([^\n|]{2,26})', chu)
        ma_da = m.group(1).strip() if m else ''
        m = re.search(r'(?i)ref\.?\s*no[./]?\s*m[aã]\s*t[aà]i\s*li[eệ]u\s*:?\s*([^\n|]{2,32})', chu)
        so_hieu = m.group(1).strip() if m else ''
        m = re.search(r'(?i)job\s*title/?\s*h[aạ]ng\s*m[uụ]c\s*:?\s*([^\n|]{2,44})', chu)
        hang_muc = m.group(1).strip() if m else ''

        loai = 'PR THIẾT KẾ' if thiet_ke else 'PR DỰ ÁN / TIÊU HAO'
        co, thieu = [], []
        if tk:       co.append(f'{len(tk)} mã thiết kế (I95/I90)')
        if khop:     co.append(f'{len(khop)} mã vật tư KHỚP sổ')
        if ma_da:    co.append('mã dự án')
        if so_hieu:  co.append('số hiệu tài liệu')
        if hang_muc: co.append('hạng mục')

        if not kt and not tk:
            thieu.append('KHÔNG BÓC ĐƯỢC MÃ VẬT TƯ NÀO → cần bản Excel hoặc scan rõ hơn')
        elif kt and not khop:
            thieu.append(f'{len(kt)} mã bóc được nhưng KHÔNG khớp sổ → cần đối chiếu tay')
        if not thiet_ke:
            thieu.append('KHÔNG CÓ SỐ LƯỢNG — ô số trên biểu mẫu là chữ VIẾT TAY, máy không đọc')
        if not ma_da:   thieu.append('không đọc được mã dự án trong phiếu')
        if not so_hieu: thieu.append('không đọc được số hiệu tài liệu')
        if v['tr'] and v['so_ky_tu'] < 1500 and v['nguon'].startswith('OCR'):
            thieu.append(f'chữ đọc ra rất ít ({v["so_ky_tu"]} ký tự) → bản scan mờ')

        hang.append({
            'loai': loai, 'du_an': _gop_du_an(v['du_an']), 'ma_da': ma_da, 'so_hieu': so_hieu,
            'hang_muc': hang_muc[:44], 'ma_kt': ' · '.join(kt[:6]), 'khop': len(khop),
            'ten_so': ' · '.join(so[m]['name'][:34] for m in khop[:3]),
            'ma_tk': len(tk), 'kt': v['so_ky_tu'], 'tr': v['tr'], 'nguon': v['nguon'],
            'co': ' · '.join(co) or '(không đọc được gì)',
            'thieu': ' · '.join(thieu) or '(đủ)',
            'ten': v['ten'], 'tep': v['tep'],
            'ten_goc': goc.get(tep, ''),
        })

    # Xếp phiếu CÓ tên tệp gốc lên đầu — đó là việc anh làm được ngay.
    hang.sort(key=lambda x: (x['loai'] != 'PR DỰ ÁN / TIÊU HAO', not x['ten_goc'], -x['khop'], x['ten']))
    cot = ['loai','du_an','ten_goc','ma_da','so_hieu','hang_muc','ma_kt','khop','ten_so','ma_tk',
           'co','thieu','kt','tr','nguon','ten','tep']
    dau = ['LOẠI PHIẾU','DỰ ÁN','TÊN TỆP EXCEL GỐC — ĐI XIN BẢN NÀY','MÃ DỰ ÁN TRONG PHIẾU',
           'SỐ HIỆU TÀI LIỆU','HẠNG MỤC','MÃ VẬT TƯ BÓC ĐƯỢC','SỐ MÃ KHỚP SỔ','TÊN TRONG SỔ',
           'SỐ MÃ THIẾT KẾ','CÓ GÌ','THIẾU GÌ — CẦN TÌM BỔ SUNG','KÝ TỰ','TRANG','NGUỒN',
           'TÊN TỆP','ĐƯỜNG DẪN']
    (TM / 'BAO-CAO-PR.tsv').write_text(
        '\n'.join(['\t'.join(dau)] + ['\t'.join(str(x[c]) for c in cot) for x in hang]))

    print(f'\n═══ BÁO CÁO {len(hang)} PHIẾU PR ═══\n')
    for l2 in ('PR DỰ ÁN / TIÊU HAO', 'PR THIẾT KẾ'):
        g = [x for x in hang if x['loai'] == l2]
        print(f'  {len(g):3}  {l2}')
    print()
    NHAN = [('KHÔNG BÓC ĐƯỢC MÃ VẬT TƯ', 'không bóc được mã vật tư nào → CẦN BẢN EXCEL / SCAN RÕ HƠN'),
            ('KHÔNG CÓ SỐ LƯỢNG',        'không có số lượng (ô viết tay)'),
            ('KHÔNG khớp sổ',            'mã bóc được nhưng không khớp sổ'),
            ('bản scan mờ',              'bản scan mờ, chữ ra rất ít'),
            ('không đọc được mã dự án',  'không đọc được mã dự án trong phiếu'),
            ('không đọc được số hiệu',   'không đọc được số hiệu tài liệu')]
    print(f'\n  {sum(1 for x in hang if x["ten_goc"]):3}  phiếu ĐỌC ĐƯỢC tên tệp Excel gốc ở chân trang')
    print('  THIẾU GÌ — đếm theo loại:')
    for khoa, nhan in NHAN:
        n = sum(1 for x in hang if khoa in x['thieu'])
        if n: print(f'     {n:3}  {nhan}')
    print(f'\n  {sum(x["khop"] for x in hang):3}  lượt mã khớp sổ MatCode '
          f'({len({m for x in hang for m in x["ma_kt"].split(" · ") if m and x["khop"]})} mã riêng biệt)')
    print(f'\n✓ ghi {TM / "BAO-CAO-PR.tsv"}')

main()
