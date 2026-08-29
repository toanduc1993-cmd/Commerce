#!/usr/bin/env python3
"""
thu_boc_pr_20260828.py — BÓC THỬ phiếu PR của chị Ngần, CHỈ IN RA, không ghi gì.

Anh Hưng muốn xem kết quả trước khi nạp. Bộ này in song song ba thứ cho từng dòng:
    · chữ OCR thô đọc được
    · mã vật tư bắt được
    · tên/đơn vị LẤY TỪ SỔ MatCode (dữ liệu sạch), nếu mã khớp sổ

Vì sao lấy tên từ sổ chứ không lấy chữ OCR: phiếu tiêu hao là bản scan xấu, chữ đầu tệp
đọc thành "A0£S-#@?2c_". Mã vật tư thì ngắn và có cấu trúc nên đọc đúng dễ hơn nhiều;
mã đúng rồi thì tên và đơn vị tra sổ ra chính xác 100%, không cần tin vào OCR.
"""
import json, re, sys, os
import psycopg2, psycopg2.extras

TM = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'ocr-lam-viec')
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

# Mã kế toán: 2-4 chữ . 2-7 chữ-số . 2-3 số. Loại DATE (ngày) và nhóm giữa toàn số.
RE_MA = re.compile(r'\b([A-Z]{2,4})\s*[.\-]\s*([A-Z][A-Z0-9]{1,6})\s*[.\-]\s*(\d{2,3})\b')
RE_BO = re.compile(r'^(DATE|BRA|REV|PAGE|NO)$')

def ma_trong(s):
    ra = []
    for a, b, c in RE_MA.findall(s.upper()):
        if RE_BO.match(a): continue
        ra.append(f'{a}.{b}.{int(c):03d}')
    return ra

def main():
    can = sys.argv[1:] or ['A138-2026 Chat tay rua', 'A184-2026 Luoi cua',
                           'A167-2026 Day phun cat', 'A085-2026 Son']
    cn = psycopg2.connect(DSN); cn.set_client_encoding('UTF8')
    cur = cn.cursor(cursor_factory=psycopg2.extras.DictCursor)
    cur.execute('select "matCode","matCodeMoi",name,uom,"mappingStatus" from "MatCode"')
    so = {r['matCode']: r for r in cur.fetchall()}

    for l in open(os.path.join(TM, 'pr_ngan_ocr.ndjson')):
        d = json.loads(l)
        if not any(k in d['ten'] for k in can): continue
        chu = '\n'.join(t.get('chu', '') for t in d.get('trang', []))
        print('═' * 92)
        print(f"PHIẾU: {d['ten']}")
        # ── phần đầu ──
        for nhan, rx in (('Phòng', r'(?i)department/?\s*ph[oò]ng\s*:?\s*([^\n|]{2,40})'),
                         ('Hạng mục', r'(?i)job\s*title/?\s*h[aạ]ng\s*m[uụ]c\s*:?\s*([^\n|]{2,50})'),
                         ('Mã dự án', r'(?i)project\s*code[!/]?\s*m[aã]\s*d[uự]\s*[aá]n\s*:?\s*([^\n|]{2,28})'),
                         ('Mã tài liệu', r'(?i)ref\.?\s*no[./]?\s*m[aã]\s*t[aà]i\s*li[eệ]u\s*:?\s*([^\n|]{2,34})'),
                         ('Số dự án', r'(?i)job\s*no[./]?\s*s[oố]\s*d[uự]\s*[aá]n\s*:?\s*([^\n|]{2,34})')):
            m = re.search(rx, chu)
            print(f'   {nhan:12}: {m.group(1).strip() if m else "— không đọc được"}')
        # ── dòng hàng ──
        print(f'   {"":12}  ┌─ DÒNG HÀNG ─────────────────────────────────────────────')
        thay = 0
        for dong in chu.split('\n'):
            ms = ma_trong(dong)
            if not ms: continue
            for m in ms:
                r = so.get(m)
                thay += 1
                print(f'   {"":12}  │ OCR : {re.sub(chr(32)+"+"," ",dong.strip())[:74]}')
                if r:
                    print(f'   {"":12}  │ MÃ  : {m}  →  TRA SỔ: {r["name"][:52]}')
                    print(f'   {"":12}  │       đvt {r["uom"] or "—"} · {r["mappingStatus"]} · mã mới {r["matCodeMoi"]}')
                else:
                    print(f'   {"":12}  │ MÃ  : {m}  →  KHÔNG CÓ TRONG SỔ, để người soát')
                print(f'   {"":12}  │')
        if not thay:
            print(f'   {"":12}  │ (không bắt được mã vật tư nào trong phiếu này)')
        print(f'   {"":12}  └─────────────────────────────────────────────────────────')
        print()
    cn.close()

main()
