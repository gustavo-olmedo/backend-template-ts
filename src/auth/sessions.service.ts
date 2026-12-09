import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createHash, timingSafeEqual } from 'crypto';

import { AbstractService } from '../shared/abstract.service';
import { Session } from './models/session.entity';
import { User } from '../users/models/user.entity';
import { Device } from '../devices/models/device.entity';

@Injectable()
export class SessionsService extends AbstractService<Session> {
  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {
    super(sessionRepository);
  }

  /**
   * Refresh tokens are long random JWTs, so a fast SHA-256 is enough. bcrypt
   * must not be used here: it only compares the first 72 bytes, which are
   * nearly identical for every refresh token of the same user.
   */
  static hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** Store a session whose tokens were already signed with `sessionId`. */
  async create(
    sessionId: string,
    user: User,
    refreshToken: string,
    meta: { ip?: string; userAgent?: string; device?: Device } = {},
    ttlDays = 30,
  ) {
    const session = this.sessionRepository.create({
      id: sessionId,
      user,
      refreshTokenHash: SessionsService.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000),
      ip: meta.ip,
      userAgent: meta.userAgent,
      device: meta.device,
    });
    return this.sessionRepository.save(session);
  }

  async revokeById(sessionId: string) {
    await this.sessionRepository.update(
      { id: sessionId },
      { revokedAt: new Date() },
    );
  }

  async rotate(sessionId: string, refreshToken: string, ttlDays = 30) {
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    await this.sessionRepository.update(
      { id: sessionId },
      { refreshTokenHash: SessionsService.hashToken(refreshToken), expiresAt },
    );
  }

  async isValid(sessionId: string, refreshToken: string) {
    const s = await this.sessionRepository.findOne({
      where: { id: sessionId },
      select: ['id', 'refreshTokenHash', 'expiresAt', 'revokedAt'],
    });
    if (!s || s.revokedAt || s.expiresAt < new Date()) return false;

    const expected = Buffer.from(s.refreshTokenHash, 'hex');
    const actual = Buffer.from(SessionsService.hashToken(refreshToken), 'hex');
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  }
}
