import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IsNull } from 'typeorm';

import { DevicesService } from './devices.service';
import { Device } from './models/device.entity';
import { Session } from '../auth/models/session.entity';

describe('DevicesService', () => {
  let service: DevicesService;
  const deviceRepoInTx = { update: jest.fn() };
  const sessionRepoInTx = { update: jest.fn() };
  type Manager = {
    transaction: jest.Mock<Promise<void>, [(m: Manager) => Promise<void>]>;
    getRepository: jest.Mock<{ update: jest.Mock }, [unknown]>;
  };
  const manager: Manager = {
    transaction: jest.fn((cb: (m: Manager) => Promise<void>) => cb(manager)),
    getRepository: jest.fn((entity: unknown) =>
      entity === Device ? deviceRepoInTx : sessionRepoInTx,
    ),
  };
  const anyDate = expect.any(Date) as unknown;
  const repository = {
    findOne: jest.fn(),
    update: jest.fn(),
    manager,
  };
  const user = { id: 'user-1' };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DevicesService,
        { provide: getRepositoryToken(Device), useValue: repository },
      ],
    }).compile();

    service = module.get<DevicesService>(DevicesService);
  });

  describe('heartbeat', () => {
    it('only touches active devices owned by the user', async () => {
      await service.heartbeat(user, 'instance-1');

      expect(repository.update).toHaveBeenCalledWith(
        {
          appInstanceId: 'instance-1',
          user: { id: 'user-1' },
          revokedAt: IsNull(),
        },
        { lastSeenAt: anyDate },
      );
    });
  });

  describe('revoke', () => {
    it('throws when the device does not belong to the user', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.revoke(user, 'device-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'device-1', user: { id: 'user-1' } },
        }) as unknown,
      );
      expect(manager.transaction).not.toHaveBeenCalled();
    });

    it('does nothing for an already revoked device', async () => {
      repository.findOne.mockResolvedValue({
        id: 'device-1',
        revokedAt: new Date(),
      });

      await service.revoke(user, 'device-1');

      expect(manager.transaction).not.toHaveBeenCalled();
    });

    it('revokes the device and its active sessions together', async () => {
      repository.findOne.mockResolvedValue({ id: 'device-1', revokedAt: null });

      await service.revoke(user, 'device-1');

      expect(manager.transaction).toHaveBeenCalledTimes(1);
      expect(deviceRepoInTx.update).toHaveBeenCalledWith(
        { id: 'device-1' },
        { revokedAt: anyDate },
      );
      expect(manager.getRepository).toHaveBeenCalledWith(Session);
      expect(sessionRepoInTx.update).toHaveBeenCalledWith(
        { device: { id: 'device-1' }, revokedAt: IsNull() },
        { revokedAt: anyDate },
      );
    });
  });
});
