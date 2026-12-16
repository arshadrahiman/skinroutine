import type {
  NotificationPreferences,
  Product,
  ProgrammeEnrolment,
  RoutineStepOverride,
  UserProfile,
} from '@/types/skinroutine';
import { getLocalDateString } from '@/lib/date';

export const DEFAULT_TIMEZONE = import.meta.env.VITE_APP_TIMEZONE || 'Asia/Kolkata';

export function createDefaultProfile(displayName = 'Arshad'): UserProfile {
  return {
    id: 'local-user',
    displayName,
    timezone: DEFAULT_TIMEZONE,
    themeMode: 'system',
    onboardingCompleted: false,
  };
}

export function createDefaultEnrolment(today = getLocalDateString(DEFAULT_TIMEZONE)): ProgrammeEnrolment {
  return {
    id: 'local-enrolment',
    programmeName: '8-Week Tolerance & Glow',
    startDate: today,
    currentWeek: 1,
    weekStartedOn: today,
    totalWeeks: 8,
    clinicianConfirmed: false,
    azelaicStrength: '10%',
    tretinoinStrength: '0.025%',
    toleranceConfirmedUpToWeek: 1,
    pauseAzelaic: false,
    pauseTretinoin: false,
    repeatWeekCount: 0,
    status: 'active',
  };
}

export function createDefaultNotificationPreferences(): NotificationPreferences {
  return {
    morningEnabled: true,
    morningTime: '07:00',
    eveningEnabled: true,
    eveningTime: '21:30',
    sunscreenEnabled: false,
    sunscreenTime: '12:00',
    progressPhotoEnabled: true,
    progressPhotoIntervalDays: 14,
    weeklyReviewEnabled: true,
    weeklyReviewDay: 0, // Sunday
    skipIfCompleted: true,
    timezone: DEFAULT_TIMEZONE,
  };
}

export const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 'prod-cetaphil-cleanser',
    slug: 'cetaphil-cleanser',
    name: 'Cetaphil Gentle Skin Cleanser',
    brand: 'Cetaphil',
    category: 'cleanser',
    usageInstructions:
      'Massage gently onto damp skin for 30–45 seconds, rinse with lukewarm water, and pat dry softly.',
    applicationOrder: 1,
    isOptional: false,
    isActiveTreatment: false,
    isArchived: false,
  },
  {
    id: 'prod-azelaic-acid',
    slug: 'azelaic-acid',
    name: 'Azelaic Acid',
    brand: 'Clinical Treatment',
    category: 'treatment',
    activeIngredient: 'Azelaic Acid',
    strength: '10%',
    usageInstructions:
      'Apply a pea-sized thin layer to dry skin on scheduled AM treatment days. Avoid eye corners and nostrils.',
    applicationOrder: 2,
    isOptional: false,
    isActiveTreatment: true,
    isArchived: false,
  },
  {
    id: 'prod-cetaphil-radiance',
    slug: 'cetaphil-radiance',
    name: 'Cetaphil Bright Healthy Radiance Moisturiser',
    brand: 'Cetaphil',
    category: 'moisturiser',
    activeIngredient: 'Niacinamide',
    usageInstructions:
      'Smooth an even layer across face and neck to support skin tone and lock in hydration.',
    applicationOrder: 3,
    isOptional: false,
    isActiveTreatment: false,
    isArchived: false,
  },
  {
    id: 'prod-boj-spf',
    slug: 'boj-spf',
    name: 'Beauty of Joseon Aqua-Fresh SPF50+ PA++++',
    brand: 'Beauty of Joseon',
    category: 'sunscreen',
    activeIngredient: 'Rice Seed Water & UV Filters',
    strength: 'SPF50+ PA++++',
    usageInstructions:
      'Apply two finger-lengths evenly over face, ears, and neck 15 minutes before sun exposure.',
    applicationOrder: 4,
    isOptional: false,
    isActiveTreatment: false,
    isArchived: false,
  },
  {
    id: 'prod-dermdoc-lip',
    slug: 'dermdoc-lip-spf',
    name: 'DermDoc 1% Hyaluronic Acid + 1% Ceramide SPF50 PA+++ Lip Balm',
    brand: 'DermDoc',
    category: 'lip_care',
    activeIngredient: '1% HA + 1% Ceramide + SPF50',
    strength: 'SPF50 PA+++',
    usageInstructions: 'Swipe generously over lips every morning and reapply midday.',
    applicationOrder: 5,
    isOptional: false,
    isActiveTreatment: false,
    isArchived: false,
  },
  {
    id: 'prod-dr-althea-345',
    slug: 'dr-althea-345',
    name: 'Dr. Althea 345 Relief Cream',
    brand: 'Dr. Althea',
    category: 'moisturiser',
    activeIngredient: 'Resveratrol, Niacinamide & Panthenol',
    usageInstructions:
      'Barrier recovery cream. On Tretinoin nights, use as both buffer before and seal after Tretinoin.',
    applicationOrder: 2,
    isOptional: false,
    isActiveTreatment: false,
    isArchived: false,
  },
  {
    id: 'prod-tretinoin',
    slug: 'tretinoin',
    name: 'Tretinoin',
    brand: 'Clinical Treatment',
    category: 'treatment',
    activeIngredient: 'Tretinoin',
    strength: '0.025%',
    usageInstructions:
      'Wait until skin is completely dry. Apply a pea-sized dot evenly over buffer cream; avoid eyes, nostrils, and lip corners.',
    applicationOrder: 3,
    isOptional: false,
    isActiveTreatment: true,
    isArchived: false,
  },
  {
    id: 'prod-vaseline-lip',
    slug: 'vaseline-lip',
    name: 'Vaseline Pink Lip Therapy',
    brand: 'Vaseline',
    category: 'lip_care',
    activeIngredient: 'Petrolatum',
    usageInstructions:
      'Apply generously to seal lip moisture overnight and protect lip borders from active migration.',
    applicationOrder: 5,
    isOptional: false,
    isActiveTreatment: false,
    isArchived: false,
  },
  {
    id: 'prod-laneige-lip',
    slug: 'laneige-lip-mask',
    name: 'Laneige Lip Sleeping Mask',
    brand: 'Laneige',
    category: 'lip_care',
    activeIngredient: 'Berry Fruit Complex & Vitamin C',
    usageInstructions: 'Optional overnight intensive lip mask when lips feel dry or chapped.',
    applicationOrder: 6,
    isOptional: true,
    isActiveTreatment: false,
    isArchived: false,
  },
];

export const DEFAULT_STEP_OVERRIDES: RoutineStepOverride = {};
