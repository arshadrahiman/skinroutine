import type {
  DailyPlan,
  Product,
  ProgrammeEnrolment,
  RoutineStepDefinition,
  RoutineStepOverride,
} from '@/types/skinroutine';
import { WEEKDAY_SHORT, getMondayFirstWeekday } from '@/lib/date';

export interface WeekScheduleRule {
  week: number;
  label: string;
  phaseTitle: string;
  azelaicDays: number[]; // 0=Mon..6=Sun
  tretinoinDays: number[]; // 0=Mon..6=Sun
  guidance: string;
}

/**
 * Eight-Week Routine Engine Schedule (Monday = 0 .. Sunday = 6):
 * - Week 1–2: Azelaic acid Mon (0) & Sun (6). Tretinoin Thu (3).
 * - Week 3: Azelaic acid Mon (0) & Thu (3). Tretinoin Wed (2) & Sat (5).
 * - Week 4: Azelaic acid Mon (0) & Fri (4). Tretinoin Wed (2) & Sun (6).
 * - Week 5–8: Azelaic acid Mon (0), Tue (1), Thu (3), Fri (4), Sun (6). Tretinoin Wed (2) & Sat (5).
 */
export const EIGHT_WEEK_RULES: WeekScheduleRule[] = [
  {
    week: 1,
    label: 'Week 1',
    phaseTitle: 'Build tolerance',
    azelaicDays: [0, 6],
    tretinoinDays: [3],
    guidance: 'Focus on barrier comfort while introducing gentle low-frequency actives.',
  },
  {
    week: 2,
    label: 'Week 2',
    phaseTitle: 'Build tolerance',
    azelaicDays: [0, 6],
    tretinoinDays: [3],
    guidance: 'Maintain steady rhythm and watch for dryness or tightness before advancing.',
  },
  {
    week: 3,
    label: 'Week 3',
    phaseTitle: 'Gentle progression',
    azelaicDays: [0, 3],
    tretinoinDays: [2, 5],
    guidance: 'Stepping up to two Tretinoin nights with buffer-seal moisturising.',
  },
  {
    week: 4,
    label: 'Week 4',
    phaseTitle: 'Balanced adaptation',
    azelaicDays: [0, 4],
    tretinoinDays: [2, 6],
    guidance: 'Spacing Azelaic acid and Tretinoin across the week for calm adaptation.',
  },
  {
    week: 5,
    label: 'Week 5',
    phaseTitle: 'Steady maintenance',
    azelaicDays: [0, 1, 3, 4, 6],
    tretinoinDays: [2, 5],
    guidance: 'Consistent five-morning Azelaic schedule paired with two Tretinoin nights.',
  },
  {
    week: 6,
    label: 'Week 6',
    phaseTitle: 'Steady maintenance',
    azelaicDays: [0, 1, 3, 4, 6],
    tretinoinDays: [2, 5],
    guidance: 'Prioritise morning SPF50+ and soothing barrier hydration on recovery nights.',
  },
  {
    week: 7,
    label: 'Week 7',
    phaseTitle: 'Steady maintenance',
    azelaicDays: [0, 1, 3, 4, 6],
    tretinoinDays: [2, 5],
    guidance: 'Keep active application pea-sized; pause anytime if stinging occurs.',
  },
  {
    week: 8,
    label: 'Week 8',
    phaseTitle: 'Consolidation',
    azelaicDays: [0, 1, 3, 4, 6],
    tretinoinDays: [2, 5],
    guidance: 'Complete the 8-week cycle and compare your Week 1 vs Week 8 progress photos.',
  },
];

export function getWeekRule(weekNumber: number): WeekScheduleRule {
  const clamped = Math.max(1, Math.min(8, weekNumber));
  return EIGHT_WEEK_RULES[clamped - 1];
}

function findProduct(products: Product[], slug: string): Product | undefined {
  return products.find((p) => p.slug === slug && !p.isArchived);
}

export function buildDefaultAmSteps(
  products: Product[],
  includeAzelaic: boolean,
  azelaicStrength = '10%',
): RoutineStepDefinition[] {
  const cleanser = findProduct(products, 'cetaphil-cleanser');
  const azelaic = findProduct(products, 'azelaic-acid');
  const radiance = findProduct(products, 'cetaphil-radiance');
  const spf = findProduct(products, 'boj-spf');
  const lipSpf = findProduct(products, 'dermdoc-lip-spf');

  const steps: RoutineStepDefinition[] = [
    {
      stepKey: 'am-cleanser',
      period: 'am',
      order: 1,
      productSlug: 'cetaphil-cleanser',
      productId: cleanser?.id,
      title: 'Cetaphil Gentle Cleanser',
      instructions:
        cleanser?.usageInstructions || 'Gentle cleanse with lukewarm water and pat dry.',
      isOptional: false,
      isActiveTreatment: false,
    },
  ];

  if (includeAzelaic) {
    steps.push({
      stepKey: 'am-azelaic',
      period: 'am',
      order: 2,
      productSlug: 'azelaic-acid',
      productId: azelaic?.id,
      title: `Azelaic Acid (${azelaic?.strength || azelaicStrength})`,
      instructions:
        azelaic?.usageInstructions ||
        'Apply a pea-sized thin layer to dry skin. Avoid eye corners and nostrils.',
      isOptional: false,
      isActiveTreatment: true,
    });
  }

  steps.push(
    {
      stepKey: 'am-radiance',
      period: 'am',
      order: includeAzelaic ? 3 : 2,
      productSlug: 'cetaphil-radiance',
      productId: radiance?.id,
      title: 'Cetaphil Radiance Moisturiser',
      instructions:
        radiance?.usageInstructions || 'Apply evenly over face and neck to hydrate skin.',
      isOptional: false,
      isActiveTreatment: false,
    },
    {
      stepKey: 'am-spf',
      period: 'am',
      order: includeAzelaic ? 4 : 3,
      productSlug: 'boj-spf',
      productId: spf?.id,
      title: 'BOJ Aqua-Fresh SPF50+',
      instructions:
        spf?.usageInstructions ||
        'Apply two finger-lengths evenly over face, ears, and neck 15 minutes before sun.',
      isOptional: false,
      isActiveTreatment: false,
    },
    {
      stepKey: 'am-lip-spf',
      period: 'am',
      order: includeAzelaic ? 5 : 4,
      productSlug: 'dermdoc-lip-spf',
      productId: lipSpf?.id,
      title: 'DermDoc SPF50 Lip Balm',
      instructions:
        lipSpf?.usageInstructions || 'Apply generously to protect lips from UV exposure.',
      isOptional: false,
      isActiveTreatment: false,
    },
  );

  return steps;
}

export function buildDefaultPmSteps(
  products: Product[],
  includeTretinoin: boolean,
  tretinoinStrength = '0.025%',
): RoutineStepDefinition[] {
  const cleanser = findProduct(products, 'cetaphil-cleanser');
  const althea = findProduct(products, 'dr-althea-345');
  const tret = findProduct(products, 'tretinoin');
  const vaseline = findProduct(products, 'vaseline-lip');
  const laneige = findProduct(products, 'laneige-lip-mask');

  if (!includeTretinoin) {
    return [
      {
        stepKey: 'pm-cleanser',
        period: 'pm',
        order: 1,
        productSlug: 'cetaphil-cleanser',
        productId: cleanser?.id,
        title: 'Cetaphil Gentle Cleanser',
        instructions:
          cleanser?.usageInstructions || 'Cleanse gently to remove sunscreen and daily buildup.',
        isOptional: false,
        isActiveTreatment: false,
      },
      {
        stepKey: 'pm-althea-recovery',
        period: 'pm',
        order: 2,
        productSlug: 'dr-althea-345',
        productId: althea?.id,
        title: 'Dr. Althea 345 Relief Cream',
        instructions:
          althea?.usageInstructions ||
          'Apply a generous soothing layer to nourish and repair the skin barrier.',
        isOptional: false,
        isActiveTreatment: false,
      },
      {
        stepKey: 'pm-vaseline-lip',
        period: 'pm',
        order: 3,
        productSlug: 'vaseline-lip',
        productId: vaseline?.id,
        title: 'Vaseline Lip Therapy Pink',
        instructions: vaseline?.usageInstructions || 'Seal lip hydration overnight.',
        isOptional: false,
        isActiveTreatment: false,
      },
      {
        stepKey: 'pm-laneige-lip',
        period: 'pm',
        order: 4,
        productSlug: 'laneige-lip-mask',
        productId: laneige?.id,
        title: 'Laneige Lip Sleeping Mask',
        instructions: laneige?.usageInstructions || 'Optional intensive overnight lip care.',
        isOptional: true,
        isActiveTreatment: false,
      },
    ];
  }

  return [
    {
      stepKey: 'pm-cleanser',
      period: 'pm',
      order: 1,
      productSlug: 'cetaphil-cleanser',
      productId: cleanser?.id,
      title: 'Cetaphil Gentle Cleanser',
      instructions: 'Cleanse gently and wait 10–15 minutes until skin is completely dry.',
      isOptional: false,
      isActiveTreatment: false,
    },
    {
      stepKey: 'pm-althea-buffer',
      period: 'pm',
      order: 2,
      productSlug: 'dr-althea-345',
      productId: althea?.id,
      title: 'Dr. Althea 345 Relief Cream (Buffer)',
      instructions: 'Apply a thin soothing buffer layer before Tretinoin.',
      isOptional: false,
      isActiveTreatment: false,
    },
    {
      stepKey: 'pm-tretinoin',
      period: 'pm',
      order: 3,
      productSlug: 'tretinoin',
      productId: tret?.id,
      title: `Tretinoin (${tret?.strength || tretinoinStrength})`,
      instructions:
        tret?.usageInstructions ||
        'Use a pea-sized dot evenly over dry buffered skin. Avoid eyes, nostrils, and lip corners.',
      isOptional: false,
      isActiveTreatment: true,
    },
    {
      stepKey: 'pm-althea-seal',
      period: 'pm',
      order: 4,
      productSlug: 'dr-althea-345',
      productId: althea?.id,
      title: 'Dr. Althea 345 Relief Cream (Seal)',
      instructions: 'Apply a second comforting layer to seal moisture (sandwich method).',
      isOptional: false,
      isActiveTreatment: false,
    },
    {
      stepKey: 'pm-vaseline-lip',
      period: 'pm',
      order: 5,
      productSlug: 'vaseline-lip',
      productId: vaseline?.id,
      title: 'Vaseline Lip Therapy Pink',
      instructions: 'Protect lip borders and seal overnight moisture.',
      isOptional: false,
      isActiveTreatment: false,
    },
    {
      stepKey: 'pm-laneige-lip',
      period: 'pm',
      order: 6,
      productSlug: 'laneige-lip-mask',
      productId: laneige?.id,
      title: 'Laneige Lip Sleeping Mask',
      instructions: laneige?.usageInstructions || 'Optional intensive overnight lip care.',
      isOptional: true,
      isActiveTreatment: false,
    },
  ];
}

/**
 * Generates the AM/PM routine plan for any given date and enrolment state.
 * Enforces:
 * - Clinician confirmation gate before activating Azelaic Acid & Tretinoin
 * - No automatic escalation past toleranceConfirmedUpToWeek
 * - Pause switches for Azelaic Acid and Tretinoin
 */
export function resolveDailyPlan(
  dateStr: string,
  enrolment: ProgrammeEnrolment,
  products: Product[],
  overrides: RoutineStepOverride = {},
): DailyPlan {
  const effectiveWeek = Math.min(enrolment.currentWeek, enrolment.toleranceConfirmedUpToWeek || 1);
  const rule = getWeekRule(effectiveWeek);
  const weekdayIndex = getMondayFirstWeekday(dateStr);

  const scheduledAzelaic = rule.azelaicDays.includes(weekdayIndex);
  const scheduledTretinoin = rule.tretinoinDays.includes(weekdayIndex);

  const activesAllowed = enrolment.clinicianConfirmed && enrolment.status === 'active';
  const isAzelaicDay = activesAllowed && !enrolment.pauseAzelaic && scheduledAzelaic;
  const isTretinoinNight = activesAllowed && !enrolment.pauseTretinoin && scheduledTretinoin;
  const isRecoveryNight = !isTretinoinNight;

  const amSteps =
    (isAzelaicDay ? overrides.amAzelaic : overrides.amBasic) ??
    buildDefaultAmSteps(products, isAzelaicDay, enrolment.azelaicStrength);

  const pmSteps =
    (isTretinoinNight ? overrides.pmTretinoin : overrides.pmRecovery) ??
    buildDefaultPmSteps(products, isTretinoinNight, enrolment.tretinoinStrength);

  return {
    date: dateStr,
    weekNumber: effectiveWeek,
    weekdayIndex,
    weekdayLabel: WEEKDAY_SHORT[weekdayIndex],
    isAzelaicDay,
    isTretinoinNight,
    isRecoveryNight,
    activesGatedByConfirmation: !enrolment.clinicianConfirmed && (scheduledAzelaic || scheduledTretinoin),
    amSubtitle: isAzelaicDay ? 'Protection & Azelaic care' : 'Protection & hydration',
    pmSubtitle: isTretinoinNight ? 'Tretinoin treatment night' : 'Recovery night',
    amSteps,
    pmSteps,
  };
}

export function canAdvanceToNextWeek(enrolment: ProgrammeEnrolment): boolean {
  return enrolment.currentWeek < 8 && enrolment.clinicianConfirmed;
}

export function getContextualSkinInsight(
  plan: DailyPlan,
  enrolment: ProgrammeEnrolment,
  latestJournal?: { dryness: number; redness: number; burning: number; peeling: number },
): { title: string; body: string; tone: 'calm' | 'caution' | 'celebrate' } {
  if (!enrolment.clinicianConfirmed) {
    return {
      title: 'Confirm clinician plan first',
      body: 'Active treatments (Azelaic acid & Tretinoin) stay paused until you confirm your prescribed strengths and clinician approval.',
      tone: 'caution',
    };
  }

  if (
    latestJournal &&
    (latestJournal.burning >= 3 || latestJournal.peeling >= 3 || latestJournal.redness >= 4)
  ) {
    return {
      title: 'Prioritise barrier recovery',
      body: 'Your recent journal notes elevated sensitivity. Consider pausing actives or repeating your current week until calm.',
      tone: 'caution',
    };
  }

  if (plan.isTretinoinNight) {
    return {
      title: 'Tretinoin sandwich method',
      body: 'Wait until skin is completely dry after cleansing, then buffer before and seal after with Dr. Althea 345 Relief Cream.',
      tone: 'calm',
    };
  }

  if (plan.isAzelaicDay) {
    return {
      title: 'Morning treatment & UV shield',
      body: 'Pair Azelaic acid with generous BOJ Aqua-Fresh SPF50+ protection to keep tone calm and even.',
      tone: 'calm',
    };
  }

  return {
    title: 'Recovery builds resilience',
    body: 'Focus on consistency, not intensity. Allow your skin time to adapt.',
    tone: 'calm',
  };
}
