import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthView } from './components/AuthView';
import {
  ChatDealModal,
  DepositDealModal,
  DisputeDealModal,
  NewDealModal,
  RateDealModal,
  ReleaseDealModal,
} from './components/DealModals';
import { Header } from './components/Header';
import { MarketplaceView } from './components/MarketplaceView';
import { MobileNav } from './components/MobileNav';
import { ModeratorsBranchView } from './components/ModeratorsBranchView';
import { AddModeratorModal } from './components/AccountModals';
import { UserDashboard } from './components/UserDashboard';
import { useEscrowStore } from './hooks/useEscrowStore';
import { Deal, ServiceAd } from './types/escrow';

export default function App() {
  const store = useEscrowStore();

  const [newDealModalOpen, setNewDealModalOpen] = useState(false);
  const [prefillAd, setPrefillAd] = useState<ServiceAd | null>(null);
  const [depositDealId, setDepositDealId] = useState<number | null>(null);
  const [releaseDealId, setReleaseDealId] = useState<number | null>(null);
  const [disputeDealId, setDisputeDealId] = useState<number | null>(null);
  const [rateDealId, setRateDealId] = useState<number | null>(null);
  const [chatDealId, setChatDealId] = useState<number | null>(null);
  const [addModOpen, setAddModOpen] = useState(false);

  const isLoggedIn = Boolean(store.currentUser);

  const handleOpenNewDeal = (ad: ServiceAd | null = null) => {
    if (!store.currentUser) {
      store.notify(
        store.lang === 'ar' ? 'سجّل دخولك أولاً لطلب تعميد' : 'Please sign in first to request escrow',
        'info',
      );
      store.setScreen('auth');
      return;
    }
    setPrefillAd(ad);
    setNewDealModalOpen(true);
  };

  const findDeal = (id: number | null): Deal | undefined =>
    id === null ? undefined : store.state.deals.find((d) => d.id === id);

  const depositDeal = findDeal(depositDealId);
  const releaseDeal = findDeal(releaseDealId);
  const disputeDeal = findDeal(disputeDealId);
  const rateDeal = findDeal(rateDealId);
  const chatDeal = findDeal(chatDealId);

  const activeModeratorRecord = store.currentUser
    ? store.state.mods.find((m) => m.phone === store.currentUser?.phone)
    : undefined;

  useEffect(() => {
    store.setActiveChatFirestoreId(chatDeal?.firestoreId || null);
  }, [chatDeal?.firestoreId, store.setActiveChatFirestoreId]);

  const chatCanSend = Boolean(
    chatDeal &&
      store.currentUser &&
      (store.userIsAdmin ||
        store.activeModeratorHasPermissions ||
        store.currentUser.phone === chatDeal.req ||
        (store.currentUser.phone === chatDeal.prov && Boolean(chatDeal.providerAddedToGroup))),
  );
  const chatCanAddProvider = Boolean(
    chatDeal &&
      store.currentUser &&
      (store.userIsAdmin ||
        store.activeModeratorHasPermissions ||
        store.currentUser.phone === chatDeal.req),
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)] pb-16 md:pb-0">
      <Header
        screen={store.screen}
        setScreen={store.setScreen}
        isLoggedIn={isLoggedIn}
        branchRole={store.branchRole}
        lang={store.lang}
        onNewDeal={() => handleOpenNewDeal(null)}
        onLogout={() => void store.logout()}
      />

      {/* Toast Notification Banner */}
      {store.toast && (
        <div className="motion-modal fixed bottom-16 md:bottom-6 inset-x-4 sm:inset-x-auto sm:end-6 z-50 max-w-md ms-auto">
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 shadow-lg flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
              store.toast.tone === 'error'
                ? 'bg-rose-50 dark:bg-rose-950 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                : store.toast.tone === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : store.toast.tone === 'warning'
                    ? 'bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white'
            }`}
          >
            <div className="flex items-center gap-2 flex-wrap">
              <span>{store.toast.message}</span>
            </div>
            <button
              type="button"
              onClick={store.dismissToast}
              aria-label="إغلاق التنبيه"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        <div key={store.screen} className="motion-enter">
        {store.screen === 'market' && (
          <MarketplaceView
            ads={store.state.ads}
            lang={store.lang}
            theme={store.theme}
            onToggleLang={() => store.setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
            onToggleTheme={() => store.setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onStartEscrowForAd={(ad) => handleOpenNewDeal(ad)}
            onNewCustomDeal={() => handleOpenNewDeal(null)}
          />
        )}

        {store.screen === 'auth' && (
          <AuthView
            lang={store.lang}
            adminBusy={store.adminBusy}
            adminError={store.adminError}
            onClearAdminError={() => store.setAdminError(null)}
            onNotify={store.notify}
            onRequestOtp={store.requestMemberOtp}
            onVerifyOtp={store.verifyMemberOtp}
            onRequestModeratorOtp={store.requestModeratorOtp}
            onVerifyModeratorOtp={store.verifyModeratorOtp}
            onAdminGoogleLogin={store.loginAdminGoogle}
            onAdminEmailLogin={store.loginAdminEmail}
            onBrowseGuest={() => store.setScreen('market')}
          />
        )}

        {store.screen === 'dash' && store.currentUser && store.branchRole === 'member' && (
          <UserDashboard
            user={store.currentUser}
            deals={store.state.deals}
            ads={store.state.ads}
            users={store.state.users}
            activeTab={store.userTab}
            setActiveTab={store.setUserTab}
            lang={store.lang}
            theme={store.theme}
            onToggleLang={() => store.setLang((l) => (l === 'ar' ? 'en' : 'ar'))}
            onToggleTheme={() => store.setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onOpenNewDeal={() => handleOpenNewDeal(null)}
            onOpenDepositDeal={(d) => setDepositDealId(d.id)}
            onMarkDelivered={store.markDelivered}
            onOpenReleaseDeal={(d) => setReleaseDealId(d.id)}
            onOpenDisputeDeal={(d) => setDisputeDealId(d.id)}
            onOpenChatDeal={(d) => setChatDealId(d.id)}
            onOpenRateDeal={(d) => setRateDealId(d.id)}
            onSubmitAd={store.submitAd}
            onSaveVerification={store.saveVerification}
            onMarkNotificationsRead={store.markNotificationsRead}
            hasCloudSync={Boolean(store.memberFeedKey)}
          />
        )}

        {store.screen === 'mod' && store.currentUser && store.branchRole === 'moderator' && (
          <ModeratorsBranchView
            user={store.currentUser}
            moderatorRecord={activeModeratorRecord}
            deals={store.state.deals}
            ads={store.state.ads}
            lang={store.lang}
            onApproveDeal={store.adminApproveDeal}
            onModerateAd={store.adminModerateAd}
            onOpenChatDeal={(d) => setChatDealId(d.id)}
            hasCloudSync={Boolean(store.modFeedKey)}
          />
        )}

        {store.screen === 'admin' && store.userIsAdmin && (
          <AdminDashboard
            deals={store.state.deals}
            ads={store.state.ads}
            mods={store.state.mods}
            otpRequests={store.state.otpRequests}
            users={store.state.users}
            platformFees={store.state.platformFees}
            firebaseAdmin={store.state.firebaseAdmin}
            activeTab={store.adminTab}
            setActiveTab={store.setAdminTab}
            lang={store.lang}
            onApproveDeal={store.adminApproveDeal}
            onReleaseDeal={store.releaseDeal}
            onRefundDeal={store.adminRefundDeal}
            onModerateAd={store.adminModerateAd}
            onOpenAddMod={() => setAddModOpen(true)}
            onToggleModeratorPermissions={store.adminToggleModeratorPermissions}
            onRemoveModerator={store.adminRemoveModerator}
            onDeleteOtp={store.adminDeleteOtpRequest}
            onClearUsedOtps={store.adminClearUsedOtpRequests}
            onOpenChatDeal={(d) => setChatDealId(d.id)}
            modSyncUrl={store.modSyncUrl}
            getMemberSyncUrl={store.getMemberSyncUrl}
            onEnsureMemberSyncUrl={store.ensureMemberSyncUrl}
            dealsSyncError={store.dealsSyncError}
            onRefreshDeals={store.refreshAdminDeals}
            onConnectGoogleAdmin={store.loginAdminGoogle}
          />
        )}
        </div>
      </main>

      <MobileNav
        screen={store.screen}
        setScreen={store.setScreen}
        isLoggedIn={isLoggedIn}
        branchRole={store.branchRole}
        lang={store.lang}
        onNewDeal={() => handleOpenNewDeal(null)}
        onLogout={() => void store.logout()}
      />

      {newDealModalOpen && (
        <NewDealModal
          prefillAd={prefillAd}
          lang={store.lang}
          onClose={() => {
            setNewDealModalOpen(false);
            setPrefillAd(null);
          }}
          onCreateDeal={store.createDeal}
        />
      )}

      {depositDeal && store.currentUser && (
        <DepositDealModal
          deal={depositDeal}
          lang={store.lang}
          onClose={() => setDepositDealId(null)}
          onConfirm={store.fundDeal}
        />
      )}

      {releaseDeal && (
        <ReleaseDealModal
          deal={releaseDeal}
          lang={store.lang}
          onClose={() => setReleaseDealId(null)}
          onConfirm={store.releaseDeal}
        />
      )}

      {disputeDeal && (
        <DisputeDealModal
          deal={disputeDeal}
          lang={store.lang}
          onClose={() => setDisputeDealId(null)}
          onConfirm={store.openDispute}
        />
      )}

      {rateDeal && (
        <RateDealModal
          deal={rateDeal}
          lang={store.lang}
          onClose={() => setRateDealId(null)}
          onConfirm={store.rateDeal}
        />
      )}

      {chatDeal && (
        <ChatDealModal
          deal={chatDeal}
          lang={store.lang}
          currentUserPhone={store.currentUser?.phone || null}
          moderatorsCount={store.state.mods.length}
          canSend={chatCanSend}
          canAddProvider={chatCanAddProvider}
          onClose={() => setChatDealId(null)}
          onSendMessage={store.sendDealMessage}
          onAddProvider={store.addProviderToDealGroup}
          onSetProviderStatus={store.setProviderGroupStatus}
          providerSyncUrl={
            chatDeal.prov && store.userIsAdmin ? store.getMemberSyncUrl(chatDeal.prov) : undefined
          }
          onEnsureProviderSyncUrl={
            store.state.firebaseAdmin ? store.ensureMemberSyncUrl : undefined
          }
        />
      )}

      {addModOpen && (
        <AddModeratorModal
          lang={store.lang}
          onClose={() => setAddModOpen(false)}
          onConfirm={store.adminAddModerator}
        />
      )}
    </div>
  );
}
