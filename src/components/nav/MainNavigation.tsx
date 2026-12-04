"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useSettings } from "@/components/providers/SettingsProvider";
import { useUI } from "@/components/providers/UIProvider";
import { useGames } from "@/components/providers/GamesProvider";
import { searchGames } from "@/games/registry/registry";
import { useFullscreen } from "@/utils/hooks";
import { GlobalSearch } from "@/components/nav/GlobalSearch";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore Games" },
  { href: "/categories", label: "Categories" },
  { href: "/about", label: "About" },
] as const;

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      {on ? (
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      ) : (
        <path d="m16 9 5 6m0-6-5 6" />
      )}
    </svg>
  );
}

function ExpandIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      {active ? (
        <path d="M9 3v6H3M15 21v-6h6M3 15h6V21M21 9h-6V3" />
      ) : (
        <path d="M3 9V4h5M21 15v5h-5M14 3h7v7M10 21H3v-7" />
      )}
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden>
      <circle cx="12" cy="12" r="3.2" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  );
}

/**
 * The site navigation: brand, primary links, command search, sound, settings and fullscreen.
 */
export function MainNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const { settings, setAudio } = useSettings();
  const { settingsOpen, setSettingsOpen, launch, openDetails, lastGameId, favorites } = useUI();
  const { games } = useGames();
  const { supported: fsSupported, active: fullscreen } = useFullscreen();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const inGame = pathname?.startsWith("/game/") ?? false;

  // Global Cmd+K / Ctrl+K (or `/` outside text inputs) opens the command palette.
  useEffect(() => {
    if (inGame) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
        return;
      }
      if (e.key === "/" && !searchOpen && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
          return;
        }
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [inGame, searchOpen]);

  // Subtle frosted glass transition when scrolling past the top edge.
  useEffect(() => {
    if (inGame) return;
    const onScroll = () => setScrolled(window.scrollY > 18);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [inGame]);

  const toggleFullscreen = () => {
    if (!fsSupported) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  };

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/" || pathname === "/universe";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // Game routes render their own fullscreen launcher chrome — the hub nav must
  // not sit on top of the game's own header.
  if (inGame) return null;

  return (
    <header className="gu-nav" data-scrolled={scrolled ? "true" : "false"}>
      <Link href="/" className="gu-nav__brand" aria-label="Game Universe — home">
        <span className="gu-nav__mark" aria-hidden>
          <svg width="13" height="14" viewBox="0 0 13 14" fill="none">
            <path d="M12 7 1 0.5v13L12 7v-0.5Z" fill="currentColor" />
          </svg>
        </span>
        <span className="gu-nav__wordmark">
          Game <span className="gu-nav__wordmark-accent">Universe</span>
        </span>
      </Link>

      <nav aria-label="Primary" className="gu-nav__links">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="gu-navlink"
            aria-current={isActive(l.href) ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {l.label}
          </Link>
        ))}
      </nav>

      <div className="gu-nav__tools">
        <button
          type="button"
          className="gu-nav__search-trigger"
          aria-label="Search games"
          aria-expanded={searchOpen}
          onClick={() => setSearchOpen((o) => !o)}
          data-testid="nav-search"
        >
          <SearchIcon />
          <span className="gu-nav__search-label" aria-hidden>
            Search
          </span>
          <kbd className="gu-nav__search-kbd" aria-hidden>
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          className="gu-iconbtn"
          aria-label={settings.audio ? "Turn sound off" : "Turn sound on"}
          aria-pressed={settings.audio}
          onClick={() => setAudio(!settings.audio)}
          data-testid="nav-sound"
          title={settings.audio ? "Mute ambient audio" : "Enable ambient audio"}
        >
          <SpeakerIcon on={settings.audio} />
        </button>

        <button
          type="button"
          className="gu-iconbtn gu-iconbtn--wide"
          aria-label="Open settings"
          aria-pressed={settingsOpen}
          onClick={() => setSettingsOpen(!settingsOpen)}
          data-testid="nav-settings"
          title="Settings"
        >
          <GearIcon />
        </button>

        <button
          type="button"
          className="gu-iconbtn gu-iconbtn--wide"
          aria-label={fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          onClick={toggleFullscreen}
          data-testid="nav-fullscreen"
          title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
        >
          <ExpandIcon active={fullscreen} />
        </button>

        <button
          type="button"
          className="gu-iconbtn gu-nav__menu-btn"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="gu-nav__menu-glyph" data-open={open ? "true" : "false"} aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        </button>
      </div>

      <AnimatePresence>
        {searchOpen && (
          <GlobalSearch
            games={games}
            lastGameId={lastGameId}
            favorites={favorites}
            onClose={() => setSearchOpen(false)}
            onNavigate={(href) => {
              setSearchOpen(false);
              router.push(href);
            }}
            onLaunch={(id, origin) => launch(id, origin)}
            onInspect={(id) => openDetails(id)}
          />
        )}
      </AnimatePresence>

      {open && (
        <nav
          id="mobile-menu"
          ref={menuRef}
          aria-label="Mobile"
          className="gu-nav__mobile gu-panel"
        >
          {LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className="gu-navlink gu-nav__mobile-link"
              aria-current={isActive(l.href) ? "page" : undefined}
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
          <button
            type="button"
            className="gu-navlink gu-nav__mobile-link"
            onClick={() => {
              setOpen(false);
              setSettingsOpen(true);
            }}
          >
            Settings
          </button>
        </nav>
      )}
    </header>
  );
}

export { searchGames };
