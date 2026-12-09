import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth/auth.guard';
import { RequestWithId } from '../auth/interfaces/request-with-id.interface';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto } from './dtos/register-device.dto';
import { UsersService } from '../users/users.service';
import { HeartbeatDto } from './dtos/heartbeat.dto';
import { UpdateTokenDto } from './dtos/update-token.dto';
import { DeviceResponse, toDeviceResponse } from './dtos/device-response.dto';

@UseGuards(AuthGuard)
@Controller('devices')
export class DevicesController {
  constructor(
    private readonly devicesService: DevicesService,
    private usersService: UsersService,
  ) {}

  @Post('register')
  async register(@Req() req: RequestWithId, @Body() body: RegisterDeviceDto) {
    // Registration creates a row linked to the user, so make sure it exists.
    const user = await this.usersService.findOne({ id: req.userId });
    if (!user) throw new BadRequestException('User not found.');

    const device = await this.devicesService.upsertByInstance(
      user,
      body.appInstanceId,
      {
        platform: body.platform,
        pushToken: body.pushToken,
        locale: body.locale,
        timezone: body.timezone,
        model: body.model,
        osVersion: body.osVersion,
        appVersion: body.appVersion,
      },
    );
    return { id: device.id };
  }

  // Mobile: on foreground/resume. Web: on page load or visibility change,
  // throttled by the client.
  @Post('heartbeat')
  async heartbeat(@Req() req: RequestWithId, @Body() body: HeartbeatDto) {
    await this.devicesService.heartbeat(currentUser(req), body.appInstanceId);
    return { ok: true };
  }

  @Patch(':id/token')
  async updateToken(
    @Req() req: RequestWithId,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateTokenDto,
  ) {
    await this.devicesService.updateToken(
      currentUser(req),
      id,
      body.pushToken ?? null,
    );
    return { ok: true };
  }

  @Get()
  async list(@Req() req: RequestWithId): Promise<DeviceResponse[]> {
    const devices = await this.devicesService.listForUser(currentUser(req));
    return devices.map(toDeviceResponse);
  }

  @Delete(':id')
  async revoke(
    @Req() req: RequestWithId,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.devicesService.revoke(currentUser(req), id);
    return { ok: true };
  }
}

// AuthGuard always sets userId; this narrows the type for the service calls.
function currentUser(req: RequestWithId): { id: string } {
  return { id: req.userId as string };
}
