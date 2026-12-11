import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowRight, BarChart3, Bot, Boxes, CalendarDays,
  CheckCircle2, Clock3, Database, FolderKanban, Instagram, ListTodo, MessageSquare,
  Package, RefreshCw, Settings2, ShoppingBag, UserRound, Users, Zap,
} from 'lucide-react';
import { API_BASE_URL } from '../../lib/api';
import { calculatePercentChange, calculateUniqueContactCounts, classifyConversationHandling, countCalendarDays } from '../../lib/overviewMetrics.js';
import { usePlatform } from '../../context/PlatformContext';
import { useLanguage } from '../../context/LanguageContext';

type Raw = Record<string, any>;
type Business = { id: string; name: string; status?: string; bot_enabled?: number | boolean };
type Conversation = Raw & { id: string; business_id: string; status: string; customer_name?: string; customer_identifier?: string; created_at?: string; messages?: Raw[] };
type Lead = Raw & { id: string; business_id: string; status: string; customer_name?: string; phone?: string; created_at?: string; conversation_id?: string };
type Product = Raw & { id: string; business_id: string; stock?: number };
type Project = Raw & { id: string; title: string; companyName: string; status: string; targetCompletionDate?: string; estimatedCompletionDate?: string; progress: { overallPercentage: number }; tasks?: Raw[]; milestones?: Raw[]; approvals?: Raw[]; feedback?: Raw[]; activity?: Raw[] };
type ProjectRequest = { id: string; name: string; businessName: string; status: string; createdAt: string };
type FeedEvent = { id: string; date: number; title: string; detail: string; tab: string; tone: string; Icon: React.ElementType };
type Data = {
  businesses: Business[]; conversations: Conversation[]; leads: Lead[]; products: Product[]; projects: Project[];
  sourceErrors: string[]; refreshedAt: number | null; baseError: string;
};
type Range = 'today' | '7' | '30' | '90' | 'custom';

const EMPTY_DATA: Data = { businesses: [], conversations: [], leads: [], products: [], projects: [], sourceErrors: [], refreshedAt: null, baseError: '' };

const labels = {
  en: { title: 'Business Operations Overview', subtitle: 'A live view of business activity and items that need attention.', today: 'Today', days7: '7 days', days30: '30 days', days90: '90 days', custom: 'Custom', from: 'From', to: 'To', refresh: 'Refresh', refreshed: 'Last successful refresh', active: 'Active business records', unknown: 'Unknown', conversations: 'Total conversations', requests: 'New project requests', projects: 'Active projects', orders: 'Order requests', customers: 'Unique contacts', aiRate: 'AI resolution rate', response: 'Average response time', conversion: 'Conversion rate', current: 'Current state', new: 'new in period', pending: 'awaiting review', overdue: 'overdue', unavailable: 'Not available', action: 'Action required', clear: 'No urgent items need attention.', trends: 'Business activity trends', trendsDesc: 'Dated conversations, project inquiries, and order requests.', performance: 'Project & order performance', performanceDesc: 'Project status counts; order records are not available.', handling: 'Conversation handling', handlingDesc: 'Saved handling statuses; these do not identify resolution ownership.', requestsStatus: 'Request status distribution', requestsDesc: 'Project inquiries and sales leads shown as separate sources.', projectSummary: 'Project management', aiSummary: 'AI sales agent', feed: 'Business activity', catalog: 'Products & orders', readiness: 'Operational readiness', quick: 'Quick actions', inbox: 'Open Inbox', createProject: 'Create Project', reviewRequests: 'Review Project Requests', reviewOrders: 'Review Orders', manageAI: 'Manage AI Agent', addProduct: 'Add Product', knowledge: 'Knowledge Base', analytics: 'View Analytics', noData: 'No records in this period.', loading: 'Loading live business data…', retry: 'Retry', allProjects: 'All projects', completed: 'Completed', activeStatus: 'In progress', attention: 'Needs attention', scheduled: 'Delivery', noProjects: 'No project records available.', bot: 'AI automation setting', instagram: 'Instagram connection', connected: 'Connected', disconnected: 'Disconnected', botEnabled: 'Enabled', botDisabled: 'Disabled', unknownStatus: 'Not connected to a verified status source', stock: 'Out of stock', productsTotal: 'Products in catalog', ordersUnavailable: 'No order records are available in the current backend.', aiUnavailable: 'The current records do not identify conversations resolved by AI.', responseUnavailable: 'Message timestamps or customer-response links are insufficient.', conversionUnavailable: 'No confirmed outcome linked to eligible leads is available.', ordersDataUnavailable: 'The current backend has no order-request records.', sourceNote: 'Some sources could not be loaded:', partial: 'Partial data', full: 'All available sources loaded', refreshFailed: 'Overview data could not be loaded.', periodCompare: 'vs previous period', noHistory: 'No verified history', todayDate: 'Today', kbUnavailable: 'Knowledge entries are currently stored only in client memory.', teamUnavailable: 'No operational team roster or assignment API is available.', projectRequests: 'Project inquiries', salesLeads: 'Sales leads', projectsActive: 'active', nothing: 'No activity yet.', inquiriesOnly: 'inquiries', conv: 'conversations', order: 'orders', noChange: 'No prior period data', customInvalid: 'Choose a valid date range.', projectAttention: 'Projects needing attention', upcoming: 'Upcoming delivery', available: 'Available', status: 'Status' },
  ru: { title: 'Обзор бизнес-операций', subtitle: 'Текущая активность и задачи, требующие внимания.', today: 'Сегодня', days7: '7 дней', days30: '30 дней', days90: '90 дней', custom: 'Период', from: 'С', to: 'По', refresh: 'Обновить', refreshed: 'Последнее успешное обновление', active: 'Активные бизнесы', unknown: 'Неизвестно', conversations: 'Всего диалогов', requests: 'Новые заявки на проекты', projects: 'Активные проекты', orders: 'Заявки на заказы', customers: 'Уникальные контакты', aiRate: 'Решение ИИ', response: 'Среднее время ответа', conversion: 'Конверсия', current: 'Сейчас', new: 'за период', pending: 'ожидают проверки', overdue: 'с просрочкой', unavailable: 'Нет данных', action: 'Требуют внимания', clear: 'Срочных задач нет.', trends: 'Динамика активности', trendsDesc: 'Диалоги, заявки на проекты и заказы с подтверждёнными датами.', performance: 'Проекты и заказы', performanceDesc: 'Статусы проектов; данные заказов недоступны.', handling: 'Обработка диалогов', handlingDesc: 'Сохранённые статусы обработки, не подтверждающие результат.', requestsStatus: 'Статусы обращений', requestsDesc: 'Заявки на проекты и продажи показаны отдельно.', projectSummary: 'Управление проектами', aiSummary: 'ИИ-продажи', feed: 'Активность бизнеса', catalog: 'Товары и заказы', readiness: 'Готовность операций', quick: 'Быстрые действия', inbox: 'Открыть входящие', createProject: 'Создать проект', reviewRequests: 'Проверить заявки', reviewOrders: 'Проверить заказы', manageAI: 'Настроить ИИ-агента', addProduct: 'Добавить товар', knowledge: 'База знаний', analytics: 'Аналитика', noData: 'За период записей нет.', loading: 'Загрузка бизнес-данных…', retry: 'Повторить', allProjects: 'Все проекты', completed: 'Завершено', activeStatus: 'В работе', attention: 'Требует внимания', scheduled: 'Срок', noProjects: 'Данные проектов недоступны.', bot: 'Настройка автоматизации ИИ', instagram: 'Подключение Instagram', connected: 'Подключено', disconnected: 'Отключено', botEnabled: 'Включено', botDisabled: 'Выключено', unknownStatus: 'Нет проверенного источника статуса подключения', stock: 'Нет на складе', productsTotal: 'Товаров в каталоге', ordersUnavailable: 'В текущем сервере нет записей заказов.', aiUnavailable: 'Записи не указывают, какие диалоги решил ИИ.', responseUnavailable: 'Недостаточно временных меток или связей ответов.', conversionUnavailable: 'Нет подтверждённых результатов, связанных с лидами.', ordersDataUnavailable: 'В текущем сервере нет данных заказов.', sourceNote: 'Не удалось загрузить источники:', partial: 'Частичные данные', full: 'Доступные источники загружены', refreshFailed: 'Не удалось загрузить обзор.', periodCompare: 'к предыдущему периоду', noHistory: 'Нет подтверждённой истории', todayDate: 'Сегодня', kbUnavailable: 'База знаний хранится только в памяти браузера.', teamUnavailable: 'Нет API состава команды и назначений.', projectRequests: 'Заявки на проекты', salesLeads: 'Лиды продаж', projectsActive: 'активных', nothing: 'Активности пока нет.', inquiriesOnly: 'заявки', conv: 'диалоги', order: 'заказы', noChange: 'Нет данных за прошлый период', customInvalid: 'Выберите корректный период.', projectAttention: 'Проекты с проблемами', upcoming: 'Ближайшая сдача', available: 'Доступно', status: 'Статус' },
  uz: { title: 'Biznes faoliyati sharhi', subtitle: 'Biznes faolligi va e’tibor talab qiladigan ishlar.', today: 'Bugun', days7: '7 kun', days30: '30 kun', days90: '90 kun', custom: 'Maxsus', from: 'Dan', to: 'Gacha', refresh: 'Yangilash', refreshed: 'Oxirgi muvaffaqiyatli yangilanish', active: 'Faol bizneslar', unknown: 'Noma’lum', conversations: 'Jami suhbatlar', requests: 'Yangi loyiha so‘rovlari', projects: 'Faol loyihalar', orders: 'Buyurtma so‘rovlari', customers: 'Noyob kontaktlar', aiRate: 'AI yechim darajasi', response: 'O‘rtacha javob vaqti', conversion: 'Konversiya', current: 'Joriy', new: 'davrda yangi', pending: 'ko‘rib chiqilmoqda', overdue: 'muddati o‘tgan', unavailable: 'Ma’lumot yo‘q', action: 'E’tibor kerak', clear: 'Shoshilinch ishlar yo‘q.', trends: 'Biznes faolligi', trendsDesc: 'Sanasi mavjud suhbatlar, loyiha va buyurtma so‘rovlari.', performance: 'Loyiha va buyurtmalar', performanceDesc: 'Loyiha holatlari; buyurtma yozuvlari mavjud emas.', handling: 'Suhbatlarni qayta ishlash', handlingDesc: 'Saqlangan holatlar, yechim egasini tasdiqlamaydi.', requestsStatus: 'So‘rovlar holati', requestsDesc: 'Loyiha va savdo so‘rovlari alohida ko‘rsatilgan.', projectSummary: 'Loyiha boshqaruvi', aiSummary: 'AI savdo agenti', feed: 'Biznes faolligi', catalog: 'Mahsulotlar va buyurtmalar', readiness: 'Operatsion tayyorgarlik', quick: 'Tezkor amallar', inbox: 'Xabarlarni ochish', createProject: 'Loyiha yaratish', reviewRequests: 'So‘rovlarni ko‘rish', reviewOrders: 'Buyurtmalarni ko‘rish', manageAI: 'AI agentni boshqarish', addProduct: 'Mahsulot qo‘shish', knowledge: 'Bilimlar bazasi', analytics: 'Tahlillar', noData: 'Bu davrda yozuvlar yo‘q.', loading: 'Biznes ma’lumotlari yuklanmoqda…', retry: 'Qayta urinish', allProjects: 'Barcha loyihalar', completed: 'Yakunlangan', activeStatus: 'Jarayonda', attention: 'E’tibor kerak', scheduled: 'Muddat', noProjects: 'Loyiha yozuvlari mavjud emas.', bot: 'AI avtomatlashtirish sozlamasi', instagram: 'Instagram ulanishi', connected: 'Ulangan', disconnected: 'Uzilgan', botEnabled: 'Yoqilgan', botDisabled: 'O‘chirilgan', unknownStatus: 'Tasdiqlangan ulanish holati manbasi yo‘q', stock: 'Omborda yo‘q', productsTotal: 'Katalogdagi mahsulotlar', ordersUnavailable: 'Joriy backendda buyurtma yozuvlari yo‘q.', aiUnavailable: 'Yozuvlarda AI yechgan suhbatlar belgilanmagan.', responseUnavailable: 'Javob vaqtlarini o‘lchash uchun ma’lumot yetarli emas.', conversionUnavailable: 'Lidlar bilan bog‘langan tasdiqlangan natija yo‘q.', ordersDataUnavailable: 'Joriy backendda buyurtma ma’lumotlari yo‘q.', sourceNote: 'Manbalarni yuklab bo‘lmadi:', partial: 'Qisman ma’lumot', full: 'Mavjud manbalar yuklandi', refreshFailed: 'Umumiy ma’lumotlarni yuklab bo‘lmadi.', periodCompare: 'oldingi davrga nisbatan', noHistory: 'Tasdiqlangan tarix yo‘q', todayDate: 'Bugun', customInvalid: 'To‘g‘ri sanalar oralig‘ini tanlang.', projectRequests: 'Loyiha so‘rovlari', salesLeads: 'Savdo lidlari', projectsActive: 'faol', nothing: 'Hozircha faollik yo‘q.', inquiriesOnly: 'so‘rovlar', conv: 'suhbatlar', order: 'buyurtmalar', noChange: 'Oldingi davr ma’lumoti yo‘q', projectAttention: 'E’tibor talab qilgan loyihalar', upcoming: 'Yaqin muddat', available: 'Mavjud', status: 'Holat' },
};

function text(language: string) { return labels[(language in labels ? language : 'en') as keyof typeof labels]; }

function dayKey(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isoDay(date: Date) { return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())).toISOString().slice(0, 10); }

function formatDate(value: unknown, language: string) {
  const day = dayKey(value);
  if (!day) return '—';
  return new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(`${day}T12:00:00`));
}

function formatUpdated(value: number | null, language: string) {
  if (!value) return '—';
  return new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }).format(value);
}

async function request<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include', cache: 'no-store', signal });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error((data as { error?: string }).error || `Request failed (${response.status})`);
  return data as T;
}

function usePeriod(range: Range, from: string, to: string) {
  return useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    end.setHours(23, 59, 59, 999);
    if (range === 'today') start.setHours(0, 0, 0, 0);
    else if (range === 'custom') {
      if (!from || !to || from > to) return null;
      const customStart = new Date(`${from}T00:00:00`);
      const customEnd = new Date(`${to}T23:59:59.999`);
      return { start: customStart, end: customEnd, days: countCalendarDays(isoDay(customStart), isoDay(customEnd)) || 1 };
    } else start.setDate(start.getDate() - Number(range) + 1);
    start.setHours(0, 0, 0, 0);
    return { start, end, days: countCalendarDays(isoDay(start), isoDay(end)) || 1 };
  }, [range, from, to]);
}

function inRange(value: unknown, period: { start: Date; end: Date } | null) {
  const day = dayKey(value);
  return Boolean(day && period && new Date(`${day}T12:00:00`) >= period.start && new Date(`${day}T12:00:00`) <= period.end);
}

function MetricCard({ title, value, note, icon: Icon, href, tip, tone = 'cyan' }: { title: string; value: string; note: string; icon: React.ElementType; href: string; tip: string; tone?: string }) {
  const toneClass = tone === 'rose' ? 'text-rose-300 bg-rose-500/10' : tone === 'amber' ? 'text-amber-300 bg-amber-500/10' : tone === 'emerald' ? 'text-emerald-300 bg-emerald-500/10' : tone === 'purple' ? 'text-purple-300 bg-purple-500/10' : 'text-cyan-300 bg-cyan-500/10';
  return <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('platform-navigate', { detail: href }))} title={tip} className="min-w-0 rounded-xl border border-slate-800 bg-slate-900/75 p-3 text-left transition hover:border-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-400"><span className="flex items-start justify-between gap-2"><span className="text-[11px] font-medium text-slate-400">{title}</span><Icon className={`h-4 w-4 shrink-0 rounded-md p-0.5 ${toneClass}`} aria-hidden="true"/></span><span className="mt-2 block truncate text-2xl font-semibold tabular-nums tracking-tight text-white">{value}</span><span className="mt-1 block min-h-4 text-[10px] text-slate-500">{note}</span></button>;
}

function Panel({ title, description, children, action }: { title: string; description?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return <section className="rounded-2xl border border-slate-800 bg-slate-900/65 p-4"><header className="mb-3 flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-sm font-semibold text-white">{title}</h3>{description && <p className="mt-0.5 text-[10px] leading-relaxed text-slate-500">{description}</p>}</div>{action}</header>{children}</section>;
}

function EmptyState({ label }: { label: string }) {
  return <div className="flex h-[210px] items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">{label}</div>;
}

function Bars({ rows, empty }: { rows: Array<{ label: string; count: number; color: string; title?: string }>; empty: string }) {
  const max = Math.max(1, ...rows.map((row) => row.count));
  if (!rows.length || rows.every((row) => row.count === 0)) return <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-500">{empty}</div>;
  return <div className="space-y-2.5">{rows.map((row) => <div key={row.label} title={row.title || `${row.label}: ${row.count}`}><div className="mb-1 flex items-center justify-between gap-3 text-[11px]"><span className="text-slate-300">{row.label}</span><b className="tabular-nums text-white">{row.count}</b></div><div className="h-1.5 rounded-full bg-slate-800"><div className="h-1.5 rounded-full" style={{ width: `${row.count ? Math.max(3, row.count / max * 100) : 0}%`, backgroundColor: row.color }}/></div></div>)}</div>;
}

function ActivityLineChart({ events, inquiries, period, language, t }: { events: Conversation[]; inquiries: ProjectRequest[]; period: { start: Date; end: Date; days: number } | null; language: string; t: ReturnType<typeof text> }) {
  if (!period) return <p className="py-16 text-center text-xs text-slate-500">{t.customInvalid}</p>;
  const validConversations = events.filter((item) => inRange(item.created_at, period));
  const validInquiries = inquiries.filter((item) => inRange(item.createdAt, period));
  if (!validConversations.length && !validInquiries.length) return <div className="flex h-[210px] items-center justify-center text-xs text-slate-500">{t.noData}</div>;
  const byDate = new Map<string, { conversations: number; inquiries: number }>();
  const end = new Date(period.end); const count = period.days;
  const first = new Date(end); first.setDate(first.getDate() - count + 1); first.setHours(0, 0, 0, 0);
  for (let date = new Date(first); date <= end; date.setDate(date.getDate() + 1)) byDate.set(isoDay(date), { conversations: 0, inquiries: 0 });
  for (const event of validConversations) { const day = dayKey(event.created_at); if (day && byDate.has(day)) byDate.get(day)!.conversations += 1; }
  for (const item of validInquiries) { const day = dayKey(item.createdAt); if (day && byDate.has(day)) byDate.get(day)!.inquiries += 1; }
  const points = [...byDate.entries()];
  const max = Math.max(1, ...points.flatMap(([, point]) => [point.conversations, point.inquiries]));
  const w = 560; const h = 190; const left = 34; const right = 8; const top = 10; const bottom = 28;
  const x = (index: number) => left + (points.length <= 1 ? 0 : index / (points.length - 1) * (w - left - right));
  const y = (value: number) => top + (1 - value / max) * (h - top - bottom);
  const path = (key: 'conversations' | 'inquiries') => points.map(([, point], index) => `${index ? 'L' : 'M'} ${x(index)} ${y(point[key])}`).join(' ');
  const ticks = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  return <div className="w-full overflow-hidden"><svg viewBox={`0 0 ${w} ${h}`} className="h-[210px] w-full" role="img" aria-label={`${t.trends}: ${validConversations.length} conversations and ${validInquiries.length} project inquiries`}>
    {[0, Math.ceil(max / 2), max].filter((item, index, all) => all.indexOf(item) === index).map((value) => <g key={value}><line x1={left} x2={w - right} y1={y(value)} y2={y(value)} stroke="#334155" strokeOpacity=".6"/><text x={left - 7} y={y(value) + 3} textAnchor="end" fill="#94a3b8" fontSize="9">{value}</text></g>)}
    {ticks.map((index) => <text key={index} x={x(index)} y={h - 7} textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'} fill="#94a3b8" fontSize="9">{new Intl.DateTimeFormat(language, { month: 'short', day: 'numeric' }).format(new Date(`${points[index]?.[0]}T12:00:00`))}</text>)}
    <path d={path('conversations')} fill="none" stroke="#38bdf8" strokeWidth="2"/>{validInquiries.length > 0 && <path d={path('inquiries')} fill="none" stroke="#a78bfa" strokeWidth="2"/>}
    {points.map(([date, value]) => <g key={date}><circle cx={x(points.findIndex(([d]) => d === date))} cy={y(value.conversations)} r="3" fill="#38bdf8"><title>{`${date}: ${value.conversations} ${t.conv}`}</title></circle>{validInquiries.length > 0 && <circle cx={x(points.findIndex(([d]) => d === date))} cy={y(value.inquiries)} r="3" fill="#a78bfa"><title>{`${date}: ${value.inquiries} ${t.inquiriesOnly}`}</title></circle>}</g>)}
  </svg><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-slate-400"><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-sky-400"/>{t.conv} ({validConversations.length})</span><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-violet-400"/>{t.projectRequests} ({validInquiries.length})</span><span className="text-slate-600">Orders: {t.unavailable}</span></div></div>;
}

function Donut({ rows, total, center, empty }: { rows: Array<{ label: string; count: number; color: string }>; total: number; center: string; empty: string }) {
  if (!total) return <div className="flex h-[210px] items-center justify-center text-center text-xs text-slate-500">{empty}</div>;
  const circumference = 2 * Math.PI * 43;
  let offset = 0;
  return <div className="flex min-h-[210px] flex-col items-center justify-center gap-3 sm:flex-row sm:gap-6"><div className="relative h-36 w-36 shrink-0"><svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={`${total} total. ${rows.map((row) => `${row.label}: ${row.count}`).join(', ')}`}><circle cx="50" cy="50" r="43" fill="none" stroke="#1e293b" strokeWidth="12"/>{rows.map((row) => { const len = row.count / total * circumference; const dash = Math.max(0, len - 1); const prev = offset; offset += len; return <circle key={row.label} cx="50" cy="50" r="43" fill="none" stroke={row.color} strokeWidth="12" strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={-prev}><title>{`${row.label}: ${row.count} (${(row.count / total * 100).toFixed(1)}%)`}</title></circle>; })}</svg><div className="absolute inset-0 flex flex-col items-center justify-center"><strong className="text-xl tabular-nums text-white">{total}</strong><span className="text-[9px] text-slate-500">{center}</span></div></div><ul className="w-full max-w-[220px] space-y-2">{rows.map((row) => <li key={row.label} className="flex items-center justify-between gap-2 text-[11px]" title={`${row.label}: ${row.count} of ${total}`}><span className="flex items-center gap-2 text-slate-300"><i className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: row.color }}/>{row.label}</span><b className="tabular-nums text-white">{row.count} <span className="font-normal text-slate-500">({(row.count / total * 100).toFixed(1)}%)</span></b></li>)}</ul></div>;
}

export const OverviewView: React.FC<{ onNavigateTab: (tab: string) => void }> = ({ onNavigateTab }) => {
  const { language } = useLanguage();
  const { projectRequests, projectRequestsLoadStatus } = usePlatform();
  const t = text(language);
  const [data, setData] = useState<Data>(EMPTY_DATA);
  const [range, setRange] = useState<Range>('7');
  const [from, setFrom] = useState(isoDay(new Date(Date.now() - 6 * 86_400_000)));
  const [to, setTo] = useState(isoDay(new Date()));
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [loadError, setLoadError] = useState('');
  const running = useRef(false);
  const period = usePeriod(range, from, to);

  const refresh = useCallback(async (signal: AbortSignal) => {
    if (running.current) return;
    running.current = true; setRefreshing(true);
    try {
      const [businessesResult, projectsResult] = await Promise.allSettled([
        request<Business[]>('/api/businesses', signal),
        request<{ projects?: Project[] }>('/api/admin/client-projects', signal),
      ]);
      if (businessesResult.status === 'rejected') throw businessesResult.reason;
      const businesses = businessesResult.value;
      const settled = await Promise.all(businesses.map(async (business) => {
        const [conversations, leads, products] = await Promise.allSettled([
          request<{ conversations: Conversation[] }>(`/api/businesses/${encodeURIComponent(business.id)}/conversations`, signal),
          request<Lead[]>(`/api/businesses/${encodeURIComponent(business.id)}/leads`, signal),
          request<Product[]>(`/api/businesses/${encodeURIComponent(business.id)}/products`, signal),
        ]);
        return { business, conversations, leads, products };
      }));
      const allConversations: Conversation[] = []; const allLeads: Lead[] = []; const allProducts: Product[] = []; const errors: string[] = [];
      for (const result of settled) {
        if (result.conversations.status === 'fulfilled') allConversations.push(...(result.conversations.value.conversations || [])); else errors.push(`Conversations · ${result.business.name}`);
        if (result.leads.status === 'fulfilled') allLeads.push(...result.leads.value); else errors.push(`Leads · ${result.business.name}`);
        if (result.products.status === 'fulfilled') allProducts.push(...result.products.value); else errors.push(`Products · ${result.business.name}`);
      }
      let projects: Project[] = [];
      if (projectsResult.status === 'fulfilled') projects = projectsResult.value.projects || [];
      else errors.push('Project Management');
      if (signal.aborted) return;
      setData({ businesses, conversations: allConversations, leads: allLeads, products: allProducts, projects, sourceErrors: errors, refreshedAt: Date.now(), baseError: '' });
      setLastUpdated(Date.now()); setLoadError('');
    } catch (error) {
      if (!signal.aborted) setLoadError(error instanceof Error ? error.message : t.refreshFailed);
    } finally { running.current = false; if (!signal.aborted) { setLoading(false); setRefreshing(false); } }
  }, [t.refreshFailed]);

  useEffect(() => {
    const controller = new AbortController();
    const load = () => { if (document.visibilityState === 'visible') void refresh(controller.signal); };
    load(); const interval = window.setInterval(load, 60_000); window.addEventListener('focus', load);
    return () => { controller.abort(); window.clearInterval(interval); window.removeEventListener('focus', load); };
  }, [refresh]);
  useEffect(() => { const listener = (event: Event) => onNavigateTab((event as CustomEvent<string>).detail); window.addEventListener('platform-navigate', listener); return () => window.removeEventListener('platform-navigate', listener); }, [onNavigateTab]);

  const visibleConversations = useMemo(() => data.conversations.filter((item) => inRange(item.created_at, period)), [data.conversations, period]);
  const visibleLeads = useMemo(() => data.leads.filter((item) => inRange(item.created_at, period)), [data.leads, period]);
  const requestDataReady = projectRequestsLoadStatus === 'ready';
  const visibleRequests = useMemo(() => requestDataReady ? (projectRequests as ProjectRequest[]).filter((item) => inRange(item.createdAt, period)) : [], [projectRequests, projectRequestsLoadStatus, requestDataReady, period]);
  const previousPeriod = useMemo(() => period ? { start: new Date(period.start.getTime() - period.days * 86_400_000), end: new Date(period.start.getTime() - 1), days: period.days } : null, [period]);
  const previousConversations = data.conversations.filter((item) => inRange(item.created_at, previousPeriod)).length;
  const previousRequests = requestDataReady ? (projectRequests as ProjectRequest[]).filter((item) => inRange(item.createdAt, previousPeriod)).length : 0;
  const uniqueContacts = useMemo(() => {
    if (!period) return { activeContacts: 0, newlyAcquired: 0 };
    return calculateUniqueContactCounts(data.conversations, data.leads, isoDay(period.start), isoDay(period.end));
  }, [data.conversations, data.leads, period]);
  const newContacts = useMemo(() => {
    return uniqueContacts.newlyAcquired;
  }, [uniqueContacts]);
  const pendingRequests = requestDataReady ? (projectRequests as ProjectRequest[]).filter((item) => ['new', 'review'].includes(item.status)).length : 0;
  const activeProjects = data.projects.filter((item) => !['completed', 'cancelled'].includes(item.status));
  const todayKey = isoDay(new Date());
  const overdueProjects = activeProjects.filter((item) => dayKey(item.targetCompletionDate) && dayKey(item.targetCompletionDate)! < todayKey);
  const overdueTaskCount = data.projects.reduce((sum, project) => sum + (project.tasks || []).filter((task) => task.status !== 'completed' && dayKey(task.dueDate) && dayKey(task.dueDate)! < todayKey).length, 0);
  const overdueMilestoneCount = data.projects.reduce((sum, project) => sum + (project.milestones || []).filter((milestone) => milestone.status !== 'completed' && dayKey(milestone.dueDate) && dayKey(milestone.dueDate)! < todayKey).length, 0);
  const projectApprovals = data.projects.flatMap((project) => (project.approvals || []).filter((approval) => approval.status === 'pending').map((approval) => ({ ...approval, project })));
  const projectFeedback = data.projects.flatMap((project) => (project.feedback || []).filter((item) => ['new', 'open', 'pending'].includes(item.status)).map((item) => ({ ...item, project })));
  const humanIntervention = visibleConversations.filter((item) => ['human_takeover', 'needs_follow_up'].includes(item.status));
  const periodOrderCount = null;
  const aiRate = null;
  const avgResponse = useMemo(() => {
    const intervals: number[] = [];
    for (const conversation of data.conversations) {
      const messages = [...(conversation.messages || [])].sort((a, b) => Date.parse(a.created_at || '') - Date.parse(b.created_at || ''));
      for (let index = 0; index < messages.length; index += 1) {
        if (messages[index].role !== 'customer') continue;
        const following = messages.slice(index + 1);
        const nextCustomer = following.findIndex((message) => message.role === 'customer');
        const candidates = nextCustomer < 0 ? following : following.slice(0, nextCustomer);
        const next = candidates.find((message) => ['ai', 'human'].includes(message.role));
        const start = Date.parse(messages[index].created_at || ''); const end = Date.parse(next?.created_at || '');
        if (Number.isFinite(start) && Number.isFinite(end) && end >= start && inRange(next?.created_at, period)) intervals.push(end - start);
      }
    }
    return intervals.length ? Math.round(intervals.reduce((sum, value) => sum + value, 0) / intervals.length / 1000) : null;
  }, [data.conversations, period]);
  const activity = useMemo(() => {
    const events: FeedEvent[] = [];
    for (const conversation of data.conversations) {
      for (const message of conversation.messages || []) {
        const date = Date.parse(message.created_at || ''); if (!Number.isFinite(date)) continue;
        events.push({ id: `message-${message.id}`, date, title: message.role === 'customer' ? 'Incoming customer message' : message.role === 'ai' ? 'AI response' : 'Team response', detail: conversation.customer_name || 'Customer', tab: 'inbox', tone: message.role === 'ai' ? 'text-purple-300' : message.role === 'human' ? 'text-amber-300' : 'text-cyan-300', Icon: message.role === 'ai' ? Bot : MessageSquare });
      }
    }
    for (const request of visibleRequests) { const date = Date.parse(request.createdAt); if (Number.isFinite(date)) events.push({ id: `request-${request.id}`, date, title: 'New project inquiry', detail: request.businessName || request.name || 'Project request', tab: 'requests', tone: 'text-violet-300', Icon: FolderKanban }); }
    for (const project of data.projects) {
      for (const event of project.activity || []) { const date = Date.parse(event.createdAt || event.created_at || ''); if (Number.isFinite(date)) events.push({ id: `activity-${event.id}`, date, title: String(event.eventType || event.event_type || 'Project activity').replaceAll('_', ' '), detail: project.title, tab: 'project-management', tone: 'text-emerald-300', Icon: Activity }); }
    }
    return events.sort((a, b) => b.date - a.date).slice(0, 10);
  }, [data.conversations, data.projects, visibleRequests]);
  const previousChange = (current: number, previous: number) => {
    const change = calculatePercentChange(current, previous);
    return change === null ? t.noChange : `${change > 0 ? '+' : ''}${change}% ${t.periodCompare}`;
  };
  const projectRows = [...activeProjects].sort((a, b) => {
    const score = (project: Project) => (overdueProjects.some((item) => item.id === project.id) ? 4 : 0) + (['blocked', 'delayed'].includes(project.status) ? 3 : 0) + (projectApprovals.some((item) => item.project.id === project.id) ? 2 : 0);
    const priority = score(b) - score(a);
    if (priority) return priority;
    const aDate = dayKey(a.estimatedCompletionDate || a.targetCompletionDate) || '9999-12-31';
    const bDate = dayKey(b.estimatedCompletionDate || b.targetCompletionDate) || '9999-12-31';
    return aDate.localeCompare(bDate);
  }).slice(0, 5);
  const periodConversations = visibleConversations.length;
  const conversationsAvailable = !data.sourceErrors.some((source) => source.startsWith('Conversations'));
  const leadsAvailable = !data.sourceErrors.some((source) => source.startsWith('Leads'));
  const productsAvailable = !data.sourceErrors.some((source) => source.startsWith('Products'));
  const projectsAvailable = !data.sourceErrors.includes('Project Management');
  const chartStatusCounts = (items: Array<{ status: string }>, statuses: string[]) => statuses.map((status) => ({ label: status.replaceAll('_', ' '), count: items.filter((item) => item.status === status).length, color: status === 'completed' || status === 'qualified' ? '#34d399' : status === 'new' ? '#38bdf8' : status === 'blocked' ? '#fb7185' : '#a78bfa' }));
  const conversationCounts = classifyConversationHandling(visibleConversations);
  const conversationStates = [
    { label: 'Human takeover', count: conversationCounts.humanTakeover, color: '#fbbf24' },
    { label: 'AI enabled', count: conversationCounts.aiEnabled, color: '#a78bfa' },
    { label: 'Other status', count: conversationCounts.other, color: '#64748b' },
  ];
  const businessActive = data.businesses.filter((business) => business.status === 'active').length;
  const topStock = data.products.filter((product) => Number(product.stock) === 0).length;
  const newFeedEvents = activity.slice(0, 8);
  const go = (tab: string) => onNavigateTab(tab);

  const quickActions = [
    { label: t.inbox, tab: 'inbox', Icon: MessageSquare }, { label: t.createProject, tab: 'project-management', Icon: FolderKanban },
    { label: t.reviewRequests, tab: 'requests', Icon: ListTodo }, { label: t.reviewOrders, tab: 'orders', Icon: ShoppingBag },
    { label: t.manageAI, tab: 'sales-agent', Icon: Bot }, { label: t.addProduct, tab: 'products', Icon: Package },
    { label: t.knowledge, tab: 'knowledge', Icon: Database }, { label: t.analytics, tab: 'analytics', Icon: BarChart3 },
  ];

  if (loading && !data.refreshedAt) return <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-400"><RefreshCw className="h-4 w-4 animate-spin"/>{t.loading}</div>;

  return <main className="space-y-4 pb-5">
    <header className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h1 className="text-lg font-bold tracking-tight text-white sm:text-xl">{t.title}</h1><span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950/60 px-2 py-1 text-[10px] text-slate-300"><i className={`h-1.5 w-1.5 rounded-full ${data.businesses.length && businessActive ? 'bg-emerald-400' : 'bg-slate-500'}`}/>{data.businesses.length ? `${businessActive}/${data.businesses.length} ${t.active}` : t.unknown}</span></div><p className="mt-1 text-xs text-slate-400">{t.subtitle}</p><p className="mt-1 text-[10px] text-slate-500">{t.refreshed}: {formatUpdated(lastUpdated, language)} · {data.sourceErrors.length ? t.partial : t.full}</p></div><div className="flex flex-wrap items-end gap-2"><label className="text-[10px] text-slate-500">Date range<select value={range} onChange={(event) => setRange(event.target.value as Range)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200"><option value="today">{t.today}</option><option value="7">{t.days7}</option><option value="30">{t.days30}</option><option value="90">{t.days90}</option><option value="custom">{t.custom}</option></select></label>{range === 'custom' && <div className="flex gap-1.5"><label className="text-[10px] text-slate-500">{t.from}<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"/></label><label className="text-[10px] text-slate-500">{t.to}<input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"/></label></div>}<button type="button" disabled={refreshing} onClick={() => { const controller = new AbortController(); void refresh(controller.signal); }} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60"><RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}/>{t.refresh}</button></div></div>{loadError && <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-rose-900/60 bg-rose-950/30 p-2.5 text-xs text-rose-200">{loadError}<button type="button" onClick={() => { const controller = new AbortController(); void refresh(controller.signal); }} className="underline">{t.retry}</button></div>}{data.sourceErrors.length > 0 && <p className="mt-2 text-[10px] text-amber-300">{t.sourceNote} {data.sourceErrors.join(', ')}</p>}</header>

    {projectRequestsLoadStatus === 'error' && <p role="status" className="rounded-xl border border-amber-900/50 bg-amber-950/20 p-2.5 text-xs text-amber-200">Project request feed unavailable; request-related metrics are incomplete.</p>}

    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
      <MetricCard title={t.conversations} value={conversationsAvailable ? String(periodConversations) : t.unavailable} note={conversationsAvailable ? previousChange(periodConversations, previousConversations) : t.partial} icon={MessageSquare} href="inbox" tip="Conversations created during the selected date range; incomplete dates are excluded."/>
      <MetricCard title={t.requests} value={requestDataReady ? String(visibleRequests.length) : t.unavailable} note={requestDataReady ? `${pendingRequests} ${t.pending} · ${previousChange(visibleRequests.length, previousRequests)}` : 'Project request data is not available'} icon={FolderKanban} href="requests" tip="Project inquiries created during the selected range. Review count includes new and review statuses." tone="purple"/>
      <MetricCard title={t.projects} value={projectsAvailable ? String(activeProjects.length) : t.unavailable} note={projectsAvailable ? `${overdueProjects.length} ${t.overdue}` : t.partial} icon={Activity} href="project-management" tip="Current project state; not restricted by date range." tone={overdueProjects.length ? 'amber' : 'emerald'}/>
      <MetricCard title={t.orders} value={t.unavailable} note={t.ordersDataUnavailable} icon={ShoppingBag} href="orders" tip={t.ordersDataUnavailable} tone="amber"/>
      <MetricCard title={t.customers} value={String(uniqueContacts.activeContacts)} note={`${newContacts} new with verified identity`} icon={Users} href="customers" tip="Unique contact identifiers across saved conversations and leads. Name-only records are excluded."/>
      <MetricCard title={t.aiRate} value={aiRate === null || !conversationsAvailable ? t.unavailable : `${aiRate}%`} note={t.aiUnavailable} icon={Bot} href="sales-agent" tip={t.aiUnavailable} tone="purple"/>
      <MetricCard title={t.response} value={avgResponse === null || !conversationsAvailable ? t.unavailable : `${avgResponse}s`} note={avgResponse === null || !conversationsAvailable ? t.responseUnavailable : 'Mean customer-to-next-operator-or-AI response'} icon={Clock3} href="inbox" tip="Calculated from ordered customer and response message timestamps in the selected range."/>
      <MetricCard title={t.conversion} value={t.unavailable} note={t.conversionUnavailable} icon={BarChart3} href="analytics" tip={t.conversionUnavailable} tone="amber"/>
    </div>

    <div className="grid gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(280px,0.8fr)]">
      <Panel title={t.action} description="Open the relevant workspace to review each item."><div className="grid gap-2 sm:grid-cols-2">
        {[{ label: 'Human intervention conversations', count: humanIntervention.length, tab: 'inbox', Icon: MessageSquare, tone: 'amber' }, { label: 'Project inquiries awaiting review', count: pendingRequests, tab: 'requests', Icon: FolderKanban, tone: pendingRequests ? 'amber' : 'slate' }, { label: t.overdue, count: overdueProjects.length, tab: 'project-management', Icon: CalendarDays, tone: overdueProjects.length ? 'rose' : 'slate' }, { label: 'Overdue milestones', count: overdueMilestoneCount, tab: 'project-management', Icon: CalendarDays, tone: overdueMilestoneCount ? 'rose' : 'slate' }, { label: 'Overdue tasks', count: overdueTaskCount, tab: 'project-management', Icon: ListTodo, tone: overdueTaskCount ? 'rose' : 'slate' }, { label: 'Pending milestone approvals', count: projectApprovals.length, tab: 'project-management', Icon: CheckCircle2, tone: projectApprovals.length ? 'purple' : 'slate' }, { label: 'Unresolved client feedback', count: projectFeedback.length, tab: 'project-management', Icon: AlertTriangle, tone: projectFeedback.length ? 'amber' : 'slate' }].filter((item) => item.count > 0).map((item) => <button type="button" key={item.label} onClick={() => go(item.tab)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-left hover:border-slate-600"><span className="flex min-w-0 items-center gap-2.5"><item.Icon className={`h-4 w-4 shrink-0 ${item.tone === 'rose' ? 'text-rose-300' : item.tone === 'purple' ? 'text-purple-300' : 'text-amber-300'}`}/><span className="text-xs text-slate-200">{item.label}</span></span><b className="text-sm tabular-nums text-white">{item.count}</b></button>)}
        {!humanIntervention.length && !pendingRequests && !overdueProjects.length && !overdueMilestoneCount && !overdueTaskCount && !projectApprovals.length && !projectFeedback.length && <p className="col-span-full rounded-xl border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">{projectRequestsLoadStatus === 'ready' && !data.sourceErrors.length ? t.clear : `${t.partial} · ${t.unavailable}`}</p>}
      </div></Panel>
      <Panel title={t.quick} description="Jump to existing workflows."><div className="grid grid-cols-2 gap-2">{quickActions.map(({ label, tab, Icon }) => <button type="button" key={tab} onClick={() => go(tab)} className="flex min-h-10 items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/40 px-2.5 py-2 text-left text-[10px] font-medium text-slate-300 hover:border-slate-600 hover:text-white"><Icon className="h-3.5 w-3.5 shrink-0 text-cyan-300"/>{label}</button>)}</div></Panel>
    </div>

    <div className="grid items-stretch gap-4 xl:grid-cols-2">
      <Panel title={t.trends} description={t.trendsDesc}>{conversationsAvailable ? <ActivityLineChart events={data.conversations} inquiries={visibleRequests} period={period} language={language} t={t}/> : <EmptyState label={t.unavailable}/>}</Panel>
      <Panel title={t.performance} description={t.performanceDesc}><div className="grid gap-4 sm:grid-cols-2"><div><h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Projects · current state</h4><Bars rows={[
        { label: t.activeStatus, count: activeProjects.filter((project) => project.status === 'in_progress').length, color: '#38bdf8' },
        { label: t.completed, count: data.projects.filter((project) => project.status === 'completed').length, color: '#34d399' },
        { label: t.attention, count: data.projects.filter((project) => ['blocked', 'delayed'].includes(project.status)).length, color: '#fb7185' },
        { label: t.overdue, count: overdueProjects.length, color: '#fbbf24' },
      ]} empty={t.noProjects}/></div><div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 p-4 text-center"><ShoppingBag className="mb-2 h-5 w-5 text-slate-600"/><p className="text-xs text-slate-300">Order performance</p><p className="mt-1 text-[10px] text-slate-500">{t.ordersDataUnavailable}</p></div></div></Panel>
      <Panel title={t.handling} description={t.handlingDesc}>{conversationsAvailable ? <Donut rows={conversationStates} total={periodConversations} center={t.conversations} empty={t.noData}/> : <EmptyState label={t.unavailable}/>}</Panel>
      <Panel title={t.requestsStatus} description={t.requestsDesc}><div className="grid gap-4 sm:grid-cols-2"><div><h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.projectRequests}</h4><Bars rows={requestDataReady ? chartStatusCounts(visibleRequests, ['new', 'review', 'contacted', 'completed']) : []} empty={t.unavailable}/></div><div><h4 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{t.salesLeads}</h4><Bars rows={leadsAvailable ? chartStatusCounts(visibleLeads, ['new', 'contacted', 'qualified']) : []} empty={t.unavailable}/></div></div></Panel>
    </div>

    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title={t.projectSummary} description={`${activeProjects.length} ${t.projectsActive} · ${overdueProjects.length} ${t.overdue}`} action={<button type="button" onClick={() => go('project-management')} className="text-[10px] text-cyan-300 hover:underline">{t.allProjects} <ArrowRight className="inline h-3 w-3"/></button>}>
        {!projectsAvailable ? <p className="py-8 text-center text-xs text-slate-500">{t.unavailable}</p> : !projectRows.length ? <p className="py-8 text-center text-xs text-slate-500">{t.noProjects}</p> : <div className="divide-y divide-slate-800">{projectRows.map((project) => <button key={project.id} onClick={() => go('project-management')} className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-slate-800/30"><span className="min-w-0"><span className="block truncate text-xs font-medium text-white">{project.title}</span><span className="block truncate text-[10px] text-slate-500">{project.companyName} · {project.status.replaceAll('_', ' ')}</span></span><span className="shrink-0 text-right"><b className="block text-xs tabular-nums text-cyan-300">{project.progress?.overallPercentage ?? '—'}{project.progress?.overallPercentage != null ? '%' : ''}</b><span className="text-[9px] text-slate-500">{formatDate(project.estimatedCompletionDate || project.targetCompletionDate, language)}</span></span></button>)}</div>}
      </Panel>
      <Panel title={t.aiSummary} description="Operational counts based on current conversation and business records." action={<button type="button" onClick={() => go('sales-agent')} className="text-[10px] text-cyan-300 hover:underline">Open agent <ArrowRight className="inline h-3 w-3"/></button>}>
        <div className="grid grid-cols-2 gap-2"><InfoCell label="Business records" value={String(data.businesses.length)}/><InfoCell label="Automation enabled" value={`${data.businesses.filter((business) => business.bot_enabled === true || business.bot_enabled === 1).length} / ${data.businesses.length}`}/><InfoCell label="Human intervention" value={String(humanIntervention.length)}/><InfoCell label="AI resolved conversations" value={t.unavailable} detail={t.aiUnavailable}/></div>
      </Panel>
    </div>

    <div className="grid gap-4 xl:grid-cols-3">
      <Panel title={t.customers} description="Unique saved contact identities across conversations and leads."><InfoCell label="Unique known contacts" value={String(uniqueContacts.activeContacts)} detail="Records without stable identity are excluded."/><InfoCell label="New in selected range" value={String(newContacts)}/></Panel>
      <Panel title={t.catalog} description="Inventory-backed catalog records; order requests are not available."><div className="grid grid-cols-2 gap-2"><InfoCell label={t.productsTotal} value={productsAvailable ? String(data.products.length) : t.unavailable}/><InfoCell label={t.stock} value={productsAvailable ? String(topStock) : t.unavailable}/><InfoCell label="Active / inactive" value={t.unavailable} detail="No product active flag is stored."/><InfoCell label="Orders" value={t.unavailable} detail={t.ordersDataUnavailable}/></div></Panel>
      <Panel title={t.readiness} description="Integration, knowledge base, and team status from verified sources only."><div className="space-y-2"><ReadinessRow icon={Instagram} label={t.instagram} value={t.unknownStatus} tone="slate"/><ReadinessRow icon={Zap} label={t.bot} value={data.businesses.length ? `${data.businesses.filter((business) => business.bot_enabled === true || business.bot_enabled === 1).length} enabled` : t.unavailable} tone="cyan"/><ReadinessRow icon={Database} label={t.knowledge} value={t.unavailable} tone="slate"/><ReadinessRow icon={Users} label="Team" value={t.unavailable} tone="slate"/></div></Panel>
    </div>

    <Panel title={t.feed} description="Recent messages and project inquiry activity. Message text is omitted from the overview." action={<button type="button" onClick={() => go('inbox')} className="text-[10px] text-cyan-300 hover:underline">Inbox <ArrowRight className="inline h-3 w-3"/></button>}>
      {!newFeedEvents.length ? <p className="py-6 text-center text-xs text-slate-500">{t.nothing}</p> : <div className="grid gap-x-5 sm:grid-cols-2">{newFeedEvents.map((event) => <button type="button" key={event.id} onClick={() => go(event.tab)} className="flex min-w-0 items-start gap-2.5 border-b border-slate-800/70 py-2.5 text-left hover:bg-slate-800/20"><event.Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${event.tone}`}/><span className="min-w-0 flex-1"><span className="block truncate text-[11px] text-slate-200">{event.title}</span><span className="block truncate text-[10px] text-slate-500">{event.detail}</span></span><time className="shrink-0 text-[9px] text-slate-500">{new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }).format(event.date)}</time></button>)}</div>}
    </Panel>
  </main>;
};

function InfoCell({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-2.5"><p className="text-[10px] text-slate-500">{label}</p><p className="mt-1 text-sm font-semibold text-slate-200">{value}</p>{detail && <p className="mt-1 text-[9px] leading-snug text-slate-600">{detail}</p>}</div>;
}

function ReadinessRow({ icon: Icon, label, value, tone }: { icon: React.ElementType; label: string; value: string; tone: string }) {
  return <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/40 p-2.5"><Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${tone === 'cyan' ? 'text-cyan-300' : 'text-slate-500'}`}/><span className="min-w-0"><span className="block text-[10px] font-medium text-slate-300">{label}</span><span className="block text-[9px] leading-snug text-slate-500">{value}</span></span></div>;
}
