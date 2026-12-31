import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface RecipeIngredientPer100 {
  itemName: string;
  quantityPer100: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  categoryId?: string | null;
}

export interface RecipeDto {
  id: string;
  code: string;
  schoolId: string | null;
  name: string;
  mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  allergenTags: string[];
  ingredientsPer100: RecipeIngredientPer100[];
  description: string;
  imageUrl: string;
  createdAt: string;
}

export interface WeeklyDayPlanDto {
  date: string;
  dayLabel: string;
  menuId: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'EMPTY';
  totalServings: number;
  dishes: Array<{
    id: string;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
  }>;
}

export interface ProcurementSuggestionItemDto {
  itemName: string;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  categoryId: string | null;
  totalQuantity: number;
  suggestedSupplierId: string | null;
  suggestedSupplierName: string | null;
  suggestedUnitPriceVnd: number;
  estimatedLineTotalVnd: number;
}

export interface MealAttendanceDto {
  id: string;
  schoolId: string;
  schoolName: string;
  attendanceDate: string;
  gradeGroup: string;
  enrolledCount: number;
  absentCount: number;
  confirmedServings: number;
  unitMealBudgetVnd: number;
  recordedBy: string;
  notes: string | null;
  createdAt: string;
}

export interface PriceContractDto {
  id: string;
  supplierId: string;
  supplierName: string;
  schoolId: string | null;
  schoolName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  itemName: string;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  contractPriceVnd: number;
  effectiveFrom: string;
  effectiveTo: string;
  status: 'ACTIVE' | 'EXPIRED';
  createdAt: string;
}

export interface MonthlyReconciliationDto {
  month: string;
  schoolId: string;
  totalConfirmedServings: number;
  totalOrderedValueVnd: number;
  totalAcceptedValueVnd: number;
  totalReturnedValueVnd: number;
  averageBudgetPerMealVnd: number;
  averageActualCostPerMealVnd: number;
  budgetVarianceVnd: number;
  supplierRows: Array<{
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    orderCount: number;
    orderedAmountVnd: number;
    acceptedAmountVnd: number;
    returnedAmountVnd: number;
    discrepancyCount: number;
  }>;
}

const WEEKDAY_LABELS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu'];

function buildWeekDays(weekStartDate: string): string[] {
  const base = Date.parse(`${weekStartDate.slice(0, 10)}T00:00:00Z`);
  const safeBase = Number.isFinite(base) ? base : Date.now();
  return [0, 1, 2, 3, 4].map((offset) =>
    new Date(safeBase + offset * 86_400_000).toISOString().slice(0, 10),
  );
}

export const mealPlanAndFinanceRepository = {
  // ---------------- RECIPES LIBRARY ----------------
  listRecipes(schoolId?: string): RecipeDto[] {
    const db = openDatabase();
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const rows = db
      .prepare(
        `SELECT id, code, school_id, name, meal_period, calories, protein_g, carbs_g, fat_g,
                allergen_tags_json, ingredients_per_100_json, description, image_url, created_at
         FROM recipes
         ${hasSchool ? 'WHERE school_id IS NULL OR school_id = ?' : ''}
         ORDER BY meal_period ASC, name ASC`,
      )
      .all(...(hasSchool ? [schoolId!] : [])) as unknown as Array<{
      id: string;
      code: string;
      school_id: string | null;
      name: string;
      meal_period: 'Bữa trưa' | 'Bữa phụ chiều';
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      allergen_tags_json: string;
      ingredients_per_100_json: string;
      description: string;
      image_url: string;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      code: r.code,
      schoolId: r.school_id,
      name: r.name,
      mealPeriod: r.meal_period,
      calories: r.calories,
      proteinG: r.protein_g,
      carbsG: r.carbs_g,
      fatG: r.fat_g,
      allergenTags: safeParseJson<string[]>(r.allergen_tags_json, []),
      ingredientsPer100: safeParseJson<RecipeIngredientPer100[]>(
        r.ingredients_per_100_json,
        [],
      ),
      description: r.description,
      imageUrl: r.image_url,
      createdAt: r.created_at,
    }));
  },

  createRecipe(input: {
    code: string;
    schoolId?: string | null;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    allergenTags: string[];
    ingredientsPer100: RecipeIngredientPer100[];
    description: string;
    imageUrl?: string | null;
  }): RecipeDto {
    const db = openDatabase();
    const id = uid('rcp');
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO recipes (
        id, code, school_id, name, meal_period, calories, protein_g, carbs_g, fat_g,
        allergen_tags_json, ingredients_per_100_json, description, image_url, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.code.trim().toUpperCase(),
      input.schoolId || null,
      input.name.trim(),
      input.mealPeriod,
      input.calories,
      input.proteinG,
      input.carbsG,
      input.fatG,
      JSON.stringify(input.allergenTags),
      JSON.stringify(input.ingredientsPer100),
      input.description.trim(),
      input.imageUrl || '/images/meal-main.jpg',
      nowIso,
    );
    const created = this.listRecipes().find((r) => r.id === id);
    if (!created) throw new Error('Không thể đọc món ăn chuẩn vừa tạo.');
    return created;
  },

  updateRecipe(
    id: string,
    input: {
      name: string;
      mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      allergenTags: string[];
      ingredientsPer100: RecipeIngredientPer100[];
      description: string;
      imageUrl?: string | null;
    },
  ): RecipeDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE recipes
         SET name = ?, meal_period = ?, calories = ?, protein_g = ?, carbs_g = ?, fat_g = ?,
             allergen_tags_json = ?, ingredients_per_100_json = ?, description = ?,
             image_url = COALESCE(?, image_url)
         WHERE id = ?`,
      )
      .run(
        input.name.trim(),
        input.mealPeriod,
        input.calories,
        input.proteinG,
        input.carbsG,
        input.fatG,
        JSON.stringify(input.allergenTags),
        JSON.stringify(input.ingredientsPer100),
        input.description.trim(),
        input.imageUrl || null,
        id,
      );
    if (Number(res.changes) === 0) return null;
    return this.listRecipes().find((r) => r.id === id) ?? null;
  },

  deleteRecipe(id: string): boolean {
    const db = openDatabase();
    const res = db.prepare(`DELETE FROM recipes WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  },

  // ---------------- WEEKLY MENU PLANNER ----------------
  getWeeklyMenuPlan(schoolId: string, weekStartDate: string): WeeklyDayPlanDto[] {
    const db = openDatabase();
    const dates = buildWeekDays(weekStartDate);
    return dates.map((dateStr, idx) => {
      const menu = db
        .prepare(
          `SELECT id, total_servings, status FROM daily_menus
           WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ?
           ORDER BY menu_date DESC LIMIT 1`,
        )
        .get(schoolId, dateStr) as unknown as
        | { id: string; total_servings: number; status: 'DRAFT' | 'PUBLISHED' }
        | undefined;
      if (!menu) {
        return {
          date: dateStr,
          dayLabel: WEEKDAY_LABELS[idx] ?? dateStr,
          menuId: null,
          status: 'EMPTY',
          totalServings: 0,
          dishes: [],
        };
      }
      const dishes = db
        .prepare(
          `SELECT id, name, meal_period, calories FROM meal_dishes WHERE menu_id = ? ORDER BY id ASC`,
        )
        .all(menu.id) as unknown as Array<{
        id: string;
        name: string;
        meal_period: 'Bữa trưa' | 'Bữa phụ chiều';
        calories: number;
      }>;
      return {
        date: dateStr,
        dayLabel: WEEKDAY_LABELS[idx] ?? dateStr,
        menuId: menu.id,
        status: menu.status,
        totalServings: menu.total_servings,
        dishes: dishes.map((d) => ({
          id: d.id,
          name: d.name,
          mealPeriod: d.meal_period,
          calories: d.calories,
        })),
      };
    });
  },

  cloneWeeklyMenu(
    schoolId: string,
    sourceWeekStart: string,
    targetWeekStart: string,
    actorName: string,
  ): { clonedMenus: number; clonedDishes: number } {
    const db = openDatabase();
    const sourceDates = buildWeekDays(sourceWeekStart);
    const targetDates = buildWeekDays(targetWeekStart);
    let clonedMenus = 0;
    let clonedDishes = 0;

    db.exec('BEGIN');
    try {
      for (let i = 0; i < sourceDates.length; i += 1) {
        const srcDate = sourceDates[i];
        const dstDate = targetDates[i];
        const srcMenu = db
          .prepare(
            `SELECT id, grade_group, total_servings, dispatch_time, sample_cabinet_temp_c
             FROM daily_menus
             WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ? LIMIT 1`,
          )
          .get(schoolId, srcDate) as unknown as
          | {
              id: string;
              grade_group: string;
              total_servings: number;
              dispatch_time: string;
              sample_cabinet_temp_c: number | null;
            }
          | undefined;
        if (!srcMenu) continue;

        const existingTarget = db
          .prepare(
            `SELECT id FROM daily_menus WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ? LIMIT 1`,
          )
          .get(schoolId, dstDate) as unknown as { id: string } | undefined;
        if (existingTarget) continue;

        const newMenuId = uid('menu');
        db.prepare(
          `INSERT INTO daily_menus (
            id, menu_date, school_id, grade_group, total_servings,
            kitchen_supervisor, sample_saved_at, dispatch_time, sample_cabinet_temp_c, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT')`,
        ).run(
          newMenuId,
          `${dstDate}T11:30:00`,
          schoolId,
          srcMenu.grade_group,
          srcMenu.total_servings,
          actorName,
          `${dstDate}T10:45:00`,
          srcMenu.dispatch_time || '11:15',
          srcMenu.sample_cabinet_temp_c ?? 3.8,
        );
        clonedMenus += 1;

        const srcDishes = db
          .prepare(
            `SELECT name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description
             FROM meal_dishes WHERE menu_id = ?`,
          )
          .all(srcMenu.id) as unknown as Array<{
          name: string;
          meal_period: 'Bữa trưa' | 'Bữa phụ chiều';
          calories: number;
          protein_g: number;
          carbs_g: number;
          fat_g: number;
          image_url: string;
          description: string;
        }>;

        for (const d of srcDishes) {
          db.prepare(
            `INSERT INTO meal_dishes (id, menu_id, name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            uid('dish'),
            newMenuId,
            d.name,
            d.meal_period,
            d.calories,
            d.protein_g,
            d.carbs_g,
            d.fat_g,
            d.image_url,
            d.description,
          );
          clonedDishes += 1;
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return { clonedMenus, clonedDishes };
  },

  publishWeeklyMenus(schoolId: string, weekStartDate: string): number {
    const db = openDatabase();
    const dates = buildWeekDays(weekStartDate);
    const placeholders = dates.map(() => '?').join(', ');
    const res = db
      .prepare(
        `UPDATE daily_menus
         SET status = 'PUBLISHED'
         WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) IN (${placeholders})`,
      )
      .run(schoolId, ...dates);
    return Number(res.changes);
  },

  addRecipeToDayMenu(input: {
    schoolId: string;
    menuDate: string;
    recipeId: string;
    totalServings: number;
    actorName: string;
  }): { menuId: string; dishId: string } {
    const db = openDatabase();
    const recipe = this.listRecipes(input.schoolId).find((r) => r.id === input.recipeId);
    if (!recipe) throw new Error('Không tìm thấy món ăn trong thư viện.');

    const dateKey = input.menuDate.slice(0, 10);
    let menu = db
      .prepare(
        `SELECT id FROM daily_menus WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ? LIMIT 1`,
      )
      .get(input.schoolId, dateKey) as unknown as { id: string } | undefined;

    if (!menu) {
      const menuId = uid('menu');
      db.prepare(
        `INSERT INTO daily_menus (
          id, menu_date, school_id, grade_group, total_servings,
          kitchen_supervisor, sample_saved_at, dispatch_time, sample_cabinet_temp_c, status
        ) VALUES (?, ?, ?, 'Khối Bán trú', ?, ?, ?, '11:15', 3.8, 'DRAFT')`,
      ).run(
        menuId,
        `${dateKey}T11:30:00`,
        input.schoolId,
        Math.max(1, input.totalServings),
        input.actorName,
        `${dateKey}T10:45:00`,
      );
      menu = { id: menuId };
    }

    const dishId = uid('dish');
    db.prepare(
      `INSERT INTO meal_dishes (id, menu_id, name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      dishId,
      menu.id,
      recipe.name,
      recipe.mealPeriod,
      recipe.calories,
      recipe.proteinG,
      recipe.carbsG,
      recipe.fatG,
      recipe.imageUrl,
      recipe.description,
    );

    return { menuId: menu.id, dishId };
  },

  calculateWeeklyProcurement(
    schoolId: string,
    weekStartDate: string,
  ): {
    weekStartDate: string;
    totalServingsFactor: number;
    items: ProcurementSuggestionItemDto[];
    estimatedGrandTotalVnd: number;
  } {
    const db = openDatabase();
    const week = this.getWeeklyMenuPlan(schoolId, weekStartDate);
    const recipes = this.listRecipes(schoolId);
    const contracts = this.listPriceContracts({ schoolId, status: 'ACTIVE' });

    const schoolRow = db
      .prepare(`SELECT student_count FROM schools WHERE id = ?`)
      .get(schoolId) as unknown as { student_count: number } | undefined;
    const defaultServings = schoolRow?.student_count || 500;

    const aggregated = new Map<
      string,
      { itemName: string; unit: 'kg' | 'lít' | 'suất' | 'lô'; categoryId: string | null; qty: number }
    >();
    let totalServingsFactor = 0;

    for (const day of week) {
      if (day.dishes.length === 0) continue;
      const dayServings = day.totalServings > 0 ? day.totalServings : defaultServings;
      totalServingsFactor += dayServings;

      for (const dish of day.dishes) {
        const matchedRecipe = recipes.find(
          (r) =>
            r.name.toLowerCase() === dish.name.toLowerCase() ||
            dish.name.toLowerCase().includes(r.name.toLowerCase().split('&')[0].trim()),
        );
        if (!matchedRecipe) continue;

        for (const ing of matchedRecipe.ingredientsPer100) {
          const needed = Math.round(((ing.quantityPer100 * dayServings) / 100) * 10) / 10;
          const mapKey = `${ing.itemName.toLowerCase()}|${ing.unit}`;
          const prev = aggregated.get(mapKey);
          if (prev) {
            prev.qty = Math.round((prev.qty + needed) * 10) / 10;
          } else {
            aggregated.set(mapKey, {
              itemName: ing.itemName,
              unit: ing.unit,
              categoryId: ing.categoryId ?? null,
              qty: needed,
            });
          }
        }
      }
    }

    const items: ProcurementSuggestionItemDto[] = [];
    for (const row of aggregated.values()) {
      const contract = contracts.find(
        (c) =>
          c.itemName.toLowerCase().includes(row.itemName.toLowerCase()) ||
          row.itemName.toLowerCase().includes(c.itemName.toLowerCase()),
      );
      const unitPrice = contract?.contractPriceVnd ?? 0;
      items.push({
        itemName: row.itemName,
        unit: row.unit,
        categoryId: row.categoryId,
        totalQuantity: row.qty,
        suggestedSupplierId: contract?.supplierId ?? null,
        suggestedSupplierName: contract?.supplierName ?? null,
        suggestedUnitPriceVnd: unitPrice,
        estimatedLineTotalVnd: Math.round(row.qty * unitPrice),
      });
    }

    const estimatedGrandTotalVnd = items.reduce(
      (sum, item) => sum + item.estimatedLineTotalVnd,
      0,
    );

    return {
      weekStartDate,
      totalServingsFactor,
      items,
      estimatedGrandTotalVnd,
    };
  },

  // ---------------- DAILY MEAL ATTENDANCE ----------------
  listAttendance(filters?: { schoolId?: string; month?: string }): MealAttendanceDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('ma.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.month) {
      conds.push("SUBSTR(ma.attendance_date, 1, 7) = ?");
      vals.push(filters.month.slice(0, 7));
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT ma.id, ma.school_id, sch.name AS school_name, ma.attendance_date, ma.grade_group,
                ma.enrolled_count, ma.absent_count, ma.confirmed_servings,
                ma.unit_meal_budget_vnd, ma.recorded_by, ma.notes, ma.created_at
         FROM meal_attendance ma
         JOIN schools sch ON sch.id = ma.school_id
         ${whereSql}
         ORDER BY ma.attendance_date DESC, ma.grade_group ASC`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      school_id: string;
      school_name: string;
      attendance_date: string;
      grade_group: string;
      enrolled_count: number;
      absent_count: number;
      confirmed_servings: number;
      unit_meal_budget_vnd: number;
      recorded_by: string;
      notes: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      schoolId: r.school_id,
      schoolName: r.school_name,
      attendanceDate: r.attendance_date,
      gradeGroup: r.grade_group,
      enrolledCount: r.enrolled_count,
      absentCount: r.absent_count,
      confirmedServings: r.confirmed_servings,
      unitMealBudgetVnd: r.unit_meal_budget_vnd,
      recordedBy: r.recorded_by,
      notes: r.notes,
      createdAt: r.created_at,
    }));
  },

  upsertAttendance(input: {
    schoolId: string;
    attendanceDate: string;
    gradeGroup: string;
    enrolledCount: number;
    absentCount: number;
    unitMealBudgetVnd: number;
    recordedBy: string;
    notes?: string | null;
  }): MealAttendanceDto {
    const db = openDatabase();
    const dateKey = input.attendanceDate.slice(0, 10);
    const enrolled = Math.max(0, Math.round(input.enrolledCount));
    const absent = Math.min(enrolled, Math.max(0, Math.round(input.absentCount)));
    const confirmed = enrolled - absent;
    const id = uid('att');
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO meal_attendance (
        id, school_id, attendance_date, grade_group, enrolled_count, absent_count,
        confirmed_servings, unit_meal_budget_vnd, recorded_by, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(school_id, attendance_date, grade_group) DO UPDATE SET
        enrolled_count = excluded.enrolled_count,
        absent_count = excluded.absent_count,
        confirmed_servings = excluded.confirmed_servings,
        unit_meal_budget_vnd = excluded.unit_meal_budget_vnd,
        recorded_by = excluded.recorded_by,
        notes = excluded.notes`,
    ).run(
      id,
      input.schoolId,
      dateKey,
      input.gradeGroup.trim(),
      enrolled,
      absent,
      confirmed,
      Math.max(0, Math.round(input.unitMealBudgetVnd)),
      input.recordedBy,
      input.notes?.trim() || null,
      nowIso,
    );

    const saved = this.listAttendance({ schoolId: input.schoolId }).find(
      (a) =>
        a.attendanceDate === dateKey &&
        a.gradeGroup === input.gradeGroup.trim(),
    );
    if (!saved) throw new Error('Không thể đọc bản ghi chốt suất ăn.');
    return saved;
  },

  // ---------------- SUPPLIER PRICE CONTRACTS ----------------
  listPriceContracts(filters?: {
    supplierId?: string;
    schoolId?: string;
    status?: 'ACTIVE' | 'EXPIRED';
  }): PriceContractDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.supplierId && filters.supplierId !== 'ALL') {
      conds.push('spc.supplier_id = ?');
      vals.push(filters.supplierId);
    }
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('(spc.school_id IS NULL OR spc.school_id = ?)');
      vals.push(filters.schoolId);
    }
    if (filters?.status) {
      conds.push('spc.status = ?');
      vals.push(filters.status);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT spc.id, spc.supplier_id, sup.name AS supplier_name,
                spc.school_id, sch.name AS school_name,
                spc.category_id, fc.name AS category_name,
                spc.item_name, spc.unit, spc.contract_price_vnd,
                spc.effective_from, spc.effective_to, spc.status, spc.created_at
         FROM supplier_price_contracts spc
         JOIN suppliers sup ON sup.id = spc.supplier_id
         LEFT JOIN schools sch ON sch.id = spc.school_id
         LEFT JOIN food_categories fc ON fc.id = spc.category_id
         ${whereSql}
         ORDER BY spc.status ASC, sup.name ASC, spc.item_name ASC`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      supplier_id: string;
      supplier_name: string;
      school_id: string | null;
      school_name: string | null;
      category_id: string | null;
      category_name: string | null;
      item_name: string;
      unit: 'kg' | 'lít' | 'suất' | 'lô';
      contract_price_vnd: number;
      effective_from: string;
      effective_to: string;
      status: 'ACTIVE' | 'EXPIRED';
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      supplierId: r.supplier_id,
      supplierName: r.supplier_name,
      schoolId: r.school_id,
      schoolName: r.school_name,
      categoryId: r.category_id,
      categoryName: r.category_name,
      itemName: r.item_name,
      unit: r.unit,
      contractPriceVnd: r.contract_price_vnd,
      effectiveFrom: r.effective_from,
      effectiveTo: r.effective_to,
      status: r.status,
      createdAt: r.created_at,
    }));
  },

  createPriceContract(input: {
    supplierId: string;
    schoolId?: string | null;
    categoryId?: string | null;
    itemName: string;
    unit: 'kg' | 'lít' | 'suất' | 'lô';
    contractPriceVnd: number;
    effectiveFrom: string;
    effectiveTo: string;
  }): PriceContractDto {
    const db = openDatabase();
    const id = uid('spc');
    db.prepare(
      `INSERT INTO supplier_price_contracts (
        id, supplier_id, school_id, category_id, item_name, unit,
        contract_price_vnd, effective_from, effective_to, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
    ).run(
      id,
      input.supplierId,
      input.schoolId || null,
      input.categoryId || null,
      input.itemName.trim(),
      input.unit,
      Math.max(0, Math.round(input.contractPriceVnd)),
      input.effectiveFrom.slice(0, 10),
      input.effectiveTo.slice(0, 10),
      new Date().toISOString(),
    );
    const created = this.listPriceContracts().find((c) => c.id === id);
    if (!created) throw new Error('Không thể đọc bảng giá vừa tạo.');
    return created;
  },

  updatePriceContract(
    id: string,
    input: {
      contractPriceVnd: number;
      effectiveTo: string;
      status: 'ACTIVE' | 'EXPIRED';
    },
  ): PriceContractDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE supplier_price_contracts
         SET contract_price_vnd = ?, effective_to = ?, status = ?
         WHERE id = ?`,
      )
      .run(
        Math.max(0, Math.round(input.contractPriceVnd)),
        input.effectiveTo.slice(0, 10),
        input.status,
        id,
      );
    if (Number(res.changes) === 0) return null;
    return this.listPriceContracts().find((c) => c.id === id) ?? null;
  },

  deletePriceContract(id: string): boolean {
    const db = openDatabase();
    const res = db.prepare(`DELETE FROM supplier_price_contracts WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  },

  // ---------------- MONTHLY DEBT RECONCILIATION ----------------
  getMonthlyReconciliation(filters: {
    month?: string;
    schoolId?: string;
    supplierId?: string;
  }): MonthlyReconciliationDto {
    const db = openDatabase();
    const month = filters.month?.slice(0, 7) || new Date().toISOString().slice(0, 7);
    const conds = ["SUBSTR(po.delivery_date, 1, 7) = ?"];
    const vals: string[] = [month];
    if (filters.schoolId && filters.schoolId !== 'ALL') {
      conds.push('po.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters.supplierId && filters.supplierId !== 'ALL') {
      conds.push('po.supplier_id = ?');
      vals.push(filters.supplierId);
    }

    const orderRows = db
      .prepare(
        `SELECT po.id, po.supplier_id, sup.code AS supplier_code, sup.name AS supplier_name,
                po.total_amount_vnd, po.status
         FROM purchase_orders po
         JOIN suppliers sup ON sup.id = po.supplier_id
         WHERE ${conds.join(' AND ')} AND po.status != 'REJECTED'`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      supplier_id: string;
      supplier_code: string;
      supplier_name: string;
      total_amount_vnd: number;
      status: string;
    }>;

    const map = new Map<
      string,
      {
        supplierId: string;
        supplierCode: string;
        supplierName: string;
        orderCount: number;
        orderedAmountVnd: number;
        acceptedAmountVnd: number;
        returnedAmountVnd: number;
        discrepancyCount: number;
      }
    >();

    for (const o of orderRows) {
      const items = db
        .prepare(
          `SELECT delivered_quantity, rejected_quantity, unit_price_vnd
           FROM order_items WHERE order_id = ?`,
        )
        .all(o.id) as unknown as Array<{
        delivered_quantity: number;
        rejected_quantity: number;
        unit_price_vnd: number;
      }>;

      const acceptedAmt =
        items.length > 0
          ? items.reduce(
              (s, i) => s + Math.round((i.delivered_quantity ?? 0) * i.unit_price_vnd),
              0,
            )
          : o.status === 'COMPLETED'
            ? o.total_amount_vnd
            : 0;
      const returnedAmt = items.reduce(
        (s, i) => s + Math.round((i.rejected_quantity ?? 0) * i.unit_price_vnd),
        0,
      );
      const discrepancies = items.filter((i) => (i.rejected_quantity ?? 0) > 0).length;

      const existing = map.get(o.supplier_id);
      if (existing) {
        existing.orderCount += 1;
        existing.orderedAmountVnd += o.total_amount_vnd;
        existing.acceptedAmountVnd += acceptedAmt;
        existing.returnedAmountVnd += returnedAmt;
        existing.discrepancyCount += discrepancies;
      } else {
        map.set(o.supplier_id, {
          supplierId: o.supplier_id,
          supplierCode: o.supplier_code,
          supplierName: o.supplier_name,
          orderCount: 1,
          orderedAmountVnd: o.total_amount_vnd,
          acceptedAmountVnd: acceptedAmt,
          returnedAmountVnd: returnedAmt,
          discrepancyCount: discrepancies,
        });
      }
    }

    const supplierRows = [...map.values()].sort(
      (a, b) => b.orderedAmountVnd - a.orderedAmountVnd,
    );
    const totalOrderedValueVnd = supplierRows.reduce((s, r) => s + r.orderedAmountVnd, 0);
    const totalAcceptedValueVnd = supplierRows.reduce((s, r) => s + r.acceptedAmountVnd, 0);
    const totalReturnedValueVnd = supplierRows.reduce((s, r) => s + r.returnedAmountVnd, 0);

    const attendance = this.listAttendance({
      schoolId: filters.schoolId,
      month,
    });
    const totalConfirmedServings = attendance.reduce(
      (s, a) => s + a.confirmedServings,
      0,
    );
    const averageBudgetPerMealVnd =
      attendance.length > 0
        ? Math.round(
            attendance.reduce((s, a) => s + a.unitMealBudgetVnd, 0) / attendance.length,
          )
        : 35000;
    const costBase =
      totalAcceptedValueVnd > 0 ? totalAcceptedValueVnd : totalOrderedValueVnd;
    const averageActualCostPerMealVnd =
      totalConfirmedServings > 0 ? Math.round(costBase / totalConfirmedServings) : 0;

    return {
      month,
      schoolId: filters.schoolId ?? 'ALL',
      totalConfirmedServings,
      totalOrderedValueVnd,
      totalAcceptedValueVnd,
      totalReturnedValueVnd,
      averageBudgetPerMealVnd,
      averageActualCostPerMealVnd,
      budgetVarianceVnd:
        averageActualCostPerMealVnd > 0
          ? averageActualCostPerMealVnd - averageBudgetPerMealVnd
          : 0,
      supplierRows,
    };
  },
};
