import { makeProfile, type Profile } from './profile';

export type PresetId = 'bowl' | 'mug' | 'vase' | 'jar' | 'budVase';

export interface Preset {
  id: PresetId;
  name: string;
  profile: Profile;
}

// Seven control points each, foot to lip. Heights are fractions of the total.
export const PRESETS: readonly Preset[] = [
  {
    id: 'bowl',
    name: 'Bowl',
    profile: makeProfile(130, [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1], [44, 62, 94, 116, 130, 138, 142]),
  },
  {
    id: 'mug',
    name: 'Mug',
    profile: makeProfile(200, [0, 0.08, 0.25, 0.5, 0.75, 0.92, 1], [58, 66, 68, 67, 67, 66, 67]),
  },
  {
    id: 'vase',
    name: 'Vase',
    profile: makeProfile(330, [0, 0.18, 0.36, 0.58, 0.78, 0.92, 1], [52, 90, 102, 74, 40, 38, 60]),
  },
  {
    id: 'jar',
    name: 'Jar',
    profile: makeProfile(250, [0, 0.16, 0.38, 0.6, 0.8, 0.93, 1], [60, 100, 120, 116, 88, 64, 70]),
  },
  {
    id: 'budVase',
    name: 'Bud vase',
    profile: makeProfile(250, [0, 0.14, 0.3, 0.5, 0.72, 0.9, 1], [34, 58, 62, 40, 16, 13, 22]),
  },
];

export function getPreset(id: PresetId): Preset {
  const p = PRESETS.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown preset ${id}`);
  return p;
}
