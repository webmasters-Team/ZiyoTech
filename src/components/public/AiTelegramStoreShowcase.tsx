import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Backpack, Battery, Blocks, Bot, Check, ChevronLeft, ChevronRight, Coffee, Delete, Footprints, Handbag, Headphones, LampDesk, Laptop, Package, Paperclip, Search, Send, Shirt, Signal, Smile, Smartphone, UsersRound, Watch, Wifi } from 'lucide-react';
import { Language } from '../../types';

type Props = { language: Language };
type Category = 'Electronics' | 'Audio' | 'Clothing' | 'Toys' | 'Accessories' | 'Wearables' | 'Footwear' | 'Computers' | 'Home Appliances' | 'Home & Living';
type ProductVisual = 'smartphone' | 'audio' | 'clothing' | 'toy' | 'handbag' | 'watch' | 'shoe' | 'blocks' | 'laptop' | 'coffee' | 'backpack' | 'lamp';
type Product = { id: number; name: string; category: Category; description: string; specifications: string; price: number; stock: number; visual: ProductVisual; imageCount: number; videoCount: number };
type AdminTab = 'products' | 'configuration' | 'leads';

type ProductGroup = { category: Category; visual: ProductVisual; names: string[]; description: string; specifications: string; basePrice: number };
const productGroups: ProductGroup[] = [
  { category: 'Electronics', visual: 'smartphone', basePrice: 499, description: 'A versatile smartphone with a bright display and dependable everyday performance.', specifications: 'AMOLED display · 128 GB storage · 5G connectivity', names: ['Galaxy Smartphone A35', 'Nova X Pro Smartphone', 'PixelView 8 Smartphone', 'Orion Lite Smartphone', 'Galaxy Smartphone S24 FE', 'Zenith 5G Smartphone', 'Nova Fold Smartphone', 'PixelView 8a Smartphone', 'Orion Max Smartphone', 'Galaxy Smartphone A55'] },
  { category: 'Audio', visual: 'audio', basePrice: 89, description: 'Wireless headphones designed for comfortable listening at home or on the move.', specifications: 'Bluetooth · noise control · USB-C charging', names: ['Wireless Headphones Studio', 'Wave Pro Over-Ear Headphones', 'AirLite Wireless Earbuds', 'QuietSound Travel Headphones', 'Pulse Sport Earbuds', 'ClearCall Office Headset', 'Echo Mini Bluetooth Speaker', 'BassLine Portable Speaker', 'Studio Monitor Headphones', 'Everyday Wireless Earbuds'] },
  { category: 'Clothing', visual: 'clothing', basePrice: 25, description: 'A comfortable wardrobe staple made for everyday wear.', specifications: 'Soft cotton blend · sizes XS–XXL · machine washable', names: ['Classic Cotton T-Shirt', 'Relaxed Fit Linen Shirt', 'Everyday Ribbed Top', 'Lightweight Zip Hoodie', 'Soft Knit Cardigan', 'Essential Polo Shirt', 'Weekend Cotton Dress', 'Classic Denim Jacket', 'Tailored Chino Trousers', 'Everyday Crewneck Sweatshirt'] },
  { category: 'Toys', visual: 'toy', basePrice: 19, description: 'A colorful toy designed for imaginative play and family activities.', specifications: 'Durable materials · age guidance on packaging', names: ['Kids Racing Car', 'Wooden Shape Sorter', 'Dinosaur Explorer Figure', 'Creative Art Set', 'Magnetic Drawing Board', 'Mini City Play Garage', 'Soft Plush Bear', 'Junior Science Kit', 'Colorful Stacking Rings', 'Remote Control Rally Car'] },
  { category: 'Accessories', visual: 'handbag', basePrice: 65, description: 'A practical everyday bag with thoughtfully arranged storage.', specifications: 'Lined interior · adjustable strap · zip closure', names: ["Women's Leather Handbag", 'Crossbody Everyday Bag', 'Compact Evening Clutch', 'Structured Work Tote', 'Canvas Market Shopper', 'Mini Shoulder Bag', 'Convertible Day Bag', 'Classic Satchel', 'Quilted Travel Pouch', 'Woven Summer Handbag'] },
  { category: 'Wearables', visual: 'watch', basePrice: 79, description: 'A smart wearable for daily activity and quick notifications.', specifications: 'Color display · activity tracking · multi-day battery', names: ['Smart Fitness Watch', 'Pulse Active Watch', 'Trail GPS Watch', 'Everyday Health Band', 'Classic Round Smartwatch', 'Junior Activity Watch', 'SwimFit Smart Watch', 'Urban Step Tracker', 'Nova AMOLED Watch', 'Active Pro Fitness Watch'] },
  { category: 'Footwear', visual: 'shoe', basePrice: 59, description: 'Lightweight footwear built for comfortable daily movement.', specifications: 'Cushioned sole · breathable upper · sizes 36–46', names: ['Running Sneakers', 'City Walk Trainers', 'TrailGrip Hiking Shoes', 'Classic Canvas High-Tops', 'LightStep Walking Shoes', 'CourtSide Sport Sneakers', 'Everyday Leather Loafers', 'Junior Sprint Trainers', 'CloudRide Running Shoes', 'Weekend Slip-On Sneakers'] },
  { category: 'Toys', visual: 'blocks', basePrice: 29, description: 'A reusable building set that encourages creative, hands-on play.', specifications: 'Interlocking pieces · illustrated guide · age 6+', names: ['Educational Building Blocks', 'Junior Engineering Bricks', 'Creative Castle Building Set', 'Space Explorer Construction Kit', 'Wooden Architecture Blocks', 'Color Builder Starter Set', 'City Builder Play Kit', 'STEM Bridge Challenge Set', 'Creative Marble Run Kit', 'Little Builder Block Box'] },
  { category: 'Computers', visual: 'laptop', basePrice: 899, description: 'A capable laptop for work, study and everyday creative tasks.', specifications: '15-inch display · 16 GB memory · SSD storage', names: ['Professional Laptop 15', 'CreatorBook Pro 14', 'Everyday Laptop Air 13', 'WorkMate Business Laptop', 'StudioBook Creator 16', 'Campus Laptop 14', 'TravelBook Ultralight 13', 'Nova Performance Laptop', 'Orion Office Laptop', 'ProBook Workstation 15'] },
  { category: 'Home Appliances', visual: 'coffee', basePrice: 149, description: 'A convenient countertop appliance with simple everyday controls.', specifications: 'Energy-efficient · removable parts · one-year example warranty', names: ['Automatic Coffee Machine', 'Compact Espresso Maker', 'BrewMaster Filter Coffee Maker', 'MilkFoam Latte Machine', 'QuickCup Pod Brewer', 'Barista Home Espresso Station', 'DailyBrew Thermal Coffee Maker', 'Grind & Brew Coffee Center', 'Mini Mocha Coffee Machine', 'MorningCup Programmable Brewer'] },
  { category: 'Accessories', visual: 'backpack', basePrice: 45, description: 'A travel-ready backpack with useful compartments for daily essentials.', specifications: 'Water-resistant fabric · padded laptop sleeve · 22 L', names: ['Travel Backpack 22L', 'Commuter Laptop Backpack', 'Weekend Cabin Backpack', 'TrailDay Hiking Pack', 'Urban Rolltop Backpack', 'Compact Day Trip Pack', 'Metro Carry Backpack', 'Lightweight Explorer Bag', 'Classic Canvas Rucksack', 'Expandable Travel Backpack'] },
  { category: 'Home & Living', visual: 'lamp', basePrice: 35, description: 'A refined home accent that adds practical light to a living space.', specifications: 'Warm LED light · adjustable angle · energy-saving', names: ['Modern Table Lamp', 'Arc Reading Floor Lamp', 'Minimal Bedside Light', 'Studio Desk Lamp', 'SoftGlow Wall Light', 'Nordic Ceramic Lamp', 'Adjustable Task Light', 'Ambient Glass Table Lamp', 'Compact Bedside Lamp', 'Sculpted Living Room Light'] },
];

const sampleCatalog: Product[] = Array.from({ length: 120 }, (_, index) => {
  const group = productGroups[index % productGroups.length];
  const model = Math.floor(index / productGroups.length);
  const id = index + 1;
  return { id, category: group.category, visual: group.visual, name: group.names[model], description: group.description, specifications: group.specifications, price: group.basePrice, stock: (id * 7) % 23, imageCount: 1 + (id % 3), videoCount: id % 5 === 0 ? 1 : 0 };
});

const categoryName = (category: Category, language: Language) => {
  const labels: Record<Category, Record<Language, string>> = {
    Electronics: { en: 'Electronics', ru: 'Электроника', uz: 'Elektronika' }, Audio: { en: 'Audio', ru: 'Аудио', uz: 'Audio' }, Clothing: { en: 'Clothing', ru: 'Одежда', uz: 'Kiyim' },
    Toys: { en: 'Toys', ru: 'Игрушки', uz: 'O‘yinchoqlar' }, Accessories: { en: 'Accessories', ru: 'Аксессуары', uz: 'Aksessuarlar' }, Wearables: { en: 'Wearables', ru: 'Носимые устройства', uz: 'Aqlli qurilmalar' },
    Footwear: { en: 'Footwear', ru: 'Обувь', uz: 'Oyoq kiyimlari' }, Computers: { en: 'Computers', ru: 'Компьютеры', uz: 'Kompyuterlar' }, 'Home Appliances': { en: 'Home appliances', ru: 'Бытовая техника', uz: 'Maishiy texnika' }, 'Home & Living': { en: 'Home & living', ru: 'Дом и интерьер', uz: 'Uy va interyer' },
  };
  return labels[category][language] || labels[category].uz;
};

const formatPrice = (value: number, language: Language) => new Intl.NumberFormat(language, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value);

const copy = {
  en: {
    badge: 'Flagship service · interactive example', title: 'Turn Telegram Into Your AI-Powered Online Store', intro: 'Transform your Telegram bot into an intelligent digital store that communicates with customers, recommends products and assists with sales around the clock.',
    products: 'Product catalog', configuration: 'AI configuration', leads: 'Customer leads', search: 'Search products', category: 'Category', all: 'All categories', price: 'Price (USD)', stock: 'Stock availability', inStock: 'In stock', unavailable: 'Out of stock', description: 'Description', specs: 'Specifications', photos: 'Images', videos: 'Videos', save: 'Demo-only product settings', page: 'Page', of: 'of', catalog: 'Sample catalog', items: 'products', size: 'Preview a catalog size', sizes: ['10 products', '100 products', '120 products'], capacity: 'This interactive demonstration uses 120 synthetic products. Supported capacity depends on implementation and deployment configuration.',
    company: 'ZiyoTech AI Systems', adminTitle: 'ZiyoTech Administration Panel', hours: 'Business hours', faq: 'Frequently asked questions', instructions: 'Sales instructions', businessHours: 'Mon–Sat · 09:00–18:00', faqText: 'Delivery options and returns', instructionText: 'Use verified catalog details; ask one helpful question at a time.',
    newLead: 'New inquiry', contacted: 'Contacted', qualified: 'Qualified', converted: 'Converted', leadsNote: 'Sample lead pipeline · no customer records are used.',
    store: 'ZiyoTech AI Store', sample: 'Interactive demonstration · simulated data', customer: 'Customer', assistant: 'ZiyoTech AI Sales Agent', botName: 'ZiyoTech AI Store', next: 'Next message', previous: 'Previous', messagePlaceholder: 'Message', attachFile: 'Attach file', sendMessage: 'Send message in demonstration', keyboardLabel: 'On-screen keyboard (demonstration)', shiftKey: 'Shift', backspaceKey: 'Backspace', symbolKey: 'Numbers and symbols', returnKey: 'Return',
    customerByCategory: { Electronics: 'Hello! I am looking for electronics.', Audio: 'Hello! I am looking for wireless headphones.', Clothing: 'Hello! I am looking for comfortable everyday clothing.', Toys: 'Hello! I am looking for a toy or learning set.', Accessories: 'Hello! I am looking for a practical accessory.', Wearables: 'Hello! I am looking for a fitness watch.', Footwear: 'Hello! I am looking for comfortable shoes.', Computers: 'Hello! I am looking for a work laptop.', 'Home Appliances': 'Hello! I am looking for a coffee machine.', 'Home & Living': 'Hello! I am looking for a lamp for my home.' },
    replies: ['Welcome! What matters most to you: price, features, or style?', 'I’ll search the configured product catalog for matching options.', 'Here are a few options from the sample catalog. You can compare their details below.', 'This item’s saved specifications are shown here. I can also share its available product media.', 'I can note your interest for the sales team. Checkout and payment depend on a separate integration.'],
    inquiry: 'Example inquiry recorded in the lead view', inquiryNote: 'In a configured workflow, collected contact details can be routed to authorized staff.',
  },
  ru: {
    badge: 'Ключевой сервис · интерактивный пример', title: 'Превратите Telegram в AI-интернет-магазин', intro: 'Настройте Telegram-бота как цифровой магазин, который общается с клиентами, рекомендует товары и помогает продавать в любое время.',
    products: 'Каталог товаров', configuration: 'Настройки AI', leads: 'Обращения клиентов', search: 'Поиск товаров', category: 'Категория', all: 'Все категории', price: 'Цена (USD)', stock: 'Остаток', inStock: 'В наличии', unavailable: 'Нет в наличии', description: 'Описание', specs: 'Характеристики', photos: 'Изображения', videos: 'Видео', save: 'Настройки только для демо', page: 'Страница', of: 'из', catalog: 'Пример каталога', items: 'товаров', size: 'Размер каталога в примере', sizes: ['10 товаров', '100 товаров', '120 товаров'], capacity: 'В локальном примере 120 синтетических товаров. Реальный лимит зависит от конфигурации.',
    company: 'ZiyoTech AI Systems', adminTitle: 'Панель администрирования ZiyoTech', hours: 'Часы работы', faq: 'Частые вопросы', instructions: 'Инструкции по продажам', businessHours: 'Пн–Сб · 09:00–18:00', faqText: 'Доставка и возврат', instructionText: 'Использовать подтверждённые данные каталога; задавать по одному полезному вопросу.',
    newLead: 'Новый запрос', contacted: 'Связались', qualified: 'Квалифицирован', converted: 'Конвертирован', leadsNote: 'Пример воронки лидов · данные клиентов не используются.',
    store: 'ZiyoTech AI Store · предпросмотр Telegram', sample: 'Интерактивная демонстрация · тестовые данные', customer: 'Клиент', assistant: 'ZiyoTech AI Sales Agent', botName: 'ZiyoTech AI Store', next: 'Следующее сообщение', previous: 'Назад', messagePlaceholder: 'Сообщение', attachFile: 'Прикрепить файл', sendMessage: 'Отправить сообщение в демо', keyboardLabel: 'Экранная клавиатура (демо)', shiftKey: 'Shift', backspaceKey: 'Удалить символ', symbolKey: 'Цифры и символы', returnKey: 'Ввод',
    customerByCategory: { Electronics: 'Здравствуйте! Ищу электронику.', Audio: 'Здравствуйте! Ищу беспроводные наушники.', Clothing: 'Здравствуйте! Ищу удобную одежду на каждый день.', Toys: 'Здравствуйте! Ищу игрушку или развивающий набор.', Accessories: 'Здравствуйте! Ищу практичный аксессуар.', Wearables: 'Здравствуйте! Ищу фитнес-часы.', Footwear: 'Здравствуйте! Ищу удобную обувь.', Computers: 'Здравствуйте! Ищу ноутбук для работы.', 'Home Appliances': 'Здравствуйте! Ищу кофемашину.', 'Home & Living': 'Здравствуйте! Ищу лампу для дома.' },
    replies: ['Добро пожаловать! Что важнее: цена, функции или стиль?', 'Проверю подходящие товары в настроенном каталоге.', 'Вот несколько вариантов из примера каталога. Ниже можно сравнить их характеристики.', 'Здесь показаны сохранённые характеристики. Также могу поделиться доступными медиа товара.', 'Могу передать интерес команде продаж. Оформление заказа и оплата требуют отдельной интеграции.'],
    inquiry: 'Пример обращения отображён в разделе лидов', inquiryNote: 'В настроенном процессе обращение можно передать уполномоченным сотрудникам.',
  },
  uz: {
    badge: 'Asosiy xizmat · interaktiv namuna', title: 'Telegram’ni AI asosidagi onlayn do‘konga aylantiring', intro: 'Telegram botingizni mijozlar bilan muloqot qiladigan, mahsulot tavsiya etadigan va savdoga tun-u kun yordam beradigan raqamli do‘konga aylantiring.',
    products: 'Mahsulot katalogi', configuration: 'AI sozlamalari', leads: 'Mijoz murojaatlari', search: 'Mahsulotlarni qidirish', category: 'Toifa', all: 'Barcha toifalar', price: 'Narx (USD)', stock: 'Zaxira', inStock: 'Mavjud', unavailable: 'Mavjud emas', description: 'Tavsif', specs: 'Xususiyatlar', photos: 'Rasmlar', videos: 'Videolar', save: 'Faqat demo sozlamasi', page: 'Sahifa', of: '/', catalog: 'Namuna katalog', items: 'mahsulot', size: 'Katalog namuna hajmi', sizes: ['10 ta mahsulot', '100 ta mahsulot', '120 ta mahsulot'], capacity: 'Ushbu mahalliy demoda 120 ta sun’iy mahsulot bor. Haqiqiy limit joriy etish sozlamalariga bog‘liq.',
    company: 'ZiyoTech AI Systems', adminTitle: 'ZiyoTech boshqaruv paneli', hours: 'Ish vaqti', faq: 'Ko‘p so‘raladigan savollar', instructions: 'Savdo ko‘rsatmalari', businessHours: 'Du–Sh · 09:00–18:00', faqText: 'Yetkazib berish va qaytarish', instructionText: 'Tasdiqlangan katalog ma’lumotidan foydalaning; bir safar bitta foydali savol bering.',
    newLead: 'Yangi murojaat', contacted: 'Bog‘lanildi', qualified: 'Saralandi', converted: 'Mijozga aylandi', leadsNote: 'Namuna lead jarayoni · mijozlar yozuvlari ishlatilmaydi.',
    store: 'ZiyoTech AI Store · Telegram ko‘rinishi', sample: 'Interaktiv namoyish · simulyatsiya ma’lumotlari', customer: 'Mijoz', assistant: 'ZiyoTech AI Sales Agent', botName: 'ZiyoTech AI Store', next: 'Keyingi xabar', previous: 'Oldingi', messagePlaceholder: 'Xabar', attachFile: 'Fayl biriktirish', sendMessage: 'Demo xabarini yuborish', keyboardLabel: 'Ekran klaviaturasi (demo)', shiftKey: 'Shift', backspaceKey: 'Belgini o‘chirish', symbolKey: 'Raqamlar va belgilar', returnKey: 'Kiritish',
    customerByCategory: { Electronics: 'Salom! Elektronika izlayapman.', Audio: 'Salom! Simsiz quloqchin izlayapman.', Clothing: 'Salom! Har kuni kiyish uchun qulay kiyim izlayapman.', Toys: 'Salom! O‘yinchoq yoki o‘quv to‘plami izlayapman.', Accessories: 'Salom! Qulay aksessuar izlayapman.', Wearables: 'Salom! Aqlli fitnes soati izlayapman.', Footwear: 'Salom! Qulay oyoq kiyim izlayapman.', Computers: 'Salom! Ish uchun noutbuk izlayapman.', 'Home Appliances': 'Salom! Qahva mashinasi izlayapman.', 'Home & Living': 'Salom! Uy uchun chiroq izlayapman.' },
    replies: ['Xush kelibsiz! Siz uchun nima muhim: narx, xususiyat yoki uslub?', 'Sozlangan mahsulot katalogidan mos variantlarni qidiraman.', 'Mana namuna katalogidagi variantlar. Tafsilotlarini quyida solishtiring.', 'Mahsulotning saqlangan xususiyatlari shu yerda. Mavjud media fayllarini ham yuborishim mumkin.', 'Qiziqishingizni savdo jamoasiga yozib qo‘yaman. Buyurtma va to‘lov alohida integratsiyani talab qiladi.'],
    inquiry: 'Murojaat namunasi leadlar bo‘limida ko‘rsatildi', inquiryNote: 'Sozlangan jarayonda murojaat vakolatli xodimlarga uzatilishi mumkin.',
  },
} as const;

const ProductArt: React.FC<{ product: Product }> = ({ product }) => {
  const icons = { smartphone: Smartphone, audio: Headphones, clothing: Shirt, toy: Blocks, handbag: Handbag, watch: Watch, shoe: Footprints, blocks: Blocks, laptop: Laptop, coffee: Coffee, backpack: Backpack, lamp: LampDesk };
  const Icon = icons[product.visual];
  return <div role="img" aria-label={product.name} className="grid h-full min-h-20 w-full place-items-center bg-gradient-to-br from-indigo-950 via-slate-900 to-cyan-950 text-cyan-200"><Icon className="h-8 w-8" /></div>;
};

export const AiTelegramStoreShowcase: React.FC<Props> = ({ language }) => {
  const t = copy[language] || copy.uz;
  const [catalog, setCatalog] = useState<Product[]>(sampleCatalog);
  const [catalogLimit, setCatalogLimit] = useState(120);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'All'>('All');
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState(2);
  const [adminTab, setAdminTab] = useState<AdminTab>('products');
  const [step, setStep] = useState(0);
  const [instruction, setInstruction] = useState<string>(t.instructionText);
  const [demoMessage, setDemoMessage] = useState('');
  const [sentDemoMessages, setSentDemoMessages] = useState<string[]>([]);
  const [keyboardShift, setKeyboardShift] = useState(true);
  const [keyboardSymbols, setKeyboardSymbols] = useState(false);
  const conversationRef = useRef<HTMLDivElement>(null);

  const filteredCatalog = useMemo(() => catalog.filter((item) => (category === 'All' || item.category === category) && `${item.name} ${item.category} ${item.description}`.toLowerCase().includes(query.toLowerCase())).slice(0, catalogLimit), [catalog, category, query, catalogLimit]);
  const pageSize = 6;
  const pageCount = Math.max(1, Math.ceil(filteredCatalog.length / pageSize));
  const pageItems = filteredCatalog.slice(page * pageSize, (page + 1) * pageSize);
  const selected = catalog.find((item) => item.id === selectedId) || catalog[0];
  const recommendations = [selected, ...catalog.filter((item) => item.category === selected.category && item.id !== selected.id)].slice(0, 3);
  const stepCount = 5;

  const changePrice = (value: number) => setCatalog((items) => items.map((item) => item.id === selected.id ? { ...item, price: Math.max(0, value || 0) } : item));
  const selectProduct = (id: number) => { setSelectedId(id); setPage(Math.max(0, Math.floor(filteredCatalog.findIndex((item) => item.id === id) / pageSize))); };
  const sendDemoMessage = () => {
    const message = demoMessage.trim();
    if (!message) return;
    setSentDemoMessages((messages) => [...messages, message]);
    setDemoMessage('');
  };
  const handleDemoKey = (key: string) => {
    if (key === 'shift') { setKeyboardShift((value) => !value); return; }
    if (key === 'symbols') { setKeyboardSymbols((value) => !value); return; }
    if (key === 'backspace') { setDemoMessage((value) => value.slice(0, -1)); return; }
    if (key === 'space') { setDemoMessage((value) => `${value} `); return; }
    if (key === 'emoji') { setDemoMessage((value) => `${value}😊`); return; }
    if (key === 'return') { sendDemoMessage(); return; }
    setDemoMessage((value) => `${value}${keyboardShift ? key.toUpperCase() : key}`);
    if (keyboardShift) setKeyboardShift(false);
  };
  useEffect(() => {
    const area = conversationRef.current;
    if (area) area.scrollTop = area.scrollHeight;
  }, [step, selectedId, sentDemoMessages]);
  const keyClass = 'grid h-8 min-w-0 flex-1 select-none place-items-center rounded-md border border-slate-600/70 bg-[#273244] text-xs font-medium text-slate-100 shadow-[0_1px_0_rgba(255,255,255,0.12)] active:translate-y-px active:bg-slate-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300 sm:h-9';
  const renderKey = (key: string, label = key, ariaLabel?: string, className = '') => <button key={key} type="button" aria-label={ariaLabel || label} onClick={() => handleDemoKey(key)} className={`${keyClass} ${className}`}>{label}</button>;

  return <section aria-labelledby="telegram-store-title" className="mt-16 rounded-3xl border border-cyan-900/50 bg-[#07101d] p-5 shadow-xl shadow-cyan-950/10 sm:p-8 lg:p-10">
    <div className="mx-auto mb-8 max-w-4xl text-center"><span className="inline-flex items-center gap-2 rounded-full border border-cyan-800/70 bg-cyan-950/50 px-3 py-1 text-[10px] font-semibold uppercase tracking-[.15em] text-cyan-200"><Send className="h-3.5 w-3.5" />{t.badge}</span><h3 id="telegram-store-title" className="mt-4 text-2xl font-bold leading-tight text-white sm:text-4xl">{t.title}</h3><p className="mx-auto mt-3 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">{t.intro}</p></div>

    <div className="mb-6 grid items-stretch gap-5 xl:grid-cols-[1.1fr_.9fr]">
      <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h4 className="font-semibold text-white">{t.adminTitle}</h4><p className="mt-1 text-[10px] text-slate-400">{t.company} · {t.products}</p><p className="mt-1 text-[9px] text-slate-500">{t.sample}</p></div><span className="rounded-full border border-cyan-900/60 bg-cyan-950/30 px-3 py-1.5 text-[10px] text-cyan-200">{filteredCatalog.length} {t.items}</span></div>
        <div className="mb-4 flex flex-wrap gap-2">{(['products', 'configuration', 'leads'] as const).map((tab) => <button key={tab} type="button" aria-pressed={adminTab === tab} onClick={() => setAdminTab(tab)} className={`rounded-lg border px-3 py-2 text-[10px] font-semibold ${adminTab === tab ? 'border-cyan-800 bg-cyan-950/60 text-cyan-100' : 'border-slate-800 text-slate-400 hover:text-white'}`}>{t[tab]}</button>)}</div>

        {adminTab === 'products' && <>
          <div className="mb-3 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <label className="relative"><span className="sr-only">{t.search}</span><Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder={t.search} className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-700 focus:outline-none" /></label>
            <label><span className="sr-only">{t.category}</span><select value={category} onChange={(event) => { setCategory(event.target.value as Category | 'All'); setPage(0); }} className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200"><option value="All">{t.all}</option>{(['Electronics', 'Audio', 'Clothing', 'Toys', 'Accessories', 'Wearables', 'Footwear', 'Computers', 'Home Appliances', 'Home & Living'] as const).map((value) => <option key={value} value={value}>{categoryName(value, language)}</option>)}</select></label>
            <label><span className="sr-only">{t.size}</span><select value={catalogLimit} onChange={(event) => { setCatalogLimit(Number(event.target.value)); setPage(0); }} className="w-full rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200">{[10, 100, 120].map((value, index) => <option key={value} value={value}>{t.sizes[index]}</option>)}</select></label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{pageItems.map((item) => <button key={item.id} type="button" aria-pressed={selectedId === item.id} onClick={() => selectProduct(item.id)} className={`overflow-hidden rounded-xl border text-left transition-colors ${selectedId === item.id ? 'border-cyan-700 ring-1 ring-cyan-800/50' : 'border-slate-800 hover:border-slate-700'}`}><div className="aspect-[1.8]"><ProductArt product={item} /></div><div className="p-3"><p className="truncate text-[11px] font-semibold text-white">{item.name}</p><p className="mt-1 text-[9px] text-slate-500">{categoryName(item.category, language)}</p><div className="mt-2 flex items-center justify-between gap-2"><span className="text-[10px] font-bold text-cyan-200">{formatPrice(item.price, language)}</span><span className={`text-[9px] ${item.stock ? 'text-emerald-300' : 'text-amber-300'}`}>{item.stock ? `${t.inStock}: ${item.stock}` : t.unavailable}</span></div></div></button>)}</div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[9px] text-slate-500">{t.size}: {catalogLimit} · {t.sample}</p><div className="flex items-center gap-2"><button type="button" aria-label={t.previous} disabled={!page} onClick={() => setPage((value) => Math.max(0, value - 1))} className="rounded-lg border border-slate-700 p-2 text-slate-300 disabled:opacity-40"><ChevronLeft className="h-3.5 w-3.5" /></button><span className="text-[10px] tabular-nums text-slate-400">{t.page} {page + 1} {t.of} {pageCount}</span><button type="button" aria-label={t.next} disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} className="rounded-lg border border-slate-700 p-2 text-slate-300 disabled:opacity-40"><ChevronRight className="h-3.5 w-3.5" /></button></div></div>
          <div className="mt-3 grid gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3 sm:grid-cols-[1fr_160px]"><div><p className="text-[10px] font-semibold text-white">{selected.name}</p><p className="mt-1 text-[9px] leading-relaxed text-slate-400">{selected.description}</p><p className="mt-1 text-[9px] text-slate-500">{t.specs}: {selected.specifications} · {t.photos}: {selected.imageCount} · {t.videos}: {selected.videoCount}</p></div><label className="text-[9px] text-slate-400">{t.price}<input type="number" min="0" step="1" value={selected.price} onChange={(event) => changePrice(Number(event.target.value))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white focus:border-cyan-700 focus:outline-none" /></label><p className="flex items-center gap-2 text-[9px] text-slate-500 sm:col-span-2"><Check className="h-3 w-3 text-emerald-300" />{t.save}</p></div>
        </>}

        {adminTab === 'configuration' && <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"><div><p className="text-[10px] font-semibold text-white">{t.company}</p><p className="mt-1 text-xs text-slate-300">{t.company}</p></div><div className="grid gap-2 sm:grid-cols-2"><div className="rounded-lg border border-slate-800 p-3"><p className="text-[9px] text-slate-500">{t.hours}</p><p className="mt-1 text-[10px] text-slate-200">{t.businessHours}</p></div><div className="rounded-lg border border-slate-800 p-3"><p className="text-[9px] text-slate-500">{t.faq}</p><p className="mt-1 text-[10px] text-slate-200">{t.faqText}</p></div></div><label className="block text-[9px] text-slate-400">{t.instructions}<textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-200 focus:border-cyan-700 focus:outline-none" /></label><p className="text-[9px] text-slate-500">{t.save}</p></div>}

        {adminTab === 'leads' && <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{[t.newLead, t.contacted, t.qualified, t.converted].map((label, index) => <div key={label} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3"><p className="text-[9px] text-slate-500">0{index + 1}</p><p className="mt-2 text-[10px] font-semibold text-slate-200">{label}</p><p className="mt-2 text-[9px] text-cyan-200">{index === 0 ? '1' : '0'}</p></div>)}<p className="text-[9px] text-slate-500 sm:col-span-2 lg:col-span-4">{t.leadsNote}</p></div>}
      </div>

      <div className="mx-auto w-full max-w-[380px] rounded-[2.25rem] border border-slate-700 bg-slate-900 p-2 shadow-2xl shadow-black/40">
        <div className="flex h-[680px] min-h-[610px] flex-col overflow-hidden rounded-[1.8rem] bg-[#0b1723]">
          <div className="flex h-7 shrink-0 items-center justify-between bg-[#101e2d] px-5 text-[9px] font-semibold text-slate-100">
            <span>9:41</span><div className="flex items-center gap-1.5"><Signal aria-hidden="true" className="h-3 w-3" /><Wifi aria-hidden="true" className="h-3 w-3" /><Battery aria-hidden="true" className="h-3.5 w-3.5" /></div>
          </div>
          <div className="flex shrink-0 items-center gap-2 border-b border-slate-800 bg-[#101e2d] px-3 py-2.5">
            <ArrowLeft aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-200" />
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cyan-700/40 text-cyan-100"><Bot className="h-4 w-4" /></span>
            <div className="min-w-0 flex-1"><p className="truncate text-[11px] font-semibold text-white">{t.botName}</p><p className="text-[8px] text-emerald-300">{t.assistant}</p></div>
            <span className="rounded-full border border-cyan-900/60 px-2 py-1 text-[8px] text-cyan-200">{t.sample}</span>
          </div>

          <div ref={conversationRef} role="log" aria-live="polite" aria-label={`${t.botName} conversation`} className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-800/40 via-[#0b1723] to-[#0b1723] px-3 py-3">
            <div className="mx-auto w-fit rounded-full bg-slate-800/80 px-3 py-1 text-[8px] text-slate-400">Telegram · demo</div>
            <div className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#174b68] p-3 text-[11px] leading-relaxed text-white"><span className="mb-1 block text-[8px] font-semibold text-cyan-100">{t.customer}</span>{t.customerByCategory[selected.category]}<span className="mt-1 block text-right text-[8px] text-cyan-100/60">12:04</span></div>
            <div className="max-w-[96%] rounded-2xl rounded-tl-sm bg-slate-800 p-3 text-[11px] leading-relaxed text-slate-100"><span className="mb-1 block text-[8px] font-semibold text-cyan-300">{t.assistant}</span>{step === 0 ? t.replies[0] : step === 1 ? t.replies[1] : step === 2 ? t.replies[2] : step === 3 ? t.replies[3] : t.replies[4]}
              {(step === 2 || step === 3) && <div className="mt-2 space-y-2">{recommendations.map((item) => <div key={item.id} className="overflow-hidden rounded-lg border border-slate-700 bg-slate-900/70"><div className="flex items-center gap-2 p-2"><div className="h-11 w-14 shrink-0 overflow-hidden rounded-md"><ProductArt product={item} /></div><div className="min-w-0 flex-1"><p className="break-words text-[9px] font-semibold text-white">{item.name}</p><p className="mt-0.5 text-[8px] leading-snug text-slate-400">{item.description}</p><p className="mt-1 text-[9px] font-semibold text-cyan-200">{formatPrice(item.price, language)} · {item.stock ? `${t.inStock}: ${item.stock}` : t.unavailable}</p></div></div>{step === 3 && <div className="border-t border-slate-800 px-2 py-1.5 text-[8px] leading-relaxed text-slate-400">{item.specifications} · {t.photos}: {item.imageCount} · {t.videos}: {item.videoCount}</div>}</div>)}</div>}
              <span className="mt-1 block text-right text-[8px] text-slate-500">12:04 <Check className="ml-1 inline h-3 w-3 text-cyan-300" /></span>
            </div>
            {sentDemoMessages.map((message, index) => <div key={`${index}-${message}`} className="ml-auto max-w-[90%] rounded-2xl rounded-tr-sm bg-[#174b68] p-3 text-[11px] leading-relaxed text-white"><span className="mb-1 block text-[8px] font-semibold text-cyan-100">{t.customer} · demo</span>{message}</div>)}
          </div>

          <form onSubmit={(event) => { event.preventDefault(); sendDemoMessage(); }} className="flex shrink-0 items-center gap-2 border-t border-slate-800 bg-[#101e2d] px-2.5 py-2">
            <button type="button" aria-label={t.attachFile} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400"><Paperclip className="h-4 w-4" /></button>
            <input aria-label={t.messagePlaceholder} value={demoMessage} onChange={(event) => setDemoMessage(event.target.value)} placeholder={t.messagePlaceholder} className="h-9 min-w-0 flex-1 rounded-full border border-slate-700 bg-slate-950 px-3 text-[10px] text-white placeholder:text-slate-500 focus:border-cyan-700 focus:outline-none" />
            <button type="submit" aria-label={t.sendMessage} disabled={!demoMessage.trim()} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-cyan-600 text-white transition-colors hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"><Send className="h-3.5 w-3.5" /></button>
          </form>

          <div aria-label={t.keyboardLabel} className="shrink-0 space-y-1.5 border-t border-slate-800 bg-[#182230] px-1.5 pb-2 pt-1.5">
            <div className="flex h-5 items-center justify-around text-[8px] text-slate-400"><span>ZiyoTech</span><span className="text-slate-600">│</span><span>AI</span><span className="text-slate-600">│</span><span>Store</span></div>
            {(keyboardSymbols ? ['1234567890', '@#$%&*()-'] : ['qwertyuiop', 'asdfghjkl']).map((row, rowIndex) => <div key={`${keyboardSymbols}-${rowIndex}`} className={`flex justify-center gap-1 ${rowIndex === 1 ? 'px-3' : ''}`}>{Array.from(row).map((letter) => renderKey(letter, keyboardShift && !keyboardSymbols ? letter.toUpperCase() : letter))}</div>)}
            <div className="flex justify-center gap-1">
              <button type="button" aria-label={t.shiftKey} aria-pressed={keyboardShift} onClick={() => handleDemoKey('shift')} className="grid h-8 w-10 shrink-0 place-items-center rounded-md border border-slate-600/70 bg-[#354255] text-slate-100 shadow-[0_1px_0_rgba(255,255,255,0.12)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300 sm:h-9"><ArrowUp className="h-4 w-4" /></button>
              {Array.from(keyboardSymbols ? '[]{}<>?' : 'zxcvbnm').map((letter) => renderKey(letter, keyboardShift && !keyboardSymbols ? letter.toUpperCase() : letter))}
              <button type="button" aria-label={t.backspaceKey} onClick={() => handleDemoKey('backspace')} className="grid h-8 w-10 shrink-0 place-items-center rounded-md border border-slate-600/70 bg-[#354255] text-slate-100 shadow-[0_1px_0_rgba(255,255,255,0.12)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-300 sm:h-9"><Delete className="h-4 w-4" /></button>
            </div>
            <div className="flex justify-center gap-1">
              <button type="button" aria-label={t.symbolKey} onClick={() => handleDemoKey('symbols')} className="h-8 shrink-0 rounded-md border border-slate-600/70 bg-[#354255] px-2 text-[9px] font-semibold text-slate-100 shadow-[0_1px_0_rgba(255,255,255,0.12)] sm:h-9">{keyboardSymbols ? 'ABC' : '?123'}</button>
              {renderKey(',', ',', 'Comma', 'max-w-8')}
              <button type="button" aria-label="Emoji" onClick={() => handleDemoKey('emoji')} className="grid h-8 w-9 shrink-0 place-items-center rounded-md border border-slate-600/70 bg-[#354255] text-slate-100 shadow-[0_1px_0_rgba(255,255,255,0.12)] sm:h-9"><Smile className="h-4 w-4" /></button>
              <button type="button" aria-label="Space" onClick={() => handleDemoKey('space')} className="h-8 min-w-0 flex-1 rounded-md border border-slate-600/70 bg-[#273244] text-[8px] text-slate-400 shadow-[0_1px_0_rgba(255,255,255,0.12)] sm:h-9">English (US)</button>
              {renderKey('.', '.', 'Period', 'max-w-8')}
              <button type="button" aria-label={t.returnKey} onClick={() => handleDemoKey('return')} className="h-8 shrink-0 rounded-md border border-slate-600/70 bg-[#354255] px-2 text-[9px] font-semibold text-slate-100 shadow-[0_1px_0_rgba(255,255,255,0.12)] sm:h-9">↵</button>
            </div>
          </div>
          <div className="flex h-5 shrink-0 items-center justify-center bg-[#182230] pb-1"><span aria-hidden="true" className="h-1 w-24 rounded-full bg-slate-300/70" /></div>
        </div>
      </div>
      <div className="mx-auto mt-3 flex w-full max-w-[380px] items-center justify-between gap-3">
        <button type="button" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} className="inline-flex min-w-0 items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-[9px] text-slate-300 disabled:opacity-40"><ArrowLeft className="h-3 w-3 shrink-0" />{t.previous}</button>
        <span className="text-[9px] tabular-nums text-slate-500">{step + 1} / {stepCount}</span>
        <button type="button" onClick={() => setStep((step + 1) % stepCount)} className="inline-flex min-w-0 items-center gap-1 rounded-lg bg-cyan-700 px-3 py-2 text-[9px] font-semibold text-white"><span>{t.next}</span><ArrowRight className="h-3 w-3 shrink-0" /></button>
      </div>
    </div>
    {step === stepCount - 1 && <p role="status" className="mx-auto mt-4 flex max-w-xl items-start justify-center gap-2 rounded-xl border border-emerald-900/60 bg-emerald-950/20 p-3 text-center text-[10px] text-emerald-200"><UsersRound className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t.inquiry}. {t.inquiryNote}</p>}

    <p className="mt-4 text-center text-[9px] text-slate-500">{t.capacity}</p>
  </section>;
};
