import type { Track } from '@cleartech/shared';

// short names for tight spaces like table cells and filter chips
export const TRACK_SHORT: Record<Track, string> = {
  DSA: 'DSA',
  COMPLEXITY: 'Complexity',
  OOD: 'OOD',
  SYSTEMS: 'Systems',
};

// one colour per topic, set in index.css
export const TRACK_CLASS: Record<Track, string> = {
  DSA: 't-dsa',
  COMPLEXITY: 't-cpx',
  OOD: 't-ood',
  SYSTEMS: 't-sys',
};
