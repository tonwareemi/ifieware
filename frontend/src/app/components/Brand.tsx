export function BrandMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <g transform="translate(9 7) rotate(-16 23 25)">
        <rect
          x="8"
          y="5"
          width="15"
          height="42"
          rx="7.5"
          fill="currentColor"
          transform="rotate(40 15.5 26)"
        />
        <rect
          x="26"
          y="13"
          width="15"
          height="38"
          rx="7.5"
          fill="currentColor"
          transform="rotate(40 33.5 32)"
        />
        <circle cx="44" cy="10" r="5" fill="#98ae79" />
      </g>
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span
      className={`whitespace-nowrap font-semibold tracking-[-0.045em] ${className}`}
    >
      ifieware<span className="text-[#8fa978]">.</span>
    </span>
  );
}
