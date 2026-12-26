import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export interface StudentDto {
  id: string;
  studentCode: string;
  fullName: string;
  schoolId: string;
  schoolName: string;
  className: string;
  gradeGroup: string;
  parentUserId: string | null;
  parentName: string | null;
  allergens: string[];
  dietaryNotes: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface MenuAllergyAlertDto {
  studentId: string;
  studentName: string;
  className: string;
  dishId: string;
  dishName: string;
  matchedAllergens: string[];
}

interface StudentRow {
  id: string;
  student_code: string;
  full_name: string;
  school_id: string;
  school_name: string;
  class_name: string;
  grade_group: string;
  parent_user_id: string | null;
  parent_name: string | null;
  allergens_json: string;
  dietary_notes: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  created_at: string;
}

function parseAllergens(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim());
    }
    return [];
  } catch {
    return [];
  }
}

function mapStudent(r: StudentRow): StudentDto {
  return {
    id: r.id,
    studentCode: r.student_code,
    fullName: r.full_name,
    schoolId: r.school_id,
    schoolName: r.school_name,
    className: r.class_name,
    gradeGroup: r.grade_group,
    parentUserId: r.parent_user_id,
    parentName: r.parent_name,
    allergens: parseAllergens(r.allergens_json),
    dietaryNotes: r.dietary_notes,
    status: r.status,
    createdAt: r.created_at,
  };
}

// Keyword synonyms for common Vietnamese school meal allergens
const ALLERGEN_SYNONYMS: Record<string, readonly string[]> = {
  'hải sản': ['hải sản', 'tôm', 'cua', 'cá hồi', 'cá biển', 'cá thu', 'mực', 'ngao', 'sò', 'hàu', 'thủy hải sản'],
  'sữa bò': ['sữa', 'sữa tươi', 'sữa chua', 'phô mai', 'bơ sữa', 'váng sữa'],
  'đậu phộng': ['đậu phộng', 'lạc', 'bơ lạc', 'muối vừng lạc'],
  'trứng gà': ['trứng', 'trứng gà', 'trứng cút', 'trứng vịt'],
  'đậu nành': ['đậu phụ', 'đậu nành', 'đậu tương', 'tàu hũ', 'sữa đậu nành'],
  'gluten': ['bánh mì', 'mì tôm', 'mì sợi', 'bột mì', 'nui'],
};

function normalizeVn(input: string): string {
  return input.toLowerCase().trim();
}

export function matchAllergensAgainstText(
  allergens: readonly string[],
  haystack: string,
): string[] {
  const normHaystack = normalizeVn(haystack);
  const matched: string[] = [];

  for (const allergen of allergens) {
    const key = normalizeVn(allergen);
    if (!key) continue;
    const keywords = ALLERGEN_SYNONYMS[key] ?? [key];
    if (keywords.some((kw) => normHaystack.includes(kw))) {
      matched.push(allergen);
    }
  }
  return matched;
}

export const studentRepository = {
  listStudents(filters?: {
    schoolId?: string;
    parentUserId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): { items: StudentDto[]; total: number; page: number; pageSize: number } {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: Array<string | number> = [];

    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('st.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.parentUserId) {
      conds.push('st.parent_user_id = ?');
      vals.push(filters.parentUserId);
    }
    if (filters?.search && filters.search.trim()) {
      conds.push('(st.full_name LIKE ? OR st.student_code LIKE ? OR st.class_name LIKE ?)');
      const pat = `%${filters.search.trim()}%`;
      vals.push(pat, pat, pat);
    }

    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM students st ${whereSql}`)
      .get(...vals) as unknown as { total: number };

    const page = Math.max(1, filters?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters?.pageSize ?? 20));
    const offset = (page - 1) * pageSize;

    const rows = db
      .prepare(
        `SELECT st.id, st.student_code, st.full_name, st.school_id, sch.name AS school_name,
                st.class_name, st.grade_group, st.parent_user_id, u.full_name AS parent_name,
                st.allergens_json, st.dietary_notes, st.status, st.created_at
         FROM students st
         JOIN schools sch ON sch.id = st.school_id
         LEFT JOIN users u ON u.id = st.parent_user_id
         ${whereSql}
         ORDER BY st.class_name ASC, st.full_name ASC
         LIMIT ? OFFSET ?`,
      )
      .all(...vals, pageSize, offset) as unknown as StudentRow[];

    return {
      items: rows.map(mapStudent),
      total: countRow.total,
      page,
      pageSize,
    };
  },

  getStudentById(id: string): StudentDto | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT st.id, st.student_code, st.full_name, st.school_id, sch.name AS school_name,
                st.class_name, st.grade_group, st.parent_user_id, u.full_name AS parent_name,
                st.allergens_json, st.dietary_notes, st.status, st.created_at
         FROM students st
         JOIN schools sch ON sch.id = st.school_id
         LEFT JOIN users u ON u.id = st.parent_user_id
         WHERE st.id = ?`,
      )
      .get(id) as unknown as StudentRow | undefined;
    return row ? mapStudent(row) : null;
  },

  createStudent(input: {
    studentCode: string;
    fullName: string;
    schoolId: string;
    className: string;
    gradeGroup: string;
    parentUserId?: string | null;
    allergens: string[];
    dietaryNotes?: string | null;
  }): StudentDto {
    const db = openDatabase();
    const id = uid('stu');
    const cleanAllergens = [...new Set(input.allergens.map((a) => a.trim()).filter(Boolean))];
    db.prepare(
      `INSERT INTO students (
        id, student_code, full_name, school_id, class_name, grade_group,
        parent_user_id, allergens_json, dietary_notes, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
    ).run(
      id,
      input.studentCode.trim().toUpperCase(),
      input.fullName.trim(),
      input.schoolId,
      input.className.trim(),
      input.gradeGroup.trim(),
      input.parentUserId || null,
      JSON.stringify(cleanAllergens),
      input.dietaryNotes?.trim() || null,
      new Date().toISOString(),
    );
    const created = this.getStudentById(id);
    if (!created) throw new Error('Không thể đọc hồ sơ học sinh vừa tạo.');
    return created;
  },

  updateStudent(
    id: string,
    input: {
      fullName: string;
      className: string;
      gradeGroup: string;
      parentUserId?: string | null;
      allergens: string[];
      dietaryNotes?: string | null;
      status?: 'ACTIVE' | 'INACTIVE';
    },
  ): StudentDto | null {
    const db = openDatabase();
    const cleanAllergens = [...new Set(input.allergens.map((a) => a.trim()).filter(Boolean))];
    const res = db
      .prepare(
        `UPDATE students
         SET full_name = ?, class_name = ?, grade_group = ?, parent_user_id = ?,
             allergens_json = ?, dietary_notes = ?, status = COALESCE(?, status)
         WHERE id = ?`,
      )
      .run(
        input.fullName.trim(),
        input.className.trim(),
        input.gradeGroup.trim(),
        input.parentUserId ?? null,
        JSON.stringify(cleanAllergens),
        input.dietaryNotes?.trim() || null,
        input.status ?? null,
        id,
      );
    if (Number(res.changes) === 0) return null;
    return this.getStudentById(id);
  },

  updateStudentAllergens(
    id: string,
    allergens: string[],
    dietaryNotes: string | null,
  ): StudentDto | null {
    const db = openDatabase();
    const cleanAllergens = [...new Set(allergens.map((a) => a.trim()).filter(Boolean))];
    const res = db
      .prepare(`UPDATE students SET allergens_json = ?, dietary_notes = ? WHERE id = ?`)
      .run(JSON.stringify(cleanAllergens), dietaryNotes?.trim() || null, id);
    if (Number(res.changes) === 0) return null;
    return this.getStudentById(id);
  },

  deleteStudent(id: string): boolean {
    const db = openDatabase();
    const res = db.prepare(`DELETE FROM students WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  },

  evaluateMenuAllergyAlerts(
    menuId: string,
    options?: { schoolId?: string; parentUserId?: string },
  ): MenuAllergyAlertDto[] {
    const db = openDatabase();
    const menu = db
      .prepare(`SELECT id, school_id FROM daily_menus WHERE id = ?`)
      .get(menuId) as unknown as { id: string; school_id: string } | undefined;
    if (!menu) return [];

    const studentFilters: { schoolId: string; parentUserId?: string; pageSize: number } = {
      schoolId: options?.schoolId ?? menu.school_id,
      pageSize: 100,
    };
    if (options?.parentUserId) {
      studentFilters.parentUserId = options.parentUserId;
    }
    const students = this.listStudents(studentFilters).items.filter(
      (s) => s.status === 'ACTIVE' && s.allergens.length > 0,
    );
    if (students.length === 0) return [];

    const dishes = db
      .prepare(`SELECT id, name, description FROM meal_dishes WHERE menu_id = ?`)
      .all(menuId) as unknown as Array<{ id: string; name: string; description: string }>;
    if (dishes.length === 0) return [];

    const dishIds = dishes.map((d) => d.id);
    const placeholders = dishIds.map(() => '?').join(', ');
    const ingredients = db
      .prepare(`SELECT dish_id, name FROM dish_ingredients WHERE dish_id IN (${placeholders})`)
      .all(...dishIds) as unknown as Array<{ dish_id: string; name: string }>;

    const ingTextByDish = new Map<string, string>();
    for (const ing of ingredients) {
      ingTextByDish.set(
        ing.dish_id,
        `${ingTextByDish.get(ing.dish_id) ?? ''} ${ing.name}`,
      );
    }

    const alerts: MenuAllergyAlertDto[] = [];
    for (const student of students) {
      for (const dish of dishes) {
        const text = `${dish.name} ${dish.description} ${ingTextByDish.get(dish.id) ?? ''}`;
        const matched = matchAllergensAgainstText(student.allergens, text);
        if (matched.length > 0) {
          alerts.push({
            studentId: student.id,
            studentName: student.fullName,
            className: student.className,
            dishId: dish.id,
            dishName: dish.name,
            matchedAllergens: matched,
          });
        }
      }
    }
    return alerts;
  },
};
