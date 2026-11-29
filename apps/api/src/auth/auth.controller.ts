import { Body, Controller, Get, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service.js';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from './session.guard.js';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  SkipCsrf,
} from '../common/auth.decorators.js';

class SetupDto {
  @IsString()
  @MinLength(2)
  username!: string;

  @IsString()
  @MinLength(2)
  displayName!: string;

  @IsString()
  @MinLength(10)
  password!: string;

  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  timezone?: string;
}

class LoginDto {
  @IsString()
  username!: string;

  @IsString()
  password!: string;
}

class ChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(10)
  newPassword!: string;
}

@ApiTags('Auth')
@Controller('api/auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Public()
  @Get('status')
  async status(@Req() req: Request) {
    return this.authService.getAuthStatus(req.cookies?.[SESSION_COOKIE_NAME]);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('setup')
  async setup(
    @Body() dto: SetupDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.setupFirstAccount({
      ...dto,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setAuthCookies(res, req, result.rawToken, result.csrfToken, result.expiresAt);
    return { user: result.user, csrfToken: result.csrfToken };
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login({
      ...dto,
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setAuthCookies(res, req, result.rawToken, result.csrfToken, result.expiresAt);
    return { user: result.user, csrfToken: result.csrfToken };
  }

  @Post('logout')
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(user.sessionId);
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
    return { loggedOut: true };
  }

  @Post('change-password')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(
      user.id,
      user.sessionId,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  private setAuthCookies(
    res: Response,
    req: Request,
    rawToken: string,
    csrfToken: string,
    expiresAt: Date,
  ) {
    const isSecure =
      process.env.COOKIE_SECURE === 'true' ||
      req.secure ||
      req.headers['x-forwarded-proto'] === 'https';

    res.cookie(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      expires: expiresAt,
    });

    res.cookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isSecure,
      path: '/',
      expires: expiresAt,
    });
  }
}
