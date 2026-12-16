import React, { useMemo, useRef, useState } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Check,
  Columns2,
  Crosshair,
  ImagePlus,
  NotebookPen,
  ScanFace,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FaceScanCameraModal } from '@/components/FaceScanCameraModal';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { useAppState } from '@/context/AppStateContext';
import { diffDays, formatShortDate } from '@/lib/date';
import { cn } from '@/lib/utils';
import type { FaceScanAnalysis, ProgressPhoto } from '@/types/skinroutine';

type MetricKey =
  | 'dryness'
  | 'redness'
  | 'burning'
  | 'peeling'
  | 'acne'
  | 'pigmentation'
  | 'hydration';

const METRICS: Array<{ key: MetricKey; label: string; positive?: boolean }> = [
  { key: 'dryness', label: 'Dryness' },
  { key: 'redness', label: 'Redness' },
  { key: 'burning', label: 'Burning / Sting' },
  { key: 'peeling', label: 'Peeling' },
  { key: 'acne', label: 'Acne' },
  { key: 'pigmentation', label: 'Pigmentation' },
  { key: 'hydration', label: 'Hydration', positive: true },
];

export function JournalScreen({
  initialSubTab,
  autoOpenScanner,
  onScannerConsumed,
}: {
  initialSubTab?: 'checkin' | 'photos';
  autoOpenScanner?: boolean;
  onScannerConsumed?: () => void;
}) {
  const {
    todayDate,
    enrolment,
    journal,
    photos,
    saveJournalEntry,
    addProgressPhoto,
    updateProgressPhoto,
    removeProgressPhoto,
  } = useAppState();

  const [subTab, setSubTab] = useState<'checkin' | 'photos'>(initialSubTab ?? 'checkin');
  const [entryDate, setEntryDate] = useState(todayDate);

  const existingForDate = useMemo(
    () => journal.find((j) => j.entryDate === entryDate),
    [journal, entryDate],
  );

  const [scores, setScores] = useState<Record<MetricKey, number>>({
    dryness: existingForDate?.dryness ?? 0,
    redness: existingForDate?.redness ?? 0,
    burning: existingForDate?.burning ?? 0,
    peeling: existingForDate?.peeling ?? 0,
    acne: existingForDate?.acne ?? 0,
    pigmentation: existingForDate?.pigmentation ?? 0,
    hydration: existingForDate?.hydration ?? 3,
  });
  const [notes, setNotes] = useState(existingForDate?.notes ?? '');
  const [savedToast, setSavedToast] = useState(false);

  React.useEffect(() => {
    setScores({
      dryness: existingForDate?.dryness ?? 0,
      redness: existingForDate?.redness ?? 0,
      burning: existingForDate?.burning ?? 0,
      peeling: existingForDate?.peeling ?? 0,
      acne: existingForDate?.acne ?? 0,
      pigmentation: existingForDate?.pigmentation ?? 0,
      hydration: existingForDate?.hydration ?? 3,
    });
    setNotes(existingForDate?.notes ?? '');
  }, [existingForDate, entryDate]);

  // Photo & AI Face Scan state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [photoAngle, setPhotoAngle] = useState<'front' | 'left' | 'right'>('front');
  const [photoNotes, setPhotoNotes] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [inspectingPhoto, setInspectingPhoto] = useState<ProgressPhoto | null>(null);
  const [pendingScanFile, setPendingScanFile] = useState<File | null>(null);
  const [compareMode, setCompareMode] = useState<'side-by-side' | 'slider'>('side-by-side');
  const [beforeId, setBeforeId] = useState<string>('');
  const [afterId, setAfterId] = useState<string>('');
  const [splitPct, setSplitPct] = useState(50);

  React.useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  React.useEffect(() => {
    if (autoOpenScanner) {
      setSubTab('photos');
      setInspectingPhoto(null);
      setPendingScanFile(null);
      setScannerOpen(true);
      onScannerConsumed?.();
    }
  }, [autoOpenScanner, onScannerConsumed]);

  React.useEffect(() => {
    if (photos.length >= 2) {
      if (!beforeId) setBeforeId(photos[photos.length - 1].id);
      if (!afterId) setAfterId(photos[0].id);
    } else if (photos.length === 1) {
      setBeforeId(photos[0].id);
      setAfterId(photos[0].id);
    }
  }, [photos, beforeId, afterId]);

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveJournalEntry({
      entryDate,
      ...scores,
      notes: notes.trim(),
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2200);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setInspectingPhoto(null);
    setPendingScanFile(file);
    setScannerOpen(true);
    e.target.value = '';
  };

  const handleSaveAiScan = async (payload: {
    file?: File;
    angle: 'front' | 'left' | 'right';
    notes: string;
    analysis: FaceScanAnalysis;
    syncToJournal: boolean;
    existingPhoto?: ProgressPhoto;
  }) => {
    if (payload.existingPhoto) {
      await updateProgressPhoto({
        ...payload.existingPhoto,
        notes: payload.notes.trim(),
        analysis: payload.analysis,
      });
      return;
    }
    if (!payload.file) return;

    const created = await addProgressPhoto(payload.file, {
      takenOn: todayDate,
      weekNumber: enrolment.currentWeek,
      angle: payload.angle,
      notes: payload.notes.trim() || photoNotes.trim(),
      analysis: payload.analysis,
    });
    setPhotoNotes('');
    setAfterId(created.id);
    if (!beforeId) setBeforeId(created.id);

    if (payload.syncToJournal) {
      const todayExisting = journal.find((j) => j.entryDate === todayDate);
      await saveJournalEntry({
        entryDate: todayDate,
        dryness: payload.analysis.suggestedJournal.dryness,
        redness: payload.analysis.suggestedJournal.redness,
        burning: todayExisting?.burning ?? 0,
        peeling: todayExisting?.peeling ?? 0,
        acne: payload.analysis.suggestedJournal.acne,
        pigmentation: payload.analysis.suggestedJournal.pigmentation,
        hydration: payload.analysis.suggestedJournal.hydration,
        notes:
          todayExisting?.notes ||
          `AI Face Scan (${payload.analysis.overallScore}/100): ${payload.analysis.summary}`,
      });
    }
  };

  const trendData = useMemo(() => {
    return [...journal]
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate))
      .slice(-14)
      .map((j) => ({
        label: formatShortDate(j.entryDate),
        dryness: j.dryness,
        redness: j.redness,
        hydration: j.hydration,
      }));
  }, [journal]);

  const latestPhoto = photos[0];
  const daysSinceLastPhoto = latestPhoto ? diffDays(latestPhoto.takenOn, todayDate) : null;
  const beforePhoto = photos.find((p) => p.id === beforeId);
  const afterPhoto = photos.find((p) => p.id === afterId);

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-3 pt-1">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#53605C] dark:text-[#A8BBA5]">
            Skin Journal
          </p>
          <h1 className="text-2xl font-bold tracking-tight mt-0.5">Symptoms & Photos</h1>
        </div>
        <div className="flex rounded-2xl bg-[#EFEDE6] dark:bg-[#252E2C] p-1">
          <button
            type="button"
            onClick={() => setSubTab('checkin')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer',
              subTab === 'checkin'
                ? 'bg-white dark:bg-[#193E35] text-[#161B1A] dark:text-[#F6F5F0] shadow-xs'
                : 'text-[#53605C] dark:text-[#B8C4BF]',
            )}
          >
            Check-in
          </button>
          <button
            type="button"
            onClick={() => setSubTab('photos')}
            className={cn(
              'px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer',
              subTab === 'photos'
                ? 'bg-white dark:bg-[#193E35] text-[#161B1A] dark:text-[#F6F5F0] shadow-xs'
                : 'text-[#53605C] dark:text-[#B8C4BF]',
            )}
          >
            Photos ({photos.length})
          </button>
        </div>
      </div>

      {subTab === 'checkin' ? (
        <>
          <Card className="p-4">
            <form onSubmit={handleSaveEntry} className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-[#193E35] dark:text-[#A8BBA5]" />
                  <h2 className="text-sm font-bold">Daily 0–5 Skin Assessment</h2>
                </div>
                <input
                  type="date"
                  value={entryDate}
                  max={todayDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="h-8 rounded-xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-2.5 text-xs font-semibold"
                />
              </div>

              <div className="space-y-3">
                {METRICS.map((metric) => {
                  const val = scores[metric.key];
                  return (
                    <div key={metric.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold">{metric.label}</span>
                        <span className="font-bold tabular-nums text-[#193E35] dark:text-[#A8BBA5]">
                          {val} / 5
                        </span>
                      </div>
                      <div className="grid grid-cols-6 gap-1.5">
                        {[0, 1, 2, 3, 4, 5].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setScores((s) => ({ ...s, [metric.key]: n }))}
                            className={cn(
                              'h-8 rounded-xl text-xs font-bold tabular-nums transition-all cursor-pointer',
                              val === n
                                ? metric.positive
                                  ? 'bg-[#193E35] text-[#F6F5F0] dark:bg-[#A8BBA5] dark:text-[#161B1A]'
                                  : n >= 3
                                    ? 'bg-[#D9BE98] text-[#193E35]'
                                    : 'bg-[#193E35] text-[#F6F5F0] dark:bg-[#A8BBA5] dark:text-[#161B1A]'
                                : 'bg-[#EFEDE6] text-[#53605C] dark:bg-[#252E2C] dark:text-[#B8C4BF]',
                            )}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Personal notes</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="How did your skin feel after last night's routine?"
                  className="w-full rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] p-3 text-sm"
                />
              </div>

              <Button type="submit" className="w-full" size="lg">
                {savedToast ? (
                  <>
                    <Check className="h-4 w-4" /> Saved check-in
                  </>
                ) : (
                  'Save journal check-in'
                )}
              </Button>
            </form>
          </Card>

          {trendData.length > 0 && (
            <Card className="p-4">
              <h2 className="text-sm font-bold mb-1">Sensitivity & Hydration Trend</h2>
              <p className="text-[11px] text-[#53605C] dark:text-[#B8C4BF] mb-3">
                Dryness, redness vs. hydration (0–5)
              </p>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10, fill: '#7C8884' }}
                    />
                    <YAxis
                      domain={[0, 5]}
                      ticks={[0, 1, 2, 3, 4, 5]}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 10, fill: '#7C8884' }}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '14px',
                        border: 'none',
                        backgroundColor: '#193E35',
                        color: '#F6F5F0',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="hydration"
                      name="Hydration"
                      stroke="#193E35"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="dryness"
                      name="Dryness"
                      stroke="#D9BE98"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="redness"
                      name="Redness"
                      stroke="#A8BBA5"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}
        </>
      ) : (
        /* Private Photo Journal & Before/After Comparison */
        <>
          <Card className="p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold">Private Progress Photos</h2>
                <p className="text-xs text-[#53605C] dark:text-[#B8C4BF] mt-0.5">
                  {daysSinceLastPhoto === null
                    ? 'Take your baseline Week 1 photo in consistent natural lighting.'
                    : daysSinceLastPhoto >= 14
                      ? '14-day photo check-in is due today.'
                      : `Next 14-day check-in in ${14 - daysSinceLastPhoto} days.`}
                </p>
              </div>
              <Badge variant={daysSinceLastPhoto === null || daysSinceLastPhoto >= 14 ? 'sand' : 'sage'}>
                Every 14d
              </Badge>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['front', 'left', 'right'] as const).map((angle) => (
                <button
                  key={angle}
                  type="button"
                  onClick={() => setPhotoAngle(angle)}
                  className={cn(
                    'py-2 rounded-xl text-xs font-semibold capitalize cursor-pointer border transition-colors',
                    photoAngle === angle
                      ? 'bg-[#193E35] text-[#F6F5F0] border-[#193E35] dark:bg-[#A8BBA5] dark:text-[#161B1A]'
                      : 'bg-[#F6F5F0] dark:bg-[#161B1A] border-[#193E35]/10 text-[#53605C] dark:text-[#B8C4BF]',
                  )}
                >
                  {angle} view
                </button>
              ))}
            </div>

            <input
              type="text"
              value={photoNotes}
              onChange={(e) => setPhotoNotes(e.target.value)}
              placeholder="Optional lighting / skin note (e.g. Morning window light)"
              className="w-full h-10 rounded-2xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-3 text-xs"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />

            <div className="grid grid-cols-1 gap-2">
              <Button
                type="button"
                size="lg"
                className="w-full justify-between px-4"
                onClick={() => {
                  setInspectingPhoto(null);
                  setPendingScanFile(null);
                  setScannerOpen(true);
                }}
              >
                <span className="inline-flex items-center gap-2">
                  <ScanFace className="h-4.5 w-4.5" />
                  Launch AI Face Scan Camera
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-bold">
                  <Sparkles className="h-3 w-3" /> Spot Click
                </span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                size="md"
                className="w-full"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                Upload photo for AI spot analysis
              </Button>
            </div>
          </Card>

          {latestPhoto?.analysis && (
            <Card className="p-4 space-y-2.5 bg-gradient-to-br from-[#193E35] to-[#122D27] text-[#F6F5F0] border-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#D9BE98]" />
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A8BBA5]">
                      Latest AI Face Telemetry · W{latestPhoto.weekNumber}
                    </p>
                    <p className="text-sm font-bold">
                      Skin Score {latestPhoto.analysis.overallScore}/100
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="sand"
                  onClick={() => {
                    setPendingScanFile(null);
                    setInspectingPhoto(latestPhoto);
                    setScannerOpen(true);
                  }}
                >
                  <Crosshair className="h-3.5 w-3.5" /> Inspect Spots
                </Button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 text-center pt-1">
                {(
                  [
                    ['Clarity', latestPhoto.analysis.metrics.clarity],
                    ['Calm', latestPhoto.analysis.metrics.calmness],
                    ['Evenness', latestPhoto.analysis.metrics.evenness],
                    ['Hydration', latestPhoto.analysis.metrics.hydration],
                  ] as const
                ).map(([label, val]) => (
                  <div key={label} className="rounded-xl bg-white/10 py-1.5 px-1">
                    <p className="text-[10px] text-[#A8BBA5]">{label}</p>
                    <p className="text-xs font-bold tabular-nums">{val}%</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Before & After Comparison */}
          {photos.length >= 1 && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Before & After Comparison</h2>
                <div className="flex rounded-xl bg-[#EFEDE6] dark:bg-[#252E2C] p-0.5">
                  <button
                    type="button"
                    onClick={() => setCompareMode('side-by-side')}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer',
                      compareMode === 'side-by-side'
                        ? 'bg-white dark:bg-[#193E35] shadow-xs'
                        : 'text-[#53605C] dark:text-[#B8C4BF]',
                    )}
                  >
                    <Columns2 className="h-3 w-3" /> Side
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompareMode('slider')}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer',
                      compareMode === 'slider'
                        ? 'bg-white dark:bg-[#193E35] shadow-xs'
                        : 'text-[#53605C] dark:text-[#B8C4BF]',
                    )}
                  >
                    <SlidersHorizontal className="h-3 w-3" /> Split
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#7C8884] mb-1">
                    Before
                  </label>
                  <select
                    value={beforeId}
                    onChange={(e) => setBeforeId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-2 text-xs"
                  >
                    {photos.map((p) => (
                      <option key={p.id} value={p.id}>
                        W{p.weekNumber} · {p.takenOn} ({p.angle})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#7C8884] mb-1">
                    After
                  </label>
                  <select
                    value={afterId}
                    onChange={(e) => setAfterId(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#193E35]/15 dark:border-white/15 bg-[#F6F5F0] dark:bg-[#161B1A] px-2 text-xs"
                  >
                    {photos.map((p) => (
                      <option key={p.id} value={p.id}>
                        W{p.weekNumber} · {p.takenOn} ({p.angle})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {beforePhoto && afterPhoto && compareMode === 'side-by-side' ? (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: 'Before', photo: beforePhoto },
                    { label: 'After', photo: afterPhoto },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#EFEDE6] dark:bg-[#161B1A]">
                        <img
                          src={item.photo.signedUrl || item.photo.localDataUrl}
                          alt={`${item.label} week ${item.photo.weekNumber}`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute bottom-2 left-2 rounded-full bg-[#161B1A]/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {item.label} · W{item.photo.weekNumber}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : beforePhoto && afterPhoto ? (
                <div className="space-y-2">
                  <div className="relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#EFEDE6] dark:bg-[#161B1A]">
                    <img
                      src={afterPhoto.signedUrl || afterPhoto.localDataUrl}
                      alt="After"
                      className="absolute inset-0 h-full w-full object-cover"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                    >
                      <img
                        src={beforePhoto.signedUrl || beforePhoto.localDataUrl}
                        alt="Before"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-white shadow-md"
                      style={{ left: `${splitPct}%` }}
                    />
                    <span className="absolute top-2 left-2 rounded-full bg-[#161B1A]/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Before · W{beforePhoto.weekNumber}
                    </span>
                    <span className="absolute top-2 right-2 rounded-full bg-[#193E35]/85 px-2 py-0.5 text-[10px] font-semibold text-white">
                      After · W{afterPhoto.weekNumber}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPct}
                    onChange={(e) => setSplitPct(Number(e.target.value))}
                    className="w-full accent-[#193E35]"
                  />
                </div>
              ) : null}
            </Card>
          )}

          {/* Photo Timeline Gallery */}
          {photos.length > 0 && (
            <Card className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold">Saved Progress Timeline</h3>
                <span className="text-[11px] text-[#7C8884]">Tap photo for Spot Inspector</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {photos.map((photo) => (
                  <div
                    key={photo.id}
                    className="group relative aspect-square rounded-2xl overflow-hidden bg-[#EFEDE6] dark:bg-[#161B1A]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPendingScanFile(null);
                        setInspectingPhoto(photo);
                        setScannerOpen(true);
                      }}
                      className="h-full w-full block cursor-pointer"
                    >
                      <img
                        src={photo.signedUrl || photo.localDataUrl}
                        alt={`Week ${photo.weekNumber}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                    {photo.analysis && (
                      <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-full bg-[#193E35]/88 border border-[#A8BBA5]/40 px-1.5 py-0.5 text-[9px] font-bold text-[#F6F5F0]">
                        AI {photo.analysis.overallScore}
                      </span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-1.5">
                      <p className="text-[10px] font-bold text-white">
                        W{photo.weekNumber} · {photo.angle}
                      </p>
                      <p className="text-[9px] text-white/80">{photo.takenOn}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeProgressPhoto(photo)}
                      aria-label="Delete photo"
                      className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      <FaceScanCameraModal
        open={scannerOpen}
        onClose={() => {
          setScannerOpen(false);
          setInspectingPhoto(null);
          setPendingScanFile(null);
        }}
        initialAngle={photoAngle}
        inspectPhoto={inspectingPhoto}
        initialFile={pendingScanFile}
        onSaveScan={handleSaveAiScan}
      />
    </div>
  );
}
