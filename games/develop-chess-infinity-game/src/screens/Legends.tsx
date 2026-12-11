import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Board } from "../chess/Board";
import { MASTERPIECES } from "../chess/data";
import { GM_RIVALS } from "../chess/levels";
import { START_FEN, trackPieces } from "../chess/rules";
import type { Color } from "../chess/rules";
import { useStore } from "../chess/store";
import type { GameConfig } from "../chess/useGame";
import { TopBar } from "../components/ui";

export function Legends({ back, start }: { back: () => void; start: (c: GameConfig) => void }) {
  const s = useStore((st) => st.settings);
  const [tab, setTab] = useState<"rivals" | "masterpieces">("rivals");
  const [selectedRival, setSelectedRival] = useState(GM_RIVALS[0].id);
  const [playColor, setPlayColor] = useState<Color>("w");
  const [clockMode, setClockMode] = useState<"none" | "5+3" | "10+0">("none");

  const [gameIdx, setGameIdx] = useState(0);
  const [ply, setPly] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  const mp = MASTERPIECES[gameIdx];
  const parsed = useMemo(() => {
    const c = new Chess();
    for (const m of mp.moves) c.move(m);
    return c.history({ verbose: true });
  }, [mp]);

  useEffect(() => {
    setPly(0);
    setAutoPlay(false);
  }, [gameIdx]);

  useEffect(() => {
    if (!autoPlay || tab !== "masterpieces") return;
    const id = setInterval(() => {
      setPly((p) => {
        if (p >= parsed.length) {
          setAutoPlay(false);
          return p;
        }
        return p + 1;
      });
    }, 1100);
    return () => clearInterval(id);
  }, [autoPlay, parsed.length, tab]);

  const shown = parsed.slice(0, ply);
  const pieces = useMemo(() => trackPieces(START_FEN, shown), [shown.length, gameIdx]); // eslint-disable-line react-hooks/exhaustive-deps
  const last = shown[shown.length - 1] ?? null;

  const challengeRival = (rivalId: string) => {
    const r = GM_RIVALS.find((x) => x.id === rivalId) ?? GM_RIVALS[0];
    const clock =
      clockMode === "5+3" ? { base: 300, inc: 3 } : clockMode === "10+0" ? { base: 600, inc: 0 } : null;
    start({
      kind: "ai",
      opponent: "ai",
      aiLevel: r.aiLevel,
      rivalId: r.id,
      humanColor: playColor,
      clock,
      names: playColor === "w" ? { w: "You", b: `${r.avatar} ${r.name}` } : { w: `${r.avatar} ${r.name}`, b: "You" },
    });
  };

  const playFromPosition = () => {
    const c = new Chess();
    for (let i = 0; i < ply; i++) c.move(parsed[i].san);
    if (c.isGameOver()) c.undo();
    const humanColor: Color = c.turn();
    start({
      kind: "ai",
      opponent: "ai",
      aiLevel: 4,
      rivalId: "morphy",
      humanColor,
      clock: null,
      startFen: c.fen(),
      names: humanColor === "w" ? { w: "You", b: "🎩 Master Sparring" } : { w: "🎩 Master Sparring", b: "You" },
    });
  };

  const activeRival = GM_RIVALS.find((x) => x.id === selectedRival) ?? GM_RIVALS[0];

  return (
    <div>
      <TopBar title="Hall of Legends" onBack={back} />
      <div className="ci-page" style={{ maxWidth: 1060 }}>
        <div className="ci-tabs" style={{ marginBottom: 18 }}>
          <button className={`ci-opt ${tab === "rivals" ? "on" : ""}`} onClick={() => setTab("rivals")}>
            👑 Grandmaster Rivals ({GM_RIVALS.length})
          </button>
          <button className={`ci-opt ${tab === "masterpieces" ? "on" : ""}`} onClick={() => setTab("masterpieces")}>
            📜 Immortal Masterpieces ({MASTERPIECES.length})
          </button>
        </div>

        {tab === "rivals" ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 18 }}>
            <div style={{ display: "grid", gap: 10 }}>
              {GM_RIVALS.map((r) => (
                <button
                  key={r.id}
                  className={`ci-glass ci-panel ${selectedRival === r.id ? "on" : ""}`}
                  style={{
                    textAlign: "left",
                    padding: "14px 16px",
                    cursor: "pointer",
                    borderColor: selectedRival === r.id ? "var(--accent)" : undefined,
                  }}
                  onClick={() => setSelectedRival(r.id)}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <span style={{ fontSize: "1.65rem" }}>{r.avatar}</span>
                      <div>
                        <b style={{ fontSize: "1.02rem" }}>{r.name}</b>
                        <div className="ci-muted" style={{ fontSize: ".78rem" }}>{r.title} · {r.era}</div>
                      </div>
                    </div>
                    <span className="ci-badge">{r.elo}</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="ci-glass ci-panel" style={{ padding: 22, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                  <div style={{ fontSize: "2.7rem" }}>{activeRival.avatar}</div>
                  <div>
                    <h2 className="ci-serif" style={{ margin: 0, fontSize: "1.75rem" }}>{activeRival.name}</h2>
                    <div className="ci-muted">{activeRival.title} · Level {activeRival.aiLevel} ({activeRival.elo})</div>
                  </div>
                </div>
                <p style={{ marginTop: 14, lineHeight: 1.55 }}>{activeRival.bio}</p>
                <blockquote
                  style={{
                    margin: "14px 0",
                    padding: "10px 14px",
                    borderLeft: "3px solid var(--accent)",
                    background: "rgba(255,255,255,.04)",
                    fontStyle: "italic",
                  }}
                >
                  “{activeRival.quotes.greeting}”
                </blockquote>
                <div className="ci-muted" style={{ fontSize: ".85rem" }}>
                  <b>Style:</b> {activeRival.style} · <b>Repertoire:</b> {activeRival.signatureOpening}
                </div>

                <div className="ci-field" style={{ marginTop: 16 }}>
                  <div className="ci-label">Play as</div>
                  <div className="ci-seg">
                    <button className={`ci-opt ${playColor === "w" ? "on" : ""}`} onClick={() => setPlayColor("w")}>♔ White</button>
                    <button className={`ci-opt ${playColor === "b" ? "on" : ""}`} onClick={() => setPlayColor("b")}>♚ Black</button>
                  </div>
                </div>
                <div className="ci-field">
                  <div className="ci-label">Time Control</div>
                  <div className="ci-seg">
                    <button className={`ci-opt ${clockMode === "none" ? "on" : ""}`} onClick={() => setClockMode("none")}>Classical (Untimed)</button>
                    <button className={`ci-opt ${clockMode === "5+3" ? "on" : ""}`} onClick={() => setClockMode("5+3")}>Blitz 5+3</button>
                    <button className={`ci-opt ${clockMode === "10+0" ? "on" : ""}`} onClick={() => setClockMode("10+0")}>Rapid 10+0</button>
                  </div>
                </div>
              </div>

              <button className="ci-btn primary block" style={{ marginTop: 14, padding: ".9rem", fontSize: "1.05rem" }} onClick={() => challengeRival(activeRival.id)}>
                ⚔ Challenge {activeRival.name}
              </button>
            </div>
          </div>
        ) : (
          <div className="ci-game-main" style={{ paddingTop: 0 }}>
            <div className="ci-board-col">
              <Board
                pieces={pieces}
                orientation="w"
                theme={s.boardTheme}
                pieceStyle={s.pieceStyle}
                showCoords={s.coords}
                animations={s.animations}
                lastMove={last ? { from: last.from, to: last.to } : null}
                interactiveColor={null}
              />
            </div>
            <aside className="ci-side">
              <div className="ci-glass ci-panel">
                <div className="ci-seg" style={{ marginBottom: 12 }}>
                  {MASTERPIECES.map((m, idx) => (
                    <button key={m.id} className={`ci-opt ${gameIdx === idx ? "on" : ""}`} onClick={() => setGameIdx(idx)}>
                      {m.year} · {m.title.replace("The ", "")}
                    </button>
                  ))}
                </div>
                <h3 className="ci-serif" style={{ margin: "4px 0" }}>{mp.title} ({mp.year})</h3>
                <div className="ci-muted" style={{ fontSize: ".82rem" }}>{mp.players} · {mp.venue} · {mp.eco}</div>
                <p style={{ fontSize: ".9rem", lineHeight: 1.5, marginTop: 10 }}>{mp.story}</p>
                {ply >= mp.keyPly && (
                  <div style={{ padding: "8px 12px", borderLeft: "3px solid var(--accent)", background: "rgba(255,255,255,.05)", fontSize: ".85rem" }}>
                    <b>Masterstroke:</b> {mp.keyNote}
                  </div>
                )}
              </div>

              <div className="ci-glass ci-panel">
                <div className="ci-navrow">
                  <button className="ci-btn sm" onClick={() => setPly(0)} disabled={ply === 0}>⏮</button>
                  <button className="ci-btn sm" onClick={() => setPly((p) => Math.max(0, p - 1))} disabled={ply === 0}>◀</button>
                  <button className="ci-btn sm primary" onClick={() => setAutoPlay((a) => !a)}>{autoPlay ? "⏸ Pause" : "▶ Auto"}</button>
                  <button className="ci-btn sm" onClick={() => setPly((p) => Math.min(parsed.length, p + 1))} disabled={ply >= parsed.length}>▶</button>
                  <button className="ci-btn sm" onClick={() => setPly(parsed.length)} disabled={ply >= parsed.length}>⏭</button>
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                  <button className="ci-btn sm" onClick={() => setPly(mp.keyPly)}>★ Jump to Sacrifice</button>
                  <button className="ci-btn sm" onClick={playFromPosition}>⚔ Play This Position vs AI</button>
                </div>
                <div className="ci-muted" style={{ marginTop: 10, fontSize: ".82rem" }}>
                  Ply {ply} / {parsed.length} {last ? `· Last move: ${last.san}` : "· Starting position"}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
