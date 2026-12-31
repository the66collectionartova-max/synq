import { useState } from 'react';

const LOGO_SRC = '/assets/aistudio/Doubao_de28d815-3b61-4a25-b0a9-ca9083d331e7_ca75e38f.png';

interface SynqLogoProps {
  variant?: 'mark' | 'full';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
}

export function SynqLogo({
  variant = 'mark',
  size = 'md',
  showWordmark = false,
  className = '',
}: SynqLogoProps) {
  const [failed, setFailed] = useState(false);

  if (variant === 'full') {
    const widthClass =
      size === 'lg' ? 'w-56 sm:w-64' : size === 'sm' ? 'w-32' : 'w-44';

    return (
      <div className={`inline-flex items-center justify-center ${className}`}>
        {!failed ? (
          <img
            src={LOGO_SRC}
            alt="Synq — Sync Together"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className={`${widthClass} h-auto object-contain select-none`}
          />
        ) : (
          <div className="flex flex-col items-center gap-2">
            <FallbackMark className="w-16 h-16" />
            <div className="text-center">
              <div className="font-display text-3xl font-bold tracking-tight text-[#F4F6FB]">
                Synq
              </div>
              <div className="text-[11px] font-medium tracking-[0.28em] text-[#9AA5BC] uppercase">
                Sync Together
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const boxSize =
    size === 'lg' ? 'w-12 h-12 rounded-xl' : size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      <div className={`${boxSize} overflow-hidden bg-[#07090F] border border-[#1C2438] flex items-center justify-center shrink-0`}>
        {!failed ? (
          <img
            src={LOGO_SRC}
            alt="Synq"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover object-[50%_26%] scale-[1.42] select-none"
          />
        ) : (
          <FallbackMark className="w-3/4 h-3/4" />
        )}
      </div>
      {showWordmark && (
        <div className="leading-none">
          <div className="font-display text-lg font-bold tracking-tight text-[#F4F6FB] whitespace-nowrap">
            Synq
          </div>
          <div className="text-[10px] font-medium tracking-[0.2em] text-[#68738B] uppercase whitespace-nowrap mt-0.5">
            Sync Together
          </div>
        </div>
      )}
    </div>
  );
}

function FallbackMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="32" cy="11" r="6" stroke="#1C58F2" strokeWidth="4.5" />
      <circle cx="17" cy="26" r="6" stroke="#1C58F2" strokeWidth="4.5" />
      <circle cx="47" cy="26" r="6" stroke="#1C58F2" strokeWidth="4.5" />
      <path d="M22.5 22L27.5 15.5M41.5 22L36.5 15.5M23 26H41M32 17V39M20 31.5L28 40M44 31.5L36 40" stroke="#1C58F2" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="44" r="5" fill="#1C58F2" />
      <path d="M29 48L32 57L35 48" fill="#1C58F2" />
    </svg>
  );
}
