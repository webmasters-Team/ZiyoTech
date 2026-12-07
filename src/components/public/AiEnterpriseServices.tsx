import React from 'react';
import { Bot, Cpu, Database, GitBranch, Headset, LineChart } from 'lucide-react';
import { Language } from '../../types';

type Props = { language: Language };

const content = {
  en: {
    eyebrow: 'Enterprise services', title: 'AI & Automation for the way your business works',
    intro: 'Start with a clear operational problem, choose a practical approach, and agree on measurable outcomes before implementation.',
    labels: ['Business problem', 'How it works', 'Potential benefit'],
    services: [
      ['Business Process Automation', 'Repeated data entry, approvals, and handoffs take time away from higher-value work.', 'Connect forms, approval steps, notifications, and business systems into reviewed workflows.', 'Reduce routine handling and make process ownership clearer.'],
      ['AI Customer Support', 'A high volume of common questions makes it hard for support teams to focus on complex cases.', 'Use an assistant grounded in approved information, with a clear route to a staff member.', 'Offer consistent first responses and help teams prioritize exceptions.'],
      ['Custom AI Development', 'Generic tools may not match the data, policies, or workflows of a specific business.', 'Design a solution around agreed use cases, integrations, safeguards, and success measures.', 'Fit the implementation to the work that matters to your team.'],
      ['CRM & System Integration', 'Customer and operational information is split across disconnected tools.', 'Connect selected CRM, messaging, and business systems through reviewed integrations.', 'Reduce duplicate entry and improve continuity between teams.'],
      ['AI Analytics & Business Intelligence', 'Useful patterns can be difficult to spot across separate reports and data sources.', 'Bring agreed data into clear dashboards, summaries, and business reporting.', 'Give teams a more useful view for day-to-day decisions.'],
      ['AI Consulting & Digital Transformation', 'It can be difficult to choose which process or technology investment should come first.', 'Review objectives and workflows, assess options, and create a phased implementation plan.', 'Align priorities and risks before committing to delivery.'],
    ],
  },
  ru: {
    eyebrow: 'Корпоративные услуги', title: 'AI и автоматизация под процессы вашего бизнеса',
    intro: 'Начните с конкретной рабочей задачи, выберите практичный подход и согласуйте измеримые результаты до внедрения.',
    labels: ['Проблема бизнеса', 'Как это работает', 'Возможная польза'],
    services: [
      ['Автоматизация бизнес-процессов', 'Повторный ввод данных, согласования и передачи задач отнимают время.', 'Связываем формы, этапы согласования, уведомления и системы в проверяемые процессы.', 'Меньше рутинной обработки и яснее ответственность за процесс.'],
      ['AI-поддержка клиентов', 'Поток типовых вопросов мешает команде сосредоточиться на сложных случаях.', 'Ассистент отвечает по утверждённым материалам и передаёт запрос сотруднику.', 'Последовательные первые ответы и удобная обработка нестандартных обращений.'],
      ['Разработка индивидуальных AI-систем', 'Готовые инструменты могут не учитывать данные, правила и процессы компании.', 'Проектируем решение под согласованные задачи, интеграции и ограничения.', 'Внедрение соответствует важным для команды задачам.'],
      ['Интеграция CRM и систем', 'Данные клиентов и процессов разделены между несвязанными инструментами.', 'Связываем выбранные CRM, каналы связи и бизнес-системы через согласованные интеграции.', 'Меньше повторного ввода и лучше взаимодействие команд.'],
      ['AI-аналитика и бизнес-аналитика', 'Сложно увидеть важные закономерности в разрозненных отчётах.', 'Объединяем согласованные данные в понятные панели и отчёты.', 'Более полезная картина для ежедневных решений.'],
      ['AI-консалтинг и цифровая трансформация', 'Не всегда ясно, с какого процесса или технологии начать.', 'Изучаем цели и процессы, оцениваем варианты и формируем поэтапный план.', 'Приоритеты и риски согласованы до начала внедрения.'],
    ],
  },
  uz: {
    eyebrow: 'Korxonalar uchun xizmatlar', title: 'Biznesingiz ish uslubiga mos AI va avtomatlashtirish',
    intro: 'Aniq ish muammosidan boshlang, amaliy yondashuvni tanlang va joriy etishdan oldin o‘lchanadigan natijalarni kelishib oling.',
    labels: ['Biznes muammosi', 'Qanday ishlaydi', 'Ehtimoliy foyda'],
    services: [
      ['Biznes jarayonlarini avtomatlashtirish', 'Takroriy ma’lumot kiritish, tasdiqlash va topshirish ishlari vaqt oladi.', 'Formalar, tasdiqlash bosqichlari, bildirishnomalar va biznes tizimlarini ko‘rib chiqilgan jarayonga bog‘laymiz.', 'Oddiy ishlarni qayta ishlash kamayadi va mas’uliyat aniqroq bo‘ladi.'],
      ['AI mijozlarni qo‘llab-quvvatlash', 'Ko‘p takroriy savollar yordam jamoasining murakkab holatlarga vaqtini kamaytiradi.', 'Yordamchi tasdiqlangan ma’lumotlarga tayanadi va kerak bo‘lsa xodimga yo‘naltiradi.', 'Izchil dastlabki javoblar va istisnolarni qulay ko‘rib chiqish.'],
      ['Maxsus AI tizimlarini ishlab chiqish', 'Umumiy vositalar biznesning ma’lumoti, qoidalari yoki jarayonlariga mos kelmasligi mumkin.', 'Kelishilgan vazifalar, integratsiyalar va himoya talablariga mos yechimni loyihalaymiz.', 'Jamoangiz uchun muhim ishlarga mos joriy etish.'],
      ['CRM va tizimlar integratsiyasi', 'Mijoz va operatsion ma’lumotlar alohida vositalarda saqlanadi.', 'Tanlangan CRM, aloqa kanallari va biznes tizimlarini kelishilgan integratsiyalar bilan bog‘laymiz.', 'Takroriy kiritish kamayadi va jamoalar o‘rtasidagi uzviylik yaxshilanadi.'],
      ['AI tahlil va biznes intellekti', 'Alohida hisobot va manbalardan foydali tendensiyalarni aniqlash qiyin.', 'Kelishilgan ma’lumotlarni tushunarli dashboard va hisobotlarga jamlaymiz.', 'Kundalik qarorlar uchun foydaliroq ko‘rinish.'],
      ['AI konsultatsiyasi va raqamli transformatsiya', 'Qaysi jarayon yoki texnologiyadan boshlash kerakligi aniq bo‘lmasligi mumkin.', 'Maqsad va jarayonlarni o‘rganib, variantlarni baholaymiz va bosqichli reja tuzamiz.', 'Joriy etishdan oldin ustuvorlik va xavflar kelishiladi.'],
    ],
  },
} as const;

const icons = [GitBranch, Headset, Cpu, Database, LineChart, Bot];

export const AiEnterpriseServices: React.FC<Props> = ({ language }) => {
  const copy = content[language] || content.uz;
  return (
    <section aria-labelledby="enterprise-ai-title" className="mt-16 rounded-3xl border border-slate-800 bg-slate-900/70 p-6 sm:p-8">
      <div className="mb-7 max-w-3xl">
        <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-blue-800/60 bg-blue-950/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-200">{copy.eyebrow}</div>
        <h3 id="enterprise-ai-title" className="text-2xl font-bold text-white sm:text-3xl">{copy.title}</h3>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{copy.intro}</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {copy.services.map(([title, problem, how, benefit], index) => {
          const Icon = icons[index];
          return <article key={title} className="rounded-2xl border border-slate-800 bg-slate-950/60 p-5 transition-colors hover:border-cyan-700/60">
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-200"><Icon className="h-5 w-5" /></div>
            <h4 className="mb-4 text-base font-bold text-white">{title}</h4>
            <dl className="space-y-3 text-xs leading-relaxed">
              {[problem, how, benefit].map((text, itemIndex) => <div key={itemIndex}><dt className="font-semibold text-slate-300">{copy.labels[itemIndex]}</dt><dd className="mt-0.5 text-slate-400">{text}</dd></div>)}
            </dl>
          </article>;
        })}
      </div>
    </section>
  );
};
