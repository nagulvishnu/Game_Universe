import React from 'react';
import type { WeaponId } from '../game/data';

export const WEAPON_SHORT: Record<WeaponId, string> = {
  knife: 'Knife',
  axe: 'Fire Axe',
  pistol: 'M9',
  smg: 'Vector',
  ar: 'AK-47',
  shotgun: 'M1887',
  sniper: 'AWM',
  lmg: 'M60',
  burst: 'FAMAS',
  revolver: 'Magnum',
};

export const WeaponIcon: React.FC<{ id: WeaponId; className?: string }> = ({ id, className = 'w-12 h-6' }) => {
  switch (id) {
    case 'knife':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M10 18L26 18L28 11L30 25L32 15L66 13L73 16L62 21L32 21L26 18Z" fill="currentColor" opacity="0.92" />
          <rect x="9" y="15" width="17" height="6" rx="2" fill="currentColor" />
        </svg>
      );
    case 'axe':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <rect x="10" y="14" width="56" height="4" rx="2" fill="currentColor" opacity="0.85" />
          <path d="M50 7L67 6C71 11 71 21 66 27L52 22L54 16L46 11L50 7Z" fill="currentColor" />
        </svg>
      );
    case 'pistol':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M20 9H58V15H44L41 16L36 27H26L30 16H20V9Z" fill="currentColor" />
          <rect x="44" y="15" width="11" height="3" rx="1" fill="currentColor" opacity="0.7" />
        </svg>
      );
    case 'revolver':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M18 11L23 8H39V10H64V14H42L38 17L31 27H22L27 17L18 11Z" fill="currentColor" />
          <rect x="30" y="10" width="10" height="7" rx="1.5" fill="currentColor" opacity="0.65" />
        </svg>
      );
    case 'smg':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M10 12H23V10H54V13H70V16H55L51 22H45L42 29H37L40 19H33L30 26H24L27 17H13V20H9V12Z" fill="currentColor" />
          <rect x="34" y="6" width="11" height="4" rx="1" fill="currentColor" opacity="0.8" />
        </svg>
      );
    case 'ar':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M6 14L20 12H54L69 12V15H55L52 17H44L48 28L42 29L37 17H30L27 25H21L24 17L6 19V14Z" fill="currentColor" />
          <rect x="65" y="9" width="3" height="4" fill="currentColor" />
        </svg>
      );
    case 'shotgun':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M6 17L22 13H73V15.5H59V18H44V16.5H27L19 23H7V17Z" fill="currentColor" />
        </svg>
      );
    case 'sniper':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M4 14H22L26 12H52V13.5H76V15.5H52V17H43V23H36V17H29L26 24H20L22 18H4V14Z" fill="currentColor" />
          <path d="M27 7H48L46 10.5H29L27 7Z" fill="currentColor" opacity="0.9" />
          <path d="M56 16L61 23H58L54 16H56Z" fill="currentColor" opacity="0.7" />
        </svg>
      );
    case 'lmg':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M5 13H21V10H54V12.5H74V15.5H54V18H45V26H33V18H28L25 25H19L22 18H5V13Z" fill="currentColor" />
          <rect x="33" y="7" width="12" height="3" rx="1" fill="currentColor" opacity="0.75" />
        </svg>
      );
    case 'burst':
      return (
        <svg viewBox="0 0 80 32" fill="none" className={className}>
          <path d="M8 12H22V8H54V12H68V15H56V17H40L37 25H31L33 17H23L21 26H14L16 18H8V12ZM26 10.5V12H50V10.5H26Z" fill="currentColor" fillRule="evenodd" />
        </svg>
      );
  }
};
