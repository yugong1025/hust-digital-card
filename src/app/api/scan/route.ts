import { NextRequest, NextResponse } from "next/server";
import { imageTo3D, type Provider } from "@/lib/scan";

// POST /api/scan
// body: { imageUrl: string, provider?: "meshy" | "tripo" }
// 返回: { provider, modelUrl, thumbnailUrl? }
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const imageUrl = body?.imageUrl as string | undefined;
    const provider = (body?.provider as Provider) ?? "tripo";
    if (!imageUrl) {
      return NextResponse.json({ error: "imageUrl required" }, { status: 400 });
    }
    const result = await imageTo3D(imageUrl, provider);
    return NextResponse.json(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
