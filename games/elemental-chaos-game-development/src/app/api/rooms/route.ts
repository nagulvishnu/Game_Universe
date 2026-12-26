import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { roomPlayers, rooms } from "@/db/schema";

export const dynamic = "force-dynamic";

const MODES: Record<string, { max: number; team: boolean }> = {
  duel: { max: 2, team: false }, "2v2": { max: 4, team: true }, "4v4": { max: 8, team: true }, ffa: { max: 8, team: false }, ranked: { max: 2, team: false }, custom: { max: 8, team: true },
};
const ARENAS = ["ember", "frozen", "storm", "verdant", "rift", "nexus", "cavern", "celestial"];
const STALE_SECONDS = 45;

const clean = (s: unknown, max: number, d = "") => (typeof s === "string" ? s.replace(/[^\w \-'.]/g, "").trim().slice(0, max) : d) || d;
const code = () => Array.from({ length: 5 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");

async function sweep() {
  const cutoff = new Date(Date.now() - STALE_SECONDS * 1000);
  await db.delete(roomPlayers).where(lt(roomPlayers.lastSeen, cutoff));
  // delete empty rooms
  await db.execute(sql`delete from rooms where id not in (select distinct room_id from room_players)`);
  // re-host if the host left
  const orphan = await db.execute(sql`select r.id, (select client_id from room_players p where p.room_id = r.id order by p.id limit 1) as nh from rooms r where not exists (select 1 from room_players p where p.room_id = r.id and p.client_id = r.host_id)`);
  for (const row of orphan.rows as { id: number; nh: string | null }[]) if (row.nh) await db.update(rooms).set({ hostId: row.nh }).where(eq(rooms.id, row.id));
}

async function detail(roomCode: string) {
  const [room] = await db.select().from(rooms).where(eq(rooms.code, roomCode)).limit(1);
  if (!room) return null;
  const players = await db.select().from(roomPlayers).where(eq(roomPlayers.roomId, room.id)).orderBy(roomPlayers.id);
  return { room, players: players.map((p) => ({ clientId: p.clientId, name: p.name, level: p.level, team: p.team, ready: p.ready })) };
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    await sweep();
    const c = url.searchParams.get("code");
    const client = url.searchParams.get("client");
    if (c) {
      if (client) await db.update(roomPlayers).set({ lastSeen: new Date() }).where(eq(roomPlayers.clientId, client));
      const d = await detail(c.toUpperCase());
      return d ? Response.json(d) : Response.json({ error: "Room not found" }, { status: 404 });
    }
    const list = await db.execute(sql`select r.code, r.name, r.mode, r.arena, r.max_players as "maxPlayers", r.status, (select count(*) from room_players p where p.room_id = r.id)::int as players from rooms r where r.status = 'lobby' order by r.id desc limit 30`);
    return Response.json({ rooms: list.rows });
  } catch (e) {
    return Response.json({ error: "Server error", detail: String(e) }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "");
    const clientId = clean(body.clientId, 64);
    if (!clientId) return Response.json({ error: "clientId required" }, { status: 400 });
    const name = clean(body.name, 20, "Player");
    const level = Math.max(1, Math.min(50, Number(body.level) || 1));
    await sweep();

    if (action === "create") {
      const mode = String(body.mode ?? "custom"); const m = MODES[mode];
      if (!m) return Response.json({ error: "Invalid mode" }, { status: 400 });
      const arena = ARENAS.includes(String(body.arena)) ? String(body.arena) : "ember";
      let rc = code();
      for (let i = 0; i < 5; i++) { const ex = await db.select().from(rooms).where(eq(rooms.code, rc)).limit(1); if (!ex.length) break; rc = code(); }
      // leave any other room first
      await db.delete(roomPlayers).where(eq(roomPlayers.clientId, clientId));
      const [room] = await db.insert(rooms).values({
        code: rc, name: clean(body.roomName, 24, `${name}'s room`), mode, arena, hostId: clientId, maxPlayers: mode === "custom" ? Math.max(2, Math.min(8, Number(body.maxPlayers) || 4)) : m.max,
        scoreLimit: Math.max(3, Math.min(50, Number(body.scoreLimit) || 10)), timeLimit: Math.max(60, Math.min(900, Number(body.timeLimit) || 300)), teamMode: m.team,
      }).returning();
      await db.insert(roomPlayers).values({ roomId: room.id, clientId, name, level, team: 0, ready: true });
      return Response.json(await detail(rc));
    }

    const rc = clean(body.code, 8).toUpperCase();
    const d = await detail(rc);
    if (!d) return Response.json({ error: "Room not found" }, { status: 404 });
    const { room, players } = d;
    const me = players.find((p) => p.clientId === clientId);
    const isHost = room.hostId === clientId;

    if (action === "join") {
      if (me) return Response.json(d);
      if (room.status !== "lobby") return Response.json({ error: "Match already started" }, { status: 409 });
      if (players.length >= room.maxPlayers) return Response.json({ error: "Room is full" }, { status: 409 });
      await db.delete(roomPlayers).where(eq(roomPlayers.clientId, clientId));
      const t0 = players.filter((p) => p.team === 0).length, t1 = players.filter((p) => p.team === 1).length;
      const team = room.teamMode ? (t0 <= t1 ? 0 : 1) : players.length;
      await db.insert(roomPlayers).values({ roomId: room.id, clientId, name, level, team, ready: false });
      return Response.json(await detail(rc));
    }
    if (!me) return Response.json({ error: "You are not in this room" }, { status: 403 });

    if (action === "leave") {
      await db.delete(roomPlayers).where(and(eq(roomPlayers.roomId, room.id), eq(roomPlayers.clientId, clientId)));
      await sweep();
      return Response.json({ ok: true });
    }
    if (room.status !== "lobby" && action !== "ping") return Response.json({ error: "Match already started" }, { status: 409 });
    if (action === "ready") {
      await db.update(roomPlayers).set({ ready: !!body.ready }).where(and(eq(roomPlayers.roomId, room.id), eq(roomPlayers.clientId, clientId)));
    } else if (action === "team") {
      if (!room.teamMode) return Response.json({ error: "Not a team room" }, { status: 400 });
      const want = Number(body.team) === 1 ? 1 : 0;
      const size = players.filter((p) => p.team === want && p.clientId !== clientId).length;
      if (size >= room.maxPlayers / 2) return Response.json({ error: "Team is full" }, { status: 409 });
      await db.update(roomPlayers).set({ team: want, ready: false }).where(and(eq(roomPlayers.roomId, room.id), eq(roomPlayers.clientId, clientId)));
    } else if (action === "settings") {
      if (!isHost) return Response.json({ error: "Only the host can change settings" }, { status: 403 });
      const patch: Partial<typeof rooms.$inferInsert> = {};
      if (ARENAS.includes(String(body.arena))) patch.arena = String(body.arena);
      if (body.scoreLimit) patch.scoreLimit = Math.max(3, Math.min(50, Number(body.scoreLimit)));
      if (body.timeLimit) patch.timeLimit = Math.max(60, Math.min(900, Number(body.timeLimit)));
      if (Object.keys(patch).length) await db.update(rooms).set(patch).where(eq(rooms.id, room.id));
      await db.update(roomPlayers).set({ ready: false }).where(and(eq(roomPlayers.roomId, room.id)));
      await db.update(roomPlayers).set({ ready: true }).where(and(eq(roomPlayers.roomId, room.id), eq(roomPlayers.clientId, room.hostId)));
    } else if (action === "start") {
      if (!isHost) return Response.json({ error: "Only the host can start" }, { status: 403 });
      if (players.length < 2) return Response.json({ error: "Need at least 2 players" }, { status: 400 });
      if (players.some((p) => !p.ready && p.clientId !== room.hostId)) return Response.json({ error: "All players must be ready" }, { status: 400 });
      if (room.teamMode) { const a = players.filter((p) => p.team === 0).length, b = players.filter((p) => p.team === 1).length; if (a === 0 || b === 0) return Response.json({ error: "Both teams need a player" }, { status: 400 }); }
      await db.update(rooms).set({ status: "started", startedAt: new Date() }).where(eq(rooms.id, room.id));
    } else if (action !== "ping") return Response.json({ error: "Unknown action" }, { status: 400 });
    await db.update(roomPlayers).set({ lastSeen: new Date() }).where(eq(roomPlayers.clientId, clientId));
    return Response.json(await detail(rc));
  } catch (e) {
    return Response.json({ error: "Server error", detail: String(e) }, { status: 500 });
  }
}
