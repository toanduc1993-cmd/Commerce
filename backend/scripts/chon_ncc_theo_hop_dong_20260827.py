#!/usr/bin/env python3
"""
chon_ncc_theo_hop_dong_20260827.py — chọn nhà cung cấp cho từng item, CĂN CỨ HỢP ĐỒNG ĐÃ KÝ.

Ý tưởng: hợp đồng là bằng chứng cuối cùng về việc ai thực sự trúng. Đã nạp 584 dòng
ContractDetail (110 hợp đồng của 090/095) thì suy ngược lại được: trong danh sách chào
giá của một item, hãng nào đã ký hợp đồng thì hãng đó là hãng được chọn.

BA BẬC BẰNG CHỨNG, chỉ ghi khi đạt bậc 1 hoặc 2 — KHÔNG đoán:

  BẬC 1 · KHỚP GIÁ  (chắc nhất)
      Dòng hợp đồng có đơn giá bằng đúng đơn giá một dòng chào giá của CÙNG hãng
      (lệch ≤1%). Trỏ thẳng vào đúng ô chào giá đó.

  BẬC 2 · DUY NHẤT MỘT HÃNG CÓ HỢP ĐỒNG
      Trong các hãng chào giá item đó, chỉ đúng một hãng có hợp đồng ở dự án này.
      Hãng đó được chọn. Nếu hãng ấy có nhiều dòng chào giá cho cùng item thì ưu tiên
      dòng xếp hạng 1, sau đó đến dòng giá thấp nhất.

  KHÔNG ĐẠT BẬC NÀO → BỎ QUA, kê ra để người xem. Không gán bừa.

Vì sao không dùng "hãng nào có hợp đồng thì thắng mọi item nó chào": một hãng ký hợp đồng
cho vài mã vật tư vẫn có thể trượt các mã khác trong cùng đợt. Gán tràn là bịa.

CSDL đã có sẵn hai chốt, script này dựa vào chứ không tự chế:
  · khoá chính (du_an, item) — mỗi item chỉ một lựa chọn
  · khoá ngoại — lựa chọn phải trỏ vào một dòng chào giá CÓ THẬT

nguoi_chon ghi 'SUY-TU-HOP-DONG' chứ không ghi tên người: đây là suy luận của máy từ
chứng từ, không phải ai đó ngồi chọn. Ghi tên người vào là nói dối về nguồn gốc.

    python3 chon_ncc_theo_hop_dong_20260827.py            # chạy khô
    python3 chon_ncc_theo_hop_dong_20260827.py --ghi-that
"""
import os, re, sys, unicodedata, collections
import psycopg2, psycopg2.extras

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
GHI_THAT = '--ghi-that' in sys.argv
# 27/08/2026 — gắn nhãn lại cho dòng ĐÃ ghi trước khi có nhãn MOT-HANG-CHAO.
# CHỈ đụng dòng nguoi_chon='SUY-TU-HOP-DONG' — tức dòng do chính bộ này ghi.
# Lựa chọn do NGƯỜI chốt thì không được sửa, dù chỉ sửa phần ghi chú.
GAN_NHAN_LAI = '--gan-nhan-lai' in sys.argv
# 27/08/2026 — nhận mã dự án làm tham số. Trước ghi cứng '095' nên 090 không chạy được,
# dù 090 có 220 dòng chào giá và 284 dòng hợp đồng làm căn cứ. Mặc định giữ nguyên '095'
# để lệnh cũ trong nhật ký chạy lại vẫn ra đúng kết quả cũ.
DU_AN = next((a for a in sys.argv[1:] if not a.startswith('--')), '095')

def kd(s):
    s = (s or '').replace('Đ', 'D').replace('đ', 'd')
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()
    s = re.sub(r'\b(cong ty|cty|co phan|cp|tnhh|mtv|sx|tm|dt|va|and|jsc|ltd|xay lap|thuong mai|dich vu)\b', ' ', s)
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()

def main():
    cn = psycopg2.connect(DSN)
    # Máy chủ đặt server_encoding = SQL_ASCII: nó chứa byte UTF-8 nguyên xi nhưng KHÔNG
    # khai là UTF-8, nên psycopg2 mặc định giải mã ASCII và vỡ ngay ở chữ có dấu đầu tiên.
    # Phải nói rõ phía máy khách đọc UTF-8. (Cùng gốc với bẫy regex tiếng Việt trong SQL
    # chạy theo byte — đã ghi trong sổ tay dự án.)
    cn.set_client_encoding('UTF8')
    cur = cn.cursor(cursor_factory=psycopg2.extras.DictCursor)

    cur.execute('select code, name from "Vendor"')
    ma_theo_ten = {kd(r['name']): r['code'] for r in cur.fetchall()}

    # hợp đồng của dự án này → mã NCC + các đơn giá đã ký
    cur.execute("""select "vendorName", "unitPriceNoVAT", "contractNo"
                   from "ContractDetail" where "projectCode" like %s""", (f'%{DU_AN}%',))
    hd_ma = set()
    gia_hd = collections.defaultdict(list)   # ma_ncc -> [(đơn giá, số HĐ)]
    ten_khong_ra_ma = set()
    for r in cur.fetchall():
        m = ma_theo_ten.get(kd(r['vendorName']))
        if not m:
            ten_khong_ra_ma.add(r['vendorName']); continue
        hd_ma.add(m)
        if r['unitPriceNoVAT'] and r['unitPriceNoVAT'] > 0:
            gia_hd[m].append((float(r['unitPriceNoVAT']), r['contractNo']))

    # toàn bộ dòng chào giá
    cur.execute("""select du_an, item, nguon_tep, dot, so_dong_sheet, cot_don_gia,
                          ten_ncc_sheet, vendor_codes, don_gia_vnd, xep_hang
                   from da_bao_gia_chi_tiet where du_an = %s""", (DU_AN,))
    theo_item = collections.defaultdict(list)
    for r in cur.fetchall():
        theo_item[r['item']].append(dict(r))

    ke = collections.Counter()
    chon = []
    bo_qua = []
    for item, ds in theo_item.items():
        # mã NCC của từng dòng chào giá
        for d in ds:
            vc = d['vendor_codes'] or []
            d['_ma'] = (vc[0] if isinstance(vc, list) and vc else None) or ma_theo_ten.get(kd(d['ten_ncc_sheet']))
        ma_chao = {d['_ma'] for d in ds if d['_ma']}
        chung = ma_chao & hd_ma
        if not chung:
            ke['không hãng nào chào giá có hợp đồng'] += 1
            bo_qua.append((item, 'không hãng nào chào giá có hợp đồng', len(ma_chao)))
            continue

        # BẬC 1 — khớp giá
        bac1 = None
        for d in ds:
            if not d['_ma'] or d['_ma'] not in chung or not d['don_gia_vnd']:
                continue
            for g, sohd in gia_hd.get(d['_ma'], []):
                if abs(float(d['don_gia_vnd']) - g) <= max(1.0, 0.01 * g):
                    bac1 = (d, sohd, g); break
            if bac1: break
        if bac1:
            d, sohd, g = bac1
            ke['BẬC 1 · khớp giá'] += 1
            chon.append((d, 'BAC-1-KHOP-GIA', len(ma_chao),
                         f"Khớp đơn giá {g:,.0f} đ với hợp đồng {sohd}.".replace(',', '.')))
            continue

        # BẬC 2 — chỉ một hãng chào giá có hợp đồng
        if len(chung) == 1:
            m = next(iter(chung))
            ung = [d for d in ds if d['_ma'] == m]
            ung.sort(key=lambda d: ((d['xep_hang'] or 99), float(d['don_gia_vnd'] or 9e18)))
            sohd = gia_hd.get(m, [(None, None)])[0][1] if gia_hd.get(m) else None
            ke['BẬC 2 · duy nhất một hãng có hợp đồng'] += 1
            chon.append((ung[0], 'BAC-2-DUY-NHAT-CO-HOP-DONG', len(ma_chao),
                         f"Trong {len(ma_chao)} hãng chào giá, chỉ {m} có hợp đồng ở dự án {DU_AN}"
                         + (f" (ví dụ {sohd})" if sohd else '') + '.'))
            continue

        ke['nhiều hãng cùng có hợp đồng — không phân xử được'] += 1
        bo_qua.append((item, f'{len(chung)} hãng cùng có hợp đồng', len(ma_chao)))

    print(f'\n═══ CHẠY {"THẬT" if GHI_THAT else "KHÔ (chưa ghi gì)"} · dự án {DU_AN} ═══')
    print(f'item có chào giá        : {len(theo_item)}')
    print(f'mã NCC có hợp đồng      : {len(hd_ma)}')
    if ten_khong_ra_ma:
        print(f'tên NCC trên HĐ không ra mã: {len(ten_khong_ra_ma)}  → không dùng làm bằng chứng')
    print()
    for k, v in ke.most_common():
        print(f'   {v:>4}  {k}')
    print(f'\nSẼ CHỌN: {len(chon)} item · BỎ QUA: {len(bo_qua)} item')
    # 27/08/2026 — TÁCH HAI LOẠI BẰNG CHỨNG. Item chỉ MỘT hãng chào thì không có
    # việc so sánh nào: hãng đó là lựa chọn duy nhất, không phải lựa chọn thắng cuộc.
    # Gộp chung hai loại vào một con số là thổi phồng tiến độ của phần việc khó.
    mot = sum(1 for _, _, n, _ in chon if n < 2)
    print(f"\n   trong đó: {len(chon)-mot} item CÓ TỪ 2 HÃNG chào (so sánh thật)"
          f" · {mot} item chỉ MỘT hãng chào")
    for d, bac, nchao, gc in chon[:6]:
        print(f"   {d['item']:<18} {(d['_ma'] or '?'):<22} {bac:<28} {gc[:52]}")

    if not GHI_THAT and not GAN_NHAN_LAI:
        print('\nChưa ghi gì. Thêm --ghi-that để ghi thật.')
        cn.close(); return

    if GAN_NHAN_LAI:
        n = 0
        for d, bac, nchao, gc in chon:
            cur.execute(
                """update da_chon_ncc SET ghi_chu = %s
                     WHERE du_an = %s AND item = %s
                       AND nguoi_chon = 'SUY-TU-HOP-DONG'
                       AND ghi_chu NOT LIKE '%%HANG-CHAO%%'""",
                (f"{bac} · {'MOT-HANG-CHAO' if nchao < 2 else 'NHIEU-HANG-CHAO'} · {gc}"
                 f" · Suy từ ContractDetail ngày 27/08/2026.",
                 d['du_an'], d['item']))
            n += cur.rowcount
        cn.commit()
        print(f'\nĐã gắn nhãn lại {n} dòng (chỉ dòng do máy ghi).')
        cn.close(); return

    n = 0
    for d, bac, nchao, gc in chon:
        cur.execute("""insert into da_chon_ncc
              (du_an, item, nguon_tep, dot, so_dong_sheet, cot_don_gia, nguoi_chon, ghi_chu)
              values (%s,%s,%s,%s,%s,%s,%s,%s)
              on conflict (du_an, item) do nothing""",
            (d['du_an'], d['item'], d['nguon_tep'], d['dot'], d['so_dong_sheet'],
             d['cot_don_gia'], 'SUY-TU-HOP-DONG',
             f"{bac} · {'MOT-HANG-CHAO' if nchao < 2 else 'NHIEU-HANG-CHAO'} · {gc}"
             f" · Suy từ ContractDetail ngày 27/08/2026."))
        n += cur.rowcount
    cn.commit()
    print(f'\nĐã ghi {n} lựa chọn vào da_chon_ncc.')
    cn.close()

main()
