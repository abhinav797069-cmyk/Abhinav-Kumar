import React, { useState } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import type { Language } from '../i18n/translations';
import { t } from '../i18n/translations';

interface PinLockModalProps {
  lang: Language;
  userName: string;
  onUnlock: (pin: string) => Promise<boolean>;
  onLogout: () => void;
}

export const PinLockModal: React.FC<PinLockModalProps> = ({
  lang,
  userName,
  onUnlock,
  onLogout,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const ok = await onUnlock(pin.trim());
      if (!ok) setError('Incorrect App PIN');
      else setPin('');
    } catch {
      setError('Verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-lock-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="pin-lock-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {t(lang, 'unlockApp')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{userName}</p>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
            <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label htmlFor="unlock-pin-input" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t(lang, 'appPin')} (Demo: 1234)
            </label>
            <input
              id="unlock-pin-input"
              type="password"
              inputMode="numeric"
              autoFocus
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-full px-3 py-2.5 text-center tracking-[0.5em] text-lg font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
            >
              {busy ? 'Checking...' : 'Unlock'}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {t(lang, 'logout')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
