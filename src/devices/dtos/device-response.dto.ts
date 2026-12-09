import { Device } from '../models/device.entity';

/**
 * Public shape of a device. Push tokens, WebPush keys and the owning user
 * are intentionally left out.
 */
export type DeviceResponse = Pick<
  Device,
  | 'id'
  | 'appInstanceId'
  | 'platform'
  | 'pushProvider'
  | 'locale'
  | 'timezone'
  | 'model'
  | 'osVersion'
  | 'appVersion'
  | 'lastSeenAt'
  | 'revokedAt'
  | 'createdAt'
  | 'updatedAt'
>;

export function toDeviceResponse(device: Device): DeviceResponse {
  return {
    id: device.id,
    appInstanceId: device.appInstanceId,
    platform: device.platform,
    pushProvider: device.pushProvider,
    locale: device.locale ?? null,
    timezone: device.timezone ?? null,
    model: device.model ?? null,
    osVersion: device.osVersion ?? null,
    appVersion: device.appVersion ?? null,
    lastSeenAt: device.lastSeenAt ?? null,
    revokedAt: device.revokedAt ?? null,
    createdAt: device.createdAt,
    updatedAt: device.updatedAt,
  };
}
