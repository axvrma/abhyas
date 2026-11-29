import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { generateRandomToken, sha256Hex } from '../common/crypto.util.js';

@Injectable()
export class AuthService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getAuthStatus(rawCookieToken?: string) {
    const userCount = await this.prisma.user.count();
    const initialized = userCount > 0;
    if (!initialized || !rawCookieToken) {
      return { initialized, authenticated: false, user: null };
    }

    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256Hex(rawCookieToken) },
      include: { user: { include: { preferences: true } } },
    });

    if (!session || session.expiresAt < new Date()) {
      return { initialized, authenticated: false, user: null };
    }

    return {
      initialized,
      authenticated: true,
      csrfToken: session.csrfToken,
      user: {
        id: session.user.id,
        username: session.user.username,
        displayName: session.user.displayName,
        email: session.user.email,
        preferences: session.user.preferences,
      },
    };
  }

  async setupFirstAccount(input: {
    username: string;
    displayName: string;
    password: string;
    email?: string;
    timezone?: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const existing = await this.prisma.user.count();
    if (existing > 0) {
      throw new ConflictException('Abhyas is already initialized. Public registration is disabled.');
    }

    if (input.password.length < 10) {
      throw new BadRequestException('Password must be at least 10 characters long.');
    }

    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    const user = await this.prisma.user.create({
      data: {
        username: input.username.trim().toLowerCase(),
        displayName: input.displayName.trim() || input.username.trim(),
        email: input.email?.trim() || null,
        passwordHash,
        role: 'OWNER',
        preferences: {
          create: {
            timezone: input.timezone || process.env.TZ || 'Asia/Kolkata',
            theme: 'system',
            dailyStudyMinutes: 90,
            selectedPlannerMode: 'GUIDED',
          },
        },
      },
      include: { preferences: true },
    });

    const session = await this.createSession(user.id, input.userAgent, input.ipAddress);
    return {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        preferences: user.preferences,
      },
      ...session,
    };
  }

  async login(input: {
    username: string;
    password: string;
    userAgent?: string;
    ipAddress?: string;
  }) {
    const user = await this.prisma.user.findUnique({
      where: { username: input.username.trim().toLowerCase() },
      include: { preferences: true },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const session = await this.createSession(user.id, input.userAgent, input.ipAddress);
    return {
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        preferences: user.preferences,
      },
      ...session,
    };
  }

  async logout(sessionId: string) {
    await this.prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
  }

  async changePassword(userId: string, currentSessionId: string, currentPassword: string, newPassword: string) {
    if (newPassword.length < 10) {
      throw new BadRequestException('New password must be at least 10 characters long.');
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const ok = await argon2.verify(user.passwordHash, currentPassword);
    if (!ok) {
      throw new UnauthorizedException('Current password is incorrect.');
    }
    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.session.deleteMany({
        where: { userId, id: { not: currentSessionId } },
      }),
    ]);

    return { updated: true };
  }

  private async createSession(userId: string, userAgent?: string, ipAddress?: string) {
    const rawToken = generateRandomToken(32);
    const csrfToken = generateRandomToken(24);
    const ttlHours = Number(process.env.SESSION_TTL_HOURS || 168);
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

    await this.prisma.session.create({
      data: {
        userId,
        tokenHash: sha256Hex(rawToken),
        csrfToken,
        userAgent: userAgent?.slice(0, 250) ?? null,
        ipAddress: ipAddress?.slice(0, 64) ?? null,
        expiresAt,
      },
    });

    return { rawToken, csrfToken, expiresAt };
  }
}
