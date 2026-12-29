import 'reflect-metadata';
import { BadRequestException, Controller, Get, Header, Module, NotFoundException, Param, Query, Redirect } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { detail } from './profile';
import { normalize, Perfume } from '../shared/perfume';
import { PrismaService } from './prisma.service';
import type { Prisma } from './generated/prisma/client';
import { productPage, sources } from './photos';

const selection = {
  id:true, externalId:true, image:true, name:true, year:true, type:true, gender:true,
  brand:{select:{name:true}}, families:true, notes:true, description:true, source:true
} satisfies Prisma.PerfumeSelect;

function present(row: Prisma.PerfumeGetPayload<{select:typeof selection}>): Perfume {
  return {...row, brand:row.brand.name, photoSource:productPage(row.externalId ?? row.id),
    families:row.families as Perfume['families'], notes:row.notes as Perfume['notes']};
}

function integer(value: unknown, min:number, max:number) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || +value < min || +value > max)
    throw new BadRequestException('Parámetros de paginación incorrectos');
  return +value;
}

@Controller('api/perfumes')
class PerfumeController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  @Header('Link', '<https://10ml.com/perfume-api>; rel="author"; title="10ML Fragrance Index"')
  async list(@Query('q') q = '', @Query('limit') limit?: string, @Query('offset') offset?: string) {
    if (typeof q !== 'string' || q.length > 200) throw new BadRequestException('Búsqueda incorrecta');
    const terms = normalize(q).split(' ').filter(Boolean);
    const items = await this.db.perfume.findMany({
      select:selection,
      where:{AND:terms.map(term=>({searchText:{contains:term}}))},
      orderBy:[{position:'asc'},{id:'asc'}],
      take:integer(limit,1,500), skip:integer(offset,0,10000000)
    });
    return items.map(present);
  }

  @Get(':id')
  async find(@Param('id') id: string) {
    const result = await this.db.perfume.findUnique({where:{id},select:{...selection,original:true}});
    if (!result) throw new NotFoundException('Perfume no encontrado');
    const {original,...perfume} = result;
    return detail(present(perfume),original);
  }
}

@Controller('api/photos')
class PhotoController {
  // Si el archivo aún no está en la caché local, sirve la referencia del proveedor.
  @Get(':file')
  @Redirect()
  external(@Param('file') file:string) {
    const url = sources.get(file);
    if (!url) throw new NotFoundException('Foto desconocida');
    return {url, statusCode:302};
  }
}

@Controller('perfume')
class PageController {
  @Get(':id')
  @Header('Content-Type','text/html; charset=utf-8')
  index() {
    return readFile(resolve(__dirname,'../../web/browser/index.html'),'utf8');
  }
}

@Module({ controllers: [PerfumeController, PhotoController, PageController], providers:[PrismaService] })
class AppModule {}

export async function createApp() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableShutdownHooks();
  app.useStaticAssets(resolve(__dirname, '../../../.cache/ingredients'), {
    prefix:'/api/ingredients/', maxAge:'30d', index:false, redirect:false
  });
  app.useStaticAssets(resolve(__dirname, '../../../.cache/photos'), {
    prefix:'/api/photos/', maxAge:'7d', index:false, redirect:false
  });
  app.useStaticAssets(resolve(__dirname, '../../web/browser'));
  return app;
}
