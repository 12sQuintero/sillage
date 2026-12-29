import type { Prisma } from './generated/prisma/client';
import type { Perfume } from '../shared/perfume';
import { productPage } from './photos';

// La API y la exportación estática comparten la misma selección de campos públicos.
export const selection = {
  id:true, externalId:true, image:true, name:true, year:true, type:true, gender:true,
  brand:{select:{name:true}}, families:true, notes:true, description:true, source:true
} satisfies Prisma.PerfumeSelect;

export function present(row: Prisma.PerfumeGetPayload<{select:typeof selection}>): Perfume {
  return {...row, brand:row.brand.name, photoSource:productPage(row.externalId ?? row.id),
    families:row.families as Perfume['families'], notes:row.notes as Perfume['notes']};
}
