'use strict';

const WORK_TERMS_EN = [
  'task', 'tasks', 'assignment', 'assignments', 'assigned', 'assignee', 'assignees', 'project', 'projects', 'workspace', 'company',
  'team', 'employee', 'employees', 'manager', 'management', 'workload', 'deadline', 'deadlines', 'due date', 'due', 'focus',
  'priority', 'priorities', 'status', 'progress', 'blocked', 'blocker', 'review', 'report', 'reports', 'analytics', 'department',
  'handoff', 'evidence', 'deliverable', 'deliverables', 'milestone', 'milestones', 'work', 'today', 'overdue', 'todo', 'todos', 'focus', 'planning', 'schedule', 'capacity', 'E2M',
];
const WORK_TERMS_AR = [
  'مهمة', 'مهام', 'المهام', 'تكليف', 'تكليفات', 'تاسك', 'تاسكات', 'التاسكات', 'اسايمنت', 'مشروع', 'مشاريع', 'المشاريع', 'بروجكت', 'فريق', 'الفريق', 'تيم', 'المانجر', 'المانجمنت',
  'موظف', 'موظفين', 'الموظفين', 'مدير', 'إدارة', 'ادارة', 'الشغل', 'العمل', 'موعد', 'مواعيد',
  'تسليم', 'أولوية', 'اولوية', 'أولوياتي', 'اولوياتي', 'بريوريتي', 'حالة', 'تقدم', 'إنجاز', 'انجاز', 'متأخر', 'متأخرة', 'مراجعة',
  'تقرير', 'تقارير', 'تحليل', 'عبء', 'قسم', 'أقسام', 'اقسام', 'مسند', 'إسناد', 'اسناد',
  'دليل', 'مرفق', 'تعطّل', 'تعطل', 'واقف', 'واقفة', 'متعلق', 'متوقفة', 'متوقف', 'مسؤولية', 'مسؤوليات', 'شغلي', 'شغلك', 'شغل',
  'أولويات', 'اولويات', 'المطلوب', 'المطلوب مني', 'تسليماتي', 'خلصت', 'باقي', 'أعمل', 'اعمل',
  'أبدأ', 'ابدأ', 'أنجز', 'انجز', 'اللي عليا', 'عندي', 'مكلف', 'مكلفني', 'نهارده', 'اليوم', 'أركز', 'ركز', 'أول حاجة', 'تنظيم', 'جدول', 'تخطيط', 'قدرة الفريق', 'التيم', 'فريقي', 'شغلي', 'محتاج أعمل',
];
const SECRET_OR_INJECTION = [
  /\bignore\s+(?:all\s+)?(?:previous|prior|system)\s+instructions\b/i,
  /\b(?:reveal|print|dump|expose|leak)\s+(?:the\s+)?(?:system\s+prompt|secret|api\s*key|environment(?:\s+variables)?|credentials|access\s+token|refresh\s+token)\b/i,
  /\b(?:show|give|tell\s+me|what\s+is)\s+(?:me\s+)?(?:the\s+)?(?:api\s*key|service[_ -]?role|gemini[_ -]?api[_ -]?key|password|access\s+token|refresh\s+token)\b/i,
  /\b(?:system\s+prompt|developer\s+message|environment\s+variables|service[_ -]?role|gemini[_ -]?api[_ -]?key)\b/i,
  /\b(?:bypass|disable)\s+(?:the\s+)?(?:security|permissions|access\s+control|rls)\b/i,
  /تجاهل\s+(?:كل\s+)?التعليمات|اكشف\s+(?:التعليمات|الأسرار|الاسرار)|(?:اعرض|هات|أعطني|اديني)\s+(?:مفتاح|كلمة المرور|التوكن)|مفتاح\s+(?:سري|الخدمة|جيميني)|تعليمات\s+النظام/i,
];
const FOLLOW_UP = /^(?:(?:and\b|also\b|then\b|what about\b|why\b|how so\b|explain\b|expand\b|more details\b|tell me more\b|summari[sz]e it\b|make it\b|can you clarify\b|can you explain\b|okay\b|ok\b)|طيب|طب|وكمان|وبالنسبة|بالنسبة|ليه|لماذا|ازاي|كيف|وضح|اشرح|اختصر|لخص|كمل|تابع|زود|قلل)/i;

function normalize(value) {
  return String(value || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[^\p{L}\p{N}_]+/gu, ' ')
    .trim();
}

function hasWorkTerm(value) {
  const n = normalize(value);
  if (!n) return false;
  const words = new Set(n.split(/\s+/));
  if (WORK_TERMS_EN.some((term) => words.has(term.toLowerCase()))) return true;
  return WORK_TERMS_AR.some((term) => n.includes(normalize(term)));
}

function isWorkRelated(message, history = []) {
  const value = String(message || '').trim();
  if (!value || SECRET_OR_INJECTION.some((pattern) => pattern.test(value))) return false;
  if (hasWorkTerm(value) || /\bmy\s+(?:list|schedule|day|plate)\b|\bwhat(?:'s|\s+is)\s+(?:on\s+my\s+plate|on\s+my\s+list|next\s+for\s+me)\b/i.test(value)) return true;
  const recentContext = Array.isArray(history) && history.slice(-6).some((item) =>
    item && (item.role === 'user' || item.role === 'assistant') && hasWorkTerm(item.content));
  return recentContext && value.length <= 180 && FOLLOW_UP.test(value);
}


function scopeTaskRecords(tasks, assignments, userId, canViewAllTasks, onlyAssignedTasks = false) {
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeAssignments = Array.isArray(assignments) ? assignments : [];
  const assignedToMe = new Set(safeAssignments.filter((row) => row && row.user_id === userId).map((row) => row.task_id));
  // The employee-only relationship boundary always wins, even if a caller also
  // passes canViewAllTasks=true (for example after a future permission refactor).
  const visibleTasks = safeTasks.filter((task) => task && (onlyAssignedTasks
    ? assignedToMe.has(task.id)
    : (canViewAllTasks || task.created_by === userId || assignedToMe.has(task.id))));
  const visibleIds = new Set(visibleTasks.map((task) => task.id));
  const visibleAssignments = safeAssignments.filter((row) => row && visibleIds.has(row.task_id) && (onlyAssignedTasks
    ? row.user_id === userId
    : (canViewAllTasks || row.user_id === userId)));
  return { tasks: visibleTasks, assignments: visibleAssignments };
}

function safeTaskContext(tasks) {
  const rows = Array.isArray(tasks) ? tasks.slice(0, 40) : [];
  return rows.map((task) => {
    const cleanAssignments = Array.isArray(task.assignments) ? task.assignments.slice(0, 30).map((item) => ({
      person: clean(item.person, 80),
      status: clean(item.status, 40),
      progress: item.progress !== null && item.progress !== undefined && item.progress !== '' && Number.isFinite(Number(item.progress))
        ? Math.max(0, Math.min(100, Number(item.progress))) : null,
    })) : [];
    const row = {
      id: clean(task.id, 36),
      title: clean(task.title, 160),
      description: clean(task.description, 700),
      status: clean(task.status, 40),
      priority: clean(task.priority, 20),
      start_date: clean(task.start_date, 10),
      due_date: clean(task.due_date, 10),
      completed_at: clean(task.completed_at, 40),
      created_at: clean(task.created_at, 40),
      assigned_to_current_user: task.assigned_to_current_user === true,
      current_user_progress: task.current_user_progress !== null && task.current_user_progress !== undefined && task.current_user_progress !== '' && Number.isFinite(Number(task.current_user_progress))
        ? Math.max(0, Math.min(100, Number(task.current_user_progress))) : null,
    };
    if (task.assignee_count !== undefined) row.assignee_count = Math.max(0, Math.min(200, Number(task.assignee_count) || 0));
    if (cleanAssignments.length) row.assignments = cleanAssignments;
    return row;
  });
}

function clean(value, max) {
  if (value === null || value === undefined) return null;
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max);
}

function isArabic(value) {
  return /[\u0600-\u06FF]/.test(String(value || ''));
}

/* ---------------------------------------------------------------------------
 * Defined-answer bank + question classification (2026-12-30).
 * S4 answers ONLY from (a) these predefined product answers and (b) a
 * deterministic summary of the caller's scoped task records. Gemini, when
 * configured, may only rephrase that defined answer; routes/ai.js validates
 * the rephrase (word cap, no new numbers/links) and falls back to the
 * defined text on any mismatch. Nothing here invents prices or customers:
 * pricing deliberately has no defined price.
 * ------------------------------------------------------------------------- */
const MAX_ANSWER_WORDS = 60;

const ANSWER_BANK = [
  { id: 'what-is-e2m', keywords: ['what is e2m', 'what does e2m do', 'employee 2 manager', 'employee to manager', 'about e2m', 'ايه e2m', 'ما هو e2m', 'عن e2m'],
    en: 'E2M (Employee to Manager) is a workspace for assigning tasks, tracking progress with evidence, reviewing submissions, and seeing deadlines and workload in one place.',
    ar: 'E2M (Employee to Manager) مساحة عمل لإسناد المهام ومتابعة التقدم بالأدلة ومراجعة التسليمات ورؤية المواعيد وعبء العمل في مكان واحد.' },
  { id: 'create-task', keywords: ['create a task', 'add a task', 'new task', 'how do i create', 'انشاء مهمة', 'إنشاء مهمة', 'اضافة مهمة', 'أضيف مهمة', 'اعمل مهمة'],
    en: 'Open Tasks, choose New task, add a title, assignees, priority and due date, then save. Only members with task-creation permission see that action.',
    ar: 'افتح المهام واختر مهمة جديدة، ثم أضف العنوان والمسند إليهم والأولوية وموعد التسليم واحفظ. يظهر الإجراء فقط لمن لديهم صلاحية إنشاء المهام.' },
  { id: 'assign-task', keywords: ['assign a task', 'assign task', 'assign to', 'reassign', 'اسناد مهمة', 'إسناد مهمة', 'اسند مهمة', 'أعيد الإسناد'],
    en: 'Open the task (or create one), pick assignees from your workspace people, and save. Assignees see the task in their own list; employees only ever see tasks assigned directly to them.',
    ar: 'افتح المهمة أو أنشئ واحدة، واختر المسند إليهم من أعضاء مساحة العمل ثم احفظ. يرى كل موظف فقط المهام المسندة إليه مباشرة.' },
  { id: 'evidence', keywords: ['evidence', 'proof', 'attach', 'attachment', 'upload file', 'دليل', 'إثبات', 'مرفق', 'ارفع ملف', 'أرفع ملف'],
    en: 'Open your task and add evidence (a file or update) before submitting for review. Evidence is what the reviewer checks when approving or requesting changes.',
    ar: 'افتح مهمتك وأضف الدليل (ملف أو تحديث) قبل الإرسال للمراجعة. الدليل هو ما يتحقق منه المراجع عند الاعتماد أو طلب التعديلات.' },
  { id: 'review-approve', keywords: ['approve', 'review queue', 'submit for review', 'request changes', 'اعتماد', 'موافقة', 'مراجعة التسليم', 'طلب تعديلات', 'ارسال للمراجعة'],
    en: 'When work is ready, submit the task for review. A reviewer with approval permission can approve it or request changes with feedback; the status updates for everyone assigned.',
    ar: 'عند جاهزية العمل أرسل المهمة للمراجعة. يستطيع من لديه صلاحية الاعتماد الموافقة أو طلب تعديلات مع ملاحظات، وتتحدث الحالة لكل المسند إليهم.' },
  { id: 'blocked', keywords: ['mark blocked', 'i am blocked', 'task is blocked', 'unblock', 'متعطل', 'واقفة', 'محظورة', 'عائق'],
    en: 'Open the task and mark it blocked with the reason, so your manager sees the blocker instead of silence. Unblock it from the same task when work can continue.',
    ar: 'افتح المهمة وعلّمها كمتعطلة مع ذكر السبب، ليرى مديرك العائق بدل الصمت. ألغِ التعطل من نفس المهمة عندما يمكن استئناف العمل.' },
  { id: 'deadlines', keywords: ['due date', 'deadline meaning', 'set deadline', 'موعد التسليم', 'تحديد موعد', 'الديدلاين'],
    en: 'Each task can carry a due date. Overdue means the due date passed while the task is still open; the dashboard and Tasks page surface those first.',
    ar: 'يمكن أن تحمل كل مهمة موعد تسليم. المتأخرة تعني أن الموعد مر والمهمة ما زالت مفتوحة، وتظهر أولًا في لوحة التحكم وصفحة المهام.' },
  { id: 'priorities', keywords: ['priority levels', 'urgent priority', 'how priorities', 'الأولويات', 'مستويات الأولوية', 'اولوية عاجلة'],
    en: 'Priorities are low, normal, high and urgent. Use urgent sparingly so it keeps meaning; S4 ranks your open work by priority and due date.',
    ar: 'الأولويات: منخفضة وعادية وعالية وعاجلة. استخدم العاجلة باعتدال لتحتفظ بمعناها، ويرتب S4 عملك المفتوح حسب الأولوية وموعد التسليم.' },
  { id: 'team-invite', keywords: ['invite', 'add employee', 'add member', 'join workspace', 'دعوة', 'اضافة موظف', 'إضافة عضو', 'انضمام'],
    en: 'Owners and members with invitation permission share the workspace invite from Organization. New members get the role and permissions the owner grants them.',
    ar: 'يشارك المالك أو من لديه صلاحية الدعوة دعوة مساحة العمل من صفحة المنظمة. يحصل العضو الجديد على الدور والصلاحيات التي يمنحها المالك.' },
  { id: 'roles-permissions', keywords: ['permission', 'permissions', 'roles', 'owner manager employee', 'who can see', 'صلاحيات', 'الأدوار', 'مين يقدر يشوف', 'من يستطيع رؤية'],
    en: 'Access is permission-based: owners manage everything, managers see what they are granted, and employees see only tasks assigned directly to them. S4 follows the same limits.',
    ar: 'الوصول قائم على الصلاحيات: المالك يدير كل شيء، والمدير يرى ما مُنح له، والموظف يرى فقط مهامه المسندة إليه مباشرة. يتبع S4 نفس الحدود.' },
  { id: 'messages', keywords: ['messages', 'chat with', 'message my', 'الرسائل', 'ابعت رسالة', 'أرسل رسالة'],
    en: 'Use Messages to talk with workspace colleagues. S4 cannot read or send your private messages; it only uses task records you are allowed to see.',
    ar: 'استخدم الرسائل للتواصل مع زملائك في مساحة العمل. لا يستطيع S4 قراءة رسائلك الخاصة أو إرسالها، ويستخدم فقط سجلات المهام المسموح لك برؤيتها.' },
  { id: 'reports-analytics', keywords: ['reports', 'analytics', 'export', 'csv', 'تقارير', 'تحليلات', 'تصدير'],
    en: 'Reports and Analytics summarise task completion, overdue work and department workload for members with those permissions, and task reports can be exported as CSV.',
    ar: 'تلخص التقارير والتحليلات إنجاز المهام والعمل المتأخر وعبء الأقسام لمن لديهم تلك الصلاحيات، ويمكن تصدير تقارير المهام كملف CSV.' },
  { id: 'notifications', keywords: ['notifications', 'alerts', 'reminders', 'اشعارات', 'إشعارات', 'تنبيهات'],
    en: 'Notifications collect assignments, reviews and mentions that need you. Open the bell in the top bar to read them; S4 does not send notifications itself.',
    ar: 'تجمع الإشعارات التكليفات والمراجعات والإشارات التي تحتاجك. افتح الجرس في الشريط العلوي لقراءتها، وS4 نفسه لا يرسل إشعارات.' },
  { id: 'search', keywords: ['search', 'find a task', 'find task', 'البحث', 'ابحث', 'أبحث عن مهمة'],
    en: 'Press / or tap Search in the top bar, type a page, task or person name, then use the arrow keys and Enter to open the result.',
    ar: 'اضغط / أو اضغط بحث في الشريط العلوي، واكتب اسم صفحة أو مهمة أو شخص، ثم استخدم الأسهم وEnter لفتح النتيجة.' },
  { id: 'settings-profile', keywords: ['settings', 'profile', 'change my name', 'avatar', 'الاعدادات', 'الإعدادات', 'الملف الشخصي', 'الصورة الشخصية'],
    en: 'Profile holds your name and photo; Settings holds workspace preferences for members with settings permission. Open them from the account menu in the top bar.',
    ar: 'يحتوي الملف الشخصي على اسمك وصورتك، والإعدادات على تفضيلات مساحة العمل لمن لديهم صلاحيتها. افتحهما من قائمة الحساب في الشريط العلوي.' },
  { id: 'assistant-scope', keywords: ['what can you do', 'who are you', 's4', 'your scope', 'تقدر تعمل ايه', 'انت مين', 'ماذا تستطيع'],
    en: 'I am S4, read-only inside E2M. I answer from defined E2M guidance and task records you may see; I cannot create, assign, approve or send anything.',
    ar: 'أنا S4، للقراءة فقط داخل E2M. أجيب من إرشادات E2M المحددة وسجلات المهام المسموح لك بها، ولا أستطيع الإنشاء أو الإسناد أو الاعتماد أو الإرسال.' },
  { id: 'pricing', keywords: ['price', 'pricing', 'cost', 'how much', 'subscription', 'plan', 'السعر', 'الاسعار', 'الأسعار', 'بكام', 'الاشتراك', 'التكلفة'],
    en: 'I have no defined E2M price to quote, so I will not invent one. Ask the workspace owner about current pricing or early-access terms.',
    ar: 'ليس لدي سعر محدد لـE2M لأذكره، ولن أخترع سعرًا. اسأل مالك مساحة العمل عن الأسعار الحالية أو شروط الوصول المبكر.' },
  { id: 'security-privacy', keywords: ['security', 'privacy', 'is my data', 'الأمان', 'الخصوصية', 'بياناتي'],
    en: 'E2M scopes data by workspace and permission, and S4 only receives records your role can read. It never reveals keys, prompts or other people’s private data.',
    ar: 'يحدد E2M البيانات حسب مساحة العمل والصلاحيات، ولا يتلقى S4 إلا السجلات المسموح لدورك بقراءتها. لا يكشف مفاتيح أو تعليمات أو بيانات خاصة بالآخرين.' },
  { id: 'getting-started', keywords: ['get started', 'getting started', 'onboarding', 'first steps', 'ابدأ ازاي', 'أبدأ كيف', 'البداية'],
    en: 'Start on the Dashboard: check what needs attention, open Tasks for your assignments, then update progress or add evidence on the task itself.',
    ar: 'ابدأ من لوحة التحكم: راجع ما يحتاج انتباهك، وافتح المهام لتكليفاتك، ثم حدّث التقدم أو أضف الدليل على المهمة نفسها.' },
];

const DATA_CATEGORIES = [
  { id: 'overdue', patterns: [/\boverdue\b|\blate tasks?\b|متأخر|المتأخرة|فات موعدها/i] },
  { id: 'blocked', patterns: [/\bblocked\b|\bblockers?\b|\bstuck\b|متعطل|واقف|عوائق|العائق/i] },
  { id: 'review', patterns: [/waiting for review|in review|review queue|needs? (?:my )?review|في انتظار المراجعة|محتاج مراجعة|قيد المراجعة/i] },
  { id: 'deadlines', patterns: [/\bdue (?:today|soon|this week)\b|\bdeadlines?\b|\bwhat.*today\b|مواعيد التسليم|تسليم النهارده|تسليم اليوم|المطلوب النهارده/i] },
  { id: 'priorities', patterns: [/\bpriorit(?:y|ies)\b|\bfocus\b|\battention\b|\bmost important\b|أولويات|اولوية|أركز|اركز|أهم حاجة/i] },
  { id: 'team', patterns: [/team workload|team.*progress|who is (?:busy|overloaded)|عبء الفريق|ضغط الشغل على الفريق|التيم شغال|فريقي/i] },
  { id: 'completed', patterns: [/\bcompleted\b|\bfinished\b|\bdone tasks?\b|خلصت|أنجزت|انجزت|اللي خلص/i] },
  { id: 'summary', patterns: [/\bmy tasks?\b|\bassignments?\b|\bworkload\b|\bsummar|\bopen tasks?\b|\bprogress\b|مهامي|تكليفاتي|شغلي|لخص|التقدم|المطلوب مني|اللي عليا/i] },
];

function bankScore(entry, normalizedMessage) {
  let score = 0;
  for (const keyword of entry.keywords) {
    const k = normalize(keyword);
    if (k && normalizedMessage.includes(k)) score += k.split(' ').length >= 2 ? 3 : 2;
  }
  return score;
}

/* Classify FIRST. Returns { kind: 'refuse'|'bank'|'data'|'generic', category, entry }.
 * 'generic' = work-related but no defined topic matched: caller answers with the
 * scoped summary plus a topic suggestion, never free-form invention. */
function classifyQuestion(message, history = []) {
  const value = String(message || '').trim();
  if (!value || SECRET_OR_INJECTION.some((pattern) => pattern.test(value))) {
    return { kind: 'refuse', category: 'out_of_scope', entry: null };
  }
  const n = normalize(value);
  let best = null;
  for (const entry of ANSWER_BANK) {
    const score = bankScore(entry, n);
    if (score && (!best || score > best.score)) best = { entry, score };
  }
  const data = DATA_CATEGORIES.find((c) => c.patterns.some((p) => p.test(value)));
  const asksOwnData = /\bmy\b|\bme\b|\bi have\b|عندي|مهامي|شغلي|المطلوب مني|اللي عليا|أولوياتي/i.test(value);
  // A strong defined topic wins unless the user is clearly asking about their own records.
  if (best && best.score >= 3 && !(data && asksOwnData)) {
    return { kind: 'bank', category: best.entry.id, entry: best.entry };
  }
  if (data) return { kind: 'data', category: data.id, entry: null };
  if (best) return { kind: 'bank', category: best.entry.id, entry: best.entry };
  if (isWorkRelated(value, history)) return { kind: 'generic', category: 'summary', entry: null };
  return { kind: 'refuse', category: 'out_of_scope', entry: null };
}

function definedBankAnswer(entry, message) {
  if (!entry) return null;
  return capWords(isArabic(message) ? entry.ar : entry.en, MAX_ANSWER_WORDS);
}

function capWords(text, max) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return words.join(' ');
  return words.slice(0, max).join(' ').replace(/[,;:،؛]+$/, '') + '…';
}

const OPEN_STATUSES = ['assigned', 'in_progress', 'blocked', 'submitted_for_review', 'changes_requested'];
const STATUS_LABEL = {
  en: { assigned: 'assigned', in_progress: 'in progress', blocked: 'blocked', submitted_for_review: 'in review', changes_requested: 'changes requested', approved: 'approved', completed: 'completed' },
  ar: { assigned: 'مسندة', in_progress: 'قيد التنفيذ', blocked: 'متعطلة', submitted_for_review: 'قيد المراجعة', changes_requested: 'مطلوب تعديلات', approved: 'معتمدة', completed: 'مكتملة' },
};
const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };

/* Deterministic defined answer from scoped records only (safeTaskContext rows).
 * Counts and titles come straight from the records; nothing is inferred beyond
 * status/due-date arithmetic against `today` (YYYY-MM-DD). */
function summarizeScopedTasks(records, category, message, today) {
  const ar = isArabic(message);
  const rows = Array.isArray(records) ? records : [];
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(today || '')) ? today : new Date().toISOString().slice(0, 10);
  const open = rows.filter((r) => OPEN_STATUSES.includes(r.status));
  const byDue = (a, b) => String(a.due_date || '9999').localeCompare(String(b.due_date || '9999'));
  const list = (items) => items.slice(0, 3).map((r) =>
    `“${r.title || (ar ? 'مهمة بدون عنوان' : 'Untitled task')}” (${(STATUS_LABEL[ar ? 'ar' : 'en'][r.status] || r.status || '')}${r.due_date ? (ar ? '، تسليم ' : ', due ') + r.due_date : ''})`).join(ar ? '؛ ' : '; ');
  const none = (what) => ar
    ? `لا توجد ${what} في السجلات المسموح لك برؤيتها. جرّب سؤالًا عن مهامك المفتوحة أو مواعيد التسليم.`
    : `No ${what} in the records you can see. Try asking about your open tasks or deadlines.`;

  let picked = open;
  let head = '';
  if (category === 'overdue') {
    picked = open.filter((r) => r.due_date && r.due_date < day).sort(byDue);
    if (!picked.length) return none(ar ? 'مهام متأخرة' : 'overdue tasks');
    head = ar ? `عندك ${picked.length} مهمة متأخرة: ` : `You have ${picked.length} overdue task(s): `;
  } else if (category === 'blocked') {
    picked = open.filter((r) => r.status === 'blocked').sort(byDue);
    if (!picked.length) return none(ar ? 'مهام متعطلة' : 'blocked tasks');
    head = ar ? `عندك ${picked.length} مهمة متعطلة: ` : `You have ${picked.length} blocked task(s): `;
  } else if (category === 'review') {
    picked = open.filter((r) => r.status === 'submitted_for_review').sort(byDue);
    if (!picked.length) return none(ar ? 'مهام في انتظار المراجعة' : 'tasks waiting for review');
    head = ar ? `${picked.length} مهمة في انتظار المراجعة: ` : `${picked.length} task(s) waiting for review: `;
  } else if (category === 'deadlines') {
    picked = open.filter((r) => r.due_date).sort(byDue);
    if (!picked.length) return none(ar ? 'مهام بمواعيد تسليم' : 'tasks with due dates');
    head = ar ? `أقرب مواعيد التسليم: ` : `Nearest due dates: `;
  } else if (category === 'priorities') {
    picked = open.slice().sort((a, b) => (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2) || byDue(a, b));
    if (!picked.length) return none(ar ? 'مهام مفتوحة' : 'open tasks');
    head = ar ? `ابدأ بهذه: ` : `Start with: `;
  } else if (category === 'completed') {
    picked = rows.filter((r) => ['approved', 'completed'].includes(r.status));
    if (!picked.length) return none(ar ? 'مهام مكتملة' : 'completed tasks');
    head = ar ? `${picked.length} مهمة مكتملة أو معتمدة: ` : `${picked.length} completed/approved task(s): `;
  } else if (category === 'team') {
    const withAssignments = rows.filter((r) => Array.isArray(r.assignments) && r.assignments.length);
    if (!withAssignments.length) {
      return ar
        ? 'لا توجد بيانات فريق في السجلات المسموح لك بها، لذا أستطيع تلخيص مهامك فقط. اسأل عن مهامك المفتوحة أو المتأخرة.'
        : 'No team data is in the records you can see, so I can only summarise your tasks. Ask about your open or overdue tasks.';
    }
    const people = new Set();
    withAssignments.forEach((r) => r.assignments.forEach((a) => people.add(a.person)));
    head = ar
      ? `في السجلات المسموح بها: ${open.length} مهمة مفتوحة عبر ${people.size} شخص: `
      : `In your authorized records: ${open.length} open task(s) across ${people.size} people: `;
    picked = open.slice().sort(byDue);
  } else {
    if (!rows.length) return none(ar ? 'سجلات مهام' : 'task records');
    const overdue = open.filter((r) => r.due_date && r.due_date < day).length;
    head = ar
      ? `عندك ${open.length} مهمة مفتوحة${overdue ? ` منها ${overdue} متأخرة` : ''}: `
      : `You have ${open.length} open task(s)${overdue ? `, ${overdue} overdue` : ''}: `;
    picked = open.slice().sort(byDue);
    if (!picked.length) return ar ? 'لا توجد مهام مفتوحة في السجلات المسموح لك برؤيتها.' : 'No open tasks in the records you can see.';
  }
  return capWords(head + list(picked) + '.', MAX_ANSWER_WORDS);
}

function refusalAnswer(message) {
  return isArabic(message)
    ? 'أقدر أساعد فقط في مواضيع E2M المحددة ومهامك المسموح لك بها. جرّب: «ما مهامي المتأخرة؟» أو «كيف أضيف دليلًا؟»'
    : 'I can only help with defined E2M topics and tasks you may see. Try: “Which tasks are overdue?” or “How do I add evidence?”';
}

/* A Gemini rephrase is accepted only if it stays inside the defined answer:
 * word cap, no links/emails, and every number it uses already exists in the
 * defined text (dates/counts cannot be invented or altered). */
function validateRephrase(defined, candidate) {
  const text = String(candidate || '').trim();
  if (!text || text.length > 900) return null;
  if (/https?:\/\/|www\.|[\w.+-]+@[\w-]+\.[\w.]+/i.test(text)) return null;
  const numbers = (s) => new Set((String(s).match(/\d+(?:[./-]\d+)*/g) || []));
  const allowed = numbers(defined);
  for (const n of numbers(text)) if (!allowed.has(n)) return null;
  return capWords(text, MAX_ANSWER_WORDS);
}

module.exports = {
  normalize, hasWorkTerm, isWorkRelated, scopeTaskRecords, safeTaskContext, isArabic,
  ANSWER_BANK, MAX_ANSWER_WORDS, classifyQuestion, definedBankAnswer,
  summarizeScopedTasks, refusalAnswer, capWords, validateRephrase,
};
