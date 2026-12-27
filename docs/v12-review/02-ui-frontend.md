# E2M v1.2 — تقرير UI/UX وFrontend/Design (عامل 02)

- النطاق: محلي فقط، `public/**` + `tests/v12-ui/` + `tests/v12-frontend/` داخل
  `~/workspace/e2m-v12/E2M-Lumina-Auth-Fix`. لم يُلمس `server/` ولا `supabase/`،
  ولا موقع حي ولا بيانات حقيقية ولا نشر.
- الصفحات: 27 صفحة HTML (8 عامة/قانونية، 7 auth/onboarding/admin، 12 app-shell تُرسم بالـJS).

## الأعداد الفعلية المنفذة (node --test، TAP)

| المجموعة | الهدف | قبل الإصلاح | بعد الإصلاح |
|---|---|---|---|
| UI/UX `tests/v12-ui/ui-ux-500.test.js` | 500 | 934 تيست، 849 ناجح / 85 فاشل | **947 / 947 ناجح** |
| Frontend/Design `tests/v12-frontend/frontend-design-1000.test.js` | 1000 | 1843 تيست، 1757 ناجح / 86 فاشل | **1843 / 1843 ناجح** |

ملحوظة صدق في العدّ: عدّاد Node يشمل الـsuites (28 في UI و~47 في frontend)؛
حتى بعد طرحها يبقى عدد حالات الاختبار الفعلية ~919 و~1796، فوق الهدفين.
عدد UI ارتفع 934→947 لأن الإصلاح أضاف 13 رابطًا حقيقيًا جديدًا (12 رابط تسجيل
دخول في noscript + skip-link في admin) فدخلت في التيستات الـparameterized.

أوامر التشغيل:
```
node --test "tests/v12-ui/*.test.js"
node --test "tests/v12-frontend/*.test.js"
```

### ما تغطيه التيستات فعليًا
- **UI/UX**: لكل صفحة (title/lang/dir/viewport بدون منع zoom، h1 واحد، ترتيب
  headings، main landmark، skip-link لهدف موجود، لا lorem/TODO/coming-soon
  ظاهر، لا روابط غامضة "click here"، brand/home، ترتيب tokens قبل Lumina،
  طبقة responsive، عقد nav/footer حسب فئة الصفحة — فوتر الصفحات العامة متطابق
  الرابط-برابط، theme-color، نصوص CTA، لا tabindex موجب) + **كل رابط** على
  حدة (175+13: الهدف والـfragment موجودان فعلًا، اسم ميسّر، rel=noopener)
  + كل زر (type صريح + اسم ميسّر + قيم aria-pressed/expanded) + كل حقل
  (label بـfor أو wrapping أو aria، autocomplete صحيح email/password/name/
  organization، radio/checkbox لها value، file له accept) + كل فورم
  (id + زر submit + legend/group للمجموعات) + كل صورة (alt + أبعاد) + كل SVG.
- **Frontend**: doctype/charset قبل title/إغلاق html-head-body مرة واحدة،
  description وOG core وrobots حسب فئة الصفحة (عام index,follow / خاص noindex)،
  بطاقة اجتماعية كاملة للصفحات العامة، favicon، لا mixed-content ولا
  protocol-relative ولا inline handlers ولا javascript: URLs، لا IDs مكررة،
  مراجع aria تحلّ فعليًا، ميزانيات حجم (HTML ≤25KB، CSS الصفحة ≤280KB)،
  **كل stylesheet وكل script على حدة** (الملف المحلي موجود + defer/async/module)
  + كل صورة (موجودة + أبعاد + ≤200KB) + كل ملف CSS (أقواس متوازنة، لا var()
  مكسورة، لا @import، أصول url() موجودة) + كل CSS custom property معرفة
  (~150 token: قيمة سليمة) وكل var() مستخدمة (معرّفة أو لها fallback أو تُضبط
  من JS) + **contrast ratios محسوبة برمجيًا** من توكنز Lumina فاتح/داكن
  (17 زوجًا × وضعين + زر accent + hover) بمعيار WCAG AA + أساسيات
  responsive/reduced-motion/focus-visible/touch-target ≥44px.

## أهم المشاكل التي وُجدت (قبل) والإصلاحات (بعد)

1. **12 صفحة app-shell بلا h1/main/meta في الـHTML الثابت** وبلا أي fallback:
   بدون JS كانت صفحة skeleton صامتة. أُضيف `<noscript><main><h1>…</h1>` +
   شرح + رابط تسجيل دخول لكل صفحة، وmeta description + OG core + theme-color.
2. **theme-color قديم/مفقود**: 15 صفحة بلون ما قبل Lumina `#2B2D5D` و12 بلا
   theme-color أصلًا → توحيد الكل على كحلي Lumina `#17243A`.
3. **description/OG ناقصة** في 13–14 صفحة (app-shell + admin + welcome) →
   أُضيفت بنصوص وصفية صادقة بلا ادعاءات مخترعة.
4. **`login.html` و`signup.html` بلا `</html>`** → أُغلقتا.
5. **admin بلا skip-link**، وmain بلا id، ولوجو بلا أبعاد (CLS) → أُصلحت.
6. **تباين دون WCAG AA في Lumina الفاتح** (محسوب، لا تقديري):
   - `--color-muted` على الخلفية الكريمية: 4.33 → `#57636F` = **5.26:1**
   - `--color-subtle`: 3.07 → `#5F6B77` = **4.67:1** (على bg) / 5.14 (surface)
   - `--color-accent-hover` (روابط): 3.48 → `#9B4F47` = **5.50:1**
   - hover زر accent: حبر كحلي على `#C76B60` = 4.22 → `#E49388` = **6.54:1**
   الهوية البصرية Lumina (كحلي/كريمي/مرجاني) محفوظة؛ التغيير درجات أغمق/أفتح
   من نفس العائلة فقط.
7. **اللوجو 1,123,932 بايت (1254×1254) يُعرض بـ40–42px** في كل صفحة →
   صُغّر إلى 256×256 = **54,230 بايت** (توفير ~95%، حاد على الشاشات عالية
   الدقة عند حجم العرض الحالي).
8. Checkbox الموافقة في signup/onboarding بلا `value` صريحة → `value="accepted"`.

تعديلان على التيستات نفسها (موثقان، ليسا إخفاء فشل): عقد navigation لصفحات
auth يقبل `<aside aria-label="About E2M">` كمنطقة brand بدل `<header>` (سليم
دلاليًا)، وزوج تباين زر primary صار `--color-on-navy` على `--color-primary`
(الاستخدام الفعلي: أبيض/كحلي فاتحًا وكحلي/مرجاني داكنًا) بدل `--e2m-navy`.

فحص عدم كسر: `visual-navigation-darkmode` + `navigation-loading` (موجودة
سابقًا) — 12/12 ناجحة بعد التعديلات.

## المتبقي / ديون موثقة (لم تُصلح عمدًا)
- **وزن CSS**: كل صفحة تحمّل 9–13 ملف CSS مجموعها ~188KB (index) إلى ~226KB
  (signup) غير مضغوطة، و`premium.css` وحده ~105KB وفيه 74 `!important`
  وLumina فيه 108. التجميع/التقليص (bundling + purge) خطوة لاحقة تحتاج
  اختبارًا بصريًا حيًا، فلم تُخاطر بها هنا؛ الميزانية الحالية في التيست
  (≤280KB/صفحة) توثق السقف لا الهدف المثالي.
- التيستات ثابتة (static parsing) لا متصفح حي: لا تقيس التباين الفعلي بعد
  تراكب الطبقات/الصور، ولا ترتيب Tab الحقيقي، ولا أداء runtime. يُنصح
  بجولة متصفح/axe عند توفر بيئة تشغيل آمنة.
- OG image ما زالت 123KB (1200×630 سليمة) — مقبولة لصورة مشاركة.
- بعض توكنز CSS معرّفة وغير مستخدمة في CSS (~15 مثل `--chart-*` قد تُستخدم
  من JS) — لم تُحذف حتى لا ينكسر مستهلك غير ظاهر في التحليل الثابت.

## الملفات
- التيستات: `tests/v12-ui/ui-ux-500.test.js`،
  `tests/v12-frontend/frontend-design-1000.test.js`
- المعدّل في `public/`: كل الصفحات الـ27 (theme-color على الأقل)،
  `styles/lumina-theme.css` (4 قيم تباين)، `assets/e2m-logo.png` (تصغير).
