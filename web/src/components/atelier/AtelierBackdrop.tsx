'use client';

import React from 'react';
import type { AtelierTone } from '@/shared/lib/atelier-theme';

interface AtelierBackdropProps {
  variant?: 'app' | 'login';
  tone?: AtelierTone;
  isSuccess?: boolean;
}

export const AtelierBackdrop: React.FC<AtelierBackdropProps> = ({
  variant = 'app',
  tone = 'default',
  isSuccess = false,
}) => {
  const isLogin = variant === 'login';
  const gridClass = isLogin ? 'atelier-dot-grid-centered' : 'atelier-dot-grid-app';
  const primaryAuraClass =
    tone === 'negative'
      ? 'atelier-aura-negative'
      : tone === 'positive'
        ? 'atelier-aura-positive'
        : 'atelier-aura-a';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className={`${gridClass} absolute inset-0`} />
      <div
        className={`absolute -top-32 -left-24 w-[32rem] h-[32rem] rounded-full transition-opacity duration-500 ${primaryAuraClass} ${
          isLogin ? 'opacity-100' : 'opacity-60 dark:opacity-70'
        }`}
      />
      <div
        className={`absolute -bottom-36 -right-24 w-[34rem] h-[34rem] rounded-full transition-opacity duration-500 atelier-aura-b ${
          isLogin
            ? isSuccess
              ? 'opacity-100'
              : 'opacity-90'
            : 'opacity-50 dark:opacity-65'
        }`}
      />
    </div>
  );
};
