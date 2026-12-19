import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  KeyRound,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
  X,
} from 'lucide-react';
import {
  AdminTab,
  Deal,
  FirebaseAdminSession,
  Lang,
  Moderator,
  OtpRequest,
  ServiceAd,
  UserAccount,
} from '../types/escrow';
import { tr } from '../i18n/translations';
import {
  ADMIN_PHONE,
  calcRefundAmounts,
  calcReleaseAmounts,
  formatMoney,
} from '../utils/escrowLogic';
import { AdStatusTag, DealStatusTag } from './StatusTag';

interface AdminDashboardProps {
  deals: Deal[];
  ads: ServiceAd[];
  mods: Moderator[];
  otpRequests: OtpRequest[];
  users: Record<string, UserAccount>;
  platformFees: number;
  firebaseAdmin: FirebaseAdminSession | null;
  activeTab: AdminTab;
  setActiveTab: (t: AdminTab) => void;
  lang: Lang;
  onApproveDeal: (dealId: number, approve: boolean) => Promise<void>;
  onReleaseDeal: (dealId: number) => void;
  onRefundDeal: (dealId: number) => Promise<void>;
  onModerateAd: (adId: number, status: 'ok' | 'no') => Promise<void>;
  onOpenAddMod: () => void;
  onToggleModeratorPermissions: (phone: string, grant: boolean) => Promise<void>;
  onRemoveModerator: (phone: string) => Promise<void>;
  onDeleteOtp: (id: string) => void;
  onClearUsedOtps: () => void;
  onOpenChatDeal: (deal: Deal) => void;
  modSyncUrl?: string;
  getMemberSyncUrl?: (phone: string) => string;
  onEnsureMemberSyncUrl?: (phone: string) => Promise<string | null>;
  dealsSyncError?: string | null;
  onRefreshDeals?: () => Promise<void>;
  onConnectGoogleAdmin?: () => Promise<void>;
}

export function AdminDashboard({
  deals,
  ads,
  mods,
  otpRequests,
  users,
  platformFees,
  firebaseAdmin,
  activeTab,
  setActiveTab,
  lang,
  onApproveDeal,
  onReleaseDeal,
  onRefundDeal,
  onModerateAd,
  onOpenAddMod,
  onToggleModeratorPermissions,
  onRemoveModerator,
  onDeleteOtp,
  onClearUsedOtps,
  onOpenChatDeal,
  modSyncUrl,
  getMemberSyncUrl,
  onEnsureMemberSyncUrl,
  dealsSyncError,
  onRefreshDeals,
  onConnectGoogleAdmin,
}: AdminDashboardProps) {
  const [dealFilter, setDealFilter] = useState<string>('all');
  const [copiedOtpId, setCopiedOtpId] = useState<string | null>(null);
  const [copiedSyncLink, setCopiedSyncLink] = useState(false);
  const [copiedProviderDealId, setCopiedProviderDealId] = useState<number | null>(null);
  const [refreshingDeals, setRefreshingDeals] = useState(false);

  const handleCopyProviderDealLink = async (deal: Deal) => {
    if (!deal.prov) return;
    let url = getMemberSyncUrl ? getMemberSyncUrl(deal.prov) : '';
    if (!url && onEnsureMemberSyncUrl) {
      url = (await onEnsureMemberSyncUrl(deal.prov)) || '';
    }
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedProviderDealId(deal.id);
      window.setTimeout(() => {
        setCopiedProviderDealId((cur) => (cur === deal.id ? null : cur));
      }, 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleRefreshDeals = async () => {
    if (!onRefreshDeals || refreshingDeals) return;
    setRefreshingDeals(true);
    try {
      await onRefreshDeals();
    } finally {
      setRefreshingDeals(false);
    }
  };

  const pendingDeals = deals.filter((d) => !d.approved && d.status === 'new');
  const pendingAds = ads.filter((a) => a.status === 'pending');
  const disputedDeals = deals.filter((d) => d.status === 'disputed');
  const pendingOtps = otpRequests.filter(
    (r) => r.status === 'pending' && Date.now() <= r.expiresAt,
  );
  const hasNonPendingOtps = otpRequests.some(
    (r) => r.status !== 'pending' || Date.now() > r.expiresAt,
  );

  const filteredDeals = deals.filter((d) => (dealFilter === 'all' ? true : d.status === dealFilter));
  const memberAccounts = Object.values(users);

  const handleCopyOtp = async (req: OtpRequest) => {
    try {
      await navigator.clipboard.writeText(req.code);
      setCopiedOtpId(req.id);
      window.setTimeout(() => {
        setCopiedOtpId((cur) => (cur === req.id ? null : cur));
      }, 2000);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const handleCopySyncLink = async () => {
    if (!modSyncUrl) return;
    try {
      await navigator.clipboard.writeText(modSyncUrl);
      setCopiedSyncLink(true);
      window.setTimeout(() => setCopiedSyncLink(false), 2000);
    } catch {
      // Fallback ignored if clipboard denied
    }
  };

  const tabs: { id: AdminTab; label: string; badge?: number }[] = [
    {
      id: 'otp',
      label: tr('رموز التحقق (OTP)', lang),
      badge: pendingOtps.length,
    },
    {
      id: 'approvals',
      label: lang === 'ar' ? 'بانتظار الاعتماد' : 'Approvals',
      badge: pendingDeals.length + pendingAds.length,
    },
    {
      id: 'deals',
      label: lang === 'ar' ? 'التعميدات والنزاعات' : 'Deals & Disputes',
      badge: deals.length,
    },
    { id: 'ads', label: lang === 'ar' ? 'الإعلانات' : 'Listings' },
    { id: 'mods', label: lang === 'ar' ? 'فرع المشرفين' : 'Moderators Branch', badge: mods.length },
    { id: 'users', label: lang === 'ar' ? 'الأعضاء' : 'Members' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Admin Header & KPI Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
              <span className="font-semibold text-[#8f640d] dark:text-[#e8be5a]">
                {tr('لوحة الإدارة', lang)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                <Mail className="w-3.5 h-3.5" />
                {firebaseAdmin
                  ? firebaseAdmin.email
                  : lang === 'ar'
                    ? 'غير مرتبط بحساب Google الإداري'
                    : 'Google Admin not linked'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                <Phone className="w-3.5 h-3.5" />
                {ADMIN_PHONE}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'إدارة المنصة والفروع' : 'Platform & Branch Governance'}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            {onRefreshDeals && (
              <button
                type="button"
                onClick={() => void handleRefreshDeals()}
                disabled={refreshingDeals}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${refreshingDeals ? 'animate-spin' : ''}`} />
                <span>{lang === 'ar' ? 'تحديث التعميدات' : 'Refresh Deals'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenAddMod}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('إضافة مشرف', lang)}</span>
            </button>
          </div>
        </div>

        {!firebaseAdmin && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <p>
                {lang === 'ar'
                  ? 'أنت مسجل حالياً عبر رمز التحقق المحلي. لاستقبال جميع طلبات التعميد السحابية مباشرةً ومزامنتها مع المشرفين، يرجى ربط حساب Google الإداري.'
                  : 'You are signed in locally via OTP. To receive all cloud deal requests directly and sync them to moderators, link your Google Admin account.'}
              </p>
            </div>
            {onConnectGoogleAdmin && (
              <button
                type="button"
                onClick={() => void onConnectGoogleAdmin()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {lang === 'ar' ? 'ربط حساب Google الإداري' : 'Connect Google Admin'}
              </button>
            )}
          </div>
        )}

        {dealsSyncError && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-rose-900 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
              <p>{dealsSyncError}</p>
            </div>
            {onRefreshDeals && (
              <button
                type="button"
                onClick={() => void handleRefreshDeals()}
                disabled={refreshingDeals}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 text-rose-800 dark:text-rose-200 text-xs font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto disabled:opacity-60"
              >
                {lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'إيرادات الرسوم والضريبة' : 'Platform Fees & VAT'}
            </span>
            <span className="text-lg font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums">
              {formatMoney(platformFees, lang)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 text-start hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'تعميدات بانتظار الاعتماد' : 'Pending Approvals'}
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {pendingDeals.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDealFilter('all');
              setActiveTab('deals');
            }}
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 text-start hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
          >
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'إجمالي التعميدات' : 'Total Deals'}
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {deals.length}
              {disputedDeals.length > 0 && (
                <span className="ms-2 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  ({disputedDeals.length} {lang === 'ar' ? 'نزاع' : 'disputes'})
                </span>
              )}
            </span>
          </button>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60">
            <span className="block text-xs text-slate-500 dark:text-slate-400">
              {lang === 'ar' ? 'أعضاء فرع المشرفين' : 'Moderators'}
            </span>
            <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
              {mods.length}
            </span>
          </div>
        </div>
      </section>

      {/* Admin Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-2 ${
                active
                  ? 'bg-[#7c560b] dark:bg-[#d4a235] border-[#7c560b] dark:border-[#d4a235] text-white dark:text-stone-950'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="text-[11px] tabular-nums opacity-85">({tab.badge})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab: Customer OTP Requests (Admin-Only) */}
      {activeTab === 'otp' && (
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
                  <span>
                    {lang === 'ar'
                      ? 'رموز دخول العملاء والمشرفين (OTP)'
                      : 'Customer & Moderator OTP Codes'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'ar'
                    ? 'عندما يطلب أي عميل أو مشرف تسجيل الدخول، يصل الطلب والرمز هنا تلقائياً ومباشرةً لتزوده به. لا يظهر الرمز لهم أبداً.'
                    : 'Whenever a customer or moderator requests login, their OTP code arrives here automatically and is never shown to them.'}
                </p>
              </div>
              {hasNonPendingOtps && (
                <button
                  type="button"
                  onClick={onClearUsedOtps}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 self-start sm:self-auto"
                >
                  {lang === 'ar' ? 'تنظيف المستخدمة والمنتهية' : 'Clear used/expired'}
                </button>
              )}
            </div>
          </div>

          {otpRequests.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500">
              {lang === 'ar'
                ? 'لا توجد طلبات دخول حالياً. عند طلب أي عميل أو مشرف للدخول سيظهر الرمز هنا تلقائياً.'
                : 'No incoming OTP requests yet. Codes will appear here automatically when customers or moderators request login.'}
            </div>
          ) : (
            <div className="space-y-3">
              {otpRequests.map((req) => {
                const isModReq = mods.some((m) => m.phone === req.phone);
                const isExpired = req.status === 'expired' || (req.status === 'pending' && Date.now() > req.expiresAt);
                const isPending = req.status === 'pending' && !isExpired;
                const minsLeft = Math.max(0, Math.ceil((req.expiresAt - Date.now()) / 60_000));
                const waNumber = req.phone.startsWith('05') ? `966${req.phone.slice(1)}` : req.phone;
                const memberSyncUrl = !isModReq && getMemberSyncUrl ? getMemberSyncUrl(req.phone) : '';
                const waMsg = isModReq
                  ? lang === 'ar'
                    ? `مرحباً ${req.name}، رمز التحقق (OTP) الخاص بك للدخول إلى فرع المشرفين في منصة الذهبي للوساطة المالية هو: ${req.code}${modSyncUrl ? `\nرابط مزامنة التعميدات: ${modSyncUrl}` : ''}`
                    : `Hello ${req.name}, your Al-Thahabi Escrow moderator login OTP code is: ${req.code}${modSyncUrl ? `\nDeals sync link: ${modSyncUrl}` : ''}`
                  : lang === 'ar'
                    ? `مرحباً ${req.name}، رمز التحقق (OTP) الخاص بك للدخول إلى منصة الذهبي للوساطة المالية هو: ${req.code}${memberSyncUrl ? `\nرابط حسابك وتعميداتك: ${memberSyncUrl}` : ''}`
                    : `Hello ${req.name}, your Al-Thahabi Escrow login OTP code is: ${req.code}${memberSyncUrl ? `\nYour account & deals link: ${memberSyncUrl}` : ''}`;

                return (
                  <article
                    key={req.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          {req.name}
                        </h3>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            isModReq
                              ? 'bg-amber-50 text-[#7c560b] border-amber-300 dark:bg-amber-950/50 dark:text-[#f0cc6e] dark:border-amber-700'
                              : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {isModReq
                            ? lang === 'ar'
                              ? 'مشرف'
                              : 'Moderator'
                            : lang === 'ar'
                              ? 'عميل'
                              : 'Customer'}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            isPending
                              ? 'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700'
                              : req.status === 'used'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                                : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          {isPending
                            ? lang === 'ar'
                              ? `بانتظار الاستخدام (${minsLeft} د)`
                              : `Pending (${minsLeft}m left)`
                            : req.status === 'used'
                              ? lang === 'ar'
                                ? 'تم الاستخدام'
                                : 'Used'
                              : lang === 'ar'
                                ? 'منتهي الصلاحية'
                                : 'Expired'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span dir="ltr" className="font-mono font-medium text-slate-700 dark:text-slate-300">
                          {req.phone}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {new Date(req.createdAt).toLocaleTimeString(
                            lang === 'ar' ? 'ar-SA' : 'en-US',
                            { hour: '2-digit', minute: '2-digit' },
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        dir="ltr"
                        className={`font-mono font-bold text-xl tracking-[0.25em] px-3.5 py-1.5 rounded-xl border ${
                          isPending
                            ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-[#7c560b] dark:text-[#f0cc6e]'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 line-through'
                        }`}
                      >
                        {req.code}
                      </span>

                      {isPending && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopyOtp(req)}
                            className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                          >
                            {copiedOtpId === req.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>{lang === 'ar' ? 'تم النسخ' : 'Copied'}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>{lang === 'ar' ? 'نسخ' : 'Copy'}</span>
                              </>
                            )}
                          </button>

                          <a
                            href={`https://wa.me/${waNumber}?text=${encodeURIComponent(waMsg)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:opacity-90 inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'إرسال واتساب' : 'WhatsApp'}</span>
                          </a>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteOtp(req.id)}
                        aria-label={lang === 'ar' ? 'حذف الرمز' : 'Delete OTP'}
                        className="min-h-[38px] min-w-[38px] rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab: Approvals */}
      {activeTab === 'approvals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'طلبات التعميد الجديدة' : 'Pending Escrow Requests'}
            </h2>
            {pendingDeals.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 space-y-3">
                <p>
                  {lang === 'ar'
                    ? 'لا توجد طلبات تعميد بانتظار الاعتماد.'
                    : 'No pending deal approvals.'}
                </p>
                {deals.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDealFilter('all');
                      setActiveTab('deals');
                    }}
                    className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs font-semibold"
                  >
                    {lang === 'ar'
                      ? `عرض جميع التعميدات (${deals.length})`
                      : `View all deals (${deals.length})`}
                  </button>
                )}
              </div>
            ) : (
              pendingDeals.map((d) => (
                <article
                  key={d.id}
                  className="motion-card rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md hover:shadow-slate-900/5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                          #{d.orderNo}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span>{lang === 'ar' ? 'طالب الخدمة:' : 'Requester:'}</span>
                          <span dir="ltr" className="font-mono font-medium text-slate-800 dark:text-slate-200">
                            {d.req}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span>{lang === 'ar' ? 'مقدم الخدمة:' : 'Provider:'}</span>
                          <span dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white">
                            {d.prov || (lang === 'ar' ? 'غير محدد' : 'Not set')}
                          </span>
                          <span
                            className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                              d.providerAddedToGroup && d.prov
                                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {d.providerAddedToGroup && d.prov
                              ? lang === 'ar'
                                ? 'مضاف'
                                : 'Added'
                              : lang === 'ar'
                                ? 'لم يضف بعد'
                                : 'Not added yet'}
                          </span>
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{d.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{d.desc}</p>
                    </div>
                    <span className="text-sm font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums shrink-0">
                      {formatMoney(d.amount, lang)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onApproveDeal(d.id, true)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('اعتماد', lang)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onApproveDeal(d.id, false)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{tr('رفض', lang)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenChatDeal(d)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{tr('دردشة المجموعة', lang)}</span>
                      <span className="tabular-nums opacity-75">({d.msgs.length})</span>
                    </button>
                    {d.prov && d.providerAddedToGroup && (getMemberSyncUrl || onEnsureMemberSyncUrl) && (
                      <button
                        type="button"
                        onClick={() => void handleCopyProviderDealLink(d)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5"
                      >
                        {copiedProviderDealId === d.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedProviderDealId === d.id
                            ? lang === 'ar'
                              ? 'تم نسخ رابط مقدم الخدمة'
                              : 'Link copied'
                            : lang === 'ar'
                              ? 'رابط حساب مقدم الخدمة'
                              : 'Provider link'}
                        </span>
                      </button>
                    )}
                  </div>
                </article>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {lang === 'ar' ? 'إعلانات الخدمات الجديدة' : 'Pending Service Listings'}
            </h2>
            {pendingAds.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
                {lang === 'ar' ? 'لا توجد إعلانات بانتظار المراجعة.' : 'No pending listings.'}
              </div>
            ) : (
              pendingAds.map((ad) => (
                <article
                  key={ad.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500">
                        {tr(ad.cat, lang)} · {ad.name}
                      </p>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{ad.title}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{ad.desc}</p>
                    </div>
                    <span className="text-sm font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums shrink-0">
                      {formatMoney(ad.price, lang)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'ok')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('اعتماد', lang)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'no')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{tr('رفض', lang)}</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        </div>
      )}

      {/* Tab: Deals & Disputes */}
      {activeTab === 'deals' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {[
              { k: 'all', l: tr('الكل', lang) },
              { k: 'new', l: lang === 'ar' ? 'جديد' : 'New' },
              { k: 'funded', l: tr('محجوز بالضمان', lang) },
              { k: 'delivered', l: tr('تم التسليم', lang) },
              { k: 'disputed', l: tr('متنازع عليه', lang) },
              { k: 'released', l: tr('مكتمل ومفرج', lang) },
              { k: 'cancelled', l: tr('ملغي', lang) },
            ].map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setDealFilter(f.k)}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium ${
                  dealFilter === f.k
                    ? 'bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.l}
              </button>
            ))}
          </div>

          {filteredDeals.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 space-y-3">
              <p>
                {lang === 'ar' ? 'لا توجد تعميدات في هذا التصنيف.' : 'No deals match this filter.'}
              </p>
              {dealFilter !== 'all' && deals.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDealFilter('all')}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  {lang === 'ar' ? `عرض الكل (${deals.length})` : `Show all (${deals.length})`}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredDeals.map((d) => {
                const rel = calcReleaseAmounts(d.amount);
                const ref = calcRefundAmounts(d.amount);
                const canResolve = d.status === 'funded' || d.status === 'delivered' || d.status === 'disputed';
                return (
                  <article
                    key={d.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                            #{d.orderNo}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span>{lang === 'ar' ? 'طالب الخدمة:' : 'Requester:'}</span>
                            <span dir="ltr" className="font-mono font-medium text-slate-800 dark:text-slate-200">
                              {d.req}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span>{lang === 'ar' ? 'مقدم الخدمة:' : 'Provider:'}</span>
                            <span dir="ltr" className="font-mono font-semibold text-slate-900 dark:text-white">
                              {d.prov || (lang === 'ar' ? 'غير محدد' : 'Not set')}
                            </span>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                d.providerAddedToGroup && d.prov
                                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                                  : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                              }`}
                            >
                              {d.providerAddedToGroup && d.prov
                                ? lang === 'ar'
                                  ? 'مضاف'
                                  : 'Added'
                                : lang === 'ar'
                                  ? 'لم يضف بعد'
                                  : 'Not added yet'}
                            </span>
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{d.title}</h3>
                      </div>
                      <div className="flex items-center gap-3">
                        <DealStatusTag status={d.status} approved={d.approved} lang={lang} />
                        <span className="text-base font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums">
                          {formatMoney(d.amount, lang)}
                        </span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                      {!d.approved && d.status === 'new' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void onApproveDeal(d.id, true)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            {tr('اعتماد', lang)}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onApproveDeal(d.id, false)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                          >
                            {tr('رفض', lang)}
                          </button>
                        </>
                      )}

                      {canResolve && (
                        <>
                          <button
                            type="button"
                            onClick={() => onReleaseDeal(d.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                          >
                            {lang === 'ar'
                              ? `تحرير لمقدم الخدمة (${formatMoney(rel.providerReceives, lang)} كامل)`
                              : `Release Full (${formatMoney(rel.providerReceives, lang)})`}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onRefundDeal(d.id)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
                          >
                            {lang === 'ar'
                              ? `إرجاع لطالب الخدمة (${formatMoney(ref.requesterRefund, lang)} بعد خصم ${formatMoney(ref.platformFeeTotal, lang)})`
                              : `Refund Minus Fee (${formatMoney(ref.requesterRefund, lang)})`}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => onOpenChatDeal(d)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{tr('دردشة المجموعة', lang)}</span>
                        <span className="tabular-nums opacity-75">({d.msgs.length})</span>
                      </button>
                      {d.prov && d.providerAddedToGroup && (getMemberSyncUrl || onEnsureMemberSyncUrl) && (
                        <button
                          type="button"
                          onClick={() => void handleCopyProviderDealLink(d)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5"
                        >
                          {copiedProviderDealId === d.id ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedProviderDealId === d.id
                              ? lang === 'ar'
                                ? 'تم نسخ رابط مقدم الخدمة'
                                : 'Link copied'
                              : lang === 'ar'
                                ? 'رابط حساب مقدم الخدمة'
                                : 'Provider link'}
                          </span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Tab: Ads */}
      {activeTab === 'ads' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ads.map((ad) => (
            <article
              key={ad.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">
                    {tr(ad.cat, lang)} · {ad.name} · <span className="font-mono">{ad.phone}</span>
                  </p>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">{ad.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{ad.desc}</p>
                </div>
                <AdStatusTag status={ad.status} lang={lang} />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-sm font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums">
                  {formatMoney(ad.price, lang)}
                </span>
                <div className="flex items-center gap-2">
                  {ad.status !== 'ok' && (
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'ok')}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      {tr('اعتماد', lang)}
                    </button>
                  )}
                  {ad.status !== 'no' && (
                    <button
                      type="button"
                      onClick={() => void onModerateAd(ad.id, 'no')}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold"
                    >
                      {tr('رفض', lang)}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Tab: Moderators Branch */}
      {activeTab === 'mods' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('فرع المشرفين', lang)}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'ar'
                  ? 'حسابات المشرفين المضافة هنا تكون في وضع المتابعة حتى يتم منحها الصلاحيات من قِبل الإدارة لاحقاً.'
                  : 'Added moderators remain in view-only monitoring until specific permissions are granted later.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start">
              {modSyncUrl && (
                <button
                  type="button"
                  onClick={() => void handleCopySyncLink()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  {copiedSyncLink ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>{lang === 'ar' ? 'تم نسخ رابط المزامنة' : 'Sync link copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>{lang === 'ar' ? 'نسخ رابط مزامنة التعميدات للمشرفين' : 'Copy Moderator Sync Link'}</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={onOpenAddMod}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{tr('إضافة مشرف', lang)}</span>
              </button>
            </div>
          </div>

          {mods.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              {lang === 'ar' ? 'لا يوجد مشرفون مضافون في فرع المشرفين حالياً.' : 'No moderators added yet.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {mods.map((m) => (
                <div key={m.phone} className="py-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{m.name}</p>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          m.permissionsGranted
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                        }`}
                      >
                        {m.permissionsGranted ? (
                          <ShieldCheck className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>
                          {m.permissionsGranted
                            ? lang === 'ar'
                              ? 'صلاحيات مفعّلة'
                              : 'Granted'
                            : lang === 'ar'
                              ? 'بدون صلاحيات'
                              : 'Revoked'}
                        </span>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span dir="ltr" className="font-mono">
                        {m.phone}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{m.permissionsNote}</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onToggleModeratorPermissions(m.phone, !m.permissionsGranted)
                      }
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                        m.permissionsGranted
                          ? 'border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      {m.permissionsGranted ? (
                        <>
                          <ShieldOff className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'سحب الصلاحيات' : 'Revoke'}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>{lang === 'ar' ? 'منح الصلاحيات' : 'Grant'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRemoveModerator(m.phone)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{tr('إزالة', lang)}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab: Members */}
      {activeTab === 'users' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/70 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start px-4 py-3 font-medium">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                  <th className="text-start px-4 py-3 font-medium">{lang === 'ar' ? 'الجوال' : 'Phone'}</th>
                  <th className="text-start px-4 py-3 font-medium">{lang === 'ar' ? 'الفرع' : 'Branch'}</th>
                  <th className="text-end px-4 py-3 font-medium">{lang === 'ar' ? 'التوثيق' : 'Verification'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {memberAccounts.map((u) => {
                  const roleLabel =
                    u.phone === ADMIN_PHONE
                      ? lang === 'ar'
                        ? 'الآدمن الرئيسي'
                        : 'Admin'
                      : mods.some((m) => m.phone === u.phone)
                        ? tr('فرع المشرفين', lang)
                        : tr('فرع طالب الخدمة ومقدم الخدمة', lang);
                  return (
                    <tr key={u.phone} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{u.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300" dir="ltr">
                        {u.phone}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{roleLabel}</td>
                      <td className="px-4 py-3 text-end text-xs font-medium text-slate-700 dark:text-slate-300">
                        {u.verified ? (lang === 'ar' ? 'موثق' : 'Verified') : lang === 'ar' ? 'غير موثق' : 'Unverified'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
