import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Lang } from '../types/escrow';
import { tr } from '../i18n/translations';
import {
  normalizeDigits,
  normalizePhone,
  SUPPORT_PHONE_DISPLAY,
  SUPPORT_WHATSAPP_INTL,
} from '../utils/escrowLogic';

interface AuthViewProps {
  lang: Lang;
  adminBusy: boolean;
  adminError: string | null;
  onClearAdminError: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
  onRequestOtp: (phone: string, name: string) => { ok: boolean; error?: string; cleanPhone?: string };
  onVerifyOtp: (phone: string, code: string, name: string) => { ok: boolean; error?: string };
  onRequestModeratorOtp: (phone: string) => {
    ok: boolean;
    error?: string;
    cleanPhone?: string;
    modName?: string;
  };
  onVerifyModeratorOtp: (phone: string, code: string) => { ok: boolean; error?: string };
  onAdminGoogleLogin: () => Promise<void>;
  onAdminEmailLogin: (email: string, password: string) => Promise<void>;
  onBrowseGuest: () => void;
}

export function AuthView({
  lang,
  adminBusy,
  adminError,
  onClearAdminError,
  onNotify: _onNotify,
  onRequestOtp,
  onVerifyOtp,
  onRequestModeratorOtp,
  onVerifyModeratorOtp,
  onAdminGoogleLogin,
  onAdminEmailLogin,
  onBrowseGuest,
}: AuthViewProps) {
  const [authMode, setAuthMode] = useState<'member' | 'staff'>('member');
  const [staffMode, setStaffMode] = useState<'admin' | 'mod'>('admin');

  // Member phone OTP state (code visible only in Admin Dashboard)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [requestedPhone, setRequestedPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [otpInput, setOtpInput] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // Moderator phone OTP state (code visible only in Admin Dashboard)
  const [modPhone, setModPhone] = useState('');
  const [modRequestedPhone, setModRequestedPhone] = useState('');
  const [modName, setModName] = useState('');
  const [modStep, setModStep] = useState<'phone' | 'otp'>('phone');
  const [modOtpInput, setModOtpInput] = useState('');
  const [modError, setModError] = useState<string | null>(null);

  // Admin email/password state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const handleSendOtp = (e: FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    const res = onRequestOtp(phone, name);
    if (!res.ok || !res.cleanPhone) {
      setPhoneError(
        res.error ||
          (lang === 'ar'
            ? 'أدخل رقم جوال سعودي صحيح يبدأ بـ 05 (10 أرقام).'
            : 'Enter a valid Saudi mobile number starting with 05.'),
      );
      return;
    }
    setRequestedPhone(res.cleanPhone);
    setOtpInput('');
    setStep('otp');
  };

  const handleVerifyOtp = (e: FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    const cleanCode = normalizeDigits(otpInput);
    const res = onVerifyOtp(requestedPhone || phone, cleanCode, name);
    if (!res.ok) {
      setPhoneError(
        res.error || (lang === 'ar' ? 'رمز التحقق غير صحيح، حاول مجدداً.' : 'Invalid OTP code.'),
      );
    }
  };

  const handleSendModOtp = (e: FormEvent) => {
    e.preventDefault();
    setModError(null);
    const res = onRequestModeratorOtp(modPhone);
    if (!res.ok || !res.cleanPhone) {
      setModError(
        res.error ||
          (lang === 'ar'
            ? 'أدخل رقم جوال مشرف مسجل لدى الإدارة.'
            : 'Enter a registered moderator mobile number.'),
      );
      return;
    }
    setModRequestedPhone(res.cleanPhone);
    setModName(res.modName || '');
    setModOtpInput('');
    setModStep('otp');
  };

  const handleVerifyModOtp = (e: FormEvent) => {
    e.preventDefault();
    setModError(null);
    const cleanCode = normalizeDigits(modOtpInput);
    const res = onVerifyModeratorOtp(modRequestedPhone || modPhone, cleanCode);
    if (!res.ok) {
      setModError(
        res.error || (lang === 'ar' ? 'رمز التحقق غير صحيح، حاول مجدداً.' : 'Invalid OTP code.'),
      );
    }
  };

  const handleAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    onClearAdminError();
    await onAdminEmailLogin(adminEmail, adminPassword);
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-8 sm:py-12">
      <div className="motion-modal rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {authMode === 'staff'
              ? staffMode === 'admin'
                ? tr('تسجيل دخول الإدارة بالبريد الإلكتروني', lang)
                : tr('تسجيل دخول المشرفين برقم الجوال', lang)
              : lang === 'ar'
                ? 'الذهبي للوساطة المالية'
                : 'Al-Thahabi Escrow'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {authMode === 'staff'
              ? staffMode === 'admin'
                ? lang === 'ar'
                  ? 'دخول خاص بالإدارة المعتمدة للتحكم الكامل بالمنصة وإدارة المشرفين.'
                  : 'Authorized administrator access for full platform and moderator governance.'
                : lang === 'ar'
                  ? 'يدخل كل مشرف برقمه المسجل بعد الحصول على رمز التحقق (OTP) من الإدارة.'
                  : 'Each moderator signs in with their registered phone after receiving an OTP from Admin.'
              : lang === 'ar'
                ? 'سجّل دخولك برقم الجوال كطالب أو مقدم خدمة بعد الحصول على رمز التحقق من الإدارة.'
                : 'Sign in with your mobile number after obtaining an OTP code from Admin.'}
          </p>
        </div>

        {/* Segmented Auth Mode Switcher */}
        <div
          role="tablist"
          aria-label="نوع تسجيل الدخول"
          className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={authMode === 'member'}
            onClick={() => {
              setAuthMode('member');
              setModError(null);
              onClearAdminError();
            }}
            className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap ${
              authMode === 'member'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tr('دخول الأعضاء', lang)}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={authMode === 'staff'}
            onClick={() => {
              setAuthMode('staff');
              setPhoneError(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap ${
              authMode === 'staff'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tr('الإدارة والمشرفين', lang)}
          </button>
        </div>

        {authMode === 'member' ? (
          step === 'phone' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="auth-name"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {tr('الاسم الكامل', lang)}
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'ar' ? 'مثال: عبدالرحمن الحربي' : 'e.g. Abdulrahman'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-phone"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {tr('رقم الجوال', lang)}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    id="auth-phone"
                    type="tel"
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                  />
                </div>
              </div>

              {phoneError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {phoneError}
                </p>
              )}

              <button
                type="submit"
                className="motion-press w-full min-h-[46px] rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-sm font-semibold hover:bg-[#634408] dark:hover:bg-[#e2b346] transition-colors"
              >
                {tr('إرسال رمز التحقق', lang)}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#94680d] dark:text-[#f0cc6e]" />
                  <span>
                    {lang === 'ar'
                      ? 'تم إرسال رمز التحقق للإدارة فقط'
                      : 'OTP code sent to Admin only'}
                  </span>
                </div>
                <p className="opacity-90">
                  {lang === 'ar'
                    ? `يظهر رمز الدخول للرقم ${requestedPhone || normalizePhone(phone) || phone} في لوحة الإدارة فقط. يُرجى التواصل مع الإدارة على ${SUPPORT_PHONE_DISPLAY} لاستلام الرمز.`
                    : `The verification code for ${requestedPhone || normalizePhone(phone) || phone} is visible only in the Admin Console. Please contact Admin at ${SUPPORT_PHONE_DISPLAY} to receive it.`}
                </p>
                <a
                  href={`https://wa.me/${SUPPORT_WHATSAPP_INTL}?text=${encodeURIComponent(
                    lang === 'ar'
                      ? `السلام عليكم، أرغب باستلام رمز التحقق (OTP) للدخول إلى منصة الذهبي للوساطة المالية برقم: ${requestedPhone || phone}`
                      : `Hello, I requested an OTP code to sign in to Al-Thahabi Escrow with phone: ${requestedPhone || phone}`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300 hover:underline pt-0.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'ar' ? 'طلب الرمز من الإدارة عبر واتساب' : 'Request code via WhatsApp'}
                  </span>
                </a>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-otp"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  {tr('رمز التحقق (4 أرقام)', lang)}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    id="auth-otp"
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={4}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value)}
                    placeholder="••••"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-center text-lg tracking-[0.4em] font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                  />
                </div>
              </div>

              {phoneError && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {phoneError}
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep('phone');
                    setPhoneError(null);
                  }}
                  className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[46px] rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-sm font-semibold transition-colors"
                >
                  {tr('تحقق ودخول', lang)}
                </button>
              </div>
            </form>
          )
        ) : (
          <div className="space-y-4">
            {/* Staff sub-mode switcher: Admin vs Moderator OTP */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => {
                  setStaffMode('admin');
                  setModError(null);
                }}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  staffMode === 'admin'
                    ? 'bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {lang === 'ar' ? 'الإدارة الرئيسية' : 'Admin'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setStaffMode('mod');
                  onClearAdminError();
                }}
                className={`min-h-[38px] px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  staffMode === 'mod'
                    ? 'bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tr('دخول المشرفين (OTP)', lang)}
              </button>
            </div>

            {staffMode === 'admin' ? (
              <div className="space-y-4">
                <button
                  type="button"
                  disabled={adminBusy}
                  onClick={onAdminGoogleLogin}
                  className="motion-press w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-sm font-semibold hover:bg-[#634408] dark:hover:bg-[#e2b346] disabled:opacity-60 transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>{tr('الدخول بحساب Google الإداري', lang)}</span>
                </button>

                <div className="flex items-center gap-3 text-xs text-slate-400">
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                  <span>{tr('أو بالبريد الإلكتروني وكلمة المرور', lang)}</span>
                  <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                </div>

                <form onSubmit={handleAdminSubmit} className="space-y-3.5" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-email-input"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      {tr('البريد الإلكتروني', lang)}
                    </label>
                    <input
                      id="admin-email-input"
                      type="email"
                      dir="ltr"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      placeholder="admin@domain.com"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-password-input"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      {tr('كلمة المرور', lang)}
                    </label>
                    <input
                      id="admin-password-input"
                      type="password"
                      dir="ltr"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                    />
                  </div>

                  {adminError && (
                    <p
                      role="alert"
                      className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300 leading-relaxed"
                    >
                      {adminError}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={adminBusy}
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors"
                  >
                    {tr('تسجيل دخول الإدارة', lang)}
                  </button>
                </form>
              </div>
            ) : modStep === 'phone' ? (
              <form onSubmit={handleSendModOtp} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="mod-auth-phone"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    {lang === 'ar' ? 'رقم جوال المشرف المسجل' : 'Registered Moderator Mobile'}
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      id="mod-auth-phone"
                      type="tel"
                      dir="ltr"
                      value={modPhone}
                      onChange={(e) => setModPhone(e.target.value)}
                      placeholder="05XXXXXXXX"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                    />
                  </div>
                </div>

                {modError && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {modError}
                  </p>
                )}

                <button
                  type="submit"
                  className="motion-press w-full min-h-[46px] rounded-xl bg-[#7c560b] dark:bg-[#d4a235] text-white dark:text-stone-950 text-sm font-semibold hover:bg-[#634408] dark:hover:bg-[#e2b346] transition-colors"
                >
                  {lang === 'ar' ? 'طلب رمز التحقق للمشرف' : 'Request Moderator OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyModOtp} className="space-y-4">
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 space-y-2 text-xs text-amber-950 dark:text-amber-200 leading-relaxed">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#94680d] dark:text-[#f0cc6e]" />
                    <span>
                      {lang === 'ar'
                        ? 'تم إرسال رمز دخول المشرف للإدارة فقط'
                        : 'Moderator OTP sent to Admin only'}
                    </span>
                  </div>
                  <p className="opacity-90">
                    {lang === 'ar'
                      ? `يظهر رمز دخول المشرف${modName ? ` (${modName})` : ''} للرقم ${modRequestedPhone || modPhone} في لوحة الإدارة فقط. يُرجى الحصول عليه من الإدارة لإتمام الدخول.`
                      : `The OTP code for moderator ${modName || ''} (${modRequestedPhone || modPhone}) is visible only in the Admin Console. Obtain it from Admin to sign in.`}
                  </p>
                  <a
                    href={`https://wa.me/${SUPPORT_WHATSAPP_INTL}?text=${encodeURIComponent(
                      lang === 'ar'
                        ? `السلام عليكم، أرغب باستلام رمز التحقق (OTP) للدخول إلى فرع المشرفين برقم: ${modRequestedPhone || modPhone}`
                        : `Hello, I requested a moderator OTP code to sign in with phone: ${modRequestedPhone || modPhone}`,
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300 hover:underline pt-0.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'ar' ? 'طلب الرمز من الإدارة عبر واتساب' : 'Request code via WhatsApp'}
                    </span>
                  </a>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="mod-auth-otp"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                  >
                    {tr('رمز التحقق (4 أرقام)', lang)}
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      id="mod-auth-otp"
                      type="text"
                      dir="ltr"
                      inputMode="numeric"
                      maxLength={4}
                      value={modOtpInput}
                      onChange={(e) => setModOtpInput(e.target.value)}
                      placeholder="••••"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-center text-lg tracking-[0.4em] font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#b5810f]"
                    />
                  </div>
                </div>

                {modError && (
                  <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                    {modError}
                  </p>
                )}

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setModStep('phone');
                      setModError(null);
                    }}
                    className="min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {lang === 'ar' ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
                  </button>
                  <button
                    type="submit"
                    className="flex-1 min-h-[46px] rounded-xl bg-[#94680d] hover:bg-[#7c560b] dark:bg-[#d4a235] dark:hover:bg-[#e2b346] text-white dark:text-stone-950 text-sm font-semibold transition-colors"
                  >
                    {lang === 'ar' ? 'تحقق ودخول فرع المشرفين' : 'Verify & Enter Moderators Branch'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <button
            type="button"
            onClick={onBrowseGuest}
            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#7c560b] dark:hover:text-[#f0cc6e] underline-offset-4 hover:underline py-1"
          >
            {tr('تصفح كضيف', lang)}
          </button>
        </div>
      </div>
    </div>
  );
}
