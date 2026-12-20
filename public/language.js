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

const RTL=new Set(["ar","ur"]);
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
