import { Clock, Eye, Lock, Users } from 'lucide-react';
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
}

export function ModeratorsBranchView({
  user,
  moderatorRecord,
  deals,
  ads,
  lang,
}: ModeratorsBranchViewProps) {
  return (
    <div className="motion-enter max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Moderators Branch Header */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Users className="w-4 h-4 text-[#0f766e]" />
              <span className="font-semibold text-[#0f766e] dark:text-teal-400">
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

          <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Clock className="w-4 h-4 shrink-0" />
            <span>
              {moderatorRecord?.permissionsGranted
                ? lang === 'ar'
                  ? 'صلاحيات مفعلة'
                  : 'Permissions Granted'
                : tr('بانتظار منح الصلاحيات لاحقاً', lang)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-4 flex items-start gap-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {lang === 'ar'
              ? 'أنت مسجل حالياً في فرع المشرفين بوضع المتابعة فقط. سيتم تحديد ومنح الصلاحيات الإدارية التفصيلية من قِبل الإدارة الرئيسية لاحقاً.'
              : 'You are currently in the Moderators Branch with view-only access. Specific moderation permissions will be assigned by the Administrator later.'}
          </p>
        </div>
      </section>

      {/* Read-Only Monitoring Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#0f766e]" />
              <span>{lang === 'ar' ? 'متابعة التعميدات' : 'Escrow Deals Overview'}</span>
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{deals.length}</span>
          </div>

          {deals.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              {lang === 'ar' ? 'لا توجد تعميدات مسجلة حالياً.' : 'No deals recorded.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deals.slice(0, 20).map((d) => (
                <div key={d.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      #{d.orderNo} — {d.title}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">{formatMoney(d.amount, lang)}</p>
                  </div>
                  <DealStatusTag status={d.status} approved={d.approved} lang={lang} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Eye className="w-4 h-4 text-[#0f766e]" />
              <span>{lang === 'ar' ? 'متابعة الإعلانات' : 'Listings Overview'}</span>
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">{ads.length}</span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {ads.slice(0, 20).map((ad) => (
              <div key={ad.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{ad.title}</p>
                  <p className="text-xs text-slate-500">
                    {ad.name} · {formatMoney(ad.price, lang)}
                  </p>
                </div>
                <AdStatusTag status={ad.status} lang={lang} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
