import { FormEvent, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  Phone,
  UserCheck,
} from 'lucide-react';
import { Lang } from '../types/escrow';
import { tr } from '../i18n/translations';
import { normalizeDigits, normalizePhone } from '../utils/escrowLogic';

interface AuthViewProps {
  lang: Lang;
  adminBusy: boolean;
  adminError: string | null;
  onClearAdminError: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning' | 'error', otp?: string) => void;
  onPhoneLogin: (phone: string, name: string) => { ok: boolean; error?: string };
  onAdminGoogleLogin: () => Promise<void>;
  onAdminEmailLogin: (email: string, password: string) => Promise<void>;
  onBrowseGuest: () => void;
}

export function AuthView({
  lang,
  adminBusy,
  adminError,
  onClearAdminError,
  onNotify,
  onPhoneLogin,
  onAdminGoogleLogin,
  onAdminEmailLogin,
  onBrowseGuest,
}: AuthViewProps) {
  const [authMode, setAuthMode] = useState<'member' | 'admin'>('member');

  // Member / Moderator phone OTP state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [expectedOtp, setExpectedOtp] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  // Admin email/password state
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const handleSendOtp = (e: FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    const cleanPhone = normalizePhone(phone);
    if (!cleanPhone) {
      setPhoneError(
        lang === 'ar'
          ? 'أدخل رقم جوال سعودي صحيح يبدأ بـ 05 (10 أرقام).'
          : 'Enter a valid Saudi mobile number starting with 05.',
      );
      return;
    }
    const generated = String(Math.floor(1000 + Math.random() * 9000));
    setExpectedOtp(generated);
    setOtpInput('');
    setStep('otp');
    onNotify(
      lang === 'ar'
        ? `رمز التحقق التجريبي للرقم ${cleanPhone}:`
        : `Demo OTP for ${cleanPhone}:`,
      'info',
      generated,
    );
  };

  const handleVerifyOtp = (e: FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    const cleanCode = normalizeDigits(otpInput);
    if (cleanCode !== expectedOtp) {
      setPhoneError(lang === 'ar' ? 'رمز التحقق غير صحيح، حاول مجدداً.' : 'Invalid OTP code.');
      return;
    }
    const res = onPhoneLogin(phone, name);
    if (!res.ok) {
      setPhoneError(res.error || 'تعذر تسجيل الدخول');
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
            {authMode === 'admin'
              ? tr('تسجيل دخول الإدارة بالبريد الإلكتروني', lang)
              : tr('إنجاز للتعميد', lang)}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {authMode === 'admin'
              ? lang === 'ar'
                ? 'دخول خاص بالإدارة المعتمدة للتحكم الكامل بالمنصة وإدارة المشرفين.'
                : 'Authorized administrator access for full platform and moderator governance.'
              : lang === 'ar'
                ? 'سجّل دخولك برقم الجوال للدخول إلى فرعك (طالب/مقدم خدمة أو فرع المشرفين).'
                : 'Sign in with your mobile number to enter your member or moderator branch.'}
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
            aria-selected={authMode === 'admin'}
            onClick={() => {
              setAuthMode('admin');
              setPhoneError(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap ${
              authMode === 'admin'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tr('دخول الإدارة', lang)}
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
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]"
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
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]"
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
                className="motion-press w-full min-h-[46px] rounded-xl bg-[#12304a] dark:bg-sky-600 text-white text-sm font-semibold hover:bg-[#0d2438] dark:hover:bg-sky-500 transition-colors"
              >
                {tr('إرسال رمز التحقق', lang)}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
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
                    placeholder="1234"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 ps-10 pe-3.5 py-2.5 text-center text-lg tracking-[0.4em] font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]"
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
                  className="flex-1 min-h-[46px] rounded-xl bg-[#0f766e] text-white text-sm font-semibold hover:opacity-95 transition-opacity"
                >
                  {tr('تحقق ودخول', lang)}
                </button>
              </div>
            </form>
          )
        ) : (
          <div className="space-y-4">
            <button
              type="button"
              disabled={adminBusy}
              onClick={onAdminGoogleLogin}
              className="motion-press w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#12304a] dark:bg-sky-600 text-white text-sm font-semibold hover:bg-[#0d2438] dark:hover:bg-sky-500 disabled:opacity-60 transition-colors"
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
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]"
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
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#0f766e]"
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
        )}

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <button
            type="button"
            onClick={onBrowseGuest}
            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#12304a] dark:hover:text-sky-400 underline-offset-4 hover:underline py-1"
          >
            {tr('تصفح كضيف', lang)}
          </button>
        </div>
      </div>
    </div>
  );
}
