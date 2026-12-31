import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import { publishRealtimeEvent } from '../services/realtimeEventBus.js';
import { biAnalyticsRepository } from './biAnalyticsRepository.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function nextTenderSequence(): number {
  const db = openDatabase();
  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('tender_code', 1)
     ON CONFLICT(counter_key) DO UPDATE SET current_value = current_value + 1`,
  ).run();
  const row = db
    .prepare(`SELECT current_value FROM sequence_counters WHERE counter_key = 'tender_code'`)
    .get() as unknown as { current_value: number };
  return row.current_value;
}

export interface TenderItemSpec {
  itemName: string;
  categoryId?: string | null;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  estimatedQty: number;
  ceilingPriceVnd: number;
}

export interface BidItemLine {
  itemName: string;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  estimatedQty: number;
  unitPriceVnd: number;
  lineTotalVnd: number;
}

export interface TenderBidDto {
  id: string;
  tenderId: string;
  supplierId: string;
  supplierName: string;
  bidItems: BidItemLine[];
  totalBidVnd: number;
  slaScore: number;
  priceScore: number;
  compositeScore: number;
  certificationsSnapshot: string[];
  notes: string | null;
  status: 'SUBMITTED' | 'SHORTLISTED' | 'AWARDED' | 'REJECTED';
  submittedByName: string;
  createdAt: string;
  isOwnBid?: boolean;
}

export interface ProcurementTenderDto {
  id: string;
  tenderCode: string;
  schoolId: string;
  schoolName: string;
  title: string;
  periodLabel: string;
  deadlineDate: string;
  items: TenderItemSpec[];
  priceWeight: number;
  slaWeight: number;
  status: 'OPEN' | 'CLOSED' | 'AWARDED';
  awardedBidId: string | null;
  awardedSupplierId: string | null;
  awardedSupplierName: string | null;
  createdByName: string;
  createdAt: string;
  bids: TenderBidDto[];
  bidCount: number;
}

interface RawTenderRow {
  id: string;
  tender_code: string;
  school_id: string;
  school_name: string;
  title: string;
  period_label: string;
  deadline_date: string;
  items_json: string;
  price_weight: number;
  sla_weight: number;
  status: 'OPEN' | 'CLOSED' | 'AWARDED';
  awarded_bid_id: string | null;
  awarded_supplier_id: string | null;
  awarded_supplier_name: string | null;
  created_by_name: string;
  created_at: string;
}

interface RawBidRow {
  id: string;
  tender_id: string;
  supplier_id: string;
  supplier_name: string;
  bid_items_json: string;
  total_bid_vnd: number;
  sla_score: number;
  price_score: number;
  composite_score: number;
  certifications_snapshot_json: string;
  notes: string | null;
  status: 'SUBMITTED' | 'SHORTLISTED' | 'AWARDED' | 'REJECTED';
  submitted_by_name: string;
  created_at: string;
}

function recomputeScoresForTender(tenderId: string): void {
  const db = openDatabase();
  const tender = db
    .prepare(`SELECT price_weight, sla_weight FROM procurement_tenders WHERE id = ?`)
    .get(tenderId) as unknown as { price_weight: number; sla_weight: number } | undefined;
  if (!tender) return;

  const bids = db
    .prepare(`SELECT id, total_bid_vnd, sla_score FROM tender_bids WHERE tender_id = ?`)
    .all(tenderId) as unknown as Array<{
    id: string;
    total_bid_vnd: number;
    sla_score: number;
  }>;
  if (bids.length === 0) return;

  const minTotal = Math.min(...bids.map((b) => Math.max(1, b.total_bid_vnd)));
  const totalWeight = Math.max(1, tender.price_weight + tender.sla_weight);

  for (const b of bids) {
    const safeBid = Math.max(1, b.total_bid_vnd);
    const priceScore = Math.round((minTotal / safeBid) * 1000) / 10;
    const compositeScore =
      Math.round(
        ((priceScore * tender.price_weight + b.sla_score * tender.sla_weight) / totalWeight) *
          10,
      ) / 10;
    db.prepare(
      `UPDATE tender_bids SET price_score = ?, composite_score = ? WHERE id = ?`,
    ).run(priceScore, compositeScore, b.id);
  }
}

export const procurementTenderRepository = {
  listTenders(filters?: {
    schoolId?: string;
    status?: string;
    supplierId?: string | null;
    actorRole?: string;
  }): ProcurementTenderDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('pt.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.status && filters.status !== 'ALL') {
      conds.push('pt.status = ?');
      vals.push(filters.status);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT pt.id, pt.tender_code, pt.school_id, sch.name AS school_name,
                pt.title, pt.period_label, pt.deadline_date, pt.items_json,
                pt.price_weight, pt.sla_weight, pt.status,
                pt.awarded_bid_id, pt.awarded_supplier_id, sup.name AS awarded_supplier_name,
                pt.created_by_name, pt.created_at
         FROM procurement_tenders pt
         JOIN schools sch ON sch.id = pt.school_id
         LEFT JOIN suppliers sup ON sup.id = pt.awarded_supplier_id
         ${whereSql}
         ORDER BY pt.created_at DESC`,
      )
      .all(...vals) as unknown as RawTenderRow[];

    const isSupplier = filters?.actorRole === 'SUPPLIER';
    const ownSupId = filters?.supplierId ?? null;

    return rows.map((r) => {
      const bidRows = db
        .prepare(
          `SELECT tb.id, tb.tender_id, tb.supplier_id, sup.name AS supplier_name,
                  tb.bid_items_json, tb.total_bid_vnd, tb.sla_score, tb.price_score,
                  tb.composite_score, tb.certifications_snapshot_json, tb.notes,
                  tb.status, tb.submitted_by_name, tb.created_at
           FROM tender_bids tb
           JOIN suppliers sup ON sup.id = tb.supplier_id
           WHERE tb.tender_id = ?
           ORDER BY tb.composite_score DESC`,
        )
        .all(r.id) as unknown as RawBidRow[];

      // Sealed-bid privacy: while OPEN, suppliers only see their own bid amounts
      const visibleBids = bidRows
        .filter((b) => !(isSupplier && r.status === 'OPEN' && b.supplier_id !== ownSupId))
        .map((b) => ({
          id: b.id,
          tenderId: b.tender_id,
          supplierId: b.supplier_id,
          supplierName: b.supplier_name,
          bidItems: safeParseJson<BidItemLine[]>(b.bid_items_json, []),
          totalBidVnd: b.total_bid_vnd,
          slaScore: b.sla_score,
          priceScore: b.price_score,
          compositeScore: b.composite_score,
          certificationsSnapshot: safeParseJson<string[]>(
            b.certifications_snapshot_json,
            [],
          ),
          notes: b.notes,
          status: b.status,
          submittedByName: b.submitted_by_name,
          createdAt: b.created_at,
          isOwnBid: Boolean(ownSupId && b.supplier_id === ownSupId),
        }));

      return {
        id: r.id,
        tenderCode: r.tender_code,
        schoolId: r.school_id,
        schoolName: r.school_name,
        title: r.title,
        periodLabel: r.period_label,
        deadlineDate: r.deadline_date,
        items: safeParseJson<TenderItemSpec[]>(r.items_json, []),
        priceWeight: r.price_weight,
        slaWeight: r.sla_weight,
        status: r.status,
        awardedBidId: r.awarded_bid_id,
        awardedSupplierId: r.awarded_supplier_id,
        awardedSupplierName: r.awarded_supplier_name,
        createdByName: r.created_by_name,
        createdAt: r.created_at,
        bids: visibleBids,
        bidCount: bidRows.length,
      };
    });
  },

  getTenderById(id: string): ProcurementTenderDto | null {
    return this.listTenders().find((t) => t.id === id) ?? null;
  },

  createTender(input: {
    schoolId: string;
    title: string;
    periodLabel: string;
    deadlineDate: string;
    items: TenderItemSpec[];
    priceWeight: number;
    slaWeight: number;
    createdByName: string;
  }): ProcurementTenderDto {
    const db = openDatabase();
    const id = uid('tnd');
    const year = new Date().getFullYear();
    const code = `CG-${year}-${String(nextTenderSequence()).padStart(4, '0')}`;
    const pW = Math.max(0, Math.min(100, Math.round(input.priceWeight)));
    const sW = 100 - pW;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO procurement_tenders (
        id, tender_code, school_id, title, period_label, deadline_date,
        items_json, price_weight, sla_weight, status, created_by_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)`,
    ).run(
      id,
      code,
      input.schoolId,
      input.title.trim(),
      input.periodLabel.trim(),
      input.deadlineDate.slice(0, 10),
      JSON.stringify(input.items),
      pW,
      sW,
      input.createdByName,
      nowIso,
    );

    publishRealtimeEvent({
      type: 'TENDER_UPDATED',
      severity: 'INFO',
      title: `Mở gói chào giá ${code}`,
      message: `${input.title.trim()} (${input.periodLabel.trim()}) đã mở nhận báo giá.`,
      schoolId: input.schoolId,
    });

    const created = this.getTenderById(id);
    if (!created) throw new Error('Không thể đọc hồ sơ mời chào giá vừa tạo.');
    return created;
  },

  submitBid(
    tenderId: string,
    input: {
      supplierId: string;
      prices: Array<{ itemName: string; unitPriceVnd: number }>;
      notes?: string | null;
      submittedByName: string;
    },
  ): ProcurementTenderDto {
    const db = openDatabase();
    const tender = this.getTenderById(tenderId);
    if (!tender) throw new Error('Không tìm thấy gói mời chào giá.');
    if (tender.status !== 'OPEN') {
      throw new Error('Gói chào giá đã đóng hoặc đã trao thầu, không thể gửi báo giá.');
    }

    const supRow = db
      .prepare(`SELECT certifications_json FROM suppliers WHERE id = ?`)
      .get(input.supplierId) as unknown as { certifications_json: string } | undefined;
    if (!supRow) throw new Error('Không tìm thấy thông tin nhà cung cấp.');

    const scorecard = biAnalyticsRepository.getSupplierScorecard({ schoolId: 'ALL' });
    const supScore = scorecard.find((s) => s.supplierId === input.supplierId);
    const slaScore = supScore?.slaScore ?? 80;

    const bidItems: BidItemLine[] = tender.items.map((item) => {
      const submitted = input.prices.find(
        (p) => p.itemName.trim().toLowerCase() === item.itemName.trim().toLowerCase(),
      );
      const unitPriceVnd = Math.max(
        1,
        Math.round(submitted?.unitPriceVnd ?? item.ceilingPriceVnd),
      );
      return {
        itemName: item.itemName,
        unit: item.unit,
        estimatedQty: item.estimatedQty,
        unitPriceVnd,
        lineTotalVnd: Math.round(unitPriceVnd * item.estimatedQty),
      };
    });

    const totalBidVnd = bidItems.reduce((s, line) => s + line.lineTotalVnd, 0);
    const id = uid('bid');
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO tender_bids (
        id, tender_id, supplier_id, bid_items_json, total_bid_vnd, sla_score,
        price_score, composite_score, certifications_snapshot_json, notes, status,
        submitted_by_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, 'SUBMITTED', ?, ?)
      ON CONFLICT(tender_id, supplier_id) DO UPDATE SET
        bid_items_json = excluded.bid_items_json,
        total_bid_vnd = excluded.total_bid_vnd,
        sla_score = excluded.sla_score,
        certifications_snapshot_json = excluded.certifications_snapshot_json,
        notes = excluded.notes,
        submitted_by_name = excluded.submitted_by_name,
        created_at = excluded.created_at`,
    ).run(
      id,
      tenderId,
      input.supplierId,
      JSON.stringify(bidItems),
      totalBidVnd,
      slaScore,
      supRow.certifications_json,
      input.notes?.trim() || null,
      input.submittedByName,
      nowIso,
    );

    recomputeScoresForTender(tenderId);

    publishRealtimeEvent({
      type: 'TENDER_UPDATED',
      severity: 'INFO',
      title: `Báo giá mới cho ${tender.tenderCode}`,
      message: `Một nhà cung cấp vừa gửi/cập nhật báo giá (${totalBidVnd.toLocaleString('vi-VN')} ₫).`,
      schoolId: tender.schoolId,
      supplierId: input.supplierId,
    });

    return this.getTenderById(tenderId)!;
  },

  awardTender(
    tenderId: string,
    bidId: string,
  ): { tender: ProcurementTenderDto; createdContractsCount: number } {
    const db = openDatabase();
    const tender = this.getTenderById(tenderId);
    if (!tender) throw new Error('Không tìm thấy gói mời chào giá.');
    if (tender.status === 'AWARDED') {
      throw new Error('Gói chào giá này đã được trao thầu trước đó.');
    }

    const winningBid = tender.bids.find((b) => b.id === bidId);
    if (!winningBid) throw new Error('Không tìm thấy hồ sơ dự thầu đã chọn.');

    const today = new Date();
    const effectiveFrom = today.toISOString().slice(0, 10);
    const effectiveTo = new Date(today.getTime() + 180 * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const nowIso = today.toISOString();
    let createdContractsCount = 0;

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE tender_bids SET status = 'REJECTED' WHERE tender_id = ? AND id != ?`,
      ).run(tenderId, bidId);
      db.prepare(`UPDATE tender_bids SET status = 'AWARDED' WHERE id = ?`).run(bidId);
      db.prepare(
        `UPDATE procurement_tenders
         SET status = 'AWARDED', awarded_bid_id = ?, awarded_supplier_id = ?
         WHERE id = ?`,
      ).run(bidId, winningBid.supplierId, tenderId);

      for (const line of winningBid.bidItems) {
        const spec = tender.items.find(
          (i) => i.itemName.trim().toLowerCase() === line.itemName.trim().toLowerCase(),
        );
        db.prepare(
          `INSERT INTO supplier_price_contracts (
            id, supplier_id, school_id, category_id, item_name, unit,
            contract_price_vnd, effective_from, effective_to, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
        ).run(
          uid('spc'),
          winningBid.supplierId,
          tender.schoolId,
          spec?.categoryId ?? null,
          line.itemName,
          line.unit,
          line.unitPriceVnd,
          effectiveFrom,
          effectiveTo,
          nowIso,
        );
        createdContractsCount += 1;
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    publishRealtimeEvent({
      type: 'TENDER_UPDATED',
      severity: 'INFO',
      title: `Đã trao thầu ${tender.tenderCode}`,
      message: `${winningBid.supplierName} trúng thầu (Điểm tổng hợp ${winningBid.compositeScore}). Đã tự động đồng bộ ${createdContractsCount} mục bảng giá hợp đồng.`,
      schoolId: tender.schoolId,
      supplierId: winningBid.supplierId,
    });

    return {
      tender: this.getTenderById(tenderId)!,
      createdContractsCount,
    };
  },

  closeTender(tenderId: string): ProcurementTenderDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE procurement_tenders SET status = 'CLOSED' WHERE id = ? AND status = 'OPEN'`,
      )
      .run(tenderId);
    if (Number(res.changes) === 0) return this.getTenderById(tenderId);
    return this.getTenderById(tenderId);
  },
};
