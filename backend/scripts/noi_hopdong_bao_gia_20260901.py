#!/usr/bin/env python3.11
# -*- coding: utf-8 -*-
"""BƯỚC 2 — nối item so sánh giá về HỢP ĐỒNG ĐÃ KÝ.
Vật tư đã có hợp đồng là đã được duyệt — không đưa vào so lại.

BỐN BẬC, CHẶT → LỎNG. Mỗi mối nối ghi rõ nối được bằng bậc nào; bậc lỏng là SUY RA.
  ① mã vật tư khớp chính xác
  ② số hợp đồng khớp        — KHÔNG LÀM ĐƯỢC: BidAnalysis không có trường số hợp đồng,
                              và không bảng nào nối gói thầu ↔ hợp đồng. Ghi lại, không đoán.
  ③ tên hàng chuẩn hoá khớp (bỏ dấu, bỏ ký tự đặc biệt, gộp khoảng trắng)
  ④ nhà cung cấp + đơn giá khớp trong sai số 1%

⚠ ContractDetail.itemCode chỉ có 21/2.110 dòng — bậc ① gần như vô dụng, đừng trông vào.
"""
import psycopg2, psycopg2.extras, re, unicodedata, json, os, collections
from pathlib import Path

def _dsn():
    v = os.environ.get('DATABASE_URL')
    if v: return v
    for d in open(Path(__file__).resolve().parents[1] / '.env', encoding='utf-8'):
        if d.strip().startswith('DATABASE_URL='):
            return d.split('=', 1)[1].strip().strip('"').strip("'")
    raise SystemExit('Không tìm thấy DATABASE_URL')

RA = Path(__file__).resolve().parents[1] / 'data' / 'ocr-lam-viec'

def kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]', '', s.lower())

cn = psycopg2.connect(_dsn()); cn.set_client_encoding('UTF8')
c = cn.cursor(cursor_factory=psycopg2.extras.DictCursor)

c.execute("""SELECT i.id, i."itemCode", i."itemName", b."bidCode", b."bidCodeProj" du_an,
                    i."selectedAt" IS NOT NULL da_chon
             FROM "BidQuoteItem" i JOIN "BidAnalysis" b ON b.id=i."bidId" """)
item = [dict(x) for x in c.fetchall()]

c.execute("""SELECT id, "contractNo", "itemName", "itemCode", "vendorName",
                    "unitPriceNoVAT", "projectCode"
             FROM "ContractDetail" WHERE "contractNo" IS NOT NULL""")
hd = [dict(x) for x in c.fetchall()]

# chỉ mục cho từng bậc
ix_ma  = collections.defaultdict(list)
ix_ten = collections.defaultdict(list)
ix_gia = collections.defaultdict(list)
for h in hd:
    if h['itemCode']: ix_ma[kd(h['itemCode'])].append(h)
    if h['itemName'] and len(kd(h['itemName'])) >= 8: ix_ten[kd(h['itemName'])].append(h)
    if h['vendorName'] and h['unitPriceNoVAT']:
        ix_gia[kd(h['vendorName'])].append(h)

# đơn giá của từng item, kèm hãng chào
c.execute("""SELECT o."itemId", o."unitPrice", v."vendorName"
             FROM "BidQuoteOffer" o JOIN "BidQuoteVendor" v ON v.id=o."vendorId"
             WHERE o."unitPrice" > 0""")
chao = collections.defaultdict(list)
for x in c.fetchall(): chao[x['itemId']].append((x['unitPrice'], x['vendorName']))

ra = []; dem = collections.Counter()
for it in item:
    noi, bac, hdt = None, None, None
    # ① mã vật tư
    if it['itemCode'] and kd(it['itemCode']) in ix_ma:
        hdt = ix_ma[kd(it['itemCode'])][0]; bac = '①-MA-VAT-TU'
    # ③ tên hàng chuẩn hoá
    if not hdt and it['itemName']:
        k = kd(it['itemName'])
        if len(k) >= 8 and k in ix_ten:
            hdt = ix_ten[k][0]; bac = '③-TEN-HANG'
    # ④ nhà cung cấp + đơn giá ±1%
    if not hdt:
        for gia, ncc in chao.get(it['id'], []):
            for h in ix_gia.get(kd(ncc), []):
                g2 = h['unitPriceNoVAT']
                if g2 and abs(gia - g2) <= 0.01 * max(gia, g2):
                    hdt = h; bac = '④-NCC-VA-GIA'; break
            if hdt: break
    if hdt:
        dem[bac] += 1
        ra.append({'itemId': it['id'], 'itemCode': it['itemCode'], 'itemName': it['itemName'],
                   'bidCode': it['bidCode'], 'da_chon': it['da_chon'],
                   'contractNo': hdt['contractNo'], 'vendorHD': hdt['vendorName'],
                   'bac': bac, 'suy_ra': bac != '①-MA-VAT-TU'})
    else:
        dem['KHÔNG NỐI ĐƯỢC'] += 1

(RA / 'noi_hopdong_bao_gia.json').write_text(json.dumps(ra, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'═══ BƯỚC 2 · NỐI {len(item)} ITEM VỀ HỢP ĐỒNG ═══\n')
for k, v in dem.most_common():
    print(f'  {v:>4}  {k}' + ('   ← chắc chắn' if k.startswith('①') else
                              '   ← SUY RA, phải gắn cờ' if k[0] in '③④' else ''))
n = len(ra)
print(f'\n  → {n}/{len(item)} item ĐÃ CÓ HỢP ĐỒNG = {100*n//len(item)}%')
print(f'     trong đó chắc chắn (bậc ①): {dem["①-MA-VAT-TU"]} · suy ra: {n-dem["①-MA-VAT-TU"]}')
dc = sum(1 for x in ra if x['da_chon'])
print(f'\n  item đã có hợp đồng MÀ CŨNG đã chọn NCC trong so sánh giá: {dc}')
print(f'  item đã có hợp đồng NHƯNG chưa chọn: {n-dc}  ← đây là số vật tư lẽ ra không phải so lại')
print(f'\n✓ ghi {RA}/noi_hopdong_bao_gia.json')
