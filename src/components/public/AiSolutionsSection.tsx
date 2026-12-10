import React, { useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { AiBusinessImpactDashboard } from './AiBusinessImpactDashboard';
import { AiEnterpriseServices } from './AiEnterpriseServices';
import { AiPlatformDemonstration } from './AiPlatformDemonstration';
import { AiTelegramStoreShowcase } from './AiTelegramStoreShowcase';
import { AiAutomationVideo } from './AiAutomationVideo';
import {
  MessageSquare,
  Instagram,
  Send,
  Cpu,
  Clock,
  ShieldCheck,
  ArrowRight,
  Database,
  UserCheck,
} from 'lucide-react';

interface AiSolutionsSectionProps {
  onNavigate: (page: string) => void;
}

export const AiSolutionsSection: React.FC<AiSolutionsSectionProps> = ({ onNavigate }) => {
  const { language } = useLanguage();
  const [activeTab, setActiveTab] = useState<'instagram' | 'telegram' | 'web' | 'knowledge'>('instagram');

  const solutions = {
    instagram: {
      title: 'Instagram Sales Agent',
      desc: language === 'ru' ? 'Планируемая автоматизация Instagram Direct: ответы на сообщения, поиск товаров и сбор обращений после настройки и проверки доступа Meta.' : language === 'en' ? 'Planned Instagram Direct automation for replies, product discovery, and inquiry capture, subject to Meta access and implementation validation.' : 'Instagram Direct xabarlariga javob berish, mahsulotlarni topish va murojaatlarni yig‘ish rejalashtirilgan; Meta ruxsati va tekshiruv talab etiladi.',
      features: language === 'ru' ? ['Сценарии ответов на Direct в разработке', 'Подбор по утверждённому каталогу', 'Сбор обращений и передача сотруднику по согласованному сценарию'] : language === 'en' ? ['Direct-message reply workflows in development', 'Product discovery from an approved catalog', 'Inquiry capture and staff routing (scope dependent)'] : ['Direct xabarlarga javob berish ishlab chiqilmoqda', 'Tasdiqlangan katalogdan mahsulot qidirish', 'Kelishuv asosida murojaatni xodimga uzatish'],
      badge: language === 'ru' ? 'В разработке' : language === 'en' ? 'In development' : 'Ishlab chiqilmoqda',
    },
    telegram: {
      title: 'Telegram AI Bot',
      desc: language === 'ru' ? 'Настраиваемый Telegram AI-бот: отвечает по бизнес-профилю и каталогу, может отправлять сохранённые фото товаров и собирать обращения на поддерживаемых языках.' : language === 'en' ? 'A configurable Telegram AI bot that uses business profile and catalog data, can share saved product photos, collect inquiries, and support multiple languages.' : 'Biznes profili va katalogidan foydalanadigan, saqlangan mahsulot rasmlarini yuborishi, murojaatlarni yig‘ishi va bir necha tilda ishlashi mumkin bo‘lgan Telegram AI bot.',
      features: language === 'ru' ? ['Автоматические диалоги и ответы по каталогу', 'Фото товаров и кнопки действий при настройке', 'История диалогов и обращения в рабочем пространстве'] : language === 'en' ? ['Automated conversations and product catalog replies', 'Product photos and action buttons where configured', 'Conversation and inquiry management in the business workspace'] : ['Avtomatik suhbatlar va katalog javoblari', 'Sozlanganda mahsulot rasmlari va amallar tugmalari', 'Ish maydonida suhbatlar va murojaatlarni boshqarish'],
      badge: language === 'ru' ? 'Доступно после настройки' : language === 'en' ? 'Available when configured' : 'Sozlanganda mavjud',
    },
    web: {
      title: 'Website AI Assistant',
      desc: language === 'ru' ? 'Работающий на этом сайте AI-помощник рассказывает об услугах ZiyoTech и направляет запросы на консультацию через текущую форму связи.' : language === 'en' ? 'The AI assistant on this website answers questions about ZiyoTech services and routes consultation requests through the current contact experience.' : 'Ushbu saytdagi AI yordamchi ZiyoTech xizmatlari haqida javob beradi va konsultatsiya so‘rovlarini mavjud aloqa shakliga yo‘naltiradi.',
      features: language === 'ru' ? ['Ответы об опубликованных услугах ZiyoTech', 'Диалог на основе Gemini', 'Запрос консультации через существующий контактный поток'] : language === 'en' ? ['Answers about listed ZiyoTech services', 'Gemini-powered conversational responses', 'Consultation requests through the existing contact flow'] : ['ZiyoTech xizmatlari haqida javoblar', 'Gemini asosidagi suhbat', 'Mavjud aloqa oqimi orqali konsultatsiya so‘rovi'],
      badge: language === 'ru' ? 'Работает на этом сайте' : language === 'en' ? 'Available on this website' : 'Ushbu saytda mavjud',
    },
    knowledge: {
      title: 'Knowledge Base (RAG)',
      desc: language === 'ru' ? 'Профиль бизнеса и инструменты для работы с документами помогают предоставить контекст. Полнота поиска зависит от источников и настроек конкретного процесса.' : language === 'en' ? 'Business profile and document tools can provide context. Retrieval coverage depends on the sources and integrations enabled for each workflow.' : 'Biznes profili va hujjatlar vositalari kontekst beradi. Qidiruv qamrovi har bir jarayonda mavjud manba va sozlamalarga bog‘liq.',
      features: language === 'ru' ? ['Настройка сведений о бизнесе и FAQ', 'Управление документами в рабочем пространстве', 'Ответ зависит от доступных настроенных источников'] : language === 'en' ? ['Business information and FAQ configuration', 'Knowledge document management in the workspace', 'Responses depend on available, configured source data'] : ['Biznes ma’lumoti va FAQ sozlamalari', 'Ish maydonida bilim hujjatlarini boshqarish', 'Javoblar sozlangan manbalarga bog‘liq'],
      badge: language === 'ru' ? 'Зависит от настроек' : language === 'en' ? 'Configuration dependent' : 'Sozlamaga bog‘liq',
    },
  };
  const current = solutions[activeTab];

  const workflow = {
    instagram: [
      { title: 'Instagram message event', detail: 'A customer asks about a product or service.' },
      { title: 'Business data lookup', detail: 'Uses the configured catalog, facts, and policies.' },
      { title: 'Reply or staff handoff', detail: 'The agreed integration determines the next step.' },
    ],
    telegram: [
      { title: 'Telegram customer message', detail: 'A customer starts or continues a conversation.' },
      { title: 'Business catalog and rules', detail: 'Uses the selected business information.' },
      { title: 'Bot reply or staff handoff', detail: 'Escalation behavior depends on implementation.' },
    ],
    web: [
      { title: 'Website visitor question', detail: 'A visitor asks about a service or business fact.' },
      { title: 'Approved knowledge retrieval', detail: 'Looks up configured public information.' },
      { title: 'Answer or contact handoff', detail: 'The configured site flow guides the next step.' },
    ],
    knowledge: [
      { title: 'Approved knowledge documents', detail: 'Business materials are prepared for retrieval.' },
      { title: 'Relevant passage retrieval', detail: 'The system finds context related to a question.' },
      { title: 'Grounded response', detail: 'An answer is based on the available retrieved context.' },
    ],
  }[activeTab];

  return (
    <section id="ai-solutions" className="py-14 sm:py-20 lg:py-28 bg-[#040713] relative overflow-hidden">
      {/* Ambient background decoration */}
      <div className="absolute top-1/2 left-0 w-80 h-80 bg-blue-600/10 rounded-full blur-[100px] pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-96 h-96 bg-purple-600/10 rounded-full blur-[120px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950/60 border border-indigo-800/60 text-indigo-300 text-xs font-semibold">
            <Cpu className="w-3.5 h-3.5" />
            <span>{language === 'ru' ? 'Интеллектуальная автоматизация' : language === 'en' ? 'Intelligent Automation' : 'Aqlli Avtomatlashtirish'}</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight">
            {language === 'ru' ? 'AI и автоматизация для вашего бизнеса' : language === 'en' ? 'AI & Automation' : 'AI & Avtomatlashtirish'}
          </h2>
          <p className="text-slate-300 text-base sm:text-lg leading-relaxed">
            {language === 'ru'
              ? 'Автоматизируем продажи, снижает расходы, ускоряем задачи и превращаем ежедневные операции в систему роста.'
              : language === 'en'
              ? 'Automate customer conversations, capture more leads, reduce operating costs, and connect everyday business work with intelligent AI agents.'
              : 'Mijozlar bilan muloqotni avtomatlashtiramiz, ko‘proq lead yig‘amiz, xarajatlarni kamaytiramiz va kundalik operatsiyalarni aqlli AI bilan bog‘laymiz.'}
          </p>
        </div>

        <div className="mb-4"><h3 className="text-xl font-bold text-white">{language === 'en' ? 'AI-powered communication solutions' : language === 'ru' ? 'AI-решения для общения с клиентами' : 'AI asosidagi mijozlar bilan aloqa yechimlari'}</h3><p className="mt-1 text-xs text-slate-500">{language === 'en' ? 'Availability depends on each business configuration and connected channels.' : language === 'ru' ? 'Доступность зависит от настроек бизнеса и подключённых каналов.' : 'Mavjudlik biznes sozlamalari va ulangan kanallarga bog‘liq.'}</p></div>

        {/* Interactive Solution Explorer */}
        <div className="rounded-3xl bg-slate-900/80 border border-slate-800 p-6 sm:p-10 shadow-2xl">
          {/* Solution Tabs */}
          <div className="flex flex-wrap gap-2 pb-6 border-b border-slate-800 mb-8">
            <button
              onClick={() => setActiveTab('instagram')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'instagram'
                  ? 'bg-linear-to-r from-blue-600 via-indigo-600 to-cyan-500 text-white shadow-lg shadow-blue-900/40'
                  : 'bg-slate-950/60 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Instagram className="w-4 h-4" />
              <span>Instagram Sales Agent</span>
            </button>

            <button
              onClick={() => setActiveTab('telegram')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'telegram'
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-900/40'
                  : 'bg-slate-950/60 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Send className="w-4 h-4" />
              <span>Telegram AI Bot</span>
            </button>

            <button
              onClick={() => setActiveTab('web')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'web'
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40'
                  : 'bg-slate-950/60 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Website AI Widget</span>
            </button>

            <button
              onClick={() => setActiveTab('knowledge')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'knowledge'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/40'
                  : 'bg-slate-950/60 text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Database className="w-4 h-4" />
              <span>Knowledge Base (RAG)</span>
            </button>
          </div>

          {/* Active Tab Content */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-block px-3 py-1 rounded-full bg-blue-950/60 border border-blue-800 text-blue-300 text-xs font-semibold">
                {current.badge}
              </div>
              <h3 className="text-2xl sm:text-3xl font-bold text-white">
                {current.title}
              </h3>
              <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
                {current.desc}
              </p>

              <div className="space-y-2.5 pt-2">
                {current.features.map((feat, idx) => (
                  <div key={idx} className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-200">
                    <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>

              <div className="pt-4 flex flex-wrap items-center gap-4">
                <button
                  onClick={() => onNavigate('product-sales-agent')}
                  className="flex items-center gap-2 px-6 py-3 rounded-full text-xs sm:text-sm font-bold text-white bg-linear-to-r from-blue-600 via-indigo-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 shadow-lg shadow-blue-600/30 transition-all"
                >
                  <span>Explore ZiyoTech AI Sales Agent</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onNavigate('contact')}
                  className="px-5 py-3 rounded-full text-xs sm:text-sm font-semibold text-slate-300 bg-slate-950 hover:bg-slate-800 border border-slate-700 transition-colors"
                >
                  Request Integration Demo
                </button>
              </div>
            </div>

            {/* Architecture Illustration Box */}
            <div className="lg:col-span-5 rounded-2xl bg-[#060918] border border-slate-800 p-6 space-y-4">
              <div className="text-xs font-mono uppercase text-slate-400 tracking-wider flex items-center justify-between">
                <span>Example data workflow</span>
                <span className="text-cyan-400 font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-cyan-400" />
                  Illustrative workflow
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-pink-500/20 text-pink-400 flex items-center justify-center font-bold">
                      1
                    </div>
                    <div>
                      <div className="font-semibold text-white">{workflow[0].title}</div>
                      <div className="text-[10px] text-slate-400">{workflow[0].detail}</div>
                    </div>
                  </div>
                  <Clock className="w-4 h-4 text-slate-500" />
                </div>

                <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-800/60 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center font-bold">
                      2
                    </div>
                    <div>
                      <div className="font-semibold text-cyan-300">{workflow[1].title}</div>
                      <div className="text-[10px] text-slate-300">{workflow[1].detail}</div>
                    </div>
                  </div>
                  <Database className="w-4 h-4 text-cyan-400" />
                </div>

                <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-cyan-400 flex items-center justify-center font-bold">
                      3
                    </div>
                    <div>
                      <div className="font-semibold text-white">{workflow[2].title}</div>
                      <div className="text-[10px] text-slate-400">{workflow[2].detail}</div>
                    </div>
                  </div>
                  <UserCheck className="w-4 h-4 text-cyan-400" />
                </div>
              </div>

              <div className="text-[11px] text-slate-400 bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-center">
                Business responses should use verified catalog and policy information.
              </div>
            </div>
          </div>
        </div>

        <AiTelegramStoreShowcase language={language} />

        <AiPlatformDemonstration language={language} part="admin" />
        <AiPlatformDemonstration language={language} part="workflow" />

        <AiBusinessImpactDashboard language={language} />

        <AiEnterpriseServices language={language} />

        <AiPlatformDemonstration language={language} part="journey" />

        <section aria-labelledby="ai-video-title" className="mt-16 rounded-3xl border border-slate-800 bg-slate-900/70 p-5 sm:p-8 lg:p-10">
          <div className="mx-auto mb-6 max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-800/60 bg-indigo-950/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[.15em] text-indigo-200"><Cpu className="h-3.5 w-3.5" />{language === 'en' ? 'Video showcase' : language === 'ru' ? 'Видео-презентация' : 'Video namoyishi'}</span>
            <h3 id="ai-video-title" className="mt-3 text-2xl font-bold text-white sm:text-3xl">{language === 'en' ? 'See AI Automation in Action' : language === 'ru' ? 'Посмотрите AI-автоматизацию в действии' : 'AI avtomatlashtirishni amalda ko‘ring'}</h3>
            <p className="mt-2 text-sm text-slate-400">{language === 'en' ? 'Discover how ZiyoTech transforms customer communication, product sales and everyday business operations through intelligent automation.' : language === 'ru' ? 'Узнайте, как ZiyoTech меняет общение с клиентами, продажи и повседневные бизнес-процессы с помощью интеллектуальной автоматизации.' : 'ZiyoTech mijozlar bilan muloqot, mahsulot savdosi va kundalik biznes jarayonlarini aqlli avtomatlashtirish orqali qanday yaxshilashini ko‘ring.'}</p>
          </div>
          <AiAutomationVideo language={language} />
        </section>

        <div className="mt-16 rounded-3xl border border-cyan-500/25 bg-linear-to-r from-blue-600 via-indigo-600 to-cyan-500 p-7 text-white shadow-[0_25px_50px_rgba(59,130,246,0.35)] sm:p-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-100">
                <Cpu className="h-3.5 w-3.5" />
                {language === 'ru' ? 'Начать проект' : language === 'en' ? 'Start your AI project' : 'AI loyihasini boshlash'}
              </div>
              <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
                {language === 'ru'
                  ? 'Нужна система, которая реально экономит время и увеличивает продажи?'
                  : language === 'en'
                  ? 'Need an AI system that saves time and drives real business growth?'
                  : 'Vaqtni tejaydigan va savdoni oshiradigan AI tizimi kerakmi?'}
              </h2>
            </div>

            <button
              onClick={() => onNavigate('contact')}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-950/80 px-6 py-3 text-sm font-bold text-white transition-all hover:bg-slate-900"
            >
              <span>{language === 'ru' ? 'Запросить аудит' : language === 'en' ? 'Request AI audit' : 'AI audit so\'rov qiling'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
