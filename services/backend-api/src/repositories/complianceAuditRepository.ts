import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function nextAuditSequence(): number {
  const db = openDatabase();
  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('audit_code', 1)
     ON CONFLICT(counter_key) DO UPDATE SET current_value = current_value + 1`,
  ).run();
  const row = db
    .prepare(`SELECT current_value FROM sequence_counters WHERE counter_key = 'audit_code'`)
    .get() as unknown as { current_value: number };
  return row.current_value;
}

export interface ComplianceDocumentDto {
  id: string;
  schoolId: string | null;
  schoolName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  docType: 'ATTP_CERT' | 'CONTRACT' | 'STAFF_HEALTH' | 'STAFF_TRAINING';
  title: string;
  holderName: string | null;
  docNumber: string;
  issuedDate: string;
  expiryDate: string;
  daysUntilExpiry: number;
  expiryStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  attachmentUrl: string | null;
  notes: string | null;
  createdAt: string;
}

export interface AuditChecklistItem {
  criterion: string;
  score: number;
  maxScore: number;
  note?: string;
}

export interface InspectionAuditDto {
  id: string;
  auditCode: string;
  schoolId: string;
  schoolName: string;
  auditType: 'PERIODIC' | 'SURPRISE';
  auditDate: string;
  inspectorUserId: string;
  inspectorName: string;
  checklist: AuditChecklistItem[];
  totalScore: number;
  maxScore: number;
  conclusion: 'PASS' | 'CONDITIONAL' | 'FAIL';
  correctiveDeadline: string | null;
  correctiveStatus: 'NONE' | 'OPEN' | 'RESOLVED';
  correctiveNote: string | null;
  attachmentUrl: string | null;
  createdAt: string;
}

function safeParseChecklist(raw: string): AuditChecklistItem[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as AuditChecklistItem[];
    }
    return [];
  } catch {
    return [];
  }
}

export const complianceAuditRepository = {
  // ---------------- COMPLIANCE & STAFF HEALTH DOCUMENTS ----------------
  listComplianceDocs(filters?: {
    schoolId?: string;
    supplierId?: string;
    docType?: string;
  }): ComplianceDocumentDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('cd.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.supplierId && filters.supplierId !== 'ALL') {
      conds.push('cd.supplier_id = ?');
      vals.push(filters.supplierId);
    }
    if (
      filters?.docType &&
      ['ATTP_CERT', 'CONTRACT', 'STAFF_HEALTH', 'STAFF_TRAINING'].includes(
        filters.docType,
      )
    ) {
      conds.push('cd.doc_type = ?');
      vals.push(filters.docType);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT cd.id, cd.school_id, sch.name AS school_name,
                cd.supplier_id, sup.name AS supplier_name,
                cd.doc_type, cd.title, cd.holder_name, cd.doc_number,
                cd.issued_date, cd.expiry_date, cd.attachment_url, cd.notes, cd.created_at
         FROM compliance_documents cd
         LEFT JOIN schools sch ON sch.id = cd.school_id
         LEFT JOIN suppliers sup ON sup.id = cd.supplier_id
         ${whereSql}
         ORDER BY cd.expiry_date ASC`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      school_id: string | null;
      school_name: string | null;
      supplier_id: string | null;
      supplier_name: string | null;
      doc_type: ComplianceDocumentDto['docType'];
      title: string;
      holder_name: string | null;
      doc_number: string;
      issued_date: string;
      expiry_date: string;
      attachment_url: string | null;
      notes: string | null;
      created_at: string;
    }>;

    const nowMs = Date.now();
    return rows.map((r) => {
      const expMs = Date.parse(`${r.expiry_date.slice(0, 10)}T23:59:59Z`);
      const daysUntilExpiry = Math.ceil((expMs - nowMs) / 86_400_000);
      const expiryStatus: ComplianceDocumentDto['expiryStatus'] =
        daysUntilExpiry < 0
          ? 'EXPIRED'
          : daysUntilExpiry <= 30
            ? 'EXPIRING_SOON'
            : 'VALID';

      return {
        id: r.id,
        schoolId: r.school_id,
        schoolName: r.school_name,
        supplierId: r.supplier_id,
        supplierName: r.supplier_name,
        docType: r.doc_type,
        title: r.title,
        holderName: r.holder_name,
        docNumber: r.doc_number,
        issuedDate: r.issued_date,
        expiryDate: r.expiry_date,
        daysUntilExpiry,
        expiryStatus,
        attachmentUrl: r.attachment_url,
        notes: r.notes,
        createdAt: r.created_at,
      };
    });
  },

  createComplianceDoc(input: {
    schoolId?: string | null;
    supplierId?: string | null;
    docType: ComplianceDocumentDto['docType'];
    title: string;
    holderName?: string | null;
    docNumber: string;
    issuedDate: string;
    expiryDate: string;
    attachmentUrl?: string | null;
    notes?: string | null;
  }): ComplianceDocumentDto {
    const db = openDatabase();
    const id = uid('doc');
    db.prepare(
      `INSERT INTO compliance_documents (
        id, school_id, supplier_id, doc_type, title, holder_name, doc_number,
        issued_date, expiry_date, attachment_url, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.schoolId || null,
      input.supplierId || null,
      input.docType,
      input.title.trim(),
      input.holderName?.trim() || null,
      input.docNumber.trim(),
      input.issuedDate.slice(0, 10),
      input.expiryDate.slice(0, 10),
      input.attachmentUrl || null,
      input.notes?.trim() || null,
      new Date().toISOString(),
    );
    const created = this.listComplianceDocs().find((d) => d.id === id);
    if (!created) throw new Error('Không thể đọc hồ sơ pháp lý vừa tạo.');
    return created;
  },

  updateComplianceDoc(
    id: string,
    input: {
      title: string;
      holderName?: string | null;
      docNumber: string;
      issuedDate: string;
      expiryDate: string;
      attachmentUrl?: string | null;
      notes?: string | null;
    },
  ): ComplianceDocumentDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE compliance_documents
         SET title = ?, holder_name = ?, doc_number = ?, issued_date = ?, expiry_date = ?,
             attachment_url = COALESCE(?, attachment_url), notes = ?
         WHERE id = ?`,
      )
      .run(
        input.title.trim(),
        input.holderName?.trim() || null,
        input.docNumber.trim(),
        input.issuedDate.slice(0, 10),
        input.expiryDate.slice(0, 10),
        input.attachmentUrl || null,
        input.notes?.trim() || null,
        id,
      );
    if (Number(res.changes) === 0) return null;
    return this.listComplianceDocs().find((d) => d.id === id) ?? null;
  },

  deleteComplianceDoc(id: string): boolean {
    const db = openDatabase();
    const res = db.prepare(`DELETE FROM compliance_documents WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  },

  // ---------------- PERIODIC & SURPRISE INSPECTION AUDITS ----------------
  listInspectionAudits(filters?: {
    schoolId?: string;
    correctiveStatus?: string;
  }): InspectionAuditDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('ia.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (
      filters?.correctiveStatus &&
      ['NONE', 'OPEN', 'RESOLVED'].includes(filters.correctiveStatus)
    ) {
      conds.push('ia.corrective_status = ?');
      vals.push(filters.correctiveStatus);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT ia.id, ia.audit_code, ia.school_id, sch.name AS school_name,
                ia.audit_type, ia.audit_date, ia.inspector_user_id, ia.inspector_name,
                ia.checklist_json, ia.total_score, ia.max_score, ia.conclusion,
                ia.corrective_deadline, ia.corrective_status, ia.corrective_note,
                ia.attachment_url, ia.created_at
         FROM inspection_audits ia
         JOIN schools sch ON sch.id = ia.school_id
         ${whereSql}
         ORDER BY ia.audit_date DESC, ia.created_at DESC`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      audit_code: string;
      school_id: string;
      school_name: string;
      audit_type: 'PERIODIC' | 'SURPRISE';
      audit_date: string;
      inspector_user_id: string;
      inspector_name: string;
      checklist_json: string;
      total_score: number;
      max_score: number;
      conclusion: 'PASS' | 'CONDITIONAL' | 'FAIL';
      corrective_deadline: string | null;
      corrective_status: 'NONE' | 'OPEN' | 'RESOLVED';
      corrective_note: string | null;
      attachment_url: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      auditCode: r.audit_code,
      schoolId: r.school_id,
      schoolName: r.school_name,
      auditType: r.audit_type,
      auditDate: r.audit_date,
      inspectorUserId: r.inspector_user_id,
      inspectorName: r.inspector_name,
      checklist: safeParseChecklist(r.checklist_json),
      totalScore: r.total_score,
      maxScore: r.max_score,
      conclusion: r.conclusion,
      correctiveDeadline: r.corrective_deadline,
      correctiveStatus: r.corrective_status,
      correctiveNote: r.corrective_note,
      attachmentUrl: r.attachment_url,
      createdAt: r.created_at,
    }));
  },

  createInspectionAudit(input: {
    schoolId: string;
    auditType: 'PERIODIC' | 'SURPRISE';
    auditDate: string;
    inspectorUserId: string;
    inspectorName: string;
    checklist: AuditChecklistItem[];
    correctiveDeadline?: string | null;
    correctiveNote?: string | null;
    attachmentUrl?: string | null;
  }): InspectionAuditDto {
    const db = openDatabase();
    const id = uid('ia');
    const year = new Date().getFullYear();
    const auditCode = `TT-${year}-${String(nextAuditSequence()).padStart(4, '0')}`;

    const totalScore = input.checklist.reduce(
      (sum, item) => sum + Math.max(0, Math.min(item.maxScore, item.score)),
      0,
    );
    const maxScore = Math.max(
      1,
      input.checklist.reduce((sum, item) => sum + Math.max(1, item.maxScore), 0),
    );
    const ratio = (totalScore / maxScore) * 100;
    const conclusion: InspectionAuditDto['conclusion'] =
      ratio >= 85 ? 'PASS' : ratio >= 65 ? 'CONDITIONAL' : 'FAIL';
    const correctiveStatus: InspectionAuditDto['correctiveStatus'] =
      conclusion === 'PASS' && !input.correctiveNote?.trim() ? 'NONE' : 'OPEN';

    db.prepare(
      `INSERT INTO inspection_audits (
        id, audit_code, school_id, audit_type, audit_date, inspector_user_id, inspector_name,
        checklist_json, total_score, max_score, conclusion, corrective_deadline,
        corrective_status, corrective_note, attachment_url, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      auditCode,
      input.schoolId,
      input.auditType,
      input.auditDate.slice(0, 10),
      input.inspectorUserId,
      input.inspectorName,
      JSON.stringify(input.checklist),
      totalScore,
      maxScore,
      conclusion,
      input.correctiveDeadline ? input.correctiveDeadline.slice(0, 10) : null,
      correctiveStatus,
      input.correctiveNote?.trim() || null,
      input.attachmentUrl || null,
      new Date().toISOString(),
    );

    const created = this.listInspectionAudits().find((a) => a.id === id);
    if (!created) throw new Error('Không thể đọc biên bản thanh tra vừa lưu.');
    return created;
  },

  updateInspectionCorrective(
    id: string,
    input: {
      correctiveStatus: 'OPEN' | 'RESOLVED';
      correctiveNote?: string | null;
    },
  ): InspectionAuditDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE inspection_audits
         SET corrective_status = ?, corrective_note = COALESCE(?, corrective_note)
         WHERE id = ?`,
      )
      .run(input.correctiveStatus, input.correctiveNote?.trim() || null, id);
    if (Number(res.changes) === 0) return null;
    return this.listInspectionAudits().find((a) => a.id === id) ?? null;
  },
};
