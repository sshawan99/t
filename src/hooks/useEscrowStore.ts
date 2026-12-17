import { useCallback, useEffect, useState } from 'react';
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
  query,
  serverTimestamp,
  setDoc,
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
  EscrowState,
  Lang,
  Moderator,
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
  expireOverdueDeals,
  feeOf,
  getBranchRole,
  isAdminEmail,
  isAdminIdentity,
  nextOrderNo,
  normalizeIban,
  normalizePhone,
  STORAGE_KEY,
  isValidNationalId,
} from '../utils/escrowLogic';

function cloneSeedUsers(): Record<string, UserAccount> {
  return JSON.parse(JSON.stringify(SEED_USERS));
}

function createInitialState(): EscrowState {
  if (typeof window !== 'undefined') {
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
        const deals = parsed.deals || [];
        expireOverdueDeals(deals, users, mods);
        return {
          me: parsed.me ?? null,
          users,
          ads: parsed.ads && parsed.ads.length > 0 ? parsed.ads : [...SEED_ADS],
          deals,
          mods,
          nextId: parsed.nextId || 20,
          nextDealNo: parsed.nextDealNo || 1,
          platformFees: parsed.platformFees || 0,
          firebaseAdmin: null,
        };
      }
    } catch {
      // Fallback to clean seed state if local storage is malformed
    }
  }
  return {
    me: null,
    users: cloneSeedUsers(),
    ads: [...SEED_ADS],
    deals: [],
    mods: [],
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
    (message: string, tone: ToastNotice['tone'] = 'info', otpCode?: string) => {
      const id = Date.now() + Math.floor(Math.random() * 100);
      setToast({ id, message, tone, otpCode });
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
    const ms = toast.otpCode ? 14000 : 4500;
    const timer = window.setTimeout(() => setToast(null), ms);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Periodically check overdue deals
  useEffect(() => {
    const timer = window.setInterval(() => {
      setState((prev) => {
        const clonedUsers = { ...prev.users };
        const result = expireOverdueDeals(prev.deals, clonedUsers, prev.mods);
        if (!result.changed) return prev;
        return { ...prev, deals: result.deals, users: clonedUsers };
      });
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const syncAdminRecordsFromFirestore = useCallback(async () => {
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
        const mergedMods = loadedMods.length > 0 ? loadedMods : prev.mods;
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
  }, []);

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
              name: trimmedName || (cleanPhone === ADMIN_PHONE ? 'الإدارة الرئيسية' : 'مستخدم إنجاز'),
              phone: cleanPhone,
              verified: cleanPhone === ADMIN_PHONE,
              notifications: [
                {
                  id: Date.now(),
                  title: 'مرحباً بك في إنجاز للتعميد',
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
      const provPhone = normalizePhone(input.providerPhone);
      if (!provPhone) {
        return { ok: false, error: 'رقم جوال مقدم الخدمة غير صحيح (05xxxxxxxx)' };
      }
      if (provPhone === state.me) {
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
      const dealId = state.nextId;
      const orderNo = nextOrderNo(state.nextDealNo);

      let firestoreId: string | undefined;
      if (auth.currentUser && auth.currentUser.emailVerified) {
        try {
          const ref = await addDoc(collection(db, 'deals'), {
            orderNo,
            ownerUid: auth.currentUser.uid,
            title: cleanTitle,
            description: cleanDesc,
            amount: input.amount,
            days,
            status: 'new',
            approved: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          firestoreId = ref.id;
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'deals');
        }
      }

      setState((prev) => {
        const usersCopy = { ...prev.users };
        if (!usersCopy[provPhone]) {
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
          req: prev.me!,
          prov: provPhone,
          title: cleanTitle,
          desc: cleanDesc,
          amount: input.amount,
          days,
          status: 'new',
          approved: false,
          createdAt: now,
          msgs: [
            {
              who: 'النظام',
              role: 'sys',
              text: `تم إنشاء طلب التعميد رقم #${orderNo} وبانتظار اعتماد الإدارة.`,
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
        lang === 'ar' ? `تم إرسال طلب التعميد #${orderNo} لاعتماد الإدارة` : `Escrow #${orderNo} submitted`,
        'success',
      );
      return { ok: true, dealId };
    },
    [lang, notify, state.me, state.nextDealNo, state.nextId],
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
      const now = Date.now();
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
                    who: 'النظام',
                    role: 'sys',
                    text: 'أعلن مقدم الخدمة إتمام التسليم — بانتظار مراجعة واعتماد طالب الخدمة.',
                    time: now,
                  },
                ],
              }
            : d,
        ),
      }));
      notify(lang === 'ar' ? 'تم تسجيل تسليم الخدمة' : 'Marked as delivered', 'success');
    },
    [lang, notify, state.me],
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
    (dealId: number, text: string) => {
      const clean = clampText(text, 600);
      if (!state.me || !clean) return;
      const now = Date.now();
      setState((prev) => {
        const deal = prev.deals.find((d) => d.id === dealId);
        if (!deal) return prev;
        const isAdm = isAdminIdentity(
          prev.me,
          prev.firebaseAdmin?.email,
          prev.firebaseAdmin?.emailVerified,
        );
        const role: 'admin' | 'req' | 'prov' = isAdm
          ? 'admin'
          : prev.me === deal.req
            ? 'req'
            : 'prov';
        const senderName = isAdm
          ? 'الإدارة'
          : prev.users[prev.me!]?.name || prev.me!;
        return {
          ...prev,
          deals: prev.deals.map((d) =>
            d.id === dealId
              ? { ...d, msgs: [...d.msgs, { who: senderName, role, text: clean, time: now }] }
              : d,
          ),
        };
      });
    },
    [state.me],
  );

  // ADMIN-ONLY ACTIONS (Strictly gated to Admin)
  const adminApproveDeal = useCallback(
    async (dealId: number, approve: boolean) => {
      if (!userIsAdmin) return;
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
      setState((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                approved: approve,
                status: approve ? 'new' : 'cancelled',
                msgs: [
                  ...d.msgs,
                  {
                    who: 'الإدارة',
                    role: 'admin',
                    text: approve
                      ? 'اعتمدت الإدارة التعميد — يمكن لطالب الخدمة الآن إيداع المبلغ.'
                      : 'تم رفض طلب التعميد من الإدارة.',
                    time: now,
                  },
                ],
              }
            : d,
        ),
      }));
      notify(
        approve ? 'تم اعتماد التعميد' : 'تم رفض التعميد',
        approve ? 'success' : 'warning',
      );
    },
    [notify, state.deals, state.firebaseAdmin, userIsAdmin],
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
      setState((prev) => ({
        ...prev,
        platformFees: +(prev.platformFees + platformFeeTotal).toFixed(2),
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                status: 'cancelled',
                msgs: [
                  ...d.msgs,
                  {
                    who: 'الإدارة',
                    role: 'admin',
                    text: `تم فض النزاع وإرجاع مبلغ ${requesterRefund} ر.س لطالب الخدمة بعد خصم الرسوم والضريبة (${platformFeeTotal} ر.س) للمنصة.`,
                    time: now,
                  },
                ],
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
      if (!userIsAdmin) return;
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
    [notify, state.ads, state.firebaseAdmin, userIsAdmin],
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
    adminApproveDeal,
    adminRefundDeal,
    adminModerateAd,
    adminAddModerator,
    adminRemoveModerator,
    markNotificationsRead,
  };
}
