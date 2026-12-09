// 团队名片 mock 数据（后端接口等帮手 push 后再接）
export interface TeamMember {
  id: string;
  name: string;
  college: string;
  role: string;
  intro: string;
  contact?: { wechat?: string; email?: string };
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
  ],
};