import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import {
  mealPlanAndFinanceRepository,
  type PriceContractDto,
  type RecipeDto,
} from '../repositories/mealPlanAndFinanceRepository.js';

export type NutritionAgeTier = 'PRESCHOOL' | 'PRIMARY' | 'SECONDARY';

export interface MohNutritionStandard {
  tier: NutritionAgeTier;
  label: string;
  ageRange: string;
  minKcal: number;
  maxKcal: number;
  targetKcal: number;
  proteinPctMin: number;
  proteinPctMax: number;
  fatPctMin: number;
  fatPctMax: number;
  carbPctMin: number;
  carbPctMax: number;
}

export const MOH_NUTRITION_STANDARDS: Record<NutritionAgeTier, MohNutritionStandard> = {
  PRESCHOOL: {
    tier: 'PRESCHOOL',
    label: 'Mầm non',
    ageRange: '3 – 5 tuổi',
    minKcal: 615,
    maxKcal: 726,
    targetKcal: 670,
    proteinPctMin: 13,
    proteinPctMax: 20,
    fatPctMin: 25,
    fatPctMax: 35,
    carbPctMin: 52,
    carbPctMax: 60,
  },
  PRIMARY: {
    tier: 'PRIMARY',
    label: 'Tiểu học',
    ageRange: '6 – 10 tuổi',
    minKcal: 780,
    maxKcal: 1020,
    targetKcal: 900,
    proteinPctMin: 13,
    proteinPctMax: 20,
    fatPctMin: 20,
    fatPctMax: 30,
    carbPctMin: 55,
    carbPctMax: 65,
  },
  SECONDARY: {
    tier: 'SECONDARY',
    label: 'Trung học cơ sở',
    ageRange: '11 – 14 tuổi',
    minKcal: 950,
    maxKcal: 1220,
    targetKcal: 1085,
    proteinPctMin: 13,
    proteinPctMax: 20,
    fatPctMin: 18,
    fatPctMax: 28,
    carbPctMin: 55,
    carbPctMax: 65,
  },
};

const FALLBACK_UNIT_PRICE_BY_CATEGORY: Record<string, number> = {
  'cat-meat': 135000,
  'cat-veg': 35000,
  'cat-seafood': 240000,
  'cat-grain': 32000,
  'cat-dairy': 8200,
};

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function buildWeekDates(weekStartDate: string): string[] {
  const base = Date.parse(`${weekStartDate.slice(0, 10)}T00:00:00Z`);
  const safeBase = Number.isFinite(base) ? base : Date.now();
  return [0, 1, 2, 3, 4].map((offset) =>
    new Date(safeBase + offset * 86_400_000).toISOString().slice(0, 10),
  );
}

const WEEKDAY_LABELS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu'];

export function estimateRecipeCostPerServingVnd(
  recipe: RecipeDto,
  contracts: readonly PriceContractDto[],
): number {
  let totalFor100 = 0;
  for (const ing of recipe.ingredientsPer100) {
    const matched = contracts.find(
      (c) =>
        c.itemName.toLowerCase().includes(ing.itemName.toLowerCase()) ||
        ing.itemName.toLowerCase().includes(c.itemName.toLowerCase()),
    );
    const unitPrice =
      matched?.contractPriceVnd ??
      (ing.categoryId ? FALLBACK_UNIT_PRICE_BY_CATEGORY[ing.categoryId] : undefined) ??
      (ing.unit === 'suất' ? 8500 : 45000);
    totalFor100 += ing.quantityPer100 * unitPrice;
  }
  return Math.max(4000, Math.round(totalFor100 / 100));
}

function calcMacroPcts(proteinG: number, fatG: number, carbsG: number): {
  proteinPct: number;
  fatPct: number;
  carbPct: number;
} {
  const pKcal = proteinG * 4;
  const fKcal = fatG * 9;
  const cKcal = carbsG * 4;
  const total = pKcal + fKcal + cKcal;
  if (total <= 0) {
    return { proteinPct: 0, fatPct: 0, carbPct: 0 };
  }
  return {
    proteinPct: Math.round((pKcal / total) * 1000) / 10,
    fatPct: Math.round((fKcal / total) * 1000) / 10,
    carbPct: Math.round((cKcal / total) * 1000) / 10,
  };
}

function getSchoolAllergenCounts(schoolId: string): Map<string, number> {
  const db = openDatabase();
  const rows = db
    .prepare(`SELECT allergens_json FROM students WHERE school_id = ? AND status = 'ACTIVE'`)
    .all(schoolId) as unknown as Array<{ allergens_json: string }>;
  const map = new Map<string, number>();
  for (const r of rows) {
    try {
      const arr = JSON.parse(r.allergens_json) as string[];
      for (const a of arr) {
        const key = a.trim();
        if (!key) continue;
        map.set(key, (map.get(key) ?? 0) + 1);
      }
    } catch {
      // ignore invalid json
    }
  }
  return map;
}

function getDishNamesInRange(
  schoolId: string,
  fromDate: string,
  toDate: string,
): Set<string> {
  const db = openDatabase();
  const rows = db
    .prepare(
      `SELECT md.name
       FROM meal_dishes md
       JOIN daily_menus dm ON dm.id = md.menu_id
       WHERE dm.school_id = ? AND SUBSTR(dm.menu_date, 1, 10) BETWEEN ? AND ?`,
    )
    .all(schoolId, fromDate, toDate) as unknown as Array<{ name: string }>;
  return new Set(rows.map((r) => r.name.trim().toLowerCase()));
}

export interface NutritionDayAuditDto {
  date: string;
  dayLabel: string;
  hasMenu: boolean;
  dishNames: string[];
  totalKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  proteinPct: number;
  fatPct: number;
  carbPct: number;
  estimatedCostVnd: number;
  kcalStatus: 'OK' | 'LOW' | 'HIGH' | 'EMPTY';
  allergenConflicts: Array<{ allergen: string; affectedStudents: number }>;
  repeatedDishes: string[];
}

export interface NutritionWeekAuditDto {
  schoolId: string;
  weekStartDate: string;
  standard: MohNutritionStandard;
  nutritionScore: number;
  averageKcal: number;
  averageProteinPct: number;
  averageFatPct: number;
  averageCarbPct: number;
  averageCostPerServingVnd: number;
  repeatDishCount: number;
  allergenConflictCount: number;
  schoolAllergens: Array<{ allergen: string; studentCount: number }>;
  days: NutritionDayAuditDto[];
  recommendations: string[];
}

export interface OptimizedDayPlanDto {
  date: string;
  dayLabel: string;
  recipes: Array<{
    id: string;
    code: string;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
    proteinG: number;
    fatG: number;
    carbsG: number;
    allergenTags: string[];
    costPerServingVnd: number;
  }>;
  totalKcal: number;
  proteinPct: number;
  fatPct: number;
  carbPct: number;
  estimatedCostVnd: number;
  kcalStatus: 'OK' | 'LOW' | 'HIGH';
  allergenFlags: string[];
}

export interface OptimizeWeekResultDto {
  schoolId: string;
  weekStartDate: string;
  standard: MohNutritionStandard;
  targetBudgetVnd: number;
  avoidAllergens: string[];
  appliedToPlanner: boolean;
  appliedMenusCount: number;
  averageKcal: number;
  averageCostPerServingVnd: number;
  averageProteinPct: number;
  averageFatPct: number;
  averageCarbPct: number;
  fitnessScore: number;
  days: OptimizedDayPlanDto[];
}

export const nutritionOptimizerService = {
  getStandards(): MohNutritionStandard[] {
    return Object.values(MOH_NUTRITION_STANDARDS);
  },

  auditWeeklyNutrition(
    schoolId: string,
    weekStartDate: string,
    ageTier: NutritionAgeTier,
  ): NutritionWeekAuditDto {
    const db = openDatabase();
    const standard = MOH_NUTRITION_STANDARDS[ageTier] ?? MOH_NUTRITION_STANDARDS.PRIMARY;
    const dates = buildWeekDates(weekStartDate);
    const recipes = mealPlanAndFinanceRepository.listRecipes(schoolId);
    const contracts = mealPlanAndFinanceRepository.listPriceContracts({
      schoolId,
      status: 'ACTIVE',
    });
    const allergenMap = getSchoolAllergenCounts(schoolId);

    const startMs = Date.parse(`${dates[0]}T00:00:00Z`);
    const prevWeekFrom = new Date(startMs - 14 * 86_400_000).toISOString().slice(0, 10);
    const prevWeekTo = new Date(startMs - 1 * 86_400_000).toISOString().slice(0, 10);
    const previousDishes = getDishNamesInRange(schoolId, prevWeekFrom, prevWeekTo);
    const seenThisWeek = new Set<string>();

    let totalScorePenalty = 0;
    let filledDays = 0;
    let sumKcal = 0;
    let sumP = 0;
    let sumF = 0;
    let sumC = 0;
    let sumCost = 0;
    let repeatDishCount = 0;
    let allergenConflictCount = 0;

    const days: NutritionDayAuditDto[] = dates.map((dateStr, idx) => {
      const menu = db
        .prepare(
          `SELECT id FROM daily_menus
           WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ?
           ORDER BY menu_date DESC LIMIT 1`,
        )
        .get(schoolId, dateStr) as unknown as { id: string } | undefined;

      if (!menu) {
        return {
          date: dateStr,
          dayLabel: WEEKDAY_LABELS[idx] ?? dateStr,
          hasMenu: false,
          dishNames: [],
          totalKcal: 0,
          proteinG: 0,
          fatG: 0,
          carbsG: 0,
          proteinPct: 0,
          fatPct: 0,
          carbPct: 0,
          estimatedCostVnd: 0,
          kcalStatus: 'EMPTY',
          allergenConflicts: [],
          repeatedDishes: [],
        };
      }

      const dishes = db
        .prepare(
          `SELECT name, calories, protein_g, carbs_g, fat_g FROM meal_dishes WHERE menu_id = ?`,
        )
        .all(menu.id) as unknown as Array<{
        name: string;
        calories: number;
        protein_g: number;
        carbs_g: number;
        fat_g: number;
      }>;

      if (dishes.length === 0) {
        return {
          date: dateStr,
          dayLabel: WEEKDAY_LABELS[idx] ?? dateStr,
          hasMenu: false,
          dishNames: [],
          totalKcal: 0,
          proteinG: 0,
          fatG: 0,
          carbsG: 0,
          proteinPct: 0,
          fatPct: 0,
          carbPct: 0,
          estimatedCostVnd: 0,
          kcalStatus: 'EMPTY',
          allergenConflicts: [],
          repeatedDishes: [],
        };
      }

      filledDays += 1;
      const totalKcal = dishes.reduce((s, d) => s + d.calories, 0);
      const proteinG = dishes.reduce((s, d) => s + d.protein_g, 0);
      const fatG = dishes.reduce((s, d) => s + d.fat_g, 0);
      const carbsG = dishes.reduce((s, d) => s + d.carbs_g, 0);
      const pcts = calcMacroPcts(proteinG, fatG, carbsG);

      let estCost = 0;
      const dayAllergens = new Set<string>();
      const repeatedDishes: string[] = [];

      for (const d of dishes) {
        const key = d.name.trim().toLowerCase();
        if (previousDishes.has(key) || seenThisWeek.has(key)) {
          repeatedDishes.push(d.name);
          repeatDishCount += 1;
          totalScorePenalty += 4;
        }
        seenThisWeek.add(key);

        const matchedRecipe = recipes.find(
          (r) =>
            r.name.toLowerCase() === key ||
            key.includes(r.name.toLowerCase().split('&')[0].trim()),
        );
        if (matchedRecipe) {
          estCost += estimateRecipeCostPerServingVnd(matchedRecipe, contracts);
          for (const tag of matchedRecipe.allergenTags) {
            dayAllergens.add(tag);
          }
        } else {
          estCost += 12000;
        }
      }

      const allergenConflicts: Array<{ allergen: string; affectedStudents: number }> = [];
      for (const a of dayAllergens) {
        const affectedStudents = allergenMap.get(a) ?? 0;
        if (affectedStudents > 0) {
          allergenConflicts.push({ allergen: a, affectedStudents });
          allergenConflictCount += 1;
          totalScorePenalty += 3;
        }
      }

      let kcalStatus: 'OK' | 'LOW' | 'HIGH' = 'OK';
      if (totalKcal < standard.minKcal) {
        kcalStatus = 'LOW';
        totalScorePenalty += 8;
      } else if (totalKcal > standard.maxKcal) {
        kcalStatus = 'HIGH';
        totalScorePenalty += 8;
      }

      sumKcal += totalKcal;
      sumP += pcts.proteinPct;
      sumF += pcts.fatPct;
      sumC += pcts.carbPct;
      sumCost += estCost;

      return {
        date: dateStr,
        dayLabel: WEEKDAY_LABELS[idx] ?? dateStr,
        hasMenu: true,
        dishNames: dishes.map((d) => d.name),
        totalKcal,
        proteinG,
        fatG,
        carbsG,
        proteinPct: pcts.proteinPct,
        fatPct: pcts.fatPct,
        carbPct: pcts.carbPct,
        estimatedCostVnd: estCost,
        kcalStatus,
        allergenConflicts,
        repeatedDishes,
      };
    });

    const avgKcal = filledDays > 0 ? Math.round(sumKcal / filledDays) : 0;
    const avgP = filledDays > 0 ? Math.round((sumP / filledDays) * 10) / 10 : 0;
    const avgF = filledDays > 0 ? Math.round((sumF / filledDays) * 10) / 10 : 0;
    const avgC = filledDays > 0 ? Math.round((sumC / filledDays) * 10) / 10 : 0;
    const avgCost = filledDays > 0 ? Math.round(sumCost / filledDays) : 0;

    const recommendations: string[] = [];
    if (filledDays < 5) {
      recommendations.push(
        `Tuần này mới lập ${filledDays}/5 ngày thực đơn — nên dùng bộ tối ưu tự động để điền kín Thứ Hai đến Thứ Sáu.`,
      );
      totalScorePenalty += (5 - filledDays) * 5;
    }
    if (filledDays > 0 && avgKcal < standard.minKcal) {
      recommendations.push(
        `Năng lượng trung bình (${avgKcal} kcal) thấp hơn chuẩn ${standard.label} (${standard.minKcal}–${standard.maxKcal} kcal).`,
      );
    } else if (filledDays > 0 && avgKcal > standard.maxKcal) {
      recommendations.push(
        `Năng lượng trung bình (${avgKcal} kcal) vượt chuẩn ${standard.label} (${standard.minKcal}–${standard.maxKcal} kcal).`,
      );
    }
    if (repeatDishCount > 0) {
      recommendations.push(
        `Phát hiện ${repeatDishCount} lượt món ăn trùng lặp trong vòng 2 tuần — nên đa dạng hóa nguồn đạm và rau củ.`,
      );
    }
    if (allergenConflictCount > 0) {
      recommendations.push(
        `Có ${allergenConflictCount} ngày chứa món ăn trùng dị ứng học sinh đã khai báo — cần chuẩn bị suất thay thế riêng.`,
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        `Thực đơn đạt chuẩn năng lượng & tỷ lệ P:L:G theo khuyến nghị Viện Dinh dưỡng / Bộ Y tế cho khối ${standard.label}.`,
      );
    }

    return {
      schoolId,
      weekStartDate: dates[0],
      standard,
      nutritionScore: Math.max(0, Math.min(100, 100 - totalScorePenalty)),
      averageKcal: avgKcal,
      averageProteinPct: avgP,
      averageFatPct: avgF,
      averageCarbPct: avgC,
      averageCostPerServingVnd: avgCost,
      repeatDishCount,
      allergenConflictCount,
      schoolAllergens: [...allergenMap.entries()]
        .map(([allergen, studentCount]) => ({ allergen, studentCount }))
        .sort((a, b) => b.studentCount - a.studentCount),
      days,
      recommendations,
    };
  },

  optimizeWeeklyMenu(input: {
    schoolId: string;
    weekStartDate: string;
    ageTier: NutritionAgeTier;
    targetBudgetVnd: number;
    avoidAllergens: string[];
    applyToPlanner: boolean;
    actorName: string;
  }): OptimizeWeekResultDto {
    const db = openDatabase();
    const standard =
      MOH_NUTRITION_STANDARDS[input.ageTier] ?? MOH_NUTRITION_STANDARDS.PRIMARY;
    const dates = buildWeekDates(input.weekStartDate);
    const allRecipes = mealPlanAndFinanceRepository.listRecipes(input.schoolId);
    const contracts = mealPlanAndFinanceRepository.listPriceContracts({
      schoolId: input.schoolId,
      status: 'ACTIVE',
    });

    const costById = new Map<string, number>();
    for (const r of allRecipes) {
      costById.set(r.id, estimateRecipeCostPerServingVnd(r, contracts));
    }

    const lunchMains = allRecipes.filter(
      (r) => r.mealPeriod === 'Bữa trưa' && r.calories >= 350,
    );
    const lunchSoups = allRecipes.filter(
      (r) => r.mealPeriod === 'Bữa trưa' && r.calories < 350,
    );
    const snacks = allRecipes.filter((r) => r.mealPeriod === 'Bữa phụ chiều');

    const startMs = Date.parse(`${dates[0]}T00:00:00Z`);
    const prevWeekFrom = new Date(startMs - 14 * 86_400_000).toISOString().slice(0, 10);
    const prevWeekTo = new Date(startMs - 1 * 86_400_000).toISOString().slice(0, 10);
    const previousDishes = getDishNamesInRange(input.schoolId, prevWeekFrom, prevWeekTo);

    const avoidSet = new Set(input.avoidAllergens.map((a) => a.trim().toLowerCase()));
    const usedIdsThisWeek = new Set<string>();

    const candidates: Array<RecipeDto[]> = [];
    const safeMains = lunchMains.length > 0 ? lunchMains : allRecipes.slice(0, 1);
    for (const m of safeMains) {
      if (lunchSoups.length > 0 && snacks.length > 0) {
        for (const sp of lunchSoups) {
          for (const sn of snacks) {
            candidates.push([m, sp, sn]);
          }
        }
      } else if (snacks.length > 0) {
        for (const sn of snacks) {
          candidates.push([m, sn]);
        }
      } else {
        candidates.push([m]);
      }
    }

    const optimizedDays: OptimizedDayPlanDto[] = [];
    let totalPenalty = 0;

    for (let i = 0; i < dates.length; i += 1) {
      let bestCombo = candidates[0] ?? [];
      let bestScore = Number.POSITIVE_INFINITY;

      for (const combo of candidates) {
        const totalKcal = combo.reduce((s, r) => s + r.calories, 0);
        const totalP = combo.reduce((s, r) => s + r.proteinG, 0);
        const totalF = combo.reduce((s, r) => s + r.fatG, 0);
        const totalC = combo.reduce((s, r) => s + r.carbsG, 0);
        const pcts = calcMacroPcts(totalP, totalF, totalC);
        const estCost = combo.reduce((s, r) => s + (costById.get(r.id) ?? 10000), 0);

        let penalty = Math.abs(totalKcal - standard.targetKcal) * 0.45;
        if (totalKcal < standard.minKcal) penalty += (standard.minKcal - totalKcal) * 1.4;
        if (totalKcal > standard.maxKcal) penalty += (totalKcal - standard.maxKcal) * 1.4;

        if (pcts.proteinPct < standard.proteinPctMin) {
          penalty += (standard.proteinPctMin - pcts.proteinPct) * 8;
        } else if (pcts.proteinPct > standard.proteinPctMax) {
          penalty += (pcts.proteinPct - standard.proteinPctMax) * 6;
        }
        if (pcts.fatPct < standard.fatPctMin) {
          penalty += (standard.fatPctMin - pcts.fatPct) * 6;
        } else if (pcts.fatPct > standard.fatPctMax) {
          penalty += (pcts.fatPct - standard.fatPctMax) * 6;
        }

        if (input.targetBudgetVnd > 0 && estCost > input.targetBudgetVnd) {
          penalty += ((estCost - input.targetBudgetVnd) / 1000) * 14;
        }

        for (const r of combo) {
          if (usedIdsThisWeek.has(r.id)) {
            penalty += r.mealPeriod === 'Bữa trưa' ? 180 : 60;
          }
          if (previousDishes.has(r.name.trim().toLowerCase())) {
            penalty += 90;
          }
          for (const tag of r.allergenTags) {
            if (avoidSet.has(tag.trim().toLowerCase())) {
              penalty += 220;
            }
          }
        }

        if (penalty < bestScore) {
          bestScore = penalty;
          bestCombo = combo;
        }
      }

      for (const r of bestCombo) usedIdsThisWeek.add(r.id);

      const totalKcal = bestCombo.reduce((s, r) => s + r.calories, 0);
      const totalP = bestCombo.reduce((s, r) => s + r.proteinG, 0);
      const totalF = bestCombo.reduce((s, r) => s + r.fatG, 0);
      const totalC = bestCombo.reduce((s, r) => s + r.carbsG, 0);
      const pcts = calcMacroPcts(totalP, totalF, totalC);
      const estCost = bestCombo.reduce((s, r) => s + (costById.get(r.id) ?? 10000), 0);
      const allergenFlags = [
        ...new Set(bestCombo.flatMap((r) => r.allergenTags)),
      ];
      const kcalStatus: 'OK' | 'LOW' | 'HIGH' =
        totalKcal < standard.minKcal
          ? 'LOW'
          : totalKcal > standard.maxKcal
            ? 'HIGH'
            : 'OK';
      if (kcalStatus !== 'OK') totalPenalty += 6;
      if (estCost > input.targetBudgetVnd) totalPenalty += 5;

      optimizedDays.push({
        date: dates[i],
        dayLabel: WEEKDAY_LABELS[i] ?? dates[i],
        recipes: bestCombo.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          mealPeriod: r.mealPeriod,
          calories: r.calories,
          proteinG: r.proteinG,
          fatG: r.fatG,
          carbsG: r.carbsG,
          allergenTags: r.allergenTags,
          costPerServingVnd: costById.get(r.id) ?? 10000,
        })),
        totalKcal,
        proteinPct: pcts.proteinPct,
        fatPct: pcts.fatPct,
        carbPct: pcts.carbPct,
        estimatedCostVnd: estCost,
        kcalStatus,
        allergenFlags,
      });
    }

    let appliedMenusCount = 0;
    if (input.applyToPlanner && optimizedDays.length > 0) {
      const schoolRow = db
        .prepare(`SELECT student_count FROM schools WHERE id = ?`)
        .get(input.schoolId) as unknown as { student_count: number } | undefined;
      const defaultServings = schoolRow?.student_count || 500;

      db.exec('BEGIN');
      try {
        for (const day of optimizedDays) {
          const existingMenu = db
            .prepare(
              `SELECT id FROM daily_menus WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ? LIMIT 1`,
            )
            .get(input.schoolId, day.date) as unknown as { id: string } | undefined;

          let menuId: string;
          if (existingMenu) {
            menuId = existingMenu.id;
            db.prepare(`DELETE FROM meal_dishes WHERE menu_id = ?`).run(menuId);
            db.prepare(
              `UPDATE daily_menus SET status = 'DRAFT', grade_group = ?, kitchen_supervisor = ? WHERE id = ?`,
            ).run(`Khối ${standard.label} (Tối ưu BYT)`, input.actorName, menuId);
          } else {
            menuId = uid('menu');
            db.prepare(
              `INSERT INTO daily_menus (
                id, menu_date, school_id, grade_group, total_servings,
                kitchen_supervisor, sample_saved_at, dispatch_time, sample_cabinet_temp_c, status
              ) VALUES (?, ?, ?, ?, ?, ?, ?, '11:15', 3.8, 'DRAFT')`,
            ).run(
              menuId,
              `${day.date}T11:30:00`,
              input.schoolId,
              `Khối ${standard.label} (Tối ưu BYT)`,
              defaultServings,
              input.actorName,
              `${day.date}T10:45:00`,
            );
          }

          for (const rec of day.recipes) {
            const fullRecipe = allRecipes.find((r) => r.id === rec.id);
            db.prepare(
              `INSERT INTO meal_dishes (id, menu_id, name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            ).run(
              uid('dish'),
              menuId,
              rec.name,
              rec.mealPeriod,
              rec.calories,
              rec.proteinG,
              rec.carbsG,
              rec.fatG,
              fullRecipe?.imageUrl ?? '/images/meal-main.jpg',
              fullRecipe?.description ?? 'Thực đơn tối ưu theo chuẩn Bộ Y tế.',
            );
          }
          appliedMenusCount += 1;
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }

    const avg = (fn: (d: OptimizedDayPlanDto) => number) =>
      Math.round(
        (optimizedDays.reduce((s, d) => s + fn(d), 0) / Math.max(1, optimizedDays.length)) * 10,
      ) / 10;

    return {
      schoolId: input.schoolId,
      weekStartDate: dates[0],
      standard,
      targetBudgetVnd: input.targetBudgetVnd,
      avoidAllergens: input.avoidAllergens,
      appliedToPlanner: input.applyToPlanner,
      appliedMenusCount,
      averageKcal: Math.round(avg((d) => d.totalKcal)),
      averageCostPerServingVnd: Math.round(avg((d) => d.estimatedCostVnd)),
      averageProteinPct: avg((d) => d.proteinPct),
      averageFatPct: avg((d) => d.fatPct),
      averageCarbPct: avg((d) => d.carbPct),
      fitnessScore: Math.max(55, Math.min(100, 100 - totalPenalty)),
      days: optimizedDays,
    };
  },
};
