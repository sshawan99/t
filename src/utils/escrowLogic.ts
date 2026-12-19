import { BranchRole, Deal, FeeBreakdown, Moderator, UserAccount } from '../types/escrow';

export const STORAGE_KEY = 'waseet-v3';
export const ADMIN_PHONE = '0501993486';
export const ADMIN_EMAIL = 'smmacraft@gmail.com';
export const DEFAULT_MODERATOR_PHONE = '0565027654';
export const SUPPORT_PHONE_DISPLAY = '0565027654';
export const SUPPORT_WHATSAPP_INTL = '966565027654';
export const PLATFORM_NAME_AR = 'الذهبي للوساطة المالية';
export const PLATFORM_NAME_EN = 'Al-Thahabi Escrow';
export const DAY_MS = 86_400_000;

export const CATEGORIES = [
  'الكل',
  'تصميم',
  'برمجة',
  'تسويق',
  'كتابة',
  'تصوير',
  'صيانة',
  'استشارات',
  'ترجمة',
  'تعقيب',
  'أخرى',
] as const;

export function normalizeDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/\s+/g, '')
    .trim();
}

export function normalizePhone(raw: string): string | null {
  let clean = normalizeDigits(raw).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\-().]/g, '');
  if (clean.startsWith('+966')) clean = '0' + clean.slice(4);
  else if (clean.startsWith('00966')) clean = '0' + clean.slice(5);
  else if (clean.startsWith('966') && clean.length === 12) clean = '0' + clean.slice(3);
  return /^05\d{8}$/.test(clean) ? clean : null;
}

export function isValidNationalId(raw: string): boolean {
  const clean = normalizeDigits(raw);
  return /^[12]\d{9}$/.test(clean);
}

export function normalizeIban(raw: string): string | null {
  const clean = normalizeDigits(raw).toUpperCase();
  return /^SA\d{22}$/.test(clean) ? clean : null;
}

export function feeOf(amount: number): FeeBreakdown {
  const safeAmount = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const f = safeAmount <= 1000 ? 35 : +(safeAmount * 0.04).toFixed(2);
  const v = +(f * 0.15).toFixed(2);
  const t = +(f + v).toFixed(2);
  return { f, v, t };
}

export function calcReleaseAmounts(amount: number): {
  providerReceives: number;
  platformFeeTotal: number;
  requesterPaid: number;
} {
  const safeAmount = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const { t } = feeOf(safeAmount);
  return {
    providerReceives: +safeAmount.toFixed(2),
    platformFeeTotal: t,
    requesterPaid: +(safeAmount + t).toFixed(2),
  };
}

export function calcRefundAmounts(amount: number): {
  requesterRefund: number;
  platformFeeTotal: number;
  requesterPaid: number;
} {
  const safeAmount = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const { t } = feeOf(safeAmount);
  const requesterPaid = +(safeAmount + t).toFixed(2);
  const requesterRefund = +(requesterPaid - t).toFixed(2);
  return {
    requesterRefund,
    platformFeeTotal: t,
    requesterPaid,
  };
}

export function nextOrderNo(n: number): string {
  let num = Math.max(1, Math.floor(n));
  if (num >= 1000 && num < 10000) num = 10000;
  return num < 1000 ? String(num).padStart(3, '0') : String(num);
}

export function isAdminEmail(email: string | null | undefined, emailVerified?: boolean): boolean {
  if (!emailVerified || !email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL;
}

export function isAdminIdentity(
  phone: string | null | undefined,
  email?: string | null,
  emailVerified?: boolean,
): boolean {
  return phone === ADMIN_PHONE || isAdminEmail(email, emailVerified);
}

export function getBranchRole(
  phone: string | null | undefined,
  mods: Moderator[],
  firebaseAdminEmail?: string | null,
  emailVerified?: boolean,
): BranchRole {
  if (isAdminIdentity(phone, firebaseAdminEmail, emailVerified)) return 'admin';
  if (phone && mods.some((m) => m.phone === phone)) return 'moderator';
  return 'member';
}

export function isModeratorOnly(phone: string | null | undefined, mods: Moderator[]): boolean {
  return getBranchRole(phone, mods) === 'moderator';
}

export function isStaff(
  phone: string | null | undefined,
  mods: Moderator[],
  firebaseAdminEmail?: string | null,
  emailVerified?: boolean,
): boolean {
  const role = getBranchRole(phone, mods, firebaseAdminEmail, emailVerified);
  return role === 'admin' || role === 'moderator';
}

export function timeLeftLabel(deal: Deal, now = Date.now(), lang: 'ar' | 'en' = 'ar'): string | null {
  if ((deal.status !== 'funded' && deal.status !== 'delivered') || !deal.fundedAt) return null;
  const remaining = deal.fundedAt + deal.days * DAY_MS - now;
  if (remaining <= 0) return lang === 'ar' ? 'انتهت المهلة' : 'Expired';
  const days = Math.floor(remaining / DAY_MS);
  const hours = Math.floor((remaining % DAY_MS) / 3_600_000);
  if (lang === 'ar') return `${days} يوم و ${hours} ساعة`;
  return `${days}d ${hours}h left`;
}

export function expireOverdueDeals(
  deals: Deal[],
  users: Record<string, UserAccount>,
  mods: Moderator[],
  now = Date.now(),
): { deals: Deal[]; changed: boolean; expiredOrderNos: string[] } {
  let changed = false;
  const expiredOrderNos: string[] = [];

  const updatedDeals = deals.map((deal) => {
    if ((deal.status !== 'funded' && deal.status !== 'delivered') || !deal.fundedAt) {
      return deal;
    }
    const deadline = deal.fundedAt + deal.days * DAY_MS;
    if (now < deadline) return deal;

    changed = true;
    expiredOrderNos.push(deal.orderNo);

    const noticeText = `انتهت مهلة التنفيذ (${deal.days} يوم) تلقائياً — تم تحويل التعميد رقم #${deal.orderNo} للنزاع للمراجعة الإدارية.`;
    const nextDeal: Deal = {
      ...deal,
      status: 'disputed',
      msgs: [
        ...deal.msgs,
        {
          who: 'النظام',
          role: 'sys',
          text: noticeText,
          time: now,
        },
      ],
    };

    const staffPhones = new Set([ADMIN_PHONE, ...mods.map((m) => m.phone)]);
    const notifyTargets = new Set([deal.req, deal.prov, ...staffPhones]);
    notifyTargets.forEach((phone) => {
      const account = users[phone];
      if (!account) return;
      account.notifications = [
        {
          id: now + Math.floor(Math.random() * 1000),
          title: `انتهاء مهلة التعميد #${deal.orderNo}`,
          body: noticeText,
          time: now,
          read: false,
        },
        ...account.notifications,
      ].slice(0, 40);
    });

    return nextDeal;
  });

  return { deals: updatedDeals, changed, expiredOrderNos };
}

export function maskPhone(phone: string): string {
  if (!/^05\d{8}$/.test(phone)) return phone;
  return `${phone.slice(0, 4)}•••${phone.slice(7)}`;
}

export function formatMoney(amount: number, lang: 'ar' | 'en' = 'ar'): string {
  const formatted = Number(amount || 0).toLocaleString(lang === 'ar' ? 'ar-SA' : 'en-US', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return lang === 'ar' ? `${formatted} ر.س` : `${formatted} SAR`;
}

export function clampText(text: string, maxLength: number): string {
  return text.trim().slice(0, maxLength);
}
