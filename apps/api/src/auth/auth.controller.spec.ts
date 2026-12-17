import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';

import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';

describe('AuthController', () => {
  let controller: AuthController;

  const authService = {
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
  };

  const response = {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'test');

    controller = new AuthController(authService as unknown as AuthService);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  describe('login', () => {
    it('sets an HTTP-only session cookie and excludes refreshToken from the response', async () => {
      authService.login.mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        tokenType: 'Bearer',
        user: {
          id: 'user-1',
          email: 'customer@example.com',
        },
      });

      const result = await controller.login(
        {
          email: 'customer@example.com',
          password: 'Password123!',
          rememberMe: false,
        },
        response as unknown as Response,
      );

      expect(authService.login).toHaveBeenCalledTimes(1);

      expect(response.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'refresh-token',
        {
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          path: '/auth',
        },
      );

      expect(result).toEqual({
        accessToken: 'access-token',
        tokenType: 'Bearer',
        user: {
          id: 'user-1',
          email: 'customer@example.com',
        },
      });

      expect(result).not.toHaveProperty('refreshToken');
    });

    it('sets a seven-day persistent cookie when rememberMe is enabled', async () => {
      authService.login.mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'persistent-refresh-token',
        tokenType: 'Bearer',
        user: {
          id: 'user-1',
          email: 'customer@example.com',
        },
      });

      await controller.login(
        {
          email: 'customer@example.com',
          password: 'Password123!',
          rememberMe: true,
        },
        response as unknown as Response,
      );

      expect(response.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'persistent-refresh-token',
        {
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          path: '/auth',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        },
      );
    });

    it('sets secure cookies in production', async () => {
      vi.stubEnv('NODE_ENV', 'production');

      authService.login.mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        tokenType: 'Bearer',
        user: {
          id: 'user-1',
          email: 'customer@example.com',
        },
      });

      await controller.login(
        {
          email: 'customer@example.com',
          password: 'Password123!',
          rememberMe: false,
        },
        response as unknown as Response,
      );

      expect(response.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'refresh-token',
        expect.objectContaining({
          httpOnly: true,
          secure: true,
          sameSite: 'lax',
          path: '/auth',
        }),
      );
    });
  });

  describe('refresh', () => {
    it('rotates the refresh cookie and returns only the access token', async () => {
      const expiresAt = new Date(Date.now() + 60_000);

      authService.refresh.mockResolvedValue({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        isPersistent: false,
        expiresAt,
      });

      const result = await controller.refresh(
        {
          cookies: {
            refresh_token: 'old-refresh-token',
          },
        } as never,
        response as unknown as Response,
      );

      expect(authService.refresh).toHaveBeenCalledWith('old-refresh-token');

      expect(response.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'new-refresh-token',
        {
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          path: '/auth',
        },
      );

      expect(result).toEqual({
        accessToken: 'new-access-token',
        tokenType: 'Bearer',
      });

      expect(result).not.toHaveProperty('refreshToken');
    });

    it('uses the remaining expiration time for a persistent cookie', async () => {
      const now = new Date('2026-12-17T06:00:00.000Z');
      const expiresAt = new Date(now.getTime() + 60_000);

      vi.useFakeTimers();
      vi.setSystemTime(now);

      authService.refresh.mockResolvedValue({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        isPersistent: true,
        expiresAt,
      });

      await controller.refresh(
        {
          cookies: {
            refresh_token: 'old-refresh-token',
          },
        } as never,
        response as unknown as Response,
      );

      expect(response.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'new-refresh-token',
        {
          httpOnly: true,
          secure: false,
          sameSite: 'lax',
          path: '/auth',
          maxAge: 60_000,
        },
      );
    });

    it('passes an empty string when the refresh cookie is missing', async () => {
      authService.refresh.mockResolvedValue({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        isPersistent: false,
        expiresAt: new Date(),
      });

      await controller.refresh(
        { cookies: {} } as never,
        response as unknown as Response,
      );

      expect(authService.refresh).toHaveBeenCalledWith('');
    });
  });

  describe('logout', () => {
    it('revokes the refresh token and clears the cookie', async () => {
      authService.logout.mockResolvedValue(undefined);

      const result = await controller.logout(
        {
          cookies: {
            refresh_token: 'refresh-token',
          },
        } as never,
        response as unknown as Response,
      );

      expect(authService.logout).toHaveBeenCalledWith('refresh-token');

      expect(response.clearCookie).toHaveBeenCalledWith('refresh_token', {
        httpOnly: true,
        secure: false,
        sameSite: 'lax',
        path: '/auth',
      });

      expect(result).toEqual({
        message: 'Logged out successfully.',
      });
    });

    it('still clears the cookie when no refresh token is present', async () => {
      authService.logout.mockResolvedValue(undefined);

      await controller.logout(
        { cookies: {} } as never,
        response as unknown as Response,
      );

      expect(authService.logout).toHaveBeenCalledWith('');
      expect(response.clearCookie).toHaveBeenCalledTimes(1);
    });
  });
});

describe('AuthController additional cookie behavior', () => {
  const authService = {
    login: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn(),
  };

  const response = {
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  };

  let controller: AuthController;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NODE_ENV', 'test');
    controller = new AuthController(authService as unknown as AuthService);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('does not set a cookie when login fails', async () => {
    authService.login.mockRejectedValue(new Error('Login failed'));

    await expect(
      controller.login(
        {
          email: 'customer@example.com',
          password: 'WrongPassword123!',
          rememberMe: false,
        },
        response as unknown as Response,
      ),
    ).rejects.toThrow('Login failed');

    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('does not rotate the cookie when refresh fails', async () => {
    authService.refresh.mockRejectedValue(new Error('Refresh token rejected'));

    await expect(
      controller.refresh(
        {
          cookies: { refresh_token: 'invalid-token' },
        } as never,
        response as unknown as Response,
      ),
    ).rejects.toThrow('Refresh token rejected');

    expect(response.cookie).not.toHaveBeenCalled();
  });

  it('does not clear the cookie when logout revocation fails', async () => {
    authService.logout.mockRejectedValue(new Error('Database unavailable'));

    await expect(
      controller.logout(
        {
          cookies: { refresh_token: 'refresh-token' },
        } as never,
        response as unknown as Response,
      ),
    ).rejects.toThrow('Database unavailable');

    expect(response.clearCookie).not.toHaveBeenCalled();
  });

  it('sets secure refresh cookies in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');

    authService.refresh.mockResolvedValue({
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
      isPersistent: false,
      expiresAt: new Date(),
    });

    await controller.refresh(
      {
        cookies: { refresh_token: 'old-refresh-token' },
      } as never,
      response as unknown as Response,
    );

    expect(response.cookie).toHaveBeenCalledWith(
      'refresh_token',
      'new-refresh-token',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/auth',
      }),
    );
  });

  it('clears secure cookies in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    authService.logout.mockResolvedValue(undefined);

    await controller.logout(
      {
        cookies: { refresh_token: 'refresh-token' },
      } as never,
      response as unknown as Response,
    );

    expect(response.clearCookie).toHaveBeenCalledWith('refresh_token', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/auth',
    });
  });
});
