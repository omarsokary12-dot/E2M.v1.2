#!/usr/bin/env python3
"""
E2M market simulation: 500 hypothetical companies, 3 rounds (current web offer
vs. assumed web fixes). Deterministic (seeded). Analysis only; no real companies.

Grounding (audited 2026-12-27 from the local project):
- public/index.html: English-only landing, hero "Know who owns every task...",
  CTA "Create a company workspace" -> 4-step signup + email confirmation.
  Features shown: task ownership, evidence, review/approve, team messages,
  reports (completion/overdue/workload), role permissions, S4 AI assistant.
  NO pricing, NO trial/early-access wording, NO testimonials/logos/numbers,
  NO FAQ, NO comparison vs WhatsApp/Excel/ClickUp, NO demo/contact path,
  footer: "Legal entity details are confirmed before public launch."
- public/security.html: template placeholders ("[security contact email]",
  "[Encryption details to be confirmed...]"), "Template, not legal advice",
  honestly states no third-party security certification.
- README/benchmark: no goals/projects table yet, no integrations claimed,
  Arabic i18n foundation exists in-app (partial), landing has no AR toggle.
No price, customer, or feature is invented here. Round 2/3 assume web fixes
(including "a published price in a market-tolerable range", amount TBD by
Omar) purely to estimate directional impact.
"""
import csv, json, math, random
from collections import Counter, defaultdict
from pathlib import Path

SEED = 20261227
N = 500
OUT = Path(__file__).resolve().parent
rng = random.Random(SEED)

# ---------------------------------------------------------------- generation
COUNTRIES = [  # (name, weight, budget_mult, arabic_pref_mean)
    ("مصر", 30, 0.45, 0.92), ("السعودية", 30, 1.25, 0.85),
    ("الإمارات", 15, 1.35, 0.55), ("الخليج (الكويت/قطر/عُمان/البحرين)", 15, 1.15, 0.80),
    ("أخرى (الأردن/المغرب/غيرها)", 10, 0.60, 0.85),
]
SECTORS = [  # (name, weight, product_fit 0..1) fit = how well task-accountability fits daily ops
    ("وكالات تسويق وإبداع", 13, 0.90), ("تجارة إلكترونية وتجزئة", 13, 0.80),
    ("خدمات مهنية واستشارات", 11, 0.82), ("عقارات وإدارة أملاك", 9, 0.78),
    ("مقاولات وإنشاءات", 9, 0.72), ("تقنية وبرمجيات", 9, 0.55),
    ("تعليم وتدريب", 7, 0.68), ("عيادات ورعاية صحية", 6, 0.60),
    ("ضيافة ومطاعم", 6, 0.62), ("لوجستيات وتوزيع", 6, 0.75),
    ("تصنيع", 5, 0.58), ("خدمات مالية وتأمين", 6, 0.55),
]
SIZE_BANDS = [  # (label, weight, lo, hi)
    ("1-4", 10, 1, 4), ("5-10", 24, 5, 10), ("11-25", 28, 11, 25),
    ("26-50", 19, 26, 50), ("51-100", 11, 51, 100),
    ("101-250", 6, 101, 250), ("251+", 2, 251, 900),
]
PAINS = [  # (name, weight, match 0..1 with what E2M actually shows on the landing)
    ("المهام تضيع في محادثات واتساب", 22, 1.00),
    ("لا مالك واضح لكل مهمة", 16, 1.00),
    ("مطاردة يدوية للتحديثات من الفريق", 18, 0.95),
    ("لا دليل/إثبات على إنجاز العمل", 12, 1.00),
    ("تقارير ضعيفة عن الإنجاز والتأخير", 11, 0.85),
    ("مواعيد نهائية تفوت دون تنبيه", 9, 0.75),
    ("عبء عمل غير متوازن بين الموظفين", 6, 0.70),
    ("صلاحيات وخصوصية بيانات العملاء", 6, 0.80),
]

def pick(weighted):
    total = sum(w for _, w, *_ in weighted)
    r = rng.uniform(0, total)
    for item in weighted:
        r -= item[1]
        if r <= 0:
            return item
    return weighted[-1]

def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))

companies = []
for i in range(1, N + 1):
    country, _, budget_mult, ar_mean = pick(COUNTRIES)
    sector, _, sector_fit = pick(SECTORS)
    band, _, lo, hi = pick(SIZE_BANDS)
    employees = int(round(math.exp(rng.uniform(math.log(lo), math.log(hi)))))
    # decision maker, correlated with size
    if employees <= 10:
        role = rng.choices(["مالك/مؤسس", "مدير عام"], [75, 25])[0]
        authority = 1.0
    elif employees <= 50:
        role = rng.choices(["مالك/مؤسس", "مدير عام", "مدير عمليات", "مدير إدارة"],
                           [35, 25, 25, 15])[0]
        authority = {"مالك/مؤسس": 1.0, "مدير عام": 0.9, "مدير عمليات": 0.75,
                     "مدير إدارة": 0.55}[role]
    else:
        role = rng.choices(["مدير عام", "مدير عمليات", "موارد بشرية", "تقنية معلومات", "مدير إدارة"],
                           [20, 30, 20, 15, 15])[0]
        authority = {"مدير عام": 0.9, "مدير عمليات": 0.7, "موارد بشرية": 0.55,
                     "تقنية معلومات": 0.5, "مدير إدارة": 0.45}[role]
    # monthly software budget (USD, indicative only), lognormal around size*country
    budget = round(math.exp(rng.gauss(math.log(4 + employees * 1.6), 0.65)) * budget_mult)
    # current tools, correlated with size/sector
    tech = sector == "تقنية وبرمجيات"
    if employees >= 101:
        tools = rng.choices(["ERP/HRMS قائم", "ClickUp/Asana/monday", "واتساب + إكسل", "Trello/أدوات خفيفة"],
                            [38, 30, 20, 12])[0]
    elif tech:
        tools = rng.choices(["ClickUp/Asana/monday", "Trello/أدوات خفيفة", "واتساب + إكسل", "واتساب فقط"],
                            [48, 22, 20, 10])[0]
    elif employees <= 10:
        tools = rng.choices(["واتساب فقط", "واتساب + إكسل", "إكسل/Google Sheets", "Trello/أدوات خفيفة", "ClickUp/Asana/monday", "ورقي/بدون أداة"],
                            [34, 30, 14, 10, 6, 6])[0]
    else:
        tools = rng.choices(["واتساب + إكسل", "واتساب فقط", "إكسل/Google Sheets", "ClickUp/Asana/monday", "Trello/أدوات خفيفة", "ERP/HRMS قائم"],
                            [34, 18, 14, 16, 10, 8])[0]
    pain, _, pain_match = pick(PAINS)
    price_sens = rng.choices([1, 2, 3, 4, 5], [8, 18, 34, 26, 14])[0]      # 5 = very sensitive
    trust_new = rng.choices([1, 2, 3, 4, 5], [16, 26, 32, 18, 8])[0]       # 5 = trusts new products
    arabic_pref = clamp(rng.gauss(ar_mean, 0.18))
    integration_need = clamp(rng.gauss(0.25 + employees / 400 + (0.25 if tools.startswith(("ClickUp", "ERP")) else 0), 0.2))
    companies.append(dict(
        id=i, country=country, sector=sector, sector_fit=sector_fit,
        size_band=band, employees=employees, role=role, authority=authority,
        budget_usd_month=budget, tools=tools, pain=pain, pain_match=pain_match,
        price_sensitivity=price_sens, trust_new_products=trust_new,
        arabic_preference=round(arabic_pref, 2),
        integration_need=round(integration_need, 2),
        pain_severity=round(clamp(rng.gauss(0.62, 0.22)), 2),
        timing=rng.choices(["يبحث الآن", "منفتح", "ليس الآن"], [26, 42, 32])[0],
        noise=round(rng.gauss(0, 6), 2),  # idiosyncratic, same across rounds
    ))

# ------------------------------------------------------------------- scoring
# Product/company fit (0..55): independent of the website.
def size_fit(emp):
    if emp < 5: return 0.30          # too small to feel the pain / pay
    if emp <= 10: return 0.62
    if emp <= 50: return 1.00        # sweet spot
    if emp <= 100: return 0.88
    if emp <= 250: return 0.62
    return 0.40                      # procurement, integrations, compliance
TOOL_GAP = {"واتساب فقط": 1.0, "واتساب + إكسل": 0.95, "إكسل/Google Sheets": 0.85,
            "ورقي/بدون أداة": 0.80, "Trello/أدوات خفيفة": 0.55,
            "ClickUp/Asana/monday": 0.28, "ERP/HRMS قائم": 0.22}

def fit_score(c):
    return 55 * (0.30 * size_fit(c["employees"]) + 0.25 * c["pain_match"] * (0.45 + 0.55 * c["pain_severity"])
                 + 0.20 * TOOL_GAP[c["tools"]] + 0.15 * c["sector_fit"]
                 + 0.10 * c["authority"])

# Web-offer quality per round (0..1 per dimension), from the audit above.
# R1 = current site. R2 = quick web fixes (AR landing, published pricing*,
# early-access/pilot CTA, honest pilot social proof, legal entity + clean
# security page, FAQ, WhatsApp/Excel comparison, real screenshots, demo/contact).
# R3 = R2 + sector pages/cases, migration/import guide, onboarding offer,
# integrations page (requires product work), fuller Arabic, support/SLA info.
# *price amount is NOT invented; R2 only assumes a published price in a
#  market-tolerable range. High price sensitivity still penalizes.
OFFER = {
    1: dict(clarity=.62, cta=.45, social_proof=.05, pricing=0.0, trial=.15,
            language=.25, trust=.30, differentiation=.35, onboarding=.20, support=.15),
    2: dict(clarity=.75, cta=.70, social_proof=.35, pricing=.75, trial=.70,
            language=.80, trust=.55, differentiation=.60, onboarding=.40, support=.50),
    3: dict(clarity=.85, cta=.80, social_proof=.55, pricing=.80, trial=.80,
            language=.90, trust=.70, differentiation=.75, onboarding=.65, support=.70),
}
# Penalty labels: (objection, web problem) per dimension
DIM_LABELS = {
    "clarity": ("القيمة غير واضحة من أول شاشة", "الهيرو إنجليزي عام بلا نتيجة ملموسة أو مثال قطاعي"),
    "cta": ("الالتزام فوري: إنشاء حساب شركة كامل قبل أي تجربة", "CTA واحد مباشر للتسجيل (4 خطوات + تأكيد إيميل) بلا بديل أخف"),
    "social_proof": ("لا دليل أن شركات حقيقية تستخدمه", "غياب كامل: لا شهادات/شعارات/أرقام/حالات"),
    "pricing": ("السعر غير معلن — لا أعرف إن كان يناسب ميزانيتي", "لا قسم أسعار ولا نطاق سعر في الموقع"),
    "trial": ("لا تجربة/early access معلنة قبل الالتزام", "لا ذكر لتجربة مجانية أو pilot أو early access"),
    "language": ("الصفحة بالإنجليزية وفريقي يعمل بالعربية", "اللاندنج إنجليزي فقط، بلا زر عربي ظاهر"),
    "trust": ("ثقة/أمان غير مكتملين لمنتج جديد", "صفحة أمان بقوالب وplaceholders + كيان قانوني غير معلن + لا شهادة أمان"),
    "differentiation": ("لماذا أترك أداتي الحالية؟", "لا مقارنة بواتساب/إكسل/ClickUp ولا شرح فرق"),
    "onboarding": ("نقل الفريق والبيانات يبدو عبئًا عليّ", "لا شرح إعداد/استيراد/مرافقة إطلاق"),
    "support": ("لا أعرف من سيساعدني عند المشكلة", "لا قناة تواصل/دعم/حجز عرض ظاهرة"),
    "integrations": ("أحتاج تكاملات مع أدواتي الحالية", "لا صفحة تكاملات (ولا تكاملات معلنة في المنتج)"),
    "fit": ("المنتج لا يناسب حجمنا/وضعنا الحالي", "— (ملاءمة منتج، ليست مشكلة ويب)"),
}

def penalties(c, rnd):
    """Points deducted (of 45 web points) per dimension, weighted by company traits."""
    o = OFFER[rnd]
    big = clamp((c["employees"] - 50) / 200)          # 0 small .. 1 large
    switcher = 1 - TOOL_GAP[c["tools"]]               # already has a real tool
    w = {
        "clarity": 4,
        "cta": 3,
        "social_proof": 2 + 4 * (1 - (c["trust_new_products"] - 1) / 4),
        "pricing": 1.5 + 4.5 * (c["price_sensitivity"] - 1) / 4,
        "trial": 2 + 2 * (1 - (c["trust_new_products"] - 1) / 4),
        "language": 6 * c["arabic_preference"],
        "trust": 2 + 4 * big + 2 * (1 - (c["trust_new_products"] - 1) / 4),
        "differentiation": 1.5 + 4.5 * switcher,
        "onboarding": 1.5 + 3 * clamp(c["employees"] / 100),
        "support": 1.5 + 2 * big,
    }
    p = {k: round(w[k] * (1 - o[k]), 2) for k in w}
    # integrations: not fixable by copy alone; R3 assumes product+page work
    integ_quality = {1: 0.0, 2: 0.10, 3: 0.55}[rnd]
    p["integrations"] = round(5 * c["integration_need"] * (1 - integ_quality), 2)
    return p

STATUS_QUO = {"واتساب فقط": 5, "واتساب + إكسل": 5, "إكسل/Google Sheets": 4,
              "ورقي/بدون أداة": 6, "Trello/أدوات خفيفة": 7,
              "ClickUp/Asana/monday": 11, "ERP/HRMS قائم": 13}
def status_quo_penalty(c, rnd):
    # habit + switching cost; R3 migration/onboarding help shaves only part
    return round(STATUS_QUO[c["tools"]] * {1: 1.0, 2: 0.9, 3: 0.7}[rnd], 2)

def timing_penalty(c, rnd):
    # in-market timing gates "will actually buy"; a pilot offer can pull
    # the merely-open segment a little, not the not-now segment
    return {"يبحث الآن": 0, "منفتح": {1: 7, 2: 5, 3: 4}[rnd],
            "ليس الآن": {1: 15, 2: 14, 3: 13}[rnd]}[c["timing"]]
def affordability_penalty(c):
    # published-price rounds still exclude budgets that cannot carry any
    # per-seat SaaS; amount itself is Omar's decision, not modeled here
    per_emp = c["budget_usd_month"] / max(c["employees"], 1)
    if per_emp >= 3: return 0.0
    return round((3 - per_emp) / 3 * 6 * (0.5 + c["price_sensitivity"] / 10), 2)

BUY, INTERESTED = 70, 57   # thresholds on 0..100, fixed before running rounds

rows, summary = [], {"seed": SEED, "n": N, "thresholds": {"buy": BUY, "interested": INTERESTED},
                     "offer_quality": OFFER, "rounds": {}}
for rnd in (1, 2, 3):
    verdicts = Counter(); objections = Counter(); penalty_totals = Counter()
    seg = defaultdict(Counter)
    for c in companies:
        fit = fit_score(c)
        pen = penalties(c, rnd)
        score = round(fit + 38 - 0.55 * sum(pen.values()) - status_quo_penalty(c, rnd)
                      - timing_penalty(c, rnd) - affordability_penalty(c) + c["noise"], 1)
        # strong intent also requires in-market timing (or an exceptional score)
        strong = score >= BUY and (c["timing"] == "يبحث الآن" or score >= 80)
        verdict = "هيشتري فعلًا" if strong else "مهتم" if score >= INTERESTED else "غير مهتم"
        top_dim = max(pen, key=pen.get)
        if verdict != "هيشتري فعلًا" and (55 - fit) > pen[top_dim] * 1.6 and fit < 30:
            top_dim = "fit"
        objection, web_problem = DIM_LABELS[top_dim]
        reason = (f"ألم مطابق ({c['pain']}) + أداة حالية ({c['tools']}) + حجم {c['employees']}"
                  if verdict != "غير مهتم" else
                  f"ملاءمة/عرض غير كافيين لحجم {c['employees']} وأداة ({c['tools']})")
        verdicts[verdict] += 1; objections[top_dim] += 1
        for k, v in pen.items(): penalty_totals[k] += v
        for key in (f"حجم:{c['size_band']}", f"بلد:{c['country']}", f"قطاع:{c['sector']}",
                    f"أداة:{c['tools']}", f"دور:{c['role']}"):
            seg[key][verdict] += 1; seg[key]["total"] += 1
        rows.append({**{k: c[k] for k in ("id", "country", "sector", "size_band", "employees",
                        "role", "budget_usd_month", "tools", "pain", "pain_severity", "timing", "price_sensitivity",
                        "trust_new_products", "arabic_preference", "integration_need")},
                     "round": rnd, "fit_score": round(fit, 1), "score": score,
                     "verdict": verdict, "reason": reason,
                     "main_objection": objection, "web_problem": web_problem,
                     "top_penalty_dim": top_dim,
                     **{f"pen_{k}": v for k, v in pen.items()}})
    summary["rounds"][str(rnd)] = {
        "verdicts": {k: {"count": verdicts[k], "pct": round(100 * verdicts[k] / N, 1)}
                     for k in ("هيشتري فعلًا", "مهتم", "غير مهتم")},
        "main_objection_counts": dict(objections.most_common()),
        "avg_penalty_points": {k: round(v / N, 2) for k, v in penalty_totals.most_common()},
        "segments": {k: dict(v) for k, v in sorted(seg.items())},
    }

with open(OUT / "companies_rounds.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys())); w.writeheader(); w.writerows(rows)
with open(OUT / "summary.json", "w", encoding="utf-8") as f:
    json.dump(summary, f, ensure_ascii=False, indent=2)

for rnd in (1, 2, 3):
    v = summary["rounds"][str(rnd)]["verdicts"]
    print(f"Round {rnd}: buy {v['هيشتري فعلًا']['count']} ({v['هيشتري فعلًا']['pct']}%) | "
          f"interested {v['مهتم']['count']} ({v['مهتم']['pct']}%) | "
          f"not {v['غير مهتم']['count']} ({v['غير مهتم']['pct']}%)")
    print("  objections:", summary["rounds"][str(rnd)]["main_objection_counts"])
    print("  avg penalties:", summary["rounds"][str(rnd)]["avg_penalty_points"])
