import React, { useRef, useState } from 'react';
import { Camera, Download, Fuel, RotateCcw, ShieldCheck, Trash2, Upload, User } from 'lucide-react';
import { MANAGER_DEFAULT_PHOTO } from '../domain/demoSeed';

interface ManagerAvatarProps {
  photoUrl: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const ManagerAvatar: React.FC<ManagerAvatarProps> = ({ photoUrl, name, size = 'md' }) => {
  const [imgError, setImgError] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'md'
        ? 'w-12 h-12'
        : size === 'lg'
          ? 'w-16 h-16'
          : 'w-24 h-24';

  const iconSize = size === 'sm' ? 'w-4 h-4' : size === 'md' ? 'w-6 h-6' : 'w-10 h-10';

  return (
    <div
      className={`${dims} rounded-full overflow-hidden shrink-0 border-2 border-blue-600/30 dark:border-blue-400/40 bg-blue-50 dark:bg-slate-800 flex items-center justify-center`}
    >
      {photoUrl && !imgError ? (
        <img
          src={photoUrl}
          alt={`${name} profile`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <User className={`${iconSize} text-blue-600 dark:text-blue-400`} aria-hidden="true" />
      )}
    </div>
  );
};

interface AdaptiveLauncherIconProps {
  photoUrl: string | null;
  includePhoto: boolean;
  shape?: 'squircle' | 'circle' | 'rounded';
  size?: number;
}

export const AdaptiveLauncherIcon: React.FC<AdaptiveLauncherIconProps> = ({
  photoUrl,
  includePhoto,
  shape = 'squircle',
  size = 96,
}) => {
  const [imgError, setImgError] = useState(false);
  const radiusClass =
    shape === 'circle' ? 'rounded-full' : shape === 'rounded' ? 'rounded-2xl' : 'rounded-[26%]';

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative ${radiusClass} bg-gradient-to-br from-blue-600 via-blue-700 to-blue-900 shadow-md border border-white/20 flex items-center justify-center overflow-hidden shrink-0 select-none`}
      aria-label="Manish Paswan Fuel Manager Launcher Icon"
    >
      {/* Subtle geometric background ring */}
      <div className="absolute inset-2 rounded-full border border-white/15 pointer-events-none" />

      {/* Fuel Pump Emblem */}
      <div className={`flex flex-col items-center justify-center ${includePhoto && photoUrl && !imgError ? '-translate-x-2 -translate-y-1' : ''}`}>
        <Fuel className="text-white" style={{ width: size * 0.44, height: size * 0.44 }} strokeWidth={2.1} />
      </div>

      {/* Integrated Manager Circular Photo */}
      {includePhoto && photoUrl && !imgError && (
        <div
          style={{ width: size * 0.46, height: size * 0.46 }}
          className="absolute bottom-[10%] right-[10%] rounded-full border-2 border-white shadow-md overflow-hidden bg-blue-100"
        >
          <img
            src={photoUrl}
            alt="Manager in Launcher Icon"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-top"
          />
        </div>
      )}
    </div>
  );
};

interface ManagerPhotoStudioProps {
  managerName: string;
  managerDesignation: string;
  photoUrl: string | null;
  useInIcon: boolean;
  canEdit: boolean;
  onUpdatePhoto: (photoDataUrl: string | null, useInIcon?: boolean) => Promise<void>;
}

export const ManagerPhotoStudio: React.FC<ManagerPhotoStudioProps> = ({
  managerName,
  managerDesignation,
  photoUrl,
  useInIcon,
  canEdit,
  onUpdatePhoto,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [maskShape, setMaskShape] = useState<'squircle' | 'circle' | 'rounded'>('squircle');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          await onUpdatePhoto(reader.result, useInIcon);
        }
        setBusy(false);
      };
      reader.readAsDataURL(file);
    } catch {
      setBusy(false);
    }
  };

  const handleDownloadPngIcon = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Blue gradient background
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#2563EB');
    grad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(0, 0, 512, 512, 118);
    ctx.fill();

    // Inner ring
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 256, 200, 0, Math.PI * 2);
    ctx.stroke();

    // Draw fuel pump silhouette
    ctx.strokeStyle = '#FFFFFF';
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const offsetX = useInIcon && photoUrl ? 95 : 146;
    const offsetY = useInIcon && photoUrl ? 98 : 116;
    ctx.beginPath();
    ctx.roundRect(offsetX, offsetY, 140, 224, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(offsetX + 24, offsetY + 28, 92, 62, 10);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(offsetX + 140, offsetY + 74);
    ctx.lineTo(offsetX + 174, offsetY + 74);
    ctx.quadraticCurveTo(offsetX + 194, offsetY + 74, offsetX + 194, offsetY + 98);
    ctx.lineTo(offsetX + 194, offsetY + 178);
    ctx.arc(offsetX + 212, offsetY + 178, 18, Math.PI, 0, true);
    ctx.lineTo(offsetX + 230, offsetY + 86);
    ctx.lineTo(offsetX + 206, offsetY + 62);
    ctx.stroke();

    if (useInIcon && photoUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const cx = 368;
          const cy = 368;
          const r = 104;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2);
          ctx.restore();

          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
          resolve();
        };
        img.onerror = () => resolve();
        img.src = photoUrl;
      });
    }

    const link = document.createElement('a');
    link.download = 'ic_launcher_manish_paswan_512.png';
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-4">
          <ManagerAvatar photoUrl={photoUrl} name={managerName} size="lg" />
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{managerName}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {managerDesignation} · Manish Paswan Petrol Pump
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-blue-700 dark:text-blue-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              {canEdit ? 'Owner Photo Management Enabled' : 'Authorized View Only'}
            </p>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
              aria-label="Upload Manager Photograph"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              {busy ? 'Uploading...' : 'Upload / Replace Photo'}
            </button>
            <button
              type="button"
              onClick={() => onUpdatePhoto(MANAGER_DEFAULT_PHOTO, useInIcon)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Use Provided Photo
            </button>
            <button
              type="button"
              onClick={() => onUpdatePhoto(null, false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Clear Photo
            </button>
          </div>
        )}
      </div>

      {/* Android Adaptive Launcher Icon Configuration */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <AdaptiveLauncherIcon photoUrl={photoUrl} includePhoto={useInIcon} shape={maskShape} size={88} />
          <div className="space-y-1.5">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
              Android Adaptive Launcher Icon Preview
            </h4>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
              Combines the Blue &amp; White fuel pump emblem with the Manager&apos;s circular photograph when enabled. Falls back to the fuel pump emblem if cleared.
            </p>
            <div className="flex items-center gap-2 pt-1">
              {(['squircle', 'circle', 'rounded'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setMaskShape(s)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                    maskShape === s
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
          {canEdit && (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useInIcon}
                onChange={(e) => onUpdatePhoto(photoUrl, e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Embed Manager Photo in App Icon
            </label>
          )}
          <button
            type="button"
            onClick={handleDownloadPngIcon}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Export 512×512 PNG
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
        <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        Note: Customer-uploaded or Owner-uploaded photos are stored securely; no external corporate logos are used without authorization.
      </p>
    </div>
  );
};
