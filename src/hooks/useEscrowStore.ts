import { useCallback, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { SEED_ADS, SEED_USERS } from '../data/seedAds';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  AdminTab,
  AppScreen,
  Deal,
  DealAttachment,
  DealMessage,
  EscrowState,
  Lang,
  Moderator,
  OtpRequest,
  ServiceAd,
  ThemeMode,
  ToastNotice,
  UserAccount,
  UserTab,
} from '../types/escrow';
import {
  ADMIN_EMAIL,
  ADMIN_PHONE,
  calcRefundAmounts,
  calcReleaseAmounts,
  clampText,
  DEFAULT_MODERATOR_PHONE,
  expireOverdueDeals,
  feeOf,
  getBranchRole,
  isAdminEmail,
  isAdminIdentity,
  normalizeDigits,
  normalizeIban,
  normalizePhone,
  STORAGE_KEY,
  isValidNationalId,
} from '../utils/escrowLogic';
import { isSafeAttachmentDataUrl } from '../utils/attachmentUtils';

const OTP_TTL_MS = 15 * 60 * 1000;
const MOD_FEED_KEY_STORAGE = 'injaz-mod-feed-key';
const MEMBER_FEED_KEY_STORAGE = 'injaz-member-feed-key';
const VALID_FEED_KEY_RE = /^[a-f0-9]{48,64}$/;

function generateFeedKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  let out = '';
  for (let i = 0; i < 48; i += 1) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

function readInitialCapabilityKey(paramName: string, storageKey: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get(paramName)?.trim().toLowerCase() || '';
    if (VALID_FEED_KEY_RE.test(fromUrl)) {
      window.localStorage.setItem(storageKey, fromUrl);
      params.delete(paramName);
      const nextSearch = params.toString();
      const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
      return fromUrl;
    }
    const stored = window.localStorage.getItem(storageKey)?.trim().toLowerCase() || '';
    return VALID_FEED_KEY_RE.test(stored) ? stored : null;
  } catch {
    return null;
  }
}

function readInitialModFeedKey(): string | null {
  return readInitialCapabilityKey('modKey', MOD_FEED_KEY_STORAGE);
}

function readInitialMemberFeedKey(): string | null {
  return readInitialCapabilityKey('dealKey', MEMBER_FEED_KEY_STORAGE);
}

function buildCapabilityUrl(paramName: string, key: string): string {
  if (typeof window === 'undefined' || !key || !VALID_FEED_KEY_RE.test(key)) return '';
  return `${window.location.origin}${window.location.pathname}?${paramName}=${key}`;
}

function serializeCompactDeals(deals: Deal[], maxDeals: number, maxMsgs: number, maxBytes: number): string | null {
  const compact = deals.slice(0, maxDeals).map((d) => ({
    id: d.id,
    firestoreId: d.firestoreId,
    orderNo: d.orderNo,
    req: d.req,
    prov: d.prov || '',
    providerAddedToGroup: Boolean(d.providerAddedToGroup),
    title: clampText(d.title, 120),
    desc: clampText(d.desc, 600),
    amount: d.amount,
    days: d.days,
    status: d.status,
    approved: Boolean(d.approved),
    createdAt: d.createdAt,
    msgs: d.msgs.slice(-maxMsgs).map((m) => ({
      id: m.id,
      who: clampText(m.who, 80),
      role: m.role,
      text: clampText(m.text, 400),
      time: m.time,
    })),
  }));
  const serialized = JSON.stringify(compact);
  if (serialized.length <= maxBytes) return serialized;
  // Retry with tighter message history if payload exceeds limit
  const trimmed = compact.map((d) => ({ ...d, msgs: d.msgs.slice(-5) }));
  const serializedTrimmed = JSON.stringify(trimmed);
  return serializedTrimmed.length <= maxBytes ? serializedTrimmed : null;
}

function stableNumericIdFromString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return 1_000_000 + (Math.abs(hash) % 900_000_000);
}

function generateUniqueOrderNo(now = Date.now()): string {
  const timePart = String(now % 1000).padStart(3, '0');
  const randPart = String(Math.floor(Math.random() * 900) + 100);
  return `${timePart}${randPart}`;
}

function mapRemoteDealDoc(docId: string, data: Record<string, unknown>): Deal {
  const createdTs =
    data.createdAt instanceof Timestamp
      ? data.createdAt.toMillis()
      : data.updatedAt instanceof Timestamp
        ? data.updatedAt.toMillis()
        : Date.now();
  const reqPhone = String(data.requesterPhone || '').trim();
  const provPhone = String(data.providerPhone || '').trim();
  const orderNo = String(data.orderNo || '001');
  return {
    id: stableNumericIdFromString(docId),
    firestoreId: docId,
    orderNo,
    req: reqPhone || ADMIN_PHONE,
    prov: provPhone,
    providerAddedToGroup: Boolean(data.providerAddedToGroup),
    title: String(data.title || ''),
    desc: String(data.description || ''),
    amount: Number(data.amount || 0),
    days: Number(data.days || 3),
    status: (data.status as Deal['status']) || 'new',
    approved: Boolean(data.approved),
    createdAt: createdTs,
    msgs: [
      {
        who: 'النظام',
        role: 'sys',
        text: `تم إنشاء محادثة المجموعة تلقائياً للتعميد #${orderNo} وتضم: الإدارة والمشرفين وطالب الخدمة. يمكنك إضافة مقدم الخدمة للمجموعة في أي وقت.`,
        time: createdTs,
      },
    ],
  };
}

function mapModFeedDeal(item: Deal): Deal {
  return {
    id: item.firestoreId
      ? stableNumericIdFromString(String(item.firestoreId))
      : typeof item.id === 'number'
        ? item.id
        : stableNumericIdFromString(String(item.orderNo)),
    firestoreId: item.firestoreId,
    orderNo: String(item.orderNo),
    req: String(item.req || ''),
    prov: String(item.prov || ''),
    providerAddedToGroup: Boolean(item.providerAddedToGroup),
    title: String(item.title || ''),
    desc: String(item.desc || ''),
    amount: Number(item.amount || 0),
    days: Number(item.days || 3),
    status: (item.status as Deal['status']) || 'new',
    approved: Boolean(item.approved),
    createdAt: Number(item.createdAt || Date.now()),
    msgs: Array.isArray(item.msgs) ? item.msgs : [],
  };
}

function mergeDealsLists(current: Deal[], incoming: Deal[], preferIncomingStatus = false): Deal[] {
  const byFsId = new Map<string, Deal>();
  const localWithoutFsId: Deal[] = [];
  current.forEach((d) => {
    if (d.firestoreId) {
      byFsId.set(d.firestoreId, d);
    } else {
      localWithoutFsId.push(d);
    }
  });

  const merged: Deal[] = [];
  const consumedIds = new Set<number>();
  const seenFsIds = new Set<string>();

  incoming.forEach((rd) => {
    if (rd.firestoreId) {
      if (seenFsIds.has(rd.firestoreId)) return;
      seenFsIds.add(rd.firestoreId);
    }

    const existing =
      (rd.firestoreId && byFsId.get(rd.firestoreId)) ||
      localWithoutFsId.find(
        (ld) =>
          !consumedIds.has(ld.id) &&
          ld.orderNo === rd.orderNo &&
          ld.req === rd.req &&
          ld.title === rd.title,
      );

    if (existing) {
      consumedIds.add(existing.id);
      merged.push({
        ...existing,
        id: rd.firestoreId ? existing.id : existing.id,
        firestoreId: rd.firestoreId || existing.firestoreId,
        orderNo: preferIncomingStatus ? rd.orderNo || existing.orderNo : existing.orderNo,
        req: preferIncomingStatus ? rd.req || existing.req : existing.req,
        title: preferIncomingStatus ? rd.title || existing.title : existing.title,
        desc: preferIncomingStatus ? rd.desc || existing.desc : existing.desc,
        amount: preferIncomingStatus ? rd.amount || existing.amount : existing.amount,
        days: preferIncomingStatus ? rd.days || existing.days : existing.days,
        status: preferIncomingStatus ? rd.status : existing.status,
        approved: preferIncomingStatus ? rd.approved : existing.approved,
        prov: rd.prov || existing.prov,
        providerAddedToGroup: preferIncomingStatus
          ? Boolean(rd.providerAddedToGroup)
          : Boolean(rd.providerAddedToGroup ?? existing.providerAddedToGroup),
        msgs:
          rd.msgs.length > existing.msgs.length
            ? rd.msgs
            : existing.msgs.length > 0
              ? existing.msgs
              : rd.msgs,
      });
    } else {
      merged.push(rd);
    }
  });

  current.forEach((ld) => {
    if (!consumedIds.has(ld.id)) merged.push(ld);
  });

  return merged.sort((a, b) => b.createdAt - a.createdAt);
}

type ProviderOverride = { prov: string; added: boolean };

function applyProviderOverrides(
  deals: Deal[],
  overrides: Map<string, ProviderOverride>,
): Deal[] {
  if (overrides.size === 0) return deals;
  return deals.map((d) => {
    const key = d.firestoreId || d.orderNo;
    const ov = overrides.get(key);
    if (!ov) return d;
    if (d.prov === ov.prov && Boolean(d.providerAddedToGroup) === ov.added) {
      overrides.delete(key);
      return d;
    }
    return {
      ...d,
      prov: ov.prov || d.prov,
      providerAddedToGroup: ov.added,
    };
  });
}

function describeProviderUpdateError(err: unknown, lang: Lang): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'permission-denied') {
    return lang === 'ar'
      ? 'تم رفض تحديث مقدم الخدمة بسبب الصلاحيات السحابية. تأكد من دخولك كطالب الخدمة أو ربط حساب Google الإداري.'
      : 'Permission denied while updating the provider. Sign in as the requester or link your Google Admin account.';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return lang === 'ar'
      ? 'تعذر الاتصال بالسحابة مؤقتاً. حاول مرة أخرى بعد لحظات.'
      : 'Cloud connection temporarily unavailable. Please try again shortly.';
  }
  return lang === 'ar'
    ? 'تعذر حفظ بيانات مقدم الخدمة في السحابة. يرجى المحاولة مرة أخرى.'
    : 'Could not save provider details to the cloud. Please try again.';
}

function generateOtpCode(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(1000 + (arr[0] % 9000));
  }
  return String(Math.floor(1000 + Math.random() * 9000));
}

const DEFAULT_MOD_SEED_KEY = 'default-mod-0565027654-seeded';
const GRANTED_NOTE = 'صلاحيات إشراف مفعّلة من الإدارة';
const REVOKED_NOTE = 'تم سحب الصلاحيات — وضع المتابعة فقط';

function buildDefaultModerator(): Moderator {
  return {
    id: `mod_${DEFAULT_MODERATOR_PHONE}`,
    name: 'المشرف الرئيسي',
    phone: DEFAULT_MODERATOR_PHONE,
    permissionsGranted: true,
    permissionsNote: GRANTED_NOTE,
  };
}

function cloneSeedUsers(): Record<string, UserAccount> {
  return JSON.parse(JSON.stringify(SEED_USERS));
}

function createInitialState(): EscrowState {
  if (typeof window !== 'undefined') {
    const alreadySeeded = window.localStorage.getItem(DEFAULT_MOD_SEED_KEY) === '1';
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<EscrowState>;
        const users: Record<string, UserAccount> = {
          ...cloneSeedUsers(),
          ...(parsed.users || {}),
        };
        users[ADMIN_PHONE] = {
          ...(users[ADMIN_PHONE] || {
            name: 'الإدارة الرئيسية',
            phone: ADMIN_PHONE,
            verified: true,
            notifications: [],
          }),
          phone: ADMIN_PHONE,
          email: ADMIN_EMAIL,
          verified: true,
        };
        const mods: Moderator[] = (parsed.mods || []).map((m) => ({
          id: m.id,
          name: m.name,
          phone: m.phone,
          permissionsGranted: Boolean(m.permissionsGranted),
          permissionsNote: m.permissionsNote || 'بانتظار منح الصلاحيات من الإدارة لاحقاً',
        }));
        if (!alreadySeeded) {
          if (!mods.some((m) => m.phone === DEFAULT_MODERATOR_PHONE)) {
            mods.push(buildDefaultModerator());
          }
          window.localStorage.setItem(DEFAULT_MOD_SEED_KEY, '1');
        }
        const deals = parsed.deals || [];
        expireOverdueDeals(deals, users, mods);
        const now = Date.now();
        const otpRequests: OtpRequest[] = Array.isArray(parsed.otpRequests)
          ? parsed.otpRequests.map((r) => ({
              ...r,
              status: r.status === 'pending' && now > r.expiresAt ? 'expired' : r.status,
            }))
          : [];
        return {
          me: parsed.me ?? null,
          users,
          ads: parsed.ads && parsed.ads.length > 0 ? parsed.ads : [...SEED_ADS],
          deals,
          mods,
          otpRequests,
          nextId: parsed.nextId || 20,
          nextDealNo: parsed.nextDealNo || 1,
          platformFees: parsed.platformFees || 0,
          firebaseAdmin: null,
        };
      }
    } catch {
      // Fallback to clean seed state if local storage is malformed
    }
    if (!alreadySeeded) {
      window.localStorage.setItem(DEFAULT_MOD_SEED_KEY, '1');
    }
  }
  return {
    me: null,
    users: cloneSeedUsers(),
    ads: [...SEED_ADS],
    deals: [],
    mods: [buildDefaultModerator()],
    otpRequests: [],
    nextId: 20,
    nextDealNo: 1,
    platformFees: 0,
    firebaseAdmin: null,
  };
}

export function useEscrowStore() {
  const [state, setState] = useState<EscrowState>(() => createInitialState());
  const [authReady, setAuthReady] = useState(false);
  const [screen, setScreen] = useState<AppScreen>('market');
  const [userTab, setUserTab] = useState<UserTab>('deals');
  const [adminTab, setAdminTab] = useState<AdminTab>('approvals');
  const [lang, setLang] = useState<Lang>(() => {
    if (typeof window !== 'undefined' && window.localStorage.getItem('injaz-lang') === 'en') {
      return 'en';
    }
    return 'ar';
  });
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined' && window.localStorage.getItem('injaz-theme') === 'dark') {
      return 'dark';
    }
    return 'light';
  });
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const notify = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      const id = Date.now() + Math.floor(Math.random() * 100);
      setToast({ id, message, tone });
    },
    [],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const { firebaseAdmin: _omit, ...persistable } = state;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(persistable));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    window.localStorage.setItem('injaz-lang', lang);
  }, [lang]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('injaz-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const [activeChatFirestoreId, setActiveChatFirestoreId] = useState<string | null>(null);
  const [modFeedKey, setModFeedKey] = useState<string | null>(() => readInitialModFeedKey());
  const [memberFeedKey, setMemberFeedKey] = useState<string | null>(() => readInitialMemberFeedKey());
  const [memberFeedKeys, setMemberFeedKeys] = useState<Record<string, string>>({});
  const lastModFeedPayloadRef = useRef<string>('');
  const lastMemberFeedPayloadsRef = useRef<Record<string, string>>({});
  const knownMemberFeedPhonesRef = useRef<Set<string>>(new Set());
  const memberFeedKeysRef = useRef<Record<string, string>>({});
  const hasLoadedRemoteDealsRef = useRef<boolean>(false);
  const seenAdminDealIdsRef = useRef<Set<string>>(new Set());
  const seenModDealIdsRef = useRef<Set<string>>(new Set());
  const seenMemberDealIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedModFeedRef = useRef<boolean>(false);
  const hasLoadedMemberFeedRef = useRef<boolean>(false);
  const localProviderOverridesRef = useRef<Map<string, ProviderOverride>>(new Map());
  const [remoteDealsLoaded, setRemoteDealsLoaded] = useState<boolean>(false);
  const [dealsSyncError, setDealsSyncError] = useState<string | null>(null);

  useEffect(() => {
    memberFeedKeysRef.current = memberFeedKeys;
  }, [memberFeedKeys]);

  // Keep deals, ads, moderators, users & OTP requests merged safely across browser tabs
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleStorage = (event: StorageEvent) => {
      if (event.key === MOD_FEED_KEY_STORAGE && event.newValue) {
        const clean = event.newValue.trim().toLowerCase();
        if (VALID_FEED_KEY_RE.test(clean)) setModFeedKey(clean);
        return;
      }
      if (event.key === MEMBER_FEED_KEY_STORAGE && event.newValue) {
        const clean = event.newValue.trim().toLowerCase();
        if (VALID_FEED_KEY_RE.test(clean)) setMemberFeedKey(clean);
        return;
      }
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        const parsed = JSON.parse(event.newValue) as Partial<EscrowState>;
        setState((prev) => ({
          ...prev,
          deals:
            Array.isArray(parsed.deals) && parsed.deals.length > 0
              ? mergeDealsLists(prev.deals, parsed.deals, true)
              : prev.deals,
          ads: Array.isArray(parsed.ads) && parsed.ads.length > 0 ? parsed.ads : prev.ads,
          mods: Array.isArray(parsed.mods) && parsed.mods.length > 0 ? parsed.mods : prev.mods,
          otpRequests:
            Array.isArray(parsed.otpRequests) && parsed.otpRequests.length > 0
              ? parsed.otpRequests
              : prev.otpRequests,
          users: parsed.users ? { ...prev.users, ...parsed.users } : prev.users,
          platformFees:
            typeof parsed.platformFees === 'number'
              ? Math.max(prev.platformFees, parsed.platformFees)
              : prev.platformFees,
          nextId: typeof parsed.nextId === 'number' ? Math.max(prev.nextId, parsed.nextId) : prev.nextId,
          nextDealNo:
            typeof parsed.nextDealNo === 'number'
              ? Math.max(prev.nextDealNo, parsed.nextDealNo)
              : prev.nextDealNo,
        }));
      } catch {
        // Ignore malformed cross-tab payload
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Periodically check overdue deals and expired OTP requests
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setState((prev) => {
        const clonedUsers = { ...prev.users };
        const result = expireOverdueDeals(prev.deals, clonedUsers, prev.mods);
        const hasExpiredOtp = prev.otpRequests.some(
          (r) => r.status === 'pending' && now > r.expiresAt,
        );
        if (!result.changed && !hasExpiredOtp) return prev;
        return {
          ...prev,
          deals: result.changed ? result.deals : prev.deals,
          users: result.changed ? clonedUsers : prev.users,
          otpRequests: hasExpiredOtp
            ? prev.otpRequests.map((r) =>
                r.status === 'pending' && now > r.expiresAt ? { ...r, status: 'expired' } : r,
              )
            : prev.otpRequests,
        };
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Real-time Firestore listener for Admin to receive customer OTP requests from any device
  useEffect(() => {
    if (!state.firebaseAdmin) return;
    const otpQuery = query(
      collection(db, 'otp_requests'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );
    const unsubscribe = onSnapshot(
      otpQuery,
      (snapshot) => {
        const remoteReqs: OtpRequest[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdTs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
          const expiresAtMs = Number(data.expiresAtMs || createdTs + OTP_TTL_MS);
          const rawStatus = (data.status as OtpRequest['status']) || 'pending';
          return {
            id: d.id,
            firestoreId: d.id,
            phone: String(data.phone || ''),
            name: String(data.name || 'عميل'),
            code: String(data.code || ''),
            status: rawStatus === 'pending' && Date.now() > expiresAtMs ? 'expired' : rawStatus,
            createdAt: createdTs,
            expiresAt: expiresAtMs,
          };
        });
        setState((prev) => {
          const remoteIds = new Set(remoteReqs.map((r) => r.id));
          const localOnly = prev.otpRequests.filter(
            (r) => !r.firestoreId && !remoteIds.has(r.id),
          );
          const merged = [...remoteReqs, ...localOnly]
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 60);
          return {
            ...prev,
            otpRequests: merged,
          };
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'otp_requests');
      },
    );
    return () => unsubscribe();
  }, [state.firebaseAdmin]);

  // Real-time Firestore listener for Admin to receive all customer deals from any device
  useEffect(() => {
    if (!state.firebaseAdmin) return;
    const dealsQuery = query(collection(db, 'deals'), limit(100));
    const unsubscribe = onSnapshot(
      dealsQuery,
      (snapshot) => {
        const remoteDeals: Deal[] = snapshot.docs.map((d) =>
          mapRemoteDealDoc(d.id, d.data() as Record<string, unknown>),
        );

        const isInitial = !hasLoadedRemoteDealsRef.current;
        const newlyArrived = isInitial
          ? []
          : remoteDeals.filter(
              (rd) => rd.firestoreId && !seenAdminDealIdsRef.current.has(rd.firestoreId),
            );
        remoteDeals.forEach((rd) => {
          if (rd.firestoreId) seenAdminDealIdsRef.current.add(rd.firestoreId);
        });
        hasLoadedRemoteDealsRef.current = true;
        setRemoteDealsLoaded(true);
        setDealsSyncError(null);

        setState((prev) => ({
          ...prev,
          deals: applyProviderOverrides(
            mergeDealsLists(prev.deals, remoteDeals, true),
            localProviderOverridesRef.current,
          ),
        }));

        if (newlyArrived.length > 0) {
          const first = newlyArrived[0];
          notify(
            lang === 'ar'
              ? `وصل طلب تعميد جديد #${first.orderNo} — ${first.title}`
              : `New deal request #${first.orderNo} — ${first.title}`,
            'info',
          );
        }
      },
      (error) => {
        console.error('Admin deals listener error:', error);
        const msg =
          lang === 'ar'
            ? 'تعذر تحميل طلبات التعميد من السحابة. يرجى إعادة المحاولة أو التأكد من ربط حساب Google الإداري.'
            : 'Failed to load deal requests from the cloud. Please retry or verify your Admin Google session.';
        setDealsSyncError(msg);
        notify(msg, 'error');
      },
    );
    return () => unsubscribe();
  }, [lang, notify, state.firebaseAdmin]);

  // Real-time Firestore listener for group chat messages inside the currently opened deal (Admin)
  useEffect(() => {
    if (!state.firebaseAdmin || !activeChatFirestoreId) return;
    const msgQuery = query(
      collection(db, 'deals', activeChatFirestoreId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100),
    );
    const unsubscribe = onSnapshot(
      msgQuery,
      (snapshot) => {
        const remoteMsgs: DealMessage[] = snapshot.docs.map((m) => {
          const data = m.data();
          const ts = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
          const rawMime = String(data.attachmentMime || '');
          const rawDataUrl = String(data.attachmentData || '');
          const attachment: DealAttachment | undefined =
            rawDataUrl && isSafeAttachmentDataUrl(rawDataUrl, rawMime)
              ? {
                  name: String(data.attachmentName || 'file'),
                  mimeType: rawMime,
                  size: Number(data.attachmentSize || 0),
                  dataUrl: rawDataUrl,
                }
              : undefined;
          return {
            id: m.id,
            who: String(data.who || 'مستخدم'),
            role: (data.role as DealMessage['role']) || 'req',
            text: String(data.text || ''),
            time: ts,
            attachment,
          };
        });

        if (remoteMsgs.length === 0) return;
        setState((prev) => ({
          ...prev,
          deals: prev.deals.map((d) => {
            if (d.firestoreId !== activeChatFirestoreId) return d;
            const remoteIds = new Set(remoteMsgs.map((m) => m.id).filter(Boolean));
            const localOnly = d.msgs.filter((lm) => !lm.id || !remoteIds.has(lm.id));
            const combined = [...remoteMsgs, ...localOnly]
              .sort((a, b) => a.time - b.time)
              .slice(-120);
            return { ...d, msgs: combined };
          }),
        }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `deals/${activeChatFirestoreId}/messages`);
      },
    );
    return () => unsubscribe();
  }, [activeChatFirestoreId, state.firebaseAdmin]);

  const syncAdminRecordsFromFirestore = useCallback(async () => {
    try {
      const dealsSnap = await getDocs(query(collection(db, 'deals'), limit(100)));
      const remoteDeals: Deal[] = dealsSnap.docs.map((d) =>
        mapRemoteDealDoc(d.id, d.data() as Record<string, unknown>),
      );
      remoteDeals.forEach((rd) => {
        if (rd.firestoreId) seenAdminDealIdsRef.current.add(rd.firestoreId);
      });
      hasLoadedRemoteDealsRef.current = true;
      setRemoteDealsLoaded(true);
      setDealsSyncError(null);
      setState((prev) => ({
        ...prev,
        deals: applyProviderOverrides(
          mergeDealsLists(prev.deals, remoteDeals, true),
          localProviderOverridesRef.current,
        ),
      }));
    } catch (error) {
      console.error('Failed to fetch deals during admin sync:', error);
      setDealsSyncError(
        lang === 'ar'
          ? 'تعذر جلب طلبات التعميد من السحابة حالياً. اضغط تحديث لإعادة المحاولة.'
          : 'Failed to fetch deal requests from the cloud. Click refresh to retry.',
      );
    }

    try {
      const modsSnap = await getDocs(query(collection(db, 'moderators'), limit(50)));
      const loadedMods: Moderator[] = modsSnap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          phone: String(data.phone || ''),
          permissionsGranted: Boolean(data.permissionsGranted),
          permissionsNote: String(
            data.permissionsNote || 'بانتظار منح الصلاحيات من الإدارة لاحقاً',
          ),
        };
      });

      const listingsSnap = await getDocs(query(collection(db, 'listings'), limit(50)));
      const remoteAds: ServiceAd[] = listingsSnap.docs.map((d, idx) => {
        const data = d.data();
        return {
          id: 5000 + idx,
          firestoreId: d.id,
          name: String(data.providerName || ''),
          phone: ADMIN_PHONE,
          cat: String(data.category || 'أخرى'),
          title: String(data.title || ''),
          desc: String(data.description || ''),
          price: Number(data.price || 0),
          rating: 5,
          status: (data.status as ServiceAd['status']) || 'pending',
        };
      });

      setState((prev) => {
        const mergedMods =
          loadedMods.length > 0
            ? loadedMods
            : prev.mods.length > 0
              ? prev.mods
              : [buildDefaultModerator()];
        const knownFsIds = new Set(prev.ads.map((a) => a.firestoreId).filter(Boolean));
        const extraRemote = remoteAds.filter((r) => r.firestoreId && !knownFsIds.has(r.firestoreId));
        return {
          ...prev,
          mods: mergedMods,
          ads: extraRemote.length > 0 ? [...extraRemote, ...prev.ads] : prev.ads,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'moderators');
    }
  }, [lang]);

  const refreshAdminDeals = useCallback(async () => {
    if (state.firebaseAdmin) {
      try {
        const dealsSnap = await getDocs(query(collection(db, 'deals'), limit(100)));
        const remoteDeals: Deal[] = dealsSnap.docs.map((d) =>
          mapRemoteDealDoc(d.id, d.data() as Record<string, unknown>),
        );
        remoteDeals.forEach((rd) => {
          if (rd.firestoreId) seenAdminDealIdsRef.current.add(rd.firestoreId);
        });
        hasLoadedRemoteDealsRef.current = true;
        setRemoteDealsLoaded(true);
        setDealsSyncError(null);
        setState((prev) => ({
          ...prev,
          deals: applyProviderOverrides(
            mergeDealsLists(prev.deals, remoteDeals, true),
            localProviderOverridesRef.current,
          ),
        }));
        notify(
          lang === 'ar'
            ? `تم تحديث التعميدات (${remoteDeals.length} طلب)`
            : `Deals refreshed (${remoteDeals.length} requests)`,
          'success',
        );
      } catch (error) {
        console.error('Manual admin deals refresh failed:', error);
        const msg =
          lang === 'ar'
            ? 'تعذر تحديث التعميدات من السحابة. تأكد من الاتصال وحساب Google الإداري.'
            : 'Could not refresh deals from the cloud. Check your connection and Admin Google account.';
        setDealsSyncError(msg);
        notify(msg, 'error');
      }
      return;
    }

    if (modFeedKey && VALID_FEED_KEY_RE.test(modFeedKey)) {
      try {
        const snap = await getDoc(doc(db, 'mod_feeds', modFeedKey));
        if (!snap.exists() || typeof snap.data()?.dealsJson !== 'string') {
          notify(
            lang === 'ar'
              ? 'لا توجد تعميدات متزامنة حالياً في رابط المزامنة.'
              : 'No synced deals found yet in the feed.',
            'info',
          );
          return;
        }
        const parsed = JSON.parse(String(snap.data()!.dealsJson));
        if (!Array.isArray(parsed)) return;
        const remoteDeals: Deal[] = parsed
          .filter((item): item is Deal => Boolean(item && typeof item === 'object' && item.orderNo))
          .map(mapModFeedDeal);
        remoteDeals.forEach((rd) => {
          seenModDealIdsRef.current.add(rd.firestoreId || rd.orderNo);
        });
        hasLoadedModFeedRef.current = true;
        setDealsSyncError(null);
        setState((prev) => ({
          ...prev,
          deals: applyProviderOverrides(
            mergeDealsLists(prev.deals, remoteDeals, true),
            localProviderOverridesRef.current,
          ),
        }));
        notify(
          lang === 'ar'
            ? `تم تحديث التعميدات المتزامنة (${remoteDeals.length} طلب)`
            : `Synced deals refreshed (${remoteDeals.length} requests)`,
          'success',
        );
      } catch (error) {
        console.error('Manual feed refresh failed:', error);
        const msg =
          lang === 'ar'
            ? 'تعذر تحديث التعميدات. يرجى ربط حساب Google الإداري.'
            : 'Could not refresh deals. Please link your Google Admin account.';
        setDealsSyncError(msg);
        notify(msg, 'error');
      }
      return;
    }

    notify(
      lang === 'ar'
        ? 'يرجى ربط حساب Google الإداري لاستقبال التعميدات السحابية مباشرةً.'
        : 'Please link your Google Admin account to receive cloud deals directly.',
      'warning',
    );
  }, [lang, modFeedKey, notify, state.firebaseAdmin]);

  const verifyAndActivateFirebaseAdmin = useCallback(
    async (user: FirebaseUser): Promise<{ ok: boolean; error?: string }> => {
      if (!user.emailVerified) {
        await signOut(auth);
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'يرجى تفعيل البريد الإلكتروني أولاً أو استخدام تسجيل الدخول بحساب Google الموثق.'
              : 'Please verify your email address first or use verified Google Sign-In.',
        };
      }

      const emailLower = (user.email || '').trim().toLowerCase();
      let isAuthorized = isAdminEmail(emailLower, user.emailVerified);

      const adminDocPath = `admins/${user.uid}`;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        if (adminSnap.exists()) {
          isAuthorized = true;
        } else if (isAuthorized) {
          try {
            await setDoc(doc(db, 'admins', user.uid), {
              email: clampText(emailLower, 160),
              displayName: clampText(user.displayName || 'الإدارة الرئيسية', 80),
              role: 'admin',
              createdAt: serverTimestamp(),
            });
          } catch (writeErr) {
            handleFirestoreError(writeErr, OperationType.WRITE, adminDocPath);
          }
        }
      } catch (readErr) {
        if (!isAuthorized) {
          await signOut(auth);
          return {
            ok: false,
            error:
              lang === 'ar'
                ? 'هذا البريد غير مصرح له بصلاحيات الإدارة'
                : 'This email is not authorized for Admin access.',
          };
        }
        handleFirestoreError(readErr, OperationType.GET, adminDocPath);
      }

      if (!isAuthorized) {
        await signOut(auth);
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'هذا البريد غير مصرح له بصلاحيات الإدارة'
              : 'This email is not authorized for Admin access.',
        };
      }

      setState((prev) => ({
        ...prev,
        me: ADMIN_PHONE,
        users: {
          ...prev.users,
          [ADMIN_PHONE]: {
            ...(prev.users[ADMIN_PHONE] || {
              name: 'الإدارة الرئيسية',
              phone: ADMIN_PHONE,
              verified: true,
              notifications: [],
            }),
            name: user.displayName || prev.users[ADMIN_PHONE]?.name || 'الإدارة الرئيسية',
            email: emailLower,
            uid: user.uid,
            verified: true,
          },
        },
        firebaseAdmin: {
          uid: user.uid,
          email: emailLower,
          displayName: user.displayName || 'الإدارة الرئيسية',
          emailVerified: user.emailVerified,
        },
      }));

      await syncAdminRecordsFromFirestore();
      return { ok: true };
    },
    [lang, syncAdminRecordsFromFirestore],
  );

  // Subscribe to Firebase Auth changes
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthReady(true);
      if (!user) {
        setState((prev) => (prev.firebaseAdmin ? { ...prev, firebaseAdmin: null } : prev));
        return;
      }
      if (isAdminEmail(user.email, user.emailVerified)) {
        void verifyAndActivateFirebaseAdmin(user).catch(() => {
          // Handled inside verify function / ErrorBoundary if permission error
        });
      }
    });
    return unsub;
  }, [verifyAndActivateFirebaseAdmin]);

  const currentUser = state.me ? state.users[state.me] ?? null : null;
  const branchRole = getBranchRole(
    state.me,
    state.mods,
    state.firebaseAdmin?.email,
    state.firebaseAdmin?.emailVerified,
  );
  const userIsAdmin = branchRole === 'admin';
  const userIsModerator = branchRole === 'moderator';
  const activeModeratorHasPermissions = Boolean(
    userIsModerator &&
      state.me &&
      state.mods.some((m) => m.phone === state.me && m.permissionsGranted),
  );
  const canModerate = userIsAdmin || activeModeratorHasPermissions;

  // Ensure Admin has a 192-bit random capability key for syncing compact deals snapshot to Moderators
  useEffect(() => {
    if (!state.firebaseAdmin) return;
    if (modFeedKey && VALID_FEED_KEY_RE.test(modFeedKey)) return;
    const generated = generateFeedKey();
    setModFeedKey(generated);
    try {
      window.localStorage.setItem(MOD_FEED_KEY_STORAGE, generated);
    } catch {
      // Ignore storage error
    }
  }, [modFeedKey, state.firebaseAdmin]);

  // Debounced publish of compact deals snapshot for cross-device Moderator visibility (Admin writes only)
  useEffect(() => {
    if (
      !state.firebaseAdmin ||
      !remoteDealsLoaded ||
      !modFeedKey ||
      !VALID_FEED_KEY_RE.test(modFeedKey)
    ) {
      return;
    }
    const serialized = serializeCompactDeals(state.deals, 50, 20, 195_000);
    if (!serialized || serialized === lastModFeedPayloadRef.current) return;

    const timer = window.setTimeout(() => {
      void setDoc(doc(db, 'mod_feeds', modFeedKey), {
        dealsJson: serialized,
        updatedBy: state.firebaseAdmin!.uid,
        updatedAt: serverTimestamp(),
      })
        .then(() => {
          lastModFeedPayloadRef.current = serialized;
        })
        .catch(() => {
          // Non-fatal; Admin view continues uninterrupted
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [modFeedKey, remoteDealsLoaded, state.deals, state.firebaseAdmin]);

  // Load Admin-only phone -> capability key map for member inboxes (Requesters & added Providers)
  useEffect(() => {
    if (!state.firebaseAdmin) return;
    let cancelled = false;
    void getDocs(query(collection(db, 'member_feed_keys'), limit(200)))
      .then((snap) => {
        if (cancelled) return;
        const loaded: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const fk = String(d.data()?.feedKey || '').trim().toLowerCase();
          if (/^05\d{8}$/.test(d.id) && VALID_FEED_KEY_RE.test(fk)) {
            loaded[d.id] = fk;
            knownMemberFeedPhonesRef.current.add(d.id);
          }
        });
        if (Object.keys(loaded).length > 0) {
          setMemberFeedKeys((prev) => ({ ...loaded, ...prev }));
        }
      })
      .catch((err) => {
        console.error('Failed to load member_feed_keys:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [state.firebaseAdmin]);

  const ensureMemberFeedKey = useCallback(
    async (rawPhone: string): Promise<string | null> => {
      const cleanPhone = normalizePhone(rawPhone);
      if (!cleanPhone) return null;
      const cached = memberFeedKeysRef.current[cleanPhone];
      if (cached && VALID_FEED_KEY_RE.test(cached)) return cached;
      if (!state.firebaseAdmin) return null;
      try {
        const snap = await getDoc(doc(db, 'member_feed_keys', cleanPhone));
        const existingKey = snap.exists()
          ? String(snap.data()?.feedKey || '').trim().toLowerCase()
          : '';
        if (VALID_FEED_KEY_RE.test(existingKey)) {
          memberFeedKeysRef.current = { ...memberFeedKeysRef.current, [cleanPhone]: existingKey };
          knownMemberFeedPhonesRef.current.add(cleanPhone);
          setMemberFeedKeys((prev) =>
            prev[cleanPhone] === existingKey ? prev : { ...prev, [cleanPhone]: existingKey },
          );
          return existingKey;
        }
        const newKey = generateFeedKey();
        await setDoc(doc(db, 'member_feed_keys', cleanPhone), {
          feedKey: newKey,
          updatedBy: state.firebaseAdmin.uid,
          updatedAt: serverTimestamp(),
        });
        memberFeedKeysRef.current = { ...memberFeedKeysRef.current, [cleanPhone]: newKey };
        knownMemberFeedPhonesRef.current.add(cleanPhone);
        setMemberFeedKeys((prev) => ({ ...prev, [cleanPhone]: newKey }));
        return newKey;
      } catch (err) {
        console.error('Failed to ensure member feed key:', cleanPhone, err);
        return null;
      }
    },
    [state.firebaseAdmin],
  );

  const publishMemberFeedForPhone = useCallback(
    async (rawPhone: string, allDeals: Deal[]): Promise<string | null> => {
      const cleanPhone = normalizePhone(rawPhone);
      if (!cleanPhone || !state.firebaseAdmin) return null;
      const feedKey = await ensureMemberFeedKey(cleanPhone);
      if (!feedKey) return null;
      const memberDeals = allDeals.filter(
        (d) => d.req === cleanPhone || (d.prov === cleanPhone && Boolean(d.providerAddedToGroup)),
      );
      const serialized = serializeCompactDeals(memberDeals, 40, 25, 145_000);
      if (!serialized) return feedKey;
      if (serialized === lastMemberFeedPayloadsRef.current[cleanPhone]) return feedKey;
      try {
        await setDoc(doc(db, 'member_feeds', feedKey), {
          dealsJson: serialized,
          updatedBy: state.firebaseAdmin.uid,
          updatedAt: serverTimestamp(),
        });
        lastMemberFeedPayloadsRef.current[cleanPhone] = serialized;
        return feedKey;
      } catch (err) {
        console.error('Failed to publish member feed:', cleanPhone, err);
        return feedKey;
      }
    },
    [ensureMemberFeedKey, state.firebaseAdmin],
  );

  // Debounced publish of per-member feeds so added providers & requesters receive their deals live
  useEffect(() => {
    if (!state.firebaseAdmin || !remoteDealsLoaded) return;
    const phones = new Set<string>(knownMemberFeedPhonesRef.current);
    state.deals.forEach((d) => {
      const req = normalizePhone(d.req);
      if (req) phones.add(req);
      if (d.prov && d.providerAddedToGroup) {
        const prov = normalizePhone(d.prov);
        if (prov) phones.add(prov);
      }
    });
    if (phones.size === 0) return;

    const timer = window.setTimeout(() => {
      phones.forEach((phone) => {
        void publishMemberFeedForPhone(phone, state.deals);
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [publishMemberFeedForPhone, remoteDealsLoaded, state.deals, state.firebaseAdmin]);

  const getMemberSyncUrl = useCallback(
    (rawPhone: string): string => {
      const cleanPhone = normalizePhone(rawPhone);
      if (!cleanPhone) return '';
      const fk = memberFeedKeys[cleanPhone];
      return fk ? buildCapabilityUrl('dealKey', fk) : '';
    },
    [memberFeedKeys],
  );

  const ensureMemberSyncUrl = useCallback(
    async (rawPhone: string): Promise<string | null> => {
      const cleanPhone = normalizePhone(rawPhone);
      if (!cleanPhone) return null;
      const existing = memberFeedKeysRef.current[cleanPhone];
      if (existing && VALID_FEED_KEY_RE.test(existing)) {
        if (state.firebaseAdmin) {
          void publishMemberFeedForPhone(cleanPhone, state.deals);
        }
        return buildCapabilityUrl('dealKey', existing);
      }
      if (!state.firebaseAdmin) return null;
      const fk = await publishMemberFeedForPhone(cleanPhone, state.deals);
      return fk ? buildCapabilityUrl('dealKey', fk) : null;
    },
    [publishMemberFeedForPhone, state.deals, state.firebaseAdmin],
  );

  // Real-time Firestore listener for Moderators and OTP-signed-in Admin using the Admin-issued capability key (single doc read)
  useEffect(() => {
    if (
      state.firebaseAdmin ||
      !(userIsModerator || userIsAdmin) ||
      !modFeedKey ||
      !VALID_FEED_KEY_RE.test(modFeedKey)
    ) {
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'mod_feeds', modFeedKey),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.dealsJson !== 'string') return;
        try {
          const parsed = JSON.parse(data.dealsJson);
          if (!Array.isArray(parsed)) return;
          const remoteDeals: Deal[] = parsed
            .filter((item): item is Deal => Boolean(item && typeof item === 'object' && item.orderNo))
            .map(mapModFeedDeal);
          const isInitial = !hasLoadedModFeedRef.current;
          const newlyArrived = isInitial
            ? []
            : remoteDeals.filter((rd) => {
                const key = rd.firestoreId || rd.orderNo;
                return !seenModDealIdsRef.current.has(key);
              });
          remoteDeals.forEach((rd) => {
            seenModDealIdsRef.current.add(rd.firestoreId || rd.orderNo);
          });
          hasLoadedModFeedRef.current = true;
          setDealsSyncError(null);

          setState((prev) => ({
            ...prev,
            deals: applyProviderOverrides(
              mergeDealsLists(prev.deals, remoteDeals, true),
              localProviderOverridesRef.current,
            ),
          }));

          if (newlyArrived.length > 0) {
            const first = newlyArrived[0];
            notify(
              lang === 'ar'
                ? `وصل طلب تعميد جديد #${first.orderNo} — ${first.title}`
                : `New deal request #${first.orderNo} — ${first.title}`,
              'info',
            );
          }
        } catch {
          // Ignore malformed feed payload
        }
      },
      (error) => {
        console.error('Moderator/Admin feed listener error:', error);
        if (userIsAdmin) {
          setDealsSyncError(
            lang === 'ar'
              ? 'تعذر قراءة رابط مزامنة التعميدات. يرجى ربط حساب Google الإداري.'
              : 'Could not read the deals sync feed. Please link your Google Admin account.',
          );
        }
      },
    );
    return () => unsub();
  }, [lang, modFeedKey, notify, state.firebaseAdmin, userIsAdmin, userIsModerator]);

  // Real-time Firestore listener for added Service Providers & Requesters via their personal capability key
  useEffect(() => {
    if (
      state.firebaseAdmin ||
      userIsModerator ||
      userIsAdmin ||
      !state.me ||
      !memberFeedKey ||
      !VALID_FEED_KEY_RE.test(memberFeedKey)
    ) {
      return;
    }
    const mePhone = state.me;
    const unsub = onSnapshot(
      doc(db, 'member_feeds', memberFeedKey),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        if (typeof data.dealsJson !== 'string') return;
        try {
          const parsed = JSON.parse(data.dealsJson);
          if (!Array.isArray(parsed)) return;
          const remoteDeals: Deal[] = parsed
            .filter((item): item is Deal => Boolean(item && typeof item === 'object' && item.orderNo))
            .map(mapModFeedDeal);
          const remoteKeys = new Set(remoteDeals.map((d) => d.firestoreId || d.orderNo));

          const isInitial = !hasLoadedMemberFeedRef.current;
          const newlyAddedForMe = remoteDeals.filter((rd) => {
            const key = rd.firestoreId || rd.orderNo;
            return !seenMemberDealIdsRef.current.has(key);
          });
          const prevSeenKeys = new Set(seenMemberDealIdsRef.current);
          seenMemberDealIdsRef.current = remoteKeys;
          hasLoadedMemberFeedRef.current = true;

          const now = Date.now();
          setState((prev) => {
            const merged = applyProviderOverrides(
              mergeDealsLists(prev.deals, remoteDeals, true),
              localProviderOverridesRef.current,
            );
            // If Admin revoked a provider from a deal, remove it from this provider's view immediately
            const cleanedDeals = merged.filter((d) => {
              const key = d.firestoreId || d.orderNo;
              if (
                prevSeenKeys.has(key) &&
                !remoteKeys.has(key) &&
                d.prov === mePhone &&
                d.req !== mePhone
              ) {
                return false;
              }
              return true;
            });

            const usersCopy = { ...prev.users };
            if (!isInitial && newlyAddedForMe.length > 0 && usersCopy[mePhone]) {
              const addedNotices = newlyAddedForMe.map((nd, idx) => ({
                id: now + idx,
                title:
                  nd.prov === mePhone
                    ? `تمت إضافتك كمقدم خدمة للتعميد #${nd.orderNo}`
                    : `تحديث تعميد #${nd.orderNo}`,
                body:
                  nd.prov === mePhone
                    ? `أُضيفت فعلياً إلى مجموعة التعميد "${nd.title}" مع الإدارة والمشرفين وطالب الخدمة.`
                    : `ظهر التعميد "${nd.title}" في حسابك.`,
                time: now,
                read: false,
              }));
              usersCopy[mePhone] = {
                ...usersCopy[mePhone],
                notifications: [...addedNotices, ...usersCopy[mePhone].notifications].slice(0, 40),
              };
            }

            return {
              ...prev,
              users: usersCopy,
              deals: cleanedDeals,
            };
          });

          if (!isInitial && newlyAddedForMe.length > 0) {
            const first = newlyAddedForMe[0];
            notify(
              first.prov === mePhone
                ? lang === 'ar'
                  ? `تمت إضافتك كمقدم خدمة إلى التعميد #${first.orderNo} — ${first.title}`
                  : `You were added as provider to deal #${first.orderNo} — ${first.title}`
                : lang === 'ar'
                  ? `تم تحديث تعميد #${first.orderNo} — ${first.title}`
                  : `Deal updated #${first.orderNo} — ${first.title}`,
              'success',
            );
          }
        } catch {
          // Ignore malformed member feed payload
        }
      },
      (error) => {
        console.error('Member feed listener error:', error);
      },
    );
    return () => unsub();
  }, [lang, memberFeedKey, notify, state.firebaseAdmin, state.me, userIsAdmin, userIsModerator]);

  const modSyncUrl = buildCapabilityUrl('modKey', modFeedKey || '');

  const loginWithPhone = useCallback(
    (phoneInput: string, nameInput: string): { ok: boolean; error?: string } => {
      const cleanPhone = normalizePhone(phoneInput);
      if (!cleanPhone) {
        return {
          ok: false,
          error: lang === 'ar' ? 'أدخل رقم جوال سعودي صحيح (05xxxxxxxx).' : 'Enter a valid Saudi mobile (05xxxxxxxx).',
        };
      }
      const trimmedName = clampText(nameInput, 80);
      setState((prev) => {
        const existingUser = prev.users[cleanPhone];
        const nextUser: UserAccount = existingUser
          ? {
              ...existingUser,
              name: trimmedName || existingUser.name,
            }
          : {
              name: trimmedName || (cleanPhone === ADMIN_PHONE ? 'الإدارة الرئيسية' : 'مستخدم الذهبي'),
              phone: cleanPhone,
              verified: cleanPhone === ADMIN_PHONE,
              notifications: [
                {
                  id: Date.now(),
                  title: 'مرحباً بك في الذهبي للوساطة المالية',
                  body: 'يمكنك طلب تعميد جديد، نشر خدمة، أو متابعة تقييماتك بسهولة.',
                  time: Date.now(),
                  read: false,
                },
              ],
            };
        return {
          ...prev,
          me: cleanPhone,
          users: { ...prev.users, [cleanPhone]: nextUser },
        };
      });

      const roleAfter = getBranchRole(cleanPhone, state.mods);
      setToast(null);
      if (roleAfter === 'admin') {
        setScreen('admin');
      } else if (roleAfter === 'moderator') {
        setScreen('mod');
      } else {
        setScreen('dash');
      }
      return { ok: true };
    },
    [lang, state.mods],
  );

  const createOtpRequest = useCallback((cleanPhone: string, displayName: string): OtpRequest => {
    const now = Date.now();
    const expiresAt = now + OTP_TTL_MS;
    const reqId = `otp-${now}-${Math.floor(Math.random() * 100000)}`;
    const code = generateOtpCode();
    const newReq: OtpRequest = {
      id: reqId,
      firestoreId: reqId,
      phone: cleanPhone,
      name: clampText(displayName, 80) || 'مستخدم',
      code,
      status: 'pending',
      createdAt: now,
      expiresAt,
    };
    setState((prev) => ({
      ...prev,
      otpRequests: [
        newReq,
        ...prev.otpRequests.map((r) =>
          r.phone === cleanPhone && r.status === 'pending'
            ? { ...r, status: 'expired' as const }
            : r,
        ),
      ].slice(0, 60),
    }));

    // Deliver automatically to Admin Console across devices via write-only Firestore drop
    void setDoc(doc(db, 'otp_requests', reqId), {
      phone: cleanPhone,
      name: newReq.name,
      code,
      status: 'pending',
      createdAt: serverTimestamp(),
      expiresAtMs: expiresAt,
    }).catch(() => {
      // Local fallback remains active if offline or rules reject
    });

    return newReq;
  }, []);

  const requestMemberOtp = useCallback(
    (phoneInput: string, nameInput: string): { ok: boolean; error?: string; cleanPhone?: string } => {
      const cleanPhone = normalizePhone(phoneInput);
      if (!cleanPhone) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'أدخل رقم جوال سعودي صحيح يبدأ بـ 05 (10 أرقام).'
              : 'Enter a valid Saudi mobile number starting with 05.',
        };
      }
      const trimmedName = clampText(nameInput, 80);
      const displayName =
        trimmedName || (cleanPhone === ADMIN_PHONE ? 'الإدارة الرئيسية' : 'عميل جديد');
      createOtpRequest(cleanPhone, displayName);

      notify(
        lang === 'ar'
          ? 'تم إرسال طلب رمز التحقق للإدارة. انتظر تزويدك بالرمز لإتمام الدخول.'
          : 'OTP request sent to Admin. Wait for Admin to share your 4-digit code.',
        'info',
      );
      return { ok: true, cleanPhone };
    },
    [createOtpRequest, lang, notify],
  );

  const requestModeratorOtp = useCallback(
    (
      phoneInput: string,
    ): { ok: boolean; error?: string; cleanPhone?: string; modName?: string } => {
      const cleanPhone = normalizePhone(phoneInput);
      if (!cleanPhone) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'أدخل رقم جوال سعودي صحيح يبدأ بـ 05 (10 أرقام).'
              : 'Enter a valid Saudi mobile number starting with 05.',
        };
      }
      const modRecord = state.mods.find((m) => m.phone === cleanPhone);
      if (!modRecord) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'هذا الرقم غير مسجل ضمن المشرفين. يُرجى التواصل مع الإدارة لإضافتك.'
              : 'This mobile number is not registered as a moderator. Please contact Admin.',
        };
      }
      createOtpRequest(cleanPhone, modRecord.name);

      notify(
        lang === 'ar'
          ? 'تم إرسال طلب رمز دخول المشرف للإدارة. تواصل مع الإدارة لاستلام الرمز.'
          : 'Moderator OTP request sent to Admin. Contact Admin to receive your code.',
        'info',
      );
      return { ok: true, cleanPhone, modName: modRecord.name };
    },
    [createOtpRequest, lang, notify, state.mods],
  );

  const verifyMemberOtp = useCallback(
    (phoneInput: string, codeInput: string, nameInput: string): { ok: boolean; error?: string } => {
      const cleanPhone = normalizePhone(phoneInput);
      const cleanCode = normalizeDigits(codeInput);
      if (!cleanPhone || !/^\d{4}$/.test(cleanCode)) {
        return {
          ok: false,
          error:
            lang === 'ar' ? 'أدخل رمز التحقق المكون من 4 أرقام.' : 'Enter a valid 4-digit code.',
        };
      }
      const now = Date.now();
      const match = state.otpRequests.find(
        (r) =>
          r.phone === cleanPhone &&
          r.code === cleanCode &&
          r.status === 'pending' &&
          now <= r.expiresAt,
      );
      if (!match) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'رمز التحقق غير صحيح أو منتهي الصلاحية. أعد طلب رمز جديد.'
              : 'Invalid or expired OTP code. Please request a new code.',
        };
      }
      setState((prev) => ({
        ...prev,
        otpRequests: prev.otpRequests.map((r) =>
          r.id === match.id ? { ...r, status: 'used' } : r,
        ),
      }));
      if (state.firebaseAdmin && match.firestoreId) {
        void updateDoc(doc(db, 'otp_requests', match.firestoreId), {
          status: 'used',
        }).catch(() => {});
      }
      return loginWithPhone(cleanPhone, nameInput || match.name);
    },
    [lang, loginWithPhone, state.firebaseAdmin, state.otpRequests],
  );

  const verifyModeratorOtp = useCallback(
    (phoneInput: string, codeInput: string): { ok: boolean; error?: string } => {
      const cleanPhone = normalizePhone(phoneInput);
      const cleanCode = normalizeDigits(codeInput);
      if (!cleanPhone || !/^\d{4}$/.test(cleanCode)) {
        return {
          ok: false,
          error:
            lang === 'ar' ? 'أدخل رمز التحقق المكون من 4 أرقام.' : 'Enter a valid 4-digit code.',
        };
      }
      const modRecord = state.mods.find((m) => m.phone === cleanPhone);
      if (!modRecord) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'هذا الرقم غير مسجل ضمن المشرفين. يُرجى التواصل مع الإدارة.'
              : 'This mobile number is not registered as a moderator.',
        };
      }
      return verifyMemberOtp(cleanPhone, cleanCode, modRecord.name);
    },
    [lang, state.mods, verifyMemberOtp],
  );

  const adminDeleteOtpRequest = useCallback(
    (id: string) => {
      if (!userIsAdmin) return;
      const target = state.otpRequests.find((r) => r.id === id);
      setState((prev) => ({
        ...prev,
        otpRequests: prev.otpRequests.filter((r) => r.id !== id),
      }));
      if (state.firebaseAdmin && target?.firestoreId) {
        void deleteDoc(doc(db, 'otp_requests', target.firestoreId)).catch((err) => {
          handleFirestoreError(err, OperationType.DELETE, `otp_requests/${target.firestoreId}`);
        });
      }
    },
    [state.firebaseAdmin, state.otpRequests, userIsAdmin],
  );

  const adminClearUsedOtpRequests = useCallback(() => {
    if (!userIsAdmin) return;
    const now = Date.now();
    const toRemove = state.otpRequests.filter(
      (r) => r.status !== 'pending' || now > r.expiresAt,
    );
    setState((prev) => ({
      ...prev,
      otpRequests: prev.otpRequests.filter((r) => r.status === 'pending' && now <= r.expiresAt),
    }));
    if (state.firebaseAdmin) {
      toRemove.forEach((r) => {
        if (r.firestoreId) {
          void deleteDoc(doc(db, 'otp_requests', r.firestoreId)).catch(() => {});
        }
      });
    }
    notify(
      lang === 'ar' ? 'تم حذف الرموز المستخدمة والمنتهية' : 'Cleared used and expired OTPs',
      'info',
    );
  }, [lang, notify, state.firebaseAdmin, state.otpRequests, userIsAdmin]);

  const loginAdminGoogle = useCallback(async () => {
    setAdminBusy(true);
    setAdminError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const res = await verifyAndActivateFirebaseAdmin(cred.user);
      if (!res.ok) {
        setAdminError(res.error || 'غير مصرح');
        notify(res.error || 'غير مصرح', 'error');
        return;
      }
      setToast(null);
      setScreen('admin');
      notify(
        lang === 'ar' ? 'تم تسجيل دخول الإدارة بنجاح' : 'Signed in to Admin Console',
        'success',
      );
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg =
        code === 'auth/popup-closed-by-user'
          ? lang === 'ar'
            ? 'تم إغلاق نافذة تسجيل الدخول قبل الإكمال.'
            : 'Sign-in popup was closed before completion.'
          : lang === 'ar'
            ? 'تعذر تسجيل الدخول عبر Google. حاول مرة أخرى.'
            : 'Google Sign-In failed. Please try again.';
      setAdminError(msg);
      notify(msg, 'error');
    } finally {
      setAdminBusy(false);
    }
  }, [lang, notify, verifyAndActivateFirebaseAdmin]);

  const loginAdminEmail = useCallback(
    async (emailInput: string, passwordInput: string) => {
      const cleanEmail = emailInput.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const msg =
          lang === 'ar' ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.';
        setAdminError(msg);
        return;
      }
      if (!passwordInput || passwordInput.length < 6) {
        const msg =
          lang === 'ar'
            ? 'كلمة المرور يجب أن تكون 6 أحرف على الأقل.'
            : 'Password must be at least 6 characters.';
        setAdminError(msg);
        return;
      }
      setAdminBusy(true);
      setAdminError(null);
      try {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, passwordInput);
        const res = await verifyAndActivateFirebaseAdmin(cred.user);
        if (!res.ok) {
          setAdminError(res.error || 'غير مصرح');
          notify(res.error || 'غير مصرح', 'error');
          return;
        }
        setToast(null);
        setScreen('admin');
        notify(
          lang === 'ar' ? 'تم تسجيل دخول الإدارة بنجاح' : 'Signed in to Admin Console',
          'success',
        );
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        let msg =
          lang === 'ar' ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة' : 'Incorrect email or password.';
        if (code === 'auth/operation-not-allowed') {
          msg =
            lang === 'ar'
              ? 'خيار الدخول بكلمة المرور غير مفعل حالياً في Firebase Console. فعّل Email/Password من Authentication > Sign-in method أو استخدم الدخول بحساب Google.'
              : 'Email/Password sign-in is not enabled in Firebase Console yet. Enable it under Authentication > Sign-in method or sign in with Google.';
        } else if (code === 'auth/too-many-requests') {
          msg =
            lang === 'ar'
              ? 'محاولات متكررة كثيرة، يرجى الانتظار قليلاً ثم المحاولة.'
              : 'Too many attempts. Please wait briefly and try again.';
        }
        setAdminError(msg);
        notify(msg, 'error');
      } finally {
        setAdminBusy(false);
      }
    },
    [lang, notify, verifyAndActivateFirebaseAdmin],
  );

  const logout = useCallback(async () => {
    setToast(null);
    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signOut errors
      }
    }
    setState((prev) => ({
      ...prev,
      me: null,
      firebaseAdmin: null,
    }));
    setScreen('market');
  }, []);

  const saveVerification = useCallback(
    (nationalIdRaw: string, ibanRaw: string, bankName: string): { ok: boolean; error?: string } => {
      if (!state.me) return { ok: false, error: 'يجب تسجيل الدخول' };
      if (!isValidNationalId(nationalIdRaw)) {
        return { ok: false, error: 'رقم الهوية أو الإقامة يجب أن يتكون من 10 أرقام ويبدأ بـ 1 أو 2' };
      }
      const iban = normalizeIban(ibanRaw);
      if (!iban) {
        return { ok: false, error: 'رقم الآيبان السعودي يجب أن يبدأ بـ SA ويتبعه 22 رقماً' };
      }
      setState((prev) => {
        const mePhone = prev.me;
        if (!mePhone || !prev.users[mePhone]) return prev;
        const u = prev.users[mePhone];
        return {
          ...prev,
          users: {
            ...prev.users,
            [mePhone]: {
              ...u,
              nationalId: nationalIdRaw.trim(),
              iban,
              bankName: clampText(bankName, 60),
              verified: true,
            },
          },
        };
      });
      notify(lang === 'ar' ? 'تم حفظ بيانات التوثيق بنجاح' : 'Verification details saved', 'success');
      return { ok: true };
    },
    [lang, notify, state.me],
  );

  // Member Branch Action 1: Request Escrow Deal (Create-Only)
  const createDeal = useCallback(
    async (input: {
      providerPhone: string;
      title: string;
      desc: string;
      amount: number;
      days: number;
    }): Promise<{ ok: boolean; error?: string; dealId?: number }> => {
      if (!state.me) return { ok: false, error: 'يجب تسجيل الدخول لطلب تعميد' };
      const rawProv = input.providerPhone.trim();
      const provPhone = rawProv ? normalizePhone(rawProv) : '';
      if (rawProv && !provPhone) {
        return { ok: false, error: 'رقم جوال مقدم الخدمة غير صحيح (05xxxxxxxx)' };
      }
      if (provPhone && provPhone === state.me) {
        return { ok: false, error: 'لا يمكن طلب تعميد لنفس رقم الجوال' };
      }
      const cleanTitle = clampText(input.title, 120);
      const cleanDesc = clampText(input.desc, 1200);
      if (cleanTitle.length < 2 || cleanDesc.length < 10) {
        return { ok: false, error: 'يرجى كتابة عنوان واضح ووصف للخدمة لا يقل عن 10 أحرف' };
      }
      if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 10_000_000) {
        return { ok: false, error: 'المبلغ غير صالح' };
      }
      const days = Math.min(90, Math.max(1, Math.floor(input.days || 3)));
      const now = Date.now();
      const dealId = stableNumericIdFromString(`deal-${now}-${Math.random()}`);
      const orderNo = generateUniqueOrderNo(now);
      const docId = `deal-${dealId}-${now}`;
      const mePhone = state.me;
      const ownerUid =
        auth.currentUser && auth.currentUser.emailVerified
          ? auth.currentUser.uid
          : `otp_${mePhone}`;

      // Always deliver deal to Firestore so Admin & Moderators receive it from any device
      const payload: Record<string, unknown> = {
        orderNo,
        ownerUid,
        title: cleanTitle,
        description: cleanDesc,
        amount: input.amount,
        days,
        status: 'new',
        approved: false,
        requesterPhone: mePhone,
        providerAddedToGroup: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (provPhone) {
        payload.providerPhone = provPhone;
      }

      let firestoreId: string | undefined = docId;
      let cloudSynced = true;
      try {
        await setDoc(doc(db, 'deals', docId), payload);
      } catch (err) {
        firestoreId = undefined;
        cloudSynced = false;
        console.error('Failed to sync new deal to Firestore:', err);
        if (auth.currentUser && auth.currentUser.emailVerified) {
          handleFirestoreError(err, OperationType.CREATE, `deals/${docId}`);
        }
      }

      const initMsgText = `تم إنشاء محادثة المجموعة تلقائياً للتعميد #${orderNo} وتضم: الإدارة والمشرفين وطالب الخدمة. يمكنك إضافة مقدم الخدمة للمجموعة في أي وقت.`;

      setState((prev) => {
        const usersCopy = { ...prev.users };
        if (provPhone && !usersCopy[provPhone]) {
          usersCopy[provPhone] = {
            name: 'مقدم خدمة',
            phone: provPhone,
            verified: false,
            notifications: [],
          };
        }
        const adminAccount = usersCopy[ADMIN_PHONE];
        if (adminAccount) {
          adminAccount.notifications = [
            {
              id: now,
              title: `طلب تعميد جديد #${orderNo}`,
              body: `${cleanTitle} بقيمة ${input.amount} ر.س بانتظار اعتماد الإدارة.`,
              time: now,
              read: false,
            },
            ...adminAccount.notifications,
          ].slice(0, 40);
        }

        const newDeal: Deal = {
          id: dealId,
          firestoreId,
          orderNo,
          req: mePhone,
          prov: provPhone || '',
          providerAddedToGroup: false,
          title: cleanTitle,
          desc: cleanDesc,
          amount: input.amount,
          days,
          status: 'new',
          approved: false,
          createdAt: now,
          msgs: [
            {
              id: `sys-init-${now}`,
              who: 'النظام',
              role: 'sys',
              text: initMsgText,
              time: now,
            },
          ],
        };

        return {
          ...prev,
          users: usersCopy,
          deals: [newDeal, ...prev.deals],
          nextId: prev.nextId + 1,
          nextDealNo: prev.nextDealNo + 1,
        };
      });

      notify(
        cloudSynced
          ? lang === 'ar'
            ? `تم إنشاء التعميد #${orderNo} وإرساله للإدارة والمشرفين بنجاح`
            : `Escrow #${orderNo} created & delivered to Admin and Moderators`
          : lang === 'ar'
            ? `تم حفظ التعميد #${orderNo} محلياً، لكن تعذر إرساله للسحابة — تحقق من الاتصال أو حاول مجدداً.`
            : `Escrow #${orderNo} saved locally, but cloud delivery failed.`,
        cloudSynced ? 'success' : 'warning',
      );
      return { ok: true, dealId };
    },
    [lang, notify, state.me],
  );

  // Member Branch Action 2: Publish Service Listing (Create-Only, No Edit)
  const submitAd = useCallback(
    async (input: {
      cat: string;
      title: string;
      desc: string;
      price: number;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!state.me || !currentUser) return { ok: false, error: 'يجب تسجيل الدخول لنشر خدمة' };
      const title = clampText(input.title, 120);
      const desc = clampText(input.desc, 800);
      const cat = clampText(input.cat || 'أخرى', 40);
      if (title.length < 3 || desc.length < 10) {
        return { ok: false, error: 'العنوان (3 أحرف على الأقل) والوصف (10 أحرف على الأقل) مطلوبان' };
      }
      if (!Number.isFinite(input.price) || input.price <= 0 || input.price > 10_000_000) {
        return { ok: false, error: 'يرجى إدخال سعر صحيح أكبر من صفر' };
      }

      let firestoreId: string | undefined;
      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          const ref = await addDoc(collection(db, 'listings'), {
            ownerUid: auth.currentUser.uid,
            providerName: clampText(currentUser.name, 80),
            category: cat,
            title,
            description: desc,
            price: input.price,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          firestoreId = ref.id;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'listings');
        }
      }

      setState((prev) => ({
        ...prev,
        ads: [
          {
            id: prev.nextId,
            firestoreId,
            name: currentUser.name,
            phone: prev.me!,
            cat,
            title,
            desc,
            price: input.price,
            rating: 5,
            status: 'pending',
            createdAt: Date.now(),
          },
          ...prev.ads,
        ],
        nextId: prev.nextId + 1,
      }));
      notify(
        lang === 'ar'
          ? 'تم إرسال إعلان الخدمة لمراجعة الإدارة (النشر فقط دون صلاحية تعديل)'
          : 'Listing published for Admin approval',
        'success',
      );
      return { ok: true };
    },
    [currentUser, lang, notify, state.me],
  );

  // Member Branch Action 3: Submit Immutable Rating
  const rateDeal = useCallback(
    async (dealId: number, score: number, comment: string) => {
      if (!state.me) return;
      const safeScore = Math.min(5, Math.max(1, Math.round(score)));
      const cleanComment = clampText(comment, 400);
      const targetDeal = state.deals.find((d) => d.id === dealId);
      if (!targetDeal) return;

      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          await addDoc(collection(db, 'ratings'), {
            ownerUid: auth.currentUser.uid,
            orderNo: targetDeal.orderNo,
            targetName: clampText(state.users[targetDeal.prov]?.name || targetDeal.prov, 80),
            score: safeScore,
            comment: cleanComment,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'ratings');
        }
      }

      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) => {
          if (d.id !== dealId) return d;
          const existingRatings = d.ratings || [];
          if (existingRatings.some((r) => r.by === prev.me)) return d;
          return {
            ...d,
            ratings: [
              ...existingRatings,
              {
                by: prev.me!,
                score: safeScore,
                comment: cleanComment,
                time: Date.now(),
              },
            ],
          };
        }),
      }));
      notify(lang === 'ar' ? 'تم إرسال التقييم بنجاح' : 'Rating submitted', 'success');
    },
    [lang, notify, state.deals, state.me, state.users],
  );

  // Deal Escrow Lifecycle Transitions (Direct Payment, Deliver, Release, Dispute, Chat)
  const fundDeal = useCallback(
    (dealId: number, paymentMethod = 'مدى'): { ok: boolean; error?: string } => {
      const mePhone = state.me;
      if (!mePhone) return { ok: false, error: 'يجب تسجيل الدخول' };
      const deal = state.deals.find((d) => d.id === dealId);
      if (!deal || deal.req !== mePhone) return { ok: false, error: 'غير مصرح' };
      if (!deal.approved || deal.status !== 'new') {
        return { ok: false, error: 'التعميد غير جاهز للدفع بعد' };
      }
      const { t } = feeOf(deal.amount);
      const total = +(deal.amount + t).toFixed(2);
      const now = Date.now();
      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                status: 'funded',
                fundedAt: now,
                paymentMethod,
                msgs: [
                  ...d.msgs,
                  {
                    who: 'النظام',
                    role: 'sys',
                    text: `تم سداد وإيداع مبلغ ${total} ر.س عبر ${paymentMethod} في حساب الضمان. بدأت مهلة التنفيذ (${d.days} يوم).`,
                    time: now,
                  },
                ],
              }
            : d,
        ),
      }));
      notify(lang === 'ar' ? 'تم سداد وإيداع المبلغ في الضمان بنجاح' : 'Escrow funded successfully', 'success');
      return { ok: true };
    },
    [lang, notify, state.deals, state.me],
  );

  const markDelivered = useCallback(
    (dealId: number) => {
      if (!state.me) return;
      const deal = state.deals.find((d) => d.id === dealId);
      const now = Date.now();
      const sysMsgId = `sys-deliv-${now}`;
      const delivText = 'أعلن مقدم الخدمة إتمام التسليم — بانتظار مراجعة واعتماد طالب الخدمة.';
      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId && d.prov === prev.me && d.status === 'funded'
            ? {
                ...d,
                status: 'delivered',
                deliveredAt: now,
                msgs: [
                  ...d.msgs,
                  {
                    id: sysMsgId,
                    who: 'النظام',
                    role: 'sys',
                    text: delivText,
                    time: now,
                  },
                ],
              }
            : d,
        ),
      }));
      if (deal && deal.prov === state.me && deal.status === 'funded' && deal.firestoreId) {
        void setDoc(doc(db, 'deals', deal.firestoreId, 'messages', sysMsgId), {
          who: clampText(state.users[state.me]?.name || 'مقدم الخدمة', 80),
          role: 'prov',
          text: delivText,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      notify(lang === 'ar' ? 'تم تسجيل تسليم الخدمة' : 'Marked as delivered', 'success');
    },
    [lang, notify, state.deals, state.me, state.users],
  );

  const releaseDeal = useCallback(
    (dealId: number) => {
      const now = Date.now();
      setState((prev) => {
        const deal = prev.deals.find((d) => d.id === dealId);
        if (!deal) return prev;
        const canRelease =
          (prev.me === deal.req && (deal.status === 'funded' || deal.status === 'delivered')) ||
          isAdminIdentity(prev.me, prev.firebaseAdmin?.email, prev.firebaseAdmin?.emailVerified);
        if (!canRelease) return prev;

        const { providerReceives, platformFeeTotal } = calcReleaseAmounts(deal.amount);
        return {
          ...prev,
          platformFees: +(prev.platformFees + platformFeeTotal).toFixed(2),
          deals: prev.deals.map((d) =>
            d.id === dealId
              ? {
                  ...d,
                  status: 'released',
                  releasedAt: now,
                  msgs: [
                    ...d.msgs,
                    {
                      who: 'النظام',
                      role: 'sys',
                      text: `تم اعتماد التسليم وتحرير مبلغ ${providerReceives} ر.س كاملاً لمقدم الخدمة، وخصم الرسوم والضريبة (${platformFeeTotal} ر.س) للمنصة.`,
                      time: now,
                    },
                  ],
                }
              : d,
          ),
        };
      });
      notify(lang === 'ar' ? 'تم تحرير المبلغ كاملاً لمقدم الخدمة' : 'Escrow released to provider', 'success');
    },
    [lang, notify],
  );

  const openDispute = useCallback(
    (dealId: number, reason: string) => {
      if (!state.me) return;
      const cleanReason = clampText(reason, 400);
      const now = Date.now();
      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId && (d.req === prev.me || d.prov === prev.me)
            ? {
                ...d,
                status: 'disputed',
                msgs: [
                  ...d.msgs,
                  {
                    who: 'النظام',
                    role: 'sys',
                    text: `تم فتح نزاع للمراجعة الإدارية${cleanReason ? `: ${cleanReason}` : '.'}`,
                    time: now,
                  },
                ],
              }
            : d,
        ),
      }));
      notify(lang === 'ar' ? 'تم رفع النزاع للإدارة' : 'Dispute submitted to Admin', 'warning');
    },
    [lang, notify, state.me],
  );

  const sendDealMessage = useCallback(
    (dealId: number, text: string, attachment?: DealAttachment) => {
      const clean = clampText(text, 600);
      const safeAttachment =
        attachment && isSafeAttachmentDataUrl(attachment.dataUrl, attachment.mimeType)
          ? attachment
          : undefined;
      if (!state.me || (!clean && !safeAttachment)) return;
      const deal = state.deals.find((d) => d.id === dealId);
      if (!deal) return;

      const isAdm = isAdminIdentity(
        state.me,
        state.firebaseAdmin?.email,
        state.firebaseAdmin?.emailVerified,
      );
      const isMod = state.mods.some((m) => m.phone === state.me && m.permissionsGranted);
      const role: 'admin' | 'moderator' | 'req' | 'prov' = isAdm
        ? 'admin'
        : isMod && state.me !== deal.req && state.me !== deal.prov
          ? 'moderator'
          : state.me === deal.req
            ? 'req'
            : 'prov';
      const senderName = isAdm
        ? 'الإدارة'
        : role === 'moderator'
          ? 'المشرف'
          : state.users[state.me]?.name || state.me;

      const now = Date.now();
      const msgId = `msg-${now}-${Math.floor(Math.random() * 100000)}`;
      const newMsg: DealMessage = {
        id: msgId,
        who: senderName,
        role,
        text: clean,
        time: now,
        ...(safeAttachment ? { attachment: safeAttachment } : {}),
      };

      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId ? { ...d, msgs: [...d.msgs, newMsg] } : d,
        ),
      }));

      // Sync group chat message to Firestore subcollection when allowed by role & deal exists
      if (deal.firestoreId && (state.firebaseAdmin || role === 'req' || role === 'prov')) {
        const fsPayload: Record<string, unknown> = {
          who: clampText(senderName, 80) || 'مستخدم',
          role,
          text: clean,
          createdAt: serverTimestamp(),
        };
        if (safeAttachment && safeAttachment.dataUrl.length <= 380000) {
          fsPayload.attachmentName = clampText(safeAttachment.name, 120) || 'file';
          fsPayload.attachmentMime = safeAttachment.mimeType;
          fsPayload.attachmentSize = safeAttachment.size;
          fsPayload.attachmentData = safeAttachment.dataUrl;
        }
        void setDoc(doc(db, 'deals', deal.firestoreId, 'messages', msgId), fsPayload).catch(() => {
          // Local copy & cross-tab sync remain active
        });
      }
    },
    [state.deals, state.firebaseAdmin, state.me, state.mods, state.users],
  );

  const addProviderToDealGroup = useCallback(
    async (dealId: number, providerPhoneRaw: string): Promise<{ ok: boolean; error?: string }> => {
      if (!state.me) return { ok: false, error: 'يجب تسجيل الدخول' };
      const deal = state.deals.find((d) => d.id === dealId);
      if (!deal) return { ok: false, error: 'التعميد غير موجود' };

      const canAdd =
        userIsAdmin ||
        activeModeratorHasPermissions ||
        state.me === deal.req;
      if (!canAdd) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'إضافة مقدم الخدمة متاحة للإدارة والمشرف المصرح له وطالب الخدمة فقط.'
              : 'Only Admin, authorized Moderators, or the Requester can add the provider.',
        };
      }

      const cleanPhone = normalizePhone(providerPhoneRaw);
      if (!cleanPhone) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'أدخل رقم جوال سعودي صحيح لمقدم الخدمة (05xxxxxxxx).'
              : 'Enter a valid Saudi mobile number (05xxxxxxxx).',
        };
      }
      if (cleanPhone === deal.req) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'لا يمكن إضافة رقم طالب الخدمة كمقدم خدمة.'
              : 'Requester phone cannot be added as provider.',
        };
      }

      const canWriteDealDoc = Boolean(deal.firestoreId && (state.firebaseAdmin || state.me === deal.req));
      let cloudSynced = false;
      let localOnlyNotice = false;

      if (deal.firestoreId && canWriteDealDoc) {
        try {
          await updateDoc(doc(db, 'deals', deal.firestoreId), {
            providerPhone: cleanPhone,
            providerAddedToGroup: true,
            updatedAt: serverTimestamp(),
          });
          cloudSynced = true;
        } catch (err) {
          console.error('Failed to add provider to deal in Firestore:', deal.firestoreId, err);
          const code = (err as { code?: string })?.code || '';
          if (code === 'not-found') {
            localOnlyNotice = true;
          } else {
            const errMsg = describeProviderUpdateError(err, lang);
            notify(errMsg, 'error');
            return { ok: false, error: errMsg };
          }
        }
      } else if (deal.firestoreId) {
        localOnlyNotice = true;
      }

      const dealKey = deal.firestoreId || deal.orderNo;
      if (localOnlyNotice) {
        localProviderOverridesRef.current.set(dealKey, { prov: cleanPhone, added: true });
      } else {
        localProviderOverridesRef.current.delete(dealKey);
      }

      const now = Date.now();
      const actor = userIsAdmin
        ? 'الإدارة'
        : activeModeratorHasPermissions
          ? 'المشرف'
          : state.users[state.me]?.name || 'طالب الخدمة';
      const sysMsgId = `sys-prov-${now}`;
      const sysMsg: DealMessage = {
        id: sysMsgId,
        who: 'النظام',
        role: 'sys',
        text: `تمت إضافة مقدم الخدمة (${cleanPhone}) إلى محادثة المجموعة بواسطة ${actor}.`,
        time: now,
      };
      if (deal.firestoreId) {
        void setDoc(doc(db, 'deals', deal.firestoreId, 'messages', sysMsgId), {
          who: clampText(state.firebaseAdmin ? sysMsg.who : actor, 80),
          role: state.firebaseAdmin ? sysMsg.role : 'req',
          text: clampText(sysMsg.text, 600),
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.error('Failed to post provider-added chat message:', err);
        });
      }

      setState((prev) => {
        const usersCopy = { ...prev.users };
        const existingProv = usersCopy[cleanPhone] || {
          name: 'مقدم خدمة',
          phone: cleanPhone,
          verified: false,
          notifications: [],
        };
        usersCopy[cleanPhone] = {
          ...existingProv,
          notifications: [
            {
              id: now,
              title: `تمت إضافتك للتعميد #${deal.orderNo}`,
              body: `أُضيفت إلى محادثة المجموعة الخاصة بالتعميد "${deal.title}" مع الإدارة والمشرفين.`,
              time: now,
              read: false,
            },
            ...existingProv.notifications,
          ].slice(0, 40),
        };

        return {
          ...prev,
          users: usersCopy,
          deals: prev.deals.map((d) =>
            d.id === dealId
              ? {
                  ...d,
                  prov: cleanPhone,
                  providerAddedToGroup: true,
                  msgs: [...d.msgs, sysMsg],
                }
              : d,
          ),
        };
      });

      const updatedDealsSnapshot = state.deals.map((d) =>
        d.id === dealId
          ? {
              ...d,
              prov: cleanPhone,
              providerAddedToGroup: true,
              msgs: [...d.msgs, sysMsg],
            }
          : d,
      );

      if (state.firebaseAdmin && cloudSynced) {
        await publishMemberFeedForPhone(cleanPhone, updatedDealsSnapshot);
        if (deal.req) {
          void publishMemberFeedForPhone(deal.req, updatedDealsSnapshot);
        }
      }

      if (localOnlyNotice && !cloudSynced) {
        notify(
          lang === 'ar'
            ? `تمت إضافة مقدم الخدمة (${cleanPhone}) وإرسال إشعار في الدردشة. لمزامنة الحقل على جميع الأجهزة يلزم ربط حساب Google الإداري.`
            : `Provider (${cleanPhone}) added locally and noted in chat. Link Google Admin to sync across all devices.`,
          'info',
        );
      } else {
        notify(
          lang === 'ar'
            ? `تمت إضافة مقدم الخدمة (${cleanPhone}) وتجهيز التعميد داخل حسابه بنجاح`
            : `Provider (${cleanPhone}) added and deal synced to their account`,
          'success',
        );
      }
      return { ok: true };
    },
    [
      activeModeratorHasPermissions,
      lang,
      notify,
      publishMemberFeedForPhone,
      state.deals,
      state.firebaseAdmin,
      state.me,
      state.users,
      userIsAdmin,
    ],
  );

  const setProviderGroupStatus = useCallback(
    async (dealId: number, added: boolean): Promise<{ ok: boolean; error?: string }> => {
      if (!state.me) return { ok: false, error: 'يجب تسجيل الدخول' };
      const deal = state.deals.find((d) => d.id === dealId);
      if (!deal) return { ok: false, error: 'التعميد غير موجود' };

      const canUpdate =
        userIsAdmin ||
        activeModeratorHasPermissions ||
        state.me === deal.req;
      if (!canUpdate) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'تحديث حالة مقدم الخدمة متاح للإدارة والمشرف المصرح له وطالب الخدمة فقط.'
              : 'Only Admin, authorized Moderators, or the Requester can update provider status.',
        };
      }

      if (added && !deal.prov) {
        return {
          ok: false,
          error:
            lang === 'ar'
              ? 'أدخل رقم جوال مقدم الخدمة أولاً لتغيير الحالة إلى مضاف.'
              : 'Enter the provider mobile number first before marking as added.',
        };
      }

      const canWriteDealDoc = Boolean(deal.firestoreId && (state.firebaseAdmin || state.me === deal.req));
      let localOnlyNotice = false;

      if (deal.firestoreId && canWriteDealDoc) {
        try {
          await updateDoc(doc(db, 'deals', deal.firestoreId), {
            ...(deal.prov ? { providerPhone: deal.prov } : {}),
            providerAddedToGroup: added,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.error('Failed to update provider status in Firestore:', deal.firestoreId, err);
          const code = (err as { code?: string })?.code || '';
          if (code === 'not-found') {
            localOnlyNotice = true;
          } else {
            const errMsg = describeProviderUpdateError(err, lang);
            notify(errMsg, 'error');
            return { ok: false, error: errMsg };
          }
        }
      } else if (deal.firestoreId) {
        localOnlyNotice = true;
      }

      const dealKey = deal.firestoreId || deal.orderNo;
      if (localOnlyNotice) {
        localProviderOverridesRef.current.set(dealKey, { prov: deal.prov || '', added });
      } else {
        localProviderOverridesRef.current.delete(dealKey);
      }

      const now = Date.now();
      const actor = userIsAdmin
        ? 'الإدارة'
        : activeModeratorHasPermissions
          ? 'المشرف'
          : state.users[state.me]?.name || 'طالب الخدمة';
      const statusText = added ? 'مضاف' : 'لم يضف بعد';
      const sysMsgId = `sys-prov-status-${now}`;
      const sysMsg: DealMessage = {
        id: sysMsgId,
        who: 'النظام',
        role: 'sys',
        text: deal.prov
          ? `تم تحديث حالة مقدم الخدمة (${deal.prov}) إلى: ${statusText} بواسطة ${actor}.`
          : `تم تحديث حالة مقدم الخدمة إلى: ${statusText} بواسطة ${actor}.`,
        time: now,
      };
      if (deal.firestoreId) {
        void setDoc(doc(db, 'deals', deal.firestoreId, 'messages', sysMsgId), {
          who: clampText(state.firebaseAdmin ? sysMsg.who : actor, 80),
          role: state.firebaseAdmin ? sysMsg.role : 'req',
          text: clampText(sysMsg.text, 600),
          createdAt: serverTimestamp(),
        }).catch((err) => {
          console.error('Failed to post provider-status chat message:', err);
        });
      }

      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                providerAddedToGroup: added,
                msgs: [...d.msgs, sysMsg],
              }
            : d,
        ),
      }));

      if (state.firebaseAdmin && deal.prov && !localOnlyNotice) {
        const updatedDealsSnapshot = state.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                providerAddedToGroup: added,
                msgs: [...d.msgs, sysMsg],
              }
            : d,
        );
        await publishMemberFeedForPhone(deal.prov, updatedDealsSnapshot);
      }

      notify(
        lang === 'ar'
          ? `تم تحديث حالة مقدم الخدمة إلى: ${statusText}`
          : `Provider status updated to: ${added ? 'Added' : 'Not added yet'}`,
        added ? 'success' : 'warning',
      );
      return { ok: true };
    },
    [
      activeModeratorHasPermissions,
      lang,
      notify,
      publishMemberFeedForPhone,
      state.deals,
      state.firebaseAdmin,
      state.me,
      state.users,
      userIsAdmin,
    ],
  );

  // ADMIN & AUTHORIZED MODERATOR ACTIONS
  const adminApproveDeal = useCallback(
    async (dealId: number, approve: boolean) => {
      if (!canModerate) return;
      const deal = state.deals.find((d) => d.id === dealId);
      if (!deal) return;

      if (deal.firestoreId && auth.currentUser && state.firebaseAdmin) {
        try {
          await updateDoc(doc(db, 'deals', deal.firestoreId), {
            approved: approve,
            status: approve ? 'new' : 'cancelled',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.firestoreId}`);
        }
      }

      const now = Date.now();
      const decisionMsgId = `admin-approve-${now}`;
      const decisionMsg: DealMessage = {
        id: decisionMsgId,
        who: userIsAdmin ? 'الإدارة' : 'المشرف',
        role: userIsAdmin ? 'admin' : 'moderator',
        text: approve
          ? 'تم اعتماد التعميد — يمكن لطالب الخدمة الآن إيداع المبلغ.'
          : 'تم رفض طلب التعميد.',
        time: now,
      };
      if (deal.firestoreId && state.firebaseAdmin) {
        void setDoc(doc(db, 'deals', deal.firestoreId, 'messages', decisionMsgId), {
          who: clampText(decisionMsg.who, 80),
          role: decisionMsg.role,
          text: clampText(decisionMsg.text, 600),
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                approved: approve,
                status: approve ? 'new' : 'cancelled',
                msgs: [...d.msgs, decisionMsg],
              }
            : d,
        ),
      }));
      notify(
        approve ? 'تم اعتماد التعميد' : 'تم رفض التعميد',
        approve ? 'success' : 'warning',
      );
    },
    [canModerate, notify, state.deals, state.firebaseAdmin, userIsAdmin],
  );

  const adminRefundDeal = useCallback(
    async (dealId: number) => {
      if (!userIsAdmin) return;
      const deal = state.deals.find((d) => d.id === dealId);
      if (!deal) return;

      if (deal.firestoreId && auth.currentUser && state.firebaseAdmin) {
        try {
          await updateDoc(doc(db, 'deals', deal.firestoreId), {
            status: 'cancelled',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `deals/${deal.firestoreId}`);
        }
      }

      const now = Date.now();
      const { requesterRefund, platformFeeTotal } = calcRefundAmounts(deal.amount);
      const refundMsgId = `admin-refund-${now}`;
      const refundMsg: DealMessage = {
        id: refundMsgId,
        who: 'الإدارة',
        role: 'admin',
        text: `تم فض النزاع وإرجاع مبلغ ${requesterRefund} ر.س لطالب الخدمة بعد خصم الرسوم والضريبة (${platformFeeTotal} ر.س) للمنصة.`,
        time: now,
      };
      if (deal.firestoreId && state.firebaseAdmin) {
        void setDoc(doc(db, 'deals', deal.firestoreId, 'messages', refundMsgId), {
          who: clampText(refundMsg.who, 80),
          role: refundMsg.role,
          text: clampText(refundMsg.text, 600),
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        platformFees: +(prev.platformFees + platformFeeTotal).toFixed(2),
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                status: 'cancelled',
                msgs: [...d.msgs, refundMsg],
              }
            : d,
        ),
      }));
      notify(
        lang === 'ar'
          ? 'تم إرجاع المبلغ لطالب الخدمة بعد خصم الرسوم والضريبة للمنصة'
          : 'Refunded to requester minus platform fee & VAT',
        'success',
      );
    },
    [lang, notify, state.deals, state.firebaseAdmin, userIsAdmin],
  );

  const adminModerateAd = useCallback(
    async (adId: number, status: 'ok' | 'no') => {
      if (!canModerate) return;
      const ad = state.ads.find((a) => a.id === adId);
      if (ad?.firestoreId && auth.currentUser && state.firebaseAdmin) {
        try {
          await updateDoc(doc(db, 'listings', ad.firestoreId), {
            status,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `listings/${ad.firestoreId}`);
        }
      }
      setState((prev) => ({
        ...prev,
        ads: prev.ads.map((a) => (a.id === adId ? { ...a, status } : a)),
      }));
      notify(status === 'ok' ? 'تم نشر الإعلان في السوق' : 'تم رفض الإعلان', 'success');
    },
    [canModerate, notify, state.ads, state.firebaseAdmin],
  );

  const adminAddModerator = useCallback(
    async (name: string, phoneRaw: string): Promise<{ ok: boolean; error?: string }> => {
      if (!userIsAdmin) return { ok: false, error: 'صلاحية الآدمن مطلوبة' };
      const cleanPhone = normalizePhone(phoneRaw);
      const cleanName = clampText(name, 80);
      if (!cleanName || !cleanPhone) {
        return { ok: false, error: 'أدخل اسم المشرف ورقم جوال سعودي صحيح (05xxxxxxxx)' };
      }
      if (cleanPhone === ADMIN_PHONE) {
        return { ok: false, error: 'هذا الرقم يمتلك صلاحيات الآدمن الرئيسية بالفعل' };
      }
      if (state.mods.some((m) => m.phone === cleanPhone)) {
        return { ok: false, error: 'هذا المشرف مضاف مسبقاً في فرع المشرفين' };
      }

      const permissionsNote = 'بانتظار منح الصلاحيات من الإدارة لاحقاً';
      let modId = `mod_${cleanPhone}`;
      if (auth.currentUser && state.firebaseAdmin) {
        try {
          await setDoc(doc(db, 'moderators', modId), {
            name: cleanName,
            phone: cleanPhone,
            permissionsGranted: false,
            permissionsNote,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `moderators/${modId}`);
        }
      }

      setState((prev) => ({
        ...prev,
        mods: [
          ...prev.mods,
          {
            id: modId,
            name: cleanName,
            phone: cleanPhone,
            permissionsGranted: false,
            permissionsNote,
          },
        ],
      }));
      notify('تمت إضافة المشرف إلى فرع المشرفين (بانتظار تحديد الصلاحيات لاحقاً)', 'success');
      return { ok: true };
    },
    [notify, state.firebaseAdmin, state.mods, userIsAdmin],
  );

  const adminToggleModeratorPermissions = useCallback(
    async (phone: string, grant: boolean) => {
      if (!userIsAdmin) return;
      const target = state.mods.find((m) => m.phone === phone);
      if (!target) return;
      const permissionsNote = grant ? GRANTED_NOTE : REVOKED_NOTE;
      const modId = target.id || `mod_${phone}`;

      if (auth.currentUser && state.firebaseAdmin) {
        try {
          await setDoc(doc(db, 'moderators', modId), {
            name: target.name,
            phone: target.phone,
            permissionsGranted: grant,
            permissionsNote,
            updatedBy: auth.currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `moderators/${modId}`);
        }
      }

      setState((prev) => ({
        ...prev,
        mods: prev.mods.map((m) =>
          m.phone === phone
            ? { ...m, id: modId, permissionsGranted: grant, permissionsNote }
            : m,
        ),
      }));
      notify(
        grant
          ? lang === 'ar'
            ? 'تم منح الصلاحيات للمشرف بنجاح'
            : 'Moderator permissions granted'
          : lang === 'ar'
            ? 'تم سحب الصلاحيات من المشرف'
            : 'Moderator permissions revoked',
        grant ? 'success' : 'warning',
      );
    },
    [lang, notify, state.firebaseAdmin, state.mods, userIsAdmin],
  );

  const adminRemoveModerator = useCallback(
    async (phone: string) => {
      if (!userIsAdmin) return;
      const target = state.mods.find((m) => m.phone === phone);
      const modId = target?.id || `mod_${phone}`;
      if (auth.currentUser && state.firebaseAdmin) {
        try {
          await deleteDoc(doc(db, 'moderators', modId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `moderators/${modId}`);
        }
      }
      setState((prev) => ({
        ...prev,
        mods: prev.mods.filter((m) => m.phone !== phone),
      }));
      notify('تمت إزالة المشرف من فرع المشرفين', 'info');
    },
    [notify, state.firebaseAdmin, state.mods, userIsAdmin],
  );

  const markNotificationsRead = useCallback(() => {
    if (!state.me) return;
    setState((prev) => {
      const mePhone = prev.me;
      if (!mePhone || !prev.users[mePhone]) return prev;
      return {
        ...prev,
        users: {
          ...prev.users,
          [mePhone]: {
            ...prev.users[mePhone],
            notifications: prev.users[mePhone].notifications.map((n) => ({ ...n, read: true })),
          },
        },
      };
    });
  }, [state.me]);

  return {
    state,
    authReady,
    currentUser,
    branchRole,
    userIsAdmin,
    userIsModerator,
    activeModeratorHasPermissions,
    setActiveChatFirestoreId,
    screen,
    setScreen,
    userTab,
    setUserTab,
    adminTab,
    setAdminTab,
    lang,
    setLang,
    theme,
    setTheme,
    toast,
    notify,
    dismissToast,
    adminBusy,
    adminError,
    setAdminError,
    loginWithPhone,
    requestMemberOtp,
    verifyMemberOtp,
    requestModeratorOtp,
    verifyModeratorOtp,
    adminDeleteOtpRequest,
    adminClearUsedOtpRequests,
    loginAdminGoogle,
    loginAdminEmail,
    logout,
    saveVerification,
    createDeal,
    submitAd,
    rateDeal,
    fundDeal,
    markDelivered,
    releaseDeal,
    openDispute,
    sendDealMessage,
    addProviderToDealGroup,
    setProviderGroupStatus,
    adminApproveDeal,
    adminRefundDeal,
    adminModerateAd,
    adminAddModerator,
    adminToggleModeratorPermissions,
    adminRemoveModerator,
    markNotificationsRead,
    modFeedKey,
    modSyncUrl,
    memberFeedKey,
    memberFeedKeys,
    getMemberSyncUrl,
    ensureMemberSyncUrl,
    dealsSyncError,
    refreshAdminDeals,
  };
}
