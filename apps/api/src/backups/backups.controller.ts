import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import type { Response } from 'express';
import { createReadStream, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { AuthenticatedUser, CurrentUser } from '../common/auth.decorators.js';
import { BackupsService } from './backups.service.js';

class CreateBackupDto {
  @IsOptional()
  @IsString()
  notes?: string;
}

class RestoreBackupDto {
  @IsString()
  confirmText!: string;
}

@ApiTags('Backups')
@Controller('api/backups')
export class BackupsController {
  constructor(@Inject(BackupsService) private readonly backupsService: BackupsService) {}

  @Get()
  async listBackups() {
    return this.backupsService.listBackups();
  }

  @Post()
  async createBackup(@Body() dto: CreateBackupDto, @CurrentUser() user: AuthenticatedUser) {
    return this.backupsService.createBackup(user.id, 'MANUAL', dto.notes);
  }

  @Post(':id/verify')
  async verify(@Param('id') id: string) {
    const { records } = await this.backupsService.listBackups();
    const rec = records.find((r) => r.id === id);
    if (!rec) throw new NotFoundException('Backup record not found.');
    return this.backupsService.verifyBackupFile(rec.filePath);
  }

  @Get(':id/download')
  async download(@Param('id') id: string, @Res() res: Response) {
    const { records } = await this.backupsService.listBackups();
    const rec = records.find((r) => r.id === id);
    if (!rec) throw new NotFoundException('Backup record not found.');
    const safeName = basename(rec.filename);
    const full = resolve(this.backupsService.getBackupDir(), safeName);
    if (!existsSync(full)) throw new NotFoundException('Backup file missing on disk.');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    createReadStream(full).pipe(res);
  }

  @Post(':id/restore')
  async restore(
    @Param('id') id: string,
    @Body() dto: RestoreBackupDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    try {
      return await this.backupsService.restoreFromBackup(id, user.id, dto.confirmText);
    } catch (err) {
      throw new BadRequestException(err instanceof Error ? err.message : 'Restore failed.');
    }
  }
}
