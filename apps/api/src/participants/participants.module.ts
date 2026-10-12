import { Global, Module } from '@nestjs/common';
import { ConsentGuard } from './consent.guard.js';
import { MeController } from './me.controller.js';

@Global()
@Module({ controllers: [MeController], providers: [ConsentGuard], exports: [ConsentGuard] })
export class ParticipantsModule {}
