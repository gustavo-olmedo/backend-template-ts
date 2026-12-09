import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { SessionsService } from './sessions.service';
import { Session } from './models/session.entity';

type StoredSession = {
  id: string;
  refreshTokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
};

describe('SessionsService', () => {
  let service: SessionsService;
  let stored: StoredSession;
  const jwt = new JwtService({ secret: 'test-secret' });
  const userId = '7d3f2a8e-5b1c-4e6f-9a0b-1c2d3e4f5a6b';
  const sessionId = '0f9e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f';

  // Two refresh tokens for the same user and session differ only after
  // their first 72 bytes (iat/exp/jti), like real rotated tokens.
  const refreshToken = (jti: string) =>
    jwt.signAsync(
      { sub: userId, sid: sessionId, typ: 'refresh_token', jti },
      { expiresIn: '30d' },
    );

  const repository = {
    update: jest.fn((_where, values: Partial<StoredSession>) => {
      Object.assign(stored, values);
      return Promise.resolve();
    }),
    findOne: jest.fn(() => Promise.resolve({ ...stored })),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    stored = {
      id: sessionId,
      refreshTokenHash: '',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: getRepositoryToken(Session), useValue: repository },
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
  });

  it('only accepts the current refresh token after rotation', async () => {
    const first = await refreshToken('first');
    const second = await refreshToken('second');
    expect(first.slice(0, 72)).toBe(second.slice(0, 72));

    await service.rotate(sessionId, first);
    await expect(service.isValid(sessionId, first)).resolves.toBe(true);

    await service.rotate(sessionId, second);
    await expect(service.isValid(sessionId, second)).resolves.toBe(true);
    await expect(service.isValid(sessionId, first)).resolves.toBe(false);
  });

  it('rejects revoked and expired sessions', async () => {
    const token = await refreshToken('only');
    await service.rotate(sessionId, token);

    stored.revokedAt = new Date();
    await expect(service.isValid(sessionId, token)).resolves.toBe(false);

    stored.revokedAt = null;
    stored.expiresAt = new Date(Date.now() - 1000);
    await expect(service.isValid(sessionId, token)).resolves.toBe(false);
  });
});
