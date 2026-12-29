import type { Perfume } from './perfume';

export type Phase = keyof Perfume['notes'];

export interface NoteProfile {
  name: string;
  image: string | null;
  representative: boolean;
  intensity: number | null;
  phases: Phase[];
}

export interface Distribution {
  percentages: number[];
  votes: number;
}

export interface PerfumeDetail extends Perfume {
  profile: {
    ingredients: NoteProfile[];
    season: Distribution;
    time: Distribution;
    timeByFamily: boolean;
    weather: Distribution;
  };
}
