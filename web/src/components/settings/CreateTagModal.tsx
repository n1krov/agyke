'use client';

import React, { useEffect, useState } from 'react';
import { X, Tag as TagIcon, Plus } from 'lucide-react';
import type { Tag, TagColorToken } from '../../types/database';
import { TagBadge, TAG_COLOR_STYLES } from '../TagBadge';
import { VALID_TAG_COLORS } from '../../lib/user-display';

interface CreateTagModalProps {
  onClose: () => void;
  onCreated: (newTag: Tag) => void;
}

export const CreateTagModal: React.FC<CreateTagModalProps> = ({
  onClose,
  onCreated,
}) => {
  const [name, setName] = useState<string>('');
  const [color, setColor] = useState<TagColorToken>('indigo');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmed,
          color,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo crear la etiqueta.');
      }

      const createdTag: Tag = data.tag;
      onCreated(createdTag);
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Error al crear la etiqueta.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 dark:bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Crear nueva etiqueta"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl atelier-modal-surface atelier-modal-in overflow-hidden flex flex-col"
      >
        <div aria-hidden="true" className="atelier-beam" />
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
              <TagIcon className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-sm font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                Nueva Etiqueta
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Se agregará al catálogo y se seleccionará en esta tarjeta
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Cerrar modal"
            className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-mono">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="modal-tag-name"
              className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]"
            >
              Nombre de la etiqueta *
            </label>
            <input
              id="modal-tag-name"
              type="text"
              autoFocus
              required
              maxLength={28}
              placeholder="Ej: Supermercado, Delivery, Servicios..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm font-mono text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Color semántico ({TAG_COLOR_STYLES[color].label})
              </span>
              <TagBadge name={name.trim() || 'etiqueta'} color={color} size="sm" />
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              {VALID_TAG_COLORS.map((colorKey) => {
                const active = color === colorKey;
                return (
                  <button
                    key={colorKey}
                    type="button"
                    onClick={() => setColor(colorKey)}
                    className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all cursor-pointer ${
                      active
                        ? 'scale-110 border-[var(--text-primary)] ring-2 ring-[var(--text-primary)]/20'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                    title={TAG_COLOR_STYLES[colorKey].label}
                  >
                    <span
                      className={`w-4.5 h-4.5 rounded-full ${TAG_COLOR_STYLES[colorKey].dot}`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !name.trim()}
              className="atelier-btn-shimmer inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>{submitting ? 'Creando...' : 'Crear y seleccionar'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
