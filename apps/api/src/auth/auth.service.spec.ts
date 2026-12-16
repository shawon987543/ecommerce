import { UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service.js';
import { UserAccount } from '../database/entities/user-account.entity.js';

describe('AuthService login', () => {
  it('rejects login when the password changes after initial verification', async () => {
    const oldPassword = 'OldSecurePassword123!';
    const oldPasswordHash = await argon2.hash(oldPassword);
    const newPasswordHash = await argon2.hash('NewSecurePassword123!');

    const userId = 'test-user-id';

    const initialUser = {
      id: userId,
      email: 'customer@example.com',
      passwordHash: oldPasswordHash,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      role: 'CUSTOMER',
      authVersion: 0,
    };

    const lockedUser = {
      ...initialUser,
      passwordHash: newPasswordHash,
    };

    const lockedUserRepository = {
      findOne: vi.fn().mockResolvedValue(lockedUser),
    };

    const manager = {
      getRepository: vi.fn().mockReturnValue(lockedUserRepository),
    };

    const userRepository = {
      findOne: vi.fn().mockResolvedValue(initialUser),
      manager: {
        transaction: vi.fn(
          async (
            callback: (transactionManager: typeof manager) => Promise<unknown>,
          ) => callback(manager),
        ),
      },
    };

    const jwtService = {
      signAsync: vi.fn(),
    };

    const refreshTokenRepository = {
      save: vi.fn(),
    };

    const authService = new AuthService(
      userRepository as never,
      {} as never,
      jwtService as never,
      {} as never,
      {} as never,
      {} as never,
      refreshTokenRepository as never,
    );

    await expect(
      authService.login({
        email: 'customer@example.com',
        password: oldPassword,
        rememberMe: false,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(userRepository.findOne).toHaveBeenCalledTimes(1);
    expect(manager.getRepository).toHaveBeenCalledWith(UserAccount);
    expect(jwtService.signAsync).not.toHaveBeenCalled();
    expect(refreshTokenRepository.save).not.toHaveBeenCalled();
  });
});
