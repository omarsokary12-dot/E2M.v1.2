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

module.exports = { normalize, hasWorkTerm, isWorkRelated, scopeTaskRecords, safeTaskContext, isArabic };
