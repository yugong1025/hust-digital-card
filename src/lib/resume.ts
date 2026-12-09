// 简历数据结构：严格对齐帮手后端 GET /api/resume 的返回形状
// profile + resume(experiences/skills/education/projects) + classification
export interface Experience {
  title: string;
  org?: string;
  start?: string;
  end?: string;
  description?: string;
}

export interface EducationEntry {
  school?: string;
  degree?: string;
  major?: string;
  start?: string;
  end?: string;
}

export interface Project {
  name: string;
  description?: string;
}

export interface ResumeData {
  profile: {
    name: string;
    college: string;
    major: string;
    bio: string;
  };
  resume: {
    experiences: Experience[];
    skills: string[];
    education: EducationEntry[];
    projects: Project[];
  };
  classification: {
    primary: string;
    secondary: string;
    reasons: string[];
  };
}

// 示例 mock 数据（等帮手 /api/resume push 后替换为 fetch）
export const mockResume: ResumeData = {
  profile: {
    name: "王小明",
    college: "计算机科学与技术学院",
    major: "软件工程",
    bio: "华科学子，热爱 3D 图形与前端工程，擅长把想法做成可交互的网页。",
  },
  resume: {
    experiences: [
      {
        title: "前端开发实习生",
        org: "字节跳动",
        start: "2025-07",
        end: "2025-10",
        description: "参与数据可视化平台，负责 React Three Fiber 场景性能优化。",
      },
      {
        title: "3D 项目负责人",
        org: "冰岩工作室",
        start: "2024-09",
        description: "主导华科数字校园 3D 项目，完成名片 / 展示台 / 智能简历。",
      },
    ],
    skills: ["React", "TypeScript", "Next.js", "Three.js", "React Three Fiber", "Tailwind"],
    education: [
      {
        school: "华中科技大学",
        degree: "本科",
        major: "软件工程",
        start: "2022-09",
        end: "2026-06",
      },
    ],
    projects: [
      {
        name: "华科数字身份名片",
        description: "3D 立体名片 + 扫描展示台 + 第一人称漫游。",
      },
      {
        name: "3D 奖章扫描展示馆",
        description: "Tripo image-to-3D 扫描 + 精确摆放 + 漫游查看。",
      },
    ],
  },
  classification: {
    primary: "时序型",
    secondary: "功能型",
    reasons: ["经历按时间线推进清晰", "技能覆盖全栈，可支撑定位", "项目有可演示的落地成果"],
  },
};