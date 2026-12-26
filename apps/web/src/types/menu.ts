export interface IngredientOrigin {
  id: string;
  batchId?: string | null;
  name: string;
  originFarm: string;
  batchCode: string;
  verifiedStandard: string;
}

export interface MealNutrition {
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface MealDish {
  id: string;
  name: string;
  mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
  calories: number;
  imageUrl: string;
  nutrition: MealNutrition;
  description: string;
  ingredients: readonly IngredientOrigin[];
}

export interface AiMealReview {
  status: 'PASS' | 'REVIEW_NEEDED';
  confidence: number;
  totalCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  traceabilityCoveragePercent: number;
  imageVerified: boolean;
  summary: string;
  warnings: readonly string[];
  analyzedAt: string;
}

export interface DailyMenu {
  id: string;
  date: string;
  schoolId?: string;
  schoolName: string;
  gradeGroup: string;
  totalServings: number;
  kitchenSupervisor: string;
  sampleSavedAt: string;
  dispatchTime?: string;
  sampleCabinetTempC?: number | null;
  mealPhotoUrl?: string;
  aiMealReview?: AiMealReview | null;
  status?: 'DRAFT' | 'PUBLISHED';
  dishes: readonly MealDish[];
}

export interface ParentNotification {
  id: string;
  schoolId?: string;
  title: string;
  message: string;
  createdAt: string;
  severity: 'INFO' | 'GOOD' | 'ALERT';
  isRead?: boolean;
}

export interface ParentFeedbackRecord {
  id: string;
  menuId: string;
  parentUserId?: string | null;
  parentName: string;
  rating: number;
  comment: string;
  replyText?: string | null;
  repliedBy?: string | null;
  repliedAt?: string | null;
  createdAt: string;
}

export interface StudentRecord {
  id: string;
  studentCode: string;
  fullName: string;
  schoolId: string;
  schoolName: string;
  className: string;
  gradeGroup: string;
  parentUserId: string | null;
  parentName: string | null;
  allergens: readonly string[];
  dietaryNotes: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface MenuAllergyAlert {
  studentId: string;
  studentName: string;
  className: string;
  dishId: string;
  dishName: string;
  matchedAllergens: readonly string[];
}

export interface ParentPortalPayload {
  availableDates?: readonly string[];
  menu: DailyMenu | null;
  notifications: readonly ParentNotification[];
  feedbacks: readonly ParentFeedbackRecord[];
  children?: readonly StudentRecord[];
  allergyAlerts?: readonly MenuAllergyAlert[];
}

export interface ParentFeedbackPayload {
  menuId: string;
  rating: number;
  comment: string;
  parentName?: string;
}
