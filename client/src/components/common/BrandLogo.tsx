interface BrandLogoProps {
  compact?: boolean;
  dark?: boolean;
}

export function BrandLogo({ compact = false, dark = false }: BrandLogoProps) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1677E8] shadow-sm">
        <svg viewBox="0 0 32 32" className="h-5 w-5" fill="none" aria-hidden="true">
          <path
            d="M16 5L6 26h4.6l2.1-4.8h6.6l2.1 4.8H26L16 5zm-1.6 12.2L16 13.4l1.6 3.8h-3.2z"
            fill="white"
          />
          <circle cx="24" cy="8" r="2.2" fill="#93C5FD" />
        </svg>
      </div>
      {!compact && (
        <span
          className={`text-lg font-bold tracking-tight ${
            dark ? 'text-white' : 'text-[#172033]'
          }`}
        >
          AIRecruit<span className={dark ? 'text-blue-300' : 'text-[#1677E8]'}>360</span>
        </span>
      )}
    </div>
  );
}
