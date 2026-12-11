import { prisma } from "@/lib/db";
import { userIdFromToken } from "@/lib/auth";
import {
  classifyResume,
  sectionOrder,
  sortExperiencesDesc,
  formatRange,
  RESUME_TYPE_LABELS,
  type ResumeInput,
  type Section,
} from "@/lib/resume";
import PrintButton from "./PrintButton";
import SiteNav from "@/components/SiteNav";

// GET /resume/print?token=<JWT>
// 打印优化 HTML：按判型结果排版，浏览器 Ctrl+P / 按钮存 PDF；
// 也可 headless：msedge --headless --print-to-pdf=out.pdf "<url>"
export default async function ResumePrintPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const userId = token ? await userIdFromToken(token) : null;
  if (!userId) {
    return <Notice text="缺少或无效的 token：先 POST /api/auth/login 拿 token，再访问 /resume/print?token=<token>" />;
  }
  const profile = await prisma.profile.findUnique({ where: { userId } });
  if (!profile) {
    return <Notice text="该账号尚未建档案：先 PUT /api/profile 存姓名等信息" />;
  }
  const row = await prisma.resume.findUnique({ where: { userId } });
  const input: ResumeInput = row ? (JSON.parse(row.data) as ResumeInput) : {};
  const cls = classifyResume(input);
  const order = sectionOrder(cls.primary);
  const exps = sortExperiencesDesc(input.experiences ?? []);

  const sections: Record<Section, React.ReactNode> = {
    experience: exps.length ? (
      <section key="experience">
        <h2>经历</h2>
        {exps.map((e, i) => (
          <div className="entry" key={i}>
            <div className="entry-head">
              <strong>{e.title}</strong>
              {e.org ? <span className="org"> · {e.org}</span> : null}
              <span className="range">{formatRange(e)}</span>
            </div>
            {e.description ? <p>{e.description}</p> : null}
          </div>
        ))}
      </section>
    ) : null,
    skills: (input.skills ?? []).length ? (
      <section key="skills">
        <h2>技能</h2>
        <ul className="skills">
          {(input.skills ?? []).map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </section>
    ) : null,
    education: (input.education ?? []).length ? (
      <section key="education">
        <h2>教育</h2>
        {(input.education ?? []).map((ed, i) => (
          <div className="entry" key={i}>
            <div className="entry-head">
              <strong>{ed.school ?? ""}</strong>
              {ed.degree ? <span className="org"> · {ed.degree}</span> : null}
              {ed.major ? <span className="org"> · {ed.major}</span> : null}
              {ed.start || ed.end ? <span className="range">{[ed.start, ed.end].filter(Boolean).join(" – ")}</span> : null}
            </div>
          </div>
        ))}
      </section>
    ) : null,
    projects: (input.projects ?? []).length ? (
      <section key="projects">
        <h2>项目</h2>
        {(input.projects ?? []).map((p, i) => (
          <div className="entry" key={i}>
            <div className="entry-head">
              <strong>{p.name}</strong>
            </div>
            {p.description ? <p>{p.description}</p> : null}
          </div>
        ))}
      </section>
    ) : null,
  };

  return (
    <div className="resume-sheet">
      <SiteNav />
      <style>{`
          @page { size: A4; margin: 16mm; }
          * { box-sizing: border-box; }
          body { font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif; color: #111; margin: 0; font-size: 12px; line-height: 1.55; }
          .resume-sheet { padding: 24px; max-width: 210mm; margin: 56px auto 0; background: #fff; }
          h1 { font-size: 24px; margin: 0 0 4px; }
          h2 { font-size: 14px; border-bottom: 1.5px solid #1a7f37; padding-bottom: 3px; margin: 18px 0 8px; }
          p { margin: 4px 0; }
          .meta { color: #444; margin-bottom: 2px; }
          .intro { color: #333; margin: 2px 0 6px; }
          .entry { margin-bottom: 8px; break-inside: avoid; }
          .entry-head { display: flex; flex-wrap: wrap; gap: 4px; align-items: baseline; }
          .org { color: #444; }
          .range { margin-left: auto; color: #666; font-size: 11px; }
          ul.skills { margin: 4px 0; padding-left: 18px; columns: 2; }
          .badge { background: #f0fff4; border: 1px solid #1a7f37; border-radius: 6px; padding: 8px 10px; margin: 10px 0; font-size: 11px; }
          .badge ul { margin: 4px 0 0; padding-left: 16px; }
          @media print {
            .resume-sheet { padding: 0; max-width: none; margin: 0; }
            .no-print { display: none !important; }
          }
        `}</style>
        <PrintButton />
        <h1>{profile.name}</h1>
        <div className="meta">
          {[profile.college, profile.major].filter(Boolean).join(" · ")}
        </div>
        {profile.intro ? <p className="intro">{profile.intro}</p> : null}
        <div className="badge no-print">
          <strong>
            主推荐：{RESUME_TYPE_LABELS[cls.primary]}　次推荐：{RESUME_TYPE_LABELS[cls.secondary]}
          </strong>
          <ul>
            {cls.reasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
        {order.map((s) => sections[s])}
        {order.every((s) => !sections[s]) ? (
          <p className="meta">（暂无经历/技能/教育/项目素材：PUT /api/resume 补充后自动按判型排版）</p>
        ) : null}
    </div>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <div style={{ fontFamily: "sans-serif", padding: "72px 24px 24px" }}>
      <SiteNav />
      <p>{text}</p>
    </div>
  );
}