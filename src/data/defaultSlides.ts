export type SlideLayout =
  | 'cover_bismillah'
  | 'toc_grid'
  | 'hero_split'
  | 'compare_split'
  | 'image_pillars'
  | 'steps_horizontal'
  | 'cards_grid'
  | 'wave_timeline'
  | 'hub_spoke'
  | 'quote_summary'
  | 'closing';

export type SlideAccent = 'rose' | 'indigo' | 'amber' | 'emerald' | 'slate';

export interface PresentationSlideItem {
  id: string;
  badge?: string;
  title: string;
  description?: string;
  icon?: string;
  group?: 'left' | 'right' | 'center' | 'metric';
  accent?: SlideAccent;
}

export interface PresentationSlide {
  id: number;
  order_index: number;
  active: number;
  chapter: string;
  chapter_index: number;
  layout: SlideLayout;
  theme: 'dark' | 'light';
  kicker: string;
  title: string;
  subtitle: string;
  icon: string;
  image_url: string;
  quote: string;
  footer_note: string;
  items: PresentationSlideItem[];
}

export const PRESENTATION_CHAPTERS: { index: number; title: string; icon: string }[] = [
  { index: 1, title: 'مقدمه و ضرورت', icon: 'compass' },
  { index: 2, title: 'ساختار و منابع', icon: 'building' },
  { index: 3, title: 'بحران و تاب‌آوری', icon: 'shield' },
  { index: 4, title: 'زنجیره تأمین و فرهنگ', icon: 'users' },
  { index: 5, title: 'نقشه راه و جمع‌بندی', icon: 'target' },
];

export const SLIDE_LAYOUT_OPTIONS: { value: SlideLayout; label: string; description: string }[] = [
  { value: 'cover_bismillah', label: 'کاور آغازین', description: 'بسم‌الله، عنوان اصلی و تصویر تمام‌صفحه' },
  { value: 'toc_grid', label: 'فهرست مطالب', description: 'کارت‌های شماره‌دار فصل‌های ارائه' },
  { value: 'hero_split', label: 'سوال محوری + تصویر', description: 'تصویر بزرگ در کنار پرسش و کارت‌های کلیدی' },
  { value: 'compare_split', label: 'مقایسه دوتایی', description: 'مقابله دو رویکرد (چپ / راست)' },
  { value: 'image_pillars', label: 'تصویر + محورها', description: 'تصویر اختصاصی در کنار کارت‌ها و شاخص‌ها' },
  { value: 'steps_horizontal', label: 'گام‌های پیاپی', description: 'فرآیند مرحله‌ای افقی همراه با پیکان' },
  { value: 'cards_grid', label: 'شبکه کارت‌ها (A–F)', description: 'کارت‌های چندستونه با سرستون رنگی' },
  { value: 'wave_timeline', label: 'تایم‌لاین موجی', description: 'مسیر منحنی ۶ اقدام عملیاتی' },
  { value: 'hub_spoke', label: 'دیاگرام مرکزی', description: 'هسته مرکزی متصل به نقش‌ها و ارکان' },
  { value: 'quote_summary', label: 'جمع‌بندی و نقل‌قول', description: '۴ نکته اصلاحی همراه با سوال پایانی' },
  { value: 'closing', label: 'اسلاید پایانی', description: 'سپاس‌گزاری و پیام اختتامیه' },
];

export const SLIDE_ICON_OPTIONS: string[] = [
  'shield', 'compass', 'target', 'users', 'building', 'layers', 'lock', 'cpu',
  'activity', 'award', 'check-circle', 'alert-circle', 'clock', 'calendar',
  'database', 'file-text', 'book-open', 'network', 'refresh', 'sparkles',
  'trophy', 'settings', 'gift', 'monitor', 'map-pin',
];

export function buildDefaultPresentationSlides(): PresentationSlide[] {
  return [
    {
      id: 1,
      order_index: 1,
      active: 1,
      chapter: 'مقدمه و ضرورت',
      chapter_index: 1,
      layout: 'cover_bismillah',
      theme: 'dark',
      kicker: 'هفته ملی امنیت سایبری ۱۴۰۵',
      title: 'امنیت سایبری؛ ضرورت راهبردی و مسئولیت مشترک',
      subtitle: 'نشست تخصصی مدیران و کارشناسان فناوری اطلاعات، مسئولان حراست و نمایندگان دستگاه‌های اجرایی',
      icon: 'shield',
      image_url: '/assets/presentation/pres_cover_shield.jpg',
      quote: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      footer_note: 'فرصتی برای گفت‌وگو، تبادل تجربه و ترسیم مسیر عملیاتی مشترک',
      items: [
        { id: 'c1', badge: '۳۰۰+', title: 'مدیران و کارشناسان', description: 'فناوری اطلاعات، امنیت و حراست' },
        { id: 'c2', badge: '۵ فصل', title: 'محورهای کلیدی', description: 'از راهبرد تا نقشه راه عملیاتی' },
        { id: 'c3', badge: '۱ هدف', title: 'ارتقای تاب‌آوری', description: 'استمرار خدمات و حفاظت از داده‌ها' },
      ],
    },
    {
      id: 2,
      order_index: 2,
      active: 1,
      chapter: 'مقدمه و ضرورت',
      chapter_index: 1,
      layout: 'toc_grid',
      theme: 'light',
      kicker: 'ساختار نشست',
      title: 'فهرست مطالب ارائه',
      subtitle: 'مروری هدفمند بر ۱۵ محور اصلی سخنرانی در ۵ فصل راهبردی',
      icon: 'list',
      image_url: '',
      quote: 'امنیت سایبری نه یک پروژه مقطعی، بلکه فرآیندی مستمر و مسئولیتی مشترک است.',
      footer_note: 'برای پرش سریع به هر فصل، روی کارت مربوطه کلیک کنید (ویژه ارائه‌دهنده)',
      items: [
        { id: 't1', badge: '۰۱', title: 'مقدمه و ضرورت راهبردی', description: 'پرسش آغازین، وابستگی خدمات و تغییر نگاه از واکنشی به پیشگیرانه', icon: 'compass', accent: 'rose' },
        { id: 't2', badge: '۰۲', title: 'ساختار، نیروی انسانی و منابع', description: 'متولی پاسخگو، هم‌افزایی حراست و IT، بودجه و اثربخشی الزامات', icon: 'building', accent: 'indigo' },
        { id: 't3', badge: '۰۳', title: 'بحران، تاب‌آوری و اصول فنی', description: 'مدیریت حوادث، RTO و RPO، پایش مستمر و اصل حداقل دسترسی', icon: 'shield', accent: 'emerald' },
        { id: 't4', badge: '۰۴', title: 'زنجیره تأمین، فرهنگ و آینده', description: 'امنیت پیمانکاران، آموزش لایه‌ای و فرصت‌ها و ریسک‌های هوش مصنوعی', icon: 'users', accent: 'amber' },
        { id: 't5', badge: '۰۵', title: 'نقشه راه و جمع‌بندی نهایی', description: '۶ اقدام عملی مشترک، نقش ۵ رکن سازمان و تصمیم فردا صبح', icon: 'target', accent: 'rose' },
      ],
    },
    {
      id: 3,
      order_index: 3,
      active: 1,
      chapter: 'مقدمه و ضرورت',
      chapter_index: 1,
      layout: 'hero_split',
      theme: 'dark',
      kicker: 'پرسش کلیدی آغاز نشست',
      title: 'اگر فردا صبح سامانه‌ها از دسترس خارج شوند، آماده‌ایم؟',
      subtitle: 'تصور کنید اطلاعات سازمان در دسترس نباشد و خدمات الکترونیکی متوقف شود؛ اولین پاسخ ما چیست؟',
      icon: 'alert-circle',
      image_url: '/assets/presentation/pres_morning_alert.jpg',
      quote: 'امنیت سایبری دقیقاً از همین نقطه آغاز می‌شود: آمادگی برای زمانی که ممکن است اتفاق بیفتد.',
      footer_note: 'مقدمه و طرح مسئله برای دستگاه‌های اجرایی',
      items: [
        { id: 'q1', badge: '۱', title: 'مرجع تصمیم‌گیری', description: 'در لحظه بحران چه کسی تصمیم نهایی می‌گیرد و مسئولیت حادثه با کیست؟', icon: 'user', accent: 'rose' },
        { id: 'q2', badge: '۲', title: 'نقطه شروع بازیابی', description: 'آیا نسخه پشتیبان سالم، آزمایش‌شده و قابل اتکا در اختیار داریم؟', icon: 'refresh', accent: 'amber' },
        { id: 'q3', badge: '۳', title: 'هماهنگی واحدها', description: 'آیا مسیر ارتباطی IT، حراست و مدیریت ارشد از قبل تعریف شده است؟', icon: 'network', accent: 'indigo' },
        { id: 'q4', badge: '۴', title: 'تداوم خدمت ضروری', description: 'آیا می‌توانیم خدمات حیاتی مردم را در شرایط بحران ادامه دهیم؟', icon: 'activity', accent: 'emerald' },
      ],
    },
    {
      id: 4,
      order_index: 4,
      active: 1,
      chapter: 'مقدمه و ضرورت',
      chapter_index: 1,
      layout: 'compare_split',
      theme: 'light',
      kicker: 'بخش اول · ضرورت راهبردی',
      title: 'چرا امنیت سایبری امروز یک ضرورت راهبردی است؟',
      subtitle: 'اختلال در یک سامانه می‌تواند زنجیره‌ای از خدمات را متوقف کند؛ بنابراین امنیت مسئولیت تمام سازمان است.',
      icon: 'compass',
      image_url: '',
      quote: 'هیچ سازمانی صرفاً به‌دلیل کوچک بودن یا نداشتن اطلاعات طبقه‌بندی‌شده از تهدید مصون نیست.',
      footer_note: 'چرخه امنیت: شناخت دارایی → ارزیابی ریسک → کنترل‌ها → پایش → بهبود مستمر',
      items: [
        { id: 's1', group: 'right', badge: 'نگاه سنتی', title: 'واکنشی و تجهیزمحور', description: 'اتکا به خرید چند نرم‌افزار و دیوار آتش، بدون پیگیری فرآیندهای مستمر', icon: 'alert-circle', accent: 'slate' },
        { id: 's2', group: 'right', badge: 'نگاه سنتی', title: 'محدود به واحد فناوری اطلاعات', description: 'انتظار اینکه کارشناس IT به تنهایی بار امنیت کل سازمان را به دوش بکشد', icon: 'lock', accent: 'slate' },
        { id: 's3', group: 'right', badge: 'نگاه سنتی', title: 'اقدام پس از وقوع حادثه', description: 'منتظر ماندن تا بروز رخداد و سپس جست‌وجوی مقصر و رفع اضطراری مشکل', icon: 'clock', accent: 'slate' },
        { id: 's4', group: 'left', badge: 'رویکرد راهبردی', title: 'مدیریت پیشگیرانه ریسک', description: 'سنجش آمادگی، میزان خسارت احتمالی و سرعت بازگشت به وضعیت عادی', icon: 'shield', accent: 'rose' },
        { id: 's5', group: 'left', badge: 'رویکرد راهبردی', title: 'مسئولیت تمام سازمان', description: 'هم‌افزایی مدیران ارشد، IT، حراست و تمامی کاربران در زنجیره حفاظت', icon: 'users', accent: 'indigo' },
        { id: 's6', group: 'left', badge: 'رویکرد راهبردی', title: 'فرآیند مستمر و زنده', description: 'شناخت دارایی‌ها، کنترل مؤثر، پایش پیوسته و بهبود مداوم سطح دفاعی', icon: 'refresh', accent: 'emerald' },
      ],
    },
    {
      id: 5,
      order_index: 5,
      active: 1,
      chapter: 'ساختار و منابع',
      chapter_index: 2,
      layout: 'image_pillars',
      theme: 'light',
      kicker: 'بخش دوم و سوم · ساختار و نیروی انسانی',
      title: 'متولی پاسخگو، حمایت مدیریت و همکاری بین‌بخشی',
      subtitle: 'بسیاری از مشکلات امنیتی، قبل از آنکه فنی باشند، ریشه در ساختار، شرح وظایف و کمبود هم‌افزایی دارند.',
      icon: 'users',
      image_url: '/assets/presentation/pres_team_synergy.jpg',
      quote: 'مسئولیتی که تعریف نشده باشد، قابل مطالبه و پاسخگویی هم نخواهد بود.',
      footer_note: 'زبان مشترک میان مدیریت، فناوری اطلاعات و حراست کلید کاهش ریسک‌های داخلی و بیرونی است',
      items: [
        { id: 'g1', badge: 'ساختار', title: 'تفکیک سیاست‌گذاری، اجرا و نظارت', description: 'وجود متولی مشخص با اختیار، ابزار و پشتیبانی واقعی مدیریت ارشد', icon: 'building', accent: 'indigo' },
        { id: 'g2', badge: 'تخصص', title: 'نیروی متخصص و چندبعدی', description: 'ترکیب دانش شبکه، مدیریت دسترسی، تحلیل رخداد و پاسخ به حوادث', icon: 'award', accent: 'rose' },
        { id: 'g3', badge: 'هم‌افزایی', title: 'خروج از کار جزیره‌ای IT و حراست', description: 'مدیریت هماهنگ خروج کارمند، کنترل پیمانکاران و رصد رفتار غیرعادی', icon: 'network', accent: 'emerald' },
      ],
    },
    {
      id: 6,
      order_index: 6,
      active: 1,
      chapter: 'ساختار و منابع',
      chapter_index: 2,
      layout: 'steps_horizontal',
      theme: 'light',
      kicker: 'بخش چهارم و پنجم · بودجه و الزامات',
      title: 'از ابلاغ دستورالعمل تا اثربخشی واقعی',
      subtitle: 'صرف ابلاغ یک بخشنامه به معنای اجرای آن نیست؛ همچنین امنیت هزینه اضافی نیست، سرمایه‌گذاری هوشمندانه است.',
      icon: 'layers',
      image_url: '',
      quote: 'هزینه پیشگیری، به‌مراتب منطقی‌تر از هزینه جبران خسارت، توقف خدمت و آسیب به اعتبار سازمان است.',
      footer_note: 'گزارش‌دهی ارزشمند، گزارشی است که نقاط ضعف را صادقانه و مبتنی بر شواهد نشان دهد',
      items: [
        { id: 'st1', badge: 'مرحله ۰۱', title: 'ابلاغ', description: 'آگاهی سازمان از الزامات، بخشنامه‌ها و هشدارهای امنیتی؛ تنها نقطه شروع است.', icon: 'file-text', accent: 'slate' },
        { id: 'st2', badge: 'مرحله ۰۲', title: 'اجرا', description: 'تعیین مسئول، مهلت اجرا و تخصیص بودجه واقعی برای پیاده‌سازی اقدامات اصلاحی.', icon: 'settings', accent: 'indigo' },
        { id: 'st3', badge: 'مرحله ۰۳', title: 'اثربخشی', description: 'سنجش واقعی کاهش ریسک با مستندات قابل راستی‌آزمایی و نوسازی زیرساخت‌های فرسوده.', icon: 'check-circle', accent: 'rose' },
      ],
    },
    {
      id: 7,
      order_index: 7,
      active: 1,
      chapter: 'بحران و تاب‌آوری',
      chapter_index: 3,
      layout: 'image_pillars',
      theme: 'light',
      kicker: 'بخش ششم و هفتم · مدیریت حوادث و Cyber Resilience',
      title: 'مدیریت حوادث و تاب‌آوری سایبری',
      subtitle: 'امنیت احتمال وقوع حادثه را کاهش می‌دهد؛ تاب‌آوری تضمین می‌کند هنگام رخداد، خدمات ضروری متوقف نشوند.',
      icon: 'shield',
      image_url: '/assets/presentation/pres_resilience_cycle.jpg',
      quote: 'نسخه پشتیبانی که هیچ‌وقت بازیابی آن آزمایش نشده، هنوز یک پشتوانه قابل اتکا محسوب نمی‌شود.',
      footer_note: 'برنامه پاسخ به رخداد و تمرین سناریوهای بحران باید پیش از وقوع حادثه آماده باشند',
      items: [
        { id: 'r1', badge: 'RTO', title: 'زمان هدف بازیابی', description: 'حداکثر زمانی که سازمان می‌تواند اختلال در یک خدمت حیاتی را تحمل کند.', icon: 'clock', accent: 'rose' },
        { id: 'r2', badge: 'RPO', title: 'نقطه هدف بازیابی', description: 'حداکثر میزان قابل قبول از دست رفتن داده‌ها بر حسب زمان در شرایط بحران.', icon: 'database', accent: 'indigo' },
        { id: 'r3', badge: 'آزمایش', title: 'تست واقعی بکاپ و مانور بحران', description: 'اطمینان از صحت، کامل بودن و قابلیت بازیابی سریع برای بازگشت به شرایط پایدار.', icon: 'refresh', accent: 'emerald' },
      ],
    },
    {
      id: 8,
      order_index: 8,
      active: 1,
      chapter: 'بحران و تاب‌آوری',
      chapter_index: 3,
      layout: 'cards_grid',
      theme: 'light',
      kicker: 'بخش هشتم و نهم · پایش و اصول فنی',
      title: 'ارزیابی مستمر و اصول اولیه امنیت زیرساخت',
      subtitle: 'آنچه اندازه‌گیری نشود به‌درستی مدیریت نمی‌شود و ارزیابی بدون پیگیری، تنها شناسایی مشکل است نه حل آن.',
      icon: 'cpu',
      image_url: '',
      quote: 'ملاک بلوغ امنیتی، تعداد تجهیزات خریداری‌شده نیست؛ کارآمدی کنترل‌ها و اصلاح به موقع ضعف‌هاست.',
      footer_note: 'تمرکز بر اصول پایه فنی جلوی بخش بزرگی از حوادث روزمره را می‌گیرد',
      items: [
        { id: 'm1', badge: 'A', title: 'اصل حداقل دسترسی', description: 'هر فرد یا سامانه فقط به میزان مورد نیاز وظیفه‌اش دسترسی داشته باشد (Least Privilege).', icon: 'lock', accent: 'rose' },
        { id: 'm2', badge: 'B', title: 'پاک‌سازی حساب‌های راکد', description: 'حذف یا غیرفعال‌سازی فوری دسترسی‌های قدیمی، فراموش‌شده و افراد خارج‌شده از سازمان.', icon: 'users', accent: 'indigo' },
        { id: 'm3', badge: 'C', title: 'مدیریت به‌روزرسانی و وصله', description: 'آپدیت منظم تجهیزات و سامانه‌ها برای بستن آسیب‌پذیری‌های قابل سوءاستفاده.', icon: 'refresh', accent: 'emerald' },
        { id: 'm4', badge: 'D', title: 'فهرست دارایی‌های IT', description: 'شناخت دقیق سامانه‌ها، نسخه‌ها و اولویت‌بندی رفع آسیب‌پذیری‌های شناسایی‌شده.', icon: 'database', accent: 'amber' },
        { id: 'm5', badge: 'E', title: 'طبقه‌بندی اطلاعات', description: 'اعمال کنترل متناسب با میزان حساسیت در نگهداری، انتقال و دسترسی به داده‌ها.', icon: 'layers', accent: 'indigo' },
        { id: 'm6', badge: 'F', title: 'گزارش مبتنی بر شواهد', description: 'اعتبارسنجی نتایج ارزیابی و پیگیری واقعی اصلاح تا بسته شدن کامل آسیب‌پذیری.', icon: 'check-circle', accent: 'rose' },
      ],
    },
    {
      id: 9,
      order_index: 9,
      active: 1,
      chapter: 'زنجیره تأمین و فرهنگ',
      chapter_index: 4,
      layout: 'cards_grid',
      theme: 'light',
      kicker: 'بخش دهم · اشخاص ثالث و پیمانکاران',
      title: 'امنیت زنجیره تأمین و پیمانکاران',
      subtitle: 'امنیت سازمان به محدوده شبکه داخلی ختم نمی‌شود؛ هر اتصال پیمانکاری می‌تواند یک ریسک جدید ایجاد کند.',
      icon: 'network',
      image_url: '',
      quote: 'برون‌سپاری یک خدمت، به معنای برون‌سپاری مسئولیت امنیت آن نیست.',
      footer_note: 'سازمان در برابر حفاظت از اطلاعات و استمرار خدمات خود همچنان مسئول نهایی است',
      items: [
        { id: 'sc1', badge: '۰۱', title: 'بررسی صلاحیت امنیتی', description: 'ارزیابی پیمانکاران و تأمین‌کنندگان پیش از همکاری و در طول مدت قرارداد.', icon: 'shield', accent: 'indigo' },
        { id: 'sc2', badge: '۰۲', title: 'تعهدات قراردادی شفاف', description: 'درج دقیق الزامات محرمانگی، مسئولیت رخداد و سطح خدمات در متن قراردادها.', icon: 'file-text', accent: 'rose' },
        { id: 'sc3', badge: '۰۳', title: 'دسترسی محدود و زمان‌دار', description: 'ایجاد دسترسی فقط به اندازه نیاز پروژه، با تاریخ انقضای مشخص و ثبت رخدادها.', icon: 'clock', accent: 'amber' },
        { id: 'sc4', badge: '۰۴', title: 'نظارت و قطع به موقع', description: 'بازبینی دوره‌ای فعالیت پیمانکار و قطع فوری تمام دسترسی‌ها پس از پایان همکاری.', icon: 'lock', accent: 'emerald' },
      ],
    },
    {
      id: 10,
      order_index: 10,
      active: 1,
      chapter: 'زنجیره تأمین و فرهنگ',
      chapter_index: 4,
      layout: 'steps_horizontal',
      theme: 'light',
      kicker: 'بخش یازدهم · عامل انسانی',
      title: 'فرهنگ‌سازی و ارتقای آگاهی امنیتی',
      subtitle: 'هیچ زیرساخت فنی به تنهایی نمی‌تواند رفتارهای پرخطر انسانی را جبران کند؛ آموزش باید مستمر و نقش‌محور باشد.',
      icon: 'book-open',
      image_url: '',
      quote: 'پنهان کردن اشتباه، معمولاً خطرناک‌تر از خود اشتباه است؛ فرهنگ گزارش‌دهی بدون ترس بسازیم.',
      footer_note: 'آموزش نباید به یک جلسه توجیهی سالانه یا چند بخشنامه محدود شود',
      items: [
        { id: 'cu1', badge: 'مدیران', title: 'مدیریت ریسک و تصمیم در بحران', description: 'تمرکز بر مسئولیت‌پذیری راهبردی، تخصیص منابع و هدایت سازمان در شرایط اضطراری.', icon: 'compass', accent: 'indigo' },
        { id: 'cu2', badge: 'کارشناسان IT', title: 'مهارت‌های تخصصی دفاعی', description: 'امنیت شبکه، مدیریت آسیب‌پذیری‌ها، کشف رخداد و اجرای دقیق سناریوهای پاسخ.', icon: 'cpu', accent: 'rose' },
        { id: 'cu3', badge: 'کارکنان', title: 'رفتار امن روزمره', description: 'تشخیص پیام‌های جعلی، رمز عبور قوی، نگهداری امن اطلاعات و گزارش سریع موارد مشکوک.', icon: 'users', accent: 'emerald' },
      ],
    },
    {
      id: 11,
      order_index: 11,
      active: 1,
      chapter: 'زنجیره تأمین و فرهنگ',
      chapter_index: 4,
      layout: 'compare_split',
      theme: 'dark',
      kicker: 'بخش دوازدهم · افق آینده',
      title: 'تهدیدات نوظهور و هوش مصنوعی',
      subtitle: 'هوش مصنوعی، کلود و اینترنت اشیا هم فرصت‌های ارزشمند می‌آفرینند و هم خطرات پیچیده‌تری ایجاد می‌کنند.',
      icon: 'sparkles',
      image_url: '/assets/presentation/pres_ai_balance.jpg',
      quote: 'نباید صرفاً محدودکننده باشیم؛ باید با سیاست‌گذاری هوشمند، از امروز برای تهدیدات فردا آماده شویم.',
      footer_note: 'رصد مستمر تحولات و تدوین ضوابط استفاده مسئولانه از فناوری‌های نوین',
      items: [
        { id: 'ai1', group: 'left', badge: 'فرصت‌ها', title: 'تقویت توان دفاعی و تحلیل داده', description: 'شتاب در کشف ناهنجاری‌ها، شناسایی سریع‌تر تهدید و بهبود بهره‌وری خدمات', icon: 'shield', accent: 'emerald' },
        { id: 'ai2', group: 'left', badge: 'فرصت‌ها', title: 'تحول دیجیتال و تسهیل فرآیندها', description: 'بهره‌گیری هوشمند از سرویس‌های ابری و اتوماسیون امن در خدمت‌رسانی', icon: 'sparkles', accent: 'indigo' },
        { id: 'ai3', group: 'right', badge: 'تهدیدها', title: 'جعل هویت و حملات فیشینگ پیشرفته', description: 'تولید محتوای بسیار باورپذیر برای فریب کاربران و پیچیده‌تر کردن نفوذها', icon: 'alert-circle', accent: 'rose' },
        { id: 'ai4', group: 'right', badge: 'تهدیدها', title: 'نشت اطلاعات در ابزارهای عمومی', description: 'وارد کردن ناخواسته اسناد و داده‌های داخلی سازمان در سرویس‌های AI بی‌ضابطه', icon: 'lock', accent: 'amber' },
      ],
    },
    {
      id: 12,
      order_index: 12,
      active: 1,
      chapter: 'نقشه راه و جمع‌بندی',
      chapter_index: 5,
      layout: 'wave_timeline',
      theme: 'light',
      kicker: 'بخش سیزدهم · اقدام مشترک',
      title: '۶ اقدام عملی از همین نشست تا فردا',
      subtitle: 'به‌جای توقف در بیان چالش‌ها، این ۶ گام نقطه شروع حرکت به سمت امنیت پایدار هستند.',
      icon: 'target',
      image_url: '',
      quote: 'امنیت باید در تمام مراحل طراحی، اجرا و بهره‌برداری دیده شود؛ نه پس از راه‌اندازی سامانه.',
      footer_note: 'مسیر پیشنهادی برای اجرایی کردن تصمیمات هفته ملی امنیت سایبری',
      items: [
        { id: 'w1', badge: '۰۱', title: 'تعیین متولی مشخص', description: 'مشخص شدن مسئولیت سیاست‌گذاری، اجرا و پاسخگویی امنیتی.', icon: 'user', accent: 'rose' },
        { id: 'w2', badge: '۰۲', title: 'شناخت دارایی و ریسک', description: 'شناسایی سامانه‌های حیاتی و پیامد اختلال در هر یک از آن‌ها.', icon: 'database', accent: 'indigo' },
        { id: 'w3', badge: '۰۳', title: 'اولویت‌بندی اقدامات', description: 'تخصیص منابع محدود به نقاطی که بیشترین ریسک را ایجاد می‌کنند.', icon: 'layers', accent: 'amber' },
        { id: 'w4', badge: '۰۴', title: 'برنامه عملیاتی بحران', description: 'تدوین مسیر تصمیم‌گیری و بازیابی خدمات ضروری در زمان رخداد.', icon: 'shield', accent: 'emerald' },
        { id: 'w5', badge: '۰۵', title: 'ارزیابی مستمر واقعی', description: 'گذار از گزارش‌محوری صوری به کاهش واقعی و مستند ریسک.', icon: 'activity', accent: 'indigo' },
        { id: 'w6', badge: '۰۶', title: 'هم‌افزایی بین‌دستگاهی', description: 'تبادل تجربه و دانش میان مدیران و کارشناسان؛ تهدید مرز نمی‌شناسد.', icon: 'network', accent: 'rose' },
      ],
    },
    {
      id: 13,
      order_index: 13,
      active: 1,
      chapter: 'نقشه راه و جمع‌بندی',
      chapter_index: 5,
      layout: 'hub_spoke',
      theme: 'light',
      kicker: 'بخش چهاردهم · مسئولیت یکپارچه',
      title: 'نقش ۵ رکن در چرخه بلوغ امنیت سازمان',
      subtitle: 'هیچ‌یک از این نقش‌ها جایگزین دیگری نیستند؛ ما به توسعه امن نیاز داریم، نه توقف توسعه به بهانه امنیت.',
      icon: 'compass',
      image_url: '',
      quote: 'توسعه با نادیده گرفتن امنیت ریسک آینده است، و دوری از فناوری به بهانه امنیت پاسخگوی امروز نیست.',
      footer_note: 'ایجاد تعادل میان نوآوری، ارائه خدمت پایدار و کنترل هوشمند ریسک',
      items: [
        { id: 'h1', badge: '۰۱', title: 'مدیر سازمان', description: 'دیدگاه راهبردی، حمایت و تصمیم‌گیری در سطح کلان.', icon: 'building', accent: 'indigo' },
        { id: 'h2', badge: '۰۲', title: 'مدیر فناوری اطلاعات', description: 'طراحی، پیاده‌سازی و نگهداری زیرساخت‌ها بر اساس اصول امنیت.', icon: 'settings', accent: 'rose' },
        { id: 'h3', badge: '۰۳', title: 'کارشناس فناوری اطلاعات', description: 'حساسیت به آسیب‌پذیری‌ها، دسترسی‌ها و وضعیت تجهیزات حساس.', icon: 'cpu', accent: 'amber' },
        { id: 'h4', badge: '۰۴', title: 'مجموعه حراست', description: 'صیانت از اطلاعات، شناسایی مخاطرات و کنترل ریسک‌های سازمانی.', icon: 'shield', accent: 'emerald' },
        { id: 'h5', badge: '۰۵', title: 'تمام کارکنان', description: 'رعایت رفتار امن روزمره و گزارش سریع موارد مشکوک.', icon: 'users', accent: 'indigo' },
      ],
    },
    {
      id: 14,
      order_index: 14,
      active: 1,
      chapter: 'نقشه راه و جمع‌بندی',
      chapter_index: 5,
      layout: 'quote_summary',
      theme: 'light',
      kicker: 'بخش پانزدهم · جمع‌بندی',
      title: 'چهار واقعیتی که باید مبنای عمل ما باشد',
      subtitle: 'امنیت سایبری با تصمیم مدیران آغاز، با تخصص کارشناسان شکل، با همکاری تقویت و با فرهنگ‌سازی ماندگار می‌شود.',
      icon: 'award',
      image_url: '',
      quote: 'اگر قرار باشد از فردا فقط یک اقدام مؤثر برای ارتقای امنیت سایبری سازمانمان انجام دهیم، آن اقدام چه خواهد بود؟',
      footer_note: 'هفته ملی امنیت سایبری فرصتی برای بازنگری واقعی و گذار از شناخت به عمل است',
      items: [
        { id: 'su1', badge: '۱', title: 'تجهیزات به تنهایی کافی نیستند', description: 'خرید سخت‌افزار و نرم‌افزار بدون فرآیند و راهبری، امنیت پایدار نمی‌سازد.', accent: 'rose' },
        { id: 'su2', badge: '۲', title: 'دستورالعمل بدون اجرا بی‌اثر است', description: 'ابلاغ باید با مسئول، مهلت و سنجش اثربخشی همراه شود.', accent: 'indigo' },
        { id: 'su3', badge: '۳', title: 'ارزیابی بدون پیگیری بی‌نتیجه است', description: 'شناسایی ضعف تنها زمانی ارزشمند است که به اصلاح واقعی منجر شود.', accent: 'amber' },
        { id: 'su4', badge: '۴', title: 'بکاپ بدون تست تضمینی نیست', description: 'تنها نسخه پشتیبانی که بازیابی آن آزمایش شده، تداوم خدمت را تضمین می‌کند.', accent: 'emerald' },
      ],
    },
    {
      id: 15,
      order_index: 15,
      active: 1,
      chapter: 'نقشه راه و جمع‌بندی',
      chapter_index: 5,
      layout: 'closing',
      theme: 'dark',
      kicker: 'هفته ملی امنیت سایبری ۱۴۰۵',
      title: 'سپاس از حضور و توجه شما',
      subtitle: 'با آرزوی سلامتی، موفقیت و ارتقای مستمر سطح آمادگی و تاب‌آوری سایبری دستگاه‌های اجرایی',
      icon: 'sparkles',
      image_url: '/assets/presentation/pres_cover_shield.jpg',
      quote: 'وَالسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ',
      footer_note: 'امید که با همفکری و مشارکت یکدیگر، گام‌های عملی و مؤثری در مسیر امنیت سایبری برداریم',
      items: [
        { id: 'cl1', badge: 'گام بعدی', title: 'پرسش و پاسخ و تبادل تجربه', description: 'مشارکت مدیران، کارشناسان و حراست در نشست تخصصی' },
        { id: 'cl2', badge: 'مشارکت', title: 'مسابقه و قرعه‌کشی زنده رویداد', description: 'شرکت از طریق سامانه هوشمند همایش' },
      ],
    },
  ];
}
