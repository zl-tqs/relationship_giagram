import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const auth: string | undefined = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'NO_TOKEN', message: '未登录' });
    }
    try {
      const payload = this.jwt.verify(auth.slice(7));
      const user = await this.users.findById(payload.sub);
      if (!user) {
        throw new UnauthorizedException({ code: 'ACCOUNT_DELETED', message: '账号不存在或已注销' });
      }
      req.user = { userId: payload.sub };
      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException({ code: 'BAD_TOKEN', message: '令牌无效或已过期' });
    }
  }
}
