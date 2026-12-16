export type ThemeMode = 'light' | 'dark' | 'system';

export type TabId = 'today' | 'routine' | 'progress' | 'journal' | 'settings';

export type RoutinePeriod = 'am' | 'pm';

export type StepStatus = 'pending' | 'completed' | 'skipped';

export type ProductCategory =
  | 'cleanser'
  | 'moisturiser'
  | 'treatment'
  | 'sunscreen'
  | 'lip_care'
  | 'other';

export interface UserProfile {
  id: string;
  displayName: string;
  timezone: string;
  themeMode: ThemeMode;
  onboardingCompleted: boolean;
}

export interface Product {
  id: string;
  slug?: string;
  name: string;
  brand: string;
  category: ProductCategory;
  activeIngredient?: string;
  strength?: string;
  usageInstructions: string;
  applicationOrder: number;
  isOptional: boolean;
  isActiveTreatment: boolean;
  purchaseDate?: string;
  expiryDate?: string;
  openedDate?: string;
  isArchived: boolean;
}

export interface ProgrammeEnrolment {
  id: string;
  programmeName: string;
  startDate: string; // YYYY-MM-DD
  currentWeek: number; // 1..8
  weekStartedOn: string; // YYYY-MM-DD
  totalWeeks: number;
  clinicianConfirmed: boolean;
  clinicianConfirmedAt?: string;
  azelaicStrength: string;
  tretinoinStrength: string;
  toleranceConfirmedUpToWeek: number;
  pauseAzelaic: boolean;
  pauseTretinoin: boolean;
  repeatWeekCount: number;
  status: 'active' | 'paused' | 'completed';
}

export interface RoutineStepDefinition {
  stepKey: string;
  period: RoutinePeriod;
  order: number;
  productSlug?: string;
  productId?: string;
  title: string;
  instructions: string;
  isOptional: boolean;
  isActiveTreatment: boolean;
}

export interface DailyPlan {
  date: string; // YYYY-MM-DD
  weekNumber: number;
  weekdayIndex: number; // 0=Mon .. 6=Sun
  weekdayLabel: string;
  isAzelaicDay: boolean;
  isTretinoinNight: boolean;
  isRecoveryNight: boolean;
  activesGatedByConfirmation: boolean;
  amSubtitle: string;
  pmSubtitle: string;
  amSteps: RoutineStepDefinition[];
  pmSteps: RoutineStepDefinition[];
}

export interface CompletionLog {
  id: string;
  routineDate: string; // YYYY-MM-DD
  period: RoutinePeriod;
  stepKey: string;
  stepTitle: string;
  productId?: string;
  status: StepStatus;
  completedAt?: string; // ISO timestamp
  clientUpdatedAt: string; // ISO timestamp
}

export interface SkinJournalEntry {
  id: string;
  entryDate: string; // YYYY-MM-DD
  dryness: number; // 0..5
  redness: number; // 0..5
  burning: number; // 0..5
  peeling: number; // 0..5
  acne: number; // 0..5
  pigmentation: number; // 0..5
  hydration: number; // 0..5
  notes: string;
  updatedAt: string;
}

export interface FaceSpotPin {
  id: string;
  x: number; // 0..100 percentage
  y: number; // 0..100 percentage
  zone: string;
  label: string;
  severity: 'low' | 'moderate' | 'elevated';
  rednessScore: number; // 0..100 (higher = more redness)
  pigmentationScore: number; // 0..100 (higher = more uneven pigment)
  textureScore: number; // 0..100 (higher = smoother texture)
  hydrationScore: number; // 0..100 (higher = better hydration radiance)
  tip: string;
  isUserSpot?: boolean;
}

export interface FaceScanAnalysis {
  overallScore: number; // 0..100
  lightingQuality: 'optimal' | 'dim' | 'bright';
  metrics: {
    clarity: number; // 0..100
    calmness: number; // 0..100
    evenness: number; // 0..100
    hydration: number; // 0..100
  };
  suggestedJournal: {
    dryness: number; // 0..5
    redness: number; // 0..5
    acne: number; // 0..5
    pigmentation: number; // 0..5
    hydration: number; // 0..5
  };
  spots: FaceSpotPin[];
  summary: string;
  scannedAt: string;
}

export interface ProgressPhoto {
  id: string;
  takenOn: string; // YYYY-MM-DD
  weekNumber: number;
  angle: 'front' | 'left' | 'right';
  storagePath?: string;
  localDataUrl?: string;
  signedUrl?: string;
  notes: string;
  analysis?: FaceScanAnalysis;
  createdAt: string;
}

export interface NotificationPreferences {
  morningEnabled: boolean;
  morningTime: string; // HH:mm
  eveningEnabled: boolean;
  eveningTime: string; // HH:mm
  sunscreenEnabled: boolean;
  sunscreenTime: string; // HH:mm
  progressPhotoEnabled: boolean;
  progressPhotoIntervalDays: number;
  weeklyReviewEnabled: boolean;
  weeklyReviewDay: number; // 0=Sun..6=Sat
  skipIfCompleted: boolean;
  timezone: string;
  lastPhotoRemindedOn?: string;
}

export interface SyncMutation {
  id: string;
  entity:
    | 'profile'
    | 'product'
    | 'enrolment'
    | 'completion_log'
    | 'skin_journal'
    | 'progress_photo'
    | 'notification_preferences';
  action: 'upsert' | 'delete';
  payload: unknown;
  createdAt: string;
}

export interface RoutineStepOverride {
  amBasic?: RoutineStepDefinition[];
  amAzelaic?: RoutineStepDefinition[];
  pmRecovery?: RoutineStepDefinition[];
  pmTretinoin?: RoutineStepDefinition[];
}
