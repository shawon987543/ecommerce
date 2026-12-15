import { RefreshToken } from '../src/database/entities/refresh-token.entity.js';
import { createHash, randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { PasswordResetToken } from '../src/database/entities/password-reset-token.entity.js';

import { UserAccount } from '../src/database/entities/user-account.entity.js';
import { UserAddress } from '../src/database/entities/user-address.entity.js';

const addressPayload = (overrides = {}) => ({
  label: 'HOME',
  recipientName: 'Test Customer',
  phoneNumber: '+8801712345678',
  addressLine1: 'House 12, Road 5',
  city: 'Dhaka',
  state: 'Dhaka Division',
  postalCode: '1207',
  country: 'Bangladesh',
  ...overrides,
});

describe('Users Address API (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let userRepository: ReturnType<DataSource['getRepository']>;
  let addressRepository: ReturnType<DataSource['getRepository']>;
  let refreshTokenRepository: ReturnType<DataSource['getRepository']>;
  let passwordResetTokenRepository: ReturnType<DataSource['getRepository']>;
  let customerId: string;
  let otherCustomerId: string;
  let customerToken: string;
  let otherCustomerToken: string;

  let adminId: string;
  let adminToken: string;
  let secondAdminId: string;

  beforeAll(async () => {
    const databaseUrl = process.env.DATABASE_URL;

    if (!databaseUrl) {
      throw new Error('DATABASE_URL is required for E2E tests.');
    }

    const databaseName = new URL(databaseUrl).pathname.replace(/^\/+/, '');

    if (databaseName !== 'ecommerce_test_db') {
      throw new Error(
        `E2E tests require ecommerce_test_db. Current database: ${databaseName}`,
      );
    }

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();

    dataSource = app.get(DataSource);

    const users = dataSource.getRepository(UserAccount);
    const addresses = dataSource.getRepository(UserAddress);
    const refreshTokens = dataSource.getRepository(RefreshToken);
    const passwordResetTokens = dataSource.getRepository(PasswordResetToken);

    userRepository = users;
    addressRepository = addresses;
    refreshTokenRepository = refreshTokens;
    passwordResetTokenRepository = passwordResetTokens;
    customerId = randomUUID();
    otherCustomerId = randomUUID();
    adminId = randomUUID();
    secondAdminId = randomUUID();

    await users.save([
      users.create({
        id: customerId,
        email: `customer-${customerId}@example.test`,
        passwordHash: 'e2e-test-password-hash',
        role: 'CUSTOMER',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      }),
      users.create({
        id: otherCustomerId,
        email: `customer-${otherCustomerId}@example.test`,
        passwordHash: 'e2e-test-password-hash',
        role: 'CUSTOMER',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      }),

      users.create({
        id: adminId,
        email: `admin-${adminId}@example.test`,
        passwordHash: 'e2e-test-password-hash',
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      }),
      users.create({
        id: secondAdminId,
        email: `admin-${secondAdminId}@example.test`,
        passwordHash: 'e2e-test-password-hash',
        role: 'ADMIN',
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      }),
    ]);

    const jwtService = app.get(JwtService);

    customerToken = await jwtService.signAsync({
      sub: customerId,
      email: `customer-${customerId}@example.test`,
      role: 'CUSTOMER',
      authVersion: 0,
    });

    otherCustomerToken = await jwtService.signAsync({
      sub: otherCustomerId,
      email: `customer-${otherCustomerId}@example.test`,
      role: 'CUSTOMER',
      authVersion: 0,
    });

    adminToken = await jwtService.signAsync({
      sub: adminId,
      email: `admin-${adminId}@example.test`,
      role: 'ADMIN',
      authVersion: 0,
    });
  });

  beforeEach(async () => {
    await addressRepository.delete({ userId: customerId });
    await addressRepository.delete({ userId: otherCustomerId });

    await refreshTokenRepository.delete({ userId: customerId });
    await refreshTokenRepository.delete({ userId: otherCustomerId });
    await passwordResetTokenRepository.delete({ userId: customerId });

    await userRepository.update(
      { id: customerId },
      {
        status: 'ACTIVE',
        authVersion: 0,
      },
    );

    await userRepository.update(
      { id: otherCustomerId },
      {
        status: 'ACTIVE',
        authVersion: 0,
      },
    );
  });

  afterAll(async () => {
    if (dataSource?.isInitialized) {
      if (customerId) {
        await dataSource.getRepository(UserAccount).delete({
          id: customerId,
        });
      }

      if (otherCustomerId) {
        await dataSource.getRepository(UserAccount).delete({
          id: otherCustomerId,
        });
      }

      if (adminId) {
        await dataSource.getRepository(UserAccount).delete({
          id: adminId,
        });
      }

      if (secondAdminId) {
        await dataSource.getRepository(UserAccount).delete({
          id: secondAdminId,
        });
      }
    }

    await app?.close();
  });

  it('rejects requests without authentication', async () => {
    await request(app.getHttpServer()).get('/users/me/addresses').expect(401);
  });

  it('rejects admin access to customer address endpoints', async () => {
    await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);
  });

  it('creates the first address as default even when isDefault is false', async () => {
    const response = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload({ isDefault: false }))
      .expect(201);

    expect(response.body.isDefault).toBe(true);
    expect(response.body.userId).toBe(customerId);
  });

  it('creates subsequent addresses without changing the current default', async () => {
    const first = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload())
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload({ addressLine1: 'House 20, Road 10' }))
      .expect(201);

    expect(first.body.isDefault).toBe(true);
    expect(second.body.isDefault).toBe(false);

    const response = await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(response.body).toHaveLength(2);
    expect(response.body[0].isDefault).toBe(true);
  });

  it('updates an address owned by the customer', async () => {
    const created = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload())
      .expect(201);

    const response = await request(app.getHttpServer())
      .patch(`/users/me/addresses/${created.body.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ city: 'Chattogram', addressLine2: null })
      .expect(200);

    expect(response.body.city).toBe('Chattogram');
    expect(response.body.addressLine2).toBeNull();
  });

  it('changes the default address correctly', async () => {
    await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload())
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload({ addressLine1: 'House 30, Road 15' }))
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/users/me/addresses/${second.body.id}/default`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(
      response.body.filter((item: { isDefault: boolean }) => item.isDefault),
    ).toHaveLength(1);
    expect(response.body[0].id).toBe(second.body.id);
  });

  it('promotes the oldest remaining address after deleting the default', async () => {
    const first = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload())
      .expect(201);

    await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload({ addressLine1: 'House 40, Road 20' }))
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/users/me/addresses/${first.body.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    const response = await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0].isDefault).toBe(true);
  });

  it('does not allow another customer to access an address', async () => {
    const created = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload())
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/users/me/addresses/${created.body.id}`)
      .set('Authorization', `Bearer ${otherCustomerToken}`)
      .send({ city: 'Chattogram' })
      .expect(404);
  });

  it('rejects an invalid address UUID', async () => {
    await request(app.getHttpServer())
      .patch('/users/me/addresses/not-a-uuid')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ city: 'Dhaka' })
      .expect(400);
  });

  it('rejects null for non-nullable optional fields', async () => {
    await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload({ isDefault: null }))
      .expect(400);

    await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload({ label: null }))
      .expect(400);

    const created = await request(app.getHttpServer())
      .post('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .send(addressPayload())
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/users/me/addresses/${created.body.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ label: null })
      .expect(400);

    await request(app.getHttpServer())
      .patch(`/users/me/addresses/${created.body.id}`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ recipientName: null })
      .expect(400);
  });

  it('keeps exactly one default address during concurrent creation', async () => {
    const createAddress = (addressLine1: string) =>
      request(app.getHttpServer())
        .post('/users/me/addresses')
        .set('Authorization', `Bearer ${customerToken}`)
        .send(addressPayload({ addressLine1, isDefault: true }));

    const responses = await Promise.all([
      createAddress('House 50, Road 25'),
      createAddress('House 60, Road 30'),
    ]);

    expect(responses.every((response) => response.status === 201)).toBe(true);

    const addresses = await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(200);

    expect(addresses.body).toHaveLength(2);
    expect(
      addresses.body.filter((item: { isDefault: boolean }) => item.isDefault),
    ).toHaveLength(1);
  });

  it('rejects customer access to account status management', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${customerId}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(403);
  });

  it('rejects an invalid account status', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'PENDING_VERIFICATION' })
      .expect(400);
  });

  it('rejects status changes for unknown users', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${randomUUID()}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(404);
  });

  it('does not allow changing another admin account status', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${secondAdminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(400);
  });

  it('does not allow an admin to change their own status', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${adminId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(400);
  });

  it('does not increment authVersion when the status remains unchanged', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);

    const customer = await userRepository.findOneBy({ id: customerId });

    expect(customer?.status).toBe('ACTIVE');
    expect(customer?.authVersion).toBe(0);
  });

  it('increments authVersion and revokes refresh tokens when suspending a customer', async () => {
    const rawToken = randomUUID();

    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    await refreshTokenRepository.save({
      userId: customerId,
      tokenHash,
      familyId: randomUUID(),
      isPersistent: false,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      usedAt: null,
      revokedAt: null,
    });

    await request(app.getHttpServer())
      .patch(`/users/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    const customer = await userRepository.findOneBy({ id: customerId });

    const refreshToken = await refreshTokenRepository.findOneBy({ tokenHash });

    expect(customer?.status).toBe('SUSPENDED');
    expect(customer?.authVersion).toBe(1);
    expect(refreshToken?.revokedAt).not.toBeNull();
  });

  it('keeps old access tokens invalid after customer reactivation', async () => {
    // suspend the customer.
    await request(app.getHttpServer())
      .patch(`/users/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    // the old token must now be rejected.
    await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(401);

    // reactivate the customer.
    await request(app.getHttpServer())
      .patch(`/users/${customerId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'ACTIVE' })
      .expect(200);

    const customer = await userRepository.findOneBy({ id: customerId });

    expect(customer?.status).toBe('ACTIVE');
    expect(customer?.authVersion).toBe(2);

    // reactivation must not make the old token valid again.
    await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(401);

    // a newly issued token with the current authVersion should work.
    const jwtService = app.get(JwtService);

    const newToken = await jwtService.signAsync({
      sub: customerId,
      email: `customer-${customerId}@example.test`,
      role: 'CUSTOMER',
      authVersion: 2,
    });

    await request(app.getHttpServer())
      .get('/users/me/addresses')
      .set('Authorization', `Bearer ${newToken}`)
      .expect(200);
  });

  it('invalidates existing sessions after a successful password reset', async () => {
    const rawResetToken = 'a'.repeat(64);
    const rawRefreshToken = 'b'.repeat(64);

    const resetTokenHash = createHash('sha256')
      .update(rawResetToken)
      .digest('hex');

    const refreshTokenHash = createHash('sha256')
      .update(rawRefreshToken)
      .digest('hex');

    await passwordResetTokenRepository.save({
      userId: customerId,
      tokenHash: resetTokenHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      usedAt: null,
    });

    await refreshTokenRepository.save({
      userId: customerId,
      tokenHash: refreshTokenHash,
      familyId: randomUUID(),
      isPersistent: false,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      usedAt: null,
      revokedAt: null,
    });

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({
        token: rawResetToken,
        newPassword: 'NewSecurePassword123!',
      })
      .expect(200);

    const customer = await userRepository.findOneBy({ id: customerId });
    const refreshToken = await refreshTokenRepository.findOneBy({
      tokenHash: refreshTokenHash,
    });
    const resetToken = await passwordResetTokenRepository.findOneBy({
      tokenHash: resetTokenHash,
    });

    expect(customer?.authVersion).toBe(1);
    expect(refreshToken?.revokedAt).not.toBeNull();
    expect(resetToken?.usedAt).not.toBeNull();

    // The previously issued access token must no longer work.
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${customerToken}`)
      .expect(401);

    // The previous refresh token must no longer work either.
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', `refresh_token=${rawRefreshToken}`)
      .expect(401);
  });
});
