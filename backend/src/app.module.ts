import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { SettingsModule } from './settings/settings.module';
import { GalleriesModule } from './galleries/galleries.module';
import { PhotosModule } from './photos/photos.module';
import { StorageModule } from './storage/storage.module';
import { PaymentsModule } from './payments/payments.module';
import { JobsModule } from './jobs/jobs.module';
import { PrismaModule } from './prisma/prisma.module';
import { EmailModule } from './email/email.module';
import { ImageProcessingModule } from './image-processing/image-processing.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    /*
     * Limitation de débit. Il n'y en avait aucune : le mot de passe d'une
     * galerie (souvent court, choisi par un photographe) et le mot de passe
     * d'un compte pouvaient être essayés sans fin, et l'envoi de photos
     * pouvait saturer le stockage sans contrepartie.
     *
     * Deux paliers : un plafond général large, qui ne gêne personne en usage
     * normal, et des plafonds serrés posés route par route sur les points
     * d'authentification (voir les décorateurs @Throttle des contrôleurs).
     */
    ThrottlerModule.forRoot([
      { name: 'court', ttl: 10_000, limit: 50 },
      { name: 'long', ttl: 60_000, limit: 300 },
    ]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    UsersModule,
    SettingsModule,
    GalleriesModule,
    PhotosModule,
    StorageModule,
    PaymentsModule,
    JobsModule,
    EmailModule,
    ImageProcessingModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
