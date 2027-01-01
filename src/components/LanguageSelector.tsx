import React from 'react';
import { Globe } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { LanguageCode } from '../types/nearme';
import { SUPPORTED_LANGUAGES } from '../utils/localization';

export const LanguageSelector: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { language, changeLanguage } = useApp();

  return (
    <label className="inline-flex items-center gap-1.5 min-w-0 max-w-full text-xs font-medium text-zinc-600 dark:text-zinc-400">
      <Globe className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" aria-hidden="true" />
      <span className="sr-only">Language</span>
      <select
        aria-label="Language"
        value={language}
        onChange={(e) => changeLanguage(e.target.value as LanguageCode)}
        className={`bg-transparent border border-zinc-200 dark:border-zinc-800 rounded-xl px-2 py-1.5 text-xs text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#FF305C] transition-colors hover:border-zinc-300 dark:hover:border-zinc-700 ${
          compact ? 'max-w-[92px] sm:max-w-[116px]' : 'max-w-full'
        }`}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option
            key={lang.code}
            value={lang.code}
            className="bg-white text-zinc-900 dark:bg-zinc-950 dark:text-white"
          >
            {lang.nativeName}
          </option>
        ))}
      </select>
    </label>
  );
};
