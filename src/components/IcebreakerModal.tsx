import React, { useState } from 'react';
import { AlertCircle, MessageCircle, Send, Sparkles, User, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { UserProfile } from '../types/nearme';

interface IcebreakerModalProps {
  target: UserProfile;
  isMatched?: boolean;
  sending?: boolean;
  onClose: () => void;
  onSend: (messageText: string) => Promise<void> | void;
}

export const IcebreakerModal: React.FC<IcebreakerModalProps> = ({
  target,
  isMatched = false,
  sending = false,
  onClose,
  onSend,
}) => {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [localError, setLocalError] = useState('');

  const quickStartersRaw = t('card.quickStarters', { returnObjects: true });
  const quickStarters = Array.isArray(quickStartersRaw)
    ? quickStartersRaw.filter((s): s is string => typeof s === 'string')
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setLocalError('');
    try {
      await onSend(text.trim());
    } catch {
      setLocalError(t('errors.messageFailed'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="icebreaker-title"
    >
      <form
        onSubmit={handleSubmit}
        className="nm-modal-in max-w-md w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 overflow-hidden flex items-center justify-center shrink-0">
              {target.mainPhotoUrl && target.mainPhotoVisibility !== 'private' ? (
                <img
                  src={target.mainPhotoUrl}
                  alt={target.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-6 h-6 text-zinc-400" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="icebreaker-title" className="font-display text-base sm:text-lg font-bold truncate">
                {t('card.icebreakerTitle', { name: target.displayName })}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {target.displayName}, {target.age} · {target.city}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-900/70 rounded-2xl p-3 flex items-start gap-2">
          <MessageCircle className="w-4 h-4 text-[#FF305C] shrink-0 mt-0.5" />
          <span>
            {isMatched
              ? t('card.icebreakerMatchedDesc', { name: target.displayName })
              : t('card.icebreakerDesc', { name: target.displayName })}
          </span>
        </p>

        {quickStarters.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#FF305C]" />
              <span>{t('card.quickStartersLabel')}</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {quickStarters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => setText(starter)}
                  className="text-start px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 hover:bg-[#FF305C]/15 hover:text-[#FF305C] text-xs text-zinc-700 dark:text-zinc-200 transition-colors"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <textarea
            rows={3}
            maxLength={400}
            required
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (localError) setLocalError('');
            }}
            placeholder={t('card.icebreakerPlaceholder')}
            className="w-full px-3.5 py-2.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#FF305C] resize-none"
          />
          <div className="flex justify-end text-[11px] text-zinc-400 tabular-nums">
            {text.length}/400
          </div>
        </div>

        {localError && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-[#FF305C] flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{localError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-medium hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            disabled={!text.trim() || sending}
            className="nm-btn-glow px-5 py-2.5 rounded-xl bg-[#FF305C] hover:bg-[#e11d48] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 rtl:rotate-180" />
            <span>{sending ? t('common.loading') : t('card.sendMessageBtn')}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
