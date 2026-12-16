import { Module } from '@nestjs/common';
import { SettingsService } from './settings.service';
import { SettingsController, PolicyController } from './settings.controller';
import { EmailModule } from '../email/email.module';

@Module({ imports: [EmailModule], providers: [SettingsService], controllers: [SettingsController, PolicyController], exports: [SettingsService] })
export class SettingsModule {}
