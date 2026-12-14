import React, { useState } from 'react';
import { Download, Fuel, MapPin, MessageSquarePlus, Phone, Receipt, Sparkles, Star, User } from 'lucide-react';
import type { FuelManagerDatabase, UserAccount } from '../../domain/types';
import { formatINR, formatIndianDate, formatIndianDateTime, formatLitres } from '../../domain/calculations';
import { downloadRealPdfReport } from '../../services/pdfReport';
import { t, type Language } from '../../i18n/translations';

interface CustomerPortalViewProps {
  lang: Language;
  user: UserAccount;
  db: FuelManagerDatabase;
  activeTab: 'home' | 'receipts' | 'complaints' | 'feedback' | 'profile';
  onSubmitComplaint: (payload: { subject: string; description: string; photoUrl?: string }) => Promise<void>;
  onSubmitFeedback: (payload: { rating: number; comment: string }) => Promise<void>;
  onOpenAi?: () => void;
}

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  lang,
  user,
  db,
  activeTab,
  onSubmitComplaint,
  onSubmitFeedback,
  onOpenAi,
}) => {
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | undefined>(undefined);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const customerProfile = db.customers.find((c) => c.id === user.id || c.mobile === user.mobile);
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(db.settings.mapsQuery || db.settings.businessName)}`;

  return (
    <div className="space-y-6">
      {savedNotice && (
        <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {savedNotice}
        </div>
      )}

      {activeTab === 'home' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-gradient-to-br from-blue-700 to-blue-900 text-white p-6 space-y-3">
            <h2 className="font-display text-xl font-bold">{db.settings.businessName}</h2>
            <p className="text-xs text-blue-100">{db.settings.dealerAuthorizationNote}</p>
            <div className="flex flex-wrap gap-4 pt-2 text-xs text-blue-50">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-4 h-4" aria-hidden="true" />
                {db.settings.address}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-4 h-4" aria-hidden="true" />
                {db.settings.contactNumber}
              </span>
            </div>
            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              <a
                href={mapsHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-blue-800 text-xs font-semibold hover:bg-blue-50 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                Open in Google Maps
              </a>
              {onOpenAi && (
                <button
                  type="button"
                  onClick={onOpenAi}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-blue-300/60 bg-blue-600/40 text-white text-xs font-semibold hover:bg-blue-600/60 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {t(lang, 'navAiAssistant')}
                </button>
              )}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Fuel className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Today&apos;s Fuel Rates
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {db.fuelTypes.map((ft) => (
                <div key={ft.code} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <div className="text-xs text-slate-500">{lang === 'hi' ? ft.nameHi : ft.nameEn}</div>
                  <div className="mt-1 font-mono text-2xl font-bold text-blue-700 dark:text-blue-400">
                    {formatINR(ft.sellingPricePerLitre)} <span className="text-xs font-normal text-slate-500">/ L</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Digital Receipts</h3>
            <p className="text-xs text-slate-500">
              You have {db.receipts.length} digital fuel receipts available.
            </p>
          </section>
        </div>
      )}

      {activeTab === 'receipts' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Receipt className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{t(lang, 'navReceipts')}</h3>
          </div>
          {db.receipts.length === 0 ? (
            <p className="p-5 text-xs text-slate-500">No digital receipts found for your mobile number.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.receipts.map((r) => (
                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white">
                      {r.receiptNumber} · {t(lang, r.fuelType)} · {formatLitres(r.quantityLitres)}
                    </div>
                    <div className="text-slate-500">
                      {formatIndianDateTime(r.timestamp)} · {r.nozzleLabel} · {r.paymentMethod}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {formatINR(r.totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        downloadRealPdfReport(
                          {
                            title: `Fuel Receipt ${r.receiptNumber}`,
                            subtitle: formatIndianDateTime(r.timestamp),
                            businessName: db.settings.businessName,
                            generatedBy: 'Customer Portal',
                            sections: [
                              {
                                heading: 'Receipt Details',
                                rows: [
                                  { label: 'Vehicle Number', value: r.vehicleNumber || '—' },
                                  { label: 'Fuel Type', value: r.fuelType },
                                  { label: 'Quantity', value: formatLitres(r.quantityLitres) },
                                  { label: 'Rate / Litre', value: formatINR(r.pricePerLitre) },
                                  { label: 'Total Paid', value: formatINR(r.totalAmount) },
                                  { label: 'Payment Method', value: r.paymentMethod },
                                ],
                              },
                            ],
                          },
                          `${r.receiptNumber}.pdf`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'complaints' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-blue-600" aria-hidden="true" />
              Submit Support Complaint
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSubmitComplaint({ subject, description, photoUrl });
                setSubject('');
                setDescription('');
                setPhotoUrl(undefined);
                setSavedNotice('Complaint submitted and ticket assigned.');
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Complaint Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <textarea
                rows={3}
                required
                placeholder="Describe your issue..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="px-3 py-2 text-xs font-medium rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer">
                  <input type="file" accept="image/*" onChange={handlePhoto} className="hidden" />
                  {photoUrl ? 'Photo Attached' : 'Upload Photo (Optional)'}
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer"
                >
                  Submit Complaint
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">My Complaint Tracking</h3>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {db.complaints.map((c) => (
                <div key={c.id} className="p-4 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {c.ticketNumber} · {c.subject}
                    </span>
                    <span className="font-semibold text-blue-700 dark:text-blue-400">{c.status}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">{c.description}</p>
                  {c.resolutionNote && <p className="text-emerald-700 dark:text-emerald-400">Station Update: {c.resolutionNote}</p>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'feedback' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Star className="w-4 h-4 text-amber-500" aria-hidden="true" />
            Rate Your Experience at {db.settings.businessName}
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onSubmitFeedback({ rating, comment });
              setComment('');
              setSavedNotice('Thank you for your feedback.');
            }}
            className="space-y-3"
          >
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    rating >= star
                      ? 'bg-amber-500 border-amber-500 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {star} ★
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              placeholder="Share your feedback..."
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-lg bg-blue-700 text-white cursor-pointer">
              Submit Feedback
            </button>
          </form>
        </section>
      )}

      {activeTab === 'profile' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center">
              <User className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{user.name}</h3>
              <p className="text-xs font-mono text-slate-500">{user.mobile}</p>
            </div>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>Vehicle: <span className="font-mono">{customerProfile?.vehicleNumber || 'Not specified'}</span></div>
            <div>Registered: {customerProfile ? formatIndianDate(customerProfile.registeredAt) : 'Today'}</div>
            <div>Customer Support: {db.settings.contactNumber}</div>
          </div>
        </section>
      )}
    </div>
  );
};
