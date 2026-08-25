/**
 * checkMaController.js — CHECK MÃ: tra một vật tư trên cả 5 nguồn
 *
 * Bốn nguồn cấp mã đang chạy song song, mỗi nguồn một logic:
 *   HUYEN  VLC.P008.001              ngắn, ổn định, có sổ — nhưng mờ nghĩa
 *   KETOAN dùng mã Huyến + BT.xxxxx  tên chuẩn hoá — nhưng khuôn BT lệch hệ
 *   PR     VLC-PL10x2000x12000-SS400 tự mô tả — nhưng dài, không ổn định
 *   SO_DA  như Huyến + căn cứ         có vết kiểm toán — nhưng thủ công
 *
 * Nguồn 5 nối chúng lại bằng VÂN TAY VẬT TƯ suy tất định từ quy cách. Cùng vân tay
 * ⇒ cùng vật tư, nên tra từ mã BẤT KỲ nguồn nào cũng ra đủ các mã còn lại.
 */
const prisma = require('../lib/prisma');

/** GET /api/v1/check-ma?q=... — q là MÃ bất kỳ hoặc mô tả/quy cách */
async function checkMa(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ q, ketQua: [], tong: null });

    // 1) Tra thẳng theo mã ở bất kỳ nguồn nào
    const theoMa = await prisma.$queryRaw`
      SELECT DISTINCT van_tay FROM ma_thong_nhat_nguon
      WHERE upper(ma) = upper(${q}) OR upper(replace(ma,'.','-')) = upper(replace(${q},'.','-'))`;

    // 2) Không thấy thì tra theo mô tả — tên chuẩn hoặc tên ở bất kỳ nguồn nào
    let vts = theoMa.map((r) => r.van_tay);
    let cachTra = vts.length ? 'tra theo mã' : null;
    if (!vts.length) {
      const theoTen = await prisma.$queryRaw`
        SELECT DISTINCT v.van_tay FROM ma_thong_nhat v
        LEFT JOIN ma_thong_nhat_nguon n ON n.van_tay = v.van_tay
        WHERE v.ten_chuan ILIKE ${'%' + q + '%'} OR n.ten ILIKE ${'%' + q + '%'}
           OR v.van_tay ILIKE ${'%' + q + '%'}
        LIMIT 40`;
      vts = theoTen.map((r) => r.van_tay);
      cachTra = vts.length ? 'tra theo mô tả' : null;
    }
    if (!vts.length) return res.json({ q, cachTra: null, ketQua: [], tong: null });

    const vt = await prisma.$queryRaw`
      SELECT van_tay, loai, co, mac, vat_lieu, ten_chuan, ma_he_thong
      FROM ma_thong_nhat WHERE van_tay = ANY(${vts}::text[])`;
    const ng = await prisma.$queryRaw`
      SELECT van_tay, nguon, ma, ten, ghi_chu
      FROM ma_thong_nhat_nguon WHERE van_tay = ANY(${vts}::text[]) ORDER BY nguon, ma`;

    const theo = new Map(vt.map((v) => [v.van_tay, { ...v, nguon: [] }]));
    for (const r of ng) theo.get(r.van_tay)?.nguon.push(r);

    const ketQua = [...theo.values()].map((v) => {
      const soMa = new Set(v.nguon.map((n) => n.ma)).size;
      const soNguon = new Set(v.nguon.map((n) => n.nguon)).size;
      // Cảnh báo CHỈ khi trùng THẬT: nhiều mã cùng một hệ (khuôn dấu chấm
      // PREFIX.CỤM.SỐ). Mã kỹ thuật PR là HỆ KHÁC, không phải cấp trùng —
      // kêu ở đó là báo động giả.
      const maChua = new Set(v.nguon.filter((n) => /^[A-Z]+\.[A-Z0-9]+\./i.test(n.ma))
                                    .map((n) => n.ma));
      const canhBao = maChua.size > 1
        ? `Vật tư này đang mang ${maChua.size} mã trong cùng một hệ: ${[...maChua].join(', ')}`
        : null;
      return {
        vanTay: v.van_tay, loai: v.loai, co: v.co, mac: v.mac, vatLieu: v.vat_lieu,
        tenChuan: v.ten_chuan, maHeThong: v.ma_he_thong,
        soMa, soNguon, canhBao,
        nguon: v.nguon.map((n) => ({ nguon: n.nguon, ma: n.ma, ten: n.ten, ghiChu: n.ghi_chu })),
      };
    }).sort((a, b) => b.soMa - a.soMa || b.soNguon - a.soNguon);

    res.json({ q, cachTra, ketQua });
  } catch (err) { next(err); }
}

/** GET /api/v1/check-ma/tong-quan — bức tranh toàn cảnh 5 nguồn */
async function tongQuan(req, res, next) {
  try {
    const [t] = await prisma.$queryRaw`
      SELECT (SELECT count(*)::int FROM ma_thong_nhat)                                AS vat_tu,
             (SELECT count(*)::int FROM ma_thong_nhat_nguon)                          AS ma,
             (SELECT count(*)::int FROM (SELECT van_tay FROM ma_thong_nhat_nguon
                GROUP BY 1 HAVING count(DISTINCT nguon)>1) x)                         AS noi_nhieu_nguon,
             (SELECT count(*)::int FROM (SELECT van_tay FROM ma_thong_nhat_nguon
                GROUP BY 1 HAVING count(DISTINCT ma)>1) y)                            AS trung_ma,
             (SELECT count(*)::int FROM "MatCode")                                    AS tong_matcode,
             (SELECT count(*)::int FROM "MatCode" WHERE name='(chưa có tên)')          AS khong_ten`;
    const theoNguon = await prisma.$queryRaw`
      SELECT nguon, count(*)::int AS so_ma, count(DISTINCT van_tay)::int AS so_vat_tu
      FROM ma_thong_nhat_nguon GROUP BY nguon ORDER BY count(*) DESC`;
    const trung = await prisma.$queryRaw`
      SELECT n.van_tay, v.ten_chuan, count(DISTINCT n.ma)::int AS so_ma,
             string_agg(DISTINCT n.nguon || ':' || n.ma, '  ' ORDER BY n.nguon || ':' || n.ma) AS cac_ma
      FROM ma_thong_nhat_nguon n JOIN ma_thong_nhat v ON v.van_tay = n.van_tay
      GROUP BY n.van_tay, v.ten_chuan HAVING count(DISTINCT n.ma) > 1
      ORDER BY count(DISTINCT n.ma) DESC LIMIT 50`;
    res.json({ tong: t, theoNguon, trung });
  } catch (err) { next(err); }
}

/**
 * GET /api/v1/check-ma/chua-phu?loai=KHONG-TEN|CHUA-DOC-DUOC&tienTo=&q=&trang=1
 *
 * Danh mục mã CHƯA lên được bảng tra chéo 5 nguồn. Anh Hưng: "cho hiện danh mục
 * mã không có tên ở phần check mã đi, anh muốn xem chi tiết".
 *
 * Hai loại, hai nguyên nhân khác hẳn nhau — phải tách, gộp lại là mất thông tin:
 *   KHONG-TEN       sổ không có tên → không tính được vân tay. Chỉ chữa được
 *                   bằng cách tìm tên ở nguồn khác (đã lấy 5.323 tên từ sổ nhập
 *                   kho kế toán 25/08, còn lại là mã chưa từng có phiếu nhập).
 *   CHUA-DOC-DUOC   CÓ tên nhưng thư viện vân tay chưa biết loại vật tư đó —
 *                   chữa được bằng cách thêm luật, đang làm.
 */
async function chuaPhu(req, res, next) {
  try {
    const loai = String(req.query.loai || 'KHONG-TEN');
    const tienTo = String(req.query.tienTo || '');
    const q = String(req.query.q || '').trim();
    const trang = Math.max(1, parseInt(req.query.trang, 10) || 1);
    const moiTrang = 100;
    const bo = (trang - 1) * moiTrang;

    const khongTen = loai === 'KHONG-TEN';
    const dsTienTo = tienTo || null;
    const tuKhoa = q ? `%${q}%` : null;

    const dong = await prisma.$queryRaw`
      SELECT m."matCode", m.name, m.prefix, m."inKho", m."onHandQty", m.source,
             mm."maMoi",
             (SELECT count(*)::int FROM da_phieu_nhap_ke_toan k
               WHERE k.mat_code = m."matCode")                       AS so_phieu_nhap
        FROM "MatCode" m
        LEFT JOIN "MatCodeMap" mm ON mm."maCu" = m."matCode"
       WHERE (CASE WHEN ${khongTen}
                   THEN (m.name IS NULL OR m.name = '' OR m.name = '(chưa có tên)')
                   ELSE (m.name IS NOT NULL AND m.name <> '' AND m.name <> '(chưa có tên)'
                         AND NOT EXISTS (SELECT 1 FROM ma_thong_nhat_nguon n
                                          WHERE n.ma = m."matCode")) END)
         AND (${dsTienTo}::text IS NULL OR m.prefix = ${dsTienTo})
         AND (${tuKhoa}::text IS NULL OR m."matCode" ILIKE ${tuKhoa}
              OR coalesce(m.name,'') ILIKE ${tuKhoa})
       ORDER BY m."matCode"
       LIMIT ${moiTrang} OFFSET ${bo}`;

    const [dem] = await prisma.$queryRaw`
      SELECT count(*)::int AS tong FROM "MatCode" m
       WHERE (CASE WHEN ${khongTen}
                   THEN (m.name IS NULL OR m.name = '' OR m.name = '(chưa có tên)')
                   ELSE (m.name IS NOT NULL AND m.name <> '' AND m.name <> '(chưa có tên)'
                         AND NOT EXISTS (SELECT 1 FROM ma_thong_nhat_nguon n
                                          WHERE n.ma = m."matCode")) END)
         AND (${dsTienTo}::text IS NULL OR m.prefix = ${dsTienTo})
         AND (${tuKhoa}::text IS NULL OR m."matCode" ILIKE ${tuKhoa}
              OR coalesce(m.name,'') ILIKE ${tuKhoa})`;

    const theoTienTo = await prisma.$queryRaw`
      SELECT m.prefix, count(*)::int AS so_ma FROM "MatCode" m
       WHERE (CASE WHEN ${khongTen}
                   THEN (m.name IS NULL OR m.name = '' OR m.name = '(chưa có tên)')
                   ELSE (m.name IS NOT NULL AND m.name <> '' AND m.name <> '(chưa có tên)'
                         AND NOT EXISTS (SELECT 1 FROM ma_thong_nhat_nguon n
                                          WHERE n.ma = m."matCode")) END)
       GROUP BY m.prefix ORDER BY count(*) DESC`;

    res.json({ loai, trang, moiTrang, tong: dem?.tong ?? 0, theoTienTo, dong });
  } catch (err) { next(err); }
}

/**
 * GET /api/v1/check-ma/ngoai-le-ten
 *
 * Sổ ngoại lệ MÃ KHÔNG CÓ TÊN. Đây là chỗ ghi nhận những mã đã vét hết nguồn mà
 * vẫn không tra ra tên — anh Hưng yêu cầu: tìm được thì điền, không tìm được thì
 * phải thành NGOẠI LỆ có lý do, không để lửng lơ.
 *
 * do_chac:
 *   SUY-CHAC       suy từ anh em cùng cụm, cụm đã kiểm là "đuôi mã = cỡ"
 *   SUY-THIEU-CO   chỉ suy được họ vật tư; cỡ phải điền tay
 *   TRANH-CHAP     vét ra nhiều tên khác nhau, không tên nào áp đảo
 *   KHONG-NGUON    không nguồn nào trong vault có tên cho mã này
 */
async function ngoaiLeTen(req, res, next) {
  try {
    const doChac = String(req.query.doChac || '');
    const tienTo = String(req.query.tienTo || '');
    const q = String(req.query.q || '').trim();
    const trang = Math.max(1, parseInt(req.query.trang, 10) || 1);
    const moiTrang = 100;
    const bo = (trang - 1) * moiTrang;

    const dsDoChac = doChac || null;
    const dsTienTo = tienTo || null;
    const tuKhoa = q ? `%${q}%` : null;

    const dong = await prisma.$queryRaw`
      SELECT n.ma, n.cum, n.ten_suy_ra, n.do_chac, n.ly_do, n.so_anh_em,
             n.nguon_da_vet, n.trang_thai, n.nguoi_duyet, n.duyet_luc,
             split_part(n.ma, '.', 1) AS tien_to, mm."maMoi"
        FROM ngoai_le_ma_khong_ten n
        LEFT JOIN "MatCodeMap" mm ON mm."maCu" = n.ma
       WHERE (${dsDoChac}::text IS NULL OR n.do_chac = ${dsDoChac})
         AND (${dsTienTo}::text IS NULL OR split_part(n.ma, '.', 1) = ${dsTienTo})
         AND (${tuKhoa}::text IS NULL OR n.ma ILIKE ${tuKhoa}
              OR coalesce(n.ten_suy_ra,'') ILIKE ${tuKhoa})
       ORDER BY n.do_chac, n.ma
       LIMIT ${moiTrang} OFFSET ${bo}`;

    const [dem] = await prisma.$queryRaw`
      SELECT count(*)::int AS tong FROM ngoai_le_ma_khong_ten n
       WHERE (${dsDoChac}::text IS NULL OR n.do_chac = ${dsDoChac})
         AND (${dsTienTo}::text IS NULL OR split_part(n.ma, '.', 1) = ${dsTienTo})
         AND (${tuKhoa}::text IS NULL OR n.ma ILIKE ${tuKhoa}
              OR coalesce(n.ten_suy_ra,'') ILIKE ${tuKhoa})`;

    const theoDoChac = await prisma.$queryRaw`
      SELECT do_chac, count(*)::int AS so_ma FROM ngoai_le_ma_khong_ten
       GROUP BY do_chac ORDER BY count(*) DESC`;

    const theoTienTo = await prisma.$queryRaw`
      SELECT split_part(ma, '.', 1) AS prefix, count(*)::int AS so_ma
        FROM ngoai_le_ma_khong_ten
       WHERE (${dsDoChac}::text IS NULL OR do_chac = ${dsDoChac})
       GROUP BY 1 ORDER BY count(*) DESC`;

    res.json({ doChac, trang, moiTrang, tong: dem?.tong ?? 0,
               theoDoChac, theoTienTo, dong });
  } catch (err) { next(err); }
}

module.exports = { checkMa, tongQuan, chuaPhu, ngoaiLeTen };
