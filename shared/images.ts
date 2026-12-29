import { families, type Perfume } from './perfume';

export function illustration(perfume: Pick<Perfume,'families'>) {
  const index = families.indexOf(perfume.families[0]);
  return '/img/family-' + (index < 0 ? 1 : index) + '.webp';
}
