'use client';

import { KNOCKOUT_TAB_LOGOS, TOURNAMENT_TAB_LOGOS, type TournamentId } from './pool-data';

// The founder league's white official tournament lettering, as shown on the right of its pop-up
// headers (the same sizes as the roster pop-up). The PGA lettering already carries its seal.
export function FounderPopupLogo({ id, isMobile, align = 'right' }: { id: TournamentId; isMobile: boolean; align?: 'left' | 'right' }) {
  const src = KNOCKOUT_TAB_LOGOS[id] ?? TOURNAMENT_TAB_LOGOS[id];
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      style={{
        ...(isMobile ? {} : { transform: 'scale(1.3)', transformOrigin: `${align} center` }),
        height: id === 'pga' ? 60 : id === 'players' ? 52 : id === 'open' ? 40 : id === 'masters' ? undefined : 36,
        width: id === 'masters' ? 120 : undefined,
        margin: id === 'pga' ? '-12px 0' : id === 'players' ? '-8px 0' : undefined,
        maxWidth: 120,
        objectFit: 'contain',
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
}
