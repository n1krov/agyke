export type AtelierTone = 'default' | 'positive' | 'negative';
export type AtelierEmblemState = 'idle' | 'loading' | 'error' | 'success';

export interface SpotlightRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface PointerSpotlightCoords {
  x: string;
  y: string;
}

export function resolveBalanceAtelierTone(netBalance: number): AtelierTone {
  if (!Number.isFinite(netBalance) || netBalance === 0) {
    return 'default';
  }
  return netBalance > 0 ? 'positive' : 'negative';
}

export function computePointerSpotlight(
  clientX: number,
  clientY: number,
  rect: SpotlightRect
): PointerSpotlightCoords {
  const maxWidth = Math.max(0, rect.width);
  const maxHeight = Math.max(0, rect.height);
  const rawX = clientX - rect.left;
  const rawY = clientY - rect.top;
  const clampedX = Math.min(maxWidth, Math.max(0, Number.isFinite(rawX) ? rawX : 0));
  const clampedY = Math.min(maxHeight, Math.max(0, Number.isFinite(rawY) ? rawY : 0));

  return {
    x: `${Math.round(clampedX)}px`,
    y: `${Math.round(clampedY)}px`,
  };
}

export function getAtelierStaggerClass(index: number): string {
  if (!Number.isFinite(index) || index <= 0) {
    return 'atelier-enter';
  }
  const step = Math.min(4, Math.floor(index));
  return `atelier-enter-${step}`;
}
