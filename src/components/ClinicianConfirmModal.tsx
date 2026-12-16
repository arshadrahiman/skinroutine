import React, { useState } from 'react';
import { ShieldCheck, AlertCircle } from 'lucide-react';
import { Button, Modal } from '@/components/ui/primitives';
import { useAppState } from '@/context/AppStateContext';

export function ClinicianConfirmModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { enrolment, confirmClinicianPlan } = useAppState();
  const [azelaicStrength, setAzelaicStrength] = useState(enrolment.azelaicStrength || '10%');
  const [tretinoinStrength, setTretinoinStrength] = useState(
    enrolment.tretinoinStrength || '0.025%',
  );
  const [approvedChecked, setApprovedChecked] = useState(enrolment.clinicianConfirmed);
  const [saving, setSaving] = useState(false);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvedChecked) return;
    setSaving(true);
    try {
      await confirmClinicianPlan(azelaicStrength.trim(), tretinoinStrength.trim());
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Confirm prescription & strengths"
      description="Active treatment schedules stay paused until you verify your clinician-approved strengths."
    >
      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="rounded-2xl bg-[#D9BE98]/25 dark:bg-[#D9BE98]/15 p-3.5 text-xs text-[#193E35] dark:text-[#E8D4B7] flex gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <p>
            SkinRoutine never increases treatment frequency automatically. You control week
            progression based on how your skin feels.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#53605C] dark:text-[#B8C4BF] mb-1.5">
            Azelaic Acid strength
          </label>
          <select
            value={azelaicStrength}
            onChange={(e) => setAzelaicStrength(e.target.value)}
            className="w-full h-11 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#193E35]"
          >
            <option value="10%">10% (Gentle / OTC)</option>
            <option value="15%">15% (Gel / Prescription)</option>
            <option value="20%">20% (Cream / Prescription)</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#53605C] dark:text-[#B8C4BF] mb-1.5">
            Tretinoin strength
          </label>
          <select
            value={tretinoinStrength}
            onChange={(e) => setTretinoinStrength(e.target.value)}
            className="w-full h-11 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-white dark:bg-[#161B1A] px-3.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#193E35]"
          >
            <option value="0.025%">0.025% (Starter strength)</option>
            <option value="0.05%">0.05% (Intermediate strength)</option>
            <option value="0.1%">0.1% (High strength)</option>
          </select>
        </div>

        <label className="flex items-start gap-3 rounded-2xl border border-[#193E35]/12 dark:border-white/12 bg-white dark:bg-[#161B1A] p-3.5 cursor-pointer">
          <input
            type="checkbox"
            checked={approvedChecked}
            onChange={(e) => setApprovedChecked(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded accent-[#193E35]"
          />
          <span className="text-xs leading-relaxed text-[#161B1A] dark:text-[#F6F5F0]">
            I confirm these medication strengths and the 8-week gradual introduction schedule have
            been reviewed and approved by my dermatologist or clinician.
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Keep paused
          </Button>
          <Button type="submit" disabled={!approvedChecked || saving}>
            <ShieldCheck className="h-4 w-4" />
            {saving ? 'Activating…' : 'Confirm & Activate'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
