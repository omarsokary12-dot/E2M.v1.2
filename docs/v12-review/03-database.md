# تقرير قاعدة البيانات — E2M v1.2 (العامل 03)

> النطاق: تحليل نصي محلي فقط لـ `supabase/**` + كتابة تيستات في `tests/v12-db/`.
> **لم يُشغَّل أي SQL على أي قاعدة بيانات** (لا حقيقية ولا محلية)، ولم يُلمس `server/` أو `public/`
> (قراءة فقط لـ `server/db.js` ومسح أسماء RPC في `server/`). لم تُكشف أي أسرار.

## الأعداد الفعلية (الحالة النهائية بعد إعادة تشغيل الـ migrations نصيًا بالترتيب الموثّق)

ترتيب التطبيق المعتمد في التحليل:
`001 ← 002 ← policies/storage.sql ← 003 ← policies/storage-conversations.sql ← 004 ← 005 ← 006 ← 007 ← 008 ← 009 ← 010 ← 011 ← 012 (جديدة)`

| العنصر | العدد |
|---|---|
| جداول حالية | 39 (+3 جداول legacy مؤرشفة من 001) |
| أعمدة (الجداول الحالية) | 255 |
| Foreign Keys | 86 (cascade: 68، set null: 13، restrict: 1، no action مقصود لجداول مرجعية: 4) |
| Check constraints | 68 |
| Policies نهائية | 69 (65 على public + 4 على storage.objects) — select: 38، insert: 9، update: 6، delete: 7، all: 9 |
| Functions | 75 (67 SECURITY DEFINER + 8 invoker) |
| Indexes نهائية | 88 (منها 8 unique) |
| **تيستات آلية جديدة** | **1164 تيست، كلها ناجحة** (`node --test tests/v12-db/*.test.js`) |

توزيع التيستات: `01-tables-columns` ‏345، `02-rls-policies-grants` ‏226، `03-functions` ‏154،
`04-constraints-indexes` ‏330، `05-migration-files` ‏37، `06-db-logic` ‏72.
كلها parameterized حقيقية: تيست لكل جدول/عمود/policy/function/FK/index/check،
+ مصفوفة RLS كاملة لكل جدول، + منطق `can()` في `server/db.js` مقابل `level_rank` في SQL،
+ التحقق أن كل RPC يستدعيها السيرفر (بقراءة الكود) موجودة وقابلة للتنفيذ بـ authenticated.
المحاكي النصي في `tests/v12-db/schema.js` يعيد بناء الحالة النهائية من الملفات نفسها، فأي تغيير مستقبلي يكسر قاعدة يفشل التيست المقابل.

تيستات قديمة ذات صلة أُعيد تشغيلها: `database-review` + `storage-policies` + `db-reset-safety` +
`auth-user-delete-compatibility` = 34 تيست (23 ناجح، 10 skipped أصلًا، وكان 1 فاشل قبل إصلاح 011 أدناه وأصبح ناجحًا).
تيستات `tests/security/db-rls.test.js` تحتاج قاعدة PostgreSQL محلية حقيقية — لم تُشغَّل التزامًا بالمنع، وتظل هي التحقق الحي المطلوب قبل الإطلاق.

## أهم النتائج (مرتبة بالخطورة)

### 1) 🔴 Migration ‏004 كانت تنهار على تثبيت جديد — كل الـ hardening يتراجع
`002` تحذف `public.is_admin()`، لكن `004` كانت تنفّذ
`grant execute on function public.is_admin() to authenticated;` بدون شرط.
على تسلسل 001←002←003←004 يفشل الـ grant، ولأن 004 داخل `begin…commit` يتراجع **كل** الـ hardening
(إلغاء EXECUTE الواسع، تثبيت search_path، view التدقيق) بصمت من منظور «الملف اتشغّل».
**الإصلاح:** جعل الـ grant مشروطًا بـ `to_regprocedure(...)` مثل `shares_workspace_with` في نفس الملف (تعديل وحيد على 004، خطأ واضح).

### 2) 🟠 دوال 006–009 فقدت search_path المُحصَّن
`004` تثبّت `search_path = pg_catalog, public, extensions, pg_temp` على كل SECURITY DEFINER،
لكن `create or replace` في 006–009 يعيد ضبطه إلى `public, pg_temp`، والدوال الجديدة هناك كذلك.
النتيجة: تيست `supabase/tests/security-function-privileges.sql` نفسه كان سيفشل بعد 006.
**الإصلاح:** قسم 1 في 012 يعيد التثبيت على كل الدوال.

### 3) 🟠 صلاحيات تنفيذ/جداول أوسع من اللازم لو غابت 004
`002` تمنح authenticated ‏CRUD على كل الجداول وEXECUTE على كل الدوال (ثم تعتمد على 004 للتقليص).
RLS كان يمنع الصفوف فعليًا، لكن الدفاع بطبقة واحدة.
**الإصلاح:** 012 قسم 2 (allow-list صريحة لـ 50 دالة عميل، وحظر 25 دالة داخلية/trigger عن authenticated،
و`check_invite_code` لـ service_role فقط) وقسم 3 (سحب verbs الكتابة من الجداول التي تُكتب فقط عبر RPC،
وanon بلا أي صلاحية على جداول public). تم التحقق من كتابات السيرفر المباشرة قبل سحب أي verb حتى لا ينكسر مسار حي.

### 4) 🟡 ثغرات سياسات صغيرة
- `account_deletion_requests` كانت policy ‏`for all` للمالك: المستخدم يقدر يعدّل طلبه إلى `completed` بنفسه.
  أصبحت في 012: قراءة/إنشاء `pending`/حذف وهو pending فقط، والإكمال للسيرفر.
- `task_evidence` INSERT لم يكن يربط `workspace_id` بمساحة المهمة (يقدر يختم UUID شركة أخرى على دليل مهمته). رُبط في 012.
- `invitation_codes.code_hash` كان قابلًا للقراءة ممن له `invitation_codes:view` (السيرفر لا يجلبه أصلًا).
  أصبح grant على مستوى الأعمدة بدون `code_hash` في 012.
- `using(true)` موجود فقط لقراءة الجداول المرجعية الثلاثة (`roles/permissions/role_permissions`) — مقبول وموثّق في التيست.

### 5) 🟡 حذف مستخدم Auth كان يتعطل بسبب checklist
`task_checklist_items.created_by/completed_by` FK بـ NO ACTION — نفس فئة مشكلة 011،
وتيست قديم (`AUTH-DELETE-01`) كان يتوقع إصلاحها داخل 011 وفاشلًا قبل عملي.
**الإصلاح:** أُضيفت إلى 011 (تعديل ثانٍ على ملف قديم، خطأ واضح يطابق التيست الموجود)،
و012 قسم 7 يكرر الإزالة بشكل idempotent لمن طبّق 011 القديمة. الـ UUID يبقى كإسناد تاريخي مثل 011.
يبقى `workspaces.owner_id` ‏RESTRICT عمدًا: نقل الملكية قبل حذف المالك.

### 6) 🟡 Indexes ناقصة على FKs
55 index ناقص على أعمدة FK/بحث بلا index قائد (منها `task_evidence.task_id` نفسه، و`tasks.created_by/department_id`،
و`messages.workspace_id/sender_id`، و`audit_logs.actor_id/target_id`).
**الإصلاح:** 012 قسم 8 يضيفها كلها `if not exists` + index للغير مقروء في notifications،
+ guardين uniqueness: طلب حذف واحد pending لكل مستخدم، وقبول قانوني واحد لكل (مستخدم، مستند، إصدار).

### 7) ملاحظات بنيوية (موثّقة، ليست أخطاء بالضرورة)
- **Tenant isolation:** كل جدول بيانات شركة يحمل `workspace_id` (عدا ما يصل عبر أب: `ai_messages`، `message_reads`)
  والسياسات تربط بـ `is_member/has_perm/can_see_task/is_conversation_member/auth.uid()`؛ لا policy لأي دور غير authenticated.
  عدم تطابق workspace بين الصف والأب محمي بـ triggers في assignees/messages/dependencies/department، وبالسياسات في الباقي.
  حساب واحد = شركة واحدة (`workspace_members.user_id` unique) يقلل سطح الخلط بين الشركات.
- **002 تُشغَّل مرة واحدة فقط:** ‏51 policy بدون `drop policy if exists` — إعادة تشغيلها تفشل رغم عنوان «Idempotent where possible».
  لم أعدّلها (تاريخية)؛ التيست يوثّق القيد. باقي الملفات 003–012 idempotent.
- **009 فيها DELETE بيانات top-level** (حذف grants أقسام الموظفين القديمة): مقصود، محصور الشرط، وidempotent — لكنه تغيير بيانات داخل migration، يجب أن يعرفه عمر قبل التطبيق على بيانات حقيقية.
- **لا soft delete:** الحذف نهائي وcascade من workspace يمسح كل بيانات الشركة؛ `audit_logs` وحدها تنجو (`workspace_id` ‏set null + trigger منع تعديل). حذف شركة/مهمة لا رجعة فيه — تأكد أن الواجهة تحذّر.
- **لا FORCE RLS:** مالك الجداول وservice_role يتجاوزان RLS (سلوك Supabase الطبيعي) — مفتاح service_role يجب أن يبقى سيرفر فقط.
- `profiles.email` قابل للقراءة لمن له `team_management:view` في نفس الشركة (RLS على الصف لا العمود) — مقبول غالبًا، لكن اعرفه.
- `legal_acceptances` يقبل أي document/version من المستخدم نفسه (إقرار ذاتي)؛ أضفنا uniqueness فقط.
- `notifications` UPDATE للمستلم يسمح بتعديل محتوى إشعاره هو فقط (لا ضرر على غيره).
- `touch_updated_at` (legacy) بلا search_path لكنها لا تمس أي علاقة — غير قابلة للاستغلال، موثّقة.
- `seed.sql` فارغ عمدًا؛ سكربت الـ reset موسوم DESTRUCTIVE وtransactional وغير مربوط بأي سكربت — لم يُشغَّل.
- ملفات `supabase/tests/*-audit/diagnostic` ‏SELECT-only فعلًا؛ الـ shim موسوم TEST-ONLY.
- Buckets التخزين الثلاثة private بحدود حجم/MIME، ولا توجد policy رفع مباشر لـ authenticated (الرفع عبر السيرفر) — جيد.

## الإصلاحات المنفذة (داخل النطاق فقط)

1. `supabase/migrations/012_v12_hardening.sql` (جديدة، 382 سطرًا): additive + idempotent + transaction واحدة،
   8 أقسام مشروحة أعلاه. **لم تُشغَّل على أي قاعدة.**
2. `supabase/migrations/004_security_hardening.sql`: grant ‏`is_admin` أصبح مشروطًا (إصلاح انهيار التثبيت الجديد).
3. `supabase/migrations/011_auth_user_delete_compatibility.sql`: إضافة FKs الـ checklist إلى إزالة الإسناد التاريخي.
4. `tests/v12-db/` (7 ملفات): محاكي نصي + 1164 تيست.

## ما يحتاجه عمر عند التطبيق

1. **ترتيب التطبيق:** على مشروع قائم طبّق `012` فقط (بعد التأكد أن 001–011 وملفي storage مطبقة).
   على مشروع جديد: 001 ← 002 (مرة واحدة) ← storage.sql ← 003 ← storage-conversations.sql ← 004 ← … ← 012.
2. **Preflight قبل 012** (موجود في رأس الملف): الاستعلامان عن تكرار طلبات الحذف pending والقبولات القانونية؛
   لو فيه تكرار، إنشاء الـ unique index سيفشل ويتراجع كل شيء بأمان — نظّف التكرار يدويًا أولًا.
3. قسم الـ indexes يستخدم `CREATE INDEX` عاديًا (داخل transaction)؛ على جداول كبيرة طبّقه في وقت هادئ
   أو افصله وأضف `CONCURRENTLY` يدويًا.
4. بعد التطبيق شغّل `supabase/tests/manual-readonly-audit.sql` و`security-function-privileges.sql`
   (الأخير على نسخة محلية/تجريبية كما يقول رأسه) وراجع أن لا دالة داخلية قابلة للتنفيذ بـ authenticated.
5. شغّل تيستات RLS الحية `npm run test:db` على قاعدة محلية مخصصة للتيست قبل الإطلاق —
   تحليلي نصي ولا يغني عن إثبات حي أن السياسات تتصرف كما هو مكتوب.
6. لو طبّقت 004 قديمًا وانهارت عندك: طبّق 004 المصححة ثم 012؛ ‏012 وحدها تعيد فرض الصلاحيات وsearch_path حتى لو 004 لم تنجح أصلًا.
