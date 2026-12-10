import React, { useState } from 'react';
import { BarChart3, TrendingUp, PieChart, Workflow } from 'lucide-react';
import { Language } from '../../types';

type Props = { language: Language };
type Scenario = 'before' | 'after';

const copy = {
  en: {
    eyebrow: 'Illustrative business scenarios', title: 'Where thoughtful automation can make a difference',
    intro: 'Example visualizations show possible patterns only. They are not measured customer results, forecasts, or guarantees.',
    illustrative: 'Illustrative estimates · outcomes depend on your business, data, and implementation.',
    revenue: 'Revenue growth', revenueDesc: 'A sample revenue index over six periods, compared with a modeled automation scenario.',
    baseline: 'Current process', ai: 'Illustrative with AI', period: 'Period', index: 'Revenue index · baseline = 100',
    cost: 'Operational cost reduction', costDesc: 'Illustrative cost index across common business activities. The scenario is not a measured saving or guarantee.',
    before: 'Current baseline', after: 'With modeled AI', baselineIndex: 'of baseline cost', percentOfBaseline: '% of baseline', support: 'Customer support', sales: 'Sales operations', admin: 'Administration', marketing: 'Marketing', data: 'Manual data processing',
    work: 'Manual work vs. AI assistance', workDesc: 'Example relative handling time. Lower bars indicate less time for a routine task.',
    task: 'Routine activity', manual: 'Manual', assisted: 'With configured AI', response: 'Customer response', orders: 'Order processing', qualification: 'Lead qualification', recommendations: 'Product recommendations', salesAssistance: 'Sales assistance', leadCollection: 'Lead collection', adminTask: 'Administrative work', relative: 'Relative handling time · illustrative',
    funnel: 'AI sales conversion journey', funnelDesc: 'A fictional example of how inquiries may progress through a configured sales workflow.',
    visitors: 'Customer inquiries', conversations: 'AI conversations', leads: 'Qualified leads', recommendationsStage: 'Product recommendations', customers: 'Potential sales',
    more: 'Example journey', less: 'Fewer steps handled manually',
  },
  ru: {
    eyebrow: 'Примеры сценариев для бизнеса', title: 'Где продуманная автоматизация может помочь',
    intro: 'Примеры показывают возможные сценарии. Это не измеренные результаты клиентов, прогнозы или гарантии.',
    illustrative: 'Иллюстративные оценки · результат зависит от бизнеса, данных и реализации.',
    revenue: 'Рост выручки', revenueDesc: 'Пример индекса выручки за шесть периодов: текущий процесс и сценарий с автоматизацией.',
    baseline: 'Текущий процесс', ai: 'Пример с AI', period: 'Период', index: 'Индекс выручки · база = 100',
    cost: 'Снижение операционных затрат', costDesc: 'Иллюстративный индекс затрат по типовым задачам. Это не измеренная экономия и не гарантия.',
    before: 'Текущий базовый уровень', after: 'Пример с AI', baselineIndex: 'от базовых затрат', percentOfBaseline: '% от базы', support: 'Поддержка клиентов', sales: 'Операции продаж', admin: 'Администрирование', marketing: 'Маркетинг', data: 'Ручная обработка данных',
    work: 'Ручная работа и помощь AI', workDesc: 'Пример относительного времени выполнения. Меньше — быстрее для типовой задачи.',
    task: 'Типовая задача', manual: 'Вручную', assisted: 'С настроенным AI', response: 'Ответ клиенту', orders: 'Обработка заказа', qualification: 'Квалификация лида', recommendations: 'Рекомендации товаров', salesAssistance: 'Помощь в продажах', leadCollection: 'Сбор лидов', adminTask: 'Административная работа', relative: 'Относительное время · пример',
    funnel: 'Путь к продаже с AI', funnelDesc: 'Вымышленный пример перехода обращений по настроенному процессу продаж.',
    visitors: 'Запросы клиентов', conversations: 'Диалоги AI', leads: 'Квалифицированные лиды', recommendationsStage: 'Рекомендации товаров', customers: 'Потенциальные продажи',
    more: 'Пример пути', less: 'Меньше ручных шагов',
  },
  uz: {
    eyebrow: 'Biznes uchun namunaviy holatlar', title: 'O‘ylangan avtomatlashtirish qanday yordam berishi mumkin',
    intro: 'Misol grafiklar ehtimoliy holatlarni ko‘rsatadi. Ular mijozlarning o‘lchangan natijasi, prognoz yoki kafolat emas.',
    illustrative: 'Namunaviy taxminlar · natija biznes, ma’lumot va joriy etishga bog‘liq.',
    revenue: 'Daromad o‘sishi', revenueDesc: 'Olti davr uchun namunaviy daromad indeksi: amaldagi jarayon va avtomatlashtirish holati.',
    baseline: 'Amaldagi jarayon', ai: 'AI bilan namuna', period: 'Davr', index: 'Daromad indeksi · boshlang‘ich = 100',
    cost: 'Operatsion xarajatlarni kamaytirish', costDesc: 'Odatdagi biznes faoliyatlari uchun namunaviy xarajat indeksi. Bu o‘lchangan tejam yoki kafolat emas.',
    before: 'Joriy boshlang‘ich daraja', after: 'AI bilan namuna', baselineIndex: 'boshlang‘ich xarajatdan', percentOfBaseline: '% boshlang‘ichdan', support: 'Mijozlarga yordam', sales: 'Savdo jarayonlari', admin: 'Ma’muriy ishlar', marketing: 'Marketing', data: 'Ma’lumotlarni qo‘lda qayta ishlash',
    work: 'Qo‘lda ish va AI yordami', workDesc: 'Ish vaqtining nisbiy namunasi. Qisqaroq ustun odatiy vazifaga kamroq vaqtni bildiradi.',
    task: 'Odatiy vazifa', manual: 'Qo‘lda', assisted: 'Sozlangan AI bilan', response: 'Mijozga javob', orders: 'Buyurtmani qayta ishlash', qualification: 'Leadni saralash', recommendations: 'Mahsulot tavsiyasi', salesAssistance: 'Savdo yordami', leadCollection: 'Leadlarni yig‘ish', adminTask: 'Ma’muriy ish', relative: 'Nisbiy vaqt · namuna',
    funnel: 'AI savdo yo‘li', funnelDesc: 'So‘rovlar sozlangan savdo jarayonidan o‘tishining uydirma namunasi.',
    visitors: 'Mijoz so‘rovlari', conversations: 'AI suhbatlari', leads: 'Saralangan leadlar', recommendationsStage: 'Mahsulot tavsiyalari', customers: 'Potensial savdolar',
    more: 'Namunaviy yo‘l', less: 'Kamroq qo‘lda bajariladigan qadamlar',
  },
} as const;

const colors = ['#22d3ee', '#818cf8', '#a78bfa', '#f59e0b', '#64748b'];
const costNames = ['support', 'sales', 'admin', 'marketing', 'data'] as const;
const costShares: Record<Scenario, number[]> = { before: [30, 24, 20, 14, 12], after: [24, 20, 17, 14, 9] };
const workTasks = ['response', 'recommendations', 'salesAssistance', 'adminTask', 'leadCollection'] as const;
const workRatios = [0.22, 0.62, 0.55, 0.35, 0.4];
const funnelStages = [
  { key: 'visitors', count: '10,000', width: 100 },
  { key: 'conversations', count: '1,200', width: 76 },
  { key: 'recommendationsStage', count: '660', width: 58 },
  { key: 'leads', count: '450', width: 42 },
  { key: 'customers', count: '120', width: 27 },
] as const;
const revenueCurrent = [100, 103, 106, 109, 112, 115];
const revenueAssisted = [100, 108, 116, 124, 133, 142];

export const AiBusinessImpactDashboard: React.FC<Props> = ({ language }) => {
  const t = copy[language] || copy.uz;
  const [scenario, setScenario] = useState<Scenario>('before');
  const maxIndex = 150;
  const point = (value: number, index: number) => `${42 + index * 90},${164 - (value / maxIndex) * 128}`;
  const activeShares = costShares[scenario];
  let angle = 0;
  const activeTotal = activeShares.reduce((sum, share) => sum + share, 0);
  const donut = activeShares.map((share, index) => {
    const start = angle;
    angle += (share / activeTotal) * 360;
    return `${colors[index]} ${start}deg ${angle}deg`;
  }).join(', ');
  const names = costNames.map((key) => t[key]);

  return <section aria-labelledby="impact-dashboard-title" className="mt-16">
    <header className="mb-6 max-w-3xl">
      <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-cyan-800/70 bg-cyan-950/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.17em] text-cyan-200"><BarChart3 className="h-3.5 w-3.5" />{t.eyebrow}</div>
      <h3 id="impact-dashboard-title" className="text-2xl font-bold tracking-tight text-white sm:text-3xl">{t.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">{t.intro}</p>
    </header>

    <div className="grid items-stretch gap-5 lg:grid-cols-2">
      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-400/10 text-cyan-300"><TrendingUp className="h-4 w-4" /></span><div><h4 className="font-semibold text-white">{t.revenue}</h4><p className="mt-1 text-xs leading-relaxed text-slate-400">{t.revenueDesc}</p></div></div>
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-slate-300"><span className="inline-flex items-center gap-2"><i className="h-0.5 w-5 bg-slate-400" />{t.baseline}</span><span className="inline-flex items-center gap-2"><i className="h-0.5 w-5 bg-cyan-400" />{t.ai}</span><span className="ml-auto text-slate-500">{t.index}</span></div>
        <svg viewBox="0 0 520 195" className="ai-chart-enter mt-3 h-56 w-full" role="img" aria-label={t.revenue}>
          {[0, 1, 2, 3].map((row) => <g key={row}><line x1="40" x2="510" y1={34 + row * 42} y2={34 + row * 42} stroke="#263244" strokeDasharray="3 5"/><text x="3" y={37 + row * 42} fill="#718096" fontSize="10">{150 - row * 50}</text></g>)}
          <polyline points={revenueCurrent.map(point).join(' ')} fill="none" stroke="#94a3b8" strokeWidth="3" strokeDasharray="7 6" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={revenueAssisted.map(point).join(' ')} fill="none" stroke="#22d3ee" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          {revenueCurrent.map((value, i) => <circle key={`a${i}`} cx={42 + i * 90} cy={164 - (value / maxIndex) * 128} r="3" fill="#94a3b8"><title>{`${t.baseline} · ${t.period} ${i + 1}: ${value}`}</title></circle>)}
          {revenueAssisted.map((value, i) => <circle key={`b${i}`} cx={42 + i * 90} cy={164 - (value / maxIndex) * 128} r="4" fill="#22d3ee"><title>{`${t.ai} · ${t.period} ${i + 1}: ${value}`}</title></circle>)}
          {revenueCurrent.map((_value, i) => <text key={`x${i}`} x={42 + i * 90} y="185" textAnchor="middle" fill="#94a3b8" fontSize="10">{i + 1}</text>)}
        </svg>
        <p className="text-[10px] text-slate-500">{t.illustrative}</p>
      </article>

      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-400/10 text-violet-300"><PieChart className="h-4 w-4" /></span><div><h4 className="font-semibold text-white">{t.cost}</h4><p className="mt-1 text-xs leading-relaxed text-slate-400">{t.costDesc}</p></div></div>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={t.cost}><button type="button" aria-pressed={scenario === 'before'} onClick={() => setScenario('before')} className={`rounded-lg border px-3 py-1.5 text-[10px] font-semibold ${scenario === 'before' ? 'border-cyan-800 bg-cyan-950/60 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{t.before}</button><button type="button" aria-pressed={scenario === 'after'} onClick={() => setScenario('after')} className={`rounded-lg border px-3 py-1.5 text-[10px] font-semibold ${scenario === 'after' ? 'border-cyan-800 bg-cyan-950/60 text-cyan-200' : 'border-slate-700 text-slate-400'}`}>{t.after}</button></div>
        <div className="mt-5 grid min-h-56 items-center gap-5 sm:grid-cols-[minmax(160px,0.85fr)_1fr]">
          <div className="mx-auto grid h-44 w-44 place-items-center rounded-full transition-[background] duration-500" style={{ background: `conic-gradient(${donut})` }} role="img" aria-label={`${t.cost}: ${scenario === 'before' ? t.before : t.after}, ${activeTotal}% ${t.baselineIndex}`}><div className="grid h-28 w-28 place-items-center rounded-full bg-slate-900 text-center"><span className="text-[10px] leading-relaxed text-slate-400">{scenario === 'before' ? t.before : t.after}<br/><strong className="text-xl text-white">{activeTotal}%</strong><br/>{t.baselineIndex}</span></div></div>
          <ul className="space-y-3">{names.map((name, index) => <li key={name} className="flex items-center justify-between gap-3 text-xs"><span className="flex min-w-0 items-center gap-2 text-slate-300"><i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: colors[index] }} />{name}</span><strong className="tabular-nums text-slate-100">{activeShares[index]}{t.percentOfBaseline}</strong></li>)}</ul>
        </div>
        <p className="text-[10px] text-slate-500">{t.illustrative}</p>
      </article>

      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-400/10 text-blue-300"><BarChart3 className="h-4 w-4" /></span><div><h4 className="font-semibold text-white">{t.work}</h4><p className="mt-1 text-xs leading-relaxed text-slate-400">{t.workDesc}</p></div></div>
        <div className="mt-5 flex items-center gap-4 text-[10px] text-slate-400"><span>{t.relative}</span><span className="ml-auto inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-slate-500" />{t.manual}</span><span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-sm bg-cyan-400" />{t.assisted}</span></div>
        <div className="mt-4 space-y-4">{workTasks.map((key, index) => <div key={key}><div className="mb-1 flex items-center justify-between gap-2 text-[11px]"><span className="text-slate-300">{t[key]}</span><span className="text-slate-500">100 / {Math.round(workRatios[index] * 100)}</span></div><div className="grid grid-cols-2 gap-2"><div className="h-2.5 rounded-full bg-slate-800"><div className="h-full w-full rounded-full bg-slate-500" title={`${t.manual}: 100`} /></div><div className="h-2.5 rounded-full bg-slate-800"><div className="h-full rounded-full bg-cyan-400 transition-all" style={{ width: `${workRatios[index] * 100}%` }} title={`${t.assisted}: ${Math.round(workRatios[index] * 100)}`} /></div></div></div>)}</div>
        <p className="mt-4 text-[10px] text-slate-500">{t.illustrative}</p>
      </article>

      <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6">
        <div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300"><Workflow className="h-4 w-4" /></span><div><h4 className="font-semibold text-white">{t.funnel}</h4><p className="mt-1 text-xs leading-relaxed text-slate-400">{t.funnelDesc}</p></div></div>
        <div className="mt-6 space-y-2">{funnelStages.map((stage, index) => <div key={stage.key} className="flex items-center gap-3" title={`${t[stage.key]}: ${stage.count}`}><span className="w-28 shrink-0 text-right text-[10px] text-slate-400">{t[stage.key]}</span><div className="h-9 flex-1 rounded-r-lg bg-slate-950/70"><div className="flex h-full items-center justify-between rounded-r-lg px-3 text-[10px] font-semibold text-white transition-all duration-500" style={{ width: `${stage.width}%`, minWidth: '78px', backgroundColor: colors[index] }}><span>{stage.count}</span>{index < funnelStages.length - 1 && <span className="hidden text-white/70 sm:inline">↓</span>}</div></div></div>)}</div>
        <div className="mt-5 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3"><span className="text-[10px] text-slate-400">{t.more}</span><span className="text-xs font-semibold text-emerald-300">{t.less}</span></div>
        <p className="mt-4 text-[10px] text-slate-500">{t.illustrative}</p>
      </article>
    </div>
  </section>;
};
