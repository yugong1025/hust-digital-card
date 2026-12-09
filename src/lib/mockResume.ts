// 3D 简历页的临时 mock 数据（等账号体系接入后，换成 GET /api/resume 的真数据 + 判型结果）
// 注意：classification.primary/secondary 这里直接用中文标签（页面直接展示）；
// 以后接真数据时，需用 lib/resume.ts 的 RESUME_TYPE_LABELS 把 "chronological" 等映射成中文。
import type { ResumeInput } from "./resume";

export const mockResume = {
  profile: {
    name: "王小明",
    college: "计算机科学与技术学院",
    major: "软件工程",
    intro: "热爱 3D 与全栈开发",
  },
  resume: {
    experiences: [
      { title: "后端开发（校招）", org: "某科技公司", start: "2026-01", end: null, description: "负责接口开发与联调" },
      { title: "后端开发实习", org: "某互联网公司", start: "2025-07", end: "2025-12", description: "负责上传 / 账号 / 简历后端" },
    ],
    skills: ["TypeScript", "Next.js", "Prisma", "SQLite", "JWT", "Docker"],
    education: [
      { school: "华中科技大学", degree: "本科", major: "计算机科学与技术", start: "2022-09", end: "2026-06" },
    ],
    projects: [
      { name: "华科数字身份名片", description: "上传 / 扫描 / 账号 / 简历" },
    ],
  } satisfies ResumeInput,
  classification: {
    primary: "时序型",
    secondary: "功能型",
    reasons: ["经历按时间线推进清晰", "技能覆盖全栈，可支撑定位", "项目有可演示的落地成果"],
  },
};
