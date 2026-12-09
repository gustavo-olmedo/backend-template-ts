import { Test, TestingModule } from '@nestjs/testing';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { UsersService } from '../users/users.service';
import { AuthGuard } from '../auth/auth/auth.guard';
import { Device } from './models/device.entity';
import { RequestWithId } from '../auth/interfaces/request-with-id.interface';

describe('DevicesController', () => {
  let controller: DevicesController;
  const devicesService = {
    listForUser: jest.fn(),
    revoke: jest.fn(),
  };
  const req = { userId: 'user-1' } as RequestWithId;

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DevicesController],
      providers: [
        { provide: DevicesService, useValue: devicesService },
        { provide: UsersService, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<DevicesController>(DevicesController);
  });

  it('lists devices without push credentials or the owning user', async () => {
    const createdAt = new Date('2026-01-01T00:00:00Z');
    devicesService.listForUser.mockResolvedValue([
      {
        id: 'device-1',
        appInstanceId: 'instance-1',
        platform: 'web',
        pushProvider: 'webpush',
        pushToken: 'secret-token',
        webpushEndpoint: 'https://push.example/endpoint',
        webpushP256dh: 'key',
        webpushAuth: 'auth',
        user: { id: 'user-1', email: 'user@example.com' },
        createdAt,
        updatedAt: createdAt,
      } as unknown as Device,
    ]);

    const [device] = await controller.list(req);

    expect(devicesService.listForUser).toHaveBeenCalledWith({ id: 'user-1' });
    expect(device).toMatchObject({ id: 'device-1', platform: 'web' });
    for (const key of [
      'pushToken',
      'webpushEndpoint',
      'webpushP256dh',
      'webpushAuth',
      'user',
    ]) {
      expect(device).not.toHaveProperty(key);
    }
  });

  it('revokes the device for the current user', async () => {
    await expect(controller.revoke(req, 'device-1')).resolves.toEqual({
      ok: true,
    });
    expect(devicesService.revoke).toHaveBeenCalledWith(
      { id: 'user-1' },
      'device-1',
    );
  });
});
