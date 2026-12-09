// 任务 3：简历类型纯规则判断（文档 147 行：按有没有断档、经历段数、技能等判断）
// 纯函数、无 IO、无服务端依赖，Node 可直接 type-strip 运行单测。
// 注意：只用可擦除 TS 语法（type/interface），不用 enum/namespace/参数属性。

export type Experience = {
  title: string;
  org?: string;
  start: string; // "YYYY-MM"
  end?: string | null; // "YYYY-MM"；null/"present"/"至今" = 至今
  description?: string;
};

export type Education = {
  school?: string;
  degree?: string;
  major?: string;
  start?: string;
  end?: string;
};

export type Project = { name: string; description?: string };

export type ResumeInput = {
  experiences?: Experience[];
  skills?: string[];
  education?: Education[];
  projects?: Project[];
};

export type ResumeType = "chronological" | "functional" | "hybrid" | "special";

export const RESUME_TYPE_LABELS: Record<ResumeType, string> = {
  chronological: "时序型",
  functional: "功能型",
  hybrid: "混合型",
  special: "特殊型",
};

export type ResumeMetrics = {
  experienceCount: number;
  skillCount: number;
  gapCount: number; // 相邻经历间隔 > 6 个月的段数
  maxGapMonths: number;
  hasGap: boolean;
  skillsRich: boolean; // 技能 ≥ 5 条
};

export type ResumeClassification = {
  primary: ResumeType;
  secondary: ResumeType;
  reasons: string[];
  metrics: ResumeMetrics;
};

const ONGOING = new Set(["present", "now", "至今"]);

function parseMonth(s: string | null | undefined): number | null {
  if (!s) return null;
  if (ONGOING.has(s.trim().toLowerCase())) return null; // 至今单独处理
  const m = /^(\d{4})-(\d{1,2})/.exec(s.trim());
  if (!m) return null;
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}

function isOngoing(s: string | null | undefined): boolean {
  return !s || ONGOING.has(s.trim().toLowerCase());
}

// 断档：按 start 升序排序后，上一段 end（至今按当前月）到下一段 start 间隔 > 6 个月
export function computeMetrics(input: ResumeInput): ResumeMetrics {
  const exps = [...(input.experiences ?? [])].filter((e) => parseMonth(e.start) !== null);
  exps.sort((a, b) => (parseMonth(a.start) ?? 0) - (parseMonth(b.start) ?? 0));
  const now = new Date();
  const nowMonth = now.getFullYear() * 12 + now.getMonth();
  let gapCount = 0;
  let maxGapMonths = 0;
  for (let i = 1; i < exps.length; i++) {
    const prevEnd = isOngoing(exps[i - 1].end) ? nowMonth : parseMonth(exps[i - 1].end);
    const curStart = parseMonth(exps[i].start);
    if (prevEnd === null || curStart === null) continue;
    const gap = curStart - prevEnd;
    if (gap > 6) {
      gapCount++;
      maxGapMonths = Math.max(maxGapMonths, gap);
    }
  }
  const skillCount = (input.skills ?? []).filter((s) => s && s.trim()).length;
  return {
    experienceCount: exps.length,
    skillCount,
    gapCount,
    maxGapMonths,
    hasGap: gapCount > 0,
    skillsRich: skillCount >= 5,
  };
}

// 判型决策表（顺序即优先级，主/次推荐必不同）：
// 1 无经历段            → 特殊 / 功能   （应届或无工作经历：教育+项目为主轴）
// 2 有断档 + 技能丰富    → 功能 / 混合   （技能主轴淡化断档）
// 3 有断档 + 技能不丰富  → 混合 / 特殊   （技能摘要+时序补充，或叙事型解释断档）
// 4 无断档 + 技能丰富    → 混合 / 时序   （技能摘要置顶+完整时序）
// 5 无断档 + 技能不丰富  → 时序 / 混合   （连续经历直接倒序）
export function classifyResume(input: ResumeInput): ResumeClassification {
  const metrics = computeMetrics(input);
  const { experienceCount: n, skillCount, gapCount, maxGapMonths, hasGap, skillsRich } = metrics;
  let primary: ResumeType;
  let secondary: ResumeType;
  const reasons: string[] = [];

  if (n === 0) {
    primary = "special";
    secondary = "functional";
    reasons.push("经历段数为 0，按应届/无工作经历处理：教育与项目为主轴（特殊型）");
    reasons.push(skillCount > 0 ? `已有 ${skillCount} 条技能，可退而用技能主轴（功能型）` : "次推荐功能型：补充技能与项目后可切换");
  } else if (hasGap && skillsRich) {
    primary = "functional";
    secondary = "hybrid";
    reasons.push(`存在 ${gapCount} 处断档（最长 ${maxGapMonths} 个月），时序主轴会暴露空窗`);
    reasons.push(`技能 ${skillCount} 条（≥5），技能/主题主轴更稳（功能型）`);
  } else if (hasGap) {
    primary = "hybrid";
    secondary = "special";
    reasons.push(`存在 ${gapCount} 处断档（最长 ${maxGapMonths} 个月）`);
    reasons.push(`技能仅 ${skillCount} 条（<5），不足以撑功能型：技能摘要+时序补充（混合型）`);
  } else if (skillsRich) {
    primary = "hybrid";
    secondary = "chronological";
    reasons.push(`经历 ${n} 段且无断档（间隔均 ≤6 个月）`);
    reasons.push(`技能 ${skillCount} 条（≥5）：技能摘要置顶+完整时序（混合型）`);
  } else {
    primary = "chronological";
    secondary = "hybrid";
    reasons.push(`经历 ${n} 段且无断档（间隔均 ≤6 个月），连续经历适合倒序主轴（时序型）`);
    reasons.push(`技能 ${skillCount} 条（<5），次推荐混合型以备技能补充后切换`);
  }
  return { primary, secondary, reasons, metrics };
}

// 打印页版块顺序（header 的姓名/一句话介绍永远在最前，不参与排序）
export type Section = "experience" | "skills" | "education" | "projects";

export function sectionOrder(type: ResumeType): Section[] {
  switch (type) {
    case "chronological":
      return ["experience", "education", "skills", "projects"];
    case "functional":
      return ["skills", "projects", "experience", "education"];
    case "hybrid":
      return ["skills", "experience", "education", "projects"];
    case "special":
      return ["education", "projects", "skills", "experience"];
  }
}

// 经历倒序（时序主轴用）
export function sortExperiencesDesc(exps: Experience[]): Experience[] {
  return [...exps].sort((a, b) => (parseMonth(b.start) ?? 0) - (parseMonth(a.start) ?? 0));
}

export function formatRange(e: Experience): string {
  const end = isOngoing(e.end) ? "至今" : (e.end ?? "");
  return end ? `${e.start} – ${end}` : e.start;
}