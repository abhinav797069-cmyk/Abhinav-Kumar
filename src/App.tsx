import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarClock,
  ClipboardCheck,
  Database,
  FileText,
  Fuel,
  Gauge,
  Globe,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquareWarning,
  Moon,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  User as UserIcon,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type {
  BusinessSettings,
  ComplaintStatus,
  EmployeeRecord,
  ExpenseCategory,
  FuelCode,
  FuelManagerDatabase,
  MachineRecord,
  OfflineMutation,
  PaymentMethod,
  RoleId,
  ShiftCode,
  UserAccount,
} from './domain/types';
import { createDemoSeedDatabase } from './domain/demoSeed';
import { formatIndianDateTime, resolveShiftAndBusinessDate } from './domain/calculations';
import {
  applyOptimisticMutation,
  loadCachedDb,
  loadOfflineQueue,
  loadPreferences,
  loadSavedAuth,
  saveAuth,
  saveCachedDb,
  saveOfflineQueue,
  savePreferences,
} from './services/offlineSync';
import { t, type Language, type TranslationKey } from './i18n/translations';
import { AdaptiveLauncherIcon, ManagerAvatar } from './components/BrandingAssets';
import { AuthScreen } from './components/AuthScreen';
import { PinLockModal } from './components/PinLockModal';
import { DashboardsView } from './components/views/DashboardsView';
import { SalesStockView } from './components/views/SalesStockView';
import { StaffShiftsView } from './components/views/StaffShiftsView';
import { FinanceMachinesView } from './components/views/FinanceMachinesView';
import { ReportsCustomersView } from './components/views/ReportsCustomersView';
import { CustomerPortalView } from './components/views/CustomerPortalView';
import { SettingsAndroidView } from './components/views/SettingsAndroidView';
import { AiAssistantView } from './components/views/AiAssistantView';
import type { ScannedReceiptData } from './domain/aiContext';

interface NavItem {
  id: string;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
}

function getNavForRole(role: RoleId): NavItem[] {
  switch (role) {
    case 'OWNER':
      return [
        { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutDashboard },
        { id: 'sales', labelKey: 'navSales', icon: Gauge },
        { id: 'stock', labelKey: 'navStock', icon: Fuel },
        { id: 'employees', labelKey: 'navEmployees', icon: Users },
        { id: 'finance', labelKey: 'navFinance', icon: Wallet },
        { id: 'reports', labelKey: 'navReports', icon: FileText },
        { id: 'customers', labelKey: 'navCustomers', icon: MessageSquareWarning },
        { id: 'approvals', labelKey: 'navApprovals', icon: ShieldCheck },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'settings', labelKey: 'navSettings', icon: Settings },
      ];
    case 'MANAGER':
      return [
        { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutDashboard },
        { id: 'sales', labelKey: 'navSales', icon: Gauge },
        { id: 'stock', labelKey: 'navStock', icon: Fuel },
        { id: 'shifts', labelKey: 'navShifts', icon: CalendarClock },
        { id: 'attendance', labelKey: 'navAttendance', icon: ClipboardCheck },
        { id: 'expenses', labelKey: 'navExpenses', icon: Receipt },
        { id: 'machines', labelKey: 'navMachines', icon: Wrench },
        { id: 'customers', labelKey: 'navComplaints', icon: MessageSquareWarning },
        { id: 'reports', labelKey: 'navReports', icon: FileText },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'settings', labelKey: 'navProfile', icon: UserIcon },
      ];
    case 'SUPERVISOR':
      return [
        { id: 'sales', labelKey: 'navSales', icon: Gauge },
        { id: 'stock', labelKey: 'navStock', icon: Fuel },
        { id: 'shifts', labelKey: 'navShifts', icon: CalendarClock },
        { id: 'attendance', labelKey: 'navAttendance', icon: ClipboardCheck },
        { id: 'expenses', labelKey: 'navExpenses', icon: Receipt },
        { id: 'machines', labelKey: 'navMachines', icon: Wrench },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'settings', labelKey: 'navProfile', icon: UserIcon },
      ];
    case 'OPERATOR':
      return [
        { id: 'shifts', labelKey: 'navMyShift', icon: CalendarClock },
        { id: 'sales', labelKey: 'navSales', icon: Gauge },
        { id: 'finance', labelKey: 'navPayments', icon: Wallet },
        { id: 'attendance', labelKey: 'navAttendance', icon: ClipboardCheck },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'settings', labelKey: 'navProfile', icon: UserIcon },
      ];
    case 'ACCOUNTANT':
      return [
        { id: 'finance', labelKey: 'navFinance', icon: Wallet },
        { id: 'expenses', labelKey: 'navExpenses', icon: Receipt },
        { id: 'reports', labelKey: 'navReports', icon: FileText },
        { id: 'attendance', labelKey: 'navAttendance', icon: ClipboardCheck },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'settings', labelKey: 'navProfile', icon: UserIcon },
      ];
    case 'OTHER_STAFF':
      return [
        { id: 'attendance', labelKey: 'navAttendance', icon: ClipboardCheck },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'settings', labelKey: 'navProfile', icon: UserIcon },
      ];
    case 'CUSTOMER':
      return [
        { id: 'home', labelKey: 'navHome', icon: Home },
        { id: 'receipts', labelKey: 'navReceipts', icon: Receipt },
        { id: 'complaints', labelKey: 'navComplaints', icon: MessageSquareWarning },
        { id: 'feedback', labelKey: 'navFeedback', icon: Star },
        { id: 'ai', labelKey: 'navAiAssistant', icon: Sparkles },
        { id: 'profile', labelKey: 'navProfile', icon: UserIcon },
      ];
  }
}

export default function App() {
  const initialPrefs = useMemo(() => loadPreferences(), []);
  const [lang, setLang] = useState<Language>(initialPrefs.lang);
  const [theme, setTheme] = useState<'light' | 'dark'>(initialPrefs.theme);
  const [simOffline, setSimOffline] = useState<boolean>(initialPrefs.simOffline);
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const savedAuth = useMemo(() => loadSavedAuth(), []);
  const [token, setToken] = useState<string | null>(savedAuth.token);
  const [user, setUser] = useState<UserAccount | null>(savedAuth.user);
  const [db, setDb] = useState<FuelManagerDatabase>(() => loadCachedDb() || createDemoSeedDatabase());
  const [offlineQueue, setOfflineQueue] = useState<OfflineMutation[]>(() => loadOfflineQueue());
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [isLocked, setIsLocked] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const isOnline = browserOnline && !simOffline;

  // Apply Dark/Light theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    savePreferences({ theme });
  }, [theme]);

  useEffect(() => {
    savePreferences({ lang });
  }, [lang]);

  useEffect(() => {
    savePreferences({ simOffline });
  }, [simOffline]);

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showNotice = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string> | undefined),
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(url, { ...options, headers });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/otp/verify') {
          setToken(null);
          setUser(null);
          saveAuth(null, null);
        }
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  // Sync queue to server whenever online
  const syncPendingMutations = useCallback(async () => {
    if (!token || !isOnline || offlineQueue.length === 0 || syncing) return;
    setSyncing(true);
    try {
      const res = await apiFetch<{
        results: { clientMutationId: string; status: string; error?: string }[];
        database: FuelManagerDatabase;
      }>('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ mutations: offlineQueue }),
      });
      setDb(res.database);
      saveCachedDb(res.database);
      const remaining = offlineQueue.filter((m) =>
        res.results.some((r) => r.clientMutationId === m.clientMutationId && r.status === 'ERROR')
      );
      setOfflineQueue(remaining);
      saveOfflineQueue(remaining);
      showNotice(`Synced ${res.results.length} record(s) to cloud server.`);
    } catch {
      // Keep in offlineQueue to retry later
    } finally {
      setSyncing(false);
    }
  }, [apiFetch, isOnline, offlineQueue, showNotice, syncing, token]);

  useEffect(() => {
    if (isOnline && offlineQueue.length > 0 && token) {
      syncPendingMutations();
    }
  }, [isOnline, offlineQueue.length, syncPendingMutations, token]);

  // Fetch initial state when logged in
  const refreshServerState = useCallback(async () => {
    if (!token || !isOnline) return;
    try {
      const res = await apiFetch<{ user: UserAccount; database: FuelManagerDatabase }>('/api/state');
      setUser(res.user);
      setDb(res.database);
      saveCachedDb(res.database);
      saveAuth(token, res.user);
    } catch {
      // Fall back to cached offline DB if server temporarily unreachable
    }
  }, [apiFetch, isOnline, token]);

  useEffect(() => {
    if (token) refreshServerState();
  }, [token, refreshServerState]);

  // Set default tab when user role changes
  useEffect(() => {
    if (!user) return;
    const nav = getNavForRole(user.role);
    if (!nav.some((n) => n.id === activeTab)) {
      setActiveTab(nav[0].id);
    }
  }, [user, activeTab]);

  // Handle ?autostart=1 for automated inspection or quick launch (only once on initial load)
  const didAutostartRef = React.useRef(false);
  useEffect(() => {
    if (didAutostartRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !token) {
      didAutostartRef.current = true;
      fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'OWNER' }),
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.token && data.user) {
            setToken(data.token);
            setUser(data.user);
            saveAuth(data.token, data.user);
          }
        })
        .catch(() => undefined);
    }
  }, [token]);

  // Queue-first offline-capable mutation helper
  const enqueueOrSyncMutation = async (
    entityType: OfflineMutation['entityType'],
    payload: unknown,
    successMessage: string
  ) => {
    if (!user) return;
    const mutation: OfflineMutation = {
      clientMutationId: `mut-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      entityType,
      payload,
      createdAt: new Date().toISOString(),
      retryCount: 0,
    };

    const optimistic = applyOptimisticMutation(db, mutation, user);
    setDb(optimistic);
    saveCachedDb(optimistic);

    if (!isOnline) {
      const nextQ = [...offlineQueue, mutation];
      setOfflineQueue(nextQ);
      saveOfflineQueue(nextQ);
      showNotice(`Saved offline (${nextQ.length} pending sync).`);
      return;
    }

    try {
      const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/sync', {
        method: 'POST',
        body: JSON.stringify({ mutations: [mutation] }),
      });
      setDb(res.database);
      saveCachedDb(res.database);
      showNotice(successMessage);
    } catch {
      const nextQ = [...offlineQueue, mutation];
      setOfflineQueue(nextQ);
      saveOfflineQueue(nextQ);
      showNotice('Connection lost · Saved to offline sync queue.');
    }
  };

  // Auth Handlers
  const handleStaffLogin = async (mobile: string, password: string, pin: string) => {
    const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password, pin }),
    });
    setToken(data.token);
    setUser(data.user);
    saveAuth(data.token, data.user);
    setActiveTab(getNavForRole(data.user.role)[0].id);
  };

  const handleDemoLogin = async (role: RoleId) => {
    const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    });
    setToken(data.token);
    setUser(data.user);
    saveAuth(data.token, data.user);
    setActiveTab(getNavForRole(data.user.role)[0].id);
  };

  const handleRequestOtp = async (mobile: string) => {
    return apiFetch<{ demoOtpCode?: string; notice?: string }>('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ mobile }),
    });
  };

  const handleVerifyOtp = async (mobile: string, otp: string, name?: string, vehicleNumber?: string) => {
    const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ mobile, otp, name, vehicleNumber }),
    });
    setToken(data.token);
    setUser(data.user);
    saveAuth(data.token, data.user);
    setActiveTab('home');
  };

  const handleLogout = async () => {
    if (token && isOnline) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    setToken(null);
    setUser(null);
    setIsLocked(false);
    saveAuth(null, null);
  };

  if (!user || !token) {
    return (
      <AuthScreen
        lang={lang}
        theme={theme}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
        onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
        onStaffLogin={handleStaffLogin}
        onDemoLogin={handleDemoLogin}
        onRequestOtp={handleRequestOtp}
        onVerifyOtp={handleVerifyOtp}
      />
    );
  }

  const navItems = getNavForRole(user.role);
  const mobileBottomItems = navItems.slice(0, 5);
  const unreadNotifs = db.notifications.filter((n) => !n.read).length;

  const submitDailyClosingToday = async () => {
    const today = new Date().toISOString().slice(0, 10);
    const todaySales = db.sales.filter((s) => s.businessDate === today && s.approvalStatus !== 'REJECTED');
    const petrolSales = todaySales.filter((s) => s.fuelType === 'PETROL');
    const dieselSales = todaySales.filter((s) => s.fuelType === 'DIESEL');
    const powerSales = todaySales.filter((s) => s.fuelType === 'POWER_PETROL');
    const sumL = (arr: typeof todaySales) => arr.reduce((a, b) => a + b.quantityLitres, 0);
    const sumA = (arr: typeof todaySales) => arr.reduce((a, b) => a + b.totalAmount, 0);

    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/daily-closings', {
      method: 'POST',
      body: JSON.stringify({
        date: today,
        petrolSalesLitres: sumL(petrolSales),
        petrolSalesAmount: sumA(petrolSales),
        dieselSalesLitres: sumL(dieselSales),
        dieselSalesAmount: sumA(dieselSales),
        powerSalesLitres: sumL(powerSales),
        powerSalesAmount: sumA(powerSales),
        totalLitresSold: sumL(todaySales),
        cashCollection: sumA(todaySales.filter((s) => s.paymentMethod === 'CASH')),
        upiCollection: sumA(todaySales.filter((s) => s.paymentMethod === 'UPI')),
        debitCardCollection: sumA(todaySales.filter((s) => s.paymentMethod === 'DEBIT_CARD')),
        creditCardCollection: sumA(todaySales.filter((s) => s.paymentMethod === 'CREDIT_CARD')),
        totalExpenses: db.expenses
          .filter((e) => e.date === today && e.approvalStatus === 'APPROVED')
          .reduce((a, b) => a + b.amount, 0),
        openingStockTotal: db.tanks.reduce((a, b) => a + b.openingStockLitres, 0),
        deliveriesTotal: db.deliveries.reduce((a, b) => a + b.quantityLitres, 0),
        closingEstimatedStockTotal: db.tanks.reduce((a, b) => a + b.estimatedStockLitres, 0),
        physicalStockSummary: db.tanks
          .map((tk) => `${tk.fuelType}: ${tk.physicalMeasuredLitres ?? 'N/A'} L`)
          .join(' · '),
        attendancePresentCount: db.attendance.filter((a) => a.date === today && a.status === 'PRESENT').length,
        shiftSummary: `Active shift: ${resolveShiftAndBusinessDate(new Date()).shift}`,
        pendingIssues: `${db.complaints.filter((c) => c.status !== 'CLOSED').length} open complaints`,
      }),
    });
    setDb(res.database);
    saveCachedDb(res.database);
    showNotice('Daily Closing Report submitted to Owner.');
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <AdaptiveLauncherIcon
            photoUrl={db.settings.managerPhotoUrl}
            includePhoto={db.settings.useManagerPhotoInIcon}
            size={36}
          />
          <div className="min-w-0">
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
              {t(lang, 'businessName')}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {user.role} · {user.name}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t(lang, item.labelKey)}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Controls: Offline Toggle, Language, Theme, Lock & Logout */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          {user.role !== 'CUSTOMER' && (
            <button
              type="button"
              onClick={() => setSimOffline((v) => !v)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                isOnline
                  ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300'
                  : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                {isOnline ? t(lang, 'online') : t(lang, 'offline')}
              </span>
              <span className="font-mono text-[11px]">
                {offlineQueue.length > 0 ? `${offlineQueue.length} Q` : 'Ready'}
              </span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              className="flex items-center justify-center gap-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>
            <button
              type="button"
              onClick={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
              className="flex items-center justify-center gap-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              {theme === 'light' ? 'Dark' : 'Light'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {user.role !== 'CUSTOMER' && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                className="flex items-center justify-center gap-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                PIN
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className={`${user.role === 'CUSTOMER' ? 'col-span-2' : ''} flex items-center justify-center gap-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer`}
            >
              <LogOut className="w-3.5 h-3.5" />
              {t(lang, 'logout')}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Compact 56px on mobile, 64px on desktop) */}
        <header className="sticky top-0 z-20 h-14 sm:h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <AdaptiveLauncherIcon
                photoUrl={db.settings.managerPhotoUrl}
                includePhoto={db.settings.useManagerPhotoInIcon}
                size={32}
              />
            </div>
            <h1 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {t(lang, navItems.find((n) => n.id === activeTab)?.labelKey || 'navDashboard')}
            </h1>
            {db.settings.isDemoData && (
              <span className="hidden md:inline text-[11px] font-medium text-blue-700 dark:text-blue-400 whitespace-nowrap">
                · DEMO DATA
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {offlineQueue.length > 0 && (
              <button
                type="button"
                onClick={syncPendingMutations}
                disabled={!isOnline || syncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {t(lang, 'syncNow')} ({offlineQueue.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowNotifs((v) => !v)}
              aria-label={t(lang, 'notifications')}
              className="relative min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifs}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              aria-label={t(lang, 'navAiAssistant')}
              className={`lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border cursor-pointer ${
                activeTab === 'ai'
                  ? 'border-blue-600 bg-blue-700 text-white'
                  : 'border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
              className="lg:hidden min-h-[40px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              aria-label="Toggle Language"
            >
              {lang === 'en' ? 'हिन्दी' : 'EN'}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 cursor-pointer"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-800">
              <ManagerAvatar
                photoUrl={user.role === 'MANAGER' || user.role === 'OWNER' ? db.settings.managerPhotoUrl : null}
                name={user.name}
                size="sm"
              />
            </div>
          </div>
        </header>

        {/* Toast Feedback */}
        {toastMsg && (
          <div className="mx-4 sm:mx-6 mt-4 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-4 py-2.5 text-xs font-medium text-blue-900 dark:text-blue-200 flex items-center justify-between">
            <span>{toastMsg}</span>
            <button type="button" onClick={() => setToastMsg(null)} className="text-blue-700 dark:text-blue-300 font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Active Viewport Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-8">
          {activeTab === 'ai' ? (
            <AiAssistantView
              lang={lang}
              user={user}
              businessName={db.settings.businessName}
              isOnline={isOnline}
              isDemoData={db.settings.isDemoData}
              onAskAi={async (prompt, history) =>
                apiFetch<{ reply: string; model?: string }>('/api/ai/assistant', {
                  method: 'POST',
                  body: JSON.stringify({ prompt, history, lang }),
                })
              }
            />
          ) : user.role === 'CUSTOMER' ? (
            <CustomerPortalView
              lang={lang}
              user={user}
              db={db}
              activeTab={(activeTab as 'home' | 'receipts' | 'complaints' | 'feedback' | 'profile') || 'home'}
              onOpenAi={() => setActiveTab('ai')}
              onSubmitComplaint={async (payload) => {
                const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/complaints', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setDb(res.database);
                saveCachedDb(res.database);
              }}
              onSubmitFeedback={async (payload) => {
                const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/feedback', {
                  method: 'POST',
                  body: JSON.stringify(payload),
                });
                setDb(res.database);
                saveCachedDb(res.database);
              }}
            />
          ) : (
            <>
              {activeTab === 'dashboard' && (
                <DashboardsView
                  lang={lang}
                  user={user}
                  db={db}
                  onNavigate={setActiveTab}
                  onApproveSale={async (id, status) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/sales/${id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ status }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice(`Sale ${status.toLowerCase()}.`);
                  }}
                  onApproveExpense={async (id, status) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/expenses/${id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ status }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice(`Expense ${status.toLowerCase()}.`);
                  }}
                  onAckClosing={async (id) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/daily-closings/${id}/ack`, {
                      method: 'POST',
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Daily closing report acknowledged.');
                  }}
                  onSubmitClosingToday={submitDailyClosingToday}
                />
              )}

              {(activeTab === 'sales' || activeTab === 'stock') && (
                <SalesStockView
                  key={activeTab}
                  lang={lang}
                  user={user}
                  db={db}
                  initialSubTab={activeTab === 'stock' ? 'stock' : 'sales'}
                  onCreateSale={async (payload) => {
                    await enqueueOrSyncMutation(
                      'SALE',
                      { ...payload, timestamp: new Date().toISOString(), operatorName: user.name },
                      'Fuel sale logged for Manager approval.'
                    );
                  }}
                  onApproveSale={async (id, status) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/sales/${id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ status }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice(`Sale ${status.toLowerCase()}.`);
                  }}
                  onEditSale={async (id, payload) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/sales/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Sale updated and recorded in audit trail.');
                  }}
                  onRecordDelivery={async (payload) => {
                    await enqueueOrSyncMutation('DELIVERY', payload, 'Fuel delivery added to tank stock.');
                  }}
                  onRecordPhysicalDip={async (tankId, physicalMeasuredLitres) => {
                    await enqueueOrSyncMutation(
                      'PHYSICAL_DIP',
                      { tankId, physicalMeasuredLitres },
                      'Physical dip measurement recorded.'
                    );
                  }}
                  onConfigureTank={async (tankId, payload) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/tanks/${tankId}`, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Tank configuration updated.');
                  }}
                />
              )}

              {(activeTab === 'employees' || activeTab === 'attendance' || activeTab === 'shifts') && (
                <StaffShiftsView
                  key={activeTab}
                  lang={lang}
                  user={user}
                  db={db}
                  initialSubTab={activeTab}
                  onAddEmployee={async (payload: Partial<EmployeeRecord>) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/employees', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Employee added.');
                  }}
                  onToggleEmployeeActive={async (id, active) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/employees/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ active }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onPaySalary={async (payload) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/salaries/pay', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Salary payment recorded.');
                  }}
                  onMarkAttendance={async (payload) => {
                    await enqueueOrSyncMutation('ATTENDANCE', payload, 'Attendance marked.');
                  }}
                  onCheckOut={async (attendanceId) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/attendance/checkout', {
                      method: 'POST',
                      body: JSON.stringify({ attendanceId }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Checked out successfully.');
                  }}
                  onSubmitHandover={async (payload) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/shifts/handover', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Shift handover report submitted.');
                  }}
                  onConfirmHandover={async (id) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/shifts/handover/${id}/confirm`, {
                      method: 'POST',
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Shift handover confirmed.');
                  }}
                />
              )}

              {(activeTab === 'finance' || activeTab === 'expenses' || activeTab === 'machines') && (
                <FinanceMachinesView
                  key={activeTab}
                  lang={lang}
                  user={user}
                  db={db}
                  initialSubTab={activeTab}
                  onSubmitReconciliation={async (payload) => {
                    await enqueueOrSyncMutation(
                      'RECONCILIATION',
                      payload,
                      'Cash reconciliation submitted for Manager approval.'
                    );
                  }}
                  onApproveReconciliation={async (id, status) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/reconciliations/${id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ status }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onSubmitExpense={async (payload: {
                    date: string;
                    category: ExpenseCategory;
                    amount: number;
                    description: string;
                    paymentMethod: PaymentMethod;
                    receiptPhotoUrl?: string;
                  }) => {
                    await enqueueOrSyncMutation('EXPENSE', payload, 'Expense submitted for approval.');
                  }}
                  onApproveExpense={async (id, status) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/expenses/${id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({ status }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice(`Expense ${status.toLowerCase()}.`);
                  }}
                  onAddMachine={async (payload) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/machines', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Dispenser unit and nozzle added.');
                  }}
                  onUpdateMachine={async (id, payload: { status: MachineRecord['status']; maintenanceNotes: string }) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/machines/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onScanReceipt={async (imageDataUrl) => {
                    const res = await apiFetch<{ extracted: ScannedReceiptData }>('/api/ai/scan-receipt', {
                      method: 'POST',
                      body: JSON.stringify({ imageDataUrl }),
                    });
                    return res.extracted;
                  }}
                />
              )}

              {(activeTab === 'reports' || activeTab === 'customers' || activeTab === 'approvals') && (
                <ReportsCustomersView
                  key={activeTab}
                  lang={lang}
                  user={user}
                  db={db}
                  initialSubTab={
                    activeTab === 'customers' ? 'customers' : activeTab === 'approvals' ? 'audit' : 'reports'
                  }
                  onUpdateComplaint={async (id, status: ComplaintStatus, resolutionNote) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/complaints/${id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status, resolutionNote }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Complaint ticket updated.');
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsAndroidView
                  lang={lang}
                  theme={theme}
                  user={user}
                  db={db}
                  onToggleLang={() => setLang((l) => (l === 'en' ? 'hi' : 'en'))}
                  onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
                  onSaveSettings={async (settings: Partial<BusinessSettings>, fuelTypes: { code: FuelCode; sellingPricePerLitre: number; purchaseCostPerLitre: number }[]) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/settings', {
                      method: 'PATCH',
                      body: JSON.stringify({ settings, fuelTypes }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onUpdateManagerPhoto={async (photoDataUrl, useInIcon) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/settings/manager-photo', {
                      method: 'POST',
                      body: JSON.stringify({ photoDataUrl, useInIcon }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                    showNotice('Manager photo & app icon preference updated.');
                  }}
                  onCreateUser={async (payload) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/users', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onResetCredentials={async (newPassword, newPin) => {
                    await apiFetch('/api/auth/reset-credentials', {
                      method: 'POST',
                      body: JSON.stringify({ newPassword, newPin }),
                    });
                  }}
                  onCreateBackup={async (type) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/backups', {
                      method: 'POST',
                      body: JSON.stringify({ type }),
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onRestoreBackup={async (id) => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>(`/api/backups/${id}/restore`, {
                      method: 'POST',
                    });
                    setDb(res.database);
                    saveCachedDb(res.database);
                  }}
                  onDownloadAndroidZip={async () => {
                    const res = await fetch('/api/android/download-zip', {
                      headers: token ? { Authorization: `Bearer ${token}` } : {},
                    });
                    if (!res.ok) {
                      const err = await res.json().catch(() => ({}));
                      throw new Error((err as { error?: string }).error || 'Failed to download ZIP');
                    }
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'manish-paswan-fuel-manager-android.zip';
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    URL.revokeObjectURL(url);
                  }}
                />
              )}
            </>
          )}
        </main>

        {/* Mobile Bottom Tab Bar (Thumb Zone) */}
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
        >
          {mobileBottomItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full flex flex-col items-center justify-center gap-0.5 px-1 cursor-pointer ${
                  isActive ? 'text-blue-700 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium truncate max-w-full">
                  {t(lang, item.labelKey)}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Notifications Drawer */}
      {showNotifs && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{t(lang, 'notifications')}</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch<{ database: FuelManagerDatabase }>('/api/notifications/read-all', {
                      method: 'POST',
                    });
                    setDb(res.database);
                  }}
                  className="text-xs text-blue-700 dark:text-blue-400 font-medium cursor-pointer"
                >
                  {t(lang, 'markAllRead')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowNotifs(false)}
                  className="text-xs px-2 py-1 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 mt-2">
              {db.notifications.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">No notifications.</p>
              ) : (
                db.notifications.map((n) => (
                  <div key={n.id} className={`py-3 space-y-1 text-xs ${n.read ? 'opacity-65' : ''}`}>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {lang === 'hi' ? n.titleHi : n.titleEn}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {lang === 'hi' ? n.messageHi : n.messageEn}
                    </div>
                    <div className="text-[11px] text-slate-400">{formatIndianDateTime(n.createdAt)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* App PIN Lock Overlay */}
      {isLocked && (
        <PinLockModal
          lang={lang}
          userName={user.name}
          onUnlock={async (pin) => {
            try {
              await apiFetch('/api/auth/verify-pin', {
                method: 'POST',
                body: JSON.stringify({ pin }),
              });
              setIsLocked(false);
              return true;
            } catch {
              return false;
            }
          }}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
