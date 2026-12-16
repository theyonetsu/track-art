import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { HealthController } from './health.controller';

/**
 * Test de câblage. Il ne vérifie aucune règle métier : il vérifie que
 * l'application se monte. Une dépendance oubliée dans un module Nest ne se voit
 * ni au typage ni à la compilation — elle ne se voit qu'au démarrage, c'est-à-dire
 * en production. La base est remplacée par un double : rien ne se connecte.
 */
describe('AppModule', () => {
  it('se monte entièrement, limitation de débit comprise', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $connect: jest.fn(), $disconnect: jest.fn(), $queryRaw: jest.fn(), $transaction: jest.fn() })
      .compile();

    // Le guard global n'est instancié qu'au démarrage du serveur ; ce qui se
    // vérifie ici, c'est que ses dépendances existent bien dans le contexte.
    expect(moduleRef.get(ThrottlerStorage, { strict: false })).toBeDefined();
    expect(moduleRef.get(HealthController, { strict: false })).toBeInstanceOf(HealthController);
    await moduleRef.close();
  });
});
