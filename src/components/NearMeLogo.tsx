import React from 'react';

export const NearMeLogo: React.FC<{ size?: number; showWordmark?: boolean }> = ({
  size = 28,
  showWordmark = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id="nearme-brand-grad"
            x1="8"
            y1="56"
            x2="56"
            y2="8"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#F59E0B" />
            <stop offset="50%" stopColor="#FF305C" />
            <stop offset="100%" stopColor="#C026D3" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="18" fill="url(#nearme-brand-grad)" />
        <path
          d="M32 47.5C32 47.5 16 37 16 25.5C16 20 20.4 16 25.5 16C28.6 16 30.8 17.6 32 19.4C33.2 17.6 35.4 16 38.5 16C43.6 16 48 20 48 25.5C48 37 32 47.5 32 47.5Z"
          stroke="#FFFFFF"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="27.5" r="3.6" fill="#FFFFFF" />
      </svg>
      {showWordmark && (
        <span className="font-display text-[19px] font-extrabold tracking-tight text-zinc-950 dark:text-white leading-none">
          NearMe
        </span>
      )}
    </span>
  );
};

export const NearMeSpinner: React.FC<{ label?: string }> = ({ label }) => (
  <div
    className="flex flex-col items-center justify-center gap-3 py-12"
    role="status"
    aria-live="polite"
  >
    <div className="relative h-9 w-9">
      <div className="absolute inset-0 rounded-full border-2 border-zinc-200 dark:border-zinc-800" />
      <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#FF305C] animate-spin" />
    </div>
    {label && <p className="text-xs text-zinc-500 dark:text-zinc-400">{label}</p>}
  </div>
);
