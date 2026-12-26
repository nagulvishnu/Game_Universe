import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { records } from "@/db/schema";

export const dynamic = "force-dynamic";

/** category -> plausible [min, max] in seconds */
const CATEGORIES: Record<string, [number, number]> = {
  "trial:rooftop": [3, 60],
  "trial:sky": [3, 90],
  completion: [120, 10_000_000],
};

export async function GET() {
  try {
    const out: Record<string, { player: string; value: number }[]> = {};
    for (const category of Object.keys(CATEGORIES)) {
      out[category] = await db
        .select({ player: records.player, value: records.value })
        .from(records)
        .where(eq(records.category, category))
        .orderBy(asc(records.value))
        .limit(8);
    }
    return Response.json(out);
  } catch {
    return Response.json({ error: "Records unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { player?: unknown; category?: unknown; value?: unknown } | null;
  const player = typeof body?.player === "string" ? body.player.trim().slice(0, 20) : "";
  const category = typeof body?.category === "string" ? body.category : "";
  const value = typeof body?.value === "number" ? body.value : NaN;
  const range = Object.hasOwn(CATEGORIES, category) ? CATEGORIES[category] : null;
  if (!player || !range || !Number.isFinite(value) || value < range[0] || value > range[1]) {
    return Response.json({ error: "Invalid record" }, { status: 400 });
  }
  try {
    await db.insert(records).values({ player, category, value });
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return Response.json({ error: "Records unavailable" }, { status: 503 });
  }
}
