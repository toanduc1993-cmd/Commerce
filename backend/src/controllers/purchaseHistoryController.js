/**
 * purchaseHistoryController.js — F3: Lịch sử mua hàng per SKU
 *
 * GET /api/v1/purchase-history?itemCodes=<comma-sep>
 *   → Trả lịch sử ContractDetail gom theo itemCode, kèm phân tích vendor + giá
 *
 * GET /api/v1/purchase-history/summary?itemCode=<single>
 *   → Tóm tắt nhanh cho panel slide-in (1 SKU)
 */

const prisma = require('../lib/prisma');

/**
 * Gom đơn giá THEO TỪNG LOẠI TIỀN rồi mới tính thấp nhất / trung bình / cao nhất.
 *
 * 26/08/2026 — trước đây gộp mọi `unitPriceNoVAT` vào một mảng `allPrices` rồi
 * Math.min/Math.max trên đó. Với hàng nhập khẩu, việc đó đem 0,667 USD/kg so với
 * 15.000 đ/kg và kết luận cái nào rẻ hơn. Con số SAI, không phải con số xấu.
 * Đúng lỗi đã bắt ở màn so sánh báo giá, nay lặp lại ở đây.
 *
 * Trả về: { chinh, theoTien, nhieuLoaiTien } — `chinh` là loại tiền có nhiều giao
 * dịch nhất, để màn hình cũ vẫn có một con số để bày; `theoTien` giữ đủ từng loại.
 */
function giaTheoLoaiTien(rows) {
  const gom = new Map();
  for (const r of rows) {
    const gia = r.unitPriceNoVAT;
    if (!(gia > 0)) continue;
    const loai = (r.currency || 'VND').toUpperCase();
    if (!gom.has(loai)) gom.set(loai, []);
    gom.get(loai).push(gia);
  }
  const theoTien = {};
  for (const [loai, ds] of gom) {
    theoTien[loai] = {
      soGiaoDich: ds.length,
      avgUnitPrice: ds.reduce((a, b) => a + b, 0) / ds.length,
      minUnitPrice: Math.min(...ds),
      maxUnitPrice: Math.max(...ds),
    };
  }
  const xep = [...gom.entries()].sort((a, b) => b[1].length - a[1].length);
  const loaiChinh = xep.length ? xep[0][0] : 'VND';
  return {
    loaiChinh,
    chinh: theoTien[loaiChinh] || { soGiaoDich: 0, avgUnitPrice: 0, minUnitPrice: 0, maxUnitPrice: 0 },
    theoTien,
    nhieuLoaiTien: gom.size > 1,
  };
}

/** Cộng thành tiền theo từng loại — cùng lý do với giaTheoLoaiTien. */
function tongTheoLoaiTien(rows) {
  const gom = {};
  for (const r of rows) {
    const loai = (r.currency || 'VND').toUpperCase();
    gom[loai] = (gom[loai] || 0) + (r.totalNoVAT || 0);
  }
  return gom;
}

/**
 * Lấy lịch sử mua hàng cho 1 hoặc nhiều itemCode.
 * Query: itemCodes=I95-VTC-001,I95-VTC-002  hoặc  itemCode=I95-VTC-001
 * Trả về aggregate per itemCode + toàn bộ transaction list.
 */
async function getPurchaseHistory(req, res, next) {
  try {
    const raw = req.query.itemCodes || req.query.itemCode || '';
    if (!raw) {
      return res.status(400).json({ error: 'itemCodes query param required' });
    }

    const itemCodes = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (itemCodes.length === 0) {
      return res.status(400).json({ error: 'At least one itemCode required' });
    }
    if (itemCodes.length > 50) {
      return res.status(400).json({ error: 'Max 50 itemCodes per request' });
    }

    // Lấy contracts + PR info cho các itemCode này
    const contracts = await prisma.contractDetail.findMany({
      where: {
        prDetail: {
          itemCode: { in: itemCodes },
        },
      },
      include: {
        prDetail: {
          select: {
            itemCode: true,
            itemName: true,
            profile: true,
            grade: true,
            uom: true,
            pr: {
              select: {
                prRef: true,
                project: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { contractDate: 'desc' },
    });

    // Group by itemCode
    const byItemCode = new Map();

    for (const c of contracts) {
      const code = c.prDetail?.itemCode;
      if (!code) continue;

      if (!byItemCode.has(code)) {
        byItemCode.set(code, {
          itemCode: code,
          itemName: c.prDetail?.itemName || '',
          profile: c.prDetail?.profile || '',
          grade: c.prDetail?.grade || '',
          uom: c.prDetail?.uom || '',
          transactions: [],
        });
      }
      byItemCode.get(code).transactions.push({
        id: c.id,
        contractNo: c.contractNo,
        vendorName: c.vendorName,
        vendorCountry: c.vendorCountry,
        contractDate: c.contractDate,
        contractQty: c.contractQty,
        contractWeight: c.contractWeight,
        unitPriceNoVAT: c.unitPriceNoVAT,
        currency: c.currency,
        vatRate: c.vatRate,
        totalNoVAT: c.totalNoVAT,
        totalWithVAT: c.totalWithVAT,
        actualProfile: c.actualProfile,
        actualGrade: c.actualGrade,
        status: c.status,
        dataSource: c.dataSource,
        projectCode: c.prDetail?.pr?.project?.code || c.projectCode,
        projectName: c.prDetail?.pr?.project?.name || '',
        prRef: c.prDetail?.pr?.prRef || '',
        deliveredQty: c.deliveredQty,
        contractType: c.contractType,
      });
    }

    // Compute per-itemCode analytics
    const results = [];
    for (const [code, item] of byItemCode.entries()) {
      const txs = item.transactions;
      const vendorMap = new Map();

      for (const t of txs) {
        const vn = t.vendorName || 'Không rõ';
        if (!vendorMap.has(vn)) {
          vendorMap.set(vn, { vendorName: vn, txCount: 0, totalQty: 0, totalValue: 0, prices: [] });
        }
        const v = vendorMap.get(vn);
        v.txCount += 1;
        v.totalQty += t.contractQty || 0;
        v.totalValue += t.totalNoVAT || 0;
        // Giữ nguyên cả dòng, không chỉ con số: một NCC có thể chào cả VND lẫn USD.
        if (t.unitPriceNoVAT > 0) v.prices.push({ unitPriceNoVAT: t.unitPriceNoVAT, currency: t.currency });
      }

      const vendorSummary = Array.from(vendorMap.values()).map((v) => {
        // Cùng lý do với giaTheoLoaiTien: không gộp giá khác loại tiền vào một phép min/max.
        const g = giaTheoLoaiTien(v.prices);
        return {
          ...v,
          prices: v.prices.map((p) => p.unitPriceNoVAT), // giữ nguyên hình dạng cũ cho nơi gọi
          loaiTien: g.loaiChinh,
          nhieuLoaiTien: g.nhieuLoaiTien,
          giaTheoTien: g.theoTien,
          avgPrice: g.chinh.avgUnitPrice,
          minPrice: g.chinh.minUnitPrice,
          maxPrice: g.chinh.maxUnitPrice,
        };
      });
      vendorSummary.sort((a, b) => b.totalQty - a.totalQty);

      const gia = giaTheoLoaiTien(txs);

      results.push({
        ...item,
        summary: {
          totalTransactions: txs.length,
          totalVendors: vendorMap.size,
          totalQtyBought: txs.reduce((s, t) => s + (t.contractQty || 0), 0),
          totalValueNoVAT: txs.reduce((s, t) => s + (t.totalNoVAT || 0), 0),
          tongTheoTien: tongTheoLoaiTien(txs),
          loaiTien: gia.loaiChinh,
          nhieuLoaiTien: gia.nhieuLoaiTien,
          giaTheoTien: gia.theoTien,
          avgUnitPrice: gia.chinh.avgUnitPrice,
          minUnitPrice: gia.chinh.minUnitPrice,
          maxUnitPrice: gia.chinh.maxUnitPrice,
          latestVendor: txs[0]?.vendorName || null,
          latestPrice: txs[0]?.unitPriceNoVAT || null,
          latestDate: txs[0]?.contractDate || null,
        },
        vendorSummary,
      });
    }

    // itemCodes không có lịch sử nào
    const notFound = itemCodes.filter((c) => !byItemCode.has(c));

    return res.json({
      data: results,
      notFound,
      total: results.length,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/purchase-history/summary?itemCode=<single>
 * Tóm tắt nhanh cho PurchaseHistoryPanel (slide-in).
 * Chỉ lấy 10 giao dịch gần nhất + vendor top 5.
 */
async function getPurchaseHistorySummary(req, res, next) {
  try {
    const { itemCode } = req.query;
    if (!itemCode) {
      return res.status(400).json({ error: 'itemCode query param required' });
    }

    const contracts = await prisma.contractDetail.findMany({
      where: { prDetail: { itemCode } },
      include: {
        prDetail: {
          select: {
            itemCode: true,
            itemName: true,
            uom: true,
            pr: {
              select: {
                prRef: true,
                project: { select: { code: true, name: true } },
              },
            },
          },
        },
      },
      orderBy: { contractDate: 'desc' },
      take: 20,
    });

    if (contracts.length === 0) {
      return res.json({
        itemCode,
        found: false,
        summary: null,
        recentTransactions: [],
        vendorSummary: [],
      });
    }

    const vendorMap = new Map();
    for (const c of contracts) {
      const vn = c.vendorName || 'Không rõ';
      if (!vendorMap.has(vn)) {
        vendorMap.set(vn, { vendorName: vn, txCount: 0, totalQty: 0, latestPrice: 0, latestDate: null });
      }
      const v = vendorMap.get(vn);
      v.txCount += 1;
      v.totalQty += c.contractQty || 0;
      if (!v.latestDate || (c.contractDate && c.contractDate > v.latestDate)) {
        v.latestDate = c.contractDate;
        v.latestPrice = c.unitPriceNoVAT;
      }
    }

    const gia = giaTheoLoaiTien(contracts);

    return res.json({
      itemCode,
      found: true,
      itemName: contracts[0].prDetail?.itemName || '',
      uom: contracts[0].prDetail?.uom || '',
      summary: {
        totalTransactions: contracts.length,
        totalVendors: vendorMap.size,
        loaiTien: gia.loaiChinh,
        nhieuLoaiTien: gia.nhieuLoaiTien,
        giaTheoTien: gia.theoTien,
        avgUnitPrice: gia.chinh.avgUnitPrice,
        minUnitPrice: gia.chinh.minUnitPrice,
        maxUnitPrice: gia.chinh.maxUnitPrice,
        latestVendor: contracts[0]?.vendorName || null,
        latestPrice: contracts[0]?.unitPriceNoVAT || null,
        latestDate: contracts[0]?.contractDate || null,
      },
      recentTransactions: contracts.slice(0, 10).map((c) => ({
        id: c.id,
        vendorName: c.vendorName,
        contractDate: c.contractDate,
        contractQty: c.contractQty,
        unitPriceNoVAT: c.unitPriceNoVAT,
        currency: c.currency,
        totalNoVAT: c.totalNoVAT,
        projectCode: c.prDetail?.pr?.project?.code || c.projectCode,
        prRef: c.prDetail?.pr?.prRef || '',
        status: c.status,
        contractType: c.contractType,
      })),
      vendorSummary: Array.from(vendorMap.values())
        .sort((a, b) => b.totalQty - a.totalQty)
        .slice(0, 5),
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getPurchaseHistory, getPurchaseHistorySummary };
