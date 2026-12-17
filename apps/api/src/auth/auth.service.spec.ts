import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { createHash } from 'node:crypto';
import { QueryFailedError } from 'typeorm';

import { AuthService } from './auth.service.js';
import { UserAccount } from '../database/entities/user-account.entity.js';
import { UserProfile } from '../database/entities/user-profile.entity.js';
import { EmailVerificationToken } from '../database/entities/email-verification-token.entity.js';

import { PasswordResetToken } from '../database/entities/password-reset-token.entity.js';
import { RefreshToken } from '../database/entities/refresh-token.entity.js';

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

describe('AuthService register', () => {
  const createdUser = {
    id: 'test-user-id',
    email: 'customer@example.com',
    role: 'CUSTOMER',
    status: 'PENDING_VERIFICATION',
    createdAt: new Date(),
  };

  function createRegistrationMocks() {
    const userRepository = {
      create: vi.fn((data) => data),
      save: vi.fn().mockResolvedValue(createdUser),
    };

    const profileRepository = {
      insert: vi.fn().mockResolvedValue(undefined),
    };

    const verificationTokenRepository = {
      create: vi.fn((data) => data),
      save: vi.fn().mockImplementation((data) => Promise.resolve(data)),
    };

    const repositories = new Map<unknown, unknown>([
      [UserAccount, userRepository],
      [UserProfile, profileRepository],
      [EmailVerificationToken, verificationTokenRepository],
    ]);

    type RegistrationManager = {
      getRepository: ReturnType<typeof vi.fn>;
    };

    const manager: RegistrationManager = {
      getRepository: vi.fn((entity: unknown) => repositories.get(entity)),
    };

    const transaction = vi.fn(
      async (callback: (manager: RegistrationManager) => Promise<unknown>) =>
        callback(manager),
    );

    const repository = {
      findOne: vi.fn().mockResolvedValue(null),
      manager: { transaction },
    };

    const mailService = {
      sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    };

    const configService = {
      getOrThrow: vi.fn().mockReturnValue('http://localhost:3000'),
    };

    const service = new AuthService(
      repository as never,
      {} as never,
      {} as never,
      mailService as never,
      configService as never,
      {} as never,
      {} as never,
    );

    return {
      service,
      repository,
      manager,
      transaction,
      userRepository,
      profileRepository,
      verificationTokenRepository,
      mailService,
      configService,
    };
  }

  it('creates a customer account, profile and verification token', async () => {
    const mocks = createRegistrationMocks();

    const result = await mocks.service.register({
      email: '  CUSTOMER@EXAMPLE.COM  ',
      password: 'StrongPassword123!',
    });

    expect(mocks.repository.findOne).toHaveBeenCalledWith({
      where: { email: 'customer@example.com' },
    });

    expect(mocks.transaction).toHaveBeenCalledTimes(1);

    expect(mocks.userRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'customer@example.com',
        role: 'CUSTOMER',
        status: 'PENDING_VERIFICATION',
      }),
    );

    const savedAccount = mocks.userRepository.create.mock.results[0].value;

    expect(savedAccount.passwordHash).not.toBe('StrongPassword123!');
    await expect(
      argon2.verify(savedAccount.passwordHash, 'StrongPassword123!'),
    ).resolves.toBe(true);

    expect(mocks.profileRepository.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: createdUser.id,
        firstName: null,
        lastName: null,
        phoneNumber: null,
        profileImageUrl: null,
      }),
    );

    const savedToken =
      mocks.verificationTokenRepository.create.mock.results[0].value;

    expect(savedToken.userId).toBe(createdUser.id);
    expect(savedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(savedToken.usedAt).toBeNull();
    expect(savedToken.expiresAt.getTime()).toBeGreaterThan(Date.now());

    expect(mocks.mailService.sendVerificationEmail).toHaveBeenCalledTimes(1);

    const verificationUrl = new URL(
      mocks.mailService.sendVerificationEmail.mock.calls[0][1],
    );

    expect(verificationUrl.origin).toBe('http://localhost:3000');
    expect(verificationUrl.pathname).toBe('/verify-email');

    const rawToken = verificationUrl.searchParams.get('token');

    expect(rawToken).toBeTruthy();

    expect(createHash('sha256').update(rawToken!).digest('hex')).toBe(
      savedToken.tokenHash,
    );

    expect(result).toEqual({
      message: 'Registration successful. Please verify your email.',
      user: {
        id: createdUser.id,
        email: createdUser.email,
        role: createdUser.role,
        status: createdUser.status,
        createdAt: createdUser.createdAt,
      },
    });
  });

  it('rejects registration when the email already exists', async () => {
    const mocks = createRegistrationMocks();

    mocks.repository.findOne.mockResolvedValue(createdUser);

    await expect(
      mocks.service.register({
        email: 'customer@example.com',
        password: 'StrongPassword123!',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('keeps the pending account when verification email delivery fails', async () => {
    const mocks = createRegistrationMocks();

    mocks.mailService.sendVerificationEmail.mockRejectedValue(
      new Error('SMTP unavailable'),
    );

    await expect(
      mocks.service.register({
        email: 'customer@example.com',
        password: 'StrongPassword123!',
      }),
    ).rejects.toThrow('SMTP unavailable');

    // Database transaction has already completed.
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.userRepository.save).toHaveBeenCalledTimes(1);
    expect(mocks.profileRepository.insert).toHaveBeenCalledTimes(1);
    expect(mocks.verificationTokenRepository.save).toHaveBeenCalledTimes(1);
  });

  it('does not send verification email when profile creation fails', async () => {
    const mocks = createRegistrationMocks();

    mocks.profileRepository.insert.mockRejectedValue(
      new Error('Profile insert failed'),
    );

    await expect(
      mocks.service.register({
        email: 'customer@example.com',
        password: 'StrongPassword123!',
      }),
    ).rejects.toThrow('Profile insert failed');

    expect(mocks.userRepository.save).toHaveBeenCalledTimes(1);
    expect(mocks.profileRepository.insert).toHaveBeenCalledTimes(1);
    expect(mocks.verificationTokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('does not send verification email when verification token save fails', async () => {
    const mocks = createRegistrationMocks();

    mocks.verificationTokenRepository.save.mockRejectedValue(
      new Error('Verification token save failed'),
    );

    await expect(
      mocks.service.register({
        email: 'customer@example.com',
        password: 'StrongPassword123!',
      }),
    ).rejects.toThrow('Verification token save failed');

    expect(mocks.userRepository.save).toHaveBeenCalledTimes(1);
    expect(mocks.profileRepository.insert).toHaveBeenCalledTimes(1);
    expect(mocks.verificationTokenRepository.save).toHaveBeenCalledTimes(1);
    expect(mocks.mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });

  it('converts a database unique constraint violation into ConflictException', async () => {
    const mocks = createRegistrationMocks();

    const driverError = Object.assign(new Error('Duplicate email'), {
      code: '23505',
    });

    const uniqueViolation = new QueryFailedError(
      'INSERT INTO "userAccount"',
      [],
      driverError,
    );

    mocks.userRepository.save.mockRejectedValue(uniqueViolation);

    await expect(
      mocks.service.register({
        email: 'customer@example.com',
        password: 'StrongPassword123!',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    expect(mocks.profileRepository.insert).not.toHaveBeenCalled();
    expect(mocks.verificationTokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.mailService.sendVerificationEmail).not.toHaveBeenCalled();
  });
});

describe('AuthService verifyEmail', () => {
  const rawToken = 'a'.repeat(64);
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');

  const activeUser = {
    id: 'test-user-id',
    email: 'customer@example.com',
    emailVerifiedAt: null as Date | null,
    status: 'PENDING_VERIFICATION',
  };

  const validToken = {
    id: 'verification-token-id',
    userId: activeUser.id,
    tokenHash,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    usedAt: null as Date | null,
  };

  function createVerificationMocks() {
    const tokenRepository = {
      findOne: vi.fn().mockResolvedValue({ ...validToken }),
      save: vi.fn().mockImplementation((token) => Promise.resolve(token)),
    };

    const userRepository = {
      findOne: vi.fn().mockResolvedValue({ ...activeUser }),
      save: vi.fn().mockImplementation((user) => Promise.resolve(user)),
    };

    const repositories = new Map<unknown, unknown>([
      [EmailVerificationToken, tokenRepository],
      [UserAccount, userRepository],
    ]);

    type VerificationManager = {
      getRepository: ReturnType<typeof vi.fn>;
    };

    const manager: VerificationManager = {
      getRepository: vi.fn((entity: unknown) => repositories.get(entity)),
    };

    const transaction = vi.fn(
      async (callback: (manager: VerificationManager) => Promise<unknown>) =>
        callback(manager),
    );

    const repository = {
      manager: { transaction },
    };

    const service = new AuthService(
      repository as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    return {
      service,
      transaction,
      manager,
      tokenRepository,
      userRepository,
    };
  }

  it('verifies email and activates the customer account', async () => {
    const mocks = createVerificationMocks();

    const result = await mocks.service.verifyEmail(rawToken);

    expect(mocks.transaction).toHaveBeenCalledTimes(1);

    expect(mocks.tokenRepository.findOne).toHaveBeenCalledWith({
      where: { tokenHash },
      lock: { mode: 'pessimistic_write' },
    });

    expect(mocks.userRepository.findOne).toHaveBeenCalledWith({
      where: { id: activeUser.id },
      lock: { mode: 'pessimistic_write' },
    });

    expect(mocks.tokenRepository.save).toHaveBeenCalledTimes(1);
    expect(mocks.userRepository.save).toHaveBeenCalledTimes(1);

    const savedToken = mocks.tokenRepository.save.mock.calls[0][0];
    const savedUser = mocks.userRepository.save.mock.calls[0][0];

    expect(savedToken.usedAt).toBeInstanceOf(Date);
    expect(savedUser.emailVerifiedAt).toBeInstanceOf(Date);
    expect(savedUser.status).toBe('ACTIVE');

    expect(result).toEqual({
      message: 'Email verified successfully. You can now log in.',
    });
  });

  it('rejects an unknown verification token', async () => {
    const mocks = createVerificationMocks();

    mocks.tokenRepository.findOne.mockResolvedValue(null);

    await expect(mocks.service.verifyEmail(rawToken)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(mocks.userRepository.findOne).not.toHaveBeenCalled();
    expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects an expired verification token', async () => {
    const mocks = createVerificationMocks();

    mocks.tokenRepository.findOne.mockResolvedValue({
      ...validToken,
      expiresAt: new Date(Date.now() - 1000),
    });

    await expect(mocks.service.verifyEmail(rawToken)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(mocks.userRepository.findOne).not.toHaveBeenCalled();
    expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects a previously used verification token', async () => {
    const mocks = createVerificationMocks();

    mocks.tokenRepository.findOne.mockResolvedValue({
      ...validToken,
      usedAt: new Date(),
    });

    await expect(mocks.service.verifyEmail(rawToken)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(mocks.userRepository.findOne).not.toHaveBeenCalled();
    expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects verification when the account is already verified', async () => {
    const mocks = createVerificationMocks();

    mocks.userRepository.findOne.mockResolvedValue({
      ...activeUser,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
    });

    await expect(mocks.service.verifyEmail(rawToken)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.userRepository.save).not.toHaveBeenCalled();
  });

  it('rejects verification when the associated account no longer exists', async () => {
    const mocks = createVerificationMocks();

    mocks.userRepository.findOne.mockResolvedValue(null);

    await expect(mocks.service.verifyEmail(rawToken)).rejects.toBeInstanceOf(
      BadRequestException,
    );

    expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    expect(mocks.userRepository.save).not.toHaveBeenCalled();
  });

  describe('AuthService forgotPassword', () => {
    const eligibleUser = {
      id: 'test-user-id',
      email: 'customer@example.com',
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
    };

    function createForgotPasswordMocks() {
      const queryBuilder = {
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue({ affected: 1 }),
      };

      const userRepository = {
        findOne: vi.fn().mockResolvedValue({ ...eligibleUser }),
      };

      const tokenRepository = {
        createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
        create: vi.fn((data) => data),
        save: vi.fn().mockImplementation((data) => Promise.resolve(data)),
      };

      type TransactionManager = {
        getRepository: ReturnType<typeof vi.fn>;
      };

      const manager: TransactionManager = {
        getRepository: vi.fn((entity: unknown) => {
          if (entity === UserAccount) return userRepository;
          if (entity === PasswordResetToken) return tokenRepository;
          return undefined;
        }),
      };

      const transaction = vi.fn(
        async (callback: (manager: TransactionManager) => Promise<unknown>) =>
          callback(manager),
      );

      const repository = {
        manager: { transaction },
      };

      const mailService = {
        sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
      };

      const configService = {
        getOrThrow: vi.fn().mockReturnValue('http://localhost:3000'),
      };

      const service = new AuthService(
        repository as never,
        {} as never,
        {} as never,
        mailService as never,
        configService as never,
        {} as never,
        {} as never,
      );

      return {
        service,
        transaction,
        manager,
        userRepository,
        tokenRepository,
        queryBuilder,
        mailService,
      };
    }

    it('creates a hashed reset token and sends the reset email', async () => {
      const mocks = createForgotPasswordMocks();

      const result = await mocks.service.forgotPassword(
        '  CUSTOMER@EXAMPLE.COM  ',
      );

      expect(mocks.transaction).toHaveBeenCalledTimes(1);

      expect(mocks.manager.getRepository.mock.calls.slice(0, 2)).toEqual([
        [UserAccount],
        [PasswordResetToken],
      ]);

      expect(mocks.userRepository.findOne).toHaveBeenCalledWith({
        where: { email: 'customer@example.com' },
        lock: { mode: 'pessimistic_write' },
      });

      expect(mocks.queryBuilder.update).toHaveBeenCalledWith(
        PasswordResetToken,
      );

      expect(mocks.queryBuilder.set).toHaveBeenCalledWith({
        usedAt: expect.any(Date),
      });

      expect(mocks.tokenRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: eligibleUser.id,
          usedAt: null,
          expiresAt: expect.any(Date),
        }),
      );

      const savedToken = mocks.tokenRepository.create.mock.results[0].value;

      expect(savedToken.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(savedToken.expiresAt.getTime()).toBeGreaterThan(Date.now());
      expect(savedToken.expiresAt.getTime()).toBeLessThanOrEqual(
        Date.now() + 15 * 60 * 1000 + 1000,
      );

      expect(mocks.mailService.sendPasswordResetEmail).toHaveBeenCalledTimes(1);

      const resetUrl = new URL(
        mocks.mailService.sendPasswordResetEmail.mock.calls[0][1],
      );

      expect(resetUrl.origin).toBe('http://localhost:3000');
      expect(resetUrl.pathname).toBe('/reset-password');

      const rawToken = resetUrl.searchParams.get('token');

      expect(rawToken).toBeTruthy();
      expect(createHash('sha256').update(rawToken!).digest('hex')).toBe(
        savedToken.tokenHash,
      );

      expect(result.message).toBe(
        'If an eligible account exists for that email, a password reset link will be sent.',
      );
    });

    it('returns the same public response when the account does not exist', async () => {
      const mocks = createForgotPasswordMocks();

      mocks.userRepository.findOne.mockResolvedValue(null);

      const result = await mocks.service.forgotPassword('unknown@example.com');

      expect(result.message).toBe(
        'If an eligible account exists for that email, a password reset link will be sent.',
      );

      expect(mocks.tokenRepository.create).not.toHaveBeenCalled();
      expect(mocks.mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('does not issue a reset token for an unverified account', async () => {
      const mocks = createForgotPasswordMocks();

      mocks.userRepository.findOne.mockResolvedValue({
        ...eligibleUser,
        emailVerifiedAt: null,
      });

      const result = await mocks.service.forgotPassword(eligibleUser.email);

      expect(result.message).toBe(
        'If an eligible account exists for that email, a password reset link will be sent.',
      );

      expect(mocks.tokenRepository.create).not.toHaveBeenCalled();
      expect(mocks.mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('does not issue a reset token for an inactive account', async () => {
      const mocks = createForgotPasswordMocks();

      mocks.userRepository.findOne.mockResolvedValue({
        ...eligibleUser,
        status: 'SUSPENDED',
      });

      await mocks.service.forgotPassword(eligibleUser.email);

      expect(mocks.tokenRepository.create).not.toHaveBeenCalled();
      expect(mocks.mailService.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('keeps the public response when reset email delivery fails', async () => {
      const mocks = createForgotPasswordMocks();

      mocks.mailService.sendPasswordResetEmail.mockRejectedValue(
        new Error('SMTP unavailable'),
      );

      await expect(
        mocks.service.forgotPassword(eligibleUser.email),
      ).resolves.toEqual({
        message:
          'If an eligible account exists for that email, a password reset link will be sent.',
      });

      expect(mocks.tokenRepository.save).toHaveBeenCalledTimes(1);
    });
  });

  describe('AuthService resetPassword', () => {
    const rawToken = 'b'.repeat(64);
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const user = {
      id: 'test-user-id',
      email: 'customer@example.com',
      passwordHash: 'old-password-hash',
      authVersion: 2,
    };

    const validResetRecord = {
      id: 'reset-token-id',
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      usedAt: null as Date | null,
    };

    function createResetPasswordMocks() {
      const queryBuilder = {
        update: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue({ affected: 1 }),
      };

      const initialTokenRepository = {
        findOne: vi.fn().mockResolvedValue({
          id: validResetRecord.id,
          userId: validResetRecord.userId,
        }),
      };

      const tokenRepository = {
        findOne: vi.fn().mockResolvedValue({ ...validResetRecord }),
        save: vi.fn().mockImplementation((record) => Promise.resolve(record)),
      };

      const userRepository = {
        findOne: vi.fn().mockResolvedValue({ ...user }),
        save: vi.fn().mockImplementation((record) => Promise.resolve(record)),
      };

      const refreshTokenRepository = {
        createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
      };

      const repositories = new Map<unknown, unknown>([
        [UserAccount, userRepository],
        [PasswordResetToken, tokenRepository],
        [RefreshToken, refreshTokenRepository],
      ]);

      type TransactionManager = {
        getRepository: ReturnType<typeof vi.fn>;
      };

      const manager: TransactionManager = {
        getRepository: vi.fn((entity: unknown) => repositories.get(entity)),
      };

      const transaction = vi.fn(
        async (
          callback: (
            transactionManager: TransactionManager,
          ) => Promise<unknown>,
        ) => callback(manager),
      );

      const userAccountRepository = {
        manager: { transaction },
      };

      const service = new AuthService(
        userAccountRepository as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        initialTokenRepository as never,
        {} as never,
      );

      return {
        service,
        initialTokenRepository,
        transaction,
        manager,
        tokenRepository,
        userRepository,
        refreshTokenRepository,
        queryBuilder,
      };
    }

    it('resets the password, increments authVersion and revokes refresh tokens', async () => {
      const mocks = createResetPasswordMocks();
      const newPassword = 'NewStrongPassword123!';

      const result = await mocks.service.resetPassword(rawToken, newPassword);

      expect(mocks.manager.getRepository.mock.calls.slice(0, 2)).toEqual([
        [UserAccount],
        [PasswordResetToken],
      ]);

      expect(mocks.initialTokenRepository.findOne).toHaveBeenCalledWith({
        where: { tokenHash },
        select: { id: true, userId: true },
      });

      expect(mocks.userRepository.findOne).toHaveBeenCalledWith({
        where: { id: user.id },
        lock: { mode: 'pessimistic_write' },
      });

      expect(mocks.tokenRepository.findOne).toHaveBeenCalledWith({
        where: {
          id: validResetRecord.id,
          userId: user.id,
          tokenHash,
        },
        lock: { mode: 'pessimistic_write' },
      });

      const savedUser = mocks.userRepository.save.mock.calls[0][0];

      expect(savedUser.passwordHash).not.toBe(newPassword);
      await expect(
        argon2.verify(savedUser.passwordHash, newPassword),
      ).resolves.toBe(true);
      expect(savedUser.authVersion).toBe(3);

      expect(
        mocks.refreshTokenRepository.createQueryBuilder,
      ).toHaveBeenCalled();
      expect(mocks.queryBuilder.update).toHaveBeenCalledWith(RefreshToken);
      expect(mocks.queryBuilder.set).toHaveBeenCalledWith({
        revokedAt: expect.any(Date),
      });

      const savedToken = mocks.tokenRepository.save.mock.calls[0][0];
      expect(savedToken.usedAt).toBeInstanceOf(Date);

      expect(result).toEqual({
        message: 'Password reset successfully. You can now log in.',
      });
    });

    it('rejects an unknown reset token', async () => {
      const mocks = createResetPasswordMocks();

      mocks.initialTokenRepository.findOne.mockResolvedValue(null);

      await expect(
        mocks.service.resetPassword(rawToken, 'NewStrongPassword123!'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mocks.transaction).not.toHaveBeenCalled();
    });

    it('rejects an expired reset token', async () => {
      const mocks = createResetPasswordMocks();

      mocks.tokenRepository.findOne.mockResolvedValue({
        ...validResetRecord,
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(
        mocks.service.resetPassword(rawToken, 'NewStrongPassword123!'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mocks.userRepository.save).not.toHaveBeenCalled();
      expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a previously used reset token', async () => {
      const mocks = createResetPasswordMocks();

      mocks.tokenRepository.findOne.mockResolvedValue({
        ...validResetRecord,
        usedAt: new Date(),
      });

      await expect(
        mocks.service.resetPassword(rawToken, 'NewStrongPassword123!'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mocks.userRepository.save).not.toHaveBeenCalled();
      expect(mocks.tokenRepository.save).not.toHaveBeenCalled();
    });

    it('rejects a reset token when its associated user no longer exists', async () => {
      const mocks = createResetPasswordMocks();

      mocks.userRepository.findOne.mockResolvedValue(null);

      await expect(
        mocks.service.resetPassword(rawToken, 'NewStrongPassword123!'),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(mocks.tokenRepository.findOne).not.toHaveBeenCalled();
      expect(mocks.userRepository.save).not.toHaveBeenCalled();
    });
  });
});

describe('AuthService refresh', () => {
  const rawToken = 'refresh-token-for-testing';
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');

  const user = {
    id: 'test-user-id',
    email: 'customer@example.com',
    role: 'CUSTOMER',
    status: 'ACTIVE',
    emailVerifiedAt: new Date(),
    authVersion: 2,
  };

  const validTokenRecord = {
    id: 'refresh-token-id',
    userId: user.id,
    tokenHash,
    familyId: 'token-family-id',
    isPersistent: true,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    usedAt: null as Date | null,
    revokedAt: null as Date | null,
  };

  function createRefreshMocks() {
    const queryBuilder = {
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue({ affected: 1 }),
    };

    const initialTokenRepository = {
      findOne: vi.fn().mockResolvedValue({
        id: validTokenRecord.id,
        userId: validTokenRecord.userId,
      }),
    };

    const tokenRepository = {
      findOne: vi.fn().mockResolvedValue({ ...validTokenRecord }),
      create: vi.fn((data) => data),
      save: vi.fn().mockImplementation((record) => Promise.resolve(record)),
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
    };

    const userRepository = {
      findOne: vi.fn().mockResolvedValue({ ...user }),
    };

    const repositories = new Map<unknown, unknown>([
      [UserAccount, userRepository],
      [RefreshToken, tokenRepository],
    ]);

    const manager = {
      getRepository: vi.fn((entity: unknown) => repositories.get(entity)),
    };

    const transaction = vi.fn(
      async (
        callback: (manager: {
          getRepository: (entity: unknown) => unknown;
        }) => Promise<unknown>,
      ) => callback(manager),
    );

    const userAccountRepository = {
      manager: { transaction },
    };

    const jwtService = {
      signAsync: vi.fn().mockResolvedValue('new-access-token'),
    };

    const service = new AuthService(
      userAccountRepository as never,
      {} as never,
      jwtService as never,
      {} as never,
      {} as never,
      {} as never,
      initialTokenRepository as never,
    );

    // The seventh constructor dependency is the refresh-token repository.
    // The initial lookup must use that repository, not the transaction mock.
    return {
      service,
      initialTokenRepository,
      transaction,
      manager,
      userRepository,
      tokenRepository,
      queryBuilder,
      jwtService,
    };
  }

  it('rotates a valid token and preserves its family and expiration', async () => {
    const mocks = createRefreshMocks();

    const result = await mocks.service.refresh(rawToken);

    expect(mocks.initialTokenRepository.findOne).toHaveBeenCalledWith({
      where: { tokenHash },
      select: { id: true, userId: true },
    });

    expect(mocks.manager.getRepository.mock.calls.slice(0, 2)).toEqual([
      [UserAccount],
      [RefreshToken],
    ]);

    expect(mocks.userRepository.findOne).toHaveBeenCalledWith({
      where: { id: user.id },
      lock: { mode: 'pessimistic_write' },
    });

    expect(mocks.tokenRepository.findOne).toHaveBeenCalledWith({
      where: { tokenHash, userId: user.id },
      lock: { mode: 'pessimistic_write' },
    });

    const consumedToken = mocks.tokenRepository.save.mock.calls[0][0];
    expect(consumedToken.usedAt).toBeInstanceOf(Date);

    expect(mocks.tokenRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: user.id,
        familyId: validTokenRecord.familyId,
        isPersistent: true,
        expiresAt: validTokenRecord.expiresAt,
        usedAt: null,
        revokedAt: null,
      }),
    );

    const newTokenRecord = mocks.tokenRepository.create.mock.results[0].value;
    expect(newTokenRecord.tokenHash).not.toBe(tokenHash);
    expect(newTokenRecord.tokenHash).toMatch(/^[a-f0-9]{64}$/);

    expect(mocks.jwtService.signAsync).toHaveBeenCalledWith({
      sub: user.id,
      email: user.email,
      role: user.role,
      authVersion: user.authVersion,
    });

    expect(result).toEqual({
      error: false,
      accessToken: 'new-access-token',
      refreshToken: expect.any(String),
      isPersistent: true,
      expiresAt: validTokenRecord.expiresAt,
    });
  });

  it('rejects an unknown refresh token without starting a transaction', async () => {
    const mocks = createRefreshMocks();
    mocks.initialTokenRepository.findOne.mockResolvedValue(null);

    await expect(mocks.service.refresh(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('rejects a missing refresh token', async () => {
    const mocks = createRefreshMocks();

    await expect(mocks.service.refresh('')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(mocks.initialTokenRepository.findOne).not.toHaveBeenCalled();
  });

  it('revokes the entire token family when a rotated token is reused', async () => {
    const mocks = createRefreshMocks();

    mocks.tokenRepository.findOne.mockResolvedValue({
      ...validTokenRecord,
      usedAt: new Date(),
    });

    await expect(mocks.service.refresh(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(mocks.queryBuilder.update).toHaveBeenCalledWith(RefreshToken);
    expect(mocks.queryBuilder.set).toHaveBeenCalledWith({
      revokedAt: expect.any(Date),
    });
    expect(mocks.queryBuilder.where).toHaveBeenCalledWith(
      '"familyId" = :familyId',
      { familyId: validTokenRecord.familyId },
    );
    expect(mocks.queryBuilder.andWhere).toHaveBeenCalledWith(
      '"revokedAt" IS NULL',
    );

    expect(mocks.tokenRepository.create).not.toHaveBeenCalled();
  });

  it.each([
    ['expired', { expiresAt: new Date(Date.now() - 1000) }],
    ['revoked', { revokedAt: new Date() }],
  ])('rejects an %s refresh token', async (_label, overrides) => {
    const mocks = createRefreshMocks();

    mocks.tokenRepository.findOne.mockResolvedValue({
      ...validTokenRecord,
      ...overrides,
    });

    await expect(mocks.service.refresh(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(mocks.tokenRepository.create).not.toHaveBeenCalled();
  });

  it('revokes the token family when the account is inactive', async () => {
    const mocks = createRefreshMocks();

    mocks.userRepository.findOne.mockResolvedValue({
      ...user,
      status: 'SUSPENDED',
    });

    await expect(mocks.service.refresh(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(mocks.queryBuilder.set).toHaveBeenCalledWith({
      revokedAt: expect.any(Date),
    });

    expect(mocks.tokenRepository.create).not.toHaveBeenCalled();
  });

  it('rejects refresh when the account email is not verified', async () => {
    const mocks = createRefreshMocks();

    mocks.userRepository.findOne.mockResolvedValue({
      ...user,
      emailVerifiedAt: null,
    });

    await expect(mocks.service.refresh(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(mocks.queryBuilder.set).toHaveBeenCalledWith({
      revokedAt: expect.any(Date),
    });
  });
});

describe('AuthService logout', () => {
  const rawToken = 'logout-token-for-testing';
  const tokenHash = createHash('sha256').update(rawToken).digest('hex');

  const tokenRecord = {
    id: 'refresh-token-id',
    userId: 'test-user-id',
    tokenHash,
    familyId: 'logout-family-id',
  };

  function createLogoutMocks() {
    const queryBuilder = {
      update: vi.fn().mockReturnThis(),
      set: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      execute: vi.fn().mockResolvedValue({ affected: 2 }),
    };

    const refreshTokenRepository = {
      findOne: vi.fn().mockResolvedValue(tokenRecord),
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
    };

    const manager = {
      getRepository: vi.fn().mockReturnValue(refreshTokenRepository),
    };

    const transaction = vi.fn(
      async (
        callback: (manager: {
          getRepository: (entity: unknown) => unknown;
        }) => Promise<unknown>,
      ) => callback(manager),
    );

    const userAccountRepository = {
      manager: { transaction },
    };

    const service = new AuthService(
      userAccountRepository as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      refreshTokenRepository as never,
    );

    return {
      service,
      transaction,
      manager,
      refreshTokenRepository,
      queryBuilder,
    };
  }

  it('revokes all active tokens in the matching family', async () => {
    const mocks = createLogoutMocks();

    await expect(mocks.service.logout(rawToken)).resolves.toEqual({
      message: 'Logged out successfully.',
    });

    expect(mocks.refreshTokenRepository.findOne).toHaveBeenCalledWith({
      where: { tokenHash },
      lock: { mode: 'pessimistic_write' },
    });

    expect(mocks.queryBuilder.update).toHaveBeenCalledWith(RefreshToken);
    expect(mocks.queryBuilder.set).toHaveBeenCalledWith({
      revokedAt: expect.any(Date),
    });
    expect(mocks.queryBuilder.where).toHaveBeenCalledWith(
      '"familyId" = :familyId',
      { familyId: tokenRecord.familyId },
    );
    expect(mocks.queryBuilder.andWhere).toHaveBeenCalledWith(
      '"revokedAt" IS NULL',
    );
  });

  it('returns success when the refresh token does not exist', async () => {
    const mocks = createLogoutMocks();
    mocks.refreshTokenRepository.findOne.mockResolvedValue(null);

    await expect(mocks.service.logout(rawToken)).resolves.toEqual({
      message: 'Logged out successfully.',
    });

    expect(
      mocks.refreshTokenRepository.createQueryBuilder,
    ).not.toHaveBeenCalled();
  });

  it('returns success without opening a transaction when the token is missing', async () => {
    const mocks = createLogoutMocks();

    await expect(mocks.service.logout('')).resolves.toEqual({
      message: 'Logged out successfully.',
    });

    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
