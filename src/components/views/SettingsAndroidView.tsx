import React, { useState } from 'react';
import { Code2, Database, Download, KeyRound, Loader2, RotateCcw, Save, Shield, Smartphone, UserPlus } from 'lucide-react';
import type { BusinessSettings, FuelCode, FuelManagerDatabase, RoleId, UserAccount } from '../../domain/types';
import { formatIndianDateTime, hasPermission } from '../../domain/calculations';
import { ManagerPhotoStudio } from '../BrandingAssets';
import { t, type Language } from '../../i18n/translations';

interface SettingsAndroidViewProps {
  lang: Language;
  theme: 'light' | 'dark';
  user: UserAccount;
  db: FuelManagerDatabase;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSaveSettings: (
    settings: Partial<BusinessSettings>,
    fuelTypes: { code: FuelCode; sellingPricePerLitre: number; purchaseCostPerLitre: number }[]
  ) => Promise<void>;
  onUpdateManagerPhoto: (photoDataUrl: string | null, useInIcon?: boolean) => Promise<void>;
  onCreateUser: (payload: { name: string; mobile: string; role: RoleId; password: string; pin: string }) => Promise<void>;
  onResetCredentials: (newPassword: string, newPin: string) => Promise<void>;
  onCreateBackup: (type: 'MANUAL' | 'DAILY_AUTO' | 'WEEKLY_AUTO') => Promise<void>;
  onRestoreBackup: (id: string) => Promise<void>;
  onDownloadAndroidZip?: () => Promise<void>;
}

const ANDROID_DELIVERY_SNIPPETS = {
  buildGradle: `// app/build.gradle.kts (Android Studio Kotlin + Jetpack Compose + Material 3 + Room + WorkManager + Firebase)
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.devtools.ksp")
    id("com.google.gms.google-services")
}
android {
    namespace = "com.manishpaswan.fuelmanager"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.manishpaswan.fuelmanager"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
    }
    buildFeatures { compose = true }
}`,
  commands: `# 1. Open /android in Android Studio Ladybug+ (JDK 17)
# 2. Add your google-services.json into android/app/ for Firebase Auth & Firestore sync
# 3. Build Debug APK:
./gradlew assembleDebug
# 4. Run Unit & Instrumentation Tests:
./gradlew testDebugUnitTest connectedDebugAndroidTest
# 5. Build Signed Release APK:
./gradlew assembleRelease`,
};

export const SettingsAndroidView: React.FC<SettingsAndroidViewProps> = ({
  lang,
  theme,
  user,
  db,
  onToggleLang,
  onToggleTheme,
  onSaveSettings,
  onUpdateManagerPhoto,
  onCreateUser,
  onResetCredentials,
  onCreateBackup,
  onRestoreBackup,
  onDownloadAndroidZip,
}) => {
  const canManageSettings = hasPermission(user.role, 'MANAGE_SETTINGS');
  const canManagePhoto = hasPermission(user.role, 'MANAGE_MANAGER_PHOTO');
  const canBackup = hasPermission(user.role, 'MANAGE_BACKUPS');

  const [bizName, setBizName] = useState(db.settings.businessName);
  const [address, setAddress] = useState(db.settings.address);
  const [contact, setContact] = useState(db.settings.contactNumber);
  const [gst, setGst] = useState(db.settings.gstNumber);
  const [mgrName, setMgrName] = useState(db.settings.managerName);
  const [mgrLimit, setMgrLimit] = useState(String(db.settings.managerExpenseApprovalLimit));
  const [dailyCost, setDailyCost] = useState(String(db.settings.otherConfiguredDailyCost));
  const [logoutMins, setLogoutMins] = useState(String(db.settings.autoLogoutMinutes));
  const [backupFreq, setBackupFreq] = useState<'DAILY' | 'WEEKLY'>(db.settings.autoBackupFrequency);

  const [rates, setRates] = useState(
    db.fuelTypes.map((f) => ({
      code: f.code,
      sellingPricePerLitre: String(f.sellingPricePerLitre),
      purchaseCostPerLitre: String(f.purchaseCostPerLitre),
    }))
  );

  // User creation & password reset
  const [newUserName, setNewUserName] = useState('');
  const [newUserMobile, setNewUserMobile] = useState('');
  const [newUserRole, setNewUserRole] = useState<RoleId>('OPERATOR');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserPin, setNewUserPin] = useState('');
  const [resetPass, setResetPass] = useState('');
  const [resetPin, setResetPin] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Manager Profile Photo & Adaptive Launcher Icon Studio */}
      <ManagerPhotoStudio
        managerName={db.settings.managerName}
        managerDesignation={db.settings.managerDesignation}
        photoUrl={db.settings.managerPhotoUrl}
        useInIcon={db.settings.useManagerPhotoInIcon}
        canEdit={canManagePhoto}
        onUpdatePhoto={onUpdateManagerPhoto}
      />

      {/* Display & Language Preferences */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Display Mode &amp; Language</h3>
          <p className="text-xs text-slate-500">Switch between Light/Dark mode and English/Hindi at any time.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
          >
            {lang === 'en' ? 'Switch to हिन्दी' : 'Switch to English'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
          >
            {theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
          </button>
        </div>
      </section>

      {/* Owner Business & Fuel Rate Configuration */}
      {canManageSettings && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Business Profile, Fuel Rates &amp; Accounting Rules
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSaveSettings(
                {
                  businessName: bizName,
                  address,
                  contactNumber: contact,
                  gstNumber: gst,
                  managerName: mgrName,
                  managerExpenseApprovalLimit: Number(mgrLimit),
                  otherConfiguredDailyCost: Number(dailyCost),
                  autoLogoutMinutes: Number(logoutMins),
                  autoBackupFrequency: backupFreq,
                  isDemoData: false,
                },
                rates.map((r) => ({
                  code: r.code,
                  sellingPricePerLitre: Number(r.sellingPricePerLitre),
                  purchaseCostPerLitre: Number(r.purchaseCostPerLitre),
                }))
              );
              setStatusMsg('Station settings and fuel rates saved.');
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Business Name</label>
                <input value={bizName} onChange={(e) => setBizName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Business Address</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Contact Number</label>
                <input value={contact} onChange={(e) => setContact(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">GSTIN</label>
                <input value={gst} onChange={(e) => setGst(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Manager Name</label>
                <input value={mgrName} onChange={(e) => setMgrName(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Manager Expense Approval Limit (₹)</label>
                <input type="number" value={mgrLimit} onChange={(e) => setMgrLimit(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Daily Overhead Cost (₹)</label>
                <input type="number" value={dailyCost} onChange={(e) => setDailyCost(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Auto-Logout Timeout (Mins)</label>
                <input type="number" value={logoutMins} onChange={(e) => setLogoutMins(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Auto Backup Frequency</label>
                <select value={backupFreq} onChange={(e) => setBackupFreq(e.target.value as 'DAILY' | 'WEEKLY')} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="DAILY">Daily Automated Backup</option>
                  <option value="WEEKLY">Weekly Automated Backup</option>
                </select>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Fuel Selling &amp; Purchase Rates (₹/Litre)</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {rates.map((r, idx) => (
                  <div key={r.code} className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                    <div className="text-xs font-semibold">{t(lang, r.code)}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] text-slate-500">Selling (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={r.sellingPricePerLitre}
                          onChange={(e) => {
                            const copy = [...rates];
                            copy[idx] = { ...copy[idx], sellingPricePerLitre: e.target.value };
                            setRates(copy);
                          }}
                          className="w-full px-2 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] text-slate-500">Purchase Cost (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={r.purchaseCostPerLitre}
                          onChange={(e) => {
                            const copy = [...rates];
                            copy[idx] = { ...copy[idx], purchaseCostPerLitre: e.target.value };
                            setRates(copy);
                          }}
                          className="w-full px-2 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              {t(lang, 'save')}
            </button>
          </form>
        </section>
      )}

      {/* Security: Password & PIN Reset + Owner User Provisioning */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-blue-600" aria-hidden="true" />
            Reset My Password &amp; App PIN (Hashed via scrypt)
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onResetCredentials(resetPass, resetPin);
              setResetPass('');
              setResetPin('');
              setStatusMsg('Credentials updated with fresh cryptographic salt.');
            }}
            className="space-y-3"
          >
            <input
              type="password"
              minLength={6}
              placeholder="New Password (min 6 chars)"
              value={resetPass}
              onChange={(e) => setResetPass(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              placeholder="New 4-6 Digit App PIN"
              value={resetPin}
              onChange={(e) => setResetPin(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button type="submit" className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-700 text-white text-xs font-semibold cursor-pointer">
              Update Credentials
            </button>
          </form>
        </section>

        {canManageSettings && (
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Create Staff User Account
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onCreateUser({
                  name: newUserName,
                  mobile: newUserMobile,
                  role: newUserRole,
                  password: newUserPass,
                  pin: newUserPin,
                });
                setNewUserName('');
                setNewUserMobile('');
                setNewUserPass('');
                setNewUserPin('');
                setStatusMsg('New staff user created.');
              }}
              className="grid grid-cols-2 gap-2.5"
            >
              <input required placeholder="Name" value={newUserName} onChange={(e) => setNewUserName(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required placeholder="Mobile" value={newUserMobile} onChange={(e) => setNewUserMobile(e.target.value)} className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <select value={newUserRole} onChange={(e) => setNewUserRole(e.target.value as RoleId)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                <option value="MANAGER">Manager</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="OPERATOR">Operator</option>
                <option value="ACCOUNTANT">Accountant</option>
                <option value="OTHER_STAFF">Other Staff</option>
              </select>
              <input required type="password" placeholder="Password" value={newUserPass} onChange={(e) => setNewUserPass(e.target.value)} className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <input required type="password" placeholder="4-digit PIN" value={newUserPin} onChange={(e) => setNewUserPin(e.target.value)} className="px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              <button type="submit" className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer">
                Create Account
              </button>
            </form>
          </section>
        )}
      </div>

      {/* Backups & Restore */}
      {canBackup && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-600" aria-hidden="true" />
                Database Backups &amp; Restoration
              </h3>
              <p className="text-xs text-slate-500">Create manual snapshots or restore an earlier verified backup.</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await onCreateBackup('MANUAL');
                setStatusMsg('Manual database backup snapshot created.');
              }}
              className="px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              Run Backup Now
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {db.backups.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-semibold">{b.id}</span> · {b.type} · {formatIndianDateTime(b.createdAt)} · {(b.sizeBytes / 1024).toFixed(1)} KB
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await onRestoreBackup(b.id);
                    setStatusMsg(`Restored database snapshot ${b.id}.`);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  Restore
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Native Android Kotlin / Jetpack Compose Delivery & Credentials Reference */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Native Android (Kotlin + Jetpack Compose + Room + WorkManager) Source &amp; Build Guide
            </h3>
          </div>
          {onDownloadAndroidZip && (
            <button
              type="button"
              disabled={downloadingZip}
              onClick={async () => {
                setDownloadingZip(true);
                try {
                  await onDownloadAndroidZip();
                  setStatusMsg('Downloaded Android project ZIP (manish-paswan-fuel-manager-android.zip).');
                } finally {
                  setDownloadingZip(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {downloadingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {downloadingZip ? 'Preparing ZIP...' : 'Download Android Project (.zip)'}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Complete native Android source files are included in the <span className="font-mono">/android</span> directory and downloadable ZIP (Gradle configs, AndroidManifest, Room Entities, WorkManager SyncWorker, Material 3 Compose Theme, Adaptive Launcher Icon XML, Manager Photo drawable, and GitHub Actions APK workflow). Note: A compiled <span className="font-mono">.apk</span> cannot be built inside this web sandbox because Android SDK/Gradle is not installed here—open the ZIP in Android Studio or run the included GitHub workflow to build the <span className="font-mono">.apk</span>. On Android Chrome, you can also install this live web app immediately via <span className="font-semibold">Add to Home Screen (PWA)</span>.
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-lg bg-slate-950 text-slate-100 p-4 text-[11px] font-mono overflow-x-auto">
            <div className="text-blue-400 mb-2 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5" /> android/app/build.gradle.kts
            </div>
            <pre>{ANDROID_DELIVERY_SNIPPETS.buildGradle}</pre>
          </div>
          <div className="rounded-lg bg-slate-950 text-slate-100 p-4 text-[11px] font-mono overflow-x-auto">
            <div className="text-blue-400 mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> APK Build &amp; Verification Commands
            </div>
            <pre>{ANDROID_DELIVERY_SNIPPETS.commands}</pre>
          </div>
        </div>
        <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="font-semibold text-slate-900 dark:text-white">Integrations Requiring Credentials or External Hardware</div>
          <div>1. Firebase Cloud Sync &amp; Phone OTP: Requires your Firebase project&apos;s <span className="font-mono">google-services.json</span> and Phone Auth / Firestore rules deployment.</div>
          <div>2. SMS / Push / Email Alerts: Requires MSG91/Twilio/FCM/SMTP credentials in production.</div>
          <div>3. Live Dispenser Telemetry: Automated nozzle meter reading requires authorized OEM petrol pump controller hardware &amp; API access.</div>
        </div>
      </section>
    </div>
  );
};
