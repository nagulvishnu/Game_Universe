"use client";
import { useEffect, useRef, useState } from "react";
import { FOG_CELL } from "@/game/engine";
import { useGame } from "@/game/store";
import { BIOMES } from "@/game/world/biomes";
import { LOCATIONS, type WorldLocation } from "@/game/world/locations";
import { tierName } from "@/game/world/tiers";
import { colorAt, rawHeight, WORLD_HALF } from "@/game/world/terrain";

const W = 760, H = 500, SAMPLE = 4;
const ICON = { city: "🏰", village: "🏠", dungeon: "🕳️", landmark: "✦", boss: "💀" };

export function WorldMap() {
  const engine = useGame((s) => s.engine)!;
  const version = useGame((s) => s.version);
  const bump = useGame((s) => s.bump);
  const data = engine.data;
  const canvas = useRef<HTMLCanvasElement>(null);
  const terrain = useRef<HTMLCanvasElement | null>(null);
  const [view, setView] = useState({ x: engine.player.pos.x, z: engine.player.pos.z, span: 4800 });
  const [hover, setHover] = useState<WorldLocation | null>(null);
  const [ready, setReady] = useState(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ id: number; start: { x: number; y: number }; last: { x: number; y: number }; moved: boolean; pinched: boolean } | null>(null);
  const scale = W / view.span;
  const toScreen = (x: number, z: number) => [(x - view.x) * scale + W / 2, (z - view.z) * scale + H / 2] as const;

  // terrain layer is sampled from the same functions that build the world
  useEffect(() => {
    const id = setTimeout(() => {
      const off = document.createElement("canvas");
      off.width = W / SAMPLE;
      off.height = H / SAMPLE;
      const g = off.getContext("2d")!;
      const img = g.createImageData(off.width, off.height);
      const rgb = [0, 0, 0];
      const explored = new Set(data.world.explored);
      for (let j = 0; j < off.height; j++)
        for (let i = 0; i < off.width; i++) {
          const x = view.x + (i * SAMPLE - W / 2) / scale, z = view.z + (j * SAMPLE - H / 2) / scale;
          const o = (j * off.width + i) * 4;
          img.data[o + 3] = 255;
          if (!explored.has(`${Math.floor(x / FOG_CELL)},${Math.floor(z / FOG_CELL)}`)) {
            const n = ((i * 7 + j * 13) % 5) * 2;
            img.data[o] = 30 + n; img.data[o + 1] = 30 + n; img.data[o + 2] = 52 + n;
            continue;
          }
          const h = rawHeight(x, z);
          if (h < 0) {
            img.data[o] = 45; img.data[o + 1] = h < -8 ? 110 : 160; img.data[o + 2] = 190;
            continue;
          }
          colorAt(x, z, h, 0.2, rgb);
          const shade = 1 + Math.max(-0.3, Math.min(0.3, (h - rawHeight(x + 60, z + 60)) / 90));
          img.data[o] = rgb[0] * 255 * shade; img.data[o + 1] = rgb[1] * 255 * shade; img.data[o + 2] = rgb[2] * 255 * shade;
        }
      g.putImageData(img, 0, 0);
      terrain.current = off;
      setReady((r) => r + 1);
    }, 30);
    return () => clearTimeout(id);
  }, [view, data, scale]);

  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g || !terrain.current) return;
    g.imageSmoothingEnabled = true;
    g.drawImage(terrain.current, 0, 0, W, H);
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (view.span > 9000) {
      g.font = "bold 13px Georgia";
      for (const b of BIOMES) {
        const [x, y] = toScreen(...b.anchor);
        g.fillStyle = "rgba(255,240,210,0.85)";
        g.fillText(b.name, x, y - 14);
      }
    }
    for (const l of LOCATIONS) {
      if (!data.world.discovered.includes(l.id)) continue;
      const [x, y] = toScreen(l.x, l.z);
      if (x < 0 || x > W || y < 0 || y > H) continue;
      g.font = "15px system-ui";
      g.fillText(ICON[l.kind], x, y);
      if (view.span < 7000 || l.kind === "city") {
        g.font = "bold 11px system-ui";
        g.lineWidth = 3;
        g.strokeStyle = "rgba(10,10,25,0.85)";
        g.strokeText(l.name, x, y + 14);
        g.fillStyle = "#fff4d8";
        g.fillText(l.name, x, y + 14);
      }
    }
    for (const m of data.world.markers) {
      const [x, y] = toScreen(m.x, m.z);
      g.font = "18px system-ui";
      g.fillText("📍", x, y - 8);
    }
    const state = data.quests.active.find((a) => a.id === data.quests.tracked);
    const hudQuest = state ? useGame.getState().hud?.compass.find((c) => c.kind === "quest") : null;
    if (hudQuest) {
      const a = (hudQuest.bearing * Math.PI) / 180;
      const [x, y] = toScreen(engine.player.pos.x + Math.sin(a) * hudQuest.distance, engine.player.pos.z - Math.cos(a) * hudQuest.distance);
      g.font = "20px system-ui";
      g.fillText("❗", x, y - 12);
    }
    const [px, py] = toScreen(engine.player.pos.x, engine.player.pos.z);
    g.save();
    g.translate(px, py);
    g.rotate(-engine.player.yaw + Math.PI);
    g.fillStyle = "#ff4d5e";
    g.strokeStyle = "#fff";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath();
    g.fill(); g.stroke();
    g.restore();
  });

  const world = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W, sy = ((e.clientY - r.top) / r.height) * H;
    return { x: view.x + (sx - W / 2) / scale, z: view.z + (sy - H / 2) / scale };
  };
  const zoom = (f: number) => setView((v) => ({ ...v, span: Math.max(1500, Math.min(WORLD_HALF * 2.3, v.span * f)) }));
  const distance = () => { const [a, b] = [...pointers.current.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const endPointer = (id: number) => {
    pointers.current.delete(id);
    if (pointers.current.size === 0) { drag.current = null; return; }
    const [remaining] = [...pointers.current.entries()];
    drag.current = { id: remaining[0], start: remaining[1], last: remaining[1], moved: true, pinched: true };
  };
  const found = data.world.discovered.length;
  return (
    <div data-version={version + ready}>
      <div className="ef-map-tools mb-2 flex flex-wrap items-center gap-2 text-xs">
        <button className="btn" onClick={() => zoom(0.6)}>Zoom in</button>
        <button className="btn" onClick={() => zoom(1.7)}>Zoom out</button>
        <button className="btn" onClick={() => setView({ x: engine.player.pos.x, z: engine.player.pos.z, span: 4800 })}>Centre on me</button>
        <button className="btn" onClick={() => setView({ x: 0, z: 0, span: WORLD_HALF * 2.1 })}>Whole world</button>
        <button className="btn" onClick={() => { data.world.markers.splice(0); bump(); }}>Clear markers</button>
        <span className="ml-auto text-slate-300">
          Discovered {found}/{LOCATIONS.length} · Charted {((data.world.explored.length * FOG_CELL * FOG_CELL) / 1e6).toFixed(0)} km² of 4096 · Legends {data.world.bosses.length}/10
        </span>
      </div>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        data-testid="world-map"
        className="ef-map-canvas"
        aria-label="World map; drag to pan, tap to place a marker"
        onWheel={(e) => zoom(e.deltaY > 0 ? 1.35 : 0.74)}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          e.preventDefault();
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
          const point = { x: e.clientX, y: e.clientY };
          pointers.current.set(e.pointerId, point);
          if (pointers.current.size === 1) drag.current = { id: e.pointerId, start: point, last: point, moved: false, pinched: false };
          else if (drag.current) { drag.current.moved = true; drag.current.pinched = true; }
        }}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse") {
            const p = world(e);
            setHover(LOCATIONS.find((l) => data.world.discovered.includes(l.id) && Math.hypot(l.x - p.x, l.z - p.z) < 14 / scale) ?? null);
          }
          if (!pointers.current.has(e.pointerId)) return;
          e.preventDefault();
          const before = distance();
          const point = { x: e.clientX, y: e.clientY };
          pointers.current.set(e.pointerId, point);
          if (pointers.current.size > 1) {
            const after = distance();
            if (before && after) zoom(before / after);
            return;
          }
          const d = drag.current;
          if (!d || d.id !== e.pointerId || d.pinched) return;
          if (Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) > 6) d.moved = true;
          if (d.moved) {
            const dx = e.clientX - d.last.x, dy = e.clientY - d.last.y;
            const r = e.currentTarget.getBoundingClientRect();
            setView((v) => ({ ...v, x: v.x - dx * v.span / r.width, z: v.z - dy * H / r.height * v.span / W }));
          }
          d.last = point;
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          if (d?.id === e.pointerId && !d.moved && !d.pinched && pointers.current.size === 1) {
            const p = world(e);
            data.world.markers.push({ x: p.x, z: p.z, label: "Custom marker" });
            bump();
          }
          endPointer(e.pointerId);
        }}
        onPointerCancel={(e) => endPointer(e.pointerId)}
        onLostPointerCapture={(e) => { if (pointers.current.has(e.pointerId)) endPointer(e.pointerId); }}
      />
      <div className="mt-2 min-h-10 text-xs text-slate-300">
        {hover ? (
          <>
            <b className="text-amber-200">{hover.name}</b> — {tierName(hover) ? `${tierName(hover)}. ` : ""}{hover.description} ({(Math.hypot(hover.x - engine.player.pos.x, hover.z - engine.player.pos.z) / 1000).toFixed(2)} km away)
          </>
        ) : "Drag to pan, scroll or pinch to zoom, click or tap to place a marker. Unexplored land stays hidden."}
      </div>
    </div>
  );
}
