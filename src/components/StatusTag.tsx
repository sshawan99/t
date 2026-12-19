import { AlertTriangle, CheckCircle2, CircleDashed, Clock, ShieldCheck, XCircle } from 'lucide-react';
import { AdStatus, DealStatus, Lang } from '../types/escrow';
import { tr } from '../i18n/translations';

interface DealStatusTagProps {
  status: DealStatus;
  approved: boolean;
  lang: Lang;
}

export function DealStatusTag({ status, approved, lang }: DealStatusTagProps) {
  let label = tr('بانتظار الاعتماد', lang);
  let style =
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  let Icon = CircleDashed;

  if (status === 'new' && approved) {
    label = tr('معتمد — بانتظار الإيداع', lang);
    style =
      'bg-yellow-50 text-yellow-900 border-yellow-200 dark:bg-yellow-950/50 dark:text-yellow-300 dark:border-yellow-800';
    Icon = Clock;
  } else if (status === 'funded') {
    label = tr('محجوز بالضمان', lang);
    style =
      'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700';
    Icon = ShieldCheck;
  } else if (status === 'delivered') {
    label = tr('تم التسليم', lang);
    style =
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    Icon = Clock;
  } else if (status === 'released') {
    label = tr('مكتمل ومفرج', lang);
    style =
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
    Icon = CheckCircle2;
  } else if (status === 'disputed') {
    label = tr('متنازع عليه', lang);
    style =
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    Icon = AlertTriangle;
  } else if (status === 'cancelled') {
    label = tr('ملغي', lang);
    style =
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700';
    Icon = XCircle;
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}

export function AdStatusTag({ status, lang }: { status: AdStatus; lang: Lang }) {
  const map: Record<
    AdStatus,
    { label: string; style: string; Icon: typeof CheckCircle2 }
  > = {
    ok: {
      label: tr('منشور', lang),
      style:
        'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      Icon: CheckCircle2,
    },
    pending: {
      label: tr('بانتظار المراجعة', lang),
      style:
        'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      Icon: CircleDashed,
    },
    no: {
      label: tr('مرفوض', lang),
      style:
        'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
      Icon: XCircle,
    },
  };
  const cfg = map[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${cfg.style}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}
