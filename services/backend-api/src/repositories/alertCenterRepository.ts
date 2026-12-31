import { openDatabase } from '../db/connection.js';
import type { AuthenticatedUserDto } from './foodSupplyRepository.js';

export interface ProactiveAlertDto {
  key: string;
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  category:
    | 'RECALL'
    | 'TEMP'
    | 'EXPIRY'
    | 'SAMPLE'
    | 'ORDER'
    | 'MENU'
    | 'FEEDBACK'
    | 'CERT'
    | 'COMPLIANCE'
    | 'AUDIT'
    | 'RESET_REQUEST';
  title: string;
  detail: string;
  targetSection: string;
  entityCode?: string;
  createdAt: string;
  isRead: boolean;
}

export const alertCenterRepository = {
  getProactiveAlertsForUser(actor: AuthenticatedUserDto): ProactiveAlertDto[] {
    const db = openDatabase();
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.slice(0, 10);
    const alerts: Omit<ProactiveAlertDto, 'isRead'>[] = [];

    const hasRole = (...codes: string[]) => codes.includes(actor.role);
    const schoolFilter = actor.schoolId;
    const supplierFilter = actor.supplierId;

    // 1. Active Emergency Recalls
    if (!hasRole('DELIVERY_STAFF')) {
      const recallRows = db
        .prepare(
          `SELECT br.id, br.recall_code, br.batch_code, fb.food_name, br.reason, br.created_at
           FROM batch_recalls br
           JOIN food_batches fb ON fb.id = br.batch_id
           WHERE br.status = 'ACTIVE' ${schoolFilter ? 'AND fb.school_id = ?' : ''}
           ORDER BY br.created_at DESC LIMIT 10`,
        )
        .all(...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        recall_code: string;
        batch_code: string;
        food_name: string;
        reason: string;
        created_at: string;
      }>;

      for (const r of recallRows) {
        alerts.push({
          key: `recall:${r.id}`,
          severity: 'HIGH',
          category: 'RECALL',
          title: `Thu hồi khẩn cấp ${r.batch_code}`,
          detail: `${r.food_name} — ${r.reason}`,
          targetSection: hasRole('PARENT')
            ? 'parent-portal'
            : hasRole('INSPECTOR')
              ? 'inspector-audit'
              : hasRole('SYSTEM_ADMIN')
                ? 'dashboard'
                : 'batches',
          entityCode: r.recall_code,
          createdAt: r.created_at,
        });
      }
    }

    // 2. Anomaly / AI warning batches for Regulator, Inspector, School Admin, Kitchen
    if (hasRole('REGULATOR', 'INSPECTOR', 'SCHOOL_ADMIN', 'KITCHEN_STAFF')) {
      const batchAlertRows = db
        .prepare(
          `SELECT fb.id, fb.batch_code, fb.food_name, fb.status, fb.received_date
           FROM food_batches fb
           LEFT JOIN ai_verifications av ON av.batch_id = fb.id
           WHERE (fb.status IN ('ANOMALY', 'REVIEW_NEEDED') OR av.ai_status IN ('WARNING', 'REJECTED'))
             ${schoolFilter ? 'AND fb.school_id = ?' : ''}
           ORDER BY fb.received_date DESC LIMIT 8`,
        )
        .all(...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        batch_code: string;
        food_name: string;
        status: string;
        received_date: string;
      }>;
      for (const b of batchAlertRows) {
        alerts.push({
          key: `batch-alert:${b.id}`,
          severity: b.status === 'ANOMALY' ? 'HIGH' : 'MEDIUM',
          category: 'TEMP',
          title: `Lô cần rà soát: ${b.batch_code}`,
          detail: b.food_name,
          targetSection: hasRole('INSPECTOR') ? 'inspector-audit' : 'batches',
          entityCode: b.batch_code,
          createdAt: b.received_date,
        });
      }
    }

    // 3. Warehouse temperature warnings
    if (hasRole('REGULATOR', 'INSPECTOR', 'SCHOOL_ADMIN', 'KITCHEN_STAFF')) {
      const whRows = db
        .prepare(
          `SELECT id, code, name, current_temp_c, last_checked_at
           FROM warehouses
           WHERE status = 'WARNING' ${schoolFilter ? 'AND school_id = ?' : ''}
           ORDER BY last_checked_at DESC LIMIT 6`,
        )
        .all(...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        code: string;
        name: string;
        current_temp_c: number | null;
        last_checked_at: string;
      }>;
      for (const w of whRows) {
        alerts.push({
          key: `wh-warn:${w.id}:${w.last_checked_at.slice(0, 10)}`,
          severity: 'HIGH',
          category: 'TEMP',
          title: `Cảnh báo nhiệt độ ${w.code}`,
          detail: `${w.name} đang ở ${w.current_temp_c ?? '—'}°C.`,
          targetSection: 'inventory',
          entityCode: w.code,
          createdAt: w.last_checked_at,
        });
      }
    }

    // 4. FEFO stock expiring within 48 hours
    if (hasRole('KITCHEN_STAFF', 'SCHOOL_ADMIN', 'REGULATOR')) {
      const soonIso = new Date(Date.now() + 48 * 3600_000).toISOString();
      const stockRows = db
        .prepare(
          `SELECT id, batch_code, food_name, remaining_quantity, unit, expiry_date
           FROM food_batches
           WHERE remaining_quantity > 0 AND status = 'VALID' AND expiry_date <= ?
             ${schoolFilter ? 'AND school_id = ?' : ''}
           ORDER BY expiry_date ASC LIMIT 6`,
        )
        .all(soonIso, ...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        batch_code: string;
        food_name: string;
        remaining_quantity: number;
        unit: string;
        expiry_date: string;
      }>;
      for (const s of stockRows) {
        alerts.push({
          key: `fefo:${s.id}:${s.expiry_date.slice(0, 10)}`,
          severity: 'MEDIUM',
          category: 'EXPIRY',
          title: `Tồn kho sắp hết hạn: ${s.batch_code}`,
          detail: `${s.food_name} (còn ${s.remaining_quantity} ${s.unit}, HSD ${s.expiry_date.slice(0, 10)}).`,
          targetSection: 'inventory',
          entityCode: s.batch_code,
          createdAt: s.expiry_date,
        });
      }
    }

    // 5. Sealed 24h food samples past disposal deadline
    if (hasRole('KITCHEN_STAFF', 'SCHOOL_ADMIN')) {
      const sampleRows = db
        .prepare(
          `SELECT id, seal_code, dish_name, destroy_due_at
           FROM food_samples
           WHERE status = 'SEALED' AND destroy_due_at <= ?
             ${schoolFilter ? 'AND school_id = ?' : ''}
           ORDER BY destroy_due_at ASC LIMIT 6`,
        )
        .all(nowIso, ...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        seal_code: string;
        dish_name: string;
        destroy_due_at: string;
      }>;
      for (const smp of sampleRows) {
        alerts.push({
          key: `sample-due:${smp.id}`,
          severity: 'INFO',
          category: 'SAMPLE',
          title: `Mẫu lưu ${smp.seal_code} đã đủ 24 giờ`,
          detail: `${smp.dish_name} — có thể xác nhận hủy mẫu nếu không có sự cố.`,
          targetSection: hasRole('KITCHEN_STAFF') ? 'kitchen-ops' : 'school-overview',
          entityCode: smp.seal_code,
          createdAt: smp.destroy_due_at,
        });
      }
    }

    // 6. Pending / Approved Orders
    if (hasRole('SCHOOL_ADMIN', 'REGULATOR')) {
      const pendingOrders = db
        .prepare(
          `SELECT id, order_code, total_amount_vnd, created_at
           FROM purchase_orders
           WHERE status = 'PENDING' ${schoolFilter ? 'AND school_id = ?' : ''}
           ORDER BY created_at DESC LIMIT 6`,
        )
        .all(...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        order_code: string;
        total_amount_vnd: number;
        created_at: string;
      }>;
      for (const o of pendingOrders) {
        alerts.push({
          key: `order-pending:${o.id}`,
          severity: 'MEDIUM',
          category: 'ORDER',
          title: `Đơn chờ duyệt: ${o.order_code}`,
          detail: `Giá trị ${new Intl.NumberFormat('vi-VN').format(o.total_amount_vnd)} ₫.`,
          targetSection: hasRole('SCHOOL_ADMIN') ? 'school-overview' : 'orders',
          entityCode: o.order_code,
          createdAt: o.created_at,
        });
      }
    }

    if (hasRole('SUPPLIER') && supplierFilter) {
      const approvedOrders = db
        .prepare(
          `SELECT id, order_code, delivery_date
           FROM purchase_orders
           WHERE status = 'APPROVED' AND supplier_id = ?
           ORDER BY delivery_date ASC LIMIT 6`,
        )
        .all(supplierFilter) as unknown as Array<{
        id: string;
        order_code: string;
        delivery_date: string;
      }>;
      for (const o of approvedOrders) {
        alerts.push({
          key: `order-approved:${o.id}`,
          severity: 'INFO',
          category: 'ORDER',
          title: `Đơn mới đã duyệt: ${o.order_code}`,
          detail: `Cần xuất kho giao trước ${o.delivery_date.slice(0, 10)}.`,
          targetSection: 'supplier-portal',
          entityCode: o.order_code,
          createdAt: o.delivery_date,
        });
      }
    }

    // 7. Unanswered parent feedbacks
    if (hasRole('SCHOOL_ADMIN', 'KITCHEN_STAFF')) {
      const fbRows = db
        .prepare(
          `SELECT pf.id, pf.parent_name, pf.rating, pf.created_at
           FROM parent_feedbacks pf
           JOIN daily_menus dm ON dm.id = pf.menu_id
           WHERE (pf.reply_text IS NULL OR TRIM(pf.reply_text) = '')
             ${schoolFilter ? 'AND dm.school_id = ?' : ''}
           ORDER BY pf.created_at DESC LIMIT 5`,
        )
        .all(...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        parent_name: string;
        rating: number;
        created_at: string;
      }>;
      for (const f of fbRows) {
        alerts.push({
          key: `fb-open:${f.id}`,
          severity: 'INFO',
          category: 'FEEDBACK',
          title: `Góp ý phụ huynh chưa trả lời`,
          detail: `${f.parent_name} (${f.rating}/5 sao).`,
          targetSection: hasRole('SCHOOL_ADMIN') ? 'school-overview' : 'kitchen-ops',
          createdAt: f.created_at,
        });
      }
    }

    // 8. Compliance docs expiring within 30 days
    if (hasRole('SCHOOL_ADMIN', 'REGULATOR', 'INSPECTOR', 'SYSTEM_ADMIN')) {
      const plus30 = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
      const docRows = db
        .prepare(
          `SELECT id, title, doc_number, expiry_date
           FROM compliance_documents
           WHERE expiry_date <= ? ${schoolFilter ? 'AND school_id = ?' : ''}
           ORDER BY expiry_date ASC LIMIT 6`,
        )
        .all(plus30, ...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        title: string;
        doc_number: string;
        expiry_date: string;
      }>;
      for (const d of docRows) {
        const isExpired = d.expiry_date < todayStr;
        alerts.push({
          key: `comp-doc:${d.id}:${d.expiry_date}`,
          severity: isExpired ? 'HIGH' : 'MEDIUM',
          category: 'COMPLIANCE',
          title: isExpired ? `Giấy tờ hết hạn: ${d.doc_number}` : `Giấy tờ sắp hết hạn`,
          detail: `${d.title} (HSD: ${d.expiry_date}).`,
          targetSection: 'governance',
          entityCode: d.doc_number,
          createdAt: d.expiry_date,
        });
      }
    }

    // 9. Open Inspection Corrective Actions
    if (hasRole('REGULATOR', 'INSPECTOR', 'SCHOOL_ADMIN')) {
      const auditRows = db
        .prepare(
          `SELECT id, audit_code, corrective_deadline, corrective_note
           FROM inspection_audits
           WHERE corrective_status = 'OPEN' ${schoolFilter ? 'AND school_id = ?' : ''}
           ORDER BY audit_date DESC LIMIT 5`,
        )
        .all(...(schoolFilter ? [schoolFilter] : [])) as unknown as Array<{
        id: string;
        audit_code: string;
        corrective_deadline: string | null;
        corrective_note: string | null;
      }>;
      for (const a of auditRows) {
        alerts.push({
          key: `audit-open:${a.id}`,
          severity: 'MEDIUM',
          category: 'AUDIT',
          title: `Biên bản cần khắc phục: ${a.audit_code}`,
          detail: `${a.corrective_note ?? 'Theo dõi hạn khắc phục'}${
            a.corrective_deadline ? ` (Hạn: ${a.corrective_deadline})` : ''
          }`,
          targetSection: 'governance',
          entityCode: a.audit_code,
          createdAt: a.corrective_deadline ?? nowIso,
        });
      }
    }

    // 10. Pending Password Reset Requests for SYSTEM_ADMIN
    if (hasRole('SYSTEM_ADMIN')) {
      const prRows = db
        .prepare(
          `SELECT id, identifier_submitted, created_at
           FROM password_reset_requests
           WHERE status = 'PENDING'
           ORDER BY created_at DESC LIMIT 5`,
        )
        .all() as unknown as Array<{
        id: string;
        identifier_submitted: string;
        created_at: string;
      }>;
      for (const p of prRows) {
        alerts.push({
          key: `pwd-req:${p.id}`,
          severity: 'INFO',
          category: 'RESET_REQUEST',
          title: 'Yêu cầu đặt lại mật khẩu mới',
          detail: `Tài khoản đề nghị hỗ trợ: ${p.identifier_submitted}`,
          targetSection: 'admin-rbac',
          createdAt: p.created_at,
        });
      }
    }

    // 11. In-transit delivery reminders for Driver
    if (hasRole('DELIVERY_STAFF')) {
      const drvRows = db
        .prepare(
          `SELECT id, batch_code, food_name, received_date
           FROM food_batches
           WHERE status = 'IN_TRANSIT' AND (assigned_delivery_user_id = ? OR assigned_delivery_user_id IS NULL)
           ORDER BY received_date DESC LIMIT 6`,
        )
        .all(actor.id) as unknown as Array<{
        id: string;
        batch_code: string;
        food_name: string;
        received_date: string;
      }>;
      for (const b of drvRows) {
        alerts.push({
          key: `drv-transit:${b.id}`,
          severity: 'INFO',
          category: 'ORDER',
          title: `Chuyến đang giao: ${b.batch_code}`,
          detail: b.food_name,
          targetSection: 'delivery-routes',
          entityCode: b.batch_code,
          createdAt: b.received_date,
        });
      }
    }

    // Join read state
    const readRows = db
      .prepare(`SELECT alert_key FROM user_alert_reads WHERE user_id = ?`)
      .all(actor.id) as unknown as Array<{ alert_key: string }>;
    const readSet = new Set(readRows.map((r) => r.alert_key));

    const severityRank: Record<'HIGH' | 'MEDIUM' | 'INFO', number> = {
      HIGH: 0,
      MEDIUM: 1,
      INFO: 2,
    };

    return alerts
      .map((a) => ({ ...a, isRead: readSet.has(a.key) }))
      .sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        return severityRank[a.severity] - severityRank[b.severity];
      });
  },

  markAlertRead(alertKey: string, userId: string): void {
    const db = openDatabase();
    db.prepare(
      `INSERT OR IGNORE INTO user_alert_reads (alert_key, user_id, read_at)
       VALUES (?, ?, ?)`,
    ).run(alertKey, userId, new Date().toISOString());
  },

  markAllAlertsRead(alertKeys: readonly string[], userId: string): void {
    const db = openDatabase();
    const nowIso = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO user_alert_reads (alert_key, user_id, read_at)
       VALUES (?, ?, ?)`,
    );
    for (const key of alertKeys) {
      if (key.trim()) {
        stmt.run(key.trim(), userId, nowIso);
      }
    }
  },
};
