// Ritratti originali dei Babbi, disegnati in SVG a partire dai parametri "look".
import { memo } from 'react';
import { getBabbo } from '../engine';
import type { BabboLook } from '../engine';

function shade(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt);
  const g = clamp(((n >> 8) & 0xff) + amt);
  const b = clamp((n & 0xff) + amt);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function Hair({ look }: { look: BabboLook }) {
  if (look.bald) {
    return (
      <g fill={look.hair}>
        <path d="M14 30c0-5 2-8 4-9l1 9z" />
        <path d="M50 30c0-5-2-8-4-9l-1 9z" />
      </g>
    );
  }
  return <path d="M13 31c-1-12 8-20 19-20s20 8 19 20l-4-3c-2-6-8-9-15-9s-13 3-15 9z" fill={look.hair} />;
}

function Hat({ look }: { look: BabboLook }) {
  const c = look.hatColor ?? look.shirt;
  const d = shade(c, -40);
  switch (look.hat) {
    case 'cap':
      return (
        <g>
          <path d="M14 24c0-9 8-14 18-14s18 5 18 14z" fill={c} />
          <path d="M30 22h26c2 0 2 4 0 4H30z" fill={d} />
          <circle cx="32" cy="11" r="2" fill={d} />
        </g>
      );
    case 'santa':
      return (
        <g>
          <path d="M14 24c2-12 10-17 20-16 8 1 13 6 16 12l4 10-6-2c-2-3-4-5-6-6z" fill={c} />
          <rect x="12" y="21" width="40" height="7" rx="3.5" fill="#f5f5f5" />
          <circle cx="54" cy="31" r="4.5" fill="#f5f5f5" />
        </g>
      );
    case 'chef':
      return (
        <g fill="#fafafa" stroke="#d6d6d6" strokeWidth="1">
          <rect x="18" y="15" width="28" height="10" rx="2" />
          <circle cx="22" cy="12" r="7" />
          <circle cx="32" cy="9" r="8" />
          <circle cx="42" cy="12" r="7" />
        </g>
      );
    case 'helmet':
      return (
        <g>
          <path d="M12 26c0-10 9-17 20-17s20 7 20 17z" fill={c} />
          <path d="M20 14l3 8M30 11l1 10M40 13l-2 9" stroke={d} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="10" y="24" width="44" height="4" rx="2" fill={d} />
        </g>
      );
    case 'hardhat':
      return (
        <g>
          <path d="M15 24c0-9 7-15 17-15s17 6 17 15z" fill={c} />
          <rect x="9" y="23" width="46" height="5" rx="2.5" fill={d} />
          <rect x="29" y="9" width="6" height="14" rx="2" fill={shade(c, 25)} />
        </g>
      );
    case 'beanie':
      return (
        <g>
          <path d="M14 26c0-10 8-16 18-16s18 6 18 16z" fill={c} />
          <rect x="13" y="22" width="38" height="7" rx="3" fill={d} />
          <circle cx="32" cy="9" r="4" fill={shade(c, 50)} />
        </g>
      );
    case 'conductor':
      return (
        <g>
          <path d="M13 22c1-7 9-11 19-11s18 4 19 11z" fill={c} />
          <rect x="14" y="20" width="36" height="6" fill={d} />
          <path d="M18 26h28l-3 4H21z" fill="#111" />
          <circle cx="32" cy="17" r="2.6" fill="#ffd54f" />
        </g>
      );
    case 'headphones':
      return (
        <g>
          <path d="M12 32c0-14 9-22 20-22s20 8 20 22" fill="none" stroke={c} strokeWidth="4" />
          <rect x="7" y="28" width="8" height="12" rx="3" fill={c} />
          <rect x="49" y="28" width="8" height="12" rx="3" fill={c} />
        </g>
      );
    case 'visor':
      return (
        <g>
          <rect x="13" y="19" width="38" height="5" rx="2.5" fill={c} stroke="#ccc" />
          <path d="M33 22h22c2 0 2 4 0 4H33z" fill={c} stroke="#ccc" />
        </g>
      );
    case 'band':
      return <rect x="13" y="19" width="38" height="5" rx="2.5" fill={c} />;
    case 'hood':
      return <path d="M9 40c-2-18 8-30 23-30s25 12 23 30l-5-2c1-12-6-20-18-20s-19 8-18 20z" fill={c} />;
    case 'bucket':
      return (
        <g>
          <path d="M18 22c0-8 6-12 14-12s14 4 14 12z" fill={c} />
          <path d="M10 26c4-5 40-5 44 0l-4 2c-6-3-30-3-36 0z" fill={d} />
        </g>
      );
    case 'beret':
      return (
        <g>
          <ellipse cx="30" cy="17" rx="19" ry="7" fill={c} transform="rotate(-8 30 17)" />
          <circle cx="30" cy="10" r="2" fill={c} />
        </g>
      );
    case 'top':
      return (
        <g>
          <rect x="19" y="2" width="26" height="20" rx="2" fill={c} />
          <rect x="19" y="16" width="26" height="4" fill="#b71c1c" />
          <rect x="11" y="21" width="42" height="5" rx="2.5" fill={c} />
        </g>
      );
    default:
      return null;
  }
}

function Beard({ look }: { look: BabboLook }) {
  const c = look.hair;
  switch (look.beard) {
    case 'full':
      return <path d="M15 33c1 13 8 20 17 20s16-7 17-20c-3 4-6 6-9 6-3-2-5-2-8-2s-5 0-8 2c-3 0-6-2-9-6z" fill={c} />;
    case 'mustache':
      return <path d="M24 41c3-3 6-3 8-1 2-2 5-2 8 1-3 1-5 1-8 0-3 1-5 1-8 0z" fill={c} />;
    case 'walrus':
      return <path d="M21 42c3-5 7-5 11-3 4-2 8-2 11 3-2 2-5 2-7 1-2 1-6 1-8 0-2 1-5 1-7-1z" fill={c} />;
    case 'goatee':
      return (
        <g fill={c}>
          <path d="M27 46c2 5 8 5 10 0-3 1-7 1-10 0z" />
          <path d="M26 41c3-2 9-2 12 0-4 1-8 1-12 0z" />
        </g>
      );
    case 'stubble':
      return <path d="M17 36c2 10 8 15 15 15s13-5 15-15c-2 6-8 9-15 9s-13-3-15-9z" fill={c} opacity="0.35" />;
    default:
      return null;
  }
}

function Glasses({ look }: { look: BabboLook }) {
  switch (look.glasses) {
    case 'round':
      return (
        <g fill="none" stroke="#2a2a2a" strokeWidth="1.6">
          <circle cx="25" cy="32" r="5" />
          <circle cx="39" cy="32" r="5" />
          <path d="M30 32h4" />
        </g>
      );
    case 'square':
      return (
        <g fill="none" stroke="#2a2a2a" strokeWidth="1.6">
          <rect x="19.5" y="28" width="11" height="8" rx="1.5" />
          <rect x="33.5" y="28" width="11" height="8" rx="1.5" />
          <path d="M30.5 32h3" />
        </g>
      );
    case 'sun':
      return (
        <g fill="#1b1b1b">
          <rect x="19" y="28.5" width="12" height="7" rx="3" />
          <rect x="33" y="28.5" width="12" height="7" rx="3" />
          <rect x="30" y="30" width="4" height="1.6" />
        </g>
      );
    default:
      return null;
  }
}

export const BabboFace = memo(function BabboFace({
  babboId,
  look: lookProp,
  name,
  size = 48,
  title,
}: {
  babboId?: string;
  /** Aspetto da disegnare direttamente (anteprima dell'editor, Babbi della libreria). */
  look?: BabboLook;
  name?: string;
  size?: number;
  title?: string;
}) {
  const b = lookProp ? null : getBabbo(babboId ?? '');
  const look = lookProp ?? (b as NonNullable<typeof b>).look;
  const skinShadow = shade(look.skin, -28);
  const hidesEyes = look.glasses === 'sun';
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label={title ?? name ?? b?.name ?? 'Babbo'} className="face">
      {title ? <title>{title}</title> : null}
      {look.hat === 'hood' ? <Hat look={look} /> : null}
      <path d="M8 64c2-11 11-16 24-16s22 5 24 16z" fill={look.shirt} />
      <path d="M26 48l6 7 6-7z" fill={shade(look.shirt, -35)} />
      <circle cx="13.5" cy="34" r="4" fill={look.skin} />
      <circle cx="50.5" cy="34" r="4" fill={look.skin} />
      <ellipse cx="32" cy="32" rx="18" ry="19" fill={look.skin} />
      <path d="M32 13c10 0 18 8 18 19 0 10-8 19-18 19 6-4 10-11 10-19S38 17 32 13z" fill={skinShadow} opacity="0.35" />
      <Hair look={look} />
      {!hidesEyes ? (
        <g fill="#2b1d14">
          <ellipse cx="25" cy="32" rx="2" ry="2.4" />
          <ellipse cx="39" cy="32" rx="2" ry="2.4" />
        </g>
      ) : null}
      <path d="M21 26.5c2-1.5 5-1.5 7 0M36 26.5c2-1.5 5-1.5 7 0" stroke={look.hair} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <ellipse cx="32" cy="37" rx="2.6" ry="2.2" fill={skinShadow} />
      <path d="M27 44c3 2.5 7 2.5 10 0" stroke="#7a3b2a" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <Beard look={look} />
      <Glasses look={look} />
      {look.hat !== 'hood' ? <Hat look={look} /> : null}
    </svg>
  );
});
