import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL } from '../../lib/api';
import { useLanguage } from '../../context/LanguageContext';
import { AlertCircle, ArrowLeft, Bot, Check, CheckCheck, Clock3, MessageSquare, RefreshCw, Search, Send, UserRound, UserRoundCheck, X } from 'lucide-react';

type Message = { id: string; role: string; text: string; created_at?: string };
type Conversation = {
  id: string; customer_name?: string; customer_identifier?: string; channel?: string; status: string;
  last_message?: string; last_activity?: string; created_at?: string; chat_id?: string; ai_enabled?: number; messages: Message[];
  assigned_to?: string; synthetic?: boolean;
};
type Business = { id: string; name: string; bot_enabled?: number | boolean };
type TelegramStatus = { state: 'connected' | 'disconnected' | 'not_configured' | 'unable_to_verify'; reason?: string };
type Lead = { id: string; conversation_id?: string; customer_name?: string; phone?: string; status?: string; note?: string };
type Filter = 'all' | 'ai' | 'human' | 'attention' | 'resolved';

const authHeaders = (json = true): HeadersInit => {
  const csrfCookie = typeof document === 'undefined' ? '' : document.cookie.split('; ').find((part) => /(?:^|__Host-)ziyo_(?:admin_)?csrf=/.test(part));
  const token = csrfCookie?.slice(csrfCookie.indexOf('=') + 1) || '';
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { 'X-CSRF-Token': decodeURIComponent(token) } : {}) };
};
const adminFetch = (url: string, options: RequestInit = {}) => fetch(url, {
  ...options, credentials: 'include', headers: { ...authHeaders(), ...(options.headers || {}) },
}).then((response) => {
  if (response.status === 401) window.dispatchEvent(new Event('ziyotech-admin-session-expired'));
  return response;
});
const timeLabel = (value?: string) => value ? new Date(value).toLocaleString() : 'Time unavailable';
const statusLabel = (c: Conversation) => c.status === 'human_takeover' ? 'Human handling' : c.status === 'needs_follow_up' ? 'Needs attention' : c.status === 'resolved' ? 'Resolved' : 'AI handling';
const initials = (name?: string) => (name || 'Customer').split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join('');

export const InboxView: React.FC<{ onOpenIntegrations?: () => void }> = ({ onOpenIntegrations }) => {
  const { language } = useLanguage();
  const [business, setBusiness] = useState<Business | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [telegramStatus, setTelegramStatus] = useState<TelegramStatus | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [channel, setChannel] = useState('all');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState('');
  const [noteMode, setNoteMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [synthetic, setSynthetic] = useState<Conversation[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const requestVersion = useRef(0);

  const refresh = useCallback(async (quiet = false, preferredBusinessId?: string) => {
    const currentRequest = ++requestVersion.current;
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const businessesResponse = await adminFetch(`${API_BASE_URL}/api/businesses`);
      if (!businessesResponse.ok) throw new Error(`Unable to load authorized businesses (${businessesResponse.status}).`);
      const businessRows = await businessesResponse.json() as Business[];
      if (!Array.isArray(businessRows)) throw new Error('The business list returned an unexpected response.');
      if (currentRequest !== requestVersion.current) return;
      setBusinesses(businessRows);
      let storedId = '';
      try { storedId = JSON.parse(localStorage.getItem('ziyo-sales-business') || '{}')?.id || ''; } catch { /* ignore stale selector */ }
      const requestedId = preferredBusinessId || business?.id || storedId;
      const selectedBusiness = businessRows.find((item) => item.id === requestedId) || businessRows[0] || null;
      setBusiness((current) => current?.id === selectedBusiness?.id && current?.name === selectedBusiness?.name && current?.bot_enabled === selectedBusiness?.bot_enabled ? current : selectedBusiness);
      if (selectedBusiness) localStorage.setItem('ziyo-sales-business', JSON.stringify(selectedBusiness));
      const statusUrl = `${API_BASE_URL}/api/integrations/telegram/status${selectedBusiness ? `?businessId=${encodeURIComponent(selectedBusiness.id)}` : ''}`;
      try {
        const statusResponse = await adminFetch(statusUrl);
        if (!statusResponse.ok) throw new Error(`Status request returned ${statusResponse.status}.`);
        const statusData = await statusResponse.json() as TelegramStatus;
        if (currentRequest === requestVersion.current) setTelegramStatus(statusData);
      } catch {
        if (currentRequest === requestVersion.current) setTelegramStatus({ state: 'unable_to_verify', reason: 'The authenticated status check failed.' });
      }
      if (!selectedBusiness) {
        if (currentRequest === requestVersion.current) {
          setConversations([]); setLeads([]); setSelectedId(''); setLastSync(new Date());
        }
        return;
      }
      const [conversationResponse, leadsResponse] = await Promise.all([
        adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(selectedBusiness.id)}/conversations`),
        adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(selectedBusiness.id)}/leads`),
      ]);
      if (!conversationResponse.ok) throw new Error(`Unable to load conversations (${conversationResponse.status}).`);
      const payload = await conversationResponse.json();
      if (currentRequest !== requestVersion.current) return;
      setConversations(Array.isArray(payload.conversations) ? payload.conversations : []);
      if (leadsResponse.ok) setLeads(await leadsResponse.json());
      setLastSync(new Date());
    } catch (reason) {
      if (currentRequest === requestVersion.current) {
        setError(reason instanceof Error ? reason.message : 'Inbox data could not be loaded.');
        setTelegramStatus({ state: 'unable_to_verify', reason: 'Business and Telegram status could not be loaded.' });
      }
    } finally {
      if (currentRequest === requestVersion.current) { setLoading(false); setRefreshing(false); }
    }
  }, [business?.id]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(true); }, 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [selectedId, conversations]);

  const allRows = useMemo(() => [...synthetic, ...conversations], [synthetic, conversations]);
  const channels = useMemo(() => Array.from(new Set(conversations.map((c) => c.channel || 'unknown'))), [conversations]);
  const metrics = useMemo(() => ({
    total: conversations.length,
    ai: conversations.filter((c) => Number(c.ai_enabled) === 1 && c.status !== 'resolved').length,
    attention: conversations.filter((c) => ['human_takeover', 'needs_follow_up'].includes(c.status)).length,
    resolved: conversations.filter((c) => c.status === 'resolved').length,
  }), [conversations]);
  const filtered = useMemo(() => allRows.filter((c) => {
    const body = [c.customer_name, c.customer_identifier, c.last_message, ...c.messages.map((m) => m.text)].join(' ').toLowerCase();
    const matchesQuery = body.includes(query.toLowerCase());
    const matchesFilter = filter === 'all' || (filter === 'ai' ? Number(c.ai_enabled) === 1 && c.status !== 'resolved' : filter === 'human' ? c.status === 'human_takeover' : filter === 'attention' ? ['human_takeover', 'needs_follow_up'].includes(c.status) : c.status === 'resolved');
    return matchesQuery && matchesFilter && (channel === 'all' || c.channel === channel);
  }).sort((a, b) => new Date(b.last_activity || b.created_at || 0).getTime() - new Date(a.last_activity || a.created_at || 0).getTime()), [allRows, query, filter, channel]);
  const active = allRows.find((c) => c.id === selectedId) || null;
  const relatedLeads = active ? leads.filter((lead) => lead.conversation_id === active.id) : [];

  const updateStatus = async (status: string) => {
    if (!active || active.synthetic || !business || busy) return;
    setBusy(true); setNotice('');
    try {
      const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(business.id)}/conversations/${encodeURIComponent(active.id)}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Could not update conversation (${response.status}).`);
      await refresh(true);
      setNotice(status === 'human_takeover' ? 'Human control is active. Automatic replies are paused.' : status === 'active' ? 'AI control restored.' : status === 'resolved' ? 'Conversation resolved.' : 'Conversation reopened.');
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Conversation update failed.'); }
    finally { setBusy(false); }
  };

  const submitMessage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!active || !draft.trim() || busy) return;
    if (!active.synthetic && !noteMode && (active.channel !== 'telegram' || active.status !== 'human_takeover')) return;
    setBusy(true); setNotice('');
    try {
      if (active.synthetic) {
        const item: Message = { id: `synthetic-${Date.now()}`, role: noteMode ? 'internal_note' : 'human', text: draft.trim(), created_at: new Date().toISOString() };
        setSynthetic((rows) => rows.map((row) => row.id === active.id ? { ...row, messages: [...row.messages, item], last_message: noteMode ? row.last_message : item.text } : row));
      } else {
        const response = await adminFetch(`${API_BASE_URL}/api/businesses/${encodeURIComponent(business!.id)}/conversations/${encodeURIComponent(active.id)}/messages`, { method: 'POST', body: JSON.stringify({ role: noteMode ? 'internal_note' : 'human', text: draft.trim() }) });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || `Message was not saved (${response.status}).`);
        await refresh(true);
      }
      setDraft(''); setNotice(noteMode ? 'Private note saved for administrators.' : active.synthetic ? 'Synthetic reply added locally only.' : 'Reply delivered to Telegram.');
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : 'Message could not be sent.'); }
    finally { setBusy(false); }
  };

  const simulate = () => {
    const id = `local-synthetic-${Date.now()}`;
    const item: Conversation = { id, customer_name: 'Synthetic development contact', customer_identifier: 'local-only', channel: 'telegram', status: 'active', ai_enabled: 1, synthetic: true, created_at: new Date().toISOString(), last_activity: new Date().toISOString(), last_message: 'Synthetic message for interface testing', messages: [{ id: `${id}-m1`, role: 'customer', text: 'This is a local synthetic message. No customer or Telegram message was created.', created_at: new Date().toISOString() }] };
    setSynthetic((rows) => [item, ...rows]); setSelectedId(id); setNotice('Local synthetic only. This record is not stored or sent.');
  };

  const t = language === 'ru' ? { title: 'Единый центр сообщений', refresh: 'Обновить', conversations: 'Диалоги', search: 'Поиск по имени и сообщениям', select: 'Выберите диалог, чтобы увидеть переписку', customer: 'Информация о клиенте', note: 'Внутренняя заметка', send: 'Отправить', ai: 'Передать ИИ', human: 'Взять диалог', resolved: 'Решён', reopen: 'Открыть снова', all: 'Все каналы', loading: 'Загрузка диалогов…', empty: 'Диалогов пока нет', total: 'Всего диалогов', unread: 'Непрочитанные сообщения', aiMetric: 'Обрабатывает ИИ', attention: 'Требуют внимания', resolvedMetric: 'Завершены', allFilter: 'Все', humanFilter: 'Оператор', attentionFilter: 'Внимание', chooseBusiness: 'Выберите бизнес', registerBusiness: 'Зарегистрировать AI бизнес', integrationSettings: 'Настройки интеграций', connected: 'Подключено', disconnected: 'Отключено', notConfigured: 'Не настроено', unableToVerify: 'Не удалось проверить', projectCompanyNote: 'Компании управления проектами не являются AI-бизнесами.' } : language === 'uz' ? { title: 'Yagona xabarlar markazi', refresh: 'Yangilash', conversations: 'Suhbatlar', search: 'Ism va xabarlar bo‘yicha qidirish', select: 'Yozishmalarni ko‘rish uchun suhbatni tanlang', customer: 'Mijoz ma’lumoti', note: 'Ichki qayd', send: 'Yuborish', ai: 'AI ga qaytarish', human: 'Suhbatni qabul qilish', resolved: 'Yakunlangan', reopen: 'Qayta ochish', all: 'Barcha kanallar', loading: 'Suhbatlar yuklanmoqda…', empty: 'Hozircha suhbatlar yo‘q', total: 'Jami suhbatlar', unread: 'O‘qilmagan xabarlar', aiMetric: 'AI boshqaruvida', attention: 'E’tibor talab qiladi', resolvedMetric: 'Yakunlangan', allFilter: 'Barchasi', humanFilter: 'Operator', attentionFilter: 'E’tibor', chooseBusiness: 'Biznesni tanlang', registerBusiness: 'AI biznesini ro‘yxatdan o‘tkazish', integrationSettings: 'Integratsiya sozlamalari', connected: 'Ulangan', disconnected: 'Uzilgan', notConfigured: 'Sozlanmagan', unableToVerify: 'Tekshirib bo‘lmadi', projectCompanyNote: 'Loyiha boshqaruvi kompaniyalari AI bizneslari hisoblanmaydi.' } : { title: 'Unified Inbox', refresh: 'Refresh', conversations: 'Conversations', search: 'Search names and messages', select: 'Select a conversation to view its history', customer: 'Customer information', note: 'Internal note', send: 'Send', ai: 'Return to AI', human: 'Take over', resolved: 'Resolve', reopen: 'Reopen conversation', all: 'All channels', loading: 'Loading conversations…', empty: 'No conversations yet', total: 'Total conversations', unread: 'Unread messages', aiMetric: 'AI handling', attention: 'Needs human attention', resolvedMetric: 'Resolved', allFilter: 'All', humanFilter: 'Human', attentionFilter: 'Needs attention', chooseBusiness: 'Select business', registerBusiness: 'Register an AI business', integrationSettings: 'Integration settings', connected: 'Connected', disconnected: 'Disconnected', notConfigured: 'Not configured', unableToVerify: 'Unable to verify', projectCompanyNote: 'Project Management companies are separate from AI Sales Agent businesses.' };
  const filterButtons: { key: Filter; title: string; count: number }[] = [
    { key: 'all', title: t.allFilter, count: metrics.total }, { key: 'ai', title: t.aiMetric, count: metrics.ai },
    { key: 'human', title: t.humanFilter, count: conversations.filter((c) => c.status === 'human_takeover').length },
    { key: 'attention', title: t.attentionFilter, count: metrics.attention }, { key: 'resolved', title: t.resolvedMetric, count: metrics.resolved },
  ];

  const telegramLabels: Record<TelegramStatus['state'] | 'checking', string> = {
    connected: t.connected,
    disconnected: t.disconnected,
    not_configured: t.notConfigured,
    unable_to_verify: t.unableToVerify,
    checking: language === 'ru' ? 'Проверка…' : language === 'uz' ? 'Tekshirilmoqda…' : 'Checking…',
  };
  const telegramColors: Record<TelegramStatus['state'] | 'checking', string> = {
    connected: 'border-emerald-900 bg-emerald-950/40 text-emerald-300',
    disconnected: 'border-red-900 bg-red-950/40 text-red-300',
    not_configured: 'border-amber-900 bg-amber-950/40 text-amber-300',
    unable_to_verify: 'border-orange-900 bg-orange-950/40 text-orange-300',
    checking: 'border-slate-700 bg-slate-900 text-slate-300',
  };
  const statusKey = telegramStatus?.state || 'checking';

  const selectBusiness = (businessId: string) => {
    const nextBusiness = businesses.find((item) => item.id === businessId);
    if (!nextBusiness) return;
    setBusiness(nextBusiness);
    setTelegramStatus(null);
    setConversations([]); setLeads([]); setSelectedId('');
    localStorage.setItem('ziyo-sales-business', JSON.stringify(nextBusiness));
    void refresh(true, nextBusiness.id);
  };

  return <div className="h-full min-h-0 flex flex-col gap-4 bg-slate-950 p-4 text-slate-100 md:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><MessageSquare className="h-5 w-5 text-cyan-400"/><h1 className="text-xl font-semibold tracking-tight">{t.title}</h1></div><p className="mt-1 text-xs text-slate-400">{business?.name || t.chooseBusiness} · Telegram</p></div>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select value={business?.id || ''} onChange={(event) => selectBusiness(event.target.value)} disabled={businesses.length === 0} aria-label={t.chooseBusiness} className="max-w-56 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 disabled:opacity-60">
          {businesses.length === 0 ? <option value="">{t.chooseBusiness}</option> : businesses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <span title={telegramStatus?.reason || 'Checking backend connection'} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 ${telegramColors[statusKey]}`}><span className={`h-1.5 w-1.5 rounded-full ${statusKey === 'connected' ? 'bg-emerald-400' : statusKey === 'disconnected' ? 'bg-red-400' : statusKey === 'checking' ? 'bg-slate-400' : 'bg-amber-400'}`}/>{telegramLabels[statusKey]}</span>
        {onOpenIntegrations && <button onClick={onOpenIntegrations} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800">{t.integrationSettings}</button>}
        <span className="text-slate-500">Last sync: {lastSync ? lastSync.toLocaleTimeString() : '—'}</span>
        <button onClick={() => void refresh(true)} disabled={refreshing} className="rounded-lg border border-slate-700 p-2 hover:bg-slate-800 disabled:opacity-50" aria-label={t.refresh} title={t.refresh}><RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}/></button>
      </div>
    </header>

    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {[
        { label: t.total, value: metrics.total, filter: 'all' as Filter },
        { label: t.unread, value: 'Not tracked', filter: null },
        { label: t.aiMetric, value: metrics.ai, filter: 'ai' as Filter },
        { label: t.attention, value: metrics.attention, filter: 'attention' as Filter },
        { label: t.resolvedMetric, value: metrics.resolved, filter: 'resolved' as Filter },
      ].map((item) => <button key={item.label} disabled={!item.filter} onClick={() => item.filter && setFilter(item.filter)} className={`rounded-xl border p-3 text-left transition ${item.filter === filter ? 'border-cyan-700 bg-cyan-950/30' : 'border-slate-800 bg-slate-900/70'} ${!item.filter ? 'cursor-not-allowed opacity-70' : 'hover:border-slate-600'}`}><div className="text-[11px] text-slate-400">{item.label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{item.value}</div></button>)}
    </div>

    {error && <div role="alert" className="flex items-center justify-between rounded-lg border border-red-900 bg-red-950/50 px-4 py-3 text-sm text-red-200"><span className="flex items-center gap-2"><AlertCircle className="h-4 w-4"/>{error}</span><button onClick={() => void refresh()} className="underline">Retry</button></div>}
    {notice && <div role="status" className="flex items-start justify-between rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss"><X className="h-4 w-4"/></button></div>}

    <div className="grid min-h-[560px] flex-1 grid-cols-1 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/60 lg:grid-cols-[280px_minmax(360px,1fr)_260px]">
      <aside className={`${active ? 'hidden lg:flex' : 'flex'} min-h-0 flex-col border-b border-slate-800 lg:border-b-0 lg:border-r`}>
        <div className="space-y-3 border-b border-slate-800 p-3"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{t.conversations}</h2>{import.meta.env.DEV && <button onClick={simulate} className="text-[10px] text-cyan-300 hover:underline">Simulate (local only)</button>}</div>
          <label className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2"><Search className="h-4 w-4 text-slate-500"/><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} className="w-full bg-transparent text-xs outline-none placeholder:text-slate-500"/></label>
          <div className="flex flex-wrap gap-1">{filterButtons.map((item) => <button key={item.key} onClick={() => setFilter(item.key)} className={`rounded-md px-2 py-1 text-[10px] ${filter === item.key ? 'bg-cyan-900/60 text-cyan-200' : 'text-slate-400 hover:bg-slate-800'}`}>{item.title} <span className="opacity-70">{item.count}</span></button>)}</div>
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs"><option value="all">{t.all}</option>{channels.map((item) => <option key={item} value={item}>{item} · records found</option>)}</select>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading && conversations.length === 0 && synthetic.length === 0 ? <p className="p-5 text-center text-xs text-slate-500">{t.loading}</p> : filtered.length === 0 ? <div className="p-6 text-center"><MessageSquare className="mx-auto mb-2 h-6 w-6 text-slate-600"/><p className="text-sm text-slate-300">{businesses.length === 0 ? 'No AI Sales Agent businesses are registered.' : conversations.length === 0 && synthetic.length === 0 ? t.empty : 'No conversations match these filters.'}</p>{businesses.length === 0 ? <><p className="mt-2 text-xs text-slate-500">{t.projectCompanyNote}</p><a href="/sales-ai-onboarding" className="mt-3 inline-block rounded-lg bg-cyan-700 px-3 py-2 text-xs font-medium text-white hover:bg-cyan-600">{t.registerBusiness}</a></> : <p className="mt-1 text-xs text-slate-500">Unread tracking and operator assignment are not available in the current data model.</p>}</div> : filtered.map((item) => <button key={item.id} onClick={() => setSelectedId(item.id)} className={`w-full border-b border-slate-800/80 p-3 text-left hover:bg-slate-800/70 ${item.id === selectedId ? 'bg-slate-800' : ''}`}>
            <div className="flex gap-2.5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-700 text-xs font-semibold">{initials(item.customer_name)}</span><span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="truncate text-xs font-semibold">{item.customer_name || item.customer_identifier || 'Customer'}{item.synthetic && <i className="ml-1 text-[9px] text-amber-300">SYNTHETIC</i>}</span><span className="shrink-0 text-[9px] text-slate-500">{timeLabel(item.last_activity || item.created_at)}</span></span><span className="mt-1 block truncate text-[11px] text-slate-400">{item.last_message || 'No message preview'}</span><span className="mt-1.5 flex items-center gap-1.5 text-[9px] text-slate-500"><span className="capitalize">{item.channel || 'unknown'}</span><span>·</span>{Number(item.ai_enabled) === 1 ? <Bot className="h-3 w-3 text-cyan-400"/> : <UserRound className="h-3 w-3 text-violet-300"/>}<span>{statusLabel(item)}</span></span></span></div>
          </button>)}
        </div>
      </aside>

      <main className={`${active ? 'flex' : 'hidden lg:flex'} min-h-0 min-w-0 flex-col border-b border-slate-800 lg:border-b-0 lg:border-r`}>
        {!active ? <div className="grid flex-1 place-items-center p-8 text-center"><div><MessageSquare className="mx-auto mb-3 h-8 w-8 text-slate-600"/><p className="text-sm text-slate-400">{t.select}</p><p className="mt-1 text-xs text-slate-600">Incoming Telegram messages are saved here when the bot is configured.</p></div></div> : <>
          <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3"><button onClick={() => setSelectedId('')} className="lg:hidden" aria-label="Back to conversations"><ArrowLeft className="h-4 w-4"/></button><span className="grid h-9 w-9 place-items-center rounded-full bg-slate-700 text-xs font-semibold">{initials(active.customer_name)}</span><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{active.customer_name || 'Customer'}</div><div className="text-[11px] text-slate-400 capitalize">{active.channel || 'Channel unavailable'} · {statusLabel(active)}</div></div>{active.status === 'human_takeover' ? <button disabled={busy} onClick={() => void updateStatus('active')} className="rounded-lg border border-cyan-800 px-3 py-2 text-[11px] text-cyan-200 disabled:opacity-50"><Bot className="mr-1 inline h-3.5 w-3.5"/>{t.ai}</button> : active.status === 'resolved' ? <button disabled={busy || active.synthetic} onClick={() => void updateStatus('active')} className="rounded-lg border border-cyan-800 px-3 py-2 text-[11px] text-cyan-200 disabled:opacity-50">{t.reopen}</button> : <button disabled={busy || active.synthetic} onClick={() => void updateStatus('human_takeover')} className="rounded-lg border border-violet-800 px-3 py-2 text-[11px] text-violet-200 disabled:opacity-50"><UserRoundCheck className="mr-1 inline h-3.5 w-3.5"/>{t.human}</button>}{active.status !== 'resolved' && <button disabled={busy || active.synthetic} onClick={() => void updateStatus('resolved')} title={t.resolved} className="rounded-lg border border-slate-700 p-2 text-slate-300 disabled:opacity-50"><Check className="h-4 w-4"/></button>}</div>
          <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-950/40 p-4">
            {active.messages.length === 0 ? <div className="py-12 text-center text-xs text-slate-500">No stored message history.</div> : active.messages.map((message) => {
              const note = message.role === 'internal_note'; const outgoing = ['ai', 'human', 'assistant'].includes(message.role);
              return <div key={message.id} className={`flex ${outgoing ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[82%] rounded-xl border px-3 py-2 ${note ? 'border-amber-800/70 bg-amber-950/40 text-amber-100' : outgoing ? message.role === 'ai' ? 'border-cyan-900 bg-cyan-950/50 text-cyan-50' : 'border-violet-900 bg-violet-950/40 text-violet-50' : 'border-slate-700 bg-slate-800 text-slate-100'}`}><div className="mb-1 flex items-center justify-between gap-5 text-[9px] uppercase tracking-wide opacity-70"><span>{note ? 'Private internal note' : message.role === 'customer' || message.role === 'user' ? active.customer_name || 'Customer' : message.role === 'ai' ? 'AI assistant' : 'Administrator'}</span><span>{message.created_at ? new Date(message.created_at).toLocaleTimeString() : ''}</span></div><p className="whitespace-pre-wrap break-words text-sm">{message.text}</p></div></div>;
            })}
          </div>
          <form onSubmit={submitMessage} className="border-t border-slate-800 bg-slate-900 p-3">
            <div className="mb-2 flex items-center justify-between"><button type="button" onClick={() => setNoteMode((value) => !value)} className={`rounded-md px-2 py-1 text-[10px] ${noteMode ? 'bg-amber-900/50 text-amber-200' : 'text-slate-400 hover:bg-slate-800'}`}>{noteMode ? 'Private note · never sent to customer' : 'Add internal note'}</button><span className="text-[10px] text-slate-500">{active.synthetic ? 'Local simulation' : !noteMode && (active.channel !== 'telegram' || active.status !== 'human_takeover') ? 'Take over a Telegram conversation to reply' : ''}</span></div>
            <div className="flex items-end gap-2"><textarea value={draft} onChange={(e) => setDraft(e.target.value)} disabled={!active || (!noteMode && !active.synthetic && (active.channel !== 'telegram' || active.status !== 'human_takeover')) || busy} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void submitMessage(e as unknown as React.FormEvent); } }} placeholder={noteMode ? 'Write a private note…' : 'Write a reply…'} rows={2} className="min-h-10 flex-1 resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-cyan-700 disabled:opacity-50"/><button disabled={busy || !draft.trim()} className="grid h-10 w-10 place-items-center rounded-lg bg-cyan-700 text-white hover:bg-cyan-600 disabled:opacity-40" aria-label={t.send}>{busy ? <RefreshCw className="h-4 w-4 animate-spin"/> : <Send className="h-4 w-4"/>}</button></div>
          </form>
        </>}
      </main>

      <aside className="hidden min-h-0 flex-col overflow-y-auto p-4 lg:flex">
        {!active ? <div className="my-auto text-center"><UserRound className="mx-auto mb-2 h-7 w-7 text-slate-600"/><p className="text-sm text-slate-400">{t.customer}</p><p className="mt-1 text-xs text-slate-600">Select a conversation to view customer details.</p></div> : <><h2 className="mb-4 text-sm font-semibold">{t.customer}</h2><div className="mb-4 flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-full bg-slate-700 font-semibold">{initials(active.customer_name)}</span><div className="min-w-0"><div className="truncate text-sm font-medium">{active.customer_name || 'Name unavailable'}</div><div className="truncate text-xs text-slate-400">{active.customer_identifier || 'Identifier unavailable'}</div></div></div><dl className="space-y-3 text-xs"><div className="flex justify-between gap-2"><dt className="text-slate-500">Channel</dt><dd className="capitalize text-slate-300">{active.channel || 'Unavailable'}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-500">First contact</dt><dd className="text-right text-slate-300">{timeLabel(active.created_at)}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-500">Last activity</dt><dd className="text-right text-slate-300">{timeLabel(active.last_activity || active.created_at)}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-500">Assigned operator</dt><dd className="text-slate-500">{active.assigned_to || 'Unavailable'}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-500">Priority / unread</dt><dd className="text-slate-500">Not tracked</dd></div></dl><div className="mt-5 border-t border-slate-800 pt-4"><div className="mb-2 flex items-center gap-2 text-xs font-medium"><Clock3 className="h-3.5 w-3.5 text-cyan-400"/>Related lead records</div>{relatedLeads.length ? relatedLeads.map((lead) => <div key={lead.id} className="mb-2 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs"><div className="font-medium">{lead.customer_name || 'Lead'}</div><div className="mt-1 text-slate-400">{lead.status || 'Status unavailable'} · {lead.phone || 'Contact unavailable'}</div>{lead.note && <p className="mt-2 text-slate-500">{lead.note}</p>}</div>) : <p className="text-xs text-slate-500">No linked leads recorded.</p>}</div><div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-[11px] text-slate-500">Customer profile, assignment, tags, purchase history, project requests and order requests are not represented in the current Inbox data model.</div></>}
      </aside>
    </div>
    <div className="flex items-center justify-between text-[10px] text-slate-600"><span><CheckCheck className="mr-1 inline h-3 w-3"/>Admin records are company-scoped; unread state is unavailable.</span><span>{refreshing ? 'Syncing…' : lastSync ? 'Auto refresh every 15 seconds' : 'Synchronization not established'}</span></div>
  </div>;
};
