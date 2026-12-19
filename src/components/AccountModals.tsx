import { FormEvent, useState } from 'react';
import { X } from 'lucide-react';
import { Lang } from '../types/escrow';
import { tr } from '../i18n/translations';

export function AddModeratorModal({
  lang,
  onClose,
  onConfirm,
}: {
  lang: Lang;
  onClose: () => void;
  onConfirm: (name: string, phone: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await onConfirm(name, phone);
      if (!res.ok) {
        setError(res.error || 'تعذر إضافة المشرف');
        return;
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('إضافة مشرف', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {tr('إضافة مشرف', lang)}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {lang === 'ar'
            ? 'سيتم إدراج الحساب ضمن فرع المشرفين بدون صلاحيات تعديل، لحين تحديد الصلاحيات لاحقاً.'
            : 'The account will be placed in the Moderators Branch without edit permissions until assigned later.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {tr('الاسم الكامل', lang)}
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'ar' ? 'اسم المشرف' : 'Moderator name'}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {tr('رقم الجوال', lang)}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[40px] px-5 rounded-xl bg-[#94680d] dark:bg-[#d4a235] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold disabled:opacity-60"
            >
              {tr('إضافة مشرف', lang)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
