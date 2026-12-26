"use client";
import { game, useUI } from "@/game/state";
import { engineRef } from "./GameApp";

export default function Overlays({ quit, retry, back }: { quit: () => void; retry: () => void; back?: () => void }) {
  const dialogue = useUI((s) => s.dialogue);
  const cine = useUI((s) => s.cinematic);
  const result = useUI((s) => s.result);
  const choices = useUI((s) => s.upgradeChoices);
  const line = dialogue?.lines[dialogue.i];

  return (
    <>
      {cine && (
        <div className="absolute inset-0" onClick={() => engineRef.current?.skipCinematic()}>
          <div className="absolute inset-x-0 top-0 h-[12vh] bg-black" />
          {cine.title && <p className="title-font rise absolute inset-x-0 top-[17vh] text-center text-4xl tracking-[0.2em] text-amber-100 [text-shadow:0_0_28px_#7a40ff,0_2px_8px_#000]">{cine.title}</p>}
          <div className="absolute inset-x-0 bottom-0 flex h-[20vh] flex-col items-center justify-center bg-black px-8">
            <p key={cine.text} className="rise max-w-3xl text-center text-lg leading-relaxed text-slate-100">{cine.text}</p>
            <p className="mt-2 text-xs text-slate-500">Space / click to skip</p>
          </div>
        </div>
      )}
      {line && dialogue && (
        <div className="absolute inset-0 flex items-end justify-center p-6" onClick={() => engineRef.current?.advanceDialogue()}>
          <div className="frame rise w-full max-w-3xl cursor-pointer rounded-lg p-5">
            <p className="title-font mb-1 text-lg text-amber-200">{line.who}</p>
            <p className="min-h-12 leading-relaxed">{line.text}</p>
            <p className="mt-2 text-right text-xs text-slate-400">{dialogue.i + 1}/{dialogue.lines.length} · E / click to continue ▸</p>
          </div>
        </div>
      )}
      {choices && (
        <div className="absolute inset-0 grid place-items-center bg-black/60">
          <div className="text-center">
            <h2 className="title-font mb-4 text-3xl text-amber-100">Choose a Boon</h2>
            <div className="flex gap-4">
              {choices.map((c) => (
                <button key={c.id} className="frame rise w-52 rounded-lg p-5 hover:border-amber-200" onClick={() => engineRef.current?.modes.chooseUpgrade(c.id)}>
                  <p className="title-font text-lg text-amber-200">{c.name}</p>
                  <p className="mt-2 text-sm text-slate-300">{c.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
      {result && (
        <div className={`absolute inset-0 grid place-items-center ${result.kind === "defeat" ? "bg-[#1a0208]/80" : "bg-[#0a0820]/75"}`}>
          <div className="rise max-w-xl px-6 text-center">
            <h2 className={`title-font text-5xl tracking-[0.2em] ${result.kind === "defeat" ? "text-rose-400" : "text-amber-100"}`}>{result.title}</h2>
            <div className="my-5 space-y-1 text-slate-200">{result.lines.map((l, i) => <p key={i}>{l}</p>)}</div>
            <div className="flex justify-center gap-3">
              {result.mode === "story" || result.mode === "explore" ? (
                result.kind === "defeat" ? (
                  <button className="btn" onClick={() => engineRef.current?.respawn()}>Rise at {game.profile.checkpoint.name}</button>
                ) : (
                  <button className="btn" onClick={() => useUI.setState({ result: null })}>Keep exploring</button>
                )
              ) : (
                <button className="btn" onClick={retry}>Play again</button>
              )}
              {back && <button className="btn" onClick={back}>Return to the world</button>}
              <button className="btn" onClick={quit}>Main menu</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
