import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export function BrandLogo({ size = 'md', inverted = false }: BrandLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textClass =
    size === 'sm'
      ? 'text-base font-bold tracking-tight'
      : size === 'lg'
        ? 'text-2xl font-extrabold tracking-tight'
        : 'text-lg font-extrabold tracking-tight';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <rect
          width="36"
          height="36"
          rx="9"
          fill={inverted ? '#2563EB' : '#101828'}
        />
        {/* Classroom doorway frame */}
        <path
          d="M11 27V15.5L18 12L25 15.5V27"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Academic graduation cap roof accent */}
        <path
          d="M8.5 13L18 8.5L27.5 13L18 17.5L8.5 13Z"
          fill="#2563EB"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Doorway schedule grid accent */}
        <path
          d="M15.5 27V20.5H20.5V27"
          stroke="#93C5FD"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-display ${textClass} ${
          inverted ? 'text-white' : 'text-[#101828]'
        }`}
      >
        CLASSORA
      </span>
    </span>
  );
}
