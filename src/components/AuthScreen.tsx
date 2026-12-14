import React, { useState } from 'react';
import { Globe, KeyRound, Lock, Moon, Phone, Shield, Sun, UserCheck } from 'lucide-react';
import type { RoleId } from '../domain/types';
import { MANAGER_DEFAULT_PHOTO } from '../domain/demoSeed';
import { AdaptiveLauncherIcon } from './BrandingAssets';
import { t, type Language } from '../i18n/translations';

interface AuthScreenProps {
  lang: Language;
  theme: 'light' | 'dark';
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onStaffLogin: (mobile: string, password: string, pin: string) => Promise<void>;
  onDemoLogin: (role: RoleId) => Promise<void>;
  onRequestOtp: (mobile: string) => Promise<{ demoOtpCode?: string; notice?: string }>;
  onVerifyOtp: (mobile: string, otp: string, name?: string, vehicleNumber?: string) => Promise<void>;
}

const DEMO_ROLES: { role: RoleId; labelEn: string; labelHi: string; mobile: string }[] = [
  { role: 'OWNER', labelEn: 'Owner', labelHi: 'मालिक', mobile: '9000000001' },
  { role: 'MANAGER', labelEn: 'Manager', labelHi: 'प्रबंधक', mobile: '9000000002' },
  { role: 'SUPERVISOR', labelEn: 'Supervisor', labelHi: 'सुपरवाइजर', mobile: '9000000003' },
  { role: 'OPERATOR', labelEn: 'Pump Operator', labelHi: 'पंप ऑपरेटर', mobile: '9000000004' },
  { role: 'ACCOUNTANT', labelEn: 'Accountant', labelHi: 'लेखाकार', mobile: '9000000005' },
  { role: 'OTHER_STAFF', labelEn: 'Other Staff', labelHi: 'अन्य स्टाफ', mobile: '9000000006' },
  { role: 'CUSTOMER', labelEn: 'Customer', labelHi: 'ग्राहक', mobile: '9000000007' },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onStaffLogin,
  onDemoLogin,
  onRequestOtp,
  onVerifyOtp,
}) => {
  const [mode, setMode] = useState<'STAFF' | 'CUSTOMER'>('STAFF');
  const [mobile, setMobile] = useState('9000000001');
  const [password, setPassword] = useState('Fuel@2026');
  const [pin, setPin] = useState('1234');
  const [custMobile, setCustMobile] = useState('9000000007');
  const [custName, setCustName] = useState('');
  const [custVehicle, setCustVehicle] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onStaffLogin(mobile.trim(), password, pin.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await onRequestOtp(custMobile.trim());
      setOtpSent(true);
      if (res.demoOtpCode) {
        setDemoOtpHint(`DEMO OTP: ${res.demoOtpCode} (${res.notice ?? 'Demo mode'})`);
        setOtpCode(res.demoOtpCode);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await onVerifyOtp(custMobile.trim(), otpCode.trim(), custName.trim(), custVehicle.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col justify-between">
      {/* Top Bar */}
      <header className="w-full border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <AdaptiveLauncherIcon photoUrl={MANAGER_DEFAULT_PHOTO} includePhoto={true} size={38} />
            <span className="font-display font-bold text-base sm:text-lg text-slate-900 dark:text-white truncate">
              {t(lang, 'appName')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Toggle Language"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              {lang === 'en' ? 'हिन्दी' : 'English'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              aria-label="Toggle Theme"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {theme === 'light' ? t(lang, 'darkMode') : t(lang, 'lightMode')}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Identity & Station Panel */}
        <section className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-blue-700 via-blue-800 to-slate-900 text-white p-7 sm:p-8 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <AdaptiveLauncherIcon photoUrl={MANAGER_DEFAULT_PHOTO} includePhoto={true} size={72} />
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-balance">
                  {t(lang, 'businessName')}
                </h1>
                <p className="text-xs text-blue-100 mt-1">{t(lang, 'dealerNote')}</p>
              </div>
            </div>

            <div className="border-t border-white/15 pt-5 space-y-3 text-sm text-blue-50">
              <p>
                {lang === 'hi'
                  ? 'दैनिक ईंधन बिक्री, मीटर रीडिंग, टैंक स्टॉक, शिफ्ट हैंडओवर, कर्मचारी वेतन, नकद मिलान और ग्राहक पोर्टल का सुरक्षित संचालन।'
                  : 'Complete station operations for daily fuel sales, nozzle meters, tank dip vs estimated stock, midnight-safe shifts, payroll, and customer care.'}
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
                <div className="rounded-lg bg-white/10 p-3">
                  <div className="text-blue-200">Station Manager</div>
                  <div className="font-semibold text-white mt-0.5">Manish Paswan</div>
                </div>
                <div className="rounded-lg bg-white/10 p-3">
                  <div className="text-blue-200">Offline &amp; Cloud Sync</div>
                  <div className="font-semibold text-white mt-0.5">Local Queue + Server</div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-white/15 text-xs text-blue-100 space-y-1">
            <div className="font-semibold text-white">DEMO DATA Credentials</div>
            <div>Staff Password: <span className="font-mono">Fuel@2026</span> · App PIN: <span className="font-mono">1234</span></div>
            <div>Demo Mobiles: <span className="font-mono">9000000001</span> (Owner) to <span className="font-mono">9000000006</span> (Staff)</div>
          </div>
        </section>

        {/* Right Login Form & Quick Demo Role Access */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col justify-between space-y-6">
          <div>
            {/* Auth Mode Switcher */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl w-fit mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode('STAFF');
                  setError(null);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'STAFF'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t(lang, 'staffLogin')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('CUSTOMER');
                  setError(null);
                }}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'CUSTOMER'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t(lang, 'customerLogin')}
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200"
              >
                {error}
              </div>
            )}

            {mode === 'STAFF' ? (
              <form onSubmit={handleStaffSubmit} className="space-y-4">
                <div>
                  <label htmlFor="staff-mobile" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t(lang, 'mobileNumber')}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      id="staff-mobile"
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full pl-9 pr-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="staff-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t(lang, 'password')}
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="staff-password"
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="staff-pin" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      {t(lang, 'appPin')}
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                      <input
                        id="staff-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={pin}
                        onChange={(e) => setPin(e.target.value)}
                        className="w-full pl-9 pr-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60"
                >
                  {loading ? 'Authenticating...' : t(lang, 'signIn')}
                </button>
              </form>
            ) : (
              <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-4">
                <div>
                  <label htmlFor="cust-mobile" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    {t(lang, 'mobileNumber')}
                  </label>
                  <input
                    id="cust-mobile"
                    type="tel"
                    required
                    value={custMobile}
                    onChange={(e) => setCustMobile(e.target.value)}
                    placeholder="10-digit customer mobile"
                    className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {!otpSent ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="cust-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Name (for new registration)
                      </label>
                      <input
                        id="cust-name"
                        type="text"
                        value={custName}
                        onChange={(e) => setCustName(e.target.value)}
                        placeholder="Optional if registered"
                        className="w-full px-3 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="cust-vehicle" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        Vehicle Number
                      </label>
                      <input
                        id="cust-vehicle"
                        type="text"
                        value={custVehicle}
                        onChange={(e) => setCustVehicle(e.target.value)}
                        placeholder="e.g. BR-01-XX-1234"
                        className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {demoOtpHint && (
                      <div className="rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 py-2 text-xs text-blue-800 dark:text-blue-200">
                        {demoOtpHint}
                      </div>
                    )}
                    <div>
                      <label htmlFor="cust-otp" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        6-Digit OTP Code
                      </label>
                      <input
                        id="cust-otp"
                        type="text"
                        inputMode="numeric"
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value)}
                        className="w-full px-3 py-2.5 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {otpSent ? t(lang, 'verifyOtp') : t(lang, 'sendOtp')}
                  </button>
                  {otpSent && (
                    <button
                      type="button"
                      onClick={() => setOtpSent(false)}
                      className="py-2.5 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      Change Mobile
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          {/* Demo Role Switcher */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                {t(lang, 'quickDemoAccess')} · DEMO DATA
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {DEMO_ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  onClick={() => onDemoLogin(item.role)}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-600 dark:hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {lang === 'hi' ? item.labelHi : item.labelEn}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {item.mobile}
                    </div>
                  </div>
                  <UserCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="py-4 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        Manish Paswan Fuel Manager · {t(lang, 'demoNotice')}
      </footer>
    </div>
  );
};
