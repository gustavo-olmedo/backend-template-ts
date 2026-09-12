import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RequestWithId } from '../interfaces/request-with-id.interface';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<RequestWithId>();
    try {
      const request = context.switchToHttp().getRequest();
      const accessCookieName =
        process.env.AUTH_COOKIE_NAME ?? 'access_token';
      const jwt = request.cookies[accessCookieName];
      if (!jwt) throw new UnauthorizedException();

      const payload = await this.jwtService.verifyAsync(jwt);
      if (payload.typ !== accessCookieName) {
        throw new UnauthorizedException();
      }
      req.userId = payload.sub;

      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}
