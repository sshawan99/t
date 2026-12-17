export type Lang = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';
export type AppScreen = 'market' | 'auth' | 'dash' | 'admin' | 'mod';
export type UserTab = 'deals' | 'ads' | 'profile' | 'support';
export type AdminTab = 'approvals' | 'deals' | 'ads' | 'mods' | 'users';
export type DealStatus = 'new' | 'funded' | 'delivered' | 'released' | 'disputed' | 'cancelled';
export type AdStatus = 'ok' | 'pending' | 'no';
export type BranchRole = 'admin' | 'moderator' | 'member';

export interface FeeBreakdown {
  f: number;
  v: number;
  t: number;
}

export interface Moderator {
  id?: string;
  name: string;
  phone: string;
  permissionsGranted: boolean;
  permissionsNote: string;
}

export interface ServiceAd {
  id: number;
  firestoreId?: string;
  name: string;
  phone: string;
  cat: string;
  title: string;
  desc: string;
  price: number;
  rating: number;
  status: AdStatus;
  createdAt?: number;
}

export interface DealMessage {
  who: string;
  role: 'admin' | 'moderator' | 'req' | 'prov' | 'sys';
  text: string;
  time: number;
}

export interface DealRating {
  id?: string;
  by: string;
  score: number;
  comment: string;
  time: number;
}

export interface Deal {
  id: number;
  firestoreId?: string;
  orderNo: string;
  req: string;
  prov: string;
  title: string;
  desc: string;
  amount: number;
  days: number;
  status: DealStatus;
  approved: boolean;
  paymentMethod?: string;
  createdAt: number;
  fundedAt?: number;
  deliveredAt?: number;
  releasedAt?: number;
  msgs: DealMessage[];
  ratings?: DealRating[];
}

export interface UserNotification {
  id: number;
  title: string;
  body: string;
  time: number;
  read: boolean;
}

export interface UserAccount {
  name: string;
  phone: string;
  email?: string;
  uid?: string;
  verified: boolean;
  nationalId?: string;
  iban?: string;
  bankName?: string;
  notifications: UserNotification[];
}

export interface FirebaseAdminSession {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

export interface EscrowState {
  me: string | null;
  users: Record<string, UserAccount>;
  ads: ServiceAd[];
  deals: Deal[];
  mods: Moderator[];
  nextId: number;
  nextDealNo: number;
  platformFees: number;
  firebaseAdmin: FirebaseAdminSession | null;
}

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  otpCode?: string;
}
