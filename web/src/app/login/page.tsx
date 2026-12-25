'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Lock,
  LockOpen,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  Check,
  ShieldCheck,
} from 'lucide-react';
import { ThemeToggle } from '../../components/ThemeToggle';
import {
  validateLoginPinInput,
  getPinIndicatorState,
  type LoginVisualState,
} from '@/shared/lib/login-ui';

const SHAKE_DURATION_MS = 400;
const SUCCESS_REDIRECT_DELAY_MS = 520;

function AgykeScaleEmblem({
  visualState,
  isTyping,
}: {
  visualState: LoginVisualState;
  isTyping: boolean;
}) {
  const isSuccess = visualState === 'success';
  const isError = visualState === 'error';
  const isLoading = visualState === 'loading';

  const containerTone = isSuccess
    ? 'bg-emerald-600 text-white border-emerald-500/60 dark:bg-emerald-500 dark:text-slate-950'
    : isError
      ? 'bg-rose-600 text-white border-rose-500/60 dark:bg-rose-500 dark:text-white'
      : 'bg-[var(--brand-accent)] text-[var(--canvas)] border-[var(--border-hairline)]';

  return (
    <div className="relative flex items-center justify-center w-16 h-16">
      {/* Orbital Loading Ring */}
      {isLoading && (
        <span
          aria-hidden="true"
          className="login-orbit-ring absolute inset-0 rounded-[20px] border-2 border-transparent border-t-[var(--plan-inv)] border-r-[var(--plan-inv)]/40"
        />
      )}

      {/* Success Unlock Ripple */}
      {isSuccess && (
        <span
          aria-hidden="true"
          className="login-unlock-ripple absolute inset-1 rounded-2xl border-2 border-emerald-500"
        />
      )}

      {/* Subtle Ambient Halo */}
      <span
        aria-hidden="true"
        className={`absolute inset-1 rounded-2xl blur-md transition-colors duration-300 ${
          isSuccess
            ? 'bg-emerald-500/35'
            : isError
              ? 'bg-rose-500/30'
              : 'bg-[var(--plan-inv)]/15'
        }`}
      />

      {/* Core Emblem Squircle */}
      <div
        className={`relative w-12 h-12 rounded-2xl border flex items-center justify-center shadow-sm transition-all duration-300 ${containerTone} ${
          isSuccess ? 'scale-105' : ''
        }`}
      >
        {isSuccess ? (
          <Check className="w-6 h-6 login-dot-pop" strokeWidth={2.4} />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="w-6 h-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {/* Central pillar & base */}
            <path d="M12 3v18" />
            <path d="M7.5 21h9" />
            {/* Animated balance beam + pans */}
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
}

export default function LoginPage() {
  const router = useRouter();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const shakeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pin, setPin] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visualState, setVisualState] = useState<LoginVisualState>('idle');
  const [shakeCount, setShakeCount] = useState(0);
  const [isShaking, setIsShaking] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  const triggerShake = () => {
    if (shakeTimerRef.current) clearTimeout(shakeTimerRef.current);
    setIsShaking(true);
    setShakeCount((prev) => prev + 1);
    shakeTimerRef.current = setTimeout(() => {
      setIsShaking(false);
    }, SHAKE_DURATION_MS);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (visualState === 'loading' || visualState === 'success') return;

    const validation = validateLoginPinInput(pin);
    if (!validation.valid) {
      setError(validation.error);
      setVisualState('error');
      triggerShake();
      return;
    }

    setError(null);
    setVisualState('loading');

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: validation.value }),
      });

      const data = (await res.json()) as { error?: string };

      if (!res.ok) {
        setError(data.error || 'PIN o contraseña incorrecta.');
        setVisualState('error');
        triggerShake();
        return;
      }

      setVisualState('success');
      redirectTimerRef.current = setTimeout(() => {
        router.push('/');
        router.refresh();
      }, SUCCESS_REDIRECT_DELAY_MS);
    } catch {
      setError('Error de conexión al validar el acceso.');
      setVisualState('error');
      triggerShake();
    }
  };

  const isLoading = visualState === 'loading';
  const isSuccess = visualState === 'success';
  const isError = visualState === 'error';
  const indicator = getPinIndicatorState(pin, visualState);
  const errorId = 'login-pin-error';

  return (
    <main className="min-h-[100dvh] bg-[var(--canvas)] text-[var(--text-primary)] relative overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6 transition-colors duration-300">
      {/* Kinetic Architectural Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="login-dot-grid absolute inset-0" />
        <div
          className={`absolute -top-32 -left-24 w-[32rem] h-[32rem] rounded-full transition-opacity duration-500 ${
            isError ? 'login-aura-error' : 'login-aura-a'
          }`}
        />
        <div
          className={`absolute -bottom-36 -right-24 w-[34rem] h-[34rem] rounded-full transition-opacity duration-500 ${
            isSuccess ? 'opacity-100' : 'opacity-90'
          } login-aura-b`}
        />
      </div>

      {/* Top Bar with Session Pill & Theme Toggle */}
      <header className="fixed top-0 inset-x-0 z-20 pt-safe px-4 sm:px-6 flex items-center justify-between">
        <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface)]/80 backdrop-blur-md text-[11px] font-mono text-[var(--text-secondary)]">
          <span
            aria-hidden="true"
            className="w-1.5 h-1.5 rounded-full bg-emerald-500 login-status-pulse"
          />
          <span className="hidden sm:inline">Sesión cifrada · HMAC-SHA256</span>
          <span className="sm:hidden">Cifrado</span>
        </div>

        <ThemeToggle variant="responsive" />
      </header>

      {/* Main Kinetic Card */}
      <div
        key={isShaking ? `shake-${shakeCount}` : 'stable'}
        className={`relative z-10 w-full max-w-[400px] ${
          isShaking ? 'animate-shake' : ''
        } ${isSuccess ? 'scale-[1.015] transition-transform duration-500' : ''}`}
      >
        <div
          ref={cardRef}
          onPointerMove={handleCardPointerMove}
          className={`login-card-surface login-enter relative rounded-3xl p-7 sm:p-8 overflow-hidden ${
            isError
              ? 'border-rose-500/60 dark:border-rose-500/50'
              : isSuccess
                ? 'border-emerald-500/60 dark:border-emerald-400/50'
                : ''
          }`}
        >
          {/* Hairline Top Light Beam */}
          <div aria-hidden="true" className="login-beam" />

          {/* Header & Animated Emblem */}
          <div className="login-enter-1 flex flex-col items-center text-center">
            <AgykeScaleEmblem
              visualState={visualState}
              isTyping={pin.length > 0 && isFocused}
            />

            <div className="mt-3 flex items-center justify-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight font-mono text-[var(--text-primary)]">
                Agyke
              </h1>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                Privado
              </span>
            </div>

            <p className="mt-1.5 text-xs font-mono text-[var(--text-muted)]">
              {isSuccess
                ? 'Identidad verificada. Abriendo tu panel...'
                : 'Control inteligente de gastos compartidos'}
            </p>
          </div>

          {/* Accessible Login Form */}
          <form onSubmit={handleSubmit} noValidate className="mt-7 space-y-5">
            <div className="login-enter-2">
              <div className="flex items-center justify-between mb-2">
                <label
                  htmlFor="login-pin"
                  className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  PIN o contraseña
                </label>
                <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                  {pin.length === 0
                    ? 'Acceso requerido'
                    : `${pin.length} ${pin.length === 1 ? 'carácter' : 'caracteres'}`}
                </span>
              </div>

              <div className="relative group">
                <span
                  aria-hidden="true"
                  className={`absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200 ${
                    isSuccess
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isError
                        ? 'text-rose-500'
                        : isFocused
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-muted)]'
                  }`}
                >
                  {isSuccess ? (
                    <LockOpen className="w-4 h-4 login-dot-pop" strokeWidth={1.85} />
                  ) : (
                    <Lock className="w-4 h-4" strokeWidth={1.85} />
                  )}
                </span>

                <input
                  id="login-pin"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    if (error || visualState === 'error') {
                      setError(null);
                      setVisualState('idle');
                    }
                  }}
                  onFocus={() => setIsFocused(true)}
                  onBlur={() => setIsFocused(false)}
                  placeholder="Ingresá tu clave"
                  autoFocus
                  disabled={isLoading || isSuccess}
                  aria-invalid={isError}
                  aria-describedby={error ? errorId : undefined}
                  className={`w-full h-11 pl-10 pr-11 rounded-xl bg-[var(--surface-subtle)]/90 border text-sm font-mono text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-4 transition-all duration-200 tabular-nums disabled:opacity-70 ${
                    isError
                      ? 'border-rose-500/70 focus:border-rose-500 focus:ring-rose-500/15'
                      : isSuccess
                        ? 'border-emerald-500/70 focus:ring-emerald-500/15'
                        : 'border-[var(--border-hairline)] hover:border-[var(--border-hover)] focus:border-[var(--text-primary)] focus:ring-[var(--plan-inv)]/12'
                  }`}
                />

                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isLoading || isSuccess}
                  aria-label={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer disabled:opacity-40"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" strokeWidth={1.75} />
                  ) : (
                    <Eye className="w-4 h-4" strokeWidth={1.75} />
                  )}
                </button>
              </div>

              {/* Kinetic PIN Slot Meter */}
              <div
                aria-hidden="true"
                className="mt-3 flex items-center justify-center gap-1.5 min-h-[16px]"
              >
                {indicator.slots.map((filled, idx) => {
                  const isNewest = idx === indicator.activeSlotIndex;
                  const slotColor =
                    indicator.tone === 'error' && filled
                      ? 'bg-rose-500'
                      : indicator.tone === 'success' && filled
                        ? 'bg-emerald-500'
                        : filled
                          ? 'bg-[var(--text-primary)]'
                          : 'bg-[var(--border-hover)]/70';

                  return (
                    <span
                      key={idx}
                      className={`h-1.5 rounded-full transition-all duration-200 ${slotColor} ${
                        filled ? 'w-5' : 'w-1.5'
                      } ${isNewest && filled ? 'login-dot-pop' : ''}`}
                    />
                  );
                })}
                {indicator.overflowCount > 0 && (
                  <span className="ml-1 text-[10px] font-mono font-semibold text-[var(--text-secondary)] tabular-nums login-dot-pop">
                    +{indicator.overflowCount}
                  </span>
                )}
              </div>
            </div>

            {/* Semantic Error Alert */}
            {error && (
              <div
                id={errorId}
                role="alert"
                aria-live="polite"
                className="login-error-in p-3 rounded-xl border border-[var(--color-negative-border)] bg-[var(--color-negative-bg)] text-[var(--color-negative)] text-xs font-mono flex items-center gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.85} />
                <span>{error}</span>
              </div>
            )}

            {/* Primary CTA with Shimmer & Unlock Feedback */}
            <div className="login-enter-3">
              <button
                type="submit"
                disabled={isLoading || isSuccess}
                className={`login-btn-shimmer group w-full h-11 px-4 rounded-xl text-xs font-mono font-semibold tracking-wide flex items-center justify-center gap-2 transition-all duration-200 active:scale-[0.99] cursor-pointer shadow-xs disabled:cursor-default ${
                  isSuccess
                    ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950'
                    : 'bg-[var(--brand-accent)] text-[var(--canvas)] hover:opacity-92 disabled:opacity-75'
                }`}
              >
                {isLoading ? (
                  <>
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                    <span>Validando acceso...</span>
                  </>
                ) : isSuccess ? (
                  <>
                    <Check className="w-4 h-4 login-dot-pop" strokeWidth={2.4} />
                    <span>Acceso concedido</span>
                  </>
                ) : (
                  <>
                    <span>Desbloquear panel</span>
                    <ArrowRight
                      className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                      strokeWidth={2}
                    />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Editorial Footer Strip */}
          <div className="login-enter-4 mt-7 pt-4 border-t border-[var(--border-hairline)] flex items-center justify-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
            <span>Cookie HttpOnly · 30 días de sesión</span>
          </div>
        </div>
      </div>
    </main>
  );
}
