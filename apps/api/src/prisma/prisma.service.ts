import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
    await this.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await this.$queryRawUnsafe('PRAGMA foreign_keys = ON;');
    await this.$queryRawUnsafe('PRAGMA synchronous = NORMAL;');
    await this.$queryRawUnsafe('PRAGMA busy_timeout = 5000;');
    await this.$executeRawUnsafe(`
      CREATE VIRTUAL TABLE IF NOT EXISTS global_search_fts USING fts5(
        entityType,
        entityId,
        title,
        subtitle,
        body,
        tokenize='porter unicode61'
      );
    `);
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async upsertSearchEntry(
    entityType: 'PROBLEM' | 'PATTERN' | 'CONCEPT' | 'NOTE' | 'RESOURCE',
    entityId: string,
    title: string,
    subtitle: string,
    body: string,
  ) {
    await this.$executeRaw`
      DELETE FROM global_search_fts WHERE entityType = ${entityType} AND entityId = ${entityId};
    `;
    await this.$executeRaw`
      INSERT INTO global_search_fts (entityType, entityId, title, subtitle, body)
      VALUES (${entityType}, ${entityId}, ${title}, ${subtitle}, ${body});
    `;
  }

  async querySearch(query: string, limit = 25) {
    const cleaned = query
      .trim()
      .replace(/['"*^()]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map((term) => `${term}*`)
      .join(' ');
    if (!cleaned) return [];
    try {
      return await this.$queryRaw<
        Array<{ entityType: string; entityId: string; title: string; subtitle: string }>
      >`
        SELECT entityType, entityId, title, subtitle
        FROM global_search_fts
        WHERE global_search_fts MATCH ${cleaned}
        ORDER BY rank
        LIMIT ${limit};
      `;
    } catch {
      return [];
    }
  }
}
