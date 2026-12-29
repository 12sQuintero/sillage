import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Perfume } from '../shared/perfume';
import type { Distribution, PerfumeDetail, Phase } from '../shared/profile';
import ingredients from './ingredients.json';

type Review = {
  family?: string;
  seasons: number[] | null;
  day: number[] | null;
  weights: Record<string,number>;
};
type Original = {seasons?: string[]; occasions?: string[]; family?:string};

const photos = new Map<string, (string|number)[]>(Object.entries(ingredients));
const reviews: Record<string, Review> = JSON.parse(readFileSync(
  resolve(__dirname, '../../../backend/reviews.json'), 'utf8'
));

const phases: Phase[] = ['top','heart','base'];
const sum = (values: number[]) => values.reduce((a,b)=>a+b,0);
const dayByFamily = new Map<string,number[]>();
for (const {family,day} of Object.values(reviews)) {
  if (!family || !day || !sum(day)) continue;
  const counts = dayByFamily.get(family) ?? [0,0];
  dayByFamily.set(family,[counts[0]+day[0],counts[1]+day[1]]);
}

// Reparte las unidades de redondeo entre los restos mayores para sumar 100.
function distribution(counts: number[] | null | undefined, estimates: number[]): Distribution {
  const votes = counts ? sum(counts) : 0;
  const values = counts && votes ? counts : estimates;
  const total = sum(values);
  if (!total) return {votes:0, percentages:[]};
  const exact = values.map(value => 100*value/total);
  const percentages = exact.map(Math.floor);
  const order = exact.map((value,i)=>({i,rest:value-percentages[i]})).sort((a,b)=>b.rest-a.rest);
  for (const {i} of order.slice(0,100-sum(percentages))) percentages[i]++;
  return {votes, percentages};
}

export function detail(perfume: Perfume, source: unknown): PerfumeDetail {
  const raw = source as Original | null;
  const review = reviews[perfume.externalId ?? perfume.id];
  const season = distribution(review?.seasons, ['spring','summer','autumn','winter']
    .map(name => Number(raw?.seasons?.includes(name))));
  const occasions = raw?.occasions ?? [];
  const tags = [
    occasions.filter(v=>v==='daytime'||v==='office').length,
    occasions.filter(v=>v==='evening'||v==='date night').length
  ];
  const familyCounts = !review?.day?.some(Boolean) && !sum(tags) && raw?.family
    ? dayByFamily.get(raw.family) : undefined;
  const time = distribution(review?.day, familyCounts ?? tags);
  // Indicador térmico. Primavera y otoño cuentan como una sola franja templada.
  const [spring,summer,autumn,winter] = review?.seasons?.some(Boolean)
    ? review.seasons : season.percentages;
  const weather = distribution(null,season.percentages.length ? [winter,(spring+autumn)/2,summer] : []);
  const names = new Set(phases.flatMap(phase=>perfume.notes[phase]));
  const ingredients = [...names].map(name=>{
    const photo = photos.get(name);
    return {
      name,
      image: photo ? '/api/ingredients/'+photo[0]+'.jpg' : null,
      representative: photo?.[2]===1,
      intensity: review?.weights[name] ?? null,
      phases: phases.filter(phase=>perfume.notes[phase].includes(name))
    };
  });
  return {...perfume, profile:{ingredients, season, time, weather, timeByFamily:!!familyCounts}};
}
