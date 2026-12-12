// 第二批 API 真实验证（不 mock）
// 运行前设置 DEMO_EMAIL / DEMO_PASSWORD（不在仓库中保存测试账号凭据）
if (!process.env.DEMO_EMAIL || !process.env.DEMO_PASSWORD) {
  console.error("请设置 DEMO_EMAIL 与 DEMO_PASSWORD 环境变量");
  process.exit(1);
}

const BASE = "http://localhost:3000";

const login = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: process.env.DEMO_EMAIL ?? "", password: process.env.DEMO_PASSWORD ?? "" }),
});
const { token } = await login.json();
const H = { Authorization: `Bearer ${token}` };
console.log("1) login:", login.status, token ? "token=ok" : "token=missing");

const cardRes = await fetch(`${BASE}/api/card`, { headers: H });
const cd = await cardRes.json();
const userId = cd.card.userId;
const baseCardVersion = cd.card.qrMatrixVersion;
const baseShowcaseVersion = cd.showcase.version;
console.log("2) GET /api/card:", cardRes.status, "qrV:", baseCardVersion, "showcaseV:", baseShowcaseVersion, "userId:", userId);

const matrix = Array.from({ length: 21 }, () => Array(21).fill(0));
matrix[0][0] = 1;
const putCard = await fetch(`${BASE}/api/card`, {
  method: "PUT",
  headers: { ...H, "Content-Type": "application/json" },
  body: JSON.stringify({ qrMatrix: matrix, qrMatrixVersion: baseCardVersion + 1 }),
});
const putCardD = await putCard.json();
console.log("3) PUT /api/card(QR):", putCard.status, "qrStatus:", putCardD.card?.qrMatrixStatus, "v:", putCardD.card?.qrMatrixVersion);

const card2 = await fetch(`${BASE}/api/card`, { headers: H });
const cd2 = await card2.json();
const parsedMatrix = cd2.card.qrMatrix ? JSON.parse(cd2.card.qrMatrix) : null;
console.log("4) GET after save:", card2.status, "qrStatus:", cd2.card.qrMatrixStatus, "v:", cd2.card.qrMatrixVersion, "matrixSize:", parsedMatrix ? parsedMatrix.length : 0);

const putSc = await fetch(`${BASE}/api/showcase`, {
  method: "PUT",
  headers: { ...H, "Content-Type": "application/json" },
  body: JSON.stringify({ version: cd2.showcase.version, items: [{ pos: [0.1, 0.2, 0.3], rot: [0, 1, 0], scale: 1.5, isPublic: true }] }),
});
const scd = await putSc.json();
console.log("5) PUT /api/showcase:", putSc.status, "newVersion:", scd.version, "items:", scd.items?.length, "x:", scd.items?.[0]?.positionX);

const putSc2 = await fetch(`${BASE}/api/showcase`, {
  method: "PUT",
  headers: { ...H, "Content-Type": "application/json" },
  body: JSON.stringify({ version: cd2.showcase.version, items: [] }),
});
const scd2 = await putSc2.json();
console.log("6) PUT stale showcase:", putSc2.status, "currentVersion:", scd2.currentVersion);

const upNo = await fetch(`${BASE}/api/upload`, { method: "POST" });
console.log("7) upload no token:", upNo.status);

const fd = new FormData();
fd.append("file", new File(["hello-not-an-image"], "x.png", { type: "image/png" }));
const upFake = await fetch(`${BASE}/api/upload`, { method: "POST", headers: H, body: fd });
console.log("8) upload fake image:", upFake.status);

const site = await fetch(`${BASE}/api/site?userId=${userId}`);
const siteD = await site.json();
console.log("9) GET /api/site:", site.status, "name:", siteD.profile?.name, "studentId:", siteD.profile?.studentId ?? "(none)", "phone:", siteD.profile?.phone ?? "(none)", "projects:", siteD.projects?.length);
console.log("   cache-control:", site.headers.get("cache-control"));

const filesTest = await fetch(`${BASE}/api/files/not-a-real-id`, { headers: H });
console.log("10) GET /api/files/<bad>: ", filesTest.status);
