import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service.js';
import { sha256Hex } from '../common/crypto.util.js';
import { IS_PUBLIC_KEY, SKIP_CSRF_KEY } from '../common/auth.decorators.js';

export const SESSION_COOKIE_NAME = 'abhyas_session';
export const CSRF_COOKIE_NAME = 'abhyas_csrf';

@Injectable()
export class SessionAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: unknown }>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (!rawToken || typeof rawToken !== 'string') {
      throw new UnauthorizedException('Authentication required.');
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date()) {
      if (session) {
        await this.prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      }
      throw new UnauthorizedException('Session expired or invalid.');
    }

    // CSRF validation for state-changing HTTP methods
    const method = req.method.toUpperCase();
    const skipCsrf = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!skipCsrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const headerToken = req.headers['x-csrf-token'];
      if (!headerToken || headerToken !== session.csrfToken) {
        throw new ForbiddenException('Invalid or missing CSRF token.');
      }
    }

    req.user = {
      id: session.user.id,
      username: session.user.username,
      displayName: session.user.displayName,
      role: session.user.role,
      sessionId: session.id,
      csrfToken: session.csrfToken,
    };

    // Debounce lastSeenAt updates (> 5 minutes)
    if (Date.now() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
      await this.prisma.session
        .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }

    return true;
  }
}
