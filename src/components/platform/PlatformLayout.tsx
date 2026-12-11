import React, { lazy, Suspense, useEffect, useState } from 'react';
import { API_BASE_URL } from '../../lib/api';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';
const OverviewView = lazy(() => import('./OverviewView').then(({ OverviewView }) => ({ default: OverviewView })));
const InboxView = lazy(() => import('./InboxView').then(({ InboxView }) => ({ default: InboxView })));
const ProductsView = lazy(() => import('./ProductsView').then(({ ProductsView }) => ({ default: ProductsView })));
const OrdersView = lazy(() => import('./OrdersView').then(({ OrdersView }) => ({ default: OrdersView })));
const CustomersView = lazy(() => import('./CustomersView').then(({ CustomersView }) => ({ default: CustomersView })));
const AiConfigView = lazy(() => import('./AiConfigView').then(({ AiConfigView }) => ({ default: AiConfigView })));
const KnowledgeBaseView = lazy(() => import('./KnowledgeBaseView').then(({ KnowledgeBaseView }) => ({ default: KnowledgeBaseView })));
const AnalyticsView = lazy(() => import('./AnalyticsView').then(({ AnalyticsView }) => ({ default: AnalyticsView })));
const VisitorAnalyticsView = lazy(() => import('./VisitorAnalyticsView').then(({ VisitorAnalyticsView }) => ({ default: VisitorAnalyticsView })));
const InstagramAccountsView = lazy(() => import('./InstagramAccountsView').then(({ InstagramAccountsView }) => ({ default: InstagramAccountsView })));
const TeamView = lazy(() => import('./TeamView').then(({ TeamView }) => ({ default: TeamView })));
const SettingsView = lazy(() => import('./SettingsView').then(({ SettingsView }) => ({ default: SettingsView })));
import { BrandLogo } from '../common/BrandLogo';
import {
  LayoutDashboard,
  MessageSquare,
  Instagram,
  Package,
  ShoppingBag,
  Bot,
  Database,
  BarChart3,
  Users,
  Settings,
  ArrowLeft,
  Shield,
  Menu,
  X,
  LogOut,
  Globe,
  FolderKanban,
  Radio,
  BriefcaseBusiness,
} from 'lucide-react';
const ProjectRequestsView = lazy(() => import('./ProjectRequestsView').then(({ ProjectRequestsView }) => ({ default: ProjectRequestsView })));
const AiSalesAgentDashboard = lazy(() => import('./AiSalesAgentDashboard').then(({ AiSalesAgentDashboard }) => ({ default: AiSalesAgentDashboard })));
const ProjectManagementHub = lazy(() => import('./ProjectManagementHub').then(({ ProjectManagementHub }) => ({ default: ProjectManagementHub })));

const VISITOR_ANALYTICS_API_BASE = API_BASE_URL;
const PROJECT_MANAGEMENT_ENABLED = import.meta.env.VITE_PROJECT_MANAGEMENT_ENABLED === 'true';

interface PlatformLayoutProps {
  onBackToSite: () => void;
  onLogout: () => Promise<boolean>;
}

export const PlatformLayout: React.FC<PlatformLayoutProps> = ({ onBackToSite, onLogout }) => {
  const { role, setRole, conversations } = usePlatform();
  const { language, setLanguage, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [salesAgentInitialTab, setSalesAgentInitialTab] = useState<'overview' | 'integrations'>('overview');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [canViewVisitorAnalytics, setCanViewVisitorAnalytics] = useState(false);
  const [canManageProjects, setCanManageProjects] = useState(false);
  const [navigationReady, setNavigationReady] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const readPermission = async (url: string) => {
      try {
        const response = await fetch(url, { credentials: 'include', signal: controller.signal });
        if (!response.ok) return false;
        const result = await response.json() as { allowed?: boolean };
        return result.allowed === true;
      } catch {
        return false;
      }
    };
    void Promise.all([
      readPermission(`${VISITOR_ANALYTICS_API_BASE}/api/visitor-analytics/access`),
      PROJECT_MANAGEMENT_ENABLED
        ? readPermission(`${API_BASE_URL}/api/admin/project-management/access`)
        : Promise.resolve(false),
    ]).then(([visitorAllowed, projectAllowed]) => {
      if (controller.signal.aborted) return;
      setCanViewVisitorAnalytics(visitorAllowed);
      setCanManageProjects(projectAllowed);
      // Resolve the first view before mounting the navigation or dashboard.
      setActiveTab(visitorAllowed ? 'visitor-analytics' : 'overview');
      setNavigationReady(true);
    });
    return () => controller.abort();
  }, []);

  const unreadMessagesCount = conversations.reduce((acc, c) => acc + c.unreadCount, 0);

  const navItems = [
    ...(canViewVisitorAnalytics ? [{ id: 'visitor-analytics', label: language === 'ru' ? 'Панель администратора' : language === 'en' ? 'Admin Dashboard' : 'Admin paneli', icon: Radio }] : []),
    ...(canManageProjects && PROJECT_MANAGEMENT_ENABLED ? [{ id: 'project-management', label: language === 'ru' ? 'Управление проектами' : language === 'en' ? 'Project Management' : 'Loyihalarni boshqarish', icon: BriefcaseBusiness }] : []),
    { id: 'overview', label: t.platform.overview, icon: LayoutDashboard },
    { id: 'inbox', label: t.platform.inbox, icon: MessageSquare, badge: unreadMessagesCount > 0 ? unreadMessagesCount : undefined },
    { id: 'sales-agent', label: 'AI Sales Agent', icon: Bot },
    { id: 'requests', label: 'Project Requests', icon: FolderKanban },
    { id: 'instagram', label: t.platform.instagramAccounts, icon: Instagram },
    { id: 'products', label: t.platform.products, icon: Package },
    { id: 'orders', label: t.platform.orders, icon: ShoppingBag },
    { id: 'customers', label: language === 'ru' ? 'Данные Клиентов' : language === 'en' ? 'Customer Intelligence' : "Mijozlar Ma'lumoti", icon: Users },
    { id: 'ai-config', label: t.platform.aiAssistant, icon: Bot },
    { id: 'knowledge', label: t.platform.knowledgeBase, icon: Database },
    { id: 'analytics', label: t.platform.analytics, icon: BarChart3 },
    { id: 'team', label: t.platform.team, icon: Users },
    { id: 'settings', label: t.platform.settings, icon: Settings },
  ];

  if (!navigationReady) {
    return <main className="grid min-h-screen place-items-center bg-[#080C14] text-slate-300" role="status" aria-live="polite" aria-busy="true">
      <p className="text-sm">{language === 'ru' ? 'Загрузка панели администратора…' : language === 'en' ? 'Loading admin workspace…' : 'Admin paneli yuklanmoqda…'}</p>
    </main>;
  }

  const renderActiveView = () => {
    switch (activeTab) {
      case 'overview':
        return <OverviewView onNavigateTab={setActiveTab} />;
      case 'inbox':
        return <InboxView onOpenIntegrations={() => { setSalesAgentInitialTab('integrations'); setActiveTab('sales-agent'); }} />;
      case 'sales-agent':
        return <AiSalesAgentDashboard initialTab={salesAgentInitialTab} />;
      case 'requests':
        return <ProjectRequestsView />;
      case 'instagram':
        return <InstagramAccountsView />;
      case 'products':
        return <ProductsView />;
      case 'orders':
        return <OrdersView />;
      case 'customers':
        return <CustomersView />;
      case 'ai-config':
        return <AiConfigView />;
      case 'knowledge':
        return <KnowledgeBaseView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'visitor-analytics':
        return canViewVisitorAnalytics ? <VisitorAnalyticsView /> : <OverviewView onNavigateTab={setActiveTab} />;
      case 'project-management':
        return canManageProjects && PROJECT_MANAGEMENT_ENABLED ? <ProjectManagementHub /> : <OverviewView onNavigateTab={setActiveTab} />;
      case 'team':
        return <TeamView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <OverviewView onNavigateTab={setActiveTab} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#080C14] text-slate-100 flex flex-col font-sans">
      <header className="h-16 border-b border-slate-800 bg-[#0A101D]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between z-30 sticky top-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-blue-950/50"
          >
            {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>

          <button
            onClick={onBackToSite}
            className="flex items-center gap-2 text-xs font-semibold text-slate-300 hover:text-cyan-400 p-1.5 rounded-lg hover:bg-blue-950/40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">{t.platform.backToSite}</span>
          </button>

          <div className="h-5 w-px bg-slate-800 hidden sm:block" />

          <div className="flex items-center gap-2">
            <BrandLogo size="sm" showText={false} />
            <span className="text-sm font-bold text-white tracking-tight">ZiyoTech Platform</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-950/40 border border-blue-900/60 text-xs">
            <Shield className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-slate-400 text-[11px]">{t.platform.role}</span>
            <span className="font-semibold text-white capitalize">{role.replace('_', ' ')}</span>
          </div>

          <div className="flex items-center gap-1 bg-blue-950/40 border border-blue-900/60 rounded-full px-2 py-0.5 text-xs">
            <Globe className="w-3 h-3 text-slate-400" />
            {(['uz', 'ru', 'en'] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLanguage(l)}
                className={`px-1.5 py-0.5 rounded text-[11px] font-semibold uppercase ${
                  language === l ? 'text-cyan-400 font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
          <button type="button" disabled={loggingOut} onClick={async () => { setLogoutError(''); setLoggingOut(true); const succeeded = await onLogout(); setLoggingOut(false); if (!succeeded) setLogoutError(language === 'ru' ? 'Не удалось завершить сеанс. Повторите попытку.' : language === 'en' ? 'Sign out could not be confirmed. Please try again.' : 'Seansni yakunlab bo‘lmadi. Qayta urinib ko‘ring.'); }} className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-2.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-rose-800 hover:bg-rose-950/30 hover:text-rose-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400 disabled:opacity-50" aria-label={language === 'ru' ? 'Выйти из панели' : language === 'en' ? 'Sign out of administrator dashboard' : 'Admin panelidan chiqish'}>
            <LogOut className="h-4 w-4" /><span className="hidden sm:inline">{loggingOut ? '…' : language === 'ru' ? 'Выйти' : language === 'en' ? 'Sign out' : 'Chiqish'}</span>
          </button>
        </div>
      </header>

      {logoutError && <p role="alert" className="mx-4 mt-3 rounded-lg border border-rose-800/50 bg-rose-950/30 px-3 py-2 text-xs text-rose-200 sm:mx-6">{logoutError}</p>}

      <div className="flex-1 flex overflow-hidden">
        <aside className="hidden md:flex flex-col w-64 border-r border-slate-800 bg-[#09101D] p-4 space-y-1 shrink-0 overflow-y-auto">
          <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Navigation
          </div>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => { if (item.id === 'sales-agent') setSalesAgentInitialTab('overview'); setActiveTab(item.id); }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-gradient-to-r from-blue-600/25 to-cyan-600/25 text-cyan-300 border border-blue-500/40 shadow-md'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-blue-950/30'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                </div>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-6 mt-6 border-t border-slate-800 px-3">
            <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-900/60 text-[11px] text-slate-400 space-y-1">
              <div className="font-semibold text-slate-200">Production Dashboard</div>
              <div className="text-[10px] text-cyan-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                <span>Instagram Webhook Active</span>
              </div>
            </div>
          </div>
        </aside>

        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-40 md:hidden bg-black/80 backdrop-blur-sm flex">
            <div className="w-64 bg-[#09101D] h-full p-4 space-y-1 border-r border-slate-800">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-800">
                <span className="text-xs font-bold text-white uppercase tracking-wider">Platform Menu</span>
                <button onClick={() => setMobileSidebarOpen(false)} className="text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.id === 'sales-agent') setSalesAgentInitialTab('overview');
                      setActiveTab(item.id);
                      setMobileSidebarOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-xs font-semibold ${
                      isActive ? 'bg-blue-600/20 text-cyan-300 font-bold' : 'text-slate-300 hover:bg-blue-950/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <Suspense fallback={<div className="grid min-h-64 place-items-center" role="status" aria-live="polite" aria-busy="true"><span className="h-1 w-16 animate-pulse rounded-full bg-cyan-400" /><span className="sr-only">Loading workspace section</span></div>}>
            {renderActiveView()}
          </Suspense>
        </main>
      </div>
    </div>
  );
};
