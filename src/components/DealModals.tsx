import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  MessageCircle,
  Paperclip,
  Send,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Deal, DealAttachment, Lang, ServiceAd } from '../types/escrow';
import { tr } from '../i18n/translations';
import {
  formatFileSize,
  isImageAttachment,
  isSafeAttachmentDataUrl,
  prepareChatAttachment,
} from '../utils/attachmentUtils';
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
              {lang === 'ar'
                ? 'جوال مقدم الخدمة (اختياري — يمكنك إضافته للمجموعة لاحقاً)'
                : 'Provider Mobile (optional — can add to group chat later)'}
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
              className="min-h-[42px] px-5 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold disabled:opacity-60"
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
            className="min-h-[40px] px-5 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold"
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
            className="min-h-[40px] px-5 rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold"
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
  currentUserPhone,
  moderatorsCount,
  canSend,
  canAddProvider,
  onClose,
  onSendMessage,
  onAddProvider,
  onSetProviderStatus,
  providerSyncUrl,
  onEnsureProviderSyncUrl,
}: {
  deal: Deal;
  lang: Lang;
  currentUserPhone: string | null;
  moderatorsCount: number;
  canSend: boolean;
  canAddProvider: boolean;
  onClose: () => void;
  onSendMessage: (dealId: number, text: string, attachment?: DealAttachment) => void;
  onAddProvider: (dealId: number, phone: string) => Promise<{ ok: boolean; error?: string }>;
  onSetProviderStatus: (dealId: number, added: boolean) => Promise<{ ok: boolean; error?: string }>;
  providerSyncUrl?: string;
  onEnsureProviderSyncUrl?: (phone: string) => Promise<string | null>;
}) {
  const [text, setText] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<DealAttachment | null>(null);
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<DealAttachment | null>(null);

  const [providerInput, setProviderInput] = useState(deal.prov || '');
  const [provBusy, setProvBusy] = useState(false);
  const [provError, setProvError] = useState<string | null>(null);
  const [provSuccess, setProvSuccess] = useState<string | null>(null);
  const [copiedProvLink, setCopiedProvLink] = useState(false);
  const [resolvedProvLink, setResolvedProvLink] = useState(providerSyncUrl || '');

  useEffect(() => {
    setResolvedProvLink(providerSyncUrl || '');
  }, [providerSyncUrl]);

  const handleCopyProviderLink = async () => {
    if (!deal.prov) return;
    let url = resolvedProvLink || providerSyncUrl || '';
    if (!url && onEnsureProviderSyncUrl) {
      url = (await onEnsureProviderSyncUrl(deal.prov)) || '';
      if (url) setResolvedProvLink(url);
    }
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedProvLink(true);
      window.setTimeout(() => setCopiedProvLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setProviderInput(deal.prov || '');
  }, [deal.id, deal.prov]);

  useEffect(() => {
    if (!provSuccess) return;
    const timer = window.setTimeout(() => setProvSuccess(null), 3500);
    return () => window.clearTimeout(timer);
  }, [provSuccess]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [deal.msgs.length]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAttachError(null);
    setAttachBusy(true);
    try {
      const res = await prepareChatAttachment(file, lang);
      if (!res.ok) {
        setAttachError(res.error);
        return;
      }
      setPendingAttachment(res.attachment);
    } finally {
      setAttachBusy(false);
    }
  };

  const handleSend = (e: FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    if (!text.trim() && !pendingAttachment) return;
    setAttachError(null);
    onSendMessage(deal.id, text, pendingAttachment || undefined);
    setText('');
    setPendingAttachment(null);
  };

  const handleAddProviderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProvError(null);
    setProvSuccess(null);
    setProvBusy(true);
    try {
      const res = await onAddProvider(deal.id, providerInput);
      if (!res.ok) {
        setProvError(res.error || (lang === 'ar' ? 'تعذرت إضافة مقدم الخدمة' : 'Could not add provider'));
        return;
      }
      setProvSuccess(
        lang === 'ar'
          ? 'تم حفظ وإضافة مقدم الخدمة بنجاح.'
          : 'Provider saved and added successfully.',
      );
    } catch {
      setProvError(
        lang === 'ar'
          ? 'حدث خطأ أثناء إضافة مقدم الخدمة. يرجى المحاولة مرة أخرى.'
          : 'An error occurred while adding the provider. Please try again.',
      );
    } finally {
      setProvBusy(false);
    }
  };

  const handleProviderStatusChange = async (nextValue: string) => {
    const added = nextValue === 'added';
    if (Boolean(deal.providerAddedToGroup) === added) return;
    setProvError(null);
    setProvSuccess(null);
    setProvBusy(true);
    try {
      if (added && !deal.prov && providerInput.trim()) {
        const res = await onAddProvider(deal.id, providerInput);
        if (!res.ok) {
          setProvError(res.error || (lang === 'ar' ? 'تعذرت إضافة مقدم الخدمة' : 'Could not add provider'));
          return;
        }
        setProvSuccess(
          lang === 'ar'
            ? 'تم حفظ وإضافة مقدم الخدمة بنجاح.'
            : 'Provider saved and added successfully.',
        );
        return;
      }
      const res = await onSetProviderStatus(deal.id, added);
      if (!res.ok) {
        setProvError(res.error || (lang === 'ar' ? 'تعذر تحديث الحالة' : 'Could not update status'));
        return;
      }
      setProvSuccess(
        added
          ? lang === 'ar'
            ? 'تم تغيير الحالة إلى: مضاف.'
            : 'Status changed to: Added.'
          : lang === 'ar'
            ? 'تم تغيير الحالة إلى: لم يضف بعد.'
            : 'Status changed to: Not added yet.',
      );
    } catch {
      setProvError(
        lang === 'ar'
          ? 'حدث خطأ أثناء تحديث حالة مقدم الخدمة.'
          : 'An error occurred while updating provider status.',
      );
    } finally {
      setProvBusy(false);
    }
  };

  const roleBadgeLabel = (role: Deal['msgs'][number]['role']) => {
    if (role === 'admin') return lang === 'ar' ? 'الإدارة' : 'Admin';
    if (role === 'moderator') return lang === 'ar' ? 'المشرف' : 'Moderator';
    if (role === 'req') return lang === 'ar' ? 'طالب الخدمة' : 'Requester';
    if (role === 'prov') return lang === 'ar' ? 'مقدم الخدمة' : 'Provider';
    return lang === 'ar' ? 'النظام' : 'System';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'دردشة المجموعة' : 'Group Chat'}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div className="motion-modal max-w-4xl w-full h-[90vh] max-h-[820px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden shadow-2xl">
        {/* Spacious Group Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <Users className="w-4 h-4 text-[#a3720f] dark:text-[#e8be5a]" />
                  <span>
                    {lang === 'ar' ? `دردشة مجموعة التعميد #${deal.orderNo}` : `Deal #${deal.orderNo} Group Chat`}
                  </span>
                </span>
                <span className="text-xs font-bold text-[#7c560b] dark:text-[#f0cc6e] tabular-nums">
                  {formatMoney(deal.amount, lang)}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{deal.title}</p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Automatic Group Participants Strip */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 text-[#7c560b] dark:text-[#f0cc6e]">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'الإدارة الرئيسية' : 'Admin'}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-slate-700 dark:text-slate-200">
              <Users className="w-3.5 h-3.5 text-[#a3720f] dark:text-[#e8be5a]" />
              <span>
                {lang === 'ar'
                  ? `المشرفين (${moderatorsCount})`
                  : `Moderators (${moderatorsCount})`}
              </span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-slate-700 dark:text-slate-300">
              <span>{lang === 'ar' ? 'طالب الخدمة:' : 'Requester:'}</span>
              <span dir="ltr" className="font-mono">
                {deal.req}
              </span>
            </span>
            <span
              className={`inline-flex flex-wrap items-center gap-1.5 rounded-lg border px-2.5 py-1 ${
                deal.providerAddedToGroup && deal.prov
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : 'border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
              }`}
            >
              <span>{lang === 'ar' ? 'مقدم الخدمة:' : 'Provider:'}</span>
              <span dir="ltr" className="font-mono font-semibold">
                {deal.prov || (lang === 'ar' ? 'غير محدد' : 'Not set')}
              </span>
              {canAddProvider ? (
                <select
                  aria-label={lang === 'ar' ? 'حالة إضافة مقدم الخدمة' : 'Provider added status'}
                  disabled={provBusy}
                  value={deal.providerAddedToGroup && deal.prov ? 'added' : 'pending'}
                  onChange={(e) => void handleProviderStatusChange(e.target.value)}
                  className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-[#b5810f] disabled:opacity-60 ${
                    deal.providerAddedToGroup && deal.prov
                      ? 'border-emerald-300 dark:border-emerald-700 bg-white/90 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
                      : 'border-amber-300 dark:border-amber-700 bg-white/90 dark:bg-amber-950 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  <option value="added">{lang === 'ar' ? 'مضاف' : 'Added'}</option>
                  <option value="pending">{lang === 'ar' ? 'لم يضف بعد' : 'Not added yet'}</option>
                </select>
              ) : (
                <span className="font-semibold">
                  ·{' '}
                  {deal.providerAddedToGroup && deal.prov
                    ? lang === 'ar'
                      ? 'مضاف'
                      : 'Added'
                    : lang === 'ar'
                      ? 'لم يضف بعد'
                      : 'Not added yet'}
                </span>
              )}
            </span>
          </div>

          {/* Add Provider to Group Bar */}
          {canAddProvider && (
            <form
              onSubmit={handleAddProviderSubmit}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 p-2.5 sm:p-3 flex flex-col sm:flex-row sm:items-center gap-2"
            >
              <label
                htmlFor={`add-provider-${deal.id}`}
                className="text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#a3720f] dark:text-[#e8be5a]" />
                <span>
                  {lang === 'ar' ? 'إضافة مقدم الخدمة للمجموعة:' : 'Add provider to group:'}
                </span>
              </label>
              <div className="flex flex-1 items-center gap-2">
                <input
                  id={`add-provider-${deal.id}`}
                  type="tel"
                  dir="ltr"
                  value={providerInput}
                  onChange={(e) => {
                    setProviderInput(e.target.value);
                    if (provError) setProvError(null);
                    if (provSuccess) setProvSuccess(null);
                  }}
                  placeholder="05XXXXXXXX"
                  className="flex-1 min-w-0 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                />
                <button
                  type="submit"
                  disabled={provBusy}
                  className="min-h-[38px] px-3.5 rounded-lg bg-[#7c560b] hover:bg-[#634408] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {provBusy
                    ? lang === 'ar'
                      ? 'جارٍ الحفظ...'
                      : 'Saving...'
                    : deal.providerAddedToGroup && deal.prov
                      ? lang === 'ar'
                        ? 'تحديث الرقم'
                        : 'Update'
                      : lang === 'ar'
                        ? 'إضافة للمجموعة'
                        : 'Add'}
                </button>
              </div>
              {provError && (
                <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400 sm:w-full">
                  {provError}
                </p>
              )}
              {provSuccess && !provError && (
                <p role="status" className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 sm:w-full">
                  {provSuccess}
                </p>
              )}
              {deal.prov && deal.providerAddedToGroup && (resolvedProvLink || providerSyncUrl || onEnsureProviderSyncUrl) && (
                <div className="sm:w-full pt-2 mt-1 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-400">
                    {lang === 'ar'
                      ? 'أرسل الرابط لمقدم الخدمة ليظهر التعميد والدردشة مباشرةً داخل حسابه:'
                      : 'Send this link so the deal and group chat appear inside the provider account:'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(resolvedProvLink || providerSyncUrl) && (
                      <a
                        href={`https://wa.me/${
                          deal.prov.startsWith('05') ? `966${deal.prov.slice(1)}` : deal.prov
                        }?text=${encodeURIComponent(
                          lang === 'ar'
                            ? `مرحباً، تمت إضافتك كمقدم خدمة في التعميد #${deal.orderNo} (${deal.title}) على منصة الذهبي للوساطة المالية.\nافتح الرابط التالي ليظهر التعميد والدردشة داخل حسابك مباشرةً:\n${resolvedProvLink || providerSyncUrl}`
                            : `Hello, you have been added as the service provider for deal #${deal.orderNo} (${deal.title}) on Al-Thahabi Escrow.\nOpen this link to view the deal and group chat in your account:\n${resolvedProvLink || providerSyncUrl}`,
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{lang === 'ar' ? 'إرسال واتساب لمقدم الخدمة' : 'Send via WhatsApp'}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyProviderLink()}
                      className="min-h-[32px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1"
                    >
                      {copiedProvLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {copiedProvLink
                          ? lang === 'ar'
                            ? 'تم النسخ'
                            : 'Copied'
                          : lang === 'ar'
                            ? 'نسخ رابط حساب مقدم الخدمة'
                            : 'Copy provider link'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Wide Clear Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 bg-slate-50/70 dark:bg-slate-950/50">
          {deal.msgs.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              {lang === 'ar' ? 'ابدأ المحادثة الجماعية هنا.' : 'Start the group conversation here.'}
            </div>
          ) : (
            deal.msgs.map((m, idx) => {
              const isMine =
                (m.role === 'req' && currentUserPhone === deal.req) ||
                (m.role === 'prov' && currentUserPhone === deal.prov);
              const isSys = m.role === 'sys';
              const isStaffMsg = m.role === 'admin' || m.role === 'moderator';

              if (isSys) {
                return (
                  <div key={m.id || `${m.time}-${idx}`} className="flex justify-center">
                    <div className="max-w-[90%] rounded-xl bg-slate-200/80 dark:bg-slate-800/90 px-4 py-2 text-center text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {m.text}
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={m.id || `${m.time}-${idx}`}
                  className={`flex ${isMine ? 'justify-start' : 'justify-end'}`}
                >
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl p-3.5 sm:p-4 text-sm space-y-2 shadow-xs ${
                      isStaffMsg
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-100 border border-amber-300/80 dark:border-amber-700/80'
                        : isMine
                          ? 'bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950'
                          : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[11px] font-semibold opacity-85">
                      <span className="inline-flex items-center gap-1.5">
                        <span>{m.who}</span>
                        <span className="opacity-70">· {roleBadgeLabel(m.role)}</span>
                      </span>
                      <span className="tabular-nums shrink-0">
                        {new Date(m.time).toLocaleTimeString(lang === 'ar' ? 'ar-SA' : 'en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {m.text && <p className="leading-relaxed whitespace-pre-wrap break-words">{m.text}</p>}

                    {m.attachment && isSafeAttachmentDataUrl(m.attachment.dataUrl, m.attachment.mimeType) && (
                      <div className="pt-1">
                        {isImageAttachment(m.attachment.mimeType) ? (
                          <button
                            type="button"
                            onClick={() => setPreviewImage(m.attachment!)}
                            className="block rounded-xl overflow-hidden border border-black/10 dark:border-white/15 hover:opacity-95 transition-opacity"
                          >
                            <img
                              src={m.attachment.dataUrl}
                              alt={m.attachment.name}
                              className="max-h-60 w-auto object-contain bg-black/5"
                            />
                            <div className="px-2.5 py-1.5 text-[11px] flex items-center justify-between gap-2 bg-black/5 dark:bg-white/10">
                              <span className="truncate max-w-[200px]">{m.attachment.name}</span>
                              <span className="tabular-nums opacity-75">
                                {formatFileSize(m.attachment.size)}
                              </span>
                            </div>
                          </button>
                        ) : (
                          <a
                            href={m.attachment.dataUrl}
                            download={m.attachment.name}
                            className="flex items-center justify-between gap-3 rounded-xl border border-current/20 bg-black/5 dark:bg-white/10 px-3 py-2 text-xs hover:opacity-90"
                          >
                            <span className="inline-flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 shrink-0" />
                              <span className="truncate">{m.attachment.name}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums opacity-85">
                              <span>{formatFileSize(m.attachment.size)}</span>
                              <Download className="w-3.5 h-3.5" />
                            </span>
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Composer / Attachment Bar */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shrink-0">
          {attachError && (
            <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
              {attachError}
            </p>
          )}

          {pendingAttachment && isSafeAttachmentDataUrl(pendingAttachment.dataUrl, pendingAttachment.mimeType) && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/40 px-3 py-2 text-xs">
              <div className="flex items-center gap-2.5 min-w-0">
                {isImageAttachment(pendingAttachment.mimeType) ? (
                  <img
                    src={pendingAttachment.dataUrl}
                    alt={pendingAttachment.name}
                    className="w-10 h-10 rounded-lg object-cover border border-amber-300 dark:border-amber-700 shrink-0"
                  />
                ) : (
                  <FileText className="w-5 h-5 text-[#94680d] dark:text-[#f0cc6e] shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">
                    {pendingAttachment.name}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {formatFileSize(pendingAttachment.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                aria-label={lang === 'ar' ? 'إزالة المرفق' : 'Remove attachment'}
                className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-500 hover:bg-black/10 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {canSend ? (
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,text/plain"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={attachBusy}
                onClick={() => fileInputRef.current?.click()}
                title={lang === 'ar' ? 'إرفاق صورة أو ملف' : 'Attach image or file'}
                aria-label={lang === 'ar' ? 'إرفاق ملف' : 'Attach file'}
                className="min-h-[46px] min-w-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center shrink-0 disabled:opacity-60"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  lang === 'ar'
                    ? 'اكتب رسالة أو أرفق ملفاً للمجموعة...'
                    : 'Write a message or attach a file...'
                }
                className="flex-1 min-w-0 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
              />
              <button
                type="submit"
                disabled={attachBusy || (!text.trim() && !pendingAttachment)}
                aria-label={lang === 'ar' ? 'إرسال' : 'Send'}
                className="min-h-[46px] px-4 rounded-xl bg-[#7c560b] hover:bg-[#634408] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 flex items-center justify-center gap-1.5 text-sm font-semibold shrink-0 disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'إرسال' : 'Send'}</span>
              </button>
            </form>
          ) : (
            <div className="flex items-center justify-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {lang === 'ar'
                  ? 'وضع القراءة فقط — تفعيل الإرسال يتم عند منح صلاحيات المشرف من الإدارة.'
                  : 'Read-only mode — sending requires Moderator permissions granted by Admin.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Full-size Image Lightbox Preview */}
      {previewImage && isSafeAttachmentDataUrl(previewImage.dataUrl, previewImage.mimeType) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[60] bg-black/85 flex flex-col items-center justify-center p-4 gap-4"
          onClick={() => setPreviewImage(null)}
        >
          <img
            src={previewImage.dataUrl}
            alt={previewImage.name}
            className="max-w-full max-h-[80vh] object-contain rounded-xl"
            onClick={(e) => e.stopPropagation()}
          />
          <div className="flex items-center gap-3">
            <a
              href={previewImage.dataUrl}
              download={previewImage.name}
              onClick={(e) => e.stopPropagation()}
              className="min-h-[40px] px-4 rounded-xl bg-[#d4a235] text-stone-950 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>{lang === 'ar' ? 'تحميل الصورة' : 'Download'}</span>
            </a>
            <button
              type="button"
              onClick={() => setPreviewImage(null)}
              className="min-h-[40px] px-4 rounded-xl bg-white/15 text-white text-xs font-semibold"
            >
              {lang === 'ar' ? 'إغلاق' : 'Close'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
