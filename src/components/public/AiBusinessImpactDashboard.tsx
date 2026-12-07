import React, { useMemo, useState } from 'react';
import { BarChart3, Clock3, Coins, UsersRound } from 'lucide-react';
import { Language } from '../../types';

type Props = { language: Language };

const copy = {
  en: {
    eyebrow: 'Interactive planning tool', title: 'Model the potential impact of automation',
    intro: 'Adjust the assumptions to explore an illustrative scenario for your business. These estimates are not measured ZiyoTech customer results or a guarantee.',
    assumptions: 'Your assumptions', visitors: 'Monthly visitors', conversion: 'Current conversion rate',
    order: 'Average order value (UZS)', uplift: 'Illustrative conversion lift', growth: 'Monthly revenue growth assumption',
    response: 'Current response time (minutes)', responseGain: 'Modeled response-time reduction',
    conversations: 'Monthly support conversations', handleTime: 'Manual minutes per conversation', automation: 'Share of work automated',
    hourlyCost: 'Team cost per hour (UZS)', estimate: 'Illustrative estimate', revenue: 'Monthly revenue comparison',
    baseline: 'Current scenario', assisted: 'With modeled AI lift', projection: 'Six-month revenue projection',
    projectionDesc: 'Applies your growth assumption and conversion lift each month.', responseMetric: 'Modeled response time',
    responseDesc: 'Based on the reduction assumption you selected.', savings: 'Potential monthly labor savings',
    savingsDesc: 'Automated conversation minutes × team hourly cost.', workload: 'Workload share automated',
    funnel: 'Illustrative sales funnel', funnelDesc: 'Visits → engaged inquiries → current-rate orders.', visits: 'Visits', inquiries: 'Engaged inquiries', orders: 'Orders at current rate',
    months: 'Month', illustrative: 'Illustrative only · Change assumptions to explore scenarios.',
  },
  ru: {
    eyebrow: 'Интерактивное планирование', title: 'Оцените потенциальный эффект автоматизации',
    intro: 'Измените предположения, чтобы изучить примерный сценарий для вашего бизнеса. Это не измеренные результаты клиентов ZiyoTech и не гарантия.',
    assumptions: 'Ваши предположения', visitors: 'Посетители в месяц', conversion: 'Текущая конверсия',
    order: 'Средний чек (UZS)', uplift: 'Примерный рост конверсии', growth: 'Предполагаемый месячный рост выручки',
    response: 'Текущее время ответа (минуты)', responseGain: 'Моделируемое сокращение времени ответа',
    conversations: 'Диалогов поддержки в месяц', handleTime: 'Ручная обработка одного диалога (минуты)', automation: 'Доля автоматизированной работы',
    hourlyCost: 'Стоимость часа команды (UZS)', estimate: 'Примерная оценка', revenue: 'Сравнение месячной выручки',
    baseline: 'Текущий сценарий', assisted: 'С моделируемым ростом AI', projection: 'Прогноз выручки на шесть месяцев',
    projectionDesc: 'Учитывает ваши предположения о росте и повышении конверсии.', responseMetric: 'Моделируемое время ответа',
    responseDesc: 'Рассчитано по выбранному сокращению времени.', savings: 'Возможная экономия труда в месяц',
    savingsDesc: 'Автоматизированные минуты диалогов × стоимость часа команды.', workload: 'Доля автоматизированной нагрузки',
    funnel: 'Примерная воронка продаж', funnelDesc: 'Посещения → заинтересованные обращения → заказы по текущей конверсии.', visits: 'Посещения', inquiries: 'Заинтересованные обращения', orders: 'Заказы по текущей конверсии',
    months: 'Месяц', illustrative: 'Только пример · Меняйте параметры для изучения сценариев.',
  },
  uz: {
    eyebrow: 'Interaktiv rejalashtirish', title: 'Avtomatlashtirishning ehtimoliy ta’sirini hisoblang',
    intro: 'Biznesingiz uchun taxminiy holatni ko‘rish uchun parametrlarni o‘zgartiring. Bu ZiyoTech mijozlarining o‘lchangan natijasi yoki kafolat emas.',
    assumptions: 'Sizning taxminlaringiz', visitors: 'Oylik tashrifchilar', conversion: 'Joriy konversiya',
    order: 'O‘rtacha buyurtma qiymati (UZS)', uplift: 'Taxminiy konversiya o‘sishi', growth: 'Oylik daromad o‘sishi taxmini',
    response: 'Joriy javob vaqti (daqiqa)', responseGain: 'Modellashtirilgan javob vaqti qisqarishi',
    conversations: 'Oylik yordam suhbatlari', handleTime: 'Har bir suhbat uchun qo‘lda sarflanadigan daqiqa', automation: 'Avtomatlashtiriladigan ish ulushi',
    hourlyCost: 'Jamoaning bir soatlik qiymati (UZS)', estimate: 'Taxminiy hisob', revenue: 'Oylik daromad taqqoslanishi',
    baseline: 'Joriy holat', assisted: 'Modellashtirilgan AI o‘sishi bilan', projection: 'Olti oylik daromad prognozi',
    projectionDesc: 'Siz tanlagan o‘sish va konversiya taxminlarini qo‘llaydi.', responseMetric: 'Modellashtirilgan javob vaqti',
    responseDesc: 'Siz tanlagan qisqarish taxmini asosida.', savings: 'Ehtimoliy oylik mehnat tejalishi',
    savingsDesc: 'Avtomatlashtirilgan suhbat daqiqalari × jamoa soatlik qiymati.', workload: 'Avtomatlashtirilgan ish ulushi',
    funnel: 'Taxminiy savdo voronkasi', funnelDesc: 'Tashriflar → qiziqqan murojaatlar → joriy konversiya bo‘yicha buyurtmalar.', visits: 'Tashriflar', inquiries: 'Qiziqqan murojaatlar', orders: 'Joriy konversiyadagi buyurtmalar',
    months: 'Oy', illustrative: 'Faqat taxminiy · Turli holatlarni ko‘rish uchun parametrlarni o‘zgartiring.',
  },
} as const;

const money = (value: number, language: Language, compact = false) => new Intl.NumberFormat(language, {
  style: 'currency', currency: 'UZS', maximumFractionDigits: 0,
  ...(compact ? { notation: 'compact' as const, maximumSignificantDigits: 3 } : {}),
}).format(value);

export const AiBusinessImpactDashboard: React.FC<Props> = ({ language }) => {
  const t = copy[language] || copy.uz;
  const [visitors, setVisitors] = useState(5000);
  const [conversion, setConversion] = useState(2.5);
  const [averageOrder, setAverageOrder] = useState(450000);
  const [conversionLift, setConversionLift] = useState(20);
  const [monthlyGrowth, setMonthlyGrowth] = useState(3);
  const [responseMinutes, setResponseMinutes] = useState(30);
  const [responseReduction, setResponseReduction] = useState(80);
  const [conversations, setConversations] = useState(1200);
  const [manualMinutes, setManualMinutes] = useState(6);
  const [automationShare, setAutomationShare] = useState(45);
  const [hourlyCost, setHourlyCost] = useState(50000);

  const metrics = useMemo(() => {
    const base = visitors * (conversion / 100) * averageOrder;
    const lifted = visitors * Math.min(1, (conversion / 100) * (1 + conversionLift / 100)) * averageOrder;
    const monthlySaved = conversations * manualMinutes * (automationShare / 100) * (hourlyCost / 60);
    const baseline = Array.from({ length: 6 }, (_, index) => base * ((1 + monthlyGrowth / 100) ** index));
    const withAi = Array.from({ length: 6 }, (_, index) => lifted * ((1 + monthlyGrowth / 100) ** index));
    return { base, lifted, monthlySaved, baseline, withAi,
      response: responseMinutes * (1 - responseReduction / 100),
      inquiries: Math.round(visitors * 0.28), orders: Math.round(visitors * conversion / 100),
    };
  }, [visitors, conversion, averageOrder, conversionLift, monthlyGrowth, responseMinutes, responseReduction, conversations, manualMinutes, automationShare, hourlyCost]);

  const maxRevenue = Math.max(...metrics.baseline, ...metrics.withAi, 1);
  const linePoints = (values: number[]) => values.map((value, index) => `${48 + index * 100},${196 - (value / maxRevenue) * 150}`).join(' ');
  const formatCompact = (value: number) => money(value, language, true);

  const Range = ({ label, value, min, max, step, onChange, output }: { label: string; value: number; min: number; max: number; step: number; onChange: (value: number) => void; output: string }) => (
    <label className="block space-y-1.5">
      <span className="flex items-center justify-between gap-3 text-[11px] text-slate-300"><span>{label}</span><span className="shrink-0 font-mono text-cyan-200">{output}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="h-1.5 w-full cursor-pointer accent-cyan-400" />
    </label>
  );

  return (
    <section aria-labelledby="impact-dashboard-title" className="mb-16 rounded-3xl border border-cyan-900/50 bg-[#080e1c] p-5 shadow-2xl shadow-blue-950/20 sm:p-7 lg:p-9">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-3xl">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-800/70 bg-cyan-950/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.17em] text-cyan-200"><BarChart3 className="h-3.5 w-3.5" />{t.eyebrow}</div>
          <h3 id="impact-dashboard-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{t.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">{t.intro}</p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-amber-700/40 bg-amber-950/30 px-3 py-2 text-[10px] font-semibold text-amber-200"><span className="h-1.5 w-1.5 rounded-full bg-amber-300" />{t.estimate}</span>
      </div>

      <div className="grid gap-5 xl:grid-cols-[0.82fr_1.18fr]">
        <div className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5">
          <h4 className="mb-4 text-sm font-semibold text-white">{t.assumptions}</h4>
          <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
            <Range label={t.visitors} value={visitors} min={500} max={30000} step={500} onChange={setVisitors} output={visitors.toLocaleString(language)} />
            <Range label={t.conversion} value={conversion} min={0.5} max={10} step={0.5} onChange={setConversion} output={`${conversion}%`} />
            <Range label={t.order} value={averageOrder} min={100000} max={5000000} step={100000} onChange={setAverageOrder} output={money(averageOrder, language)} />
            <Range label={t.uplift} value={conversionLift} min={0} max={50} step={1} onChange={setConversionLift} output={`+${conversionLift}%`} />
            <Range label={t.growth} value={monthlyGrowth} min={0} max={20} step={1} onChange={setMonthlyGrowth} output={`${monthlyGrowth}%`} />
            <Range label={t.response} value={responseMinutes} min={1} max={120} step={1} onChange={setResponseMinutes} output={`${responseMinutes} min`} />
            <Range label={t.responseGain} value={responseReduction} min={0} max={95} step={5} onChange={setResponseReduction} output={`${responseReduction}%`} />
            <Range label={t.conversations} value={conversations} min={100} max={10000} step={100} onChange={setConversations} output={conversations.toLocaleString(language)} />
            <Range label={t.handleTime} value={manualMinutes} min={1} max={30} step={1} onChange={setManualMinutes} output={`${manualMinutes} min`} />
            <Range label={t.automation} value={automationShare} min={0} max={90} step={5} onChange={setAutomationShare} output={`${automationShare}%`} />
            <Range label={t.hourlyCost} value={hourlyCost} min={10000} max={200000} step={5000} onChange={setHourlyCost} output={money(hourlyCost, language)} />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5 md:col-span-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div><h4 className="text-sm font-semibold text-white">{t.projection}</h4><p className="mt-1 text-[11px] text-slate-500">{t.projectionDesc}</p></div>
              <div className="flex flex-wrap gap-x-4 gap-y-2 text-[10px] text-slate-300"><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-slate-500" />{t.baseline}</span><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-cyan-400" />{t.assisted}</span></div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
              <svg viewBox="0 0 560 225" className="h-44 w-full overflow-visible" role="img" aria-label={t.projection}>
                {[0, 1, 2, 3].map((line) => <line key={line} x1="40" x2="545" y1={46 + line * 50} y2={46 + line * 50} stroke="#1e293b" strokeDasharray="3 5" />)}
                <polyline points={linePoints(metrics.baseline)} fill="none" stroke="#64748b" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" strokeLinejoin="round" />
                <polyline points={linePoints(metrics.withAi)} fill="none" stroke="#22d3ee" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                {metrics.withAi.map((value, index) => <circle key={index} cx={48 + index * 100} cy={196 - (value / maxRevenue) * 150} r="3.5" fill="#22d3ee"><title>{`${t.months} ${index + 1}: ${money(value, language)}`}</title></circle>)}
                {metrics.baseline.map((value, index) => <circle key={index} cx={48 + index * 100} cy={196 - (value / maxRevenue) * 150} r="2.5" fill="#94a3b8"><title>{`${t.months} ${index + 1}: ${money(value, language)}`}</title></circle>)}
                {metrics.withAi.map((_value, index) => <text key={index} x={48 + index * 100} y="218" textAnchor="middle" fill="#94a3b8" fontSize="10">{index + 1}</text>)}
              </svg>
              <div className="flex gap-4 text-xs sm:flex-col sm:justify-center sm:gap-3"><div><p className="text-[10px] text-slate-500">{t.baseline}</p><p className="mt-0.5 font-semibold text-slate-200">{formatCompact(metrics.base)}</p></div><div><p className="text-[10px] text-slate-500">{t.assisted}</p><p className="mt-0.5 font-semibold text-cyan-200">{formatCompact(metrics.lifted)}</p></div></div>
            </div>
          </article>

          <article className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-slate-400"><Clock3 className="h-4 w-4 text-indigo-300" /><span className="text-[10px] font-medium">{t.responseMetric}</span></div>
            <p className="mt-3 text-2xl font-bold tabular-nums text-white">{metrics.response.toFixed(1)} <span className="text-xs font-medium text-slate-400">min</span></p><p className="mt-1 text-[10px] text-slate-500">{t.responseDesc}</p>
          </article>
          <article className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-slate-400"><Coins className="h-4 w-4 text-emerald-300" /><span className="text-[10px] font-medium">{t.savings}</span></div>
            <p className="mt-3 text-2xl font-bold tabular-nums text-white">{formatCompact(metrics.monthlySaved)}</p><p className="mt-1 text-[10px] text-slate-500">{t.savingsDesc}</p>
          </article>
          <article className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-slate-400"><UsersRound className="h-4 w-4 text-violet-300" /><span className="text-[10px] font-medium">{t.workload}</span></div>
            <p className="mt-3 text-2xl font-bold tabular-nums text-white">{automationShare}%</p><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-violet-400 transition-[width]" style={{ width: `${automationShare}%` }} /></div>
          </article>
          <article className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4 sm:p-5">
            <h4 className="text-xs font-semibold text-white">{t.funnel}</h4><p className="mt-1 text-[10px] text-slate-500">{t.funnelDesc}</p>
            <div className="mt-3 space-y-2.5">{[[t.visits, visitors, '#64748b'], [t.inquiries, metrics.inquiries, '#818cf8'], [t.orders, metrics.orders, '#22d3ee']].map(([label, value, color]) => <div key={String(label)}><div className="mb-1 flex justify-between gap-2 text-[10px]"><span className="text-slate-300">{label}</span><span className="font-mono text-slate-400">{Number(value).toLocaleString(language)}</span></div><div className="h-1.5 rounded-full bg-slate-800"><div className="h-full rounded-full" style={{ width: `${Math.max(1, (Number(value) / visitors) * 100)}%`, backgroundColor: String(color) }} /></div></div>)}</div>
          </article>
        </div>
      </div>
      <p className="mt-4 text-[10px] text-slate-500">{t.illustrative}</p>
    </section>
  );
};
