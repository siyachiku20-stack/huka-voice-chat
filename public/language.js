/* HUKA VOICE CHAT — SHARED LANGUAGE RUNTIME
 * Reuses the 22 language dictionary selected on the Profile page.
 * Applies saved language on every page and to dynamically rendered UI.
 */
(function(){
"use strict";
const LANGS= {

en: {
    language: "Language",
    selectLanguage: "Select Language",
    home: "Home",
    rooms: "Rooms",
    me: "Me",
    editProfile: "Edit Profile",
    wallet: "Wallet",
    level: "Level",
    medal: "Medal",
    cpSpace: "CP Space",
    family: "Family",
    bag: "Bag",
    dress: "Dress",
    customerService: "Customer Service",
    helpFeedback: "Help & Feedback",
    settings: "Settings",
    save: "Save",
    cancel: "Cancel",
    name: "Name",
    bio: "Bio",
    country: "Country",
    gender: "Gender",
    followers: "Followers",
    following: "Following",
    visitors: "Visitors"
},

hi: {
    language: "भाषा",
    selectLanguage: "भाषा चुनें",
    home: "होम",
    rooms: "रूम",
    me: "मैं",
    editProfile: "प्रोफाइल एडिट करें",
    wallet: "वॉलेट",
    level: "लेवल",
    medal: "मेडल",
    cpSpace: "CP स्पेस",
    family: "फैमिली",
    bag: "बैग",
    dress: "ड्रेस",
    customerService: "कस्टमर सर्विस",
    helpFeedback: "मदद और सुझाव",
    settings: "सेटिंग्स",
    save: "सेव करें",
    cancel: "रद्द करें",
    name: "नाम",
    bio: "बायो",
    country: "देश",
    gender: "लिंग",
    followers: "फॉलोअर्स",
    following: "फॉलोइंग",
    visitors: "विजिटर्स"
},

ar: {
    language: "اللغة",
    selectLanguage: "اختر اللغة",
    home: "الرئيسية",
    rooms: "الغرف",
    me: "حسابي",
    editProfile: "تعديل الملف الشخصي",
    wallet: "المحفظة",
    level: "المستوى",
    medal: "الميدالية",
    cpSpace: "مساحة CP",
    family: "العائلة",
    bag: "الحقيبة",
    dress: "الملابس",
    customerService: "خدمة العملاء",
    helpFeedback: "المساعدة والملاحظات",
    settings: "الإعدادات",
    save: "حفظ",
    cancel: "إلغاء",
    name: "الاسم",
    bio: "نبذة",
    country: "الدولة",
    gender: "الجنس",
    followers: "المتابعون",
    following: "يتابع",
    visitors: "الزوار"
},

bn: {
    language: "ভাষা",
    selectLanguage: "ভাষা নির্বাচন করুন",
    home: "হোম",
    rooms: "রুম",
    me: "আমি",
    editProfile: "প্রোফাইল সম্পাদনা",
    wallet: "ওয়ালেট",
    level: "লেভেল",
    medal: "মেডেল",
    cpSpace: "CP স্পেস",
    family: "পরিবার",
    bag: "ব্যাগ",
    dress: "পোশাক",
    customerService: "কাস্টমার সার্ভিস",
    helpFeedback: "সাহায্য ও মতামত",
    settings: "সেটিংস",
    save: "সংরক্ষণ",
    cancel: "বাতিল",
    name: "নাম",
    bio: "বায়ো",
    country: "দেশ",
    gender: "লিঙ্গ",
    followers: "অনুসরণকারী",
    following: "অনুসরণ করছে",
    visitors: "দর্শক"
},

ur: {
    language: "زبان",
    selectLanguage: "زبان منتخب کریں",
    home: "ہوم",
    rooms: "رومز",
    me: "میرا پروفائل",
    editProfile: "پروفائل تبدیل کریں",
    wallet: "والیٹ",
    level: "لیول",
    medal: "میڈل",
    cpSpace: "CP اسپیس",
    family: "فیملی",
    bag: "بیگ",
    dress: "ڈریس",
    customerService: "کسٹمر سروس",
    helpFeedback: "مدد اور تجاویز",
    settings: "سیٹنگز",
    save: "محفوظ کریں",
    cancel: "منسوخ",
    name: "نام",
    bio: "بائیو",
    country: "ملک",
    gender: "جنس",
    followers: "فالورز",
    following: "فالوونگ",
    visitors: "وزیٹرز"
},

ne: {
    language: "भाषा",
    selectLanguage: "भाषा छान्नुहोस्",
    home: "होम",
    rooms: "रूम",
    me: "म",
    editProfile: "प्रोफाइल सम्पादन",
    wallet: "वालेट",
    level: "लेभल",
    medal: "मेडल",
    cpSpace: "CP स्पेस",
    family: "परिवार",
    bag: "झोला",
    dress: "ड्रेस",
    customerService: "ग्राहक सेवा",
    helpFeedback: "सहयोग र सुझाव",
    settings: "सेटिङ",
    save: "सेभ",
    cancel: "रद्द",
    name: "नाम",
    bio: "बायो",
    country: "देश",
    gender: "लिङ्ग",
    followers: "फलोअर्स",
    following: "फलोइङ",
    visitors: "भिजिटर्स"
},

si: {
    language: "භාෂාව",
    selectLanguage: "භාෂාව තෝරන්න",
    home: "මුල් පිටුව",
    rooms: "කාමර",
    me: "මම",
    editProfile: "පැතිකඩ සංස්කරණය",
    wallet: "පසුම්බිය",
    level: "මට්ටම",
    medal: "පදක්කම",
    cpSpace: "CP අවකාශය",
    family: "පවුල",
    bag: "බෑගය",
    dress: "ඇඳුම්",
    customerService: "පාරිභෝගික සේවය",
    helpFeedback: "උදව් සහ ප්‍රතිචාර",
    settings: "සැකසුම්",
    save: "සුරකින්න",
    cancel: "අවලංගු කරන්න",
    name: "නම",
    bio: "විස්තර",
    country: "රට",
    gender: "ස්ත්‍රී පුරුෂ භාවය",
    followers: "අනුගාමිකයින්",
    following: "අනුගමනය",
    visitors: "අමුත්තන්"
},

ta: {
    language: "மொழி",
    selectLanguage: "மொழியைத் தேர்ந்தெடுக்கவும்",
    home: "முகப்பு",
    rooms: "அறைகள்",
    me: "நான்",
    editProfile: "சுயவிவரத்தைத் திருத்து",
    wallet: "பணப்பை",
    level: "நிலை",
    medal: "பதக்கம்",
    cpSpace: "CP இடம்",
    family: "குடும்பம்",
    bag: "பை",
    dress: "ஆடை",
    customerService: "வாடிக்கையாளர் சேவை",
    helpFeedback: "உதவி மற்றும் கருத்து",
    settings: "அமைப்புகள்",
    save: "சேமி",
    cancel: "ரத்துசெய்",
    name: "பெயர்",
    bio: "சுயவிவரம்",
    country: "நாடு",
    gender: "பாலினம்",
    followers: "பின்தொடர்பவர்கள்",
    following: "பின்தொடர்பவை",
    visitors: "பார்வையாளர்கள்"
},

zh: {
    language: "语言",
    selectLanguage: "选择语言",
    home: "首页",
    rooms: "房间",
    me: "我的",
    editProfile: "编辑个人资料",
    wallet: "钱包",
    level: "等级",
    medal: "勋章",
    cpSpace: "CP空间",
    family: "家族",
    bag: "背包",
    dress: "装扮",
    customerService: "客服",
    helpFeedback: "帮助与反馈",
    settings: "设置",
    save: "保存",
    cancel: "取消",
    name: "姓名",
    bio: "简介",
    country: "国家",
    gender: "性别",
    followers: "粉丝",
    following: "关注",
    visitors: "访客"
},

id: {
    language: "Bahasa",
    selectLanguage: "Pilih Bahasa",
    home: "Beranda",
    rooms: "Ruangan",
    me: "Saya",
    editProfile: "Edit Profil",
    wallet: "Dompet",
    level: "Level",
    medal: "Medali",
    cpSpace: "Ruang CP",
    family: "Keluarga",
    bag: "Tas",
    dress: "Pakaian",
    customerService: "Layanan Pelanggan",
    helpFeedback: "Bantuan & Masukan",
    settings: "Pengaturan",
    save: "Simpan",
    cancel: "Batal",
    name: "Nama",
    bio: "Bio",
    country: "Negara",
    gender: "Jenis Kelamin",
    followers: "Pengikut",
    following: "Mengikuti",
    visitors: "Pengunjung"
},

ku: {
    language: "زمان",
    selectLanguage: "زمان هەڵبژێرە",
    home: "ماڵەوە",
    rooms: "ژوورەکان",
    me: "من",
    editProfile: "دەستکاری پرۆفایل",
    wallet: "جزدان",
    level: "ئاست",
    medal: "مەدال",
    cpSpace: "CP شوێن",
    family: "خێزان",
    bag: "جانتا",
    dress: "جل",
    customerService: "خزمەتگوزاری کڕیار",
    helpFeedback: "یارمەتی و بۆچوون",
    settings: "ڕێکخستنەکان",
    save: "پاشەکەوت",
    cancel: "هەڵوەشاندنەوە",
    name: "ناو",
    bio: "ژیاننامە",
    country: "وڵات",
    gender: "ڕەگەز",
    followers: "شوێنکەوتووان",
    following: "شوێنکەوتن",
    visitors: "سەردانکەران"
},

ja: {
    language: "言語",
    selectLanguage: "言語を選択",
    home: "ホーム",
    rooms: "ルーム",
    me: "マイページ",
    editProfile: "プロフィール編集",
    wallet: "ウォレット",
    level: "レベル",
    medal: "メダル",
    cpSpace: "CPスペース",
    family: "ファミリー",
    bag: "バッグ",
    dress: "着せ替え",
    customerService: "カスタマーサービス",
    helpFeedback: "ヘルプとフィードバック",
    settings: "設定",
    save: "保存",
    cancel: "キャンセル",
    name: "名前",
    bio: "自己紹介",
    country: "国",
    gender: "性別",
    followers: "フォロワー",
    following: "フォロー中",
    visitors: "訪問者"
},

ko: {
    language: "언어",
    selectLanguage: "언어 선택",
    home: "홈",
    rooms: "방",
    me: "내 정보",
    editProfile: "프로필 수정",
    wallet: "지갑",
    level: "레벨",
    medal: "메달",
    cpSpace: "CP 공간",
    family: "패밀리",
    bag: "가방",
    dress: "꾸미기",
    customerService: "고객 서비스",
    helpFeedback: "도움말 및 피드백",
    settings: "설정",
    save: "저장",
    cancel: "취소",
    name: "이름",
    bio: "소개",
    country: "국가",
    gender: "성별",
    followers: "팔로워",
    following: "팔로잉",
    visitors: "방문자"
},

th: {
    language: "ภาษา",
    selectLanguage: "เลือกภาษา",
    home: "หน้าหลัก",
    rooms: "ห้อง",
    me: "ฉัน",
    editProfile: "แก้ไขโปรไฟล์",
    wallet: "กระเป๋าเงิน",
    level: "ระดับ",
    medal: "เหรียญรางวัล",
    cpSpace: "พื้นที่ CP",
    family: "ครอบครัว",
    bag: "กระเป๋า",
    dress: "เสื้อผ้า",
    customerService: "บริการลูกค้า",
    helpFeedback: "ช่วยเหลือและข้อเสนอแนะ",
    settings: "การตั้งค่า",
    save: "บันทึก",
    cancel: "ยกเลิก",
    name: "ชื่อ",
    bio: "ประวัติ",
    country: "ประเทศ",
    gender: "เพศ",
    followers: "ผู้ติดตาม",
    following: "กำลังติดตาม",
    visitors: "ผู้เข้าชม"
},

vi: {
    language: "Ngôn ngữ",
    selectLanguage: "Chọn ngôn ngữ",
    home: "Trang chủ",
    rooms: "Phòng",
    me: "Tôi",
    editProfile: "Chỉnh sửa hồ sơ",
    wallet: "Ví",
    level: "Cấp độ",
    medal: "Huy chương",
    cpSpace: "Không gian CP",
    family: "Gia đình",
    bag: "Túi",
    dress: "Trang phục",
    customerService: "Chăm sóc khách hàng",
    helpFeedback: "Trợ giúp và phản hồi",
    settings: "Cài đặt",
    save: "Lưu",
    cancel: "Hủy",
    name: "Tên",
    bio: "Tiểu sử",
    country: "Quốc gia",
    gender: "Giới tính",
    followers: "Người theo dõi",
    following: "Đang theo dõi",
    visitors: "Khách truy cập"
},

ms: {
    language: "Bahasa",
    selectLanguage: "Pilih Bahasa",
    home: "Laman Utama",
    rooms: "Bilik",
    me: "Saya",
    editProfile: "Edit Profil",
    wallet: "Dompet",
    level: "Tahap",
    medal: "Pingat",
    cpSpace: "Ruang CP",
    family: "Keluarga",
    bag: "Beg",
    dress: "Pakaian",
    customerService: "Khidmat Pelanggan",
    helpFeedback: "Bantuan & Maklum Balas",
    settings: "Tetapan",
    save: "Simpan",
    cancel: "Batal",
    name: "Nama",
    bio: "Bio",
    country: "Negara",
    gender: "Jantina",
    followers: "Pengikut",
    following: "Mengikuti",
    visitors: "Pelawat"
},

fil: {
    language: "Wika",
    selectLanguage: "Pumili ng Wika",
    home: "Home",
    rooms: "Mga Room",
    me: "Ako",
    editProfile: "I-edit ang Profile",
    wallet: "Wallet",
    level: "Level",
    medal: "Medalya",
    cpSpace: "CP Space",
    family: "Pamilya",
    bag: "Bag",
    dress: "Damit",
    customerService: "Customer Service",
    helpFeedback: "Tulong at Feedback",
    settings: "Settings",
    save: "I-save",
    cancel: "Kanselahin",
    name: "Pangalan",
    bio: "Bio",
    country: "Bansa",
    gender: "Kasarian",
    followers: "Mga Tagasubaybay",
    following: "Sinusubaybayan",
    visitors: "Mga Bisita"
},

tr: {
    language: "Dil",
    selectLanguage: "Dil Seçin",
    home: "Ana Sayfa",
    rooms: "Odalar",
    me: "Ben",
    editProfile: "Profili Düzenle",
    wallet: "Cüzdan",
    level: "Seviye",
    medal: "Madalya",
    cpSpace: "CP Alanı",
    family: "Aile",
    bag: "Çanta",
    dress: "Kıyafet",
    customerService: "Müşteri Hizmetleri",
    helpFeedback: "Yardım ve Geri Bildirim",
    settings: "Ayarlar",
    save: "Kaydet",
    cancel: "İptal",
    name: "İsim",
    bio: "Biyografi",
    country: "Ülke",
    gender: "Cinsiyet",
    followers: "Takipçiler",
    following: "Takip Edilenler",
    visitors: "Ziyaretçiler"
},

ru: {
    language: "Язык",
    selectLanguage: "Выберите язык",
    home: "Главная",
    rooms: "Комнаты",
    me: "Я",
    editProfile: "Редактировать профиль",
    wallet: "Кошелёк",
    level: "Уровень",
    medal: "Медаль",
    cpSpace: "Пространство CP",
    family: "Семья",
    bag: "Сумка",
    dress: "Одежда",
    customerService: "Служба поддержки",
    helpFeedback: "Помощь и отзывы",
    settings: "Настройки",
    save: "Сохранить",
    cancel: "Отмена",
    name: "Имя",
    bio: "Биография",
    country: "Страна",
    gender: "Пол",
    followers: "Подписчики",
    following: "Подписки",
    visitors: "Посетители"
},

fr: {
    language: "Langue",
    selectLanguage: "Choisir la langue",
    home: "Accueil",
    rooms: "Salons",
    me: "Moi",
    editProfile: "Modifier le profil",
    wallet: "Portefeuille",
    level: "Niveau",
    medal: "Médaille",
    cpSpace: "Espace CP",
    family: "Famille",
    bag: "Sac",
    dress: "Tenue",
    customerService: "Service client",
    helpFeedback: "Aide et commentaires",
    settings: "Paramètres",
    save: "Enregistrer",
    cancel: "Annuler",
    name: "Nom",
    bio: "Bio",
    country: "Pays",
    gender: "Genre",
    followers: "Abonnés",
    following: "Abonnements",
    visitors: "Visiteurs"
},

de: {
    language: "Sprache",
    selectLanguage: "Sprache auswählen",
    home: "Startseite",
    rooms: "Räume",
    me: "Ich",
    editProfile: "Profil bearbeiten",
    wallet: "Geldbörse",
    level: "Level",
    medal: "Medaille",
    cpSpace: "CP-Bereich",
    family: "Familie",
    bag: "Tasche",
    dress: "Kleidung",
    customerService: "Kundenservice",
    helpFeedback: "Hilfe & Feedback",
    settings: "Einstellungen",
    save: "Speichern",
    cancel: "Abbrechen",
    name: "Name",
    bio: "Bio",
    country: "Land",
    gender: "Geschlecht",
    followers: "Follower",
    following: "Folge ich",
    visitors: "Besucher"
},

es: {
    language: "Idioma",
    selectLanguage: "Seleccionar idioma",
    home: "Inicio",
    rooms: "Salas",
    me: "Yo",
    editProfile: "Editar perfil",
    wallet: "Cartera",
    level: "Nivel",
    medal: "Medalla",
    cpSpace: "Espacio CP",
    family: "Familia",
    bag: "Bolsa",
    dress: "Vestimenta",
    customerService: "Atención al cliente",
    helpFeedback: "Ayuda y comentarios",
    settings: "Configuración",
    save: "Guardar",
    cancel: "Cancelar",
    name: "Nombre",
    bio: "Biografía",
    country: "País",
    gender: "Género",
    followers: "Seguidores",
    following: "Siguiendo",
    visitors: "Visitantes"
}
};

// Common controls and navigation used throughout Huka pages.
const EXTRA={
en:{"Home":"Home","Inbox":"Inbox","Profile":"Profile","Save":"Save","Cancel":"Cancel","Back":"Back","Close":"Close","Send":"Send","Search":"Search","Refresh":"Refresh","Settings":"Settings","Loading...":"Loading...","Online":"Online","Offline":"Offline","Friends":"Friends","Requests":"Requests","Help":"Help","Report":"Report","Submit":"Submit","Logout":"Logout","Continue":"Continue","Create":"Create","Delete":"Delete","Edit":"Edit","Confirm":"Confirm","OK":"OK"},
hi:{"Home":"होम","Inbox":"इनबॉक्स","Profile":"प्रोफाइल","Save":"सेव करें","Cancel":"रद्द करें","Back":"वापस","Close":"बंद करें","Send":"भेजें","Search":"खोजें","Refresh":"रीफ्रेश","Settings":"सेटिंग्स","Loading...":"लोड हो रहा है...","Online":"ऑनलाइन","Offline":"ऑफलाइन","Friends":"दोस्त","Requests":"अनुरोध","Help":"मदद","Report":"रिपोर्ट","Submit":"जमा करें","Logout":"लॉगआउट","Continue":"जारी रखें","Create":"बनाएं","Delete":"हटाएं","Edit":"एडिट","Confirm":"पुष्टि करें","OK":"ठीक है"},
ar:{"Home":"الرئيسية","Inbox":"الوارد","Profile":"الملف الشخصي","Save":"حفظ","Cancel":"إلغاء","Back":"رجوع","Close":"إغلاق","Send":"إرسال","Search":"بحث","Refresh":"تحديث","Settings":"الإعدادات","Loading...":"جارٍ التحميل...","Online":"متصل","Offline":"غير متصل","Friends":"الأصدقاء","Requests":"الطلبات","Help":"مساعدة","Report":"إبلاغ","Submit":"إرسال","Logout":"تسجيل الخروج","Continue":"متابعة","Create":"إنشاء","Delete":"حذف","Edit":"تعديل","Confirm":"تأكيد","OK":"حسنًا"},
bn:{"Home":"হোম","Inbox":"ইনবক্স","Profile":"প্রোফাইল","Save":"সংরক্ষণ","Cancel":"বাতিল","Back":"ফিরে যান","Close":"বন্ধ","Send":"পাঠান","Search":"অনুসন্ধান","Refresh":"রিফ্রেশ","Settings":"সেটিংস","Loading...":"লোড হচ্ছে...","Online":"অনলাইন","Offline":"অফলাইন","Friends":"বন্ধুরা","Requests":"অনুরোধ","Help":"সাহায্য","Report":"রিপোর্ট","Submit":"জমা দিন","Logout":"লগআউট","Continue":"চালিয়ে যান","Create":"তৈরি করুন","Delete":"মুছুন","Edit":"সম্পাদনা","Confirm":"নিশ্চিত করুন","OK":"ঠিক আছে"},
ur:{"Home":"ہوم","Inbox":"ان باکس","Profile":"پروفائل","Save":"محفوظ کریں","Cancel":"منسوخ","Back":"واپس","Close":"بند کریں","Send":"بھیجیں","Search":"تلاش","Refresh":"ریفریش","Settings":"سیٹنگز","Loading...":"لوڈ ہو رہا ہے...","Online":"آن لائن","Offline":"آف لائن","Friends":"دوست","Requests":"درخواستیں","Help":"مدد","Report":"رپورٹ","Submit":"جمع کریں","Logout":"لاگ آؤٹ","Continue":"جاری رکھیں","Create":"بنائیں","Delete":"حذف کریں","Edit":"ترمیم","Confirm":"تصدیق کریں","OK":"ٹھیک ہے"},
ne:{"Home":"होम","Inbox":"इनबक्स","Profile":"प्रोफाइल","Save":"सेभ गर्नुहोस्","Cancel":"रद्द गर्नुहोस्","Back":"फर्कनुहोस्","Close":"बन्द गर्नुहोस्","Send":"पठाउनुहोस्","Search":"खोज्नुहोस्","Refresh":"रिफ्रेस","Settings":"सेटिङ","Loading...":"लोड हुँदैछ...","Online":"अनलाइन","Offline":"अफलाइन","Friends":"साथीहरू","Requests":"अनुरोधहरू","Help":"सहयोग","Report":"रिपोर्ट","Submit":"पेश गर्नुहोस्","Logout":"लगआउट","Continue":"जारी राख्नुहोस्","Create":"बनाउनुहोस्","Delete":"मेटाउनुहोस्","Edit":"सम्पादन","Confirm":"पुष्टि","OK":"ठीक छ"},
si:{"Home":"මුල් පිටුව","Inbox":"එන ලිපි","Profile":"පැතිකඩ","Save":"සුරකින්න","Cancel":"අවලංගු කරන්න","Back":"ආපසු","Close":"වසන්න","Send":"යවන්න","Search":"සොයන්න","Refresh":"නැවුම් කරන්න","Settings":"සැකසුම්","Loading...":"පූරණය වෙමින්...","Online":"මාර්ගගත","Offline":"මාර්ගගත නොවේ","Friends":"මිතුරන්","Requests":"ඉල්ලීම්","Help":"උදව්","Report":"වාර්තා කරන්න","Submit":"යවන්න","Logout":"ඉවත් වන්න","Continue":"ඉදිරියට","Create":"සාදන්න","Delete":"මකන්න","Edit":"සංස්කරණය","Confirm":"තහවුරු කරන්න","OK":"හරි"},
ta:{"Home":"முகப்பு","Inbox":"உள்வரும்","Profile":"சுயவிவரம்","Save":"சேமி","Cancel":"ரத்து","Back":"பின்","Close":"மூடு","Send":"அனுப்பு","Search":"தேடு","Refresh":"புதுப்பி","Settings":"அமைப்புகள்","Loading...":"ஏற்றப்படுகிறது...","Online":"இணையத்தில்","Offline":"இணையத்தில் இல்லை","Friends":"நண்பர்கள்","Requests":"கோரிக்கைகள்","Help":"உதவி","Report":"புகாரளி","Submit":"சமர்ப்பி","Logout":"வெளியேறு","Continue":"தொடரவும்","Create":"உருவாக்கு","Delete":"நீக்கு","Edit":"திருத்து","Confirm":"உறுதிப்படுத்து","OK":"சரி"},
zh:{"Home":"首页","Inbox":"收件箱","Profile":"个人资料","Save":"保存","Cancel":"取消","Back":"返回","Close":"关闭","Send":"发送","Search":"搜索","Refresh":"刷新","Settings":"设置","Loading...":"正在加载...","Online":"在线","Offline":"离线","Friends":"好友","Requests":"请求","Help":"帮助","Report":"举报","Submit":"提交","Logout":"退出登录","Continue":"继续","Create":"创建","Delete":"删除","Edit":"编辑","Confirm":"确认","OK":"好的"},
id:{"Home":"Beranda","Inbox":"Kotak Masuk","Profile":"Profil","Save":"Simpan","Cancel":"Batal","Back":"Kembali","Close":"Tutup","Send":"Kirim","Search":"Cari","Refresh":"Muat Ulang","Settings":"Pengaturan","Loading...":"Memuat...","Online":"Online","Offline":"Offline","Friends":"Teman","Requests":"Permintaan","Help":"Bantuan","Report":"Laporkan","Submit":"Kirim","Logout":"Keluar","Continue":"Lanjutkan","Create":"Buat","Delete":"Hapus","Edit":"Edit","Confirm":"Konfirmasi","OK":"Oke"},
ku:{"Home":"ماڵەوە","Inbox":"هاتووەکان","Profile":"پرۆفایل","Save":"پاشەکەوت","Cancel":"هەڵوەشاندنەوە","Back":"گەڕانەوە","Close":"داخستن","Send":"ناردن","Search":"گەڕان","Refresh":"نوێکردنەوە","Settings":"ڕێکخستنەکان","Loading...":"بارکردن...","Online":"سەرهێڵ","Offline":"دەرەوەی هێڵ","Friends":"هاوڕێکان","Requests":"داواکارییەکان","Help":"یارمەتی","Report":"ڕاپۆرت","Submit":"ناردن","Logout":"چوونەدەرەوە","Continue":"بەردەوامبوون","Create":"دروستکردن","Delete":"سڕینەوە","Edit":"دەستکاری","Confirm":"پشتڕاستکردنەوە","OK":"باشە"},
ja:{"Home":"ホーム","Inbox":"受信箱","Profile":"プロフィール","Save":"保存","Cancel":"キャンセル","Back":"戻る","Close":"閉じる","Send":"送信","Search":"検索","Refresh":"更新","Settings":"設定","Loading...":"読み込み中...","Online":"オンライン","Offline":"オフライン","Friends":"友達","Requests":"リクエスト","Help":"ヘルプ","Report":"報告","Submit":"送信","Logout":"ログアウト","Continue":"続ける","Create":"作成","Delete":"削除","Edit":"編集","Confirm":"確認","OK":"OK"},
ko:{"Home":"홈","Inbox":"받은 편지함","Profile":"프로필","Save":"저장","Cancel":"취소","Back":"뒤로","Close":"닫기","Send":"보내기","Search":"검색","Refresh":"새로고침","Settings":"설정","Loading...":"불러오는 중...","Online":"온라인","Offline":"오프라인","Friends":"친구","Requests":"요청","Help":"도움말","Report":"신고","Submit":"제출","Logout":"로그아웃","Continue":"계속","Create":"만들기","Delete":"삭제","Edit":"편집","Confirm":"확인","OK":"확인"},
th:{"Home":"หน้าหลัก","Inbox":"กล่องข้อความ","Profile":"โปรไฟล์","Save":"บันทึก","Cancel":"ยกเลิก","Back":"ย้อนกลับ","Close":"ปิด","Send":"ส่ง","Search":"ค้นหา","Refresh":"รีเฟรช","Settings":"การตั้งค่า","Loading...":"กำลังโหลด...","Online":"ออนไลน์","Offline":"ออฟไลน์","Friends":"เพื่อน","Requests":"คำขอ","Help":"ช่วยเหลือ","Report":"รายงาน","Submit":"ส่ง","Logout":"ออกจากระบบ","Continue":"ดำเนินการต่อ","Create":"สร้าง","Delete":"ลบ","Edit":"แก้ไข","Confirm":"ยืนยัน","OK":"ตกลง"},
vi:{"Home":"Trang chủ","Inbox":"Hộp thư","Profile":"Hồ sơ","Save":"Lưu","Cancel":"Hủy","Back":"Quay lại","Close":"Đóng","Send":"Gửi","Search":"Tìm kiếm","Refresh":"Làm mới","Settings":"Cài đặt","Loading...":"Đang tải...","Online":"Trực tuyến","Offline":"Ngoại tuyến","Friends":"Bạn bè","Requests":"Yêu cầu","Help":"Trợ giúp","Report":"Báo cáo","Submit":"Gửi","Logout":"Đăng xuất","Continue":"Tiếp tục","Create":"Tạo","Delete":"Xóa","Edit":"Chỉnh sửa","Confirm":"Xác nhận","OK":"Đồng ý"},
ms:{"Home":"Laman Utama","Inbox":"Peti Masuk","Profile":"Profil","Save":"Simpan","Cancel":"Batal","Back":"Kembali","Close":"Tutup","Send":"Hantar","Search":"Cari","Refresh":"Muat Semula","Settings":"Tetapan","Loading...":"Memuatkan...","Online":"Dalam Talian","Offline":"Luar Talian","Friends":"Rakan","Requests":"Permintaan","Help":"Bantuan","Report":"Lapor","Submit":"Hantar","Logout":"Log Keluar","Continue":"Teruskan","Create":"Cipta","Delete":"Padam","Edit":"Edit","Confirm":"Sahkan","OK":"Baik"},
fil:{"Home":"Home","Inbox":"Inbox","Profile":"Profile","Save":"I-save","Cancel":"Kanselahin","Back":"Bumalik","Close":"Isara","Send":"Ipadala","Search":"Maghanap","Refresh":"I-refresh","Settings":"Mga Setting","Loading...":"Naglo-load...","Online":"Online","Offline":"Offline","Friends":"Mga Kaibigan","Requests":"Mga Kahilingan","Help":"Tulong","Report":"I-report","Submit":"Isumite","Logout":"Mag-logout","Continue":"Magpatuloy","Create":"Gumawa","Delete":"Burahin","Edit":"I-edit","Confirm":"Kumpirmahin","OK":"Sige"},
tr:{"Home":"Ana Sayfa","Inbox":"Gelen Kutusu","Profile":"Profil","Save":"Kaydet","Cancel":"İptal","Back":"Geri","Close":"Kapat","Send":"Gönder","Search":"Ara","Refresh":"Yenile","Settings":"Ayarlar","Loading...":"Yükleniyor...","Online":"Çevrimiçi","Offline":"Çevrimdışı","Friends":"Arkadaşlar","Requests":"İstekler","Help":"Yardım","Report":"Bildir","Submit":"Gönder","Logout":"Çıkış Yap","Continue":"Devam","Create":"Oluştur","Delete":"Sil","Edit":"Düzenle","Confirm":"Onayla","OK":"Tamam"},
ru:{"Home":"Главная","Inbox":"Входящие","Profile":"Профиль","Save":"Сохранить","Cancel":"Отмена","Back":"Назад","Close":"Закрыть","Send":"Отправить","Search":"Поиск","Refresh":"Обновить","Settings":"Настройки","Loading...":"Загрузка...","Online":"В сети","Offline":"Не в сети","Friends":"Друзья","Requests":"Запросы","Help":"Помощь","Report":"Пожаловаться","Submit":"Отправить","Logout":"Выйти","Continue":"Продолжить","Create":"Создать","Delete":"Удалить","Edit":"Изменить","Confirm":"Подтвердить","OK":"ОК"},
fr:{"Home":"Accueil","Inbox":"Boîte de réception","Profile":"Profil","Save":"Enregistrer","Cancel":"Annuler","Back":"Retour","Close":"Fermer","Send":"Envoyer","Search":"Rechercher","Refresh":"Actualiser","Settings":"Paramètres","Loading...":"Chargement...","Online":"En ligne","Offline":"Hors ligne","Friends":"Amis","Requests":"Demandes","Help":"Aide","Report":"Signaler","Submit":"Envoyer","Logout":"Déconnexion","Continue":"Continuer","Create":"Créer","Delete":"Supprimer","Edit":"Modifier","Confirm":"Confirmer","OK":"OK"},
de:{"Home":"Startseite","Inbox":"Posteingang","Profile":"Profil","Save":"Speichern","Cancel":"Abbrechen","Back":"Zurück","Close":"Schließen","Send":"Senden","Search":"Suchen","Refresh":"Aktualisieren","Settings":"Einstellungen","Loading...":"Wird geladen...","Online":"Online","Offline":"Offline","Friends":"Freunde","Requests":"Anfragen","Help":"Hilfe","Report":"Melden","Submit":"Absenden","Logout":"Abmelden","Continue":"Weiter","Create":"Erstellen","Delete":"Löschen","Edit":"Bearbeiten","Confirm":"Bestätigen","OK":"OK"},
es:{"Home":"Inicio","Inbox":"Bandeja de entrada","Profile":"Perfil","Save":"Guardar","Cancel":"Cancelar","Back":"Volver","Close":"Cerrar","Send":"Enviar","Search":"Buscar","Refresh":"Actualizar","Settings":"Configuración","Loading...":"Cargando...","Online":"En línea","Offline":"Desconectado","Friends":"Amigos","Requests":"Solicitudes","Help":"Ayuda","Report":"Reportar","Submit":"Enviar","Logout":"Cerrar sesión","Continue":"Continuar","Create":"Crear","Delete":"Eliminar","Edit":"Editar","Confirm":"Confirmar","OK":"Aceptar"}
};


// Page-specific navigation and action labels shared by the main Huka screens.
const PAGE_TERMS={
en:{"Create Room":"Create Room","Popular Rooms":"Popular Rooms","Voice Rooms":"Voice Rooms","Create Your Room":"Create Your Room","Room Members":"Room Members","Room Settings":"Room Settings","Save Settings":"Save Settings","Room Name":"Room Name","Description":"Description","Add Admin":"Add Admin","Remove Admin":"Remove Admin","Kick Member":"Kick Member","Force Mute":"Force Mute","Leaderboard":"Leaderboard","Daily Tasks":"Daily Tasks","Rewards Center":"Rewards Center","Welcome Back!":"Welcome Back!","Continue with Google":"Continue with Google","Mobile Number Login":"Mobile Number Login","Select Bet":"Select Bet","Play Now":"Play Now","Family Name":"Family Name","Choose Family Logo":"Choose Family Logo","Discover":"Discover","Ranking":"Ranking"},
hi:{"Create Room":"रूम बनाएं","Popular Rooms":"लोकप्रिय रूम","Voice Rooms":"वॉइस रूम","Create Your Room":"अपना रूम बनाएं","Room Members":"रूम के सदस्य","Room Settings":"रूम सेटिंग्स","Save Settings":"सेटिंग्स सेव करें","Room Name":"रूम का नाम","Description":"विवरण","Add Admin":"एडमिन जोड़ें","Remove Admin":"एडमिन हटाएं","Kick Member":"मेंबर को बाहर करें","Force Mute":"माइक बंद करें","Leaderboard":"लीडरबोर्ड","Daily Tasks":"दैनिक टास्क","Rewards Center":"रिवॉर्ड सेंटर","Welcome Back!":"वापस स्वागत है!","Continue with Google":"Google से जारी रखें","Mobile Number Login":"मोबाइल नंबर से लॉगिन","Select Bet":"बेट चुनें","Play Now":"अभी खेलें","Family Name":"फैमिली का नाम","Choose Family Logo":"फैमिली लोगो चुनें","Discover":"खोजें","Ranking":"रैंकिंग"},
ar:{"Create Room":"إنشاء غرفة","Popular Rooms":"الغرف الشائعة","Voice Rooms":"غرف صوتية","Create Your Room":"أنشئ غرفتك","Room Members":"أعضاء الغرفة","Room Settings":"إعدادات الغرفة","Save Settings":"حفظ الإعدادات","Room Name":"اسم الغرفة","Description":"الوصف","Add Admin":"إضافة مشرف","Remove Admin":"إزالة المشرف","Kick Member":"إخراج عضو","Force Mute":"كتم إجباري","Leaderboard":"لوحة المتصدرين","Daily Tasks":"المهام اليومية","Rewards Center":"مركز المكافآت","Welcome Back!":"مرحبًا بعودتك!","Continue with Google":"المتابعة باستخدام Google","Mobile Number Login":"تسجيل الدخول برقم الهاتف","Select Bet":"اختر الرهان","Play Now":"العب الآن","Family Name":"اسم العائلة","Choose Family Logo":"اختر شعار العائلة","Discover":"اكتشف","Ranking":"التصنيف"},
bn:{"Create Room":"রুম তৈরি করুন","Popular Rooms":"জনপ্রিয় রুম","Voice Rooms":"ভয়েস রুম","Create Your Room":"আপনার রুম তৈরি করুন","Room Members":"রুমের সদস্য","Room Settings":"রুম সেটিংস","Save Settings":"সেটিংস সংরক্ষণ","Room Name":"রুমের নাম","Description":"বিবরণ","Add Admin":"অ্যাডমিন যোগ করুন","Remove Admin":"অ্যাডমিন সরান","Kick Member":"সদস্যকে বের করুন","Force Mute":"জোর করে মিউট","Leaderboard":"লিডারবোর্ড","Daily Tasks":"দৈনিক কাজ","Rewards Center":"পুরস্কার কেন্দ্র","Welcome Back!":"ফিরে আসার জন্য স্বাগতম!","Continue with Google":"Google দিয়ে চালিয়ে যান","Mobile Number Login":"মোবাইল নম্বর দিয়ে লগইন","Select Bet":"বাজি নির্বাচন","Play Now":"এখনই খেলুন","Family Name":"পরিবারের নাম","Choose Family Logo":"পরিবারের লোগো বেছে নিন","Discover":"আবিষ্কার","Ranking":"র‍্যাঙ্কিং"},
ur:{"Create Room":"روم بنائیں","Popular Rooms":"مقبول رومز","Voice Rooms":"وائس رومز","Create Your Room":"اپنا روم بنائیں","Room Members":"روم کے اراکین","Room Settings":"روم سیٹنگز","Save Settings":"سیٹنگز محفوظ کریں","Room Name":"روم کا نام","Description":"تفصیل","Add Admin":"ایڈمن شامل کریں","Remove Admin":"ایڈمن ہٹائیں","Kick Member":"ممبر کو نکالیں","Force Mute":"زبردستی مائیک بند","Leaderboard":"لیڈر بورڈ","Daily Tasks":"روزانہ کے کام","Rewards Center":"انعامات مرکز","Welcome Back!":"واپس خوش آمدید!","Continue with Google":"Google کے ساتھ جاری رکھیں","Mobile Number Login":"موبائل نمبر سے لاگ اِن","Select Bet":"شرط منتخب کریں","Play Now":"ابھی کھیلیں","Family Name":"فیملی کا نام","Choose Family Logo":"فیملی لوگو منتخب کریں","Discover":"دریافت کریں","Ranking":"درجہ بندی"},
ne:{"Create Room":"रूम बनाउनुहोस्","Popular Rooms":"लोकप्रिय रूम","Voice Rooms":"भ्वाइस रूम","Create Your Room":"आफ्नो रूम बनाउनुहोस्","Room Members":"रूम सदस्यहरू","Room Settings":"रूम सेटिङ","Save Settings":"सेटिङ सेभ गर्नुहोस्","Room Name":"रूमको नाम","Description":"विवरण","Add Admin":"एडमिन थप्नुहोस्","Remove Admin":"एडमिन हटाउनुहोस्","Kick Member":"सदस्य हटाउनुहोस्","Force Mute":"माइक बन्द गर्नुहोस्","Leaderboard":"लिडरबोर्ड","Daily Tasks":"दैनिक कार्य","Rewards Center":"पुरस्कार केन्द्र","Welcome Back!":"फेरि स्वागत छ!","Continue with Google":"Google मार्फत जारी राख्नुहोस्","Mobile Number Login":"मोबाइल नम्बर लगइन","Select Bet":"बेट छान्नुहोस्","Play Now":"अहिले खेल्नुहोस्","Family Name":"परिवारको नाम","Choose Family Logo":"परिवारको लोगो छान्नुहोस्","Discover":"खोज्नुहोस्","Ranking":"र्‍याङ्किङ"},
si:{"Create Room":"කාමරයක් සාදන්න","Popular Rooms":"ජනප්‍රිය කාමර","Voice Rooms":"හඬ කාමර","Create Your Room":"ඔබේ කාමරය සාදන්න","Room Members":"කාමර සාමාජිකයින්","Room Settings":"කාමර සැකසුම්","Save Settings":"සැකසුම් සුරකින්න","Room Name":"කාමරයේ නම","Description":"විස්තරය","Add Admin":"පරිපාලක එක් කරන්න","Remove Admin":"පරිපාලක ඉවත් කරන්න","Kick Member":"සාමාජිකයා ඉවත් කරන්න","Force Mute":"ශබ්දය අක්‍රිය කරන්න","Leaderboard":"ශ්‍රේණිගත කිරීම","Daily Tasks":"දෛනික කාර්යයන්","Rewards Center":"ත්‍යාග මධ්‍යස්ථානය","Welcome Back!":"නැවත සාදරයෙන් පිළිගනිමු!","Continue with Google":"Google සමඟ ඉදිරියට යන්න","Mobile Number Login":"ජංගම අංකයෙන් පිවිසෙන්න","Select Bet":"ඔට්ටුව තෝරන්න","Play Now":"දැන් ක්‍රීඩා කරන්න","Family Name":"පවුලේ නම","Choose Family Logo":"පවුලේ ලාංඡනය තෝරන්න","Discover":"සොයන්න","Ranking":"ශ්‍රේණිය"},
ta:{"Create Room":"அறையை உருவாக்கு","Popular Rooms":"பிரபலமான அறைகள்","Voice Rooms":"குரல் அறைகள்","Create Your Room":"உங்கள் அறையை உருவாக்கு","Room Members":"அறை உறுப்பினர்கள்","Room Settings":"அறை அமைப்புகள்","Save Settings":"அமைப்புகளைச் சேமி","Room Name":"அறையின் பெயர்","Description":"விளக்கம்","Add Admin":"நிர்வாகியைச் சேர்","Remove Admin":"நிர்வாகியை நீக்கு","Kick Member":"உறுப்பினரை வெளியேற்று","Force Mute":"ஒலியை முடக்கு","Leaderboard":"தரவரிசை","Daily Tasks":"தினசரி பணிகள்","Rewards Center":"வெகுமதி மையம்","Welcome Back!":"மீண்டும் வரவேற்கிறோம்!","Continue with Google":"Google மூலம் தொடரவும்","Mobile Number Login":"மொபைல் எண்ணில் உள்நுழை","Select Bet":"பந்தயத்தைத் தேர்வு செய்","Play Now":"இப்போது விளையாடு","Family Name":"குடும்பப் பெயர்","Choose Family Logo":"குடும்பச் சின்னத்தைத் தேர்வு செய்","Discover":"கண்டறி","Ranking":"தரவரிசை"},
zh:{"Create Room":"创建房间","Popular Rooms":"热门房间","Voice Rooms":"语音房间","Create Your Room":"创建你的房间","Room Members":"房间成员","Room Settings":"房间设置","Save Settings":"保存设置","Room Name":"房间名称","Description":"描述","Add Admin":"添加管理员","Remove Admin":"移除管理员","Kick Member":"踢出成员","Force Mute":"强制静音","Leaderboard":"排行榜","Daily Tasks":"每日任务","Rewards Center":"奖励中心","Welcome Back!":"欢迎回来！","Continue with Google":"使用 Google 继续","Mobile Number Login":"手机号登录","Select Bet":"选择下注","Play Now":"立即开始","Family Name":"家族名称","Choose Family Logo":"选择家族标志","Discover":"发现","Ranking":"排名"},
id:{"Create Room":"Buat Ruangan","Popular Rooms":"Ruangan Populer","Voice Rooms":"Ruang Suara","Create Your Room":"Buat Ruangan Anda","Room Members":"Anggota Ruangan","Room Settings":"Pengaturan Ruangan","Save Settings":"Simpan Pengaturan","Room Name":"Nama Ruangan","Description":"Deskripsi","Add Admin":"Tambah Admin","Remove Admin":"Hapus Admin","Kick Member":"Keluarkan Anggota","Force Mute":"Bisukan Paksa","Leaderboard":"Papan Peringkat","Daily Tasks":"Tugas Harian","Rewards Center":"Pusat Hadiah","Welcome Back!":"Selamat Datang Kembali!","Continue with Google":"Lanjutkan dengan Google","Mobile Number Login":"Masuk dengan Nomor Ponsel","Select Bet":"Pilih Taruhan","Play Now":"Main Sekarang","Family Name":"Nama Keluarga","Choose Family Logo":"Pilih Logo Keluarga","Discover":"Jelajahi","Ranking":"Peringkat"},
ku:{"Create Room":"ژوور دروست بکە","Popular Rooms":"ژوورە بەناوبانگەکان","Voice Rooms":"ژوورە دەنگییەکان","Create Your Room":"ژوورەکەت دروست بکە","Room Members":"ئەندامانی ژوور","Room Settings":"ڕێکخستنەکانی ژوور","Save Settings":"ڕێکخستنەکان پاشەکەوت بکە","Room Name":"ناوی ژوور","Description":"وەسف","Add Admin":"بەڕێوەبەر زیاد بکە","Remove Admin":"بەڕێوەبەر بسڕەوە","Kick Member":"ئەندام دەربکە","Force Mute":"دەنگ ناچاری بوەستێنە","Leaderboard":"خشتەی پلەبەندی","Daily Tasks":"ئەرکە ڕۆژانەکان","Rewards Center":"ناوەندی خەڵات","Welcome Back!":"بەخێربێیتەوە!","Continue with Google":"بە Google بەردەوام بە","Mobile Number Login":"چوونەژوورەوە بە ژمارەی مۆبایل","Select Bet":"شرط هەڵبژێرە","Play Now":"ئێستا یاری بکە","Family Name":"ناوی خێزان","Choose Family Logo":"لۆگۆی خێزان هەڵبژێرە","Discover":"بدۆزەرەوە","Ranking":"پلەبەندی"},
ja:{"Create Room":"ルームを作成","Popular Rooms":"人気のルーム","Voice Rooms":"ボイスルーム","Create Your Room":"自分のルームを作成","Room Members":"ルームメンバー","Room Settings":"ルーム設定","Save Settings":"設定を保存","Room Name":"ルーム名","Description":"説明","Add Admin":"管理者を追加","Remove Admin":"管理者を削除","Kick Member":"メンバーを退出させる","Force Mute":"強制ミュート","Leaderboard":"ランキング","Daily Tasks":"デイリータスク","Rewards Center":"報酬センター","Welcome Back!":"おかえりなさい！","Continue with Google":"Googleで続行","Mobile Number Login":"携帯電話番号でログイン","Select Bet":"ベットを選択","Play Now":"今すぐプレイ","Family Name":"ファミリー名","Choose Family Logo":"ファミリーロゴを選択","Discover":"見つける","Ranking":"ランキング"},
ko:{"Create Room":"방 만들기","Popular Rooms":"인기 방","Voice Rooms":"음성 방","Create Your Room":"내 방 만들기","Room Members":"방 멤버","Room Settings":"방 설정","Save Settings":"설정 저장","Room Name":"방 이름","Description":"설명","Add Admin":"관리자 추가","Remove Admin":"관리자 제거","Kick Member":"멤버 내보내기","Force Mute":"강제 음소거","Leaderboard":"순위표","Daily Tasks":"일일任务","Rewards Center":"보상 센터","Welcome Back!":"다시 오신 것을 환영합니다!","Continue with Google":"Google로 계속하기","Mobile Number Login":"휴대폰 번호 로그인","Select Bet":"베팅 선택","Play Now":"지금 플레이","Family Name":"패밀리 이름","Choose Family Logo":"패밀리 로고 선택","Discover":"탐색","Ranking":"순위"},
th:{"Create Room":"สร้างห้อง","Popular Rooms":"ห้องยอดนิยม","Voice Rooms":"ห้องเสียง","Create Your Room":"สร้างห้องของคุณ","Room Members":"สมาชิกในห้อง","Room Settings":"ตั้งค่าห้อง","Save Settings":"บันทึกการตั้งค่า","Room Name":"ชื่อห้อง","Description":"คำอธิบาย","Add Admin":"เพิ่มผู้ดูแล","Remove Admin":"ลบผู้ดูแล","Kick Member":"นำสมาชิกออก","Force Mute":"ปิดเสียงบังคับ","Leaderboard":"กระดานอันดับ","Daily Tasks":"ภารกิจประจำวัน","Rewards Center":"ศูนย์รางวัล","Welcome Back!":"ยินดีต้อนรับกลับ!","Continue with Google":"ดำเนินการต่อด้วย Google","Mobile Number Login":"เข้าสู่ระบบด้วยเบอร์มือถือ","Select Bet":"เลือกเดิมพัน","Play Now":"เล่นเลย","Family Name":"ชื่อครอบครัว","Choose Family Logo":"เลือกโลโก้ครอบครัว","Discover":"ค้นพบ","Ranking":"อันดับ"},
vi:{"Create Room":"Tạo phòng","Popular Rooms":"Phòng phổ biến","Voice Rooms":"Phòng thoại","Create Your Room":"Tạo phòng của bạn","Room Members":"Thành viên phòng","Room Settings":"Cài đặt phòng","Save Settings":"Lưu cài đặt","Room Name":"Tên phòng","Description":"Mô tả","Add Admin":"Thêm quản trị viên","Remove Admin":"Xóa quản trị viên","Kick Member":"Mời thành viên ra","Force Mute":"Tắt tiếng bắt buộc","Leaderboard":"Bảng xếp hạng","Daily Tasks":"Nhiệm vụ hằng ngày","Rewards Center":"Trung tâm phần thưởng","Welcome Back!":"Chào mừng trở lại!","Continue with Google":"Tiếp tục với Google","Mobile Number Login":"Đăng nhập bằng số điện thoại","Select Bet":"Chọn cược","Play Now":"Chơi ngay","Family Name":"Tên gia đình","Choose Family Logo":"Chọn logo gia đình","Discover":"Khám phá","Ranking":"Xếp hạng"},
ms:{"Create Room":"Cipta Bilik","Popular Rooms":"Bilik Popular","Voice Rooms":"Bilik Suara","Create Your Room":"Cipta Bilik Anda","Room Members":"Ahli Bilik","Room Settings":"Tetapan Bilik","Save Settings":"Simpan Tetapan","Room Name":"Nama Bilik","Description":"Penerangan","Add Admin":"Tambah Admin","Remove Admin":"Buang Admin","Kick Member":"Keluarkan Ahli","Force Mute":"Paksa Senyap","Leaderboard":"Papan Kedudukan","Daily Tasks":"Tugasan Harian","Rewards Center":"Pusat Ganjaran","Welcome Back!":"Selamat Kembali!","Continue with Google":"Teruskan dengan Google","Mobile Number Login":"Log Masuk Nombor Telefon","Select Bet":"Pilih Pertaruhan","Play Now":"Main Sekarang","Family Name":"Nama Keluarga","Choose Family Logo":"Pilih Logo Keluarga","Discover":"Terokai","Ranking":"Kedudukan"},
fil:{"Create Room":"Gumawa ng Room","Popular Rooms":"Mga Sikat na Room","Voice Rooms":"Mga Voice Room","Create Your Room":"Gumawa ng Iyong Room","Room Members":"Mga Miyembro ng Room","Room Settings":"Mga Setting ng Room","Save Settings":"I-save ang Settings","Room Name":"Pangalan ng Room","Description":"Paglalarawan","Add Admin":"Magdagdag ng Admin","Remove Admin":"Alisin ang Admin","Kick Member":"Alisin ang Miyembro","Force Mute":"Sapilitang I-mute","Leaderboard":"Leaderboard","Daily Tasks":"Mga Araw-araw na Gawain","Rewards Center":"Sentro ng Gantimpala","Welcome Back!":"Maligayang pagbabalik!","Continue with Google":"Magpatuloy gamit ang Google","Mobile Number Login":"Mag-login gamit ang Mobile Number","Select Bet":"Pumili ng Taya","Play Now":"Maglaro Ngayon","Family Name":"Pangalan ng Pamilya","Choose Family Logo":"Pumili ng Logo ng Pamilya","Discover":"Tuklasin","Ranking":"Ranggo"},
tr:{"Create Room":"Oda Oluştur","Popular Rooms":"Popüler Odalar","Voice Rooms":"Sesli Odalar","Create Your Room":"Odanı Oluştur","Room Members":"Oda Üyeleri","Room Settings":"Oda Ayarları","Save Settings":"Ayarları Kaydet","Room Name":"Oda Adı","Description":"Açıklama","Add Admin":"Yönetici Ekle","Remove Admin":"Yöneticiyi Kaldır","Kick Member":"Üyeyi Çıkar","Force Mute":"Zorla Sessize Al","Leaderboard":"Liderlik Tablosu","Daily Tasks":"Günlük Görevler","Rewards Center":"Ödül Merkezi","Welcome Back!":"Tekrar Hoş Geldiniz!","Continue with Google":"Google ile Devam Et","Mobile Number Login":"Telefon Numarasıyla Giriş","Select Bet":"Bahis Seç","Play Now":"Şimdi Oyna","Family Name":"Aile Adı","Choose Family Logo":"Aile Logosunu Seç","Discover":"Keşfet","Ranking":"Sıralama"},
ru:{"Create Room":"Создать комнату","Popular Rooms":"Популярные комнаты","Voice Rooms":"Голосовые комнаты","Create Your Room":"Создать свою комнату","Room Members":"Участники комнаты","Room Settings":"Настройки комнаты","Save Settings":"Сохранить настройки","Room Name":"Название комнаты","Description":"Описание","Add Admin":"Добавить администратора","Remove Admin":"Удалить администратора","Kick Member":"Исключить участника","Force Mute":"Принудительно отключить звук","Leaderboard":"Таблица лидеров","Daily Tasks":"Ежедневные задания","Rewards Center":"Центр наград","Welcome Back!":"С возвращением!","Continue with Google":"Продолжить с Google","Mobile Number Login":"Вход по номеру телефона","Select Bet":"Выбрать ставку","Play Now":"Играть сейчас","Family Name":"Название семьи","Choose Family Logo":"Выбрать логотип семьи","Discover":"Открыть","Ranking":"Рейтинг"},
fr:{"Create Room":"Créer une salle","Popular Rooms":"Salles populaires","Voice Rooms":"Salons vocaux","Create Your Room":"Créer votre salle","Room Members":"Membres de la salle","Room Settings":"Paramètres de la salle","Save Settings":"Enregistrer les paramètres","Room Name":"Nom de la salle","Description":"Description","Add Admin":"Ajouter un admin","Remove Admin":"Supprimer l’admin","Kick Member":"Expulser un membre","Force Mute":"Couper le micro","Leaderboard":"Classement","Daily Tasks":"Tâches quotidiennes","Rewards Center":"Centre des récompenses","Welcome Back!":"Bon retour !","Continue with Google":"Continuer avec Google","Mobile Number Login":"Connexion par numéro mobile","Select Bet":"Choisir une mise","Play Now":"Jouer maintenant","Family Name":"Nom de la famille","Choose Family Logo":"Choisir le logo de la famille","Discover":"Découvrir","Ranking":"Classement"},
de:{"Create Room":"Raum erstellen","Popular Rooms":"Beliebte Räume","Voice Rooms":"Sprachräume","Create Your Room":"Eigenen Raum erstellen","Room Members":"Raummitglieder","Room Settings":"Raumeinstellungen","Save Settings":"Einstellungen speichern","Room Name":"Raumname","Description":"Beschreibung","Add Admin":"Admin hinzufügen","Remove Admin":"Admin entfernen","Kick Member":"Mitglied entfernen","Force Mute":"Stummschalten erzwingen","Leaderboard":"Bestenliste","Daily Tasks":"Tägliche Aufgaben","Rewards Center":"Belohnungszentrum","Welcome Back!":"Willkommen zurück!","Continue with Google":"Mit Google fortfahren","Mobile Number Login":"Anmeldung mit Mobilnummer","Select Bet":"Einsatz wählen","Play Now":"Jetzt spielen","Family Name":"Familienname","Choose Family Logo":"Familienlogo auswählen","Discover":"Entdecken","Ranking":"Rangliste"},
es:{"Create Room":"Crear sala","Popular Rooms":"Salas populares","Voice Rooms":"Salas de voz","Create Your Room":"Crea tu sala","Room Members":"Miembros de la sala","Room Settings":"Ajustes de sala","Save Settings":"Guardar ajustes","Room Name":"Nombre de la sala","Description":"Descripción","Add Admin":"Añadir administrador","Remove Admin":"Quitar administrador","Kick Member":"Expulsar miembro","Force Mute":"Silenciar obligatoriamente","Leaderboard":"Clasificación","Daily Tasks":"Tareas diarias","Rewards Center":"Centro de recompensas","Welcome Back!":"¡Bienvenido de nuevo!","Continue with Google":"Continuar con Google","Mobile Number Login":"Iniciar sesión con móvil","Select Bet":"Elegir apuesta","Play Now":"Jugar ahora","Family Name":"Nombre de familia","Choose Family Logo":"Elegir logo de familia","Discover":"Descubrir","Ranking":"Clasificación"}
};
Object.keys(PAGE_TERMS).forEach(lang=>Object.assign(EXTRA[lang]||(EXTRA[lang]={}),PAGE_TERMS[lang]));


// Additional labels shared by inbox, profile, games, events and rankings.
const COMMON_TERMS={
en:{"All":"All","Chat":"Chat","Gift":"Gift","Daily":"Daily","Weekly":"Weekly","Monthly":"Monthly","Coins":"Coins","Diamonds":"Diamonds","Top 3 Players":"Top 3 Players","Daily Login Rewards":"Daily Login Rewards","Recent Results":"Recent Results","My Family":"My Family","My Wallet":"My Wallet","My Level":"My Level","Activity":"Activity"},
hi:{"All":"सभी","Chat":"चैट","Gift":"गिफ्ट","Daily":"दैनिक","Weekly":"साप्ताहिक","Monthly":"मासिक","Coins":"कॉइन्स","Diamonds":"डायमंड","Top 3 Players":"टॉप 3 खिलाड़ी","Daily Login Rewards":"डेली लॉगिन रिवॉर्ड","Recent Results":"हाल के परिणाम","My Family":"मेरी फैमिली","My Wallet":"मेरा वॉलेट","My Level":"मेरा लेवल","Activity":"गतिविधि"},
ar:{"All":"الكل","Chat":"الدردشة","Gift":"هدية","Daily":"يومي","Weekly":"أسبوعي","Monthly":"شهري","Coins":"عملات","Diamonds":"ألماس","Top 3 Players":"أفضل 3 لاعبين","Daily Login Rewards":"مكافآت الدخول اليومية","Recent Results":"النتائج الأخيرة","My Family":"عائلتي","My Wallet":"محفظتي","My Level":"مستواي","Activity":"النشاط"},
bn:{"All":"সব","Chat":"চ্যাট","Gift":"উপহার","Daily":"দৈনিক","Weekly":"সাপ্তাহিক","Monthly":"মাসিক","Coins":"কয়েন","Diamonds":"হীরা","Top 3 Players":"শীর্ষ ৩ খেলোয়াড়","Daily Login Rewards":"দৈনিক লগইন পুরস্কার","Recent Results":"সাম্প্রতিক ফলাফল","My Family":"আমার পরিবার","My Wallet":"আমার ওয়ালেট","My Level":"আমার লেভেল","Activity":"কার্যকলাপ"},
ur:{"All":"تمام","Chat":"چیٹ","Gift":"تحفہ","Daily":"روزانہ","Weekly":"ہفتہ وار","Monthly":"ماہانہ","Coins":"سکے","Diamonds":"ہیرے","Top 3 Players":"ٹاپ 3 کھلاڑی","Daily Login Rewards":"روزانہ لاگ اِن انعامات","Recent Results":"حالیہ نتائج","My Family":"میری فیملی","My Wallet":"میرا والیٹ","My Level":"میرا لیول","Activity":"سرگرمی"},
ne:{"All":"सबै","Chat":"च्याट","Gift":"उपहार","Daily":"दैनिक","Weekly":"साप्ताहिक","Monthly":"मासिक","Coins":"सिक्का","Diamonds":"हीरा","Top 3 Players":"शीर्ष ३ खेलाडी","Daily Login Rewards":"दैनिक लगइन पुरस्कार","Recent Results":"हालका नतिजा","My Family":"मेरो परिवार","My Wallet":"मेरो वालेट","My Level":"मेरो स्तर","Activity":"गतिविधि"},
si:{"All":"සියල්ල","Chat":"කතාබස්","Gift":"තෑග්ග","Daily":"දෛනික","Weekly":"සතිපතා","Monthly":"මාසික","Coins":"කාසි","Diamonds":"දියමන්ති","Top 3 Players":"ඉහළම ක්‍රීඩකයින් 3","Daily Login Rewards":"දෛනික පිවිසුම් ත්‍යාග","Recent Results":"මෑත ප්‍රතිඵල","My Family":"මගේ පවුල","My Wallet":"මගේ පසුම්බිය","My Level":"මගේ මට්ටම","Activity":"ක්‍රියාකාරකම්"},
ta:{"All":"அனைத்தும்","Chat":"அரட்டை","Gift":"பரிசு","Daily":"தினசரி","Weekly":"வாராந்திர","Monthly":"மாதாந்திர","Coins":"நாணயங்கள்","Diamonds":"வைரங்கள்","Top 3 Players":"முதல் 3 வீரர்கள்","Daily Login Rewards":"தினசரி உள்நுழைவு வெகுமதிகள்","Recent Results":"சமீபத்திய முடிவுகள்","My Family":"என் குடும்பம்","My Wallet":"என் பணப்பை","My Level":"என் நிலை","Activity":"செயல்பாடு"},
zh:{"All":"全部","Chat":"聊天","Gift":"礼物","Daily":"每日","Weekly":"每周","Monthly":"每月","Coins":"金币","Diamonds":"钻石","Top 3 Players":"前三名玩家","Daily Login Rewards":"每日登录奖励","Recent Results":"最近结果","My Family":"我的家族","My Wallet":"我的钱包","My Level":"我的等级","Activity":"活动"},
id:{"All":"Semua","Chat":"Obrolan","Gift":"Hadiah","Daily":"Harian","Weekly":"Mingguan","Monthly":"Bulanan","Coins":"Koin","Diamonds":"Berlian","Top 3 Players":"3 Pemain Teratas","Daily Login Rewards":"Hadiah Login Harian","Recent Results":"Hasil Terbaru","My Family":"Keluarga Saya","My Wallet":"Dompet Saya","My Level":"Level Saya","Activity":"Aktivitas"},
ku:{"All":"هەموو","Chat":"چات","Gift":"دیاری","Daily":"ڕۆژانە","Weekly":"هەفتانە","Monthly":"مانگانە","Coins":"دراو","Diamonds":"ئەڵماس","Top 3 Players":"سێ یاریزانی سەرەوە","Daily Login Rewards":"خەڵاتی چوونەژوورەوەی ڕۆژانە","Recent Results":"ئەنجامە نوێکان","My Family":"خێزانی من","My Wallet":"جزدانی من","My Level":"ئاستی من","Activity":"چالاکی"},
ja:{"All":"すべて","Chat":"チャット","Gift":"ギフト","Daily":"毎日","Weekly":"毎週","Monthly":"毎月","Coins":"コイン","Diamonds":"ダイヤモンド","Top 3 Players":"トップ3プレイヤー","Daily Login Rewards":"毎日のログイン報酬","Recent Results":"最近の結果","My Family":"マイファミリー","My Wallet":"マイウォレット","My Level":"マイレベル","Activity":"アクティビティ"},
ko:{"All":"전체","Chat":"채팅","Gift":"선물","Daily":"일일","Weekly":"주간","Monthly":"월간","Coins":"코인","Diamonds":"다이아몬드","Top 3 Players":"상위 3명 플레이어","Daily Login Rewards":"일일 로그인 보상","Recent Results":"최근 결과","My Family":"내 패밀리","My Wallet":"내 지갑","My Level":"내 레벨","Activity":"활동"},
th:{"All":"ทั้งหมด","Chat":"แชท","Gift":"ของขวัญ","Daily":"รายวัน","Weekly":"รายสัปดาห์","Monthly":"รายเดือน","Coins":"เหรียญ","Diamonds":"เพชร","Top 3 Players":"ผู้เล่น 3 อันดับแรก","Daily Login Rewards":"รางวัลเข้าสู่ระบบรายวัน","Recent Results":"ผลลัพธ์ล่าสุด","My Family":"ครอบครัวของฉัน","My Wallet":"กระเป๋าของฉัน","My Level":"ระดับของฉัน","Activity":"กิจกรรม"},
vi:{"All":"Tất cả","Chat":"Trò chuyện","Gift":"Quà tặng","Daily":"Hằng ngày","Weekly":"Hằng tuần","Monthly":"Hằng tháng","Coins":"Xu","Diamonds":"Kim cương","Top 3 Players":"Top 3 người chơi","Daily Login Rewards":"Thưởng đăng nhập hằng ngày","Recent Results":"Kết quả gần đây","My Family":"Gia đình của tôi","My Wallet":"Ví của tôi","My Level":"Cấp độ của tôi","Activity":"Hoạt động"},
ms:{"All":"Semua","Chat":"Sembang","Gift":"Hadiah","Daily":"Harian","Weekly":"Mingguan","Monthly":"Bulanan","Coins":"Syiling","Diamonds":"Berlian","Top 3 Players":"3 Pemain Teratas","Daily Login Rewards":"Ganjaran Log Masuk Harian","Recent Results":"Keputusan Terkini","My Family":"Keluarga Saya","My Wallet":"Dompet Saya","My Level":"Tahap Saya","Activity":"Aktiviti"},
fil:{"All":"Lahat","Chat":"Chat","Gift":"Regalo","Daily":"Araw-araw","Weekly":"Lingguhan","Monthly":"Buwanan","Coins":"Barya","Diamonds":"Diyamante","Top 3 Players":"Nangungunang 3 Manlalaro","Daily Login Rewards":"Araw-araw na Login Rewards","Recent Results":"Mga Kamakailang Resulta","My Family":"Aking Pamilya","My Wallet":"Aking Wallet","My Level":"Aking Level","Activity":"Aktibidad"},
tr:{"All":"Tümü","Chat":"Sohbet","Gift":"Hediye","Daily":"Günlük","Weekly":"Haftalık","Monthly":"Aylık","Coins":"Jeton","Diamonds":"Elmas","Top 3 Players":"İlk 3 Oyuncu","Daily Login Rewards":"Günlük Giriş Ödülleri","Recent Results":"Sonuçlar","My Family":"Ailem","My Wallet":"Cüzdanım","My Level":"Seviyem","Activity":"Etkinlik"},
ru:{"All":"Все","Chat":"Чат","Gift":"Подарок","Daily":"Ежедневно","Weekly":"Еженедельно","Monthly":"Ежемесячно","Coins":"Монеты","Diamonds":"Алмазы","Top 3 Players":"Топ-3 игрока","Daily Login Rewards":"Ежедневные награды за вход","Recent Results":"Последние результаты","My Family":"Моя семья","My Wallet":"Мой кошелек","My Level":"Мой уровень","Activity":"Активность"},
fr:{"All":"Tout","Chat":"Discussion","Gift":"Cadeau","Daily":"Quotidien","Weekly":"Hebdomadaire","Monthly":"Mensuel","Coins":"Pièces","Diamonds":"Diamants","Top 3 Players":"Top 3 joueurs","Daily Login Rewards":"Récompenses de connexion quotidiennes","Recent Results":"Résultats récents","My Family":"Ma famille","My Wallet":"Mon portefeuille","My Level":"Mon niveau","Activity":"Activité"},
de:{"All":"Alle","Chat":"Chat","Gift":"Geschenk","Daily":"Täglich","Weekly":"Wöchentlich","Monthly":"Monatlich","Coins":"Münzen","Diamonds":"Diamanten","Top 3 Players":"Top 3 Spieler","Daily Login Rewards":"Tägliche Login-Belohnungen","Recent Results":"Letzte Ergebnisse","My Family":"Meine Familie","My Wallet":"Mein Wallet","My Level":"Mein Level","Activity":"Aktivität"},
es:{"All":"Todo","Chat":"Chat","Gift":"Regalo","Daily":"Diario","Weekly":"Semanal","Monthly":"Mensual","Coins":"Monedas","Diamonds":"Diamantes","Top 3 Players":"Los 3 mejores jugadores","Daily Login Rewards":"Recompensas diarias de inicio de sesión","Recent Results":"Resultados recientes","My Family":"Mi familia","My Wallet":"Mi cartera","My Level":"Mi nivel","Activity":"Actividad"}
};
Object.keys(COMMON_TERMS).forEach(lang=>Object.assign(EXTRA[lang]||(EXTRA[lang]={}),COMMON_TERMS[lang]));


// Room, event and mini-game controls.
const ROOM_EVENT_TERMS={
en:{"Room Music":"Room Music","Upload Song":"Upload Song","Share Link":"Share Link","Room Display Picture":"Room Display Picture","Room Theme":"Room Theme","Lock Room":"Lock Room","Allow YouTube Sharing":"Allow YouTube Sharing","Members":"Members","Admins":"Admins","Joined":"Joined","Kicked":"Kicked","Event Records":"Event Records","Rocket Event Rules":"Rocket Event Rules","Rewards":"Rewards","Lucky Wheel":"Lucky Wheel","Game Result":"Game Result"},
hi:{"Room Music":"रूम म्यूजिक","Upload Song":"गाना अपलोड करें","Share Link":"लिंक शेयर करें","Room Display Picture":"रूम डिस्प्ले फोटो","Room Theme":"रूम थीम","Lock Room":"रूम लॉक करें","Allow YouTube Sharing":"YouTube शेयरिंग की अनुमति दें","Members":"सदस्य","Admins":"एडमिन","Joined":"जुड़े","Kicked":"निकाले गए","Event Records":"इवेंट रिकॉर्ड","Rocket Event Rules":"रॉकेट इवेंट नियम","Rewards":"रिवॉर्ड","Lucky Wheel":"लकी व्हील","Game Result":"गेम का परिणाम"},
ar:{"Room Music":"موسيقى الغرفة","Upload Song":"رفع أغنية","Share Link":"مشاركة الرابط","Room Display Picture":"صورة عرض الغرفة","Room Theme":"سمة الغرفة","Lock Room":"قفل الغرفة","Allow YouTube Sharing":"السماح بمشاركة YouTube","Members":"الأعضاء","Admins":"المشرفون","Joined":"انضم","Kicked":"تم إخراجه","Event Records":"سجلات الفعالية","Rocket Event Rules":"قواعد فعالية الصاروخ","Rewards":"المكافآت","Lucky Wheel":"عجلة الحظ","Game Result":"نتيجة اللعبة"},
bn:{"Room Music":"রুম মিউজিক","Upload Song":"গান আপলোড করুন","Share Link":"লিংক শেয়ার করুন","Room Display Picture":"রুমের ছবি","Room Theme":"রুম থিম","Lock Room":"রুম লক করুন","Allow YouTube Sharing":"YouTube শেয়ার করার অনুমতি দিন","Members":"সদস্য","Admins":"অ্যাডমিন","Joined":"যোগ দিয়েছে","Kicked":"বের করে দেওয়া হয়েছে","Event Records":"ইভেন্ট রেকর্ড","Rocket Event Rules":"রকেট ইভেন্টের নিয়ম","Rewards":"পুরস্কার","Lucky Wheel":"লাকি হুইল","Game Result":"গেমের ফলাফল"},
ur:{"Room Music":"روم میوزک","Upload Song":"گانا اپ لوڈ کریں","Share Link":"لنک شیئر کریں","Room Display Picture":"روم کی تصویر","Room Theme":"روم تھیم","Lock Room":"روم لاک کریں","Allow YouTube Sharing":"YouTube شیئرنگ کی اجازت دیں","Members":"ممبران","Admins":"ایڈمنز","Joined":"شامل ہوئے","Kicked":"نکالے گئے","Event Records":"ایونٹ ریکارڈ","Rocket Event Rules":"راکٹ ایونٹ کے اصول","Rewards":"انعامات","Lucky Wheel":"لکی وہیل","Game Result":"گیم کا نتیجہ"},
ne:{"Room Music":"रूम संगीत","Upload Song":"गीत अपलोड गर्नुहोस्","Share Link":"लिङ्क साझा गर्नुहोस्","Room Display Picture":"रूमको तस्वीर","Room Theme":"रूम थिम","Lock Room":"रूम लक गर्नुहोस्","Allow YouTube Sharing":"YouTube साझेदारी अनुमति दिनुहोस्","Members":"सदस्यहरू","Admins":"एडमिनहरू","Joined":"जोडिए","Kicked":"निकालिएका","Event Records":"इभेन्ट रेकर्ड","Rocket Event Rules":"रकेट इभेन्ट नियम","Rewards":"पुरस्कारहरू","Lucky Wheel":"लक्की ह्वील","Game Result":"खेलको नतिजा"},
si:{"Room Music":"කාමර සංගීතය","Upload Song":"ගීතය උඩුගත කරන්න","Share Link":"සබැඳිය බෙදාගන්න","Room Display Picture":"කාමර පින්තූරය","Room Theme":"කාමර තේමාව","Lock Room":"කාමරය අගුළු දමන්න","Allow YouTube Sharing":"YouTube බෙදාගැනීමට ඉඩ දෙන්න","Members":"සාමාජිකයින්","Admins":"පරිපාලකයින්","Joined":"එක්විය","Kicked":"ඉවත් කළා","Event Records":"සිදුවීම් වාර්තා","Rocket Event Rules":"රොකට් ඉසව් නීති","Rewards":"ත්‍යාග","Lucky Wheel":"වාසනා රෝදය","Game Result":"ක්‍රීඩා ප්‍රතිඵලය"},
ta:{"Room Music":"அறை இசை","Upload Song":"பாடலைப் பதிவேற்று","Share Link":"இணைப்பைப் பகிர்","Room Display Picture":"அறை படம்","Room Theme":"அறை தீம்","Lock Room":"அறையைப் பூட்டு","Allow YouTube Sharing":"YouTube பகிர்வை அனுமதி","Members":"உறுப்பினர்கள்","Admins":"நிர்வாகிகள்","Joined":"இணைந்தனர்","Kicked":"வெளியேற்றப்பட்டனர்","Event Records":"நிகழ்வு பதிவுகள்","Rocket Event Rules":"ராக்கெட் நிகழ்வு விதிகள்","Rewards":"வெகுமதிகள்","Lucky Wheel":"அதிர்ஷ்ட சக்கரம்","Game Result":"விளையாட்டு முடிவு"},
zh:{"Room Music":"房间音乐","Upload Song":"上传歌曲","Share Link":"分享链接","Room Display Picture":"房间头像","Room Theme":"房间主题","Lock Room":"锁定房间","Allow YouTube Sharing":"允许分享 YouTube","Members":"成员","Admins":"管理员","Joined":"已加入","Kicked":"已移出","Event Records":"活动记录","Rocket Event Rules":"火箭活动规则","Rewards":"奖励","Lucky Wheel":"幸运转盘","Game Result":"游戏结果"},
id:{"Room Music":"Musik Ruangan","Upload Song":"Unggah Lagu","Share Link":"Bagikan Tautan","Room Display Picture":"Foto Ruangan","Room Theme":"Tema Ruangan","Lock Room":"Kunci Ruangan","Allow YouTube Sharing":"Izinkan Berbagi YouTube","Members":"Anggota","Admins":"Admin","Joined":"Bergabung","Kicked":"Dikeluarkan","Event Records":"Catatan Acara","Rocket Event Rules":"Aturan Acara Roket","Rewards":"Hadiah","Lucky Wheel":"Roda Keberuntungan","Game Result":"Hasil Permainan"},
ku:{"Room Music":"مۆسیقای ژوور","Upload Song":"گۆرانی باربکە","Share Link":"بەستەر هاوبەش بکە","Room Display Picture":"وێنەی ژوور","Room Theme":"ڕووکاری ژوور","Lock Room":"ژوور قوفڵ بکە","Allow YouTube Sharing":"ڕێگە بە هاوبەشکردنی YouTube بدە","Members":"ئەندامەکان","Admins":"بەڕێوەبەران","Joined":"بەشداربوو","Kicked":"دەربکراو","Event Records":"تۆماری ڕووداو","Rocket Event Rules":"یاساکانی ڕووداوی ڕاکێت","Rewards":"خەڵاتەکان","Lucky Wheel":"سووڕی بەخت","Game Result":"ئەنجامی یاری"},
ja:{"Room Music":"ルームミュージック","Upload Song":"曲をアップロード","Share Link":"リンクを共有","Room Display Picture":"ルーム画像","Room Theme":"ルームテーマ","Lock Room":"ルームをロック","Allow YouTube Sharing":"YouTube共有を許可","Members":"メンバー","Admins":"管理者","Joined":"参加済み","Kicked":"退出させたメンバー","Event Records":"イベント記録","Rocket Event Rules":"ロケットイベントのルール","Rewards":"報酬","Lucky Wheel":"ラッキーホイール","Game Result":"ゲーム結果"},
ko:{"Room Music":"방 음악","Upload Song":"노래 업로드","Share Link":"링크 공유","Room Display Picture":"방 사진","Room Theme":"방 테마","Lock Room":"방 잠그기","Allow YouTube Sharing":"YouTube 공유 허용","Members":"멤버","Admins":"관리자","Joined":"참여함","Kicked":"내보냄","Event Records":"이벤트 기록","Rocket Event Rules":"로켓 이벤트 규칙","Rewards":"보상","Lucky Wheel":"행운의 룰렛","Game Result":"게임 결과"},
th:{"Room Music":"เพลงในห้อง","Upload Song":"อัปโหลดเพลง","Share Link":"แชร์ลิงก์","Room Display Picture":"รูปภาพห้อง","Room Theme":"ธีมห้อง","Lock Room":"ล็อกห้อง","Allow YouTube Sharing":"อนุญาตให้แชร์ YouTube","Members":"สมาชิก","Admins":"ผู้ดูแล","Joined":"เข้าร่วมแล้ว","Kicked":"ถูกนำออก","Event Records":"บันทึกกิจกรรม","Rocket Event Rules":"กติกากิจกรรมจรวด","Rewards":"รางวัล","Lucky Wheel":"วงล้อนำโชค","Game Result":"ผลเกม"},
vi:{"Room Music":"Nhạc phòng","Upload Song":"Tải bài hát lên","Share Link":"Chia sẻ liên kết","Room Display Picture":"Ảnh phòng","Room Theme":"Chủ đề phòng","Lock Room":"Khóa phòng","Allow YouTube Sharing":"Cho phép chia sẻ YouTube","Members":"Thành viên","Admins":"Quản trị viên","Joined":"Đã tham gia","Kicked":"Đã bị mời ra","Event Records":"Lịch sử sự kiện","Rocket Event Rules":"Thể lệ sự kiện tên lửa","Rewards":"Phần thưởng","Lucky Wheel":"Vòng quay may mắn","Game Result":"Kết quả trò chơi"},
ms:{"Room Music":"Muzik Bilik","Upload Song":"Muat Naik Lagu","Share Link":"Kongsi Pautan","Room Display Picture":"Gambar Bilik","Room Theme":"Tema Bilik","Lock Room":"Kunci Bilik","Allow YouTube Sharing":"Benarkan Perkongsian YouTube","Members":"Ahli","Admins":"Admin","Joined":"Menyertai","Kicked":"Dikeluarkan","Event Records":"Rekod Acara","Rocket Event Rules":"Peraturan Acara Roket","Rewards":"Ganjaran","Lucky Wheel":"Roda Bertuah","Game Result":"Keputusan Permainan"},
fil:{"Room Music":"Musika ng Room","Upload Song":"Mag-upload ng Kanta","Share Link":"Ibahagi ang Link","Room Display Picture":"Larawan ng Room","Room Theme":"Tema ng Room","Lock Room":"I-lock ang Room","Allow YouTube Sharing":"Payagan ang YouTube Sharing","Members":"Mga Miyembro","Admins":"Mga Admin","Joined":"Sumali","Kicked":"Inalis","Event Records":"Mga Tala ng Event","Rocket Event Rules":"Mga Panuntunan ng Rocket Event","Rewards":"Mga Gantimpala","Lucky Wheel":"Lucky Wheel","Game Result":"Resulta ng Laro"},
tr:{"Room Music":"Oda Müziği","Upload Song":"Şarkı Yükle","Share Link":"Bağlantıyı Paylaş","Room Display Picture":"Oda Görseli","Room Theme":"Oda Teması","Lock Room":"Odayı Kilitle","Allow YouTube Sharing":"YouTube Paylaşımına İzin Ver","Members":"Üyeler","Admins":"Yöneticiler","Joined":"Katıldı","Kicked":"Çıkarıldı","Event Records":"Etkinlik Kayıtları","Rocket Event Rules":"Roket Etkinliği Kuralları","Rewards":"Ödüller","Lucky Wheel":"Şans Çarkı","Game Result":"Oyun Sonucu"},
ru:{"Room Music":"Музыка комнаты","Upload Song":"Загрузить песню","Share Link":"Поделиться ссылкой","Room Display Picture":"Изображение комнаты","Room Theme":"Тема комнаты","Lock Room":"Заблокировать комнату","Allow YouTube Sharing":"Разрешить обмен YouTube","Members":"Участники","Admins":"Администраторы","Joined":"Присоединились","Kicked":"Исключены","Event Records":"Записи событий","Rocket Event Rules":"Правила ракетного события","Rewards":"Награды","Lucky Wheel":"Колесо удачи","Game Result":"Результат игры"},
fr:{"Room Music":"Musique de la salle","Upload Song":"Importer une chanson","Share Link":"Partager le lien","Room Display Picture":"Image de la salle","Room Theme":"Thème de la salle","Lock Room":"Verrouiller la salle","Allow YouTube Sharing":"Autoriser le partage YouTube","Members":"Membres","Admins":"Administrateurs","Joined":"A rejoint","Kicked":"Expulsé","Event Records":"Historique des événements","Rocket Event Rules":"Règles de l’événement fusée","Rewards":"Récompenses","Lucky Wheel":"Roue de la chance","Game Result":"Résultat du jeu"},
de:{"Room Music":"Raummusik","Upload Song":"Song hochladen","Share Link":"Link teilen","Room Display Picture":"Raumbild","Room Theme":"Raumdesign","Lock Room":"Raum sperren","Allow YouTube Sharing":"YouTube-Teilen erlauben","Members":"Mitglieder","Admins":"Administratoren","Joined":"Beigetreten","Kicked":"Entfernt","Event Records":"Ereignisprotokoll","Rocket Event Rules":"Regeln des Raketen-Events","Rewards":"Belohnungen","Lucky Wheel":"Glücksrad","Game Result":"Spielergebnis"},
es:{"Room Music":"Música de la sala","Upload Song":"Subir canción","Share Link":"Compartir enlace","Room Display Picture":"Imagen de la sala","Room Theme":"Tema de la sala","Lock Room":"Bloquear sala","Allow YouTube Sharing":"Permitir compartir YouTube","Members":"Miembros","Admins":"Administradores","Joined":"Se unió","Kicked":"Expulsado","Event Records":"Registros del evento","Rocket Event Rules":"Reglas del evento cohete","Rewards":"Recompensas","Lucky Wheel":"Ruleta de la suerte","Game Result":"Resultado del juego"}
};
Object.keys(ROOM_EVENT_TERMS).forEach(lang=>Object.assign(EXTRA[lang]||(EXTRA[lang]={}),ROOM_EVENT_TERMS[lang]));


// Login, inbox and profile page labels.
const ACCOUNT_TERMS={
en:{"Read":"Read","Chats":"Chats","Alerts":"Alerts","Notifications":"Notifications","Online Friends":"Online Friends","Back to Profile":"Back to Profile","Save Changes":"Save Changes","Select Country":"Select Country","Select Gender":"Select Gender","Profile Picture":"Profile Picture","My Bag":"My Bag","Store":"Store"},
hi:{"Read":"पढ़ें","Chats":"चैट्स","Alerts":"अलर्ट","Notifications":"नोटिफिकेशन","Online Friends":"ऑनलाइन दोस्त","Back to Profile":"प्रोफाइल पर वापस","Save Changes":"बदलाव सेव करें","Select Country":"देश चुनें","Select Gender":"लिंग चुनें","Profile Picture":"प्रोफाइल फोटो","My Bag":"मेरा बैग","Store":"स्टोर"},
ar:{"Read":"اقرأ","Chats":"المحادثات","Alerts":"التنبيهات","Notifications":"الإشعارات","Online Friends":"الأصدقاء المتصلون","Back to Profile":"العودة إلى الملف الشخصي","Save Changes":"حفظ التغييرات","Select Country":"اختر الدولة","Select Gender":"اختر الجنس","Profile Picture":"صورة الملف الشخصي","My Bag":"حقيبتي","Store":"المتجر"},
bn:{"Read":"পড়ুন","Chats":"চ্যাট","Alerts":"সতর্কতা","Notifications":"বিজ্ঞপ্তি","Online Friends":"অনলাইন বন্ধু","Back to Profile":"প্রোফাইলে ফিরে যান","Save Changes":"পরিবর্তন সংরক্ষণ","Select Country":"দেশ নির্বাচন","Select Gender":"লিঙ্গ নির্বাচন","Profile Picture":"প্রোফাইল ছবি","My Bag":"আমার ব্যাগ","Store":"স্টোর"},
ur:{"Read":"پڑھیں","Chats":"چیٹس","Alerts":"الرٹس","Notifications":"اطلاعات","Online Friends":"آن لائن دوست","Back to Profile":"پروفائل پر واپس","Save Changes":"تبدیلیاں محفوظ کریں","Select Country":"ملک منتخب کریں","Select Gender":"جنس منتخب کریں","Profile Picture":"پروفائل تصویر","My Bag":"میرا بیگ","Store":"اسٹور"},
ne:{"Read":"पढ्नुहोस्","Chats":"च्याटहरू","Alerts":"सूचना","Notifications":"अधिसूचना","Online Friends":"अनलाइन साथीहरू","Back to Profile":"प्रोफाइलमा फर्कनुहोस्","Save Changes":"परिवर्तन सेभ गर्नुहोस्","Select Country":"देश छान्नुहोस्","Select Gender":"लिङ्ग छान्नुहोस्","Profile Picture":"प्रोफाइल तस्बिर","My Bag":"मेरो झोला","Store":"स्टोर"},
si:{"Read":"කියවන්න","Chats":"කතාබස්","Alerts":"ඇඟවීම්","Notifications":"දැනුම්දීම්","Online Friends":"මාර්ගගත මිතුරන්","Back to Profile":"පැතිකඩට ආපසු","Save Changes":"වෙනස්කම් සුරකින්න","Select Country":"රට තෝරන්න","Select Gender":"ස්ත්‍රී පුරුෂ භාවය තෝරන්න","Profile Picture":"පැතිකඩ පින්තූරය","My Bag":"මගේ බෑගය","Store":"වෙළඳසැල"},
ta:{"Read":"படி","Chats":"அரட்டைகள்","Alerts":"எச்சரிக்கைகள்","Notifications":"அறிவிப்புகள்","Online Friends":"இணைய நண்பர்கள்","Back to Profile":"சுயவிவரத்திற்குத் திரும்பு","Save Changes":"மாற்றங்களைச் சேமி","Select Country":"நாட்டைத் தேர்வு செய்","Select Gender":"பாலினத்தைத் தேர்வு செய்","Profile Picture":"சுயவிவரப் படம்","My Bag":"என் பை","Store":"கடை"},
zh:{"Read":"已读","Chats":"聊天","Alerts":"提醒","Notifications":"通知","Online Friends":"在线好友","Back to Profile":"返回个人资料","Save Changes":"保存更改","Select Country":"选择国家","Select Gender":"选择性别","Profile Picture":"头像","My Bag":"我的背包","Store":"商店"},
id:{"Read":"Baca","Chats":"Obrolan","Alerts":"Peringatan","Notifications":"Notifikasi","Online Friends":"Teman Online","Back to Profile":"Kembali ke Profil","Save Changes":"Simpan Perubahan","Select Country":"Pilih Negara","Select Gender":"Pilih Gender","Profile Picture":"Foto Profil","My Bag":"Tas Saya","Store":"Toko"},
ku:{"Read":"بخوێنەوە","Chats":"چاتەکان","Alerts":"ئاگادارکردنەوەکان","Notifications":"ئاگادارییەکان","Online Friends":"هاوڕێ سەرهێڵەکان","Back to Profile":"بگەڕێوە بۆ پرۆفایل","Save Changes":"گۆڕانکارییەکان پاشەکەوت بکە","Select Country":"وڵات هەڵبژێرە","Select Gender":"ڕەگەز هەڵبژێرە","Profile Picture":"وێنەی پرۆفایل","My Bag":"جانتای من","Store":"فرۆشگا"},
ja:{"Read":"既読","Chats":"チャット","Alerts":"アラート","Notifications":"通知","Online Friends":"オンラインの友達","Back to Profile":"プロフィールに戻る","Save Changes":"変更を保存","Select Country":"国を選択","Select Gender":"性別を選択","Profile Picture":"プロフィール写真","My Bag":"マイバッグ","Store":"ストア"},
ko:{"Read":"읽음","Chats":"채팅","Alerts":"알림","Notifications":"공지","Online Friends":"온라인 친구","Back to Profile":"프로필로 돌아가기","Save Changes":"변경 사항 저장","Select Country":"국가 선택","Select Gender":"성별 선택","Profile Picture":"프로필 사진","My Bag":"내 가방","Store":"상점"},
th:{"Read":"อ่านแล้ว","Chats":"แชท","Alerts":"การแจ้งเตือน","Notifications":"การแจ้งข่าว","Online Friends":"เพื่อนออนไลน์","Back to Profile":"กลับไปที่โปรไฟล์","Save Changes":"บันทึกการเปลี่ยนแปลง","Select Country":"เลือกประเทศ","Select Gender":"เลือกเพศ","Profile Picture":"รูปโปรไฟล์","My Bag":"กระเป๋าของฉัน","Store":"ร้านค้า"},
vi:{"Read":"Đã đọc","Chats":"Trò chuyện","Alerts":"Cảnh báo","Notifications":"Thông báo","Online Friends":"Bạn bè trực tuyến","Back to Profile":"Quay lại hồ sơ","Save Changes":"Lưu thay đổi","Select Country":"Chọn quốc gia","Select Gender":"Chọn giới tính","Profile Picture":"Ảnh hồ sơ","My Bag":"Túi của tôi","Store":"Cửa hàng"},
ms:{"Read":"Baca","Chats":"Sembang","Alerts":"Amaran","Notifications":"Pemberitahuan","Online Friends":"Rakan Dalam Talian","Back to Profile":"Kembali ke Profil","Save Changes":"Simpan Perubahan","Select Country":"Pilih Negara","Select Gender":"Pilih Jantina","Profile Picture":"Gambar Profil","My Bag":"Beg Saya","Store":"Kedai"},
fil:{"Read":"Basahin","Chats":"Mga Chat","Alerts":"Mga Alerto","Notifications":"Mga Notification","Online Friends":"Mga Online na Kaibigan","Back to Profile":"Bumalik sa Profile","Save Changes":"I-save ang Mga Pagbabago","Select Country":"Pumili ng Bansa","Select Gender":"Pumili ng Kasarian","Profile Picture":"Larawan sa Profile","My Bag":"Aking Bag","Store":"Tindahan"},
tr:{"Read":"Oku","Chats":"Sohbetler","Alerts":"Uyarılar","Notifications":"Bildirimler","Online Friends":"Çevrimiçi Arkadaşlar","Back to Profile":"Profile Geri Dön","Save Changes":"Değişiklikleri Kaydet","Select Country":"Ülke Seç","Select Gender":"Cinsiyet Seç","Profile Picture":"Profil Fotoğrafı","My Bag":"Çantam","Store":"Mağaza"},
ru:{"Read":"Прочитать","Chats":"Чаты","Alerts":"Оповещения","Notifications":"Уведомления","Online Friends":"Друзья в сети","Back to Profile":"Вернуться в профиль","Save Changes":"Сохранить изменения","Select Country":"Выбрать страну","Select Gender":"Выбрать пол","Profile Picture":"Фото профиля","My Bag":"Моя сумка","Store":"Магазин"},
fr:{"Read":"Lire","Chats":"Discussions","Alerts":"Alertes","Notifications":"Notifications","Online Friends":"Amis en ligne","Back to Profile":"Retour au profil","Save Changes":"Enregistrer les modifications","Select Country":"Choisir le pays","Select Gender":"Choisir le genre","Profile Picture":"Photo de profil","My Bag":"Mon sac","Store":"Boutique"},
de:{"Read":"Lesen","Chats":"Chats","Alerts":"Warnungen","Notifications":"Benachrichtigungen","Online Friends":"Online-Freunde","Back to Profile":"Zurück zum Profil","Save Changes":"Änderungen speichern","Select Country":"Land auswählen","Select Gender":"Geschlecht auswählen","Profile Picture":"Profilbild","My Bag":"Meine Tasche","Store":"Shop"},
es:{"Read":"Leer","Chats":"Chats","Alerts":"Alertas","Notifications":"Notificaciones","Online Friends":"Amigos en línea","Back to Profile":"Volver al perfil","Save Changes":"Guardar cambios","Select Country":"Seleccionar país","Select Gender":"Seleccionar género","Profile Picture":"Foto de perfil","My Bag":"Mi bolsa","Store":"Tienda"}
};
Object.keys(ACCOUNT_TERMS).forEach(lang=>Object.assign(EXTRA[lang]||(EXTRA[lang]={}),ACCOUNT_TERMS[lang]));

const RTL=new Set(["ar","ur","ku"]);
const originals=new WeakMap();
function getLang(){try{return localStorage.getItem("hukaLanguage")||"en"}catch(_){return "en"}}
function makeMap(lang){
 const map=Object.create(null),base=LANGS.en||{},target=LANGS[lang]||base;
 Object.keys(base).forEach(k=>{if(target[k])map[base[k]]=target[k]});
 Object.assign(map,EXTRA[lang]||EXTRA.en||{});
 return map;
}
function translateString(raw,map){
 if(!raw||!raw.trim())return raw;
 const trimmed=raw.trim();
 if(map[trimmed])return raw.replace(trimmed,map[trimmed]);
 const keys=Object.keys(map).filter(k=>k.length>2).sort((a,b)=>b.length-a.length);
 for(const key of keys){
   const at=trimmed.indexOf(key);
   if(at>=0 && (at===0 || /[\\s:：]/.test(trimmed[at-1])) && (at+key.length===trimmed.length || /[\\s:：]/.test(trimmed[at+key.length]))){
     return raw.replace(key,map[key]);
   }
 }
 return raw;
}
function translateNode(node,map){
 if(node.nodeType===Node.TEXT_NODE){
   if(!originals.has(node))originals.set(node,node.nodeValue);
   const original=node.nodeValue;
   const translated=translateString(original,map);
   if(node.nodeValue!==translated)node.nodeValue=translated;
   return;
 }
 if(node.nodeType!==Node.ELEMENT_NODE)return;
 const el=node;
 for(const attr of ["placeholder","title","aria-label","value"]){
   if(!el.hasAttribute(attr))continue;
   let saved=el.getAttribute("data-huka-original-"+attr);
   if(saved===null){saved=el.getAttribute(attr);el.setAttribute("data-huka-original-"+attr,saved)}
   const translated=translateString(saved,map);
   if(el.getAttribute(attr)!==translated)el.setAttribute(attr,translated);
 }
 if(el.hasAttribute("data-huka")){
   const key=el.getAttribute("data-huka");
   const words=LANGS[getLang()]||LANGS.en;
   if(words[key])el.setAttribute("data-huka-translated",words[key]);
 }
 for(const child of el.childNodes)translateNode(child,map);
}
function apply(){
 const lang=getLang(),map=makeMap(lang);
 document.documentElement.lang=lang;
 document.documentElement.dir=RTL.has(lang)?"rtl":"ltr";
 translateNode(document.body,map);
}
window.applyHukaSharedLanguage=apply;
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",apply,{once:true});else apply();
try{
 const observer=new MutationObserver(records=>{
   const map=makeMap(getLang());
   for(const rec of records){
     if(rec.type==="childList")rec.addedNodes.forEach(n=>translateNode(n,map));
     else if(rec.type==="attributes")translateNode(rec.target,map);
   }
 });
 observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["placeholder","title","aria-label","value"]});
}catch(_){}
window.addEventListener("storage",e=>{if(e.key==="hukaLanguage")apply()});
})();
