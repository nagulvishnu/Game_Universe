import { activatePower, jump, moveLane, pauseGame, releaseJump, resumeGame, slide, startRun } from "./engine";
import { initAudio } from "./audio";
import { useUI } from "../store/ui";

export function bindInput() {
  const down = (e: KeyboardEvent) => {
    const { screen, pauseSettings } = useUI.getState();
    const k = e.code;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(k) && (screen === "playing" || screen === "gameover")) e.preventDefault();
    if (k === "Escape" || k === "KeyP") {
      if (screen === "playing") pauseGame();
      else if (screen === "paused") {
        if (pauseSettings) useUI.getState().setPauseSettings(false);
        else resumeGame();
      } else if (["garage", "upgrades", "missions", "achievements", "stats", "settings"].includes(screen)) useUI.getState().setScreen("menu");
      return;
    }
    if (screen === "gameover" && !e.repeat && (k === "Enter" || k === "KeyR")) return startRun();
    if (screen === "menu" && !e.repeat && k === "Enter") return startRun();
    if (screen !== "playing" || e.repeat) return;
    if (k === "KeyA" || k === "ArrowLeft") moveLane(-1);
    else if (k === "KeyD" || k === "ArrowRight") moveLane(1);
    else if (k === "KeyW" || k === "ArrowUp") jump();
    else if (k === "KeyS" || k === "ArrowDown") slide();
    else if (k === "Space") activatePower();
  };
  const up = (e: KeyboardEvent) => {
    if (e.code === "KeyW" || e.code === "ArrowUp") releaseJump();
  };

  // swipe (touch) or drag (mouse) anywhere on the playfield
  let start: { x: number; y: number; id: number } | null = null;
  const pDown = (e: PointerEvent) => {
    initAudio();
    if ((e.target as HTMLElement).tagName !== "CANVAS") return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const pMove = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 32) return;
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) jump();
    else slide();
    start = null;
  };
  const pUp = () => {
    start = null;
    releaseJump();
  };
  const hide = () => {
    if (document.hidden) pauseGame();
  };

  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("pointerdown", pDown);
  window.addEventListener("pointermove", pMove);
  window.addEventListener("pointerup", pUp);
  window.addEventListener("blur", pauseGame);
  document.addEventListener("visibilitychange", hide);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("pointerdown", pDown);
    window.removeEventListener("pointermove", pMove);
    window.removeEventListener("pointerup", pUp);
    window.removeEventListener("blur", pauseGame);
    document.removeEventListener("visibilitychange", hide);
  };
}
