import { SiteClient } from "./SiteClient";

// /site?user=<userId> 查看某个用户的个人网站；无参数时查看本人网站。
export default async function SitePage({
  searchParams,
}: {
  searchParams: Promise<{ user?: string }>;
}) {
  const { user } = await searchParams;
  return <SiteClient targetUserId={user ?? null} />;
}
