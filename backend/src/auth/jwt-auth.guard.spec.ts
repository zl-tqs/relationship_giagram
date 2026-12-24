import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { UsersService } from '../users/users.service.js';

function contextWithToken(token = 'token') {
  const req = { headers: { authorization: `Bearer ${token}` } };
  return {
    req,
    context: {
      switchToHttp: () => ({ getRequest: () => req }),
    } as never,
  };
}

describe('JwtAuthGuard', () => {
  const jwt = { verify: vi.fn(() => ({ sub: 'u1' })) };
  const users = { findById: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('有效令牌且账号存在时放行', async () => {
    users.findById.mockResolvedValue({ id: 'u1' });
    const guard = new JwtAuthGuard(jwt as unknown as JwtService, users as unknown as UsersService);
    const { context, req } = contextWithToken();

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(req).toHaveProperty('user', { userId: 'u1' });
  });

  it('账号已注销时拒绝旧令牌', async () => {
    users.findById.mockResolvedValue(null);
    const guard = new JwtAuthGuard(jwt as unknown as JwtService, users as unknown as UsersService);
    const { context } = contextWithToken();

    await expect(guard.canActivate(context)).rejects.toMatchObject({
      response: { code: 'ACCOUNT_DELETED' },
    });
  });
});
