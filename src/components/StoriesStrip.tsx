import React from 'react';
import { Link } from 'react-router-dom';
import { User } from 'lucide-react';
import type { NearbyCandidate } from '../types/nearme';
import { formatApproxDistance } from '../utils/geo';

interface StoriesStripProps {
  items: NearbyCandidate[];
  showDistance?: boolean;
}

export const StoriesStrip: React.FC<StoriesStripProps> = ({ items, showDistance = false }) => {
  if (items.length === 0) return null;

  return (
    <div
      aria-label="Active members"
      className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
    >
      {items.slice(0, 14).map((item) => {
        const { profile, distanceKm } = item;
        const hasVisiblePhoto =
          Boolean(profile.mainPhotoUrl) && profile.mainPhotoVisibility !== 'private';
        return (
          <Link
            key={profile.uid}
            to={`/profile/${profile.uid}`}
            className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group focus:outline-none"
          >
            <span
              className={`relative w-16 h-16 rounded-full p-[2.5px] transition-all duration-200 group-hover:scale-105 group-hover:shadow-[0_8px_20px_-6px_rgba(255,48,92,0.5)] ${
                profile.isOnline
                  ? 'nm-story-ring'
                  : 'bg-zinc-200 dark:bg-zinc-800'
              }`}
            >
              <span className="w-full h-full rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-900 ring-[2.5px] ring-white dark:ring-black flex items-center justify-center">
                {hasVisiblePhoto ? (
                  <img
                    src={profile.mainPhotoUrl}
                    alt={profile.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-6 h-6 text-zinc-400" />
                )}
              </span>
              {profile.isOnline && (
                <span className="absolute bottom-0.5 end-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black nm-online-pulse" />
              )}
            </span>
            <span className="text-[11px] font-medium text-zinc-900 dark:text-zinc-100 truncate w-full text-center leading-tight">
              {profile.displayName.split(' ')[0]}
            </span>
            {showDistance && typeof distanceKm === 'number' && distanceKm > 0 && (
              <span className="text-[10px] text-zinc-400 dark:text-zinc-500 tabular-nums leading-none -mt-0.5">
                {formatApproxDistance(distanceKm)}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
};
