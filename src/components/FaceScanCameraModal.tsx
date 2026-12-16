import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Crosshair,
  Eye,
  ImagePlus,
  RotateCcw,
  ScanFace,
  Sparkles,
  Sun,
  SwitchCamera,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import {
  analyzeLiveFrame,
  analyzeSpotRegion,
  runFullFaceScan,
  type LiveFrameTelemetry,
  type PixelGrid,
} from '@/lib/face-analysis';
import { triggerHaptic } from '@/lib/push';
import { cn } from '@/lib/utils';
import type { FaceScanAnalysis, FaceSpotPin, ProgressPhoto } from '@/types/skinroutine';

type CameraPhase = 'live' | 'scanning' | 'results';
type OverlayMode = 'full' | 'pins' | 'clean';

interface FaceScanCameraModalProps {
  open: boolean;
  onClose: () => void;
  initialAngle?: 'front' | 'left' | 'right';
  inspectPhoto?: ProgressPhoto | null;
  initialFile?: File | null;
  onSaveScan: (payload: {
    file?: File;
    angle: 'front' | 'left' | 'right';
    notes: string;
    analysis: FaceScanAnalysis;
    syncToJournal: boolean;
    existingPhoto?: ProgressPhoto;
  }) => Promise<void>;
}

const SCAN_STAGES = [
  'Calibrating skin tone baseline…',
  'Mapping 5 facial biometric zones…',
  'Measuring erythema, pigment & texture…',
  'Compiling AI routine telemetry…',
];

function drawCoverToCanvas(
  source: HTMLVideoElement | HTMLImageElement,
  canvas: HTMLCanvasElement,
  mirror: boolean,
): void {
  const srcW =
    source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const srcH =
    source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!srcW || !srcH) return;

  const targetW = canvas.width;
  const targetH = canvas.height;
  const targetRatio = targetW / targetH;
  const srcRatio = srcW / srcH;

  let cropW = srcW;
  let cropH = srcH;
  let cropX = 0;
  let cropY = 0;

  if (srcRatio > targetRatio) {
    cropW = srcH * targetRatio;
    cropX = (srcW - cropW) / 2;
  } else {
    cropH = srcW / targetRatio;
    cropY = (srcH - cropH) / 2;
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, targetW, targetH);
  if (mirror) {
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, targetW, targetH);
  ctx.restore();
}

function getPixelGridFromCanvas(canvas: HTMLCanvasElement): PixelGrid | null {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: imgData.width, height: imgData.height, data: imgData.data };
}

function dataUrlToCanvas(src: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 960;
      drawCoverToCanvas(img, canvas, false);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('Failed to load image for analysis'));
    img.src = src;
  });
}

function canvasToJpegFile(canvas: HTMLCanvasElement, filename: string): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode captured frame'));
          return;
        }
        resolve(new File([blob], filename, { type: 'image/jpeg' }));
      },
      'image/jpeg',
      0.88,
    );
  });
}

export function FaceScanCameraModal({
  open,
  onClose,
  initialAngle = 'front',
  inspectPhoto = null,
  initialFile = null,
  onSaveScan,
}: FaceScanCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);

  const [phase, setPhase] = useState<CameraPhase>('live');
  const [angle, setAngle] = useState<'front' | 'left' | 'right'>(initialAngle);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [telemetry, setTelemetry] = useState<LiveFrameTelemetry>({
    luminance: 135,
    lightingQuality: 'optimal',
    sharpness: 78,
    centerBalance: 86,
    readyToScan: true,
    guidance: 'Center face inside the biometric guide or tap any spot',
  });

  const [liveSpots, setLiveSpots] = useState<FaceSpotPin[]>([]);
  const [selectedLiveSpot, setSelectedLiveSpot] = useState<FaceSpotPin | null>(null);

  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);
  const [scanStageIdx, setScanStageIdx] = useState(0);
  const [analysis, setAnalysis] = useState<FaceScanAnalysis | null>(null);
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('full');
  const [notes, setNotes] = useState('');
  const [syncToJournal, setSyncToJournal] = useState(true);
  const [saving, setSaving] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera API unavailable in this browser. Upload or capture via device picker.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 1600 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setCameraReady(true);
    } catch {
      setCameraError('Camera permission denied or unavailable. Use Upload Photo to run AI Face Scan.');
    }
  }, [facingMode, stopCamera]);

  const runScanOnCanvas = useCallback(
    async (
      canvas: HTMLCanvasElement,
      targetAngle: 'front' | 'left' | 'right',
      seedPoints: Array<{ x: number; y: number }>,
    ) => {
      captureCanvasRef.current = canvas;
      const previewUrl = canvas.toDataURL('image/jpeg', 0.9);
      setCapturedUrl(previewUrl);
      setPhase('scanning');
      setScanStageIdx(0);
      triggerHaptic(15);

      const grid = getPixelGridFromCanvas(canvas);
      const computed = grid
        ? runFullFaceScan(grid, targetAngle, seedPoints)
        : null;

      let stage = 0;
      const stageTimer = window.setInterval(() => {
        stage += 1;
        if (stage < SCAN_STAGES.length) setScanStageIdx(stage);
      }, 280);

      window.setTimeout(() => {
        window.clearInterval(stageTimer);
        if (computed) {
          setAnalysis(computed);
          const priority =
            computed.spots.find((s) => s.isUserSpot) ??
            computed.spots.find((s) => s.severity !== 'low') ??
            computed.spots[0];
          setSelectedSpotId(priority?.id ?? null);
        }
        setPhase('results');
        triggerHaptic(20);
      }, 1150);
    },
    [],
  );

  // Initialize modal state when opened
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    setAngle(inspectPhoto?.angle ?? initialAngle);
    setNotes(inspectPhoto?.notes ?? '');
    setLiveSpots([]);
    setSelectedLiveSpot(null);
    setOverlayMode('full');
    setSyncToJournal(!inspectPhoto);

    if (inspectPhoto) {
      stopCamera();
      const src = inspectPhoto.signedUrl || inspectPhoto.localDataUrl;
      if (src) {
        setCapturedUrl(src);
        dataUrlToCanvas(src)
          .then((canvas) => {
            captureCanvasRef.current = canvas;
            if (inspectPhoto.analysis) {
              setAnalysis(inspectPhoto.analysis);
              setSelectedSpotId(inspectPhoto.analysis.spots[0]?.id ?? null);
              setPhase('results');
            } else {
              void runScanOnCanvas(canvas, inspectPhoto.angle, []);
            }
          })
          .catch(() => {
            setPhase('results');
          });
      }
      return;
    }

    if (initialFile) {
      stopCamera();
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result);
        dataUrlToCanvas(src)
          .then((canvas) => runScanOnCanvas(canvas, initialAngle, []))
          .catch(() => setPhase('live'));
      };
      reader.readAsDataURL(initialFile);
      return;
    }

    setCapturedUrl(null);
    setAnalysis(null);
    setSelectedSpotId(null);
    setPhase('live');
    void startCamera();

    return () => {
      stopCamera();
    };
  }, [open, inspectPhoto, initialFile, initialAngle, startCamera, stopCamera, runScanOnCanvas]);

  // Live telemetry sampler (~240ms) while camera is running
  useEffect(() => {
    if (!open || phase !== 'live' || !cameraReady) return;

    if (!liveCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = 180;
      c.height = 240;
      liveCanvasRef.current = c;
    }

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = liveCanvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;
      drawCoverToCanvas(video, canvas, facingMode === 'user');
      const grid = getPixelGridFromCanvas(canvas);
      if (grid) {
        setTelemetry(analyzeLiveFrame(grid));
      }
    }, 240);

    return () => window.clearInterval(timer);
  }, [open, phase, cameraReady, facingMode]);

  const handleViewportTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = viewportRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;

    if (phase === 'live') {
      const video = videoRef.current;
      let spot: FaceSpotPin | null = null;
      if (video && video.readyState >= 2) {
        if (!liveCanvasRef.current) {
          const c = document.createElement('canvas');
          c.width = 240;
          c.height = 320;
          liveCanvasRef.current = c;
        }
        drawCoverToCanvas(video, liveCanvasRef.current, facingMode === 'user');
        const grid = getPixelGridFromCanvas(liveCanvasRef.current);
        if (grid) {
          spot = analyzeSpotRegion(grid, xPct, yPct, angle, {
            id: `live-${Date.now().toString(36)}`,
            isUserSpot: true,
          });
        }
      }
      if (!spot) {
        const emptyGrid: PixelGrid = { width: 100, height: 100, data: new Uint8ClampedArray(100 * 100 * 4).fill(165) };
        spot = analyzeSpotRegion(emptyGrid, xPct, yPct, angle, {
          id: `live-${Date.now().toString(36)}`,
          isUserSpot: true,
        });
      }
      triggerHaptic(10);
      setLiveSpots((prev) => [...prev.slice(-4), spot!]);
      setSelectedLiveSpot(spot);
      return;
    }

    if (phase === 'results' && captureCanvasRef.current && analysis) {
      const grid = getPixelGridFromCanvas(captureCanvasRef.current);
      if (!grid) return;
      const newSpot = analyzeSpotRegion(grid, xPct, yPct, angle, {
        id: `spot-${Date.now().toString(36)}`,
        isUserSpot: true,
      });
      triggerHaptic(12);
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              spots: [...prev.spots, newSpot],
            }
          : prev,
      );
      setSelectedSpotId(newSpot.id);
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.readyState < 2) return;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 960;
    drawCoverToCanvas(video, canvas, facingMode === 'user');
    stopCamera();
    void runScanOnCanvas(
      canvas,
      angle,
      liveSpots.map((s) => ({ x: s.x, y: s.y })),
    );
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCamera();
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      dataUrlToCanvas(src)
        .then((canvas) =>
          runScanOnCanvas(
            canvas,
            angle,
            liveSpots.map((s) => ({ x: s.x, y: s.y })),
          ),
        )
        .catch(() => undefined);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRetake = () => {
    setCapturedUrl(null);
    setAnalysis(null);
    setSelectedSpotId(null);
    setLiveSpots([]);
    setSelectedLiveSpot(null);
    setPhase('live');
    void startCamera();
  };

  const handleRemoveSpot = (spotId: string) => {
    if (!analysis) return;
    const remaining = analysis.spots.filter((s) => s.id !== spotId);
    setAnalysis({ ...analysis, spots: remaining });
    if (selectedSpotId === spotId) {
      setSelectedSpotId(remaining[0]?.id ?? null);
    }
  };

  const handleConfirmSave = async () => {
    if (!analysis) return;
    setSaving(true);
    try {
      if (inspectPhoto) {
        await onSaveScan({
          angle,
          notes,
          analysis,
          syncToJournal: false,
          existingPhoto: inspectPhoto,
        });
      } else if (captureCanvasRef.current) {
        const file = await canvasToJpegFile(
          captureCanvasRef.current,
          `skinroutine-scan-${Date.now()}.jpg`,
        );
        await onSaveScan({
          file,
          angle,
          notes,
          analysis,
          syncToJournal,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const selectedSpot = useMemo(
    () => analysis?.spots.find((s) => s.id === selectedSpotId) ?? analysis?.spots[0] ?? null,
    [analysis, selectedSpotId],
  );

  if (!open) return null;

  const zoneMeshPoints =
    angle === 'left'
      ? [
          { x: 46, y: 24 },
          { x: 58, y: 55 },
          { x: 35, y: 52 },
          { x: 64, y: 69 },
          { x: 46, y: 77 },
        ]
      : angle === 'right'
        ? [
            { x: 54, y: 24 },
            { x: 42, y: 55 },
            { x: 65, y: 52 },
            { x: 36, y: 69 },
            { x: 54, y: 77 },
          ]
        : [
            { x: 50, y: 24 },
            { x: 34, y: 54 },
            { x: 50, y: 52 },
            { x: 66, y: 54 },
            { x: 50, y: 77 },
          ];

  return (
    <div className="fixed inset-0 z-50 bg-[#070B0A] text-[#F6F5F0] flex flex-col overflow-hidden">
      {/* Top Diagnostic HUD Bar */}
      <header className="safe-top px-4 pt-3 pb-2 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 to-transparent z-20 shrink-0">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onClose();
          }}
          aria-label="Close AI camera"
          className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 rounded-full bg-[#121C1A]/90 border border-[#A8BBA5]/25 px-3 py-1 backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-[#6EE7B7] animate-pulse" />
          <span className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#D8EDE4]">
            {inspectPhoto ? 'AI Spot Inspector' : 'AI Skin Scan'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {phase === 'live' && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload photo for AI scan"
              className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/18 flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
            </button>
          )}
          {phase === 'results' && (
            <button
              type="button"
              onClick={() =>
                setOverlayMode((m) => (m === 'full' ? 'pins' : m === 'pins' ? 'clean' : 'full'))
              }
              className="h-9 px-3 rounded-full bg-white/10 hover:bg-white/18 flex items-center gap-1.5 text-[11px] font-semibold backdrop-blur-md transition-colors cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 text-[#A8BBA5]" />
              {overlayMode === 'full' ? 'HUD' : overlayMode === 'pins' ? 'Pins' : 'Clean'}
            </button>
          )}
        </div>
      </header>

      {/* Angle Selector + Live Telemetry Strip */}
      {phase === 'live' && (
        <div className="px-4 pb-2 flex flex-col items-center gap-2 z-20 shrink-0">
          <div className="flex items-center gap-1 rounded-full bg-white/8 p-1 border border-white/10">
            {(['front', 'left', 'right'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setAngle(a)}
                className={cn(
                  'px-3 py-1 rounded-full text-[11px] font-semibold capitalize transition-all cursor-pointer',
                  angle === a
                    ? 'bg-[#A8BBA5] text-[#0B1210]'
                    : 'text-[#B8C4BF] hover:text-white',
                )}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-semibold">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 border backdrop-blur-md',
                telemetry.lightingQuality === 'optimal'
                  ? 'bg-[#193E35]/70 border-[#6EE7B7]/35 text-[#A7F3D0]'
                  : 'bg-amber-500/20 border-amber-400/40 text-amber-200',
              )}
            >
              <Sun className="h-3 w-3" />
              {telemetry.lightingQuality === 'optimal'
                ? 'Optimal Light'
                : telemetry.lightingQuality === 'dim'
                  ? 'Low Light'
                  : 'High Glare'}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 bg-white/8 border border-white/12 text-[#D8EDE4]">
              <Crosshair className="h-3 w-3 text-[#A8BBA5]" />
              Focus {telemetry.sharpness}%
            </span>
            <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 bg-white/8 border border-white/12 text-[#D8EDE4]">
              <ScanFace className="h-3 w-3 text-[#A8BBA5]" />
              Spot Tap Ready
            </span>
          </div>
        </div>
      )}

      {/* Main Scrollable Viewport + Results */}
      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="mx-auto max-w-md space-y-3">
          {/* Interactive 3:4 Camera / Scan Frame */}
          <div
            ref={viewportRef}
            onClick={handleViewportTap}
            className={cn(
              'relative mx-auto w-full max-w-[360px] aspect-[3/4] rounded-[30px] overflow-hidden bg-[#0E1513] border shadow-[0_20px_60px_-15px_rgba(0,0,0,0.85)] select-none',
              phase === 'live' && telemetry.readyToScan
                ? 'border-[#6EE7B7]/45'
                : 'border-[#A8BBA5]/25',
              (phase === 'live' || phase === 'results') && 'cursor-crosshair',
            )}
          >
            {/* Live Video Stream */}
            {phase === 'live' && !cameraError && (
              <video
                ref={videoRef}
                playsInline
                muted
                autoPlay
                className={cn(
                  'absolute inset-0 h-full w-full object-cover',
                  facingMode === 'user' && 'scale-x-[-1]',
                )}
              />
            )}

            {/* Camera Unavailable Fallback */}
            {phase === 'live' && cameraError && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#111A18] to-[#080C0B]"
              >
                <div className="h-14 w-14 rounded-3xl bg-[#193E35]/60 border border-[#A8BBA5]/30 flex items-center justify-center mb-3">
                  <AlertCircle className="h-7 w-7 text-[#D9BE98]" />
                </div>
                <p className="text-sm font-bold text-[#F6F5F0]">Camera Access Needed</p>
                <p className="text-xs text-[#9AA8A3] mt-1.5 leading-relaxed">{cameraError}</p>
                <div className="flex flex-col gap-2 w-full mt-5">
                  <Button
                    type="button"
                    size="md"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full bg-[#A8BBA5] text-[#0E1513] hover:bg-[#95AC92]"
                  >
                    <ImagePlus className="h-4 w-4" /> Upload / Take Photo to Scan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void startCamera()}
                    className="text-[#B8C4BF]"
                  >
                    Retry Live Camera
                  </Button>
                </div>
              </div>
            )}

            {/* Captured Image */}
            {phase !== 'live' && capturedUrl && (
              <img
                src={capturedUrl}
                alt="AI face scan capture"
                className="absolute inset-0 h-full w-full object-cover"
              />
            )}

            {/* Vignette around oval for biometric focus */}
            {(phase !== 'results' || overlayMode === 'full') && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 56% 64% at 50% 48%, transparent 56%, rgba(5, 10, 9, 0.52) 100%)',
                }}
              />
            )}

            {/* AI Biometric HUD SVG Overlay */}
            {(phase !== 'results' || overlayMode === 'full') && (
              <svg
                viewBox="0 0 300 400"
                className="pointer-events-none absolute inset-0 h-full w-full"
                aria-hidden="true"
              >
                {/* Corner Reticle Brackets */}
                <g stroke="#A8BBA5" strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.88">
                  <path d="M22 46 L22 22 L46 22" />
                  <path d="M254 22 L278 22 L278 46" />
                  <path d="M22 354 L22 378 L46 378" />
                  <path d="M254 378 L278 378 L278 354" />
                </g>

                {/* Biometric Face Oval Contour */}
                <ellipse
                  cx={angle === 'left' ? 142 : angle === 'right' ? 158 : 150}
                  cy="192"
                  rx={angle === 'front' ? 92 : 82}
                  ry="124"
                  fill="none"
                  stroke={telemetry.readyToScan || phase !== 'live' ? '#6EE7B7' : '#D9BE98'}
                  strokeWidth="1.5"
                  strokeDasharray="6 6"
                  opacity="0.72"
                />

                {/* Calibration Tick Marks */}
                <g stroke="#A8BBA5" strokeWidth="1" opacity="0.45">
                  <line x1="150" y1="54" x2="150" y2="66" />
                  <line x1="150" y1="318" x2="150" y2="330" />
                  <line x1="44" y1="192" x2="56" y2="192" />
                  <line x1="244" y1="192" x2="256" y2="192" />
                </g>

                {/* Triangulated Facial Zone Mesh */}
                <g stroke="#6EE7B7" strokeWidth="0.9" opacity="0.38">
                  <line
                    x1={zoneMeshPoints[0].x * 3}
                    y1={zoneMeshPoints[0].y * 4}
                    x2={zoneMeshPoints[1].x * 3}
                    y2={zoneMeshPoints[1].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[0].x * 3}
                    y1={zoneMeshPoints[0].y * 4}
                    x2={zoneMeshPoints[3].x * 3}
                    y2={zoneMeshPoints[3].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[1].x * 3}
                    y1={zoneMeshPoints[1].y * 4}
                    x2={zoneMeshPoints[2].x * 3}
                    y2={zoneMeshPoints[2].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[2].x * 3}
                    y1={zoneMeshPoints[2].y * 4}
                    x2={zoneMeshPoints[3].x * 3}
                    y2={zoneMeshPoints[3].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[1].x * 3}
                    y1={zoneMeshPoints[1].y * 4}
                    x2={zoneMeshPoints[4].x * 3}
                    y2={zoneMeshPoints[4].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[3].x * 3}
                    y1={zoneMeshPoints[3].y * 4}
                    x2={zoneMeshPoints[4].x * 3}
                    y2={zoneMeshPoints[4].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[0].x * 3}
                    y1={zoneMeshPoints[0].y * 4}
                    x2={zoneMeshPoints[2].x * 3}
                    y2={zoneMeshPoints[2].y * 4}
                  />
                  <line
                    x1={zoneMeshPoints[2].x * 3}
                    y1={zoneMeshPoints[2].y * 4}
                    x2={zoneMeshPoints[4].x * 3}
                    y2={zoneMeshPoints[4].y * 4}
                  />
                </g>

                {phase === 'live' &&
                  zoneMeshPoints.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x * 3}
                      cy={pt.y * 4}
                      r="3"
                      fill="#6EE7B7"
                      opacity="0.7"
                    />
                  ))}
              </svg>
            )}

            {/* Animated Laser Scan Beam */}
            {phase === 'scanning' && (
              <>
                <motion.div
                  initial={{ top: '6%' }}
                  animate={{ top: ['6%', '92%', '12%'] }}
                  transition={{ duration: 1.1, ease: 'easeInOut' }}
                  className="pointer-events-none absolute inset-x-4 h-1 bg-gradient-to-r from-transparent via-[#6EE7B7] to-transparent shadow-[0_0_24px_6px_rgba(110,231,183,0.75)]"
                />
                <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-2xl bg-black/75 border border-[#6EE7B7]/35 px-3 py-2 backdrop-blur-md flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#6EE7B7] animate-spin" />
                    <span className="text-xs font-semibold text-[#D8EDE4]">
                      {SCAN_STAGES[scanStageIdx]}
                    </span>
                  </div>
                  <span className="text-[11px] font-bold tabular-nums text-[#6EE7B7]">
                    {Math.min(99, (scanStageIdx + 1) * 24)}%
                  </span>
                </div>
              </>
            )}

            {/* Live Spot-Click Target Reticles */}
            {phase === 'live' &&
              liveSpots.map((spot, idx) => {
                const isSelected = selectedLiveSpot?.id === spot.id;
                return (
                  <motion.div
                    key={spot.id}
                    initial={{ scale: 1.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                  >
                    <div
                      className={cn(
                        'relative h-9 w-9 rounded-full border-2 flex items-center justify-center',
                        isSelected
                          ? 'border-[#6EE7B7] bg-[#6EE7B7]/15 shadow-[0_0_16px_rgba(110,231,183,0.7)]'
                          : 'border-[#D9BE98] bg-[#D9BE98]/10',
                      )}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                      <span className="absolute -top-2 -right-2 h-4 min-w-4 px-1 rounded-full bg-[#193E35] border border-[#6EE7B7]/60 text-[9px] font-bold flex items-center justify-center text-white">
                        {idx + 1}
                      </span>
                    </div>
                  </motion.div>
                );
              })}

            {/* Captured Analysis Interactive Spot Pins */}
            {phase === 'results' &&
              analysis &&
              overlayMode !== 'clean' &&
              analysis.spots.map((spot, idx) => {
                const active = selectedSpot?.id === spot.id;
                const colorClass =
                  spot.severity === 'elevated'
                    ? 'border-rose-400 bg-rose-500/25 text-rose-100'
                    : spot.severity === 'moderate'
                      ? 'border-[#D9BE98] bg-[#D9BE98]/25 text-[#FDE68A]'
                      : 'border-[#6EE7B7] bg-[#193E35]/60 text-[#A7F3D0]';
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic(8);
                      setSelectedSpotId(spot.id);
                    }}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    aria-label={`Inspect ${spot.zone}`}
                    className={cn(
                      'absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 flex items-center justify-center transition-transform cursor-pointer',
                      spot.isUserSpot ? 'h-8 w-8' : 'h-6 w-6',
                      colorClass,
                      active && 'scale-125 ring-4 ring-white/35 z-10',
                    )}
                  >
                    {spot.isUserSpot ? (
                      <span className="text-[10px] font-bold">
                        S{idx + 1}
                      </span>
                    ) : (
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    )}
                  </button>
                );
              })}

            {/* Live Spot Floating Mini Telemetry Chip */}
            {phase === 'live' && selectedLiveSpot && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-x-3 bottom-3 rounded-2xl bg-black/78 border border-[#6EE7B7]/35 p-2.5 backdrop-blur-md flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                    Spot Lock · {selectedLiveSpot.zone}
                  </p>
                  <p className="text-xs font-semibold text-white truncate">
                    {selectedLiveSpot.label} · Redness {selectedLiveSpot.rednessScore}% · Smoothness{' '}
                    {selectedLiveSpot.textureScore}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLiveSpots([]);
                    setSelectedLiveSpot(null);
                  }}
                  className="shrink-0 rounded-xl bg-white/10 px-2 py-1 text-[10px] font-semibold text-[#D8EDE4] hover:bg-white/20 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}

            {/* Tap-to-inspect badge in Results mode */}
            {phase === 'results' && overlayMode !== 'clean' && (
              <div className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/65 border border-white/15 px-2.5 py-1 text-[10px] font-semibold text-[#D8EDE4] backdrop-blur-md flex items-center gap-1">
                <Crosshair className="h-3 w-3 text-[#6EE7B7]" />
                Tap any spot on face
              </div>
            )}
          </div>

          {/* Live Camera Controls */}
          {phase === 'live' && (
            <div className="space-y-3 pt-1">
              <p className="text-center text-xs text-[#B8C4BF]">{telemetry.guidance}</p>

              <div className="flex items-center justify-center gap-6">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#B8C4BF] hover:text-white cursor-pointer"
                >
                  <span className="h-11 w-11 rounded-2xl bg-white/10 border border-white/12 flex items-center justify-center">
                    <ImagePlus className="h-5 w-5" />
                  </span>
                  Upload
                </button>

                <button
                  type="button"
                  onClick={handleCapture}
                  disabled={!cameraReady}
                  aria-label="Capture and run AI face scan"
                  className="relative h-20 w-20 rounded-full p-1.5 border-2 border-[#6EE7B7]/80 bg-[#193E35]/40 disabled:opacity-40 transition-transform active:scale-95 cursor-pointer shadow-[0_0_28px_rgba(110,231,183,0.28)]"
                >
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-[#F6F5F0] text-[#193E35]">
                    <ScanFace className="h-7 w-7" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))
                  }
                  className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#B8C4BF] hover:text-white cursor-pointer"
                >
                  <span className="h-11 w-11 rounded-2xl bg-white/10 border border-white/12 flex items-center justify-center">
                    <SwitchCamera className="h-5 w-5" />
                  </span>
                  Flip
                </button>
              </div>
            </div>
          )}

          {/* Diagnostic Analysis Results Drawer */}
          <AnimatePresence>
            {phase === 'results' && analysis && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-3"
              >
                {/* Overall AI Skin Score + 4 Metrics */}
                <div className="rounded-3xl bg-[#111917] border border-[#A8BBA5]/20 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-[#193E35] to-[#0E241E] border border-[#6EE7B7]/40 flex flex-col items-center justify-center shrink-0">
                        <span className="text-lg font-bold tabular-nums text-[#6EE7B7] leading-none">
                          {analysis.overallScore}
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-[#A8BBA5] mt-0.5">
                          Score
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Sparkles className="h-3.5 w-3.5 text-[#6EE7B7]" />
                          <h2 className="text-sm font-bold text-[#F6F5F0]">
                            AI Skin Telemetry
                          </h2>
                        </div>
                        <p className="text-[11px] text-[#B8C4BF] mt-0.5 leading-snug">
                          {analysis.summary}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    {(
                      [
                        ['Clarity', analysis.metrics.clarity],
                        ['Calmness', analysis.metrics.calmness],
                        ['Evenness', analysis.metrics.evenness],
                        ['Hydration', analysis.metrics.hydration],
                      ] as const
                    ).map(([label, val]) => (
                      <div key={label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#B8C4BF] font-medium">{label}</span>
                          <span className="font-bold tabular-nums text-[#F6F5F0]">{val}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#A8BBA5] to-[#6EE7B7]"
                            style={{ width: `${val}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Selected Spot-Click Diagnostic Card */}
                {selectedSpot && (
                  <div className="rounded-3xl bg-[#111917] border border-[#A8BBA5]/20 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                            {selectedSpot.isUserSpot ? 'Custom Spot Pin' : 'Zone Pin'} ·{' '}
                            {selectedSpot.zone}
                          </span>
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase',
                              selectedSpot.severity === 'elevated'
                                ? 'bg-rose-500/20 text-rose-200'
                                : selectedSpot.severity === 'moderate'
                                  ? 'bg-[#D9BE98]/25 text-[#FDE68A]'
                                  : 'bg-[#6EE7B7]/20 text-[#A7F3D0]',
                            )}
                          >
                            {selectedSpot.severity}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-white mt-0.5">
                          {selectedSpot.label}
                        </h3>
                      </div>

                      {selectedSpot.isUserSpot && (
                        <button
                          type="button"
                          onClick={() => handleRemoveSpot(selectedSpot.id)}
                          aria-label="Remove spot pin"
                          className="h-7 w-7 rounded-full bg-white/8 hover:bg-rose-500/25 flex items-center justify-center text-[#B8C4BF] hover:text-rose-200 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center">
                      {[
                        ['Redness', `${selectedSpot.rednessScore}%`],
                        ['Pigment', `${selectedSpot.pigmentationScore}%`],
                        ['Smooth', `${selectedSpot.textureScore}%`],
                        ['Hydration', `${selectedSpot.hydrationScore}%`],
                      ].map(([k, v]) => (
                        <div
                          key={k}
                          className="rounded-2xl bg-white/6 border border-white/8 py-2 px-1"
                        >
                          <p className="text-[10px] text-[#9AA8A3]">{k}</p>
                          <p className="text-xs font-bold tabular-nums text-white mt-0.5">{v}</p>
                        </div>
                      ))}
                    </div>

                    <p className="text-xs text-[#D8EDE4] bg-[#193E35]/45 border border-[#A8BBA5]/20 rounded-2xl p-3 leading-relaxed">
                      {selectedSpot.tip}
                    </p>
                  </div>
                )}

                {/* Notes, Journal Auto-Sync & Save CTA */}
                <div className="rounded-3xl bg-[#111917] border border-[#A8BBA5]/20 p-4 space-y-3">
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Add lighting or skin note (optional)"
                    className="w-full h-10 rounded-2xl border border-white/15 bg-[#0A0F0E] px-3 text-xs text-white placeholder:text-[#7C8884]"
                  />

                  {!inspectPhoto && (
                    <label className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 px-3 py-2.5 cursor-pointer">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Sync estimates to Today&apos;s 0–5 Journal
                        </p>
                        <p className="text-[10px] text-[#9AA8A3]">
                          Hydration {analysis.suggestedJournal.hydration}/5 · Redness{' '}
                          {analysis.suggestedJournal.redness}/5 · Acne{' '}
                          {analysis.suggestedJournal.acne}/5
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={syncToJournal}
                        onChange={(e) => setSyncToJournal(e.target.checked)}
                        className="h-4 w-4 accent-[#6EE7B7]"
                      />
                    </label>
                  )}

                  <div className="flex items-center gap-2">
                    {!inspectPhoto && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="lg"
                        onClick={handleRetake}
                        className="bg-white/10 text-white hover:bg-white/18"
                      >
                        <RotateCcw className="h-4 w-4" /> Retake
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="lg"
                      disabled={saving}
                      onClick={handleConfirmSave}
                      className="flex-1 bg-[#6EE7B7] text-[#071510] hover:bg-[#52D9A5]"
                    >
                      <Check className="h-4 w-4" />
                      {saving
                        ? 'Saving…'
                        : inspectPhoto
                          ? 'Save Updated Spot Pins'
                          : 'Save AI Scan Photo'}
                    </Button>
                  </div>

                  <p className="text-[10px] text-center text-[#7C8884]">
                    On-device cosmetic telemetry for routine tracking — not a medical diagnosis.
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFilePick}
        className="hidden"
      />
    </div>
  );
}
