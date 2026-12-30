'use client';

import React from 'react';
import { Check } from 'lucide-react';

export type BrandEmblemState = 'idle' | 'loading' | 'error' | 'success';

interface AgykeBrandEmblemProps {
  size?: 'sm' | 'lg';
  state?: BrandEmblemState;
  isTyping?: boolean;
  className?: string;
}

export const AgykeBrandEmblem: React.FC<AgykeBrandEmblemProps> = ({
  size = 'sm',
  state = 'idle',
  isTyping = false,
  className = '',
}) => {
  const isSuccess = state === 'success';
  const isError = state === 'error';
  const isLoading = state === 'loading';
  const isLg = size === 'lg';

  const containerTone = isSuccess
    ? 'bg-emerald-600 text-white border-emerald-500/60 dark:bg-emerald-500 dark:text-slate-950'
    : isError
      ? 'bg-rose-600 text-white border-rose-500/60 dark:bg-rose-500 dark:text-white'
      : 'bg-[var(--brand-accent)] text-[var(--canvas)] border-[var(--border-hairline)]';

  const outerClass = isLg ? 'w-16 h-16' : 'w-9 h-9';
  const innerClass = isLg
    ? `w-12 h-12 rounded-2xl ${isSuccess ? 'scale-105' : ''}`
    : 'w-8 h-8 rounded-xl';
  const orbitClass = isLg ? 'rounded-[20px]' : 'rounded-[13px]';
  const haloClass = isLg
    ? 'inset-1 rounded-2xl blur-md'
    : 'inset-0.5 rounded-xl blur-[6px]';
  const iconClass = isLg ? 'w-6 h-6' : 'w-4 h-4';

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${outerClass} ${className}`}
    >
      {/* Orbital Loading Ring */}
      {isLoading && (
        <span
          aria-hidden="true"
          className={`login-orbit-ring absolute inset-0 border-2 border-transparent border-t-[var(--plan-inv)] border-r-[var(--plan-inv)]/40 ${orbitClass}`}
        />
      )}

      {/* Success Unlock Ripple */}
      {isSuccess && isLg && (
        <span
          aria-hidden="true"
          className="login-unlock-ripple absolute inset-1 rounded-2xl border-2 border-emerald-500"
        />
      )}

      {/* Subtle Ambient Halo */}
      <span
        aria-hidden="true"
        className={`absolute transition-colors duration-300 ${haloClass} ${
          isSuccess
            ? 'bg-emerald-500/35'
            : isError
              ? 'bg-rose-500/30'
              : isLg
                ? 'bg-[var(--plan-inv)]/15'
                : 'bg-[var(--plan-inv)]/10 opacity-75'
        }`}
      />

      {/* Core Emblem Squircle */}
      <div
        className={`relative border flex items-center justify-center shadow-sm transition-all duration-300 ${innerClass} ${containerTone}`}
      >
        {isSuccess ? (
          <Check className={`${iconClass} login-dot-pop`} strokeWidth={2.4} />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className={iconClass}
            fill="none"
            stroke="currentColor"
            strokeWidth={isLg ? '1.9' : '2'}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3v18" />
            <path d="M7.5 21h9" />
            <g className={isTyping || isLoading ? 'login-scale-level' : 'login-scale-sway'}>
              <path d="M3.5 7.5h17" />
              <path d="m19.5 7.5 2.4 6.2a4 4 0 0 1-4.8 0z" />
              <path d="m4.5 7.5 2.4 6.2a4 4 0 0 1-4.8 0z" />
            </g>
          </svg>
        )}
      </div>
    </div>
  );
};
