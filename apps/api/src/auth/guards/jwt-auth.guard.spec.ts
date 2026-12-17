import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';

import { UserAccount } from '../../database/entities/user-account.entity.js';
import { AuthenticatedRequest, JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard', () => {
  const user = {
    id: 'test-user-id',
    email: 'customer@example.com',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
    authVersion: 0,
  } as UserAccount;

  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    authVersion: user.authVersion,
  };

  let jwtService: {
    verifyAsync: ReturnType<typeof vi.fn>;
  };

  let userRepository: {
    findOne: ReturnType<typeof vi.fn>;
  };

  let guard: JwtAuthGuard;

  const createContext = (authorization?: string): ExecutionContext => {
    const request = {
      headers: {
        authorization,
      },
    } as AuthenticatedRequest;

    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      request,
    } as unknown as ExecutionContext;
  };

  beforeEach(() => {
    jwtService = {
      verifyAsync: vi.fn().mockResolvedValue(payload),
    };

    userRepository = {
      findOne: vi.fn().mockResolvedValue(user),
    };

    guard = new JwtAuthGuard(
      jwtService as unknown as JwtService,
      userRepository as unknown as Repository<UserAccount>,
    );
  });

  it('authenticates a valid HS256 access token', async () => {
    const context = createContext('Bearer valid-access-token');

    await expect(guard.canActivate(context)).resolves.toBe(true);

    expect(jwtService.verifyAsync).toHaveBeenCalledWith('valid-access-token', {
      algorithms: ['HS256'],
    });

    expect(userRepository.findOne).toHaveBeenCalledWith({
      where: { id: user.id },
    });

    expect(
      (context as unknown as { request: AuthenticatedRequest }).request.user,
    ).toBe(user);
  });

  it('rejects a request without a bearer token', async () => {
    await expect(guard.canActivate(createContext())).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });

  it('rejects an invalid or expired token', async () => {
    jwtService.verifyAsync.mockRejectedValue(new Error('Invalid token'));

    await expect(
      guard.canActivate(createContext('Bearer invalid-token')),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(userRepository.findOne).not.toHaveBeenCalled();
  });

  it('rejects a token with an invalid payload', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      authVersion: -1,
    });

    await expect(
      guard.canActivate(createContext('Bearer invalid-payload')),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(userRepository.findOne).not.toHaveBeenCalled();
  });

  it('rejects a token when the account authVersion has changed', async () => {
    userRepository.findOne.mockResolvedValue({
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      authVersion: 1,
    } as UserAccount);

    await expect(
      guard.canActivate(createContext('Bearer stale-token')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an unverified account', async () => {
    userRepository.findOne.mockResolvedValue({
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      emailVerifiedAt: null,
      authVersion: user.authVersion,
    } as UserAccount);

    await expect(
      guard.canActivate(createContext('Bearer unverified-token')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a suspended account', async () => {
    userRepository.findOne.mockResolvedValue({
      id: user.id,
      email: user.email,
      role: user.role,
      status: 'SUSPENDED',
      emailVerifiedAt: user.emailVerifiedAt,
      authVersion: user.authVersion,
    } as UserAccount);

    await expect(
      guard.canActivate(createContext('Bearer suspended-token')),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
