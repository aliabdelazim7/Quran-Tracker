# Quran Tracker — Manifest V3 Browser Extension
# إضافة المتصفح — "رحلتي مع القرآن"

إضافة متصفح رسمية مبنية وفق معيار **Manifest V3** تتيح للمتعلم والمعلم الوصول السريع واللحظي إلى رحلته القرآنية، متابعة الحفظ، التسميع الذكي بالذكاء الاصطناعي، ومقرأة الشيخ بضغطة زر واحدة من شريط أدوات المتصفح.

---

## 1. المتصفحات المدعومة (Supported Browsers)

- **Google Chrome** (v88+)
- **Microsoft Edge** (v88+)
- **Brave Browser**
- **Mozilla Firefox** (v109+)
- **Apple Safari** على macOS (v14+) و iOS/iPadOS (v15+)

---

## 2. دليل التثبيت والتجربة (Installation Guide)

### أولاً: متصفحات Chromium (Chrome, Edge, Brave, Arc)

1. افتح صفحة الإضافات في المتصفح:
   - في Chrome: `chrome://extensions`
   - في Edge: `edge://extensions`
   - في Brave: `brave://extensions`
2. فعّل **وضع المطور (Developer Mode)** من الزر العلوي في أقصى اليمين أو اليسار.
3. اضغط على زر **تحميل إضافة غير مضغوطة (Load unpacked)**.
4. اختر المجلد:
   `c:\Users\Administrator\Desktop\Ali_Unfiltered_Nvidia_Video\Ali_Unfiltered_Nvidia_Video\quran-app\browser-extension`
5. ستظهر إضافة **"رحلتي مع القرآن"** مباشرة في شريط أدوات المتصفح. قم بتثبيتها (Pin) للوصول السريع إليها.

---

### ثانياً: متصفح Mozilla Firefox

1. افتح صفحة التصحيح في فايرفوكس: `about:debugging#/runtime/this-firefox`.
2. اضغط على **Load Temporary Add-on...**
3. اختر ملف `browser-extension/manifest.json`.
4. ستعمل الإضافة بكامل مزاياها.

---

### ثالثاً: تحويل وتغليف الإضافة لمتصفح Apple Safari (macOS & iOS)

تدعم إضافة "رحلتي مع القرآن" التحويل الرسمي إلى إضافة Safari Web Extension باستخدام أداة آبل الرسمية `xcrun safari-web-extension-converter`:

#### 1. متطلبات التحويل:
- جهاز Mac يعمل بنظام macOS Big Sur (11.0) أو أحدث.
- برنامج **Xcode 12+** أو أحدث مثبتاً من Mac App Store.
- تفعيل أداة سطر الأوامر الخاصة بـ Xcode:
  ```bash
  xcode-select --install
  ```

#### 2. أمر التحويل البرمجي:
افتح الطرفية (Terminal) في بيئة macOS ونفّذ الأمر التالي مشيراً إلى مجلد `browser-extension`:

```bash
xcrun safari-web-extension-converter /path/to/quran-app/browser-extension \
  --app-name "Quran Tracker" \
  --bundle-identifier "com.rehlaty.quran.tracker" \
  --swift \
  --macos-only # (أو احذف هذا الخيار لتوليد مشروع يدعم macOS و iOS معاً)
```

#### 3. خيارات أمر التحويل:
- `--app-name`: الاسم الظاهر للتطبيق المرافق في macOS.
- `--bundle-identifier`: المعرف الفريد للتطبيق في حساب آبل للمطورين.
- `--swift`: استخدام لغة Swift لإنشاء التطبيق الحاضن.
- `--rebuild-project`: لإعادة بناء المشروع دون سؤال عند التحديث.

#### 4. تشغيل واختبار الإضافة في Safari:
1. سيقوم الأمر بفتح مشروع Xcode المنشأ تلقائياً (`Quran Tracker.xcodeproj`).
2. اختر الشهادة والتوقيع (Signing & Capabilities) المناسب لحساب المطور الخاص بك.
3. اضغط **Product -> Run (Cmd + R)** لتشغيل التطبيق المرافق.
4. في متصفح Safari، افتح الإعدادات: **Safari -> Settings (Preferences) -> Advanced**.
5. فعّل خيار: **Show Develop menu in menu bar**.
6. من قائمة **Develop** الجديدة، فعّل خيار: **Allow Unsigned Extensions** (لتجربة الإضافة محلياً قبل النشر).
7. افتح **Safari -> Settings -> Extensions** وفّعل إضافة **"Quran Tracker - رحلتي مع القرآن"**.

---

## 3. هيكل ملفات الإضافة (File Structure)

```
browser-extension/
├── manifest.json       # إعدادات Manifest V3 الرسمية والتصاريح
├── popup.html          # واجهة النافذة المنبثقة بالهوية الإسلامية الراقية
├── popup.css           # تنسيقات الواجهة (الأخضر الداكن، الزمردي، والذهب)
├── popup.js            # منطق التنقل السريع، التخزين المحلي، وتدوير الآيات
├── icons/              # الأيقونات المعيارية لكافة كثافات الشاشات
│   ├── icon-16.png     # شريط علامات التبويب والشاشات القياسية
│   ├── icon-32.png     # شريط العناوين وشاشات Retina
│   ├── icon-48.png     # صفحة إدارة الإضافات
│   └── icon-128.png    # متجر كروم الإلكتروني وشاشات العرض الكبيرة
└── README.md           # دليل التشغيل والتحويل إلى Safari
```

---

## 4. الميزات الرئيسية في الإضافة

1. **الوصول السريع إلى المصحف الشريف**: فتح المصحف مباشرة للمتابعة والتدبر.
2. **التسميع الذكي بالذكاء الاصطناعي**: بدء جلسة تسميع وتصحيح صوتي فوري بضغطة زر.
3. **لوحة الإنجاز ومخطط الحفظ**: متابعة الورد اليومي ومستوى التقدم العام.
4. **جدولة المراجعة**: الاطلاع على السور المستحقة للتكرار الذكي.
5. **مقرأة فضيلة الشيخ**: بوابة المعلم لرصد الجلسات وإدارة الطلاب والتكليفات.
6. **آية وتذكير يومي**: تدوير آلي لآيات وأحاديث فضل القرآن الكريم يومياً.
