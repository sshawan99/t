import { Check, Clock, Eye, Lock, MessageSquare, ShieldCheck, Users, X } from 'lucide-react';
import { Deal, Lang, Moderator, ServiceAd, UserAccount } from '../types/escrow';
import { tr } from '../i18n/translations';
import { formatMoney } from '../utils/escrowLogic';
import { AdStatusTag, DealStatusTag } from './StatusTag';

interface ModeratorsBranchViewProps {
  user: UserAccount;
  moderatorRecord?: Moderator;
  deals: Deal[];
  ads: ServiceAd[];
  lang: Lang;
  onApproveDeal: (dealId: number, approve: boolean) => Promise<void>;
  onModerateAd: (adId: number, status: 'ok' | 'no') => Promise<void>;
  onOpenChatDeal: (deal: Deal) => void;
  hasCloudSync?: boolean;
}

export function ModeratorsBranchView({
  user,
  moderatorRecord,
  deals,
  ads,
  lang,
  onApproveDeal,
  onModerateAd,
  onOpenChatDeal,
  hasCloudSync,
}: ModeratorsBranchViewProps) {
  const canAct = Boolean(moderatorRecord?.permissionsGranted);

  return (
    <div className="motion-enter max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Moderators Branch Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Users className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
              <span className="font-semibold text-[#8f640d] dark:text-[#e8be5a]">
                {tr('فرع المشرفين', lang)}
              </span>
              <span aria-hidden="true">·</span>
              <span dir="ltr" className="font-mono">
                {user.phone}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {moderatorRecord?.name || user.name}
            </h1>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              canAct
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                : 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
            }`}
          >
            {canAct ? (
              <ShieldCheck className="w-4 h-4 shrink-0" />
            ) : (
              <Clock className="w-4 h-4 shrink-0" />
            )}
            <span>
              {canAct
                ? lang === 'ar'
                  ? 'صلاحيات مفعّلة'
                  : 'Permissions Granted'
                : tr('بانتظار منح الصلاحيات لاحقاً', lang)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 flex items-start gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          {canAct ? (
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          )}
          <p className="leading-relaxed">
            {canAct
              ? lang === 'ar'
                ? 'صلاحيات الإشراف مفعّلة لحسابك: يمكنك اعتماد أو رفض طلبات التعميد الجديدة، ومراجعة الإعلانات، ومتابعة المحادثات.'
                : 'Moderation permissions are active: you can approve/reject pending deals, moderate listings, and open deal chats.'
              : lang === 'ar'
                ? 'أنت حالياً في وضع المتابعة فقط (تم سحب أو عدم منح صلاحيات التعديل). يمكن للإدارة الرئيسية منح أو سحب الصلاحيات في أي وقت.'
                : 'You are currently in view-only mode. The Administrator can grant or revoke moderation permissions at any time.'}
          </p>
        </div>
      </section>

      {/* Deals & Listings Moderation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
              <span>{lang === 'ar' ? 'متابعة التعميدات' : 'Escrow Deals Overview'}</span>
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{deals.length}</span>
          </div>

          {deals.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <p className="text-sm text-slate-500">
                {lang === 'ar' ? 'لا توجد تعميدات مسجلة حالياً.' : 'No deals recorded.'}
              </p>
              {!hasCloudSync && (
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed max-w-sm mx-auto">
                  {lang === 'ar'
                    ? 'إذا كنت تستخدم جهازاً مختلفاً عن جهاز الإدارة، افتح «رابط مزامنة التعميدات» المرسل لك من الإدارة عبر الواتساب لتظهر لك جميع التعميدات تلقائياً.'
                    : 'If you are using a separate device from Admin, open the Moderator Sync Link sent by Admin to view all deals live.'}
                </p>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deals.slice(0, 20).map((d) => (
                <div key={d.id} className="py-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        #{d.orderNo} — {d.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums font-semibold text-[#7c560b] dark:text-[#f0cc6e]">
                          {formatMoney(d.amount, lang)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span>{lang === 'ar' ? 'طالب الخدمة:' : 'Requester:'}</span>
                          <span dir="ltr" className="font-mono text-slate-700 dark:text-slate-200">
                            {d.req}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span>{lang === 'ar' ? 'مقدم الخدمة:' : 'Provider:'}</span>
                          <span dir="ltr" className="font-mono font-semibold text-slate-800 dark:text-slate-100">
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
                    </div>
                    <DealStatusTag status={d.status} approved={d.approved} lang={lang} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canAct && !d.approved && d.status === 'new' && (
                      <>
                        <button
                          type="button"
                          onClick={() => void onApproveDeal(d.id, true)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{tr('اعتماد', lang)}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onApproveDeal(d.id, false)}
                          className="min-h-[34px] px-3 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{tr('رفض', lang)}</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenChatDeal(d)}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>{tr('دردشة المجموعة', lang)}</span>
                      <span className="tabular-nums opacity-75">({d.msgs.length})</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
              <span>{lang === 'ar' ? 'متابعة الإعلانات' : 'Listings Overview'}</span>
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{ads.length}</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ads.slice(0, 20).map((ad) => (
              <div key={ad.id} className="py-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{ad.title}</p>
                    <p className="text-xs text-slate-500">
                      {ad.name} · {formatMoney(ad.price, lang)}
                    </p>
                  </div>
                  <AdStatusTag status={ad.status} lang={lang} />
                </div>
                {canAct && (
                  <div className="flex items-center gap-2">
                    {ad.status !== 'ok' && (
                      <button
                        type="button"
                        onClick={() => void onModerateAd(ad.id, 'ok')}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{tr('اعتماد', lang)}</span>
                      </button>
                    )}
                    {ad.status !== 'no' && (
                      <button
                        type="button"
                        onClick={() => void onModerateAd(ad.id, 'no')}
                        className="min-h-[34px] px-3 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{tr('رفض', lang)}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
