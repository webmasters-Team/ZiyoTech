import React, { useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL } from '../../lib/api';
import { adminFetch, refreshAdminCsrfToken, setAdminCsrfToken } from '../../lib/adminAuth';
import {
  Activity,
  ArrowUpRight,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronRight,
  Loader2,
  MessageSquareText,
  Package,
  Pencil,
  PlugZap,
  Plus,
  Search,
  Send,
  Settings,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';

type TabKey = 'businesses' | 'overview' | 'conversations' | 'products' | 'leads' | 'ai-config' | 'integrations' | 'settings';

type BusinessItem = {
  id: string; name: string; type?: string; status?: 'active' | 'inactive'; language?: string; bot_enabled?: number | boolean;
  created_at?: string; logo_url?: string | null; products_count?: number; conversations_count?: number; leads_count?: number; orders_requests_count?: number;
};

type BusinessMetrics = {
  totalCustomerConversations: number;
  activeConversations: number;
  leadsCollected: number;
  ordersOrSalesRequests: number;
  aiHandled: number;
  humanHandoffs: number;
};

type ActivityItem = {
  id: string;
  customerName: string;
  channel: string;
  message: string;
  time: string;
  status: string;
};

type ProductItem = {
  id: string;
  business_id?: string;
  name: string;
  category: string;
  price: number;
  discounted_price?: number | null;
  currency: string;
  stock: number;
  description: string;
  specifications?: string;
  images?: ProductImage[];
  videos?: ProductVideo[];
};

type ProductImage = { productId: string; fileName: string; mimeType: string; isPrimary?: boolean; sizeBytes: number };
type ProductVideo = { productId: string; fileName: string; mimeType: 'video/mp4'; sizeBytes: number };

type LeadItem = {
  id: string;
  business_id?: string;
  customer_name?: string;
  phone?: string;
  channel?: string;
  status?: string;
  note?: string;
  interested_product?: string;
  conversation_id?: string;
  created_at?: string;
};

type ConversationItem = {
  id: string;
  customer_name: string;
  channel: string;
  status: string;
  last_message: string;
  customer_identifier?: string;
  created_at?: string;
  ai_enabled?: number;
  messages?: Array<{ id: string; role: string; text: string; created_at?: string }>;
};

type TelegramConnection = {
  configured?: boolean;
  state?: 'connected' | 'disconnected' | 'not_configured' | 'unable_to_verify';
  status?: 'not_configured' | 'connecting' | 'connected' | 'active' | 'inactive' | 'connection_failed' | 'disconnected' | 'unable_to_verify';
  runtimeStatus?: 'verified' | 'starting' | 'operational' | 'reconnecting' | 'failed';
  botName?: string | null;
  botUsername?: string | null;
  botId?: string | null;
  isActive?: boolean;
  lastVerifiedAt?: string | null;
  lastReceivedAt?: string | null;
  lastSentAt?: string | null;
  lastSuccessfulPollAt?: string | null;
  consecutivePollingFailures?: number;
  nextPollingRetryAt?: string | null;
  readiness?: {
    tokenValid: boolean; telegramApiAccessible: boolean; businessAssociated: boolean; botActive: boolean;
    messageProcessingReady: boolean; aiConfigurationReady: boolean; productCatalogCount: number; productCatalogAvailable: boolean;
  };
  reason?: string;
  businessId?: string;
};

type WeeklyDaySettings = { status: 'unspecified' | 'open' | 'closed'; opensAt: string; closesAt: string };
type BusinessProfileSettings = {
  logoUrl: string;
  productServicesDescription: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  contactWebsite: string;
  contactTelegramUsername: string;
  contactInstagramUsername: string;
  weeklySchedule: Record<'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday', WeeklyDaySettings>;
  timeZone: string;
  holidaySchedule: string;
  paymentMethods: string;
  deliveryConditions: string;
  returnRefundPolicy: string;
  additionalInformation: string;
};

const emptyBusinessProfile = (): BusinessProfileSettings => ({
  logoUrl: '', productServicesDescription: '', contactPhone: '', contactEmail: '', contactAddress: '', contactWebsite: '',
  contactTelegramUsername: '', contactInstagramUsername: '',
  weeklySchedule: {
    monday: { status: 'unspecified', opensAt: '', closesAt: '' }, tuesday: { status: 'unspecified', opensAt: '', closesAt: '' },
    wednesday: { status: 'unspecified', opensAt: '', closesAt: '' }, thursday: { status: 'unspecified', opensAt: '', closesAt: '' },
    friday: { status: 'unspecified', opensAt: '', closesAt: '' }, saturday: { status: 'unspecified', opensAt: '', closesAt: '' },
    sunday: { status: 'unspecified', opensAt: '', closesAt: '' },
  },
  timeZone: '', holidaySchedule: '', paymentMethods: '', deliveryConditions: '', returnRefundPolicy: '', additionalInformation: '',
});

type SettingsPayload = {
  businessName: string;
  businessCategory: string;
  assistantName: string;
  welcomeMessage: string;
  companyDescription: string;
  businessHours: string;
  supportedLanguages: string;
  salesInstructions: string;
  faq: string;
  humanHandoff: string;
  businessProfile: BusinessProfileSettings;
  businessProfileAvailable: boolean;
};

const emptySettings = (business?: BusinessItem): SettingsPayload => ({
  businessName: business?.name || '', businessCategory: business?.type || '',
  assistantName: 'ZiyoTech Sales Agent', welcomeMessage: 'Salom! Qanday yordam bera olaman?', companyDescription: '',
  businessHours: '', supportedLanguages: business?.language || 'uz,ru,en', salesInstructions: 'Be helpful, sales-focused, and professional.',
  faq: '', humanHandoff: 'Escalate complex cases to a human operator.', businessProfile: emptyBusinessProfile(), businessProfileAvailable: false,
});

type BusinessForm = {
  name: string;
  category: string;
  language: 'uz' | 'ru' | 'en';
  description: string;
  businessHours: string;
  supportedLanguages: string[];
  assistantName: string;
  welcomeMessage: string;
  salesInstructions: string;
  humanHandoff: string;
  botEnabled: boolean;
  status: 'active' | 'inactive';
  businessProfile: BusinessProfileSettings;
};

const emptyBusinessForm = (): BusinessForm => ({
  name: '', category: '', language: 'uz', description: '', businessHours: '', supportedLanguages: ['uz', 'ru', 'en'],
  assistantName: 'ZiyoTech Sales Agent', welcomeMessage: '', salesInstructions: '', humanHandoff: '', botEnabled: false, status: 'active', businessProfile: emptyBusinessProfile(),
});


const tabs: { key: TabKey; label: string; icon: React.ComponentType<any> }[] = [
  { key: 'businesses', label: 'Businesses', icon: Building2 },
  { key: 'overview', label: 'Overview', icon: Activity },
  { key: 'conversations', label: 'Conversations', icon: MessageSquareText },
  { key: 'products', label: 'Products', icon: Package },
  { key: 'leads', label: 'Leads', icon: Users },
  { key: 'ai-config', label: 'AI Configuration', icon: Bot },
  { key: 'integrations', label: 'Integrations', icon: PlugZap },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const getBusinessId = (): string => {
  if (typeof window === 'undefined') return '';

  try {
    const raw = localStorage.getItem('ziyo-sales-business');
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return parsed?.id || '';
  } catch {
    return '';
  }
};

const getAdminSession = () => {
  if (typeof window === 'undefined') return null;

  try {
    const savedUser = localStorage.getItem('ziotech-admin-user');
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      if (parsed && typeof parsed.email === 'string') return parsed;
    }

    const salesUser = localStorage.getItem('ziyo-sales-admin');
    if (salesUser) {
      const parsed = JSON.parse(salesUser);
      if (parsed && typeof parsed.email === 'string') return parsed;
    }

    return null;
  } catch {
    return null;
  }
};

const BusinessSummary: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="min-w-0 rounded-lg border border-slate-800 bg-slate-950/70 px-2.5 py-2">
    <div className="text-[10px] text-slate-500">{label}</div>
    <div className="mt-1 truncate text-xs font-semibold text-slate-200">{value}</div>
  </div>
);

function uploadProductMediaBinary<T>(url: string, file: File, onProgress: (percent: number) => void, primary = false) {
  return new Promise<T>(async (resolve, reject) => {
    const csrfToken = await refreshAdminCsrfToken();
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.withCredentials = true;
    request.timeout = 30000;
    const headers = {
      'Content-Type': file.type,
      ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      ...(primary ? { 'X-Product-Primary': 'true' } : {}),
    };
    for (const [key, value] of Object.entries(headers)) request.setRequestHeader(key, value);
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
    request.onerror = () => reject(new Error('The browser could not receive an upload response. Check the backend connection and browser CORS errors, then retry.'));
    request.ontimeout = () => reject(new Error('Product media upload timed out after 30 seconds. Check the connection and retry.'));
    request.onload = () => {
      let payload: any = {};
      try { payload = JSON.parse(request.responseText || '{}'); } catch { /* handled as a generic upload error below */ }
      if (request.status >= 200 && request.status < 300) resolve(payload as T);
      else reject(new Error(payload.error || (request.status === 413 ? 'The selected file exceeds the backend upload limit of 8 MB.' : 'Product media could not be uploaded.')));
    };
    request.send(file);
  });
}

const ProductVideoPreview: React.FC<{ businessId: string; productId: string; video: ProductVideo }> = ({ businessId, productId, video }) => {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let current = true; let objectUrl = '';
    void adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(productId)}/videos/${encodeURIComponent(video.fileName)}`)
      .then((response) => { if (!response.ok) throw new Error('Video unavailable'); return response.blob(); })
      .then((blob) => { objectUrl = URL.createObjectURL(blob); if (current) setUrl(objectUrl); else URL.revokeObjectURL(objectUrl); })
      .catch(() => { if (current) setUrl(''); });
    return () => { current = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [businessId, productId, video.fileName]);
  return url ? <video src={url} controls preload="metadata" className="max-h-40 w-full rounded-lg border border-slate-700 bg-black" aria-label="Product demo video" />
    : <div role="status" className="h-20 animate-pulse rounded-lg bg-slate-800 text-xs text-slate-500">Loading product video…</div>;
};

const ProductImagePreview: React.FC<{ businessId: string; productId: string; image: ProductImage; alt: string }> = ({ businessId, productId, image, alt }) => {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let current = true;
    let objectUrl = '';
    void adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(productId)}/images/${encodeURIComponent(image.fileName)}`)
      .then((response) => { if (!response.ok) throw new Error('Image unavailable'); return response.blob(); })
      .then((blob) => { objectUrl = URL.createObjectURL(blob); if (current) setUrl(objectUrl); else URL.revokeObjectURL(objectUrl); })
      .catch(() => { if (current) setUrl(''); });
    return () => { current = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [businessId, productId, image.fileName]);
  return url ? <img src={url} alt={alt} className="h-16 w-16 rounded-lg border border-slate-700 object-cover" />
    : <div aria-label="Product image preview loading" className="h-16 w-16 animate-pulse rounded-lg bg-slate-800" />;
};

const LocalProductImagePreview: React.FC<{ file: File }> = ({ file }) => {
  const [url, setUrl] = useState('');
  useEffect(() => { const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]);
  return url ? <img src={url} alt={`Preview of ${file.name}`} className="h-14 w-14 rounded-lg border border-slate-700 object-cover" /> : null;
};

const LocalProductVideoPreview: React.FC<{ file: File }> = ({ file }) => {
  const [url, setUrl] = useState('');
  useEffect(() => { const next = URL.createObjectURL(file); setUrl(next); return () => URL.revokeObjectURL(next); }, [file]);
  return url ? <video src={url} controls preload="metadata" className="h-16 w-24 rounded bg-black" aria-label={`Preview of ${file.name}`} /> : null;
};

export const AiSalesAgentDashboard: React.FC<{ initialTab?: TabKey }> = ({ initialTab = 'overview' }) => {
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [workspaceOpen, setWorkspaceOpen] = useState(initialTab !== 'businesses');
  const [businessId, setBusinessId] = useState<string>(getBusinessId());
  const [businesses, setBusinesses] = useState<BusinessItem[]>([]);
  const [selectedBusiness, setSelectedBusiness] = useState<BusinessItem | null>(null);
  const [businessSearch, setBusinessSearch] = useState('');
  const [businessFilter, setBusinessFilter] = useState<'all' | 'active' | 'inactive'>('active');
  const [businessFormOpen, setBusinessFormOpen] = useState(false);
  const [businessToDelete, setBusinessToDelete] = useState<BusinessItem | null>(null);
  const [businessDeleting, setBusinessDeleting] = useState(false);
  const [editingBusinessId, setEditingBusinessId] = useState('');
  const [businessForm, setBusinessForm] = useState<BusinessForm>(emptyBusinessForm());
  const [businessFormOriginal, setBusinessFormOriginal] = useState(JSON.stringify(emptyBusinessForm()));
  const [businessFormReady, setBusinessFormReady] = useState(false);
  const [profileSchemaAvailable, setProfileSchemaAvailable] = useState(false);
  const [loadedBusinessId, setLoadedBusinessId] = useState('');
  const [businessSaving, setBusinessSaving] = useState(false);
  const [metrics, setMetrics] = useState<BusinessMetrics>({
    totalCustomerConversations: 0,
    activeConversations: 0,
    leadsCollected: 0,
    ordersOrSalesRequests: 0,
    aiHandled: 0,
    humanHandoffs: 0,
  });
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const [trend, setTrend] = useState<Array<{ label: string; value: number }>>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [settings, setSettings] = useState<SettingsPayload>(() => emptySettings());
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [search, setSearch] = useState('');
  const [productAvailabilityFilter, setProductAvailabilityFilter] = useState<'all' | 'available' | 'out'>('all');
  const [productMetadataAvailable, setProductMetadataAvailable] = useState(false);
  const [productImagesConfigured, setProductImagesConfigured] = useState(false);
  const [productVideosConfigured, setProductVideosConfigured] = useState(false);
  const [editingProductId, setEditingProductId] = useState('');
  const [selectedProductImages, setSelectedProductImages] = useState<File[]>([]);
  const [primaryProductImageIndex, setPrimaryProductImageIndex] = useState(0);
  const [selectedProductVideos, setSelectedProductVideos] = useState<File[]>([]);
  const [productUploadProgress, setProductUploadProgress] = useState<{ completed: number; total: number; percent: number } | null>(null);
  const [productVideoUploadProgress, setProductVideoUploadProgress] = useState<{ completed: number; total: number; percent: number } | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    category: 'smartphone',
    price: '0',
    stock: '0',
    currency: 'UZS',
    description: '',
    discountedPrice: '',
    specifications: '',
  });
  const [savingProduct, setSavingProduct] = useState(false);
  const [notify, setNotify] = useState('');
  const [settingsSaving, setSettingsSaving] = useState(false);
  const settingsOriginal = useRef('');
  const [sessionUser, setSessionUser] = useState<any>(getAdminSession());
  const [telegramConnection, setTelegramConnection] = useState<TelegramConnection | null>(null);
  const [telegramModalOpen, setTelegramModalOpen] = useState(false);
  const [telegramToken, setTelegramToken] = useState('');
  const [telegramBusy, setTelegramBusy] = useState(false);
  const [telegramError, setTelegramError] = useState('');
  const [telegramNotice, setTelegramNotice] = useState('');
  const [telegramTestResult, setTelegramTestResult] = useState('');
  const refreshSequence = useRef(0);
  const explicitWorkspaceBusinessId = useRef('');
  const settingsDirty = loadedBusinessId === businessId && Boolean(settingsOriginal.current)
    && JSON.stringify(settings) !== settingsOriginal.current;

  useEffect(() => {
    if (!settingsDirty) return;
    const protectUnsavedSettings = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectUnsavedSettings);
    return () => window.removeEventListener('beforeunload', protectUnsavedSettings);
  }, [settingsDirty]);

  const patchBusinessProfile = <K extends keyof BusinessProfileSettings>(key: K, value: BusinessProfileSettings[K]) => {
    setSettings((current) => ({ ...current, businessProfile: { ...current.businessProfile, [key]: value } }));
  };

  const patchWeekday = (day: keyof BusinessProfileSettings['weeklySchedule'], value: Partial<WeeklyDaySettings>) => {
    setSettings((current) => ({
      ...current,
      businessProfile: {
        ...current.businessProfile,
        weeklySchedule: { ...current.businessProfile.weeklySchedule, [day]: { ...current.businessProfile.weeklySchedule[day], ...value } },
      },
    }));
  };

  const refreshBusinessData = async (preferredBusinessId = businessId) => {
    const requestSequence = ++refreshSequence.current;
    setError('');
    setLoading(true);

    try {
      const businessesResponse = await adminFetch(`${API_BASE_URL}/api/businesses`);
      if (!businessesResponse.ok) throw new Error('Unable to load authorized businesses.');
      const businessRows = await businessesResponse.json() as BusinessItem[];
      if (requestSequence !== refreshSequence.current) return;
      if (!Array.isArray(businessRows)) throw new Error('The business list returned an unexpected response.');
      setBusinesses(businessRows);
      const preferredBusiness = businessRows.find((item) => item.id === preferredBusinessId);
      const keepArchivedWorkspace = Boolean(preferredBusiness && explicitWorkspaceBusinessId.current === preferredBusiness.id);
      const activeBusiness = preferredBusiness && (preferredBusiness.status !== 'inactive' || keepArchivedWorkspace)
        ? preferredBusiness : businessRows.find((item) => item.status !== 'inactive') || businessRows[0] || null;
      if (preferredBusiness?.status === 'inactive' && !keepArchivedWorkspace) {
        setWorkspaceOpen(false);
        setActiveTab('businesses');
      }
      setSelectedBusiness(activeBusiness);
      if (!activeBusiness || activeBusiness.id !== businessId) {
        const nextId = activeBusiness?.id || '';
        setBusinessId(nextId);
        if (activeBusiness) localStorage.setItem('ziyo-sales-business', JSON.stringify({ id: activeBusiness.id, name: activeBusiness.name }));
        else localStorage.removeItem('ziyo-sales-business');
        if (!activeBusiness) {
          setLoadedBusinessId('');
          setMetrics({ totalCustomerConversations: 0, activeConversations: 0, leadsCollected: 0, ordersOrSalesRequests: 0, aiHandled: 0, humanHandoffs: 0 });
          setRecentActivity([]); setTrend([]); setProducts([]); setLeads([]); setConversations([]);
          setTelegramConnection(null);
        }
        return;
      }
      localStorage.setItem('ziyo-sales-business', JSON.stringify({ id: activeBusiness.id, name: activeBusiness.name }));
      setTelegramConnection({ status: 'connecting', reason: 'Checking the selected business connection.', businessId: activeBusiness.id });
      void adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(activeBusiness.id)}/integrations/telegram/status`)
        .then(async (response) => {
          if (requestSequence !== refreshSequence.current) return;
          if (response.status === 503) throw new Error('Telegram business connections require migration 012_business_telegram.');
          if (!response.ok) throw new Error('Telegram status could not be verified.');
          const result = await response.json() as TelegramConnection;
          if (requestSequence !== refreshSequence.current) return;
          setTelegramConnection({ ...result, businessId: activeBusiness.id });
        })
        .catch((statusError) => { if (requestSequence === refreshSequence.current) setTelegramConnection({ status: 'unable_to_verify', reason: statusError instanceof Error ? statusError.message : 'Telegram status could not be verified.', businessId: activeBusiness.id }); });

      const [overviewRes, productsRes, leadsRes, conversationsRes, settingsRes] = await Promise.all([
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/overview`),
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/products`),
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/leads`),
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/conversations`),
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/ai-settings`),
      ]);

      const [productFeatures, productImages, productVideos] = await Promise.all([
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/products/features`).then((response) => response.ok ? response.json() : null).catch(() => null),
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/product-images`).then((response) => response.ok ? response.json() : []).catch(() => [] as ProductImage[]),
        adminFetch(`${API_BASE_URL}/api/businesses/${activeBusiness.id}/product-videos`).then((response) => response.ok ? response.json() : []).catch(() => [] as ProductVideo[]),
      ]);

      if (!overviewRes.ok || !productsRes.ok || !leadsRes.ok || !conversationsRes.ok || !settingsRes.ok) {
        const errorBody = await overviewRes.text();
        throw new Error(errorBody || 'Unable to load dashboard data.');
      }

      const [overviewData, productsData, leadsData, conversationsData, settingsData] = await Promise.all([
        overviewRes.json(),
        productsRes.json(),
        leadsRes.json(),
        conversationsRes.json(),
        settingsRes.json(),
      ]);
      if (requestSequence !== refreshSequence.current) return;

      setMetrics(overviewData.metrics || {
        totalCustomerConversations: 0,
        activeConversations: 0,
        leadsCollected: 0,
        ordersOrSalesRequests: 0,
        aiHandled: 0,
        humanHandoffs: 0,
      });
      setRecentActivity(overviewData.recentActivity || []);
      setTrend(overviewData.trend || []);
      const imagesByProduct = new Map<string, ProductImage[]>();
      for (const image of Array.isArray(productImages) ? productImages as ProductImage[] : []) {
        const images = imagesByProduct.get(image.productId) || [];
        images.push(image); imagesByProduct.set(image.productId, images);
      }
      const videosByProduct = new Map<string, ProductVideo[]>();
      for (const video of Array.isArray(productVideos) ? productVideos as ProductVideo[] : []) {
        const videos = videosByProduct.get(video.productId) || [];
        videos.push(video); videosByProduct.set(video.productId, videos);
      }
      setProducts((productsData || []).map((product: ProductItem) => ({ ...product, images: imagesByProduct.get(product.id) || [], videos: videosByProduct.get(product.id) || [] })));
      setProductMetadataAvailable(productFeatures?.metadataAvailable === true);
      setProductImagesConfigured(productFeatures?.imageStorageConfigured === true);
      setProductVideosConfigured(productFeatures?.videoStorageConfigured === true);
      setLeads(leadsData || []);
      setConversations(conversationsData.conversations || []);
      const nextSettings: SettingsPayload = {
        businessName: settingsData.business?.name || activeBusiness.name || '',
        businessCategory: settingsData.business?.category || activeBusiness.type || '',
        assistantName: settingsData.settings?.assistant_name || 'ZiyoTech Sales Agent',
        welcomeMessage: settingsData.settings?.welcome_message || 'Salom! Qanday yordam bera olaman?',
        companyDescription: settingsData.settings?.company_description || '',
        businessHours: settingsData.settings?.business_hours || '',
        supportedLanguages: settingsData.settings?.supported_languages || 'uz,ru,en',
        salesInstructions: settingsData.settings?.sales_instructions || 'Be helpful, sales-focused, and professional.',
        faq: settingsData.settings?.faq || '',
        humanHandoff: settingsData.settings?.human_handoff || 'Escalate complex cases to a human operator.', businessProfile: settingsData.settings?.business_profile || emptyBusinessProfile(),
        businessProfileAvailable: settingsData.businessProfileAvailable === true,
      };
      settingsOriginal.current = JSON.stringify(nextSettings);
      setSettings(nextSettings);
      setLoadedBusinessId(activeBusiness.id);
    } catch (loadError) {
      if (requestSequence !== refreshSequence.current) return;
      setError(loadError instanceof Error ? loadError.message : 'Unable to load dashboard data.');
    } finally {
      if (requestSequence === refreshSequence.current) setLoading(false);
    }
  };

  useEffect(() => {
    const syncSessionFromStorage = () => {
      setSessionUser(getAdminSession());
      setBusinessId(getBusinessId());
    };

    window.addEventListener('storage', syncSessionFromStorage);
    syncSessionFromStorage();
    return () => window.removeEventListener('storage', syncSessionFromStorage);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void adminFetch(`${API_BASE_URL}/api/admin/session`).then(async (response) => {
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Administrator session is missing. Sign in again.');
      const payload = await response.json() as { authenticated?: boolean; csrfToken?: unknown; user?: { id?: unknown; name?: unknown; email?: unknown } };
      setAdminCsrfToken(payload.csrfToken);
      if (payload.authenticated !== true || typeof payload.user?.id !== 'string' || typeof payload.user.name !== 'string' || typeof payload.user.email !== 'string') throw new Error('Administrator session is missing. Sign in again.');
      if (cancelled) return;
      if (payload.user) {
        setSessionUser(payload.user);
      }
      await refreshBusinessData();
    }).catch((sessionError) => {
      if (cancelled) return;
      setLoading(false);
      setError(sessionError instanceof Error ? sessionError.message : 'Administrator session is missing. Sign in again.');
      window.dispatchEvent(new Event('ziyotech-admin-session-expired'));
    });
    return () => { cancelled = true; };
  }, [businessId]);

  useEffect(() => {
    if (!workspaceOpen || !businessId || !['conversations', 'integrations'].includes(activeTab)) return;
    let cancelled = false;
    let refreshing = false;
    const refreshTelegramActivity = async () => {
      if (refreshing || document.visibilityState === 'hidden') return;
      refreshing = true;
      try {
        const statusResponse = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/integrations/telegram/status`);
        if (statusResponse.ok) {
          const status = await statusResponse.json() as TelegramConnection;
          if (!cancelled) setTelegramConnection({ ...status, businessId });
        }
        if (activeTab === 'conversations') {
          const conversationsResponse = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/conversations`);
          if (!conversationsResponse.ok) return;
          const payload = await conversationsResponse.json() as { conversations?: ConversationItem[] };
          if (!cancelled && Array.isArray(payload.conversations)) setConversations(payload.conversations);
        }
      } catch {
        // Keep the last verified status and conversations visible during a brief network interruption.
      } finally {
        refreshing = false;
      }
    };
    const timer = window.setInterval(() => { void refreshTelegramActivity(); }, 12000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [activeTab, businessId, workspaceOpen]);

  useEffect(() => {
    if (!notify) return;
    const timer = window.setTimeout(() => setNotify(''), 2200);
    return () => window.clearTimeout(timer);
  }, [notify]);

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter((product) => {
      const matchesSearch = product.name.toLowerCase().includes(q) || product.category.toLowerCase().includes(q) || product.description.toLowerCase().includes(q) || (product.specifications || '').toLowerCase().includes(q);
      const matchesAvailability = productAvailabilityFilter === 'all' || (productAvailabilityFilter === 'available' ? Number(product.stock) > 0 : Number(product.stock) <= 0);
      return matchesSearch && matchesAvailability;
    });
  }, [products, search, productAvailabilityFilter]);

  const filteredBusinesses = useMemo(() => {
    const query = businessSearch.trim().toLowerCase();
    return businesses.filter((business) => {
      const matchesQuery = `${business.name} ${business.type || ''}`.toLowerCase().includes(query);
      const matchesStatus = businessFilter === 'all'
        || (businessFilter === 'active' ? business.status === 'active' : business.status !== 'active');
      return matchesQuery && matchesStatus;
    });
  }, [businesses, businessSearch, businessFilter]);

  useEffect(() => {
    if (!businessFormOpen || !editingBusinessId || editingBusinessId !== businessId || loadedBusinessId !== editingBusinessId || !selectedBusiness) return;
    const nextForm: BusinessForm = {
      name: selectedBusiness.name || '', category: selectedBusiness.type || '',
      language: (['uz', 'ru', 'en'].includes(selectedBusiness.language || '') ? selectedBusiness.language : 'uz') as BusinessForm['language'],
      description: settings.companyDescription, businessHours: settings.businessHours,
      supportedLanguages: settings.supportedLanguages.split(',').map((value) => value.trim()).filter((value) => ['uz', 'ru', 'en'].includes(value)),
      assistantName: settings.assistantName, welcomeMessage: settings.welcomeMessage,
      salesInstructions: settings.salesInstructions, humanHandoff: settings.humanHandoff,
      botEnabled: Boolean(selectedBusiness.bot_enabled),
      status: selectedBusiness.status === 'inactive' ? 'inactive' : 'active',
      businessProfile: settings.businessProfile || emptyBusinessProfile(),
    };
    setBusinessForm(nextForm);
    setBusinessFormOriginal(JSON.stringify(nextForm));
    setBusinessFormReady(true);
    setProfileSchemaAvailable(settings.businessProfileAvailable);
  }, [businessFormOpen, editingBusinessId, businessId, loadedBusinessId, selectedBusiness, settings]);

  const confirmLeavingSettings = () => activeTab !== 'settings' || !settingsDirty
    || window.confirm('Discard unsaved business settings?');

  const selectBusiness = (id: string) => {
    if (!confirmLeavingSettings()) return false;
    const business = businesses.find((item) => item.id === id);
    if (!business) return false;
    if (id !== businessId) {
      setLoading(true);
      setLoadedBusinessId('');
      setProducts([]); setLeads([]); setConversations([]); setRecentActivity([]); setTrend([]);
      setMetrics({ totalCustomerConversations: 0, activeConversations: 0, leadsCollected: 0, ordersOrSalesRequests: 0, aiHandled: 0, humanHandoffs: 0 });
      setSettings(emptySettings(business));
      settingsOriginal.current = '';
      setTelegramConnection(null);
    }
    setSelectedBusiness(business);
    localStorage.setItem('ziyo-sales-business', JSON.stringify({ id: business.id, name: business.name }));
    setBusinessId(business.id);
    if (workspaceOpen) explicitWorkspaceBusinessId.current = business.id;
    setError('');
    return true;
  };

  const beginBusinessRegistration = () => {
    setEditingBusinessId('');
    const nextForm = emptyBusinessForm();
    setBusinessForm(nextForm);
    setBusinessFormOriginal(JSON.stringify(nextForm));
    setBusinessFormReady(true);
    setProfileSchemaAvailable(false);
    setBusinessFormOpen(true);
    setActiveTab('businesses');
    setWorkspaceOpen(false);
    void adminFetch(`${API_BASE_URL}/api/businesses/profile-capabilities`).then(async (response) => {
      if (!response.ok) return;
      const capabilities = await response.json() as { extendedProfileAvailable?: boolean };
      setProfileSchemaAvailable(capabilities.extendedProfileAvailable === true);
    }).catch(() => setProfileSchemaAvailable(false));
  };

  const beginBusinessEdit = (business: BusinessItem) => {
    if (!selectBusiness(business.id)) return;
    setProfileSchemaAvailable(settings.businessProfileAvailable);
    setEditingBusinessId(business.id);
    setBusinessFormReady(false);
    setBusinessFormOpen(true);
    setActiveTab('businesses');
    setWorkspaceOpen(false);
  };

  const businessFormDirty = JSON.stringify(businessForm) !== businessFormOriginal;
  const closeBusinessForm = () => {
    if (businessSaving) return;
    if (businessFormDirty && !window.confirm('Discard unsaved business changes?')) return;
    setBusinessFormOpen(false);
    setEditingBusinessId('');
    setBusinessFormReady(false);
  };

  const openBusinessWorkspace = (business: BusinessItem) => {
    if (!selectBusiness(business.id)) return;
    explicitWorkspaceBusinessId.current = business.id;
    setWorkspaceOpen(true);
    setActiveTab('overview');
  };

  const backToBusinesses = () => {
    if (!confirmLeavingSettings()) return;
    explicitWorkspaceBusinessId.current = '';
    setWorkspaceOpen(false);
    setActiveTab('businesses');
  };

  const deleteSelectedBusiness = async () => {
    const business = businessToDelete;
    if (!business || businessDeleting) return;
    setBusinessDeleting(true);
    setError('');
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(business.id)}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.deleted !== true) throw new Error(`${payload.error || 'Business could not be deleted.'}${payload.code ? ` (${payload.code})` : ''}`);
      setBusinesses((current) => current.filter((item) => item.id !== business.id));
      if (business.id === businessId) {
        explicitWorkspaceBusinessId.current = '';
        setWorkspaceOpen(false);
        setActiveTab('businesses');
        setTelegramConnection(null);
        localStorage.removeItem('ziyo-sales-business');
        setBusinessId('');
      }
      setBusinessToDelete(null);
      setNotify(payload.mediaCleanup === 'pending'
        ? `${business.name} deleted. Product media cleanup is pending.`
        : `${business.name} permanently deleted.`);
      await refreshBusinessData(business.id === businessId ? '' : businessId);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Business could not be deleted.');
    } finally {
      setBusinessDeleting(false);
    }
  };

  useEffect(() => {
    if (!businessFormOpen || !businessFormDirty) return;
    const preventNavigation = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', preventNavigation);
    return () => window.removeEventListener('beforeunload', preventNavigation);
  }, [businessFormOpen, businessFormDirty]);

  const saveBusiness = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!businessForm.name.trim()) { setError('Business name is required.'); return; }
    setBusinessSaving(true); setError('');
    const payload = {
      name: businessForm.name.trim(), category: businessForm.category.trim() || 'general', language: businessForm.language,
      description: businessForm.description, businessHours: businessForm.businessHours,
      supportedLanguages: businessForm.supportedLanguages, assistantName: businessForm.assistantName,
      welcomeMessage: businessForm.welcomeMessage, salesInstructions: businessForm.salesInstructions,
      humanHandoff: businessForm.humanHandoff, botEnabled: businessForm.botEnabled, status: businessForm.status,
      ...(profileSchemaAvailable ? { businessProfile: businessForm.businessProfile } : {}),
    };
    try {
      const url = editingBusinessId ? `${API_BASE_URL}/api/businesses/${encodeURIComponent(editingBusinessId)}` : `${API_BASE_URL}/api/businesses`;
      const response = await adminFetch(url, { method: editingBusinessId ? 'PATCH' : 'POST', body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Business changes could not be saved.');
      const saved = result.business as BusinessItem;
      setBusinessFormOpen(false); setNotify(editingBusinessId ? 'Business changes saved.' : 'Business registered.');
      if (saved?.id) {
        localStorage.setItem('ziyo-sales-business', JSON.stringify({ id: saved.id, name: saved.name }));
        setBusinessId(saved.id); setSelectedBusiness(saved); setActiveTab('businesses'); setWorkspaceOpen(false);
        await refreshBusinessData(saved.id);
      }
      setEditingBusinessId('');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Business changes could not be saved.');
    } finally { setBusinessSaving(false); }
  };

  const resetProductForm = () => {
    setEditingProductId('');
    setProductForm({ name: '', category: 'smartphone', price: '0', stock: '0', currency: 'UZS', description: '', discountedPrice: '', specifications: '' });
    setSelectedProductImages([]);
    setPrimaryProductImageIndex(0);
    setSelectedProductVideos([]);
    setProductUploadProgress(null);
    setProductVideoUploadProgress(null);
  };

  const editProduct = (product: ProductItem) => {
    setEditingProductId(product.id);
    setProductForm({ name: product.name, category: product.category, price: String(product.price), stock: String(product.stock), currency: product.currency,
      description: product.description || '', discountedPrice: product.discounted_price == null ? '' : String(product.discounted_price), specifications: product.specifications || '' });
    setSelectedProductImages([]);
    setPrimaryProductImageIndex(0);
    setSelectedProductVideos([]);
    setError('');
  };

  const saveProduct = async () => {
    if (!productForm.name.trim()) { setError('Product name is required.'); return; }
    if (!Number.isSafeInteger(Number(productForm.price)) || Number(productForm.price) < 0 || !Number.isSafeInteger(Number(productForm.stock)) || Number(productForm.stock) < 0) {
      setError('Price and stock must be non-negative whole numbers.'); return;
    }
    if (selectedProductImages.length > 5 || selectedProductImages.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024)) {
      setError('Choose up to five JPEG, PNG, or WebP images. Each image must be 8 MB or smaller.'); return;
    }
    if (selectedProductVideos.length > 5 || selectedProductVideos.some((file) => file.type !== 'video/mp4' || file.size < 12 || file.size > 8 * 1024 * 1024)) {
      setError('Choose up to five MP4 videos. Each video must be 8 MB or smaller.'); return;
    }
    if (productMetadataAvailable && productForm.discountedPrice && Number(productForm.discountedPrice) > Number(productForm.price)) {
      setError('Discounted price cannot exceed the regular price.'); return;
    }
    setSavingProduct(true); setError('');
    try {
      const body = {
        name: productForm.name.trim(), category: productForm.category.trim() || 'general', price: Number(productForm.price),
        currency: productForm.currency.trim().toUpperCase(), stock: Number(productForm.stock), description: productForm.description.trim(),
        ...(productMetadataAvailable ? { discountedPrice: productForm.discountedPrice ? Number(productForm.discountedPrice) : null, specifications: productForm.specifications.trim() } : {}),
      };
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products${editingProductId ? `/${encodeURIComponent(editingProductId)}` : ''}`, {
        method: editingProductId ? 'PUT' : 'POST', body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Product could not be saved.');
      const saved = payload as ProductItem;
      if (!editingProductId) setEditingProductId(saved.id);
      if (selectedProductImages.length) {
        setProductUploadProgress({ completed: 0, total: selectedProductImages.length, percent: 0 });
        for (let index = 0; index < selectedProductImages.length; index += 1) {
          const file = selectedProductImages[index];
          await uploadProductMediaBinary<ProductImage>(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(saved.id)}/images`, file, (filePercent) => {
            setProductUploadProgress({ completed: index, total: selectedProductImages.length, percent: Math.floor(((index + filePercent / 100) / selectedProductImages.length) * 100) });
          }, index === primaryProductImageIndex);
          setProductUploadProgress({ completed: index + 1, total: selectedProductImages.length, percent: Math.round(((index + 1) / selectedProductImages.length) * 100) });
        }
      }
      if (selectedProductVideos.length) {
        setProductVideoUploadProgress({ completed: 0, total: selectedProductVideos.length, percent: 0 });
        for (let index = 0; index < selectedProductVideos.length; index += 1) {
          const file = selectedProductVideos[index];
          await uploadProductMediaBinary<ProductVideo>(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(saved.id)}/videos`, file, (filePercent) => {
            setProductVideoUploadProgress({ completed: index, total: selectedProductVideos.length, percent: Math.floor(((index + filePercent / 100) / selectedProductVideos.length) * 100) });
          });
          setProductVideoUploadProgress({ completed: index + 1, total: selectedProductVideos.length, percent: Math.round(((index + 1) / selectedProductVideos.length) * 100) });
        }
      }
      resetProductForm();
      setNotify(editingProductId ? 'Product changes saved.' : 'Product added successfully.');
      await refreshBusinessData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Product could not be saved.');
    } finally { setSavingProduct(false); }
  };

  const removeProduct = async (product: ProductItem) => {
    if (!window.confirm(`Delete “${product.name}” and its saved images?`)) return;
    setSavingProduct(true); setError('');
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Product could not be deleted.');
      if (editingProductId === product.id) resetProductForm();
      setNotify('Product deleted.'); await refreshBusinessData();
    } catch (removeError) { setError(removeError instanceof Error ? removeError.message : 'Product could not be deleted.'); }
    finally { setSavingProduct(false); }
  };

  const removeProductImage = async (product: ProductItem, image: ProductImage) => {
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(product.id)}/images/${encodeURIComponent(image.fileName)}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Image could not be removed.');
      setNotify('Product image removed.'); await refreshBusinessData();
    } catch (removeError) { setError(removeError instanceof Error ? removeError.message : 'Image could not be removed.'); }
  };

  const removeProductVideo = async (product: ProductItem, video: ProductVideo) => {
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(product.id)}/videos/${encodeURIComponent(video.fileName)}`, { method: 'DELETE' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'Video could not be removed.');
      setNotify('Product video removed.'); await refreshBusinessData();
    } catch (removeError) { setError(removeError instanceof Error ? removeError.message : 'Video could not be removed.'); }
  };

  const updateLeadStatus = async (leadId: string, status: string) => {
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${businessId}/leads/${leadId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });

      if (!response.ok) throw new Error('Unable to update lead status.');
      setNotify('Lead status updated');
      await refreshBusinessData();
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Unable to update lead status.');
    }
  };

  const updateConversationStatus = async (conversationId: string, status: string) => {
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${businessId}/conversations/${conversationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });

      if (!response.ok) throw new Error('Unable to update conversation.');
      setNotify('Conversation updated');
      await refreshBusinessData();
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Unable to update conversation.');
    }
  };

  const saveSettings = async () => {
    setSettingsSaving(true);
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${businessId}/ai-settings`, {
        method: 'PUT',
        body: JSON.stringify({
          businessName: settings.businessName,
          businessCategory: settings.businessCategory,
          assistantName: settings.assistantName,
          welcomeMessage: settings.welcomeMessage,
          companyDescription: settings.companyDescription,
          supportedLanguages: settings.supportedLanguages,
          salesInstructions: settings.salesInstructions,
          faq: settings.faq,
          humanHandoff: settings.humanHandoff,
          ...(settings.businessProfileAvailable ? { businessProfile: settings.businessProfile } : {}),
        }),
      });

      if (!response.ok) {
        const failure = await response.json().catch(() => ({}));
        throw new Error(failure.error || 'Unable to save business settings.');
      }
      setNotify('Business settings saved');
      await refreshBusinessData();
    } catch (settingsError) {
      setError(settingsError instanceof Error ? settingsError.message : 'Unable to save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const renderOverview = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {[
          { label: 'Total customer conversations', value: metrics.totalCustomerConversations, icon: MessageSquareText },
          { label: 'Active conversations', value: metrics.activeConversations, icon: Activity },
          { label: 'Leads collected', value: metrics.leadsCollected, icon: Users },
          { label: 'Orders / sales requests', value: metrics.ordersOrSalesRequests, icon: Briefcase },
          { label: 'AI-handled conversations', value: metrics.aiHandled, icon: Bot },
          { label: 'Human handoffs', value: metrics.humanHandoffs, icon: UserRound },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-[0.18em] text-slate-400">{stat.label}</span>
              <stat.icon className="h-4 w-4 text-cyan-400" />
            </div>
            <div className="mt-4 text-3xl font-black text-white">{stat.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1.3fr_0.7fr] gap-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-white">Conversation trends</h3>
            <ArrowUpRight className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="flex h-44 items-end gap-3">
            {trend.length > 0 ? trend.map((point) => (
              <div key={point.label} className="flex-1 flex flex-col items-center gap-2">
                <div title={`${point.label}: ${point.value} conversations`} className="w-full rounded-t-xl bg-gradient-to-t from-cyan-500 to-blue-400" style={{ height: point.value === 0 ? '0%' : `${Math.max(4, (point.value / Math.max(...trend.map((t) => t.value), 1)) * 100)}%` }} />
                <span className="text-[10px] uppercase tracking-[0.12em] text-slate-400">{point.label} · {point.value}</span>
              </div>
            )) : (
              <div className="text-sm text-slate-400">No conversation trend data yet.</div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <h3 className="text-base font-bold text-white">Recent customer activity</h3>
          <div className="mt-4 space-y-3">
            {recentActivity.length > 0 ? recentActivity.map((entry) => (
              <div key={entry.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-white">{entry.customerName}</span>
                  <span className="text-[10px] uppercase tracking-[0.12em] text-cyan-400">{entry.channel}</span>
                </div>
                <p className="mt-2 text-xs text-slate-300">{entry.message}</p>
                <div className="mt-2 text-[10px] text-slate-500">{entry.time}</div>
              </div>
            )) : (
              <div className="text-sm text-slate-400">No recent customer activity yet.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const renderConversations = () => (
    <div className="space-y-4">
      {conversations.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-8 text-center text-slate-400">No conversations yet for this business.</div>
      ) : conversations.map((conversation) => (
        <div key={conversation.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold text-white">{conversation.customer_name || 'Unknown customer'}</span>
                <span className="rounded-full border border-cyan-800 bg-cyan-900/40 px-2 py-0.5 text-[10px] uppercase tracking-[0.14em] text-cyan-300">{conversation.channel}</span>
              </div>
              <div className="mt-1 text-xs text-slate-400">{conversation.customer_identifier || 'No customer identifier provided'}</div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-slate-700 bg-slate-950 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-slate-300">{conversation.status}</span>
              <button onClick={() => updateConversationStatus(conversation.id, conversation.status === 'human_takeover' ? 'active' : 'human_takeover')} className="rounded-full border border-amber-700 bg-amber-950/40 px-3 py-1.5 text-[10px] font-bold text-amber-200">Human takeover</button>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {(conversation.messages || []).map((message) => (
              <div key={message.id} className={`rounded-xl border p-3 ${message.role === 'human' ? 'border-indigo-800 bg-indigo-950/30' : 'border-slate-800 bg-slate-950/60'}`}>
                <div className="text-[10px] uppercase tracking-[0.14em] text-slate-400">{message.role}</div>
                <div className="mt-1 text-sm text-slate-200">{message.text}</div>
              </div>
            )) || <div className="text-sm text-slate-400">No message history available.</div>}
          </div>
        </div>
      ))}
    </div>
  );

  const renderProducts = () => {
    const fieldClass = 'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-cyan-600';
    const addImages = (files: File[]) => {
      if (files.length > 5 || files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size < 1 || file.size > 8 * 1024 * 1024)) {
        setError('Choose up to five JPEG, PNG, or WebP images. Each must be 8 MB or smaller.'); return;
      }
      setSelectedProductImages(files); setPrimaryProductImageIndex(0); setError('');
    };
    const addVideos = (files: File[]) => {
      if (files.length > 5 || files.some((file) => file.type !== 'video/mp4' || file.size < 12 || file.size > 8 * 1024 * 1024)) {
        setError('Choose up to five MP4 videos. Each must be 8 MB or smaller.'); return;
      }
      setSelectedProductVideos(files); setError('');
    };
    return <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4" aria-labelledby="catalog-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div><h3 id="catalog-heading" className="text-base font-bold text-white">Product catalog</h3><p className="mt-1 text-xs text-slate-500">Saved business products, prices, stock and photos.</p></div>
            <span className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300">{products.length} products</span>
          </div>
          <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_10rem]">
            <label className="sr-only" htmlFor="product-search">Search products</label>
            <input id="product-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, category or description" className={fieldClass}/>
            <label className="sr-only" htmlFor="product-availability">Filter by availability</label>
            <select id="product-availability" value={productAvailabilityFilter} onChange={(event) => setProductAvailabilityFilter(event.target.value as typeof productAvailabilityFilter)} className={fieldClass}>
              <option value="all">All availability</option><option value="available">In stock</option><option value="out">Out of stock</option>
            </select>
          </div>
          {filteredProducts.length ? <div className="space-y-3">{filteredProducts.map((product) => <article key={product.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="flex items-start gap-3">
              {product.images?.[0] ? <ProductImagePreview businessId={businessId} productId={product.id} image={product.images[0]} alt={`${product.name} product photo`}/> : <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-slate-700 text-slate-600"><Package className="h-5 w-5"/></div>}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0"><h4 className="break-words font-semibold text-white">{product.name}</h4><div className="mt-1 text-xs text-slate-400">{product.category}</div></div>
                  <div className="text-right"><div className="font-bold text-cyan-300">{product.discounted_price != null ? <><span className="mr-1 text-xs text-slate-500 line-through">{Number(product.price).toLocaleString()} {product.currency}</span>{Number(product.discounted_price).toLocaleString()} {product.currency}</> : `${Number(product.price).toLocaleString()} ${product.currency}`}</div><div className={`mt-1 text-[10px] font-semibold ${Number(product.stock) > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>{Number(product.stock) > 0 ? `In stock · ${product.stock}` : 'Out of stock'}</div></div>
                </div>
                {product.description && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-300">{product.description}</p>}
                {product.specifications && <p className="mt-1 whitespace-pre-wrap text-[11px] text-slate-400">{product.specifications}</p>}
                {(product.images || []).some((image) => image.isPrimary) && <span className="mt-2 inline-flex rounded-full border border-cyan-900/70 px-2 py-0.5 text-[10px] text-cyan-200">Primary photo</span>}
                {(product.images || []).length > 1 && <div className="mt-2 flex flex-wrap gap-2">{product.images!.slice(1).map((image) => <div key={image.fileName} className="relative"><ProductImagePreview businessId={businessId} productId={product.id} image={image} alt={`${product.name} product photo`}/><button type="button" aria-label={`Remove image for ${product.name}`} onClick={() => void removeProductImage(product, image)} className="absolute -right-1 -top-1 rounded-full bg-slate-950 p-1 text-slate-300 hover:text-red-300"><X className="h-3 w-3"/></button></div>)}</div>}
                {(product.videos || []).length > 0 && <div className="mt-3 grid gap-2 sm:grid-cols-2">{product.videos!.map((video) => <div key={video.fileName} className="relative rounded-lg border border-slate-800 p-2"><ProductVideoPreview businessId={businessId} productId={product.id} video={video}/><button type="button" onClick={() => void removeProductVideo(product, video)} aria-label={`Remove video for ${product.name}`} className="mt-1 rounded-md border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:border-red-800 hover:text-red-300">Remove video</button></div>)}</div>}
                <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-800 pt-2">
                  {product.images?.[0] && <button type="button" onClick={() => void removeProductImage(product, product.images![0])} className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-red-800 hover:text-red-300">Remove first photo</button>}
                  <button type="button" onClick={() => editProduct(product)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-200 hover:border-cyan-700"><Pencil className="h-3 w-3"/>Edit</button>
                  <button type="button" onClick={() => void removeProduct(product)} disabled={savingProduct} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:border-red-800 hover:text-red-300 disabled:opacity-50"><Trash2 className="h-3 w-3"/>Delete</button>
                </div>
              </div>
            </div>
          </article>)}</div> : <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">{products.length ? 'No products match these search and availability filters.' : 'No products have been saved for this business yet.'}</div>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4" aria-labelledby="product-form-heading">
          <div className="mb-4 flex items-start justify-between gap-2"><div><h3 id="product-form-heading" className="text-base font-bold text-white">{editingProductId ? 'Edit product' : 'Add product'}</h3><p className="mt-1 text-xs text-slate-500">Changes are available to the assistant on the next customer message.</p></div>{editingProductId && <button type="button" onClick={resetProductForm} className="rounded-lg p-1 text-slate-400 hover:text-white" aria-label="Cancel product editing"><X className="h-4 w-4"/></button>}</div>
          <form onSubmit={(event) => { event.preventDefault(); void saveProduct(); }} className="space-y-3">
            <label className="block text-xs font-medium text-slate-300">Product name<input required maxLength={160} value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} placeholder="Product name" className={`${fieldClass} mt-1`}/></label>
            <label className="block text-xs font-medium text-slate-300">Category<input maxLength={120} value={productForm.category} onChange={(event) => setProductForm({ ...productForm, category: event.target.value })} placeholder="Category" className={`${fieldClass} mt-1`}/></label>
            <div className="grid grid-cols-2 gap-2"><label className="block text-xs font-medium text-slate-300">Regular price<input required type="number" min="0" step="1" value={productForm.price} onChange={(event) => setProductForm({ ...productForm, price: event.target.value })} className={`${fieldClass} mt-1`}/></label><label className="block text-xs font-medium text-slate-300">Currency<input required maxLength={8} value={productForm.currency} onChange={(event) => setProductForm({ ...productForm, currency: event.target.value })} className={`${fieldClass} mt-1`}/></label></div>
            <label className="block text-xs font-medium text-slate-300">Stock quantity<input required type="number" min="0" step="1" value={productForm.stock} onChange={(event) => setProductForm({ ...productForm, stock: event.target.value })} className={`${fieldClass} mt-1`}/><span className="mt-1 block text-[10px] text-slate-500">Availability is calculated from stock: greater than zero means in stock.</span></label>
            {productMetadataAvailable ? <><label className="block text-xs font-medium text-slate-300">Discounted price (optional)<input type="number" min="0" max={productForm.price} step="1" value={productForm.discountedPrice} onChange={(event) => setProductForm({ ...productForm, discountedPrice: event.target.value })} className={`${fieldClass} mt-1`}/></label><label className="block text-xs font-medium text-slate-300">Specifications<textarea maxLength={4000} rows={2} value={productForm.specifications} onChange={(event) => setProductForm({ ...productForm, specifications: event.target.value })} className={`${fieldClass} mt-1`}/></label></> : <p role="status" className="rounded-lg border border-amber-900/70 bg-amber-950/30 p-2 text-[11px] text-amber-100">Discounted price and separate specifications need the pending additive database change. Regular price, description and stock work with the current schema.</p>}
            <label className="block text-xs font-medium text-slate-300">Product description<textarea maxLength={4000} rows={3} value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} placeholder="Accurate product details for the assistant and customers" className={`${fieldClass} mt-1`}/></label>
            {(productImagesConfigured || productVideosConfigured) ? <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3" aria-labelledby="product-media-heading"><div><h4 id="product-media-heading" className="text-xs font-semibold text-white">Product media</h4><p className="mt-1 text-[10px] text-slate-500">Private business storage · each file up to 8 MB. Telegram sends media when a customer asks for it.</p></div>
              {productImagesConfigured && <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addImages(Array.from(event.dataTransfer.files || [])); }} className="rounded-lg border border-dashed border-slate-700 p-2.5"><label className="block text-xs font-medium text-slate-300">Product images <span className="font-normal text-slate-500">· JPEG, PNG, WebP · up to five per save</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { addImages(Array.from(event.target.files || [])); event.target.value = ''; }} className="mt-1.5 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"/></label><p className="mt-1 text-[10px] text-slate-500">Drop image files here or choose from your computer. Select the primary image below.</p></div>}
              {selectedProductImages.length > 0 && <div className="grid gap-2 sm:grid-cols-2">{selectedProductImages.map((file, index) => <label key={`${file.name}-${file.lastModified}`} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-1.5"><LocalProductImagePreview file={file}/><span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{file.name}</span><input type="radio" name="primary-product-image" checked={primaryProductImageIndex === index} onChange={() => setPrimaryProductImageIndex(index)} aria-label={`Set ${file.name} as primary image`} title="Primary image"/></label>)}</div>}
              {productVideosConfigured && <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); addVideos(Array.from(event.dataTransfer.files || [])); }} className="rounded-lg border border-dashed border-slate-700 p-2.5"><label className="block text-xs font-medium text-slate-300">Product demo videos <span className="font-normal text-slate-500">· MP4 · up to five per save</span><input type="file" accept="video/mp4,.mp4" multiple onChange={(event) => { addVideos(Array.from(event.target.files || [])); event.target.value = ''; }} className="mt-1.5 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white"/></label><p className="mt-1 text-[10px] text-slate-500">Drop MP4 files here or choose from your computer. Videos are previewed after save.</p></div>}
              {selectedProductVideos.length > 0 && <div className="space-y-2">{selectedProductVideos.map((file) => <div key={`${file.name}-${file.lastModified}`} className="flex items-center gap-2 rounded-lg border border-slate-800 p-2"><LocalProductVideoPreview file={file}/><span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{file.name}</span></div>)}</div>}
            </section> : <p role="status" className="rounded-lg border border-slate-800 p-2 text-[11px] text-slate-400">Private product media storage is not configured in this backend.</p>}
            {productUploadProgress && <div role="status" className="rounded-lg border border-cyan-900/60 bg-cyan-950/20 p-2 text-[11px] text-cyan-100">Uploading photos · {productUploadProgress.completed}/{productUploadProgress.total}<progress className="mt-2 block h-2 w-full accent-cyan-400" max="100" value={productUploadProgress.percent}/></div>}
            {productVideoUploadProgress && <div role="status" className="rounded-lg border border-cyan-900/60 bg-cyan-950/20 p-2 text-[11px] text-cyan-100">Uploading videos · {productVideoUploadProgress.completed}/{productVideoUploadProgress.total}<progress className="mt-2 block h-2 w-full accent-cyan-400" max="100" value={productVideoUploadProgress.percent}/></div>}
            {error && activeTab === 'products' && <p role="alert" className="rounded-lg border border-red-900 bg-red-950/40 p-2 text-xs text-red-200">{error}</p>}
            <div className="flex gap-2"><button type="submit" disabled={savingProduct || loading} className="flex flex-1 items-center justify-center rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50">{savingProduct ? <Loader2 className="mr-2 h-4 w-4 animate-spin"/> : null}{editingProductId ? 'Save product changes' : 'Save product'}</button>{editingProductId && <button type="button" onClick={resetProductForm} disabled={savingProduct} className="rounded-xl border border-slate-700 px-3 text-xs text-slate-300">Cancel</button>}</div>
          </form>
        </section>
      </div>
    </div>;
  };

  const renderLeads = () => (
    <div className="space-y-4">
      {leads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 p-8 text-center text-slate-400">No leads captured for this business yet.</div>
      ) : leads.map((lead) => (
        <div key={lead.id} className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
            <div>
              <div className="text-lg font-bold text-white">{lead.customer_name || 'Unknown customer'}</div>
              <div className="mt-1 text-xs text-slate-400">{lead.phone || 'No phone shared'} · {lead.channel || 'Unknown channel'}</div>
            </div>
            <div className="flex items-center gap-2">
              <select value={lead.status || 'new'} onChange={(event) => updateLeadStatus(lead.id, event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="converted">Converted</option>
              </select>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Interested product</div><div className="mt-2 font-medium text-white">{lead.interested_product || 'Not specified'}</div></div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Source</div><div className="mt-2 font-medium text-white">{lead.channel || 'Unknown'}</div></div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><div className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Created</div><div className="mt-2 font-medium text-white">{lead.created_at ? new Date(lead.created_at).toLocaleString() : 'Unknown'}</div></div>
          </div>
          {lead.note ? <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-sm text-slate-300">{lead.note}</div> : null}
        </div>
      ))}
    </div>
  );

  const renderAiConfig = () => (
    <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="mb-2 block text-[11px] uppercase tracking-[0.18em] text-slate-400">Assistant name</label>
          <input value={settings.assistantName} onChange={(event) => setSettings({ ...settings, assistantName: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
        </div>
        <div>
          <label className="mb-2 block text-[11px] uppercase tracking-[0.18em] text-slate-400">Supported languages</label>
          <input value={settings.supportedLanguages} onChange={(event) => setSettings({ ...settings, supportedLanguages: event.target.value })} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
        </div>
      </div>

      <div>
        <label className="mb-2 block text-[11px] uppercase tracking-[0.18em] text-slate-400">Welcome message</label>
        <textarea value={settings.welcomeMessage} onChange={(event) => setSettings({ ...settings, welcomeMessage: event.target.value })} rows={3} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
      </div>

      <div>
        <label className="mb-2 block text-[11px] uppercase tracking-[0.18em] text-slate-400">Sales instructions</label>
        <textarea value={settings.salesInstructions} onChange={(event) => setSettings({ ...settings, salesInstructions: event.target.value })} rows={4} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
      </div>

      <div>
        <label className="mb-2 block text-[11px] uppercase tracking-[0.18em] text-slate-400">FAQ / knowledge snippets</label>
        <textarea value={settings.faq} onChange={(event) => setSettings({ ...settings, faq: event.target.value })} rows={4} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
      </div>

      <div>
        <label className="mb-2 block text-[11px] uppercase tracking-[0.18em] text-slate-400">Human handoff preferences</label>
        <textarea value={settings.humanHandoff} onChange={(event) => setSettings({ ...settings, humanHandoff: event.target.value })} rows={3} className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
      </div>

      <div className="flex justify-end">
        <button onClick={saveSettings} disabled={settingsSaving} className="rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2.5 text-sm font-bold text-slate-950">{settingsSaving ? <Loader2 className="mr-2 inline h-4 w-4 animate-spin" /> : null}Save settings</button>
      </div>
    </div>
  );

  const openTelegramConnect = () => {
    setTelegramToken(''); setTelegramError(''); setTelegramNotice(''); setTelegramTestResult('');
    setTelegramModalOpen(true);
  };

  const closeTelegramConnect = () => {
    if (telegramBusy) return;
    if (telegramToken && !window.confirm('Close and clear the unsaved bot token?')) return;
    setTelegramToken(''); setTelegramModalOpen(false); setTelegramError('');
  };

  const connectTelegram = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!businessId || !telegramToken.trim()) return;
    setTelegramBusy(true); setTelegramError(''); setTelegramNotice(''); setTelegramTestResult('');
    setTelegramConnection((current) => ({ ...current, status: 'connecting', reason: 'Verifying the bot token with Telegram…', businessId }));
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/integrations/telegram/connect`, { method: 'POST', body: JSON.stringify({ token: telegramToken.trim() }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Telegram bot could not be connected.');
      setTelegramConnection({ ...result.integration, businessId });
      setTelegramToken(''); setTelegramModalOpen(false); setTelegramNotice('Telegram bot verified and connected. Activate it to begin receiving messages.');
      await refreshBusinessData(businessId);
    } catch (error) {
      setTelegramToken('');
      setTelegramError(error instanceof Error ? error.message : 'Telegram bot could not be connected.');
      setTelegramConnection({ status: 'connection_failed', reason: error instanceof Error ? error.message : 'Telegram bot could not be connected.', businessId });
    } finally { setTelegramBusy(false); }
  };

  const runTelegramAction = async (action: 'test' | 'activate' | 'deactivate' | 'disconnect') => {
    if (!businessId) return;
    if (action === 'disconnect' && !window.confirm('Disconnect this Telegram bot from the selected business?')) return;
    setTelegramBusy(true); setTelegramError(''); setTelegramNotice(''); setTelegramTestResult('');
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(businessId)}/integrations/telegram${action === 'disconnect' ? '' : `/${action}`}`, {
        method: action === 'disconnect' ? 'DELETE' : 'POST', body: action === 'disconnect' ? undefined : JSON.stringify({}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Telegram ${action} failed.`);
      if (action === 'test') setTelegramTestResult(result.result?.ok ? 'Telegram API verified the saved token and bot identity.' : result.result?.reason || 'Telegram token verification failed.');
      else setTelegramNotice(action === 'activate' ? 'Telegram bot activated.' : action === 'deactivate' ? 'Telegram bot deactivated.' : 'Telegram bot disconnected.');
      await refreshBusinessData(businessId);
    } catch (error) {
      setTelegramError(error instanceof Error ? error.message : `Telegram ${action} failed.`);
    } finally { setTelegramBusy(false); }
  };

  const renderIntegrations = () => (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
        {(() => {
          const connection = telegramConnection?.businessId === businessId ? telegramConnection : null;
          const status = connection?.runtimeStatus || connection?.status || 'connecting';
          const statusLabel = status === 'not_configured' ? 'Not Configured' : status === 'connecting' ? 'Connecting' : status === 'verified' || status === 'connected' ? 'Verified' : status === 'starting' ? 'Starting' : status === 'operational' ? 'Operational' : status === 'reconnecting' ? 'Reconnecting' : status === 'failed' || status === 'connection_failed' ? 'Failed' : status === 'active' ? 'Active' : status === 'inactive' ? 'Inactive' : status === 'disconnected' ? 'Disconnected' : 'Unable to Verify';
          const badgeClass = status === 'operational' || status === 'active' ? 'border-emerald-800 bg-emerald-950/50 text-emerald-300' : status === 'verified' || status === 'connected' ? 'border-cyan-800 bg-cyan-950/50 text-cyan-200' : status === 'failed' || status === 'connection_failed' || status === 'disconnected' ? 'border-red-800 bg-red-950/50 text-red-300' : status === 'reconnecting' ? 'border-amber-800 bg-amber-950/50 text-amber-200' : 'border-slate-700 bg-slate-800 text-slate-300';
          return <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-sky-950 text-xl text-sky-300"><Send className="h-5 w-5"/></div><div><h3 className="text-base font-bold text-white">Telegram Bot</h3><p className="mt-0.5 text-xs text-slate-400">Independent connection for {selectedBusiness?.name || 'this business'}</p></div></div>
              <span className={`rounded-full border px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide ${badgeClass}`}>{statusLabel}</span>
            </div>
            {connection?.configured && <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              <BusinessSummary label="Bot name" value={connection.botName || 'Unavailable'}/>
              <BusinessSummary label="Username" value={connection.botUsername ? `@${connection.botUsername}` : 'Unavailable'}/>
              <BusinessSummary label="Bot ID" value={connection.botId || 'Unavailable'}/>
              <BusinessSummary label="AI agent" value={selectedBusiness?.bot_enabled ? 'Enabled' : 'Disabled'}/>
              <BusinessSummary label="Last verified" value={connection.lastVerifiedAt ? new Date(connection.lastVerifiedAt).toLocaleString() : 'Not recorded'}/>
              <BusinessSummary label="Last successful poll" value={connection.lastSuccessfulPollAt ? new Date(connection.lastSuccessfulPollAt).toLocaleString() : 'No successful poll yet'}/>
              <BusinessSummary label="Last received" value={connection.lastReceivedAt ? new Date(connection.lastReceivedAt).toLocaleString() : 'No messages yet'}/>
              <BusinessSummary label="Last sent" value={connection.lastSentAt ? new Date(connection.lastSentAt).toLocaleString() : 'No replies yet'}/>
              <BusinessSummary label="Token" value="••••••••••••••••"/>
            </div>}
            {connection?.reason && <p role="status" className={`mt-3 rounded-xl border px-3 py-2 text-xs ${status === 'failed' || status === 'connection_failed' || status === 'disconnected' ? 'border-red-900 bg-red-950/30 text-red-200' : status === 'reconnecting' ? 'border-amber-900 bg-amber-950/30 text-amber-100' : 'border-slate-800 bg-slate-950/50 text-slate-400'}`}>{connection.reason}</p>}
            {telegramError && <p role="alert" className="mt-3 rounded-xl border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-200">{telegramError}</p>}
            {telegramNotice && <p role="status" className="mt-3 rounded-xl border border-emerald-900 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">{telegramNotice}</p>}
            {telegramTestResult && <p role="status" className="mt-3 rounded-xl border border-cyan-900 bg-cyan-950/30 px-3 py-2 text-xs text-cyan-100">{telegramTestResult}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              {!connection?.configured ? <button onClick={openTelegramConnect} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400">Connect Telegram Bot</button> : <>
                <button onClick={openTelegramConnect} disabled={telegramBusy} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">Update Bot Token</button>
                <button onClick={() => void runTelegramAction('test')} disabled={telegramBusy} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">{telegramBusy ? 'Checking…' : 'Test Connection'}</button>
                {connection.isActive ? <button onClick={() => void runTelegramAction('deactivate')} disabled={telegramBusy} className="rounded-lg border border-amber-900 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-950/50 disabled:opacity-50">Deactivate Bot</button> : <button onClick={() => void runTelegramAction('activate')} disabled={telegramBusy || !selectedBusiness || selectedBusiness.status !== 'active'} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50">Activate Bot</button>}
                <button onClick={() => void runTelegramAction('disconnect')} disabled={telegramBusy} className="rounded-lg border border-red-900 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-950/50 disabled:opacity-50">Disconnect Bot</button>
                {connection.botUsername && <a href={`https://t.me/${encodeURIComponent(connection.botUsername)}`} target="_blank" rel="noreferrer" className="rounded-lg border border-sky-900 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-950/50">Open Bot in Telegram</a>}
              </>}
            </div>
          </>;
        })()}
      </section>
      {telegramConnection?.businessId === businessId && telegramConnection.readiness && <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <h4 className="text-sm font-semibold text-white">Connection readiness</h4><p className="mt-1 text-xs text-slate-500">Live checks for this business. No test messages are sent.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{[
          ['Bot token', telegramConnection.readiness.tokenValid], ['Telegram API', telegramConnection.readiness.telegramApiAccessible], ['Business association', telegramConnection.readiness.businessAssociated],
          ['Bot activation', telegramConnection.readiness.botActive], ['Message processing', telegramConnection.readiness.messageProcessingReady], ['AI configuration', telegramConnection.readiness.aiConfigurationReady],
          ['Product catalog', `${telegramConnection.readiness.productCatalogCount} products`],
        ].map(([label, value]) => <div key={String(label)} className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"><span className="text-slate-400">{String(label)}</span><span className={value === true ? 'text-emerald-300' : value === false ? 'text-amber-300' : 'text-slate-200'}>{typeof value === 'boolean' ? value ? 'Ready' : 'Not ready' : value}</span></div>)}</div>
        <p className="mt-3 text-[11px] text-slate-500">Product records do not currently include a photo field. Telegram product answers use stored product names, descriptions, prices, and stock.</p>
      </section>}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Instagram</h3>
          <span className="rounded-full border border-amber-800 bg-amber-950/40 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-amber-200">Coming soon</span>
        </div>
        <p className="mt-3 text-sm text-slate-300">Instagram integration is not active yet. The dashboard remains ready for official API integration when credentials are available.</p>
      </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-white">Website chat</h3>
          <span className="rounded-full border border-amber-800 bg-amber-950/40 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] text-amber-200">Not configured</span>
        </div>
        <p className="mt-3 text-sm text-slate-300">Website chat does not have an active message-ingestion connection in this application.</p>
      </div>
      {telegramModalOpen && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) closeTelegramConnect(); }} onKeyDown={(event) => { if (event.key === 'Escape') closeTelegramConnect(); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="telegram-modal-title" className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/50">
          <header className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4"><div><div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-sky-300">Telegram integration</div><h4 id="telegram-modal-title" className="mt-1 text-lg font-bold text-white">{telegramConnection?.configured ? 'Update Bot Token' : 'Connect Telegram Bot'}</h4><p className="mt-1 text-xs text-slate-400">The token is sent only to the ZiyoTech backend and is stored encrypted.</p></div><button type="button" onClick={closeTelegramConnect} disabled={telegramBusy} aria-label="Close Telegram connection dialog" className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 disabled:opacity-50"><X className="h-5 w-5"/></button></header>
          <form onSubmit={connectTelegram} className="space-y-4 p-5">
            <ol className="list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300"><li>Open <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="font-semibold text-sky-300 underline">@BotFather</a> in Telegram.</li><li>Send <code className="rounded bg-slate-800 px-1.5 py-0.5">/newbot</code>, then choose the bot name and unique username.</li><li>Copy the token BotFather provides and paste it below.</li><li>Select Verify and Connect. ZiyoTech checks the token with Telegram’s <code>getMe</code> API.</li></ol>
            <label className="block text-xs font-medium text-slate-300">Telegram bot token<input autoComplete="off" required type="password" maxLength={128} value={telegramToken} onChange={(event) => setTelegramToken(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 font-mono text-sm text-white outline-none focus:border-sky-600" placeholder="Paste token from BotFather"/></label>
            {telegramError && <p role="alert" className="rounded-xl border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-200">{telegramError}</p>}
            <div className="flex justify-end gap-2 border-t border-slate-800 pt-4"><button type="button" onClick={closeTelegramConnect} disabled={telegramBusy} className="rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50">Cancel</button><button disabled={telegramBusy || !telegramToken.trim()} className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50">{telegramBusy && <Loader2 className="h-4 w-4 animate-spin"/>}{telegramBusy ? 'Verifying…' : 'Verify and Connect'}</button></div>
          </form>
        </section>
      </div>}
    </div>
  );

  const renderSettings = () => {
    const fieldClass = 'mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-900/60';
    const labelClass = 'block text-xs font-medium text-slate-300';
    const weekdays: Array<[keyof BusinessProfileSettings['weeklySchedule'], string]> = [
      ['monday', 'Monday'], ['tuesday', 'Tuesday'], ['wednesday', 'Wednesday'], ['thursday', 'Thursday'],
      ['friday', 'Friday'], ['saturday', 'Saturday'], ['sunday', 'Sunday'],
    ];
    const textField = (label: string, key: keyof BusinessProfileSettings, type = 'text', maxLength = 500) => (
      <label key={key} className={labelClass}>{label}<input type={type} maxLength={maxLength} value={String(settings.businessProfile[key] || '')} onChange={(event) => patchBusinessProfile(key, event.target.value as BusinessProfileSettings[typeof key])} className={fieldClass} /></label>
    );

    return <form onSubmit={(event) => { event.preventDefault(); void saveSettings(); }} className="space-y-4">
      <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div><div className="flex items-center gap-2 text-cyan-300"><Settings className="h-4 w-4"/><h3 className="font-bold">Business settings</h3></div><p className="mt-1 text-xs text-slate-400">These details are saved for this business and used by its AI assistant.</p></div>
          <span className={`rounded-full border px-2.5 py-1 text-[11px] ${selectedBusiness?.status === 'active' ? 'border-emerald-900 bg-emerald-950/40 text-emerald-300' : 'border-slate-700 bg-slate-950 text-slate-400'}`}>Account {selectedBusiness?.status || 'unknown'}</span>
        </header>

        <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 sm:p-4" aria-labelledby="business-general-heading">
          <div><h4 id="business-general-heading" className="text-sm font-semibold text-white">General information</h4><p className="mt-1 text-xs text-slate-500">Describe the business and the services it provides.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={labelClass}>Business name<input required maxLength={160} value={settings.businessName} onChange={(event) => setSettings({ ...settings, businessName: event.target.value })} className={fieldClass}/></label>
            <label className={labelClass}>Business category<input maxLength={80} value={settings.businessCategory} onChange={(event) => setSettings({ ...settings, businessCategory: event.target.value })} className={fieldClass}/></label>
          </div>
          <label className={labelClass}>Business description<textarea maxLength={4000} rows={3} value={settings.companyDescription} onChange={(event) => setSettings({ ...settings, companyDescription: event.target.value })} className={fieldClass}/></label>
          {settings.businessProfileAvailable ? <>
            <label className={labelClass}>Products and services description<textarea maxLength={4000} rows={3} value={settings.businessProfile.productServicesDescription} onChange={(event) => patchBusinessProfile('productServicesDescription', event.target.value)} className={fieldClass} placeholder="Describe services separately from products in the catalog."/></label>
            <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Business logo URL<input type="url" maxLength={500} value={settings.businessProfile.logoUrl} onChange={(event) => patchBusinessProfile('logoUrl', event.target.value)} className={fieldClass} placeholder="https://…"/><span className="mt-1 block text-[11px] text-slate-500">Use a public HTTPS image URL. File upload is not configured.</span></label></div>
          </> : null}
        </section>

        {settings.businessProfileAvailable ? <>
          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 sm:p-4" aria-labelledby="business-contact-heading">
            <div><h4 id="business-contact-heading" className="text-sm font-semibold text-white">Contact information</h4><p className="mt-1 text-xs text-slate-500">The assistant only shares contact details entered here.</p></div>
            <div className="grid gap-3 sm:grid-cols-2">
              {textField('Phone number', 'contactPhone', 'tel', 80)}
              {textField('Email address', 'contactEmail', 'email', 254)}
              {textField('Website URL', 'contactWebsite', 'url')}
              {textField('Business address', 'contactAddress')}
              {textField('Telegram username', 'contactTelegramUsername', 'text', 64)}
              {textField('Instagram username', 'contactInstagramUsername', 'text', 64)}
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 sm:p-4" aria-labelledby="business-schedule-heading">
            <div><h4 id="business-schedule-heading" className="text-sm font-semibold text-white">Working schedule</h4><p className="mt-1 text-xs text-slate-500">Choose “Not specified” when a day has not been confirmed.</p></div>
            <div className="space-y-2">
              {weekdays.map(([day, label]) => <div key={day} className="grid grid-cols-1 items-center gap-2 rounded-lg border border-slate-800/80 p-2 sm:grid-cols-[minmax(5rem,1fr)_minmax(8rem,1.15fr)_minmax(7rem,1fr)_minmax(7rem,1fr)]">
                <span className="text-xs font-medium text-slate-200">{label}</span>
                <select aria-label={`${label} status`} value={settings.businessProfile.weeklySchedule[day].status} onChange={(event) => patchWeekday(day, { status: event.target.value as WeeklyDaySettings['status'] })} className={fieldClass}>
                  <option value="unspecified">Not specified</option><option value="open">Open</option><option value="closed">Closed</option>
                </select>
                <input aria-label={`${label} opening time`} type="time" value={settings.businessProfile.weeklySchedule[day].opensAt} disabled={settings.businessProfile.weeklySchedule[day].status !== 'open'} onChange={(event) => patchWeekday(day, { opensAt: event.target.value })} className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-45`}/>
                <input aria-label={`${label} closing time`} type="time" value={settings.businessProfile.weeklySchedule[day].closesAt} disabled={settings.businessProfile.weeklySchedule[day].status !== 'open'} onChange={(event) => patchWeekday(day, { closesAt: event.target.value })} className={`${fieldClass} disabled:cursor-not-allowed disabled:opacity-45`}/>
              </div>)}
            </div>
            <div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Business timezone<input maxLength={80} value={settings.businessProfile.timeZone} onChange={(event) => patchBusinessProfile('timeZone', event.target.value)} placeholder="e.g. Asia/Tashkent" className={fieldClass}/></label><label className={labelClass}>Holiday schedule<textarea rows={2} maxLength={4000} value={settings.businessProfile.holidaySchedule} onChange={(event) => patchBusinessProfile('holidaySchedule', event.target.value)} className={fieldClass} placeholder="Optional holiday hours or closures"/></label></div>
          </section>

          <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 sm:p-4" aria-labelledby="business-policy-heading">
            <div><h4 id="business-policy-heading" className="text-sm font-semibold text-white">Business policies</h4><p className="mt-1 text-xs text-slate-500">Leave a field blank if the policy has not been confirmed.</p></div>
            <label className={labelClass}>Payment methods<textarea rows={2} maxLength={2000} value={settings.businessProfile.paymentMethods} onChange={(event) => patchBusinessProfile('paymentMethods', event.target.value)} className={fieldClass}/></label>
            <label className={labelClass}>Delivery conditions<textarea rows={2} maxLength={2000} value={settings.businessProfile.deliveryConditions} onChange={(event) => patchBusinessProfile('deliveryConditions', event.target.value)} className={fieldClass}/></label>
            <label className={labelClass}>Return and refund policy<textarea rows={2} maxLength={3000} value={settings.businessProfile.returnRefundPolicy} onChange={(event) => patchBusinessProfile('returnRefundPolicy', event.target.value)} className={fieldClass}/></label>
            <label className={labelClass}>Additional business information<textarea rows={3} maxLength={4000} value={settings.businessProfile.additionalInformation} onChange={(event) => patchBusinessProfile('additionalInformation', event.target.value)} className={fieldClass}/></label>
          </section>
        </> : <div role="status" className="rounded-xl border border-amber-900/70 bg-amber-950/30 p-3 text-xs leading-relaxed text-amber-100">Extended contact, weekly schedule, logo, services, and policy settings are not available in this database yet. The additive migration <code>013_business_ai_profile</code> is prepared but has not been applied. These fields are hidden until the schema is ready; current business name, category, and description remain editable.</div>}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
          <span className={`text-xs ${settingsDirty ? 'text-amber-300' : 'text-slate-500'}`} role="status">{settingsDirty ? 'Unsaved changes' : 'All changes saved'}</span>
          <button type="submit" disabled={settingsSaving || loading || !settingsDirty} className="inline-flex min-w-36 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50">{settingsSaving && <Loader2 className="h-4 w-4 animate-spin"/>}{settingsSaving ? 'Saving…' : 'Save Changes'}</button>
        </footer>
      </section>
    </form>;
  };

  const renderBusinessManager = () => {
    const activeCount = businesses.filter((business) => business.status === 'active').length;
    const inactiveCount = businesses.filter((business) => business.status === 'inactive').length;
    const inputClass = 'mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none transition focus:border-cyan-600 focus:ring-2 focus:ring-cyan-900/60';

    return <section className="space-y-5">
      <header className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div><div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-300">AI Sales Agent</div><h2 className="mt-1 text-lg font-bold text-white">Businesses</h2><p className="mt-1 text-xs text-slate-400">{activeCount} active · {inactiveCount} archived or inactive · Statistics come from saved records.</p></div>
        <button type="button" onClick={beginBusinessRegistration} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-cyan-400"><Plus className="h-4 w-4"/>Add New Company</button>
      </header>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="relative min-w-0 flex-1"><span className="sr-only">Search businesses</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"/><input value={businessSearch} onChange={(event) => setBusinessSearch(event.target.value)} placeholder="Search businesses" className="w-full rounded-xl border border-slate-800 bg-slate-900/70 py-2.5 pl-9 pr-3 text-sm text-white outline-none focus:border-cyan-700"/></label>
        <label className="text-xs text-slate-400"><span className="sr-only">Filter businesses by status</span><select value={businessFilter} onChange={(event) => setBusinessFilter(event.target.value as typeof businessFilter)} aria-label="Filter businesses by status" className="w-full rounded-xl border border-slate-800 bg-slate-900/70 px-3 py-2.5 text-sm text-white sm:w-44"><option value="all">All businesses</option><option value="active">Active</option><option value="inactive">Archived / inactive</option></select></label>
      </div>

      {businesses.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 px-6 py-12 text-center"><Building2 className="mx-auto h-8 w-8 text-slate-500"/><h4 className="mt-3 text-sm font-semibold text-white">No businesses yet</h4><p className="mt-1 text-xs text-slate-400">Add a business to create its independent AI Sales Agent workspace.</p><button onClick={beginBusinessRegistration} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950"><Plus className="h-4 w-4"/>Add New Business</button></div>
        : filteredBusinesses.length === 0 ? <p className="rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">No businesses match this search or status filter.</p>
          : <div className="grid items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-3">{filteredBusinesses.map((business) => <article key={business.id} className="flex h-full min-h-52 flex-col rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-sm shadow-black/10 transition hover:border-slate-700">
            <div className="flex items-start gap-3">
              {business.logo_url ? <img src={business.logo_url} alt={`${business.name} logo`} className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 bg-slate-950 object-cover" loading="lazy"/> : <div aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-cyan-900/70 bg-cyan-950/60 text-sm font-bold text-cyan-300">{business.name.trim().slice(0, 2).toUpperCase() || <Building2 className="h-5 w-5"/>}</div>}
              <div className="min-w-0 flex-1"><h4 className="line-clamp-2 min-h-10 break-words text-sm font-semibold leading-5 text-white" title={business.name}>{business.name}</h4><p className="mt-1 truncate text-xs text-slate-400" title={business.type || 'Category not provided'}>{business.type || 'Category not provided'}</p></div>
              <span className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-medium ${business.status === 'active' ? 'border-emerald-900 bg-emerald-950/60 text-emerald-300' : 'border-slate-700 bg-slate-950 text-slate-400'}`}>{business.status === 'active' ? 'Active' : 'Inactive'}</span>
            </div>
            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-2"><div className="text-[10px] text-slate-500">Products</div><div className="mt-1 text-sm font-semibold text-slate-200">{business.products_count ?? 0}</div></div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-2"><div className="text-[10px] text-slate-500">Conversations</div><div className="mt-1 text-sm font-semibold text-slate-200">{business.conversations_count ?? 0}</div></div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2 py-2"><div className="text-[10px] text-slate-500">Leads</div><div className="mt-1 text-sm font-semibold text-slate-200">{business.leads_count ?? 0}</div></div>
            </div>
            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <button onClick={() => openBusinessWorkspace(business)} className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-xs font-semibold text-slate-950 transition hover:bg-cyan-400"><ChevronRight className="h-4 w-4"/>Open Workspace</button>
              <button onClick={() => beginBusinessEdit(business)} aria-label={`Edit ${business.name}`} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"><Pencil className="h-3.5 w-3.5"/><span>Edit</span></button>
              <button onClick={() => { setError(''); setBusinessToDelete(business); }} aria-label={`Delete ${business.name}`} className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-rose-900/70 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-950/50"><Trash2 className="h-3.5 w-3.5"/><span>Delete</span></button>
            </div>
          </article>)}</div>}

      {businessToDelete && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (!businessDeleting && event.target === event.currentTarget) setBusinessToDelete(null); }} onKeyDown={(event) => { if (!businessDeleting && event.key === 'Escape') setBusinessToDelete(null); }}>
        <section role="alertdialog" aria-modal="true" aria-labelledby="delete-business-title" aria-describedby="delete-business-description" className="w-full max-w-md rounded-2xl border border-rose-900/60 bg-slate-900 p-6 shadow-2xl shadow-black/50">
          <div className="mx-auto grid h-11 w-11 place-items-center rounded-full border border-rose-900/70 bg-rose-950/50 text-rose-300"><Trash2 className="h-5 w-5"/></div>
          <h3 id="delete-business-title" className="mt-4 text-center text-lg font-bold text-white">Delete business</h3>
          <p id="delete-business-description" className="mt-3 text-center text-sm leading-6 text-slate-200">Are you sure you want to permanently delete {businessToDelete.name}?</p>
          <p className="mt-3 rounded-xl border border-rose-900/50 bg-rose-950/30 p-3 text-xs leading-5 text-rose-100">This also permanently deletes its products and stored product media, conversations and messages, leads, AI settings, Telegram connection, and Telegram update history. This action cannot be undone.</p>
          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
          <div className="mt-5 flex justify-center gap-3">
            <button type="button" disabled={businessDeleting} onClick={() => setBusinessToDelete(null)} className="min-w-24 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50">Cancel</button>
            <button type="button" disabled={businessDeleting} onClick={() => void deleteSelectedBusiness()} className="min-w-24 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-500 disabled:cursor-wait disabled:opacity-60">{businessDeleting ? 'Deleting…' : 'OK'}</button>
          </div>
        </section>
      </div>}

      {businessFormOpen && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) closeBusinessForm(); }} onKeyDown={(event) => { if (event.key === 'Escape') closeBusinessForm(); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="business-editor-title" className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/50 sm:max-h-[90vh]">
          <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4 sm:px-7">
            <div><div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-300">Business workspace</div><h4 id="business-editor-title" className="mt-1 text-lg font-bold text-white">{editingBusinessId ? 'Edit business' : 'Add new business'}</h4><p className="mt-1 text-xs text-slate-400">Update the business profile and AI configuration.</p></div>
            <button type="button" onClick={closeBusinessForm} disabled={businessSaving} aria-label="Close business editor" className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"><X className="h-5 w-5"/></button>
          </header>
          {businessFormReady ? <form onSubmit={saveBusiness} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-7">
              {error && <div role="alert" className="rounded-xl border border-red-900 bg-red-950/50 px-3 py-2 text-sm text-red-200">{error}</div>}
              <section className="space-y-3"><div><h5 className="text-sm font-semibold text-white">General Information</h5><p className="mt-1 text-xs text-slate-500">Core details used throughout this workspace.</p></div>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs font-medium text-slate-300">Business name <span className="text-red-300">*</span><input required maxLength={160} value={businessForm.name} onChange={(event) => setBusinessForm({ ...businessForm, name: event.target.value })} className={inputClass} placeholder="Business name"/></label>
                  <label className="text-xs font-medium text-slate-300">Business category<input maxLength={80} value={businessForm.category} onChange={(event) => setBusinessForm({ ...businessForm, category: event.target.value })} className={inputClass} placeholder="Retail, services, education"/></label>
                  <label className="text-xs font-medium text-slate-300 md:col-span-2">Business description<textarea maxLength={4000} rows={3} value={businessForm.description} onChange={(event) => setBusinessForm({ ...businessForm, description: event.target.value })} className={inputClass} placeholder="What the business sells or provides"/></label>
                </div>
              </section>

              <section className="space-y-3 border-t border-slate-800 pt-5"><div><h5 className="text-sm font-semibold text-white">Business Configuration</h5><p className="mt-1 text-xs text-slate-500">These settings are saved for the selected business.</p></div>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs font-medium text-slate-300">Primary communication language<select value={businessForm.language} onChange={(event) => setBusinessForm({ ...businessForm, language: event.target.value as BusinessForm['language'] })} className={inputClass}><option value="uz">Uzbek</option><option value="ru">Russian</option><option value="en">English</option></select></label>
                  <label className="text-xs font-medium text-slate-300">Working hours<input maxLength={160} value={businessForm.businessHours} onChange={(event) => setBusinessForm({ ...businessForm, businessHours: event.target.value })} className={inputClass} placeholder="Mon–Sat, 09:00–18:00"/></label>
                  <fieldset className="md:col-span-2"><legend className="text-xs font-medium text-slate-300">Supported languages</legend><div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">{[['uz', 'Uzbek'], ['ru', 'Russian'], ['en', 'English']].map(([code, label]) => <label key={code} className="flex items-center gap-2 text-xs text-slate-300"><input type="checkbox" checked={businessForm.supportedLanguages.includes(code)} onChange={(event) => setBusinessForm({ ...businessForm, supportedLanguages: event.target.checked ? [...businessForm.supportedLanguages, code] : businessForm.supportedLanguages.filter((item) => item !== code) })}/>{label}</label>)}</div></fieldset>
                  <label className="text-xs font-medium text-slate-300">AI agent name<input maxLength={120} value={businessForm.assistantName} onChange={(event) => setBusinessForm({ ...businessForm, assistantName: event.target.value })} className={inputClass}/></label>
                  <label className="text-xs font-medium text-slate-300">Customer greeting<input maxLength={1000} value={businessForm.welcomeMessage} onChange={(event) => setBusinessForm({ ...businessForm, welcomeMessage: event.target.value })} className={inputClass} placeholder="Optional welcome message"/></label>
                  <label className="text-xs font-medium text-slate-300 md:col-span-2">AI instructions<textarea maxLength={4000} rows={3} value={businessForm.salesInstructions} onChange={(event) => setBusinessForm({ ...businessForm, salesInstructions: event.target.value })} className={inputClass} placeholder="Guidance for how the agent should help customers"/></label>
                  <label className="text-xs font-medium text-slate-300 md:col-span-2">Human handover instructions<textarea maxLength={2000} rows={2} value={businessForm.humanHandoff} onChange={(event) => setBusinessForm({ ...businessForm, humanHandoff: event.target.value })} className={inputClass} placeholder="When should the agent ask a human to take over?"/></label>
                  <label className="text-xs font-medium text-slate-300">Business status<select value={businessForm.status} onChange={(event) => setBusinessForm({ ...businessForm, status: event.target.value as BusinessForm['status'] })} className={inputClass}><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
                  <label className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs text-slate-300"><input type="checkbox" checked={businessForm.botEnabled} onChange={(event) => setBusinessForm({ ...businessForm, botEnabled: event.target.checked })}/><span><span className="block font-medium text-white">AI agent enabled</span><span className="mt-0.5 block text-[11px] text-slate-500">Independent connection setup is not available yet.</span></span></label>
                </div>
              </section>

              <section className="space-y-3 border-t border-slate-800 pt-5"><div><h5 className="text-sm font-semibold text-white">Company contact</h5><p className="mt-1 text-xs text-slate-500">{profileSchemaAvailable ? 'Saved to the selected company’s AI profile.' : 'This installation needs migration 013_business_ai_profile before these fields can be stored.'}</p></div>
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs font-medium text-slate-300">Logo URL<input disabled={!profileSchemaAvailable} maxLength={500} type="url" value={businessForm.businessProfile.logoUrl} onChange={(event) => setBusinessForm({ ...businessForm, businessProfile: { ...businessForm.businessProfile, logoUrl: event.target.value } })} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`} placeholder="https://…"/></label>
                  <label className="text-xs font-medium text-slate-300">Phone number<input disabled={!profileSchemaAvailable} maxLength={80} type="tel" value={businessForm.businessProfile.contactPhone} onChange={(event) => setBusinessForm({ ...businessForm, businessProfile: { ...businessForm.businessProfile, contactPhone: event.target.value } })} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`}/></label>
                  <label className="text-xs font-medium text-slate-300">Email address<input disabled={!profileSchemaAvailable} maxLength={254} type="email" value={businessForm.businessProfile.contactEmail} onChange={(event) => setBusinessForm({ ...businessForm, businessProfile: { ...businessForm.businessProfile, contactEmail: event.target.value } })} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`}/></label>
                  <label className="text-xs font-medium text-slate-300">Website<input disabled={!profileSchemaAvailable} maxLength={500} type="url" value={businessForm.businessProfile.contactWebsite} onChange={(event) => setBusinessForm({ ...businessForm, businessProfile: { ...businessForm.businessProfile, contactWebsite: event.target.value } })} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`} placeholder="https://…"/></label>
                  <label className="text-xs font-medium text-slate-300 md:col-span-2">Business address<input disabled={!profileSchemaAvailable} maxLength={500} value={businessForm.businessProfile.contactAddress} onChange={(event) => setBusinessForm({ ...businessForm, businessProfile: { ...businessForm.businessProfile, contactAddress: event.target.value } })} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`}/></label>
                </div>
              </section>
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900 px-5 py-4 sm:px-7">
              <span className="text-[11px] text-slate-500">{profileSchemaAvailable ? 'All entered company fields are saved.' : 'Contact and logo fields are disabled until migration 013 is applied.'}</span>
              <div className="flex gap-2"><button type="button" onClick={closeBusinessForm} disabled={businessSaving} className="rounded-xl border border-slate-700 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50">Cancel</button><button disabled={businessSaving} className="inline-flex min-w-32 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50">{businessSaving && <Loader2 className="h-4 w-4 animate-spin"/>}{businessSaving ? 'Saving…' : editingBusinessId ? 'Save Changes' : 'Create Business'}</button></div>
            </footer>
          </form> : <div className="flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-center">
            {loading ? <Loader2 className="h-6 w-6 animate-spin text-cyan-300"/> : <Building2 className="h-6 w-6 text-slate-500"/>}
            <p className="text-sm text-slate-300">{loading ? 'Loading business information…' : error || 'Business information could not be loaded.'}</p>
            {!loading && <button type="button" onClick={() => void refreshBusinessData(editingBusinessId)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-200 hover:bg-slate-800">Try again</button>}
          </div>}
        </section>
      </div>}
    </section>;
  };

  const renderTab = () => {
    switch (activeTab) {
      case 'businesses': return renderBusinessManager();
      case 'overview': return renderOverview();
      case 'conversations': return renderConversations();
      case 'products': return renderProducts();
      case 'leads': return renderLeads();
      case 'ai-config': return renderAiConfig();
      case 'integrations': return renderIntegrations();
      case 'settings': return renderSettings();
      default: return renderOverview();
    }
  };

  return (
    <div className="space-y-6">
      {workspaceOpen && businessId && <div className="flex flex-col gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 md:flex-row md:items-center md:justify-between md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={backToBusinesses} className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-slate-800"><ChevronRight className="h-4 w-4 rotate-180"/>Back to Businesses</button>
          <div className="min-w-0"><div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-cyan-300"><Bot className="h-4 w-4"/>AI Sales Agent Workspace</div><h2 className="mt-1 truncate text-lg font-bold text-white sm:text-xl" title={businesses.find((item) => item.id === businessId)?.name || selectedBusiness?.name}>{businesses.find((item) => item.id === businessId)?.name || selectedBusiness?.name || 'Loading selected business'}</h2></div>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-400"><span className="whitespace-nowrap">Workspace</span><select value={businessId} onChange={(event) => selectBusiness(event.target.value)} disabled={!businesses.length} aria-label="Switch business workspace" className="min-w-40 max-w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-60">
          {businesses.length === 0 ? <option value="">No registered businesses</option> : businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
        </select></label>
      </div>}

      {workspaceOpen && businessId && <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-2">
        <div className="flex flex-wrap gap-2">
          {tabs.filter((tab) => tab.key !== 'businesses').map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button key={tab.key} disabled={!businessId && tab.key !== 'businesses'} onClick={() => { if (confirmLeavingSettings()) setActiveTab(tab.key); }} className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${active ? 'bg-cyan-500 text-slate-950' : 'bg-slate-950 text-slate-300 hover:bg-slate-800'} disabled:cursor-not-allowed disabled:opacity-40`}>
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>}

      {error ? <div className="rounded-xl border border-red-800 bg-red-950/40 px-3 py-2 text-sm text-red-200">{error}</div> : null}
      {notify ? <div className="rounded-xl border border-emerald-800 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-200">{notify}</div> : null}

      {loading && ((workspaceOpen && businessId) || (!workspaceOpen && businesses.length === 0)) ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/80 p-10 text-slate-300"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading AI sales dashboard...</div>
      ) : (
        workspaceOpen && businessId ? renderTab() : renderBusinessManager()
      )}
    </div>
  );
};
