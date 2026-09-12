import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request, Response } from 'express';
import { User } from '../users/models/user.entity';

export type JwtTyp = 'access_token' | 'refresh_token';
type JwtPayload = { sub: string; sid: string; typ: JwtTyp };

@Injectable()
export class AuthService {
  constructor(private jwtService: JwtService) {}
  async signAccessToken(user: User, sessionId: string) {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        sid: sessionId,
        typ: process.env.AUTH_COOKIE_NAME,
      } as JwtPayload,
      { expiresIn: '15m' },
    );
  }

  async signRefreshToken(user: User, sessionId: string) {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        sid: sessionId,
        typ: process.env.AUTH_REFRESH_COOKIE_NAME,
      } as JwtPayload,
      { expiresIn: '30d' },
    );
  }

  setAuthCookies(res: Response, access: string, refresh: string) {
    const accessCookieName = process.env.AUTH_COOKIE_NAME ?? 'access_token';
    const refreshCookieName =
      process.env.AUTH_REFRESH_COOKIE_NAME ?? 'refresh_token';
    const base = {
      httpOnly: true,
      sameSite: 'lax' as const,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    };
    res.cookie(accessCookieName, access, {
      ...base,
      maxAge: 15 * 60 * 1000,
    });
    res.cookie(refreshCookieName, refresh, {
      ...base,
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30d
    });
  }

  clearAuthCookies(res: Response) {
    res.clearCookie(process.env.AUTH_COOKIE_NAME ?? 'access_token', {
      path: '/',
    });
    res.clearCookie(process.env.AUTH_REFRESH_COOKIE_NAME ?? 'refresh_token', {
      path: '/',
    });
  }

  // Extract userId from access token
  async getUserId(request: Request): Promise<string> {
    const raw =
      request.cookies[process.env.AUTH_COOKIE_NAME ?? 'access_token'] ??
      (request.headers.authorization?.startsWith('Bearer ')
        ? request.headers.authorization.slice(7)
        : undefined);
    if (!raw) throw new UnauthorizedException();
    try {
      const data = await this.jwtService.verifyAsync<JwtPayload>(raw);
      if (data.typ !== process.env.AUTH_COOKIE_NAME)
        throw new ForbiddenException();
      return data.sub;
    } catch {
      throw new ForbiddenException();
    }
  }
}
