import { FormEvent, useMemo, useState } from 'react';
import { Send, Star, X } from 'lucide-react';
import { Deal, Lang, ServiceAd } from '../types/escrow';
import { tr } from '../i18n/translations';
import { calcRefundAmounts, calcReleaseAmounts, feeOf, formatMoney } from '../utils/escrowLogic';

interface NewDealModalProps {
  prefillAd: ServiceAd | null;
  lang: Lang;
  onClose: () => void;
  onCreateDeal: (input: {
    providerPhone: string;
    title: string;
    desc: string;
    amount: number;
    days: number;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function NewDealModal({
  prefillAd,
  lang,
  onClose,
  onCreateDeal,
}: NewDealModalProps) {
  const [providerPhone, setProviderPhone] = useState(prefillAd?.phone || '');
  const [title, setTitle] = useState(prefillAd?.title || '');
  const [desc, setDesc] = useState(prefillAd ? `طلب تعميد لخدمة: ${prefillAd.title}` : '');
  const [amountStr, setAmountStr] = useState(prefillAd ? String(prefillAd.price) : '500');
  const [daysStr, setDaysStr] = useState('3');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const numericAmount = Math.max(0, Number(amountStr) || 0);
  const fees = useMemo(() => feeOf(numericAmount), [numericAmount]);
  const releaseInfo = useMemo(() => calcReleaseAmounts(numericAmount), [numericAmount]);
  const refundInfo = useMemo(() => calcRefundAmounts(numericAmount), [numericAmount]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await onCreateDeal({
        providerPhone,
        title,
        desc,
        amount: Number(amountStr),
        days: Number(daysStr),
      });
      if (!res.ok) {
        setError(res.error || 'تعذر إنشاء التعميد');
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
      aria-label={tr('طلب تعميد جديد', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {tr('طلب تعميد جديد', lang)}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'جوال مقدم الخدمة' : 'Provider Mobile'}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={providerPhone}
              onChange={(e) => setProviderPhone(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'عنوان التعميد' : 'Deal Title'}
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: تصميم شعار احترافي' : 'e.g. Logo design'}
              className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'مبلغ التعميد (ر.س)' : 'Amount (SAR)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min="1"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {lang === 'ar' ? 'مدة التنفيذ (أيام)' : 'Duration (Days)'}
              </label>
              <input
                type="number"
                dir="ltr"
                min="1"
                max="90"
                value={daysStr}
                onChange={(e) => setDaysStr(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              {lang === 'ar' ? 'تفاصيل الاتفاق' : 'Scope & Deliverables'}
            </label>
            <textarea
              rows={3}
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder={lang === 'ar' ? 'اكتب شروط التسليم والمواصفات بوضوح...' : 'Describe deliverables clearly...'}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-white"
            />
          </div>

          {/* Live Fee & VAT Summary */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{tr('المبلغ الصافي', lang)}</span>
              <span className="font-mono tabular-nums">{formatMoney(numericAmount, lang)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{tr('العمولة', lang)}</span>
              <span className="font-mono tabular-nums">{formatMoney(fees.f, lang)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{tr('ضريبة القيمة المضافة 15%', lang)}</span>
              <span className="font-mono tabular-nums">{formatMoney(fees.v, lang)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 dark:text-white pt-1.5 border-t border-slate-200 dark:border-slate-800">
              <span>{tr('الإجمالي المطلوب', lang)}</span>
              <span className="font-mono tabular-nums">
                {formatMoney(releaseInfo.requesterPaid, lang)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 leading-relaxed">
              {lang === 'ar'
                ? `عند التحرير يستلم مقدم الخدمة ${formatMoney(releaseInfo.providerReceives, lang)} كاملاً. وعند الإرجاع يُرد لطالب الخدمة ${formatMoney(refundInfo.requesterRefund, lang)} بعد خصم الرسوم والضريبة للمنصة.`
                : `Provider receives ${formatMoney(releaseInfo.providerReceives, lang)} on release; requester receives ${formatMoney(refundInfo.requesterRefund, lang)} on refund minus platform fee & VAT.`}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {lang === 'ar' ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-5 rounded-xl bg-[#0f766e] text-white text-xs sm:text-sm font-semibold hover:opacity-95 disabled:opacity-60"
            >
              {lang === 'ar' ? 'إرسال طلب التعميد' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function DepositDealModal({
  deal,
  lang,
  onClose,
  onConfirm,
}: {
  deal: Deal;
  lang: Lang;
  onClose: () => void;
  onConfirm: (dealId: number, paymentMethod: string) => { ok: boolean; error?: string };
}) {
  const [paymentMethod, setPaymentMethod] = useState('مدى');
  const [error, setError] = useState<string | null>(null);
  const { t } = feeOf(deal.amount);
  const total = +(deal.amount + t).toFixed(2);

  const handleConfirm = () => {
    const res = onConfirm(deal.id, paymentMethod);
    if (!res.ok) {
      setError(res.error || 'تعذر الدفع');
      return;
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('إيداع المبلغ', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {tr('إيداع المبلغ', lang)} — #{deal.orderNo}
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

        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 p-4 space-y-2 text-xs">
          <div className="flex justify-between">
            <span>{tr('المبلغ الصافي', lang)}</span>
            <span className="font-mono tabular-nums">{formatMoney(deal.amount, lang)}</span>
          </div>
          <div className="flex justify-between">
            <span>{tr('العمولة والضريبة', lang)}</span>
            <span className="font-mono tabular-nums">{formatMoney(t, lang)}</span>
          </div>
          <div className="flex justify-between font-bold text-sm pt-2 border-t border-slate-200 dark:border-slate-800">
            <span>{tr('الإجمالي المطلوب', lang)}</span>
            <span className="font-mono tabular-nums">{formatMoney(total, lang)}</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            {tr('وسيلة الدفع', lang)}
          </label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-white"
          >
            <option value="مدى">مدى (Mada)</option>
            <option value="Apple Pay">Apple Pay</option>
            <option value="تحويل بنكي">تحويل بنكي</option>
          </select>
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
            type="button"
            onClick={handleConfirm}
            className="min-h-[40px] px-5 rounded-xl bg-[#0f766e] text-white text-xs sm:text-sm font-semibold"
          >
            {lang === 'ar' ? `دفع وإيداع ${formatMoney(total, lang)}` : `Pay ${formatMoney(total, lang)}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ReleaseDealModal({
  deal,
  lang,
  onClose,
  onConfirm,
}: {
  deal: Deal;
  lang: Lang;
  onClose: () => void;
  onConfirm: (dealId: number) => void;
}) {
  const { providerReceives, platformFeeTotal } = calcReleaseAmounts(deal.amount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('اعتماد وإفراج', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          {tr('اعتماد وإفراج', lang)} — #{deal.orderNo}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          {lang === 'ar'
            ? `بتأكيدك هذا، سيتم تحرير مبلغ ${formatMoney(providerReceives, lang)} كاملاً لمقدم الخدمة، وتُخصم الرسوم والضريبة (${formatMoney(platformFeeTotal, lang)}) للمنصة.`
            : `Confirming releases ${formatMoney(providerReceives, lang)} in full to the provider while deducting ${formatMoney(platformFeeTotal, lang)} fee & VAT for the platform.`}
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(deal.id);
              onClose();
            }}
            className="min-h-[40px] px-5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold"
          >
            {tr('اعتماد وإفراج', lang)}
          </button>
        </div>
      </div>
    </div>
  );
}

export function DisputeDealModal({
  deal,
  lang,
  onClose,
  onConfirm,
}: {
  deal: Deal;
  lang: Lang;
  onClose: () => void;
  onConfirm: (dealId: number, reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const { requesterRefund, platformFeeTotal } = calcRefundAmounts(deal.amount);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('فتح نزاع', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          {tr('فتح نزاع', lang)} — #{deal.orderNo}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {lang === 'ar'
            ? `في حال قررت الإدارة الإرجاع لطالب الخدمة، يُرد مبلغ ${formatMoney(requesterRefund, lang)} بعد خصم الرسوم والضريبة (${formatMoney(platformFeeTotal, lang)}) للمنصة.`
            : `If Admin rules a refund, ${formatMoney(requesterRefund, lang)} is returned minus ${formatMoney(platformFeeTotal, lang)} fee & VAT.`}
        </p>
        <textarea
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={lang === 'ar' ? 'اذكر سبب النزاع بوضوح...' : 'Describe the dispute reason...'}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm(deal.id, reason);
              onClose();
            }}
            className="min-h-[40px] px-5 rounded-xl bg-rose-600 text-white text-xs sm:text-sm font-semibold"
          >
            {tr('فتح نزاع', lang)}
          </button>
        </div>
      </div>
    </div>
  );
}

export function RateDealModal({
  deal,
  lang,
  onClose,
  onConfirm,
}: {
  deal: Deal;
  lang: Lang;
  onClose: () => void;
  onConfirm: (dealId: number, score: number, comment: string) => Promise<void>;
}) {
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState('');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('تقييم', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          {tr('تقييم', lang)} — #{deal.orderNo}
        </h2>
        <div className="flex items-center gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setScore(n)}
              aria-label={`${n} نجوم`}
              className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center ${
                n <= score
                  ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/50'
                  : 'text-slate-300 dark:text-slate-700'
              }`}
            >
              <Star className="w-5 h-5 fill-current" />
            </button>
          ))}
        </div>
        <textarea
          rows={3}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={lang === 'ar' ? 'اكتب تقييمك للخدمة (يُحفظ دون تعديل لاحق)...' : 'Write your review...'}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-sm"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold"
          >
            {lang === 'ar' ? 'إلغاء' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={async () => {
              await onConfirm(deal.id, score, comment);
              onClose();
            }}
            className="min-h-[40px] px-5 rounded-xl bg-[#0f766e] text-white text-xs sm:text-sm font-semibold"
          >
            {lang === 'ar' ? 'إرسال التقييم' : 'Submit Rating'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChatDealModal({
  deal,
  lang,
  onClose,
  onSendMessage,
}: {
  deal: Deal;
  lang: Lang;
  onClose: () => void;
  onSendMessage: (dealId: number, text: string) => void;
}) {
  const [text, setText] = useState('');

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(deal.id, text);
    setText('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={tr('المحادثة', lang)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="motion-modal max-w-lg w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col max-h-[85vh] gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {tr('المحادثة', lang)} — #{deal.orderNo}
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

        <div className="flex-1 overflow-y-auto space-y-2.5 p-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 min-h-[220px]">
          {deal.msgs.map((m, idx) => (
            <div
              key={`${m.time}-${idx}`}
              className={`rounded-xl p-3 text-xs space-y-1 ${
                m.role === 'sys'
                  ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  : m.role === 'admin'
                    ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-200 border border-sky-200 dark:border-sky-800'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between font-semibold text-[11px] opacity-80">
                <span>{m.who}</span>
                <span className="tabular-nums">
                  {new Date(m.time).toLocaleTimeString(lang === 'ar' ? 'ar-SA' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="leading-relaxed">{m.text}</p>
            </div>
          ))}
        </div>

        <form onSubmit={handleSend} className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={lang === 'ar' ? 'اكتب رسالتك هنا...' : 'Write a message...'}
            className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm"
          />
          <button
            type="submit"
            aria-label={lang === 'ar' ? 'إرسال' : 'Send'}
            className="min-h-[42px] min-w-[44px] rounded-xl bg-[#12304a] dark:bg-sky-600 text-white flex items-center justify-center"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
