export const LOGIN_PIN_SLOTS = 6;

export type LoginVisualState = 'idle' | 'loading' | 'error' | 'success';

export type PinIndicatorTone = 'idle' | 'active' | 'error' | 'success';

export interface PinValidationResult {
  valid: boolean;
  value: string;
  error: string | null;
}

export interface PinIndicatorState {
  filledCount: number;
  overflowCount: number;
  activeSlotIndex: number | null;
  tone: PinIndicatorTone;
  slots: boolean[];
}

export function validateLoginPinInput(raw: string): PinValidationResult {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      value: '',
      error: 'Ingresá tu PIN o contraseña de acceso.',
    };
  }
  return {
    valid: true,
    value: trimmed,
    error: null,
  };
}

export function getPinIndicatorState(
  pin: string,
  state: LoginVisualState
): PinIndicatorState {
  const length = pin.length;
  const filledCount = Math.min(length, LOGIN_PIN_SLOTS);
  const overflowCount = Math.max(0, length - LOGIN_PIN_SLOTS);
  const activeSlotIndex = length > 0 ? filledCount - 1 : null;

  let tone: PinIndicatorTone;
  if (state === 'error') {
    tone = 'error';
  } else if (state === 'success') {
    tone = 'success';
  } else if (length > 0) {
    tone = 'active';
  } else {
    tone = 'idle';
  }

  const slots = Array.from({ length: LOGIN_PIN_SLOTS }, (_, idx) => idx < filledCount);

  return {
    filledCount,
    overflowCount,
    activeSlotIndex,
    tone,
    slots,
  };
}
