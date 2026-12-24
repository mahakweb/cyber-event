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
  { index: 1, title: 'مقدمه و مسئله اصلی', icon: 'compass' },
  { index: 2, title: 'ساختار، نیرو و بودجه', icon: 'building' },
  { index: 3, title: 'بحران و بازیابی', icon: 'shield' },
  { index: 4, title: 'پیمانکاران و فرهنگ', icon: 'users' },
  { index: 5, title: 'اقدام عملی و جمع‌بندی', icon: 'target' },
];

export const SLIDE_LAYOUT_OPTIONS: { value: SlideLayout; label: string; description: string }[] = [
  { value: 'cover_bismillah', label: 'کاور آغازین', description: 'بسم‌الله، عنوان اصلی و تصویر تمام‌صفحه' },
  { value: 'toc_grid', label: 'فهرست مطالب', description: 'کارت‌های شماره‌دار بخش‌های ارائه' },
  { value: 'hero_split', label: 'سوال شروع + تصویر', description: 'تصویر بزرگ کنار پرسش و کارت‌های کوتاه' },
  { value: 'compare_split', label: 'مقایسه دوتایی', description: 'مقابله دو نگاه کنار هم' },
  { value: 'image_pillars', label: 'تصویر + نکات اصلی', description: 'تصویر اختصاصی در کنار کارت‌ها' },
  { value: 'steps_horizontal', label: 'مراحل پیاپی', description: 'روند مرحله‌ای افقی با پیکان' },
  { value: 'cards_grid', label: 'شبکه کارت‌ها (A–F)', description: 'کارت‌های چندستونه با سرستون رنگی' },
  { value: 'wave_timeline', label: 'مسیر ۶ گام', description: 'نمودار موجی ۶ اقدام عملی' },
  { value: 'hub_spoke', label: 'دیاگرام نقش‌ها', description: 'هسته مرکزی متصل به واحدهای سازمان' },
  { value: 'quote_summary', label: 'جمع‌بندی و پرسش آخر', description: '۴ نکته مهم همراه با سوال پایانی' },
  { value: 'closing', label: 'اسلاید پایانی', description: 'سپاس‌گزاری و پایان سخنرانی' },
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
      chapter: 'مقدمه و مسئله اصلی',
      chapter_index: 1,
      layout: 'cover_bismillah',
      theme: 'dark',
      kicker: 'هفته ملی امنیت سایبری ۱۴۰۵',
      title: 'امنیت سایبری در دستگاه‌های اجرایی',
      subtitle: 'از شناسایی مشکلات روزمره تا اقدام‌های عملی؛ نشست مدیران، کارشناسان فناوری اطلاعات و حراست',
      icon: 'shield',
      image_url: '/assets/presentation/pres_cover_shield.jpg',
      quote: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      footer_note: 'با سپاس از حضور همه مدیران، مسئولان و کارشناسان گرامی',
      items: [
        { id: 'c1', badge: '۳۰۰+', title: 'مهمانان جلسه', description: 'فناوری اطلاعات و حراست' },
        { id: 'c2', badge: '۵ بخش', title: 'موضوعات نشست', description: 'ساختار، نیرو، بحران، اقدام' },
        { id: 'c3', badge: '۱۵ اسلاید', title: 'مرور خلاصه بحث', description: 'نکته‌های کاربردی فردا صبح' },
      ],
    },
    {
      id: 2,
      order_index: 2,
      active: 1,
      chapter: 'مقدمه و مسئله اصلی',
      chapter_index: 1,
      layout: 'toc_grid',
      theme: 'light',
      kicker: 'مرور سریع',
      title: 'در این نشست به چه موضوعاتی می‌پردازیم؟',
      subtitle: 'خلاصه ۱۵ محور سخنرانی در پنج بخش کوتاه و کاربردی',
      icon: 'list',
      image_url: '',
      quote: 'هدف این جلسه فقط بیان مشکل نیست؛ باید ببینیم از فردا چه کاری انجام می‌دهیم.',
      footer_note: 'برای رفتن به هر بخش، روی کارت مربوطه بزنید (ویژه ارائه‌دهنده)',
      items: [
        { id: 't1', badge: '۰۱', title: 'مقدمه و مسئله اصلی', description: 'اگر فردا صبح سامانه‌ها قطع شوند چه می‌کنیم و چرا امنیت فقط کار IT نیست؟', icon: 'compass', accent: 'rose' },
        { id: 't2', badge: '۰۲', title: 'ساختار، نیرو و بودجه', description: 'تعیین مسئول پاسخگو، همکاری IT و حراست، تامین هزینه و اجرای دستورالعمل‌ها', icon: 'building', accent: 'indigo' },
        { id: 't3', badge: '۰۳', title: 'بحران، بکاپ و اصول فنی', description: 'واکنش به حادثه، شاخص‌های RTO و RPO، آپدیت منظم و کنترل دسترسی‌ها', icon: 'shield', accent: 'emerald' },
        { id: 't4', badge: '۰۴', title: 'پیمانکاران، فرهنگ و AI', description: 'ریسک برون‌سپاری، آموزش کارکنان و نگاه واقعی به هوش مصنوعی', icon: 'users', accent: 'amber' },
        { id: 't5', badge: '۰۵', title: '۶ اقدام عملی و جمع‌بندی', description: 'از کجا شروع کنیم، نقش هر واحد چیست و سوال پایانی برای هر سازمان', icon: 'target', accent: 'rose' },
      ],
    },
    {
      id: 3,
      order_index: 3,
      active: 1,
      chapter: 'مقدمه و مسئله اصلی',
      chapter_index: 1,
      layout: 'hero_split',
      theme: 'dark',
      kicker: 'سوال شروع',
      title: 'اگر فردا صبح سامانه‌ها از کار بیفتند، آماده‌ایم؟',
      subtitle: 'وارد اداره می‌شویم؛ داده‌ها نیست و خدمات متوقف شده. آیا واقعاً جواب روشنی برای این ۴ سوال داریم؟',
      icon: 'alert-circle',
      image_url: '/assets/presentation/pres_morning_alert.jpg',
      quote: 'امنیت از جایی شروع می‌شود که به جای خیال‌راحتی، برای روز مبادا آماده باشیم.',
      footer_note: 'این پرسش‌ها شاید نگران‌کننده باشند، اما واقعیت کار امروز ما هستند',
      items: [
        { id: 'q1', badge: '۱', title: 'چه کسی تصمیم می‌گیرد؟', description: 'در ساعت اول حادثه، مسئول مدیریت بحران و تصمیم‌گیر نهایی مشخص است؟', icon: 'user', accent: 'rose' },
        { id: 'q2', badge: '۲', title: 'از کجا برگردانیم؟', description: 'نسخه پشتیبانی سالم و تست‌شده داریم که بتوان به آن تکیه کرد؟', icon: 'refresh', accent: 'amber' },
        { id: 'q3', badge: '۳', title: 'هماهنگی چطور انجام می‌شود؟', description: 'مسیر اطلاع‌رسانی بین IT، حراست و مدیر مجموعه از قبل مشخص شده است؟', icon: 'network', accent: 'indigo' },
        { id: 'q4', badge: '۴', title: 'خدمات ضروری می‌ماند؟', description: 'در شرایط اختلال هم می‌توانیم کارهای اصلی مردم را راه بیندازیم؟', icon: 'activity', accent: 'emerald' },
      ],
    },
    {
      id: 4,
      order_index: 4,
      active: 1,
      chapter: 'مقدمه و مسئله اصلی',
      chapter_index: 1,
      layout: 'compare_split',
      theme: 'light',
      kicker: 'بخش اول',
      title: 'امنیت دیگر فقط کار واحد فناوری اطلاعات نیست',
      subtitle: 'امروز خراب شدن یک سامانه فقط مشکل یک اتاق نیست؛ کل ارائه خدمت را قفل می‌کند.',
      icon: 'compass',
      image_url: '',
      quote: 'تصور نکنیم چون سازمان ما کوچک است، تهدیدی متوجه آن نیست. یک رمز ضعیف یا دسترسی فراموش‌شده کافی است.',
      footer_note: 'مسیر درست: شناخت دارایی → بررسی ریسک → کنترل واقعی → پایش و اصلاح',
      items: [
        { id: 's1', group: 'right', badge: 'نگاه قبلی', title: 'فقط خرید تجهیزات', description: 'این تصور که با نصب آنتی‌ویروس و فایروال و ابلاغ چند نامه، کار تمام است.', icon: 'alert-circle', accent: 'slate' },
        { id: 's2', group: 'right', badge: 'نگاه قبلی', title: 'انداختن بار روی دوش IT', description: 'انتظار اینکه یک یا دو کارشناس به تنهایی پاسخگوی کل سازمان باشند.', icon: 'lock', accent: 'slate' },
        { id: 's3', group: 'right', badge: 'نگاه قبلی', title: 'صبر کردن تا اتفاق بیفتد', description: 'نشستن تا بروز مشکل و بعد گشتن دنبال مقصر و راه‌حل لحظه‌ای.', icon: 'clock', accent: 'slate' },
        { id: 's4', group: 'left', badge: 'نگاه درست امروز', title: 'آمادگی پیش از حادثه', description: 'از خودمان بپرسیم اگر حمله شد، چقدر آماده‌ایم و چقدر سریع برمی‌گردیم؟', icon: 'shield', accent: 'rose' },
        { id: 's5', group: 'left', badge: 'نگاه درست امروز', title: 'مسئولیت کل سازمان', description: 'از مدیر ارشد و حراست تا کارشناس و کارمند عادی، همه سهم دارند.', icon: 'users', accent: 'indigo' },
        { id: 's6', group: 'left', badge: 'نگاه درست امروز', title: 'کار پیوسته و همیشگی', description: 'ارزیابی، رفع ضعف و بازبینی منظم؛ نه یک کار یک‌باره در سال.', icon: 'refresh', accent: 'emerald' },
      ],
    },
    {
      id: 5,
      order_index: 5,
      active: 1,
      chapter: 'ساختار، نیرو و بودجه',
      chapter_index: 2,
      layout: 'image_pillars',
      theme: 'light',
      kicker: 'بخش دوم و سوم',
      title: 'ساختار مشخص، نیروی متخصص و همکاری IT با حراست',
      subtitle: 'بیشتر مشکلات امنیتی پیش از آنکه فنی باشند، ریشه در نداشتن مسئول مشخص و کار جزیره‌ای دارند.',
      icon: 'users',
      image_url: '/assets/presentation/pres_team_synergy.jpg',
      quote: 'مسئولیتی که تعریف نشده باشد، قابل مطالبه و پاسخگویی هم نخواهد بود.',
      footer_note: 'خروج کارمند، دسترسی پیمانکار و رفتار غیرعادی با همکاری مشترک حل می‌شوند',
      items: [
        { id: 'g1', badge: 'ساختار', title: 'متولی مشخص و حمایت مدیر', description: 'معلوم باشد چه کسی سیاست می‌گذارد، چه کسی اجرا می‌کند و چه کسی نظارت دارد؛ همراه با اختیار واقعی.', icon: 'building', accent: 'indigo' },
        { id: 'g2', badge: 'تخصص', title: 'نیروی کاربلد در جای خودش', description: 'صرفاً داشتن سابقه در IT به معنی تخصص در امنیت شبکه، تحلیل رخداد و پاسخ به حادثه نیست.', icon: 'award', accent: 'rose' },
        { id: 'g3', badge: 'همکاری', title: 'زبان مشترک IT و حراست', description: 'فاصله گرفتن از کار جداگانه؛ زمان قطع دسترسی کارمند، ورود پیمانکار و گزارش رخداد باید یک روال روشن داشته باشد.', icon: 'network', accent: 'emerald' },
      ],
    },
    {
      id: 6,
      order_index: 6,
      active: 1,
      chapter: 'ساختار، نیرو و بودجه',
      chapter_index: 2,
      layout: 'steps_horizontal',
      theme: 'light',
      kicker: 'بخش چهارم و پنجم',
      title: 'امنیت هزینه اضافی نیست؛ نامه زدن هم کافی نیست',
      subtitle: 'اگر برای خرید سامانه جدید بودجه داریم ولی برای امن‌سازی و نوسازی آن نه، خودمان ریسک می‌سازیم.',
      icon: 'layers',
      image_url: '',
      quote: 'هزینه پیشگیری خیلی کمتر از هزینه توقف کار، بازیابی داده و آسیب به اعتبار سازمان است.',
      footer_note: 'گزارش خوب گزارشی است که ضعف‌ها را واقعی نشان دهد، نه اینکه فقط همه‌چیز را خوب جلوه دهد',
      items: [
        { id: 'st1', badge: 'گام ۱', title: 'ابلاغ', description: 'یعنی سازمان از بخشنامه یا هشدار باخبر شده. همین، فقط قدم اول است و کار اینجا تمام نمی‌شود.', icon: 'file-text', accent: 'slate' },
        { id: 'st2', badge: 'گام ۲', title: 'اجرا', description: 'یعنی مسئول، مهلت و بودجه مشخص گذاشته شده و کار روی زمین واقعاً انجام شده است.', icon: 'settings', accent: 'indigo' },
        { id: 'st3', badge: 'گام ۳', title: 'اثربخشی', description: 'یعنی آن اقدام واقعاً ریسک را کم کرده و ضعف را بسته؛ قابل بررسی با مدرک و مستندات.', icon: 'check-circle', accent: 'rose' },
      ],
    },
    {
      id: 7,
      order_index: 7,
      active: 1,
      chapter: 'بحران و بازیابی',
      chapter_index: 3,
      layout: 'image_pillars',
      theme: 'light',
      kicker: 'بخش ششم و هفتم',
      title: 'آمادگی برای حادثه و تاب‌آوری سایبری',
      subtitle: 'وقتی همه‌چیز عادی است همه فکر می‌کنند اوضاع خوب است؛ عیار واقعی سازمان در روز حادثه معلوم می‌شود.',
      icon: 'shield',
      image_url: '/assets/presentation/pres_resilience_cycle.jpg',
      quote: 'بکاپی که هیچ‌وقت بازیابی آن را امتحان نکرده‌ایم، هنوز پشتوانه قابل اعتمادی نیست.',
      footer_note: 'لازم است سناریوهای بحران تمرین شوند تا روز حادثه اولین تجربه ما نباشد',
      items: [
        { id: 'r1', badge: 'RTO', title: 'حداکثر زمان قطعی قابل تحمل', description: 'چقدر فرصت داریم تا هر سامانه مهم را دوباره بالا بیاوریم و خدمت را برگردانیم؟', icon: 'clock', accent: 'rose' },
        { id: 'r2', badge: 'RPO', title: 'حداکثر اطلاعاتی که می‌شود از دست داد', description: 'در بدترین حالت، عقب رفتن داده‌ها تا چند ساعت یا چند دقیقه قبل قابل قبول است؟', icon: 'database', accent: 'indigo' },
        { id: 'r3', badge: 'آزمایش', title: 'تست واقعی بازیابی بکاپ', description: 'داشتن فایل بکاپ کافی نیست؛ باید مطمئن باشیم سالم، کامل و واقعاً قابل بازیابی است.', icon: 'refresh', accent: 'emerald' },
      ],
    },
    {
      id: 8,
      order_index: 8,
      active: 1,
      chapter: 'بحران و بازیابی',
      chapter_index: 3,
      layout: 'cards_grid',
      theme: 'light',
      kicker: 'بخش هشتم و نهم',
      title: 'پایش مداوم و رعایت کارهای پایه فنی',
      subtitle: 'چیزی که اندازه‌گیری نشود درست مدیریت نمی‌شود؛ ارزیابی بدون پیگیری هم فقط لیست کردن مشکل است.',
      icon: 'cpu',
      image_url: '',
      quote: 'بسیاری از حوادث از همان ضعف‌های ساده و قدیمی شروع می‌شوند که یادمان رفته ببندیم.',
      footer_note: 'تعداد تجهیزات و بخشنامه‌ها معیار نیست؛ بسته شدن واقعی ضعف‌ها مهم است',
      items: [
        { id: 'm1', badge: 'A', title: 'اصل حداقل دسترسی', description: 'هر نفر و هر سامانه فقط به همان اندازه‌ای که برای کارش لازم است دسترسی داشته باشد.', icon: 'lock', accent: 'rose' },
        { id: 'm2', badge: 'B', title: 'بستن حساب‌های قدیمی', description: 'حساب‌های کاربری راکد، فراموش‌شده و متعلق به همکاران سابق را بدون معطلی غیرفعال کنیم.', icon: 'users', accent: 'indigo' },
        { id: 'm3', badge: 'C', title: 'به‌روزرسانی منظم', description: 'آپدیت فقط برای قابلیت جدید نیست؛ بسیاری از آن‌ها دقیقاً برای بستن حفره‌های امنیتی می‌آیند.', icon: 'refresh', accent: 'emerald' },
        { id: 'm4', badge: 'D', title: 'فهرست دقیق دارایی‌ها', description: 'بدانیم چه سرورها، نرم‌افزارها و تجهیزاتی داریم و کدام‌ها اولویت اول برای اصلاح هستند.', icon: 'database', accent: 'amber' },
        { id: 'm5', badge: 'E', title: 'طبقه‌بندی داده‌ها', description: 'حفاظت، نگهداری و انتقال هر اطلاع باید متناسب با میزان حساسیت واقعی همان داده باشد.', icon: 'layers', accent: 'indigo' },
        { id: 'm6', badge: 'F', title: 'پیگیری تا حل کامل', description: 'بعد از هر ارزیابی، تاریخ اصلاح بگذاریم و تا برطرف شدن ضعف موضوع را رها نکنیم.', icon: 'check-circle', accent: 'rose' },
      ],
    },
    {
      id: 9,
      order_index: 9,
      active: 1,
      chapter: 'پیمانکاران و فرهنگ',
      chapter_index: 4,
      layout: 'cards_grid',
      theme: 'light',
      kicker: 'بخش دهم',
      title: 'حواسمان به پیمانکاران و شرکت‌های بیرونی باشد',
      subtitle: 'وقتی پیمانکار به سامانه ما وصل می‌شود، امنیت دیگر محدود به شبکه داخل ساختمان نیست.',
      icon: 'network',
      image_url: '',
      quote: 'سپردن یک خدمت به پیمانکار، به معنی سپردن مسئولیت امنیت آن به دیگران نیست.',
      footer_note: 'در هر حالت، پاسخگوی اصلی حفاظت از اطلاعات و تداوم خدمت خود سازمان است',
      items: [
        { id: 'sc1', badge: '۰۱', title: 'بررسی صلاحیت از ابتدا', description: 'پیش از بستن قرارداد و در طول همکاری، وضعیت امنیتی شرکت و تامین‌کننده بررسی شود.', icon: 'shield', accent: 'indigo' },
        { id: 'sc2', badge: '۰۲', title: 'بندهای روشن در قرارداد', description: 'تعهدات محرمانگی، مسئولیت رخداد و وظایف امنیتی بدون ابهام داخل قرارداد نوشته شود.', icon: 'file-text', accent: 'rose' },
        { id: 'sc3', badge: '۰۳', title: 'دسترسی محدود و با تاریخ انقضا', description: 'دسترسی پیمانکار فقط به بخش مورد نیاز، برای مدت مشخص و تحت نظارت باشد.', icon: 'clock', accent: 'amber' },
        { id: 'sc4', badge: '۰۴', title: 'قطع دسترسی بعد از پایان کار', description: 'به محض تمام شدن پروژه، تمام حساب‌ها و کلیدهای دسترسی بازبینی و قطع شوند.', icon: 'lock', accent: 'emerald' },
      ],
    },
    {
      id: 10,
      order_index: 10,
      active: 1,
      chapter: 'پیمانکاران و فرهنگ',
      chapter_index: 4,
      layout: 'steps_horizontal',
      theme: 'light',
      kicker: 'بخش یازدهم',
      title: 'آموزش واقعی و فرهنگ گزارش دادن بدون ترس',
      subtitle: 'یک کلیک اشتباه روی لینک جعلی می‌تواند همه سرمایه‌گذاری‌های فنی را تحت تاثیر بگذارد.',
      icon: 'book-open',
      image_url: '',
      quote: 'پنهان کردن اشتباه معمولاً خطرناک‌تر از خود اشتباه است؛ کارمند نباید از گزارش دادن بترسد.',
      footer_note: 'آموزش نباید فقط به یک جلسه سالانه یا ارسال چند بخشنامه محدود شود',
      items: [
        { id: 'cu1', badge: 'مدیران', title: 'ریسک و تصمیم در بحران', description: 'آشنایی با مسئولیت واقعی مدیر، اولویت‌دهی بودجه و تصمیم‌گیری آرام در شرایط اضطراری.', icon: 'compass', accent: 'indigo' },
        { id: 'cu2', badge: 'کارشناسان IT', title: 'مهارت‌های فنی روز', description: 'امنیت شبکه، رفع آسیب‌پذیری‌ها، کشف رفتار غیرعادی و اجرای عملیاتی برنامه پاسخ به رخداد.', icon: 'cpu', accent: 'rose' },
        { id: 'cu3', badge: 'همه کارکنان', title: 'رفتار امن در کار روزانه', description: 'شناخت پیام‌های فریبنده، رمز عبور مناسب، ارسال نکردن داده در کانال نامطمئن و اطلاع‌رسانی سریع.', icon: 'users', accent: 'emerald' },
      ],
    },
    {
      id: 11,
      order_index: 11,
      active: 1,
      chapter: 'پیمانکاران و فرهنگ',
      chapter_index: 4,
      layout: 'compare_split',
      theme: 'dark',
      kicker: 'بخش دوازدهم',
      title: 'هوش مصنوعی و تهدیدات تازه',
      subtitle: 'همان‌قدر که فناوری‌های جدید کار ما را راحت‌تر می‌کنند، روش‌های فریب و حمله را هم پیچیده‌تر کرده‌اند.',
      icon: 'sparkles',
      image_url: '/assets/presentation/pres_ai_balance.jpg',
      quote: 'راهکار فقط ممنوع کردن نیست؛ باید ضابطه روشن برای استفاده درست داشته باشیم و برای فردا آماده شویم.',
      footer_note: 'رصد تغییرات فناوری و تعیین دستورالعمل ساده برای کارکنان درباره ابزارهای هوش مصنوعی',
      items: [
        { id: 'ai1', group: 'left', badge: 'فرصت‌ها', title: 'کمک به دفاع و تحلیل داده', description: 'شناسایی سریع‌تر الگوهای مشکوک، بررسی رخدادها و بالابردن توان دفاعی تیم فنی.', icon: 'shield', accent: 'emerald' },
        { id: 'ai2', group: 'left', badge: 'فرصت‌ها', title: 'سهولت در خدمات روزمره', description: 'بهبود بهره‌وری و استفاده هوشمندانه‌تر از سامانه‌ها و سرویس‌های جدید سازمانی.', icon: 'sparkles', accent: 'indigo' },
        { id: 'ai3', group: 'right', badge: 'خطرها', title: 'پیام‌ها و جعل‌های باورپذیر', description: 'دیگر فقط پیام‌های ساده و پرغلط نمی‌بینیم؛ جعل صدا، تصویر و متن بسیار واقعی شده است.', icon: 'alert-circle', accent: 'rose' },
        { id: 'ai4', group: 'right', badge: 'خطرها', title: 'وارد کردن اسناد در ابزار عمومی', description: 'احتمال اینکه کارمندان بدون توجه، داده‌ها و نامه‌های داخلی را در سرویس‌های عمومی AI کپی کنند.', icon: 'lock', accent: 'amber' },
      ],
    },
    {
      id: 12,
      order_index: 12,
      active: 1,
      chapter: 'اقدام عملی و جمع‌بندی',
      chapter_index: 5,
      layout: 'wave_timeline',
      theme: 'light',
      kicker: 'بخش سیزدهم',
      title: '۶ کار عملی که می‌شود همین امروز شروع کرد',
      subtitle: 'اگر همه بعد از این جلسه برگردیم به همان روال قبلی، خروجی واقعی نداشته‌ایم.',
      icon: 'target',
      image_url: '',
      quote: 'امنیت باید از همان روز اول طراحی هر سامانه دیده شود، نه بعد از تمام شدن پروژه.',
      footer_note: 'لازم نیست همه‌چیز را یک‌شبه حل کنیم؛ شروع درست و منظم مهم‌تر است',
      items: [
        { id: 'w1', badge: '۰۱', title: 'مشخص کردن متولی', description: 'معلوم کنیم مسئول اصلی امنیت و پاسخگو در سازمان کیست.', icon: 'user', accent: 'rose' },
        { id: 'w2', badge: '۰۲', title: 'شناخت سامانه‌های مهم', description: 'بدانیم چه دارایی‌هایی داریم و قطعی کدام‌یک آسیب جدی می‌زند.', icon: 'database', accent: 'indigo' },
        { id: 'w3', badge: '۰۳', title: 'اولویت‌بندی ریسک‌ها', description: 'بودجه محدود را اول روی پرخطرترین نقطه‌ها بگذاریم.', icon: 'layers', accent: 'amber' },
        { id: 'w4', badge: '۰۴', title: 'نوشتن برنامه بحران', description: 'روال تصمیم‌گیری و برگرداندن خدمات حیاتی را از قبل مکتوب کنیم.', icon: 'shield', accent: 'emerald' },
        { id: 'w5', badge: '۰۵', title: 'پیگیری واقعی ارزیابی', description: 'ملاک پیشرفت ما کم شدن ریسک باشد، نه تعداد نامه و جلسه.', icon: 'activity', accent: 'indigo' },
        { id: 'w6', badge: '۰۶', title: 'تبادل تجربه بین دستگاه‌ها', description: 'تجربه یک سازمان در مواجهه با حادثه می‌تواند کمک بزرگی برای بقیه باشد.', icon: 'network', accent: 'rose' },
      ],
    },
    {
      id: 13,
      order_index: 13,
      active: 1,
      chapter: 'اقدام عملی و جمع‌بندی',
      chapter_index: 5,
      layout: 'hub_spoke',
      theme: 'light',
      kicker: 'بخش چهاردهم',
      title: 'هر بخش در سازمان چه نقشی دارد؟',
      subtitle: 'هیچ‌کدام جای دیگری را نمی‌گیرند؛ هدف ما این است که کار را امن پیش ببریم، نه اینکه همه‌چیز را متوقف کنیم.',
      icon: 'compass',
      image_url: '',
      quote: 'توسعه بدون امنیت ریسک آینده را زیاد می‌کند؛ توقف کار به بهانه امنیت هم جوابگوی امروز نیست.',
      footer_note: 'تعادل بین ارائه خدمت سریع و کنترل منطقی ریسک',
      items: [
        { id: 'h1', badge: '۰۱', title: 'مدیر سازمان', description: 'امنیت را جدی بگیرد، حمایت کند و به موقع تصمیم بگیرد.', icon: 'building', accent: 'indigo' },
        { id: 'h2', badge: '۰۲', title: 'مدیر فناوری اطلاعات', description: 'سامانه‌ها و زیرساخت را از ابتدا بر پایه اصول امنیت نگه دارد.', icon: 'settings', accent: 'rose' },
        { id: 'h3', badge: '۰۳', title: 'کارشناس فناوری اطلاعات', description: 'حواسش به آسیب‌پذیری‌ها، دسترسی‌ها و تجهیزات حساس باشد.', icon: 'cpu', accent: 'amber' },
        { id: 'h4', badge: '۰۴', title: 'مجموعه حراست', description: 'در کنار دیگر بخش‌ها، حافظ اطلاعات و ناظر ریسک‌های سازمانی باشد.', icon: 'shield', accent: 'emerald' },
        { id: 'h5', badge: '۰۵', title: 'همه کارکنان', description: 'در کار روزمره مراقب باشند و موارد مشکوک را سریع گزارش دهند.', icon: 'users', accent: 'indigo' },
      ],
    },
    {
      id: 14,
      order_index: 14,
      active: 1,
      chapter: 'اقدام عملی و جمع‌بندی',
      chapter_index: 5,
      layout: 'quote_summary',
      theme: 'light',
      kicker: 'جمع‌بندی',
      title: 'چهار نکته برای مرور نهایی',
      subtitle: 'امنیت با تصمیم مدیر شروع می‌شود، با تخصص کارشناس شکل می‌گیرد، با همکاری قوی می‌شود و با فرهنگ‌سازی می‌ماند.',
      icon: 'award',
      image_url: '',
      quote: 'اگر قرار باشد از فردا فقط یک اقدام مؤثر در سازمان خودمان انجام دهیم، آن اقدام چه خواهد بود؟',
      footer_note: 'هفته ملی امنیت سایبری بهانه خوبی برای بازنگری واقعی در کارهایمان است',
      items: [
        { id: 'su1', badge: '۱', title: 'خرید ابزار به تنهایی کافی نیست', description: 'بدون برنامه و مراقبت مستمر، هیچ دستگاهی امنیت نمی‌سازد.', accent: 'rose' },
        { id: 'su2', badge: '۲', title: 'دستورالعمل بدون اجرا بی‌فایده است', description: 'بخشنامه وقتی اثر دارد که مسئول و پیگیری واقعی پشت آن باشد.', accent: 'indigo' },
        { id: 'su3', badge: '۳', title: 'ارزیابی بدون پیگیری مشکل را حل نمی‌کند', description: 'پیدا کردن ضعف فقط نصف راه است؛ نصف مهم‌تر اصلاح آن است.', accent: 'amber' },
        { id: 'su4', badge: '۴', title: 'بکاپ بدون تست اطمینان نمی‌دهد', description: 'وقتی خیالمان راحت است که یک بار بازیابی را واقعی امتحان کرده باشیم.', accent: 'emerald' },
      ],
    },
    {
      id: 15,
      order_index: 15,
      active: 1,
      chapter: 'اقدام عملی و جمع‌بندی',
      chapter_index: 5,
      layout: 'closing',
      theme: 'dark',
      kicker: 'هفته ملی امنیت سایبری ۱۴۰۵',
      title: 'با تشکر از توجه شما',
      subtitle: 'از حضور ارزشمند مدیران، کارشناسان و تمام عزیزانی که برای برگزاری این برنامه زحمت کشیدند صمیمانه سپاسگزاریم.',
      icon: 'sparkles',
      image_url: '/assets/presentation/pres_cover_shield.jpg',
      quote: 'وَالسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ',
      footer_note: 'امیدواریم ادامه این نشست با همکاری و گفت‌وگوی شما به گام‌های عملی منجر شود',
      items: [
        { id: 'cl1', badge: 'ادامه برنامه', title: 'گفت‌وگو و تبادل تجربه', description: 'همفکری مدیران، کارشناسان IT و حراست' },
        { id: 'cl2', badge: 'بخش بعدی', title: 'مسابقه و قرعه‌کشی رویداد', description: 'از طریق همین سامانه در دسترس است' },
      ],
    },
  ];
}
