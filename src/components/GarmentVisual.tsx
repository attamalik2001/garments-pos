import { useState } from 'react';
import { GarmentCategory } from '../types';
import { resolveAssetUrl } from '../lib/validation';

interface GarmentVisualProps {
  imageUrl?: string;
  name: string;
  category: GarmentCategory;
  color: string;
  className?: string;
  compact?: boolean;
}

function getSwatchColor(colorName: string): string {
  const c = colorName.toLowerCase();
  if (c.includes('olive') || c.includes('moss') || c.includes('green')) return '#4d5b44';
  if (c.includes('navy') || c.includes('indigo') || c.includes('midnight')) return '#1e293b';
  if (c.includes('slate') || c.includes('blue')) return '#47657d';
  if (c.includes('charcoal') || c.includes('ink') || c.includes('black')) return '#334155';
  if (c.includes('stone') || c.includes('oat') || c.includes('ecru') || c.includes('khaki'))
    return '#b5a895';
  if (c.includes('white') || c.includes('ivory')) return '#e2e8f0';
  if (c.includes('rust') || c.includes('crimson') || c.includes('red')) return '#991b1b';
  if (c.includes('camel') || c.includes('tan') || c.includes('brown')) return '#926c4c';
  return '#475569';
}

function GarmentFlatSvg({
  category,
  color,
  compact,
}: {
  category: GarmentCategory;
  color: string;
  compact?: boolean;
}) {
  const stroke = getSwatchColor(color);
  const fill = stroke === '#e2e8f0' ? '#ffffff' : `${stroke}18`;
  const sizeClass = compact ? 'w-7 h-7' : 'w-20 h-20';

  if (category === 'Bottoms') {
    return (
      <svg viewBox="0 0 80 80" fill="none" className={sizeClass} aria-hidden="true">
        <path
          d="M24 14H56L60 66H44L40 36L36 66H20L24 14Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <line x1="24" y1="21" x2="56" y2="21" stroke={stroke} strokeWidth="1.6" />
        <line x1="40" y1="14" x2="40" y2="29" stroke={stroke} strokeWidth="1.6" />
      </svg>
    );
  }

  if (category === 'Outerwear') {
    return (
      <svg viewBox="0 0 80 80" fill="none" className={sizeClass} aria-hidden="true">
        <path
          d="M28 16L14 26L19 62H29V34V64H51V34V62H61L66 26L52 16L45 22H35L28 16Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <line x1="40" y1="22" x2="40" y2="64" stroke={stroke} strokeWidth="1.8" />
        <rect x="44" y="34" width="6" height="7" rx="1" stroke={stroke} strokeWidth="1.4" />
      </svg>
    );
  }

  if (category === 'Dresses') {
    return (
      <svg viewBox="0 0 80 80" fill="none" className={sizeClass} aria-hidden="true">
        <path
          d="M31 14H49L54 28L47 36L58 66H22L33 36L26 28L31 14Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <line x1="31" y1="36" x2="49" y2="36" stroke={stroke} strokeWidth="1.8" />
      </svg>
    );
  }

  if (category === 'Accessories') {
    return (
      <svg viewBox="0 0 80 80" fill="none" className={sizeClass} aria-hidden="true">
        <path
          d="M22 46C22 31 30 22 40 22C50 22 58 31 58 46V56H22V46Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <rect
          x="19"
          y="48"
          width="42"
          height="11"
          rx="3"
          fill="#ffffff"
          stroke={stroke}
          strokeWidth="2.2"
        />
        <line x1="30" y1="48" x2="30" y2="59" stroke={stroke} strokeWidth="1.4" />
        <line x1="40" y1="48" x2="40" y2="59" stroke={stroke} strokeWidth="1.4" />
        <line x1="50" y1="48" x2="50" y2="59" stroke={stroke} strokeWidth="1.4" />
      </svg>
    );
  }

  // Tops default
  return (
    <svg viewBox="0 0 80 80" fill="none" className={sizeClass} aria-hidden="true">
      <path
        d="M28 16L13 28L21 38L27 33V64H53V33L59 38L67 28L52 16C48 21 32 21 28 16Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <rect x="42" y="34" width="7" height="8" rx="1" stroke={stroke} strokeWidth="1.5" />
    </svg>
  );
}

export function GarmentVisual({
  imageUrl,
  name,
  category,
  color,
  className = '',
  compact = false,
}: GarmentVisualProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#dfe3e7] ${className}`}>
        <img
          src={resolveAssetUrl(imageUrl)}
          alt={`${name} in ${color}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#eceff2] ${className}`}
    >
      <GarmentFlatSvg category={category} color={color} compact={compact} />
      {!compact && (
        <span className="mt-2 max-w-[85%] truncate text-[11px] font-medium tracking-wide text-slate-500">
          {color}
        </span>
      )}
    </div>
  );
}
