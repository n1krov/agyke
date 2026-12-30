'use client';

import React, { useRef } from 'react';
import {
  computePointerSpotlight,
  type AtelierTone,
} from '@/shared/lib/atelier-theme';

interface AtelierSpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  tone?: AtelierTone;
  showBeam?: boolean;
  as?: 'div' | 'section';
  ariaLabel?: string;
}

export const AtelierSpotlightCard: React.FC<AtelierSpotlightCardProps> = ({
  children,
  className = '',
  tone = 'default',
  showBeam = true,
  as = 'div',
  ariaLabel,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const coords = computePointerSpotlight(
      e.clientX,
      e.clientY,
      el.getBoundingClientRect()
    );
    el.style.setProperty('--mx', coords.x);
    el.style.setProperty('--my', coords.y);
  };

  const beamModifier =
    tone === 'positive'
      ? 'atelier-beam-positive'
      : tone === 'negative'
        ? 'atelier-beam-negative'
        : '';

  const content = (
    <>
      {showBeam && (
        <div
          aria-hidden="true"
          className={`atelier-beam ${beamModifier}`.trim()}
        />
      )}
      {children}
    </>
  );

  if (as === 'section') {
    return (
      <section
        ref={ref}
        aria-label={ariaLabel}
        onPointerMove={handlePointerMove}
        className={`relative overflow-hidden atelier-hero-surface ${className}`.trim()}
      >
        {content}
      </section>
    );
  }

  return (
    <div
      ref={ref}
      aria-label={ariaLabel}
      onPointerMove={handlePointerMove}
      className={`relative overflow-hidden atelier-hero-surface ${className}`.trim()}
    >
      {content}
    </div>
  );
};
