// 团队名片 mock 数据（后端接口等帮手 push 后再接）
export interface TeamMember {
  id: string;
  name: string;
  college: string;
  role: string;
  intro: string;
  userId?: string; // 可选：有则「查看名片」跳 /site?user=<id>，无则显示联系方式
  contact?: { wechat?: string; email?: string };
}

export interface TimelineItem {
  id: string;
  date: string;
  title: string;
  description: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  year: string;
  award?: string;
  description: string;
  gradient: string; // 占位图（渐变色，后续替换为真实照片 URL）
}

export const teamData = {
  name: "华科冰岩",
  slogan: "用 3D 让华科被看见",
  intro:
    "一群热爱图形与互动的华科学子，打造「数字身份名片」——把校园装进一张可翻转、可漫游的 3D 名片。",
  leader: {
    name: "队长",
    role: "主理人 · 3D 前端",
    intro: "负责名片 3D、展示台、漫游与整体架构。",
    contact: {
      wechat: "hust-ice-rock",
      email: "leader@hust.edu.cn",
    },
  },
  members: [
    {
      id: "m1",
      userId: "cmxiznib70001tcz0ql1cc8mc",
      name: "王小明",
      college: "计算机科学与技术学院",
      role: "3D 前端",
      intro: "负责名片 3D 场景与展示台。",
      contact: { wechat: "wxm-3d" },
    },
    {
      id: "m2",
      name: "李四",
      college: "软件学院",
      role: "后端",
      intro: "负责账号体系、上传与简历接口。",
      contact: { email: "lisi@hust.edu.cn" },
    },
    {
      id: "m3",
      name: "张三",
      college: "新闻与信息传播学院",
      role: "PRD / 设计",
      intro: "负责方案、原型图与路演。",
    },
    {
      id: "m4",
      name: "赵六",
      college: "人工智能与自动化学院",
      role: "算法",
      intro: "负责智能简历判型与推荐。",
    },
  ] as TeamMember[],
};

// 团队时间线（成立 / 获奖 / 项目里程碑）
export const timeline: TimelineItem[] = [
  {
    id: "t1",
    date: "2024-09",
    title: "团队成立",
    description: "华科冰岩成立，确定「用 3D 复现华科」的初心。",
  },
  {
    id: "t2",
    date: "2025-03",
    title: "校园 3D 漫游原型",
    description: "完成图书馆、主楼等经典场景的低多边形建模与漫游。",
  },
  {
    id: "t3",
    date: "2025-06",
    title: "校赛一等奖",
    description: "「数字校园」项目获校创新创业大赛一等奖。",
  },
  {
    id: "t4",
    date: "2026-04",
    title: "智能简历判型",
    description: "上线纯规则简历判型引擎，自动推荐简历版式。",
  },
  {
    id: "t5",
    date: "2026-12",
    title: "华科冰岩黑客松",
    description: "7 天冲刺「3D 立体纸雕名片」，打通扫描 → 展示馆闭环。",
  },
];

// 获奖项目（含占位图）
export const projects: ProjectItem[] = [
  {
    id: "p1",
    name: "华科数字身份名片",
    year: "2026",
    award: "黑客松 Track 01",
    description: "可翻转、可漫游的 3D 立体纸雕名片：正面校园、背面荣誉展示森林、俯视拼出微信二维码。",
    gradient: "linear-gradient(135deg, #2F6FED, #7A5CD6)",
  },
  {
    id: "p2",
    name: "校园 3D 漫游",
    year: "2025",
    award: "校赛一等奖",
    description: "图书馆、主楼、梧桐道的低多边形场景，第一人称漫游 + 精确坐标放置。",
    gradient: "linear-gradient(135deg, #2EA56B, #4E7A34)",
  },
  {
    id: "p3",
    name: "智能简历判型",
    year: "2026",
    award: "院级优秀项目",
    description: "纯规则判断简历断档 / 经历 / 技能，自动推荐时序、功能、混合或叙事版式。",
    gradient: "linear-gradient(135deg, #E14B4B, #C98B1F)",
  },
];
