export const families = ['Floral', 'Amaderado', 'Cítrico', 'Oriental', 'Fresco', 'Gourmand'] as const;
export type Family = typeof families[number];

export interface Perfume {
  id: string;
  name: string;
  brand: string;
  year: number | null;
  externalId?: string | null;
  image?: string | null;
  photoSource?: string;
  type: string;
  gender: string;
  families: Family[];
  notes: { top: string[]; heart: string[]; base: string[] };
  description: string;
  source: string;
}

export function normalize(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function searchText(perfume: Perfume): string {
  const {name, brand, notes, type, year, families, gender} = perfume;
  return normalize([brand, name, ...Object.values(notes).flat(), type, year, ...families, gender].join(' '));
}
