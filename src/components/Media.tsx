import { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  tone?: string;
}

const TONE_MAP: Record<string, string> = {
  slate: 'bg-sky-100 text-sky-800',
  blue: 'bg-sky-500 text-white',
  amber: 'bg-amber-100 text-amber-800',
  emerald: 'bg-emerald-100 text-emerald-800',
  indigo: 'bg-indigo-100 text-indigo-800',
  rose: 'bg-rose-100 text-rose-800',
};

const SIZE_MAP = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({ src, name, size = 'md', tone = 'blue' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'M')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className={`${SIZE_MAP[size]} rounded-full object-cover object-top shrink-0 border-2 border-white ring-1 ring-sky-200 bg-sky-50`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${SIZE_MAP[size]} ${TONE_MAP[tone] || TONE_MAP.blue} rounded-full flex items-center justify-center font-display font-semibold shrink-0 select-none ring-1 ring-sky-200/80`}
    >
      {initials}
    </div>
  );
}

interface CoverBannerProps {
  src?: string;
  title: string;
  subtitle?: string;
  tone?: string;
  className?: string;
}

const COVER_BG: Record<string, string> = {
  slate: 'from-sky-50 via-sky-100 to-blue-100',
  blue: 'from-sky-100 via-sky-50 to-cyan-100',
  amber: 'from-sky-50 via-white to-amber-50',
  emerald: 'from-sky-50 via-cyan-50 to-emerald-50',
  indigo: 'from-sky-100 via-blue-50 to-indigo-100',
  rose: 'from-sky-50 via-white to-rose-50',
};

export function CoverBanner({
  src,
  title,
  subtitle,
  tone = 'blue',
  className = 'h-48',
}: CoverBannerProps) {
  const [failed, setFailed] = useState(false);

  if (src && !failed) {
    return (
      <div className={`relative w-full overflow-hidden bg-sky-50 ${className}`}>
        <img
          src={src}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-sky-950/30 via-transparent to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-br ${COVER_BG[tone] || COVER_BG.blue} ${className} flex items-end p-6 border-b border-sky-100`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 400 200"
        className="absolute inset-0 w-full h-full opacity-55 pointer-events-none"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <pattern id={`grid-${tone}`} width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(14,165,233,0.16)" strokeWidth="0.8" />
          </pattern>
        </defs>
        <rect width="400" height="200" fill={`url(#grid-${tone})`} />
        <circle cx="330" cy="40" r="92" fill="rgba(56,189,248,0.12)" />
        <circle cx="330" cy="40" r="54" fill="none" stroke="rgba(14,165,233,0.28)" strokeWidth="1" />
      </svg>
      <div className="relative z-10 text-[#0f2744]">
        <p className="font-display font-semibold text-xl leading-tight">{title}</p>
        {subtitle && <p className="text-xs text-sky-700 mt-1">{subtitle}</p>}
      </div>
    </div>
  );
}
