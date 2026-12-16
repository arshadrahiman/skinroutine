import React, { useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  FlaskConical,
  PauseCircle,
  Pencil,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { ClinicianConfirmModal } from '@/components/ClinicianConfirmModal';
import { Badge, Button, Card, Modal, Switch } from '@/components/ui/primitives';
import { useAppState } from '@/context/AppStateContext';
import { WEEKDAY_INITIALS, diffDays } from '@/lib/date';
import { EIGHT_WEEK_RULES, getWeekRule } from '@/lib/routine-engine';
import { cn } from '@/lib/utils';
import type { Product, ProductCategory } from '@/types/skinroutine';

export function RoutineScreen() {
  const {
    enrolment,
    products,
    todayDate,
    updateEnrolment,
    advanceWeekWithToleranceConfirmation,
    repeatCurrentWeek,
    saveProduct,
  } = useAppState();

  const [subTab, setSubTab] = useState<'schedule' | 'inventory'>('schedule');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [toleranceModalOpen, setToleranceModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [creatingProduct, setCreatingProduct] = useState(false);

  const currentRule = getWeekRule(enrolment.currentWeek);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#53605C] dark:text-[#A8BBA5]">
            Routine Planner
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">8-Week Schedule</h1>
        </div>
        <div className="flex rounded-2xl bg-[#EFEDE6] dark:bg-[#252E2C] p-1">
          <button
            type="button"
            onClick={() => setSubTab('schedule')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer',
              subTab === 'schedule'
                ? 'bg-white dark:bg-[#193E35] text-[#161B1A] dark:text-[#F6F5F0] shadow-xs'
                : 'text-[#53605C] dark:text-[#B8C4BF]',
            )}
          >
            Schedule
          </button>
          <button
            type="button"
            onClick={() => setSubTab('inventory')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer',
              subTab === 'inventory'
                ? 'bg-white dark:bg-[#193E35] text-[#161B1A] dark:text-[#F6F5F0] shadow-xs'
                : 'text-[#53605C] dark:text-[#B8C4BF]',
            )}
          >
            Products ({products.filter((p) => !p.isArchived).length})
          </button>
        </div>
      </div>

      {subTab === 'schedule' ? (
        <>
          {/* Clinician & Active Safety Controls */}
          <Card className="p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="forest">Week {enrolment.currentWeek} of 8</Badge>
                  <Badge variant="sage">{currentRule.phaseTitle}</Badge>
                </div>
                <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] mt-2 leading-relaxed">
                  {currentRule.guidance}
                </p>
                {enrolment.repeatWeekCount > 0 && (
                  <p className="text-[11px] font-medium text-[#193E35] dark:text-[#A8BBA5] mt-1">
                    Week repeated {enrolment.repeatWeekCount}× for gentle barrier adaptation.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Button
                variant="secondary"
                size="md"
                onClick={repeatCurrentWeek}
                className="w-full"
              >
                <Repeat className="h-4 w-4" />
                Repeat Week {enrolment.currentWeek}
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={enrolment.currentWeek >= 8 || !enrolment.clinicianConfirmed}
                onClick={() => setToleranceModalOpen(true)}
                className="w-full"
              >
                <Sparkles className="h-4 w-4" />
                {enrolment.currentWeek >= 8
                  ? 'Week 8 Complete'
                  : `Advance to W${enrolment.currentWeek + 1}`}
              </Button>
            </div>

            <div className="pt-2 border-t border-[#193E35]/10 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
                  <div>
                    <p className="text-xs font-bold">
                      Clinician plan:{' '}
                      {enrolment.clinicianConfirmed ? 'Confirmed' : 'Pending confirmation'}
                    </p>
                    <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                      Azelaic {enrolment.azelaicStrength} · Tretinoin {enrolment.tretinoinStrength}
                    </p>
                  </div>
                </div>
                <Button size="sm" variant="sand" onClick={() => setConfirmOpen(true)}>
                  {enrolment.clinicianConfirmed ? 'Edit' : 'Confirm'}
                </Button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <PauseCircle className="h-4 w-4 text-[#D9BE98]" />
                  <div>
                    <p className="text-xs font-bold">Pause Azelaic Acid (AM)</p>
                    <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                      Temporarily switch mornings to gentle hydration + SPF
                    </p>
                  </div>
                </div>
                <Switch
                  checked={enrolment.pauseAzelaic}
                  onCheckedChange={(checked) => updateEnrolment({ pauseAzelaic: checked })}
                  ariaLabel="Pause Azelaic Acid"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <PauseCircle className="h-4 w-4 text-[#D9BE98]" />
                  <div>
                    <p className="text-xs font-bold">Pause Tretinoin (PM)</p>
                    <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                      Convert all treatment nights into barrier recovery nights
                    </p>
                  </div>
                </div>
                <Switch
                  checked={enrolment.pauseTretinoin}
                  onCheckedChange={(checked) => updateEnrolment({ pauseTretinoin: checked })}
                  ariaLabel="Pause Tretinoin"
                />
              </div>
            </div>
          </Card>

          {/* 8-Week Matrix */}
          <Card className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CalendarRange className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
                <h2 className="text-sm font-bold">Monday – Sunday Treatment Map</h2>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#A8BBA5]" /> Azelaic
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#193E35] dark:bg-[#D9BE98]" /> Tret
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              {EIGHT_WEEK_RULES.map((rule) => {
                const isCurrent = rule.week === enrolment.currentWeek;
                const isDone = rule.week < enrolment.currentWeek;

                return (
                  <div
                    key={rule.week}
                    className={cn(
                      'rounded-2xl p-3 border transition-colors',
                      isCurrent
                        ? 'bg-[#193E35]/6 border-[#193E35]/30 dark:bg-[#A8BBA5]/10 dark:border-[#A8BBA5]/35'
                        : 'bg-[#F6F5F0]/70 border-transparent dark:bg-[#161B1A]/60',
                    )}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold">{rule.label}</span>
                        <span className="text-[11px] text-[#53605C] dark:text-[#B8C4BF]">
                          · {rule.phaseTitle}
                        </span>
                      </div>
                      {isCurrent && <Badge variant="forest">Active</Badge>}
                      {isDone && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#193E35] dark:text-[#A8BBA5]">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Done
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5">
                      {WEEKDAY_INITIALS.map((dayInitial, dayIdx) => {
                        const hasAz = rule.azelaicDays.includes(dayIdx);
                        const hasTret = rule.tretinoinDays.includes(dayIdx);

                        return (
                          <div
                            key={dayIdx}
                            className="rounded-xl bg-white dark:bg-[#1E2523] py-1.5 px-1 flex flex-col items-center border border-[#193E35]/8 dark:border-white/6"
                          >
                            <span className="text-[10px] font-bold text-[#7C8884]">
                              {dayInitial}
                            </span>
                            <div className="flex items-center gap-1 mt-1 min-h-2.5">
                              {hasAz && (
                                <span
                                  title="Azelaic acid AM"
                                  className="h-2 w-2 rounded-full bg-[#A8BBA5]"
                                />
                              )}
                              {hasTret && (
                                <span
                                  title="Tretinoin PM"
                                  className="h-2 w-2 rounded-full bg-[#193E35] dark:bg-[#D9BE98]"
                                />
                              )}
                              {!hasAz && !hasTret && (
                                <span
                                  title="Recovery"
                                  className="h-1.5 w-1.5 rounded-full bg-[#193E35]/15 dark:bg-white/15"
                                />
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      ) : (
        /* Product Inventory */
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-[#53605C] dark:text-[#B8C4BF]">
              Track strengths, purchase dates, and product expiry.
            </p>
            <Button size="sm" onClick={() => setCreatingProduct(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add product
            </Button>
          </div>

          {products
            .filter((p) => !p.isArchived)
            .map((product) => {
              const daysToExpiry = product.expiryDate
                ? diffDays(todayDate, product.expiryDate)
                : null;
              const isExpiringSoon = daysToExpiry !== null && daysToExpiry <= 30;

              return (
                <Card key={product.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-9 w-9 rounded-2xl bg-[#EFEDE6] dark:bg-[#252E2C] flex items-center justify-center shrink-0">
                        <FlaskConical className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="text-sm font-bold">{product.name}</h3>
                          {product.strength && <Badge variant="sage">{product.strength}</Badge>}
                          {product.isOptional && <Badge variant="muted">Optional</Badge>}
                          {isExpiringSoon && (
                            <Badge variant="amber">
                              {daysToExpiry! <= 0
                                ? 'Expired'
                                : `Expires in ${daysToExpiry}d`}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] mt-1 leading-relaxed">
                          {product.usageInstructions}
                        </p>
                        <div className="flex flex-wrap gap-3 mt-2 text-[11px] text-[#7C8884]">
                          {product.purchaseDate && <span>Purchased: {product.purchaseDate}</span>}
                          {product.expiryDate && <span>Expires: {product.expiryDate}</span>}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingProduct(product)}
                      className="p-2 rounded-xl text-[#53605C] hover:bg-[#193E35]/8 dark:text-[#B8C4BF] cursor-pointer"
                      aria-label={`Edit ${product.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </div>
                </Card>
              );
            })}
        </div>
      )}

      <ClinicianConfirmModal open={confirmOpen} onOpenChange={setConfirmOpen} />

      {/* Explicit Tolerance Confirmation Modal before Advancing Week */}
      <Modal
        open={toleranceModalOpen}
        onOpenChange={setToleranceModalOpen}
        title={`Advance to Week ${enrolment.currentWeek + 1}?`}
        description="Confirm your skin is tolerating the current frequency without persistent burning, rawness, or excessive peeling."
      >
        <div className="space-y-4">
          <p className="text-xs leading-relaxed text-[#53605C] dark:text-[#B8C4BF]">
            If your skin feels tight, irritated, or flaky, choose <strong>Repeat Week</strong>{' '}
            instead to give your barrier extra time.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setToleranceModalOpen(false)}>
              Stay on Week {enrolment.currentWeek}
            </Button>
            <Button
              onClick={async () => {
                await advanceWeekWithToleranceConfirmation();
                setToleranceModalOpen(false);
              }}
            >
              Confirm tolerance & advance
            </Button>
          </div>
        </div>
      </Modal>

      {/* Product Add/Edit Modal */}
      <ProductEditorModal
        product={editingProduct}
        open={Boolean(editingProduct) || creatingProduct}
        onOpenChange={(open) => {
          if (!open) {
            setEditingProduct(null);
            setCreatingProduct(false);
          }
        }}
        onSave={async (prod) => {
          await saveProduct(prod);
          setEditingProduct(null);
          setCreatingProduct(false);
        }}
      />
    </div>
  );
}

function ProductEditorModal({
  product,
  open,
  onOpenChange,
  onSave,
}: {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (product: Product) => Promise<void>;
}) {
  const [name, setName] = useState(product?.name ?? '');
  const [brand, setBrand] = useState(product?.brand ?? '');
  const [category, setCategory] = useState<ProductCategory>(product?.category ?? 'other');
  const [strength, setStrength] = useState(product?.strength ?? '');
  const [usageInstructions, setUsageInstructions] = useState(product?.usageInstructions ?? '');
  const [purchaseDate, setPurchaseDate] = useState(product?.purchaseDate ?? '');
  const [expiryDate, setExpiryDate] = useState(product?.expiryDate ?? '');
  const [isOptional, setIsOptional] = useState(product?.isOptional ?? false);

  React.useEffect(() => {
    setName(product?.name ?? '');
    setBrand(product?.brand ?? '');
    setCategory(product?.category ?? 'other');
    setStrength(product?.strength ?? '');
    setUsageInstructions(product?.usageInstructions ?? '');
    setPurchaseDate(product?.purchaseDate ?? '');
    setExpiryDate(product?.expiryDate ?? '');
    setIsOptional(product?.isOptional ?? false);
  }, [product, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSave({
      id: product?.id ?? '',
      slug: product?.slug,
      name: name.trim(),
      brand: brand.trim(),
      category,
      activeIngredient: product?.activeIngredient,
      strength: strength.trim() || undefined,
      usageInstructions: usageInstructions.trim(),
      applicationOrder: product?.applicationOrder ?? 10,
      isOptional,
      isActiveTreatment: product?.isActiveTreatment ?? category === 'treatment',
      purchaseDate: purchaseDate || undefined,
      expiryDate: expiryDate || undefined,
      openedDate: product?.openedDate,
      isArchived: false,
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={product ? 'Edit product' : 'Add skincare product'}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Product name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Brand</label>
            <input
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Strength / SPF</label>
            <input
              value={strength}
              onChange={(e) => setStrength(e.target.value)}
              placeholder="e.g. 10%, 0.025%"
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Category</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as ProductCategory)}
            className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3 text-sm"
          >
            <option value="cleanser">Cleanser</option>
            <option value="moisturiser">Moisturiser</option>
            <option value="treatment">Active Treatment</option>
            <option value="sunscreen">Sunscreen</option>
            <option value="lip_care">Lip Care</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Purchase date</label>
            <input
              type="date"
              value={purchaseDate}
              onChange={(e) => setPurchaseDate(e.target.value)}
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Expiry date</label>
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Instructions</label>
          <textarea
            rows={3}
            value={usageInstructions}
            onChange={(e) => setUsageInstructions(e.target.value)}
            className="w-full rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] p-3 text-sm"
          />
        </div>
        <label className="flex items-center gap-2 text-xs font-medium">
          <input
            type="checkbox"
            checked={isOptional}
            onChange={(e) => setIsOptional(e.target.checked)}
            className="rounded accent-[#193E35]"
          />
          Optional step
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit">Save product</Button>
        </div>
      </form>
    </Modal>
  );
}
