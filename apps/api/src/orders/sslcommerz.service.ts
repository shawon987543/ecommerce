import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

import { UserAccount } from '../database/entities/user-account.entity.js';
import {
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from './entities/order.entity.js';
import { OrdersService } from './orders.service.js';

type GatewayTransaction = {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  currency_type?: string;
  currency_amount?: string;
  risk_level?: string | number;
};

type PaymentOutcome = 'success' | 'failed' | 'pending' | 'review';

@Injectable()
export class SslcommerzService {
  constructor(
    private readonly configService: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly ordersService: OrdersService,
  ) {}

  async createPaymentSession(
    orderId: string,
    customer: UserAccount,
  ): Promise<{ gatewayPageUrl: string }> {
    if (customer.role !== 'CUSTOMER') {
      throw new ForbiddenException('Only customers can start online payments.');
    }

    return this.dataSource.transaction(async (manager) => {
      const orderRepository = manager.getRepository(Order);

      // Serialize payment-session creation for this order.
      const order = await orderRepository
        .createQueryBuilder('order')
        .leftJoinAndSelect('order.items', 'items')
        .where('order.id = :orderId', { orderId })
        .andWhere('order.userId = :userId', { userId: customer.id })
        .setLock('pessimistic_write', undefined, ['order'])
        .getOne();

      if (!order) {
        throw new NotFoundException('Order not found.');
      }

      if (
        order.paymentMethod !== PaymentMethod.ONLINE ||
        order.status !== OrderStatus.PENDING_PAYMENT ||
        order.paymentStatus !== PaymentStatus.PENDING
      ) {
        throw new BadRequestException('Order is not awaiting online payment.');
      }

      if (
        !order.reservationExpiresAt ||
        order.reservationExpiresAt <= new Date()
      ) {
        throw new BadRequestException(
          'The stock reservation has expired. Place a new order.',
        );
      }

      const totalAmount = Number(order.total);

      if (
        !Number.isFinite(totalAmount) ||
        totalAmount < 10 ||
        totalAmount > 500_000
      ) {
        throw new BadRequestException(
          'Online payment amount must be between BDT 10.00 and BDT 500,000.00.',
        );
      }

      // Reuse the previously created gateway session.
      if (order.paymentGatewayUrl && order.paymentGatewaySessionKey) {
        return { gatewayPageUrl: order.paymentGatewayUrl };
      }

      const storeId = this.configService.get<string>('SSLCOMMERZ_STORE_ID');
      const storePassword = this.configService.get<string>(
        'SSLCOMMERZ_STORE_PASSWORD',
      );
      const publicApiUrl = this.configService.get<string>('API_PUBLIC_URL');

      if (!storeId || !storePassword || !publicApiUrl) {
        throw new InternalServerErrorException(
          'SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD and API_PUBLIC_URL must be configured.',
        );
      }

      const account = await manager.getRepository(UserAccount).findOne({
        where: { id: customer.id },
      });

      if (!account) {
        throw new NotFoundException('Customer account not found.');
      }

      if (account.email.length > 50) {
        throw new BadRequestException(
          'Customer email exceeds the SSLCOMMERZ 50-character limit.',
        );
      }

      const apiBase = this.getApiBaseUrl();
      const apiUrl = publicApiUrl.replace(/\/+$/, '');

      const totalItems = order.items.reduce(
        (sum, item) => sum + item.quantity,
        0,
      );

      const productName = order.items
        .map((item) => item.productName)
        .join(', ')
        .slice(0, 255);

      const parameters = new URLSearchParams({
        store_id: storeId,
        store_passwd: storePassword,
        total_amount: totalAmount.toFixed(2),
        currency: 'BDT',
        tran_id: order.orderNumber,
        success_url: `${apiUrl}/payments/sslcommerz/success`,
        fail_url: `${apiUrl}/payments/sslcommerz/fail`,
        cancel_url: `${apiUrl}/payments/sslcommerz/cancel`,
        ipn_url: `${apiUrl}/payments/sslcommerz/ipn`,
        cus_name: order.recipientName.slice(0, 50),
        cus_email: account.email,
        cus_add1: order.addressLine1.slice(0, 50),
        cus_add2: (order.addressLine2 ?? '').slice(0, 50),
        cus_city: order.city.slice(0, 50),
        cus_state: (order.state ?? '').slice(0, 50),
        cus_postcode: order.postalCode.slice(0, 30),
        cus_country: order.country.slice(0, 50),
        cus_phone: order.phoneNumber.slice(0, 20),
        shipping_method: 'YES',
        num_of_item: String(totalItems),
        ship_name: order.recipientName.slice(0, 50),
        ship_add1: order.addressLine1.slice(0, 50),
        ship_add2: (order.addressLine2 ?? '').slice(0, 50),
        ship_city: order.city.slice(0, 50),
        ship_state: (order.state ?? '').slice(0, 50),
        ship_postcode: order.postalCode.slice(0, 50),
        ship_country: order.country.slice(0, 50),
        product_name: productName || 'Electronics',
        product_category: 'Electronics',
        product_profile: 'physical-goods',
      });

      const response = await this.gatewayFetch(
        `${apiBase}/gwprocess/v4/api.php`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: parameters,
        },
      );

      const session = (await response.json().catch(() => null)) as {
        status?: string;
        sessionkey?: string;
        GatewayPageURL?: string;
        failedreason?: string;
      } | null;

      if (
        !response.ok ||
        session?.status?.toLowerCase() !== 'success' ||
        !session.sessionkey ||
        !session.GatewayPageURL
      ) {
        throw new BadGatewayException(
          session?.failedreason ||
            'SSLCOMMERZ could not create a payment session.',
        );
      }

      let gatewayUrl: URL;

      try {
        gatewayUrl = new URL(session.GatewayPageURL);
      } catch {
        throw new BadGatewayException(
          'SSLCOMMERZ returned an invalid gateway URL.',
        );
      }

      if (
        gatewayUrl.protocol !== 'https:' ||
        gatewayUrl.hostname !== new URL(apiBase).hostname
      ) {
        throw new BadGatewayException(
          'SSLCOMMERZ returned an unexpected gateway URL.',
        );
      }

      const normalizedGatewayUrl = gatewayUrl.toString();

      order.paymentGatewaySessionKey = session.sessionkey;
      order.paymentGatewayUrl = normalizedGatewayUrl;

      await orderRepository.save(order);

      return { gatewayPageUrl: normalizedGatewayUrl };
    });
  }

  async processNotification(
    payload: Record<string, unknown>,
  ): Promise<{ orderNumber: string; outcome: PaymentOutcome }> {
    const transactionId = this.asString(payload.tran_id);
    if (!transactionId) {
      throw new BadRequestException('Missing SSLCOMMERZ transaction ID.');
    }

    const order = await this.dataSource.getRepository(Order).findOne({
      where: {
        orderNumber: transactionId,
        paymentMethod: PaymentMethod.ONLINE,
      },
    });
    if (!order) throw new NotFoundException('Payment order not found.');

    const remote = await this.queryTransaction(order.orderNumber);
    if (remote.tran_id !== order.orderNumber) {
      throw new BadRequestException(
        'SSLCOMMERZ transaction does not match the order.',
      );
    }

    const status = (remote.status ?? '').toUpperCase();

    if (status === 'VALID' || status === 'VALIDATED') {
      const validationId = this.asString(remote.val_id);
      if (!validationId) {
        throw new BadRequestException(
          'SSLCOMMERZ transaction query did not return a validation ID.',
        );
      }

      const verified = await this.validateTransaction(validationId);
      try {
        this.assertPaidTransactionMatches(order, verified);
      } catch {
        await this.ordersService.flagPaymentForReview(
          order.id,
          'SSLCOMMERZ validated a transaction, but its amount or currency did not match the order. Manual reconciliation required.',
        );
        return { orderNumber: order.orderNumber, outcome: 'review' };
      }

      if (String(verified.risk_level ?? '') !== '0') {
        await this.ordersService.flagPaymentForReview(
          order.id,
          `SSLCOMMERZ flagged payment as high risk (${verified.risk_level}).`,
        );
        return { orderNumber: order.orderNumber, outcome: 'review' };
      }

      try {
        await this.ordersService.confirmPayment(order.id);
        return {
          orderNumber: order.orderNumber,
          outcome: 'success',
        };
      } catch (error) {
        const latest = await this.dataSource.getRepository(Order).findOne({
          where: { id: order.id },
        });

        // A concurrent callback may already have confirmed payment.
        if (latest?.paymentStatus === PaymentStatus.PAID) {
          return {
            orderNumber: order.orderNumber,
            outcome: 'success',
          };
        }

        if (!latest) {
          throw error;
        }

        const reservationExpired =
          !latest.reservationExpiresAt ||
          latest.reservationExpiresAt <= new Date();

        const orderNoLongerEligible =
          latest.status !== OrderStatus.PENDING_PAYMENT ||
          latest.paymentStatus !== PaymentStatus.PENDING;

        // Only verified payment with a closed/expired reservation
        // should enter manual reconciliation.
        if (reservationExpired || orderNoLongerEligible) {
          await this.ordersService.flagPaymentForReview(
            order.id,
            'SSLCOMMERZ verified payment, but the stock reservation expired or the order was already closed. Manual refund/reconciliation required.',
          );

          return {
            orderNumber: order.orderNumber,
            outcome: 'review',
          };
        }

        // Inventory inconsistency, database failure, or unexpected errors
        // must propagate.
        throw error;
      }
    }

    if (['FAILED', 'CANCELLED', 'EXPIRED', 'UNATTEMPTED'].includes(status)) {
      if (order.paymentStatus === PaymentStatus.PAID) {
        return { orderNumber: order.orderNumber, outcome: 'success' };
      }
      if (order.paymentStatus === PaymentStatus.REFUND_PENDING) {
        return { orderNumber: order.orderNumber, outcome: 'review' };
      }
      await this.ordersService.failPayment(order.id);
      return { orderNumber: order.orderNumber, outcome: 'failed' };
    }

    if (status === 'PENDING') {
      return { orderNumber: order.orderNumber, outcome: 'pending' };
    }

    throw new BadRequestException(
      `Unrecognized SSLCOMMERZ transaction status: ${status || 'empty'}.`,
    );
  }

  private async gatewayFetch(
    input: string | URL,
    init?: RequestInit,
  ): Promise<Response> {
    try {
      return await fetch(input, {
        ...init,
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException(
        'SSLCOMMERZ request timed out or could not be completed.',
      );
    }
  }

  private getApiBaseUrl(): string {
    const sandbox =
      this.configService.get<string>('SSLCOMMERZ_SANDBOX') !== 'false';
    return sandbox
      ? 'https://sandbox.sslcommerz.com'
      : 'https://securepay.sslcommerz.com';
  }

  private async queryTransaction(
    transactionId: string,
  ): Promise<GatewayTransaction> {
    const storeId = this.configService.get<string>('SSLCOMMERZ_STORE_ID');
    const storePassword = this.configService.get<string>(
      'SSLCOMMERZ_STORE_PASSWORD',
    );
    if (!storeId || !storePassword) {
      throw new InternalServerErrorException(
        'SSLCOMMERZ credentials are not configured.',
      );
    }

    const url = new URL(
      '/validator/api/merchantTransIDvalidationAPI.php',
      this.getApiBaseUrl(),
    );
    url.searchParams.set('tran_id', transactionId);
    url.searchParams.set('store_id', storeId);
    url.searchParams.set('store_passwd', storePassword);
    url.searchParams.set('format', 'json');

    const response = await this.gatewayFetch(url);
    if (!response.ok) {
      throw new BadGatewayException('SSLCOMMERZ transaction query failed.');
    }

    const result = (await response.json().catch(() => null)) as {
      APIConnect?: string;
      no_of_trans_found?: number | string;
      element?: GatewayTransaction[];
    } | null;

    if (result?.APIConnect !== 'DONE' || !Array.isArray(result.element)) {
      throw new BadGatewayException(
        'SSLCOMMERZ transaction query returned an invalid response.',
      );
    }

    const transaction = result.element.find(
      (item) => item.tran_id === transactionId,
    );

    if (
      !transaction ||
      !transaction.status ||
      !transaction.val_id ||
      transaction.tran_id !== transactionId
    ) {
      throw new BadGatewayException(
        'SSLCOMMERZ could not find a verifiable transaction for this order.',
      );
    }

    return transaction;
  }

  private async validateTransaction(
    validationId: string,
  ): Promise<GatewayTransaction> {
    const storeId = this.configService.get<string>('SSLCOMMERZ_STORE_ID');
    const storePassword = this.configService.get<string>(
      'SSLCOMMERZ_STORE_PASSWORD',
    );
    if (!storeId || !storePassword) {
      throw new InternalServerErrorException(
        'SSLCOMMERZ credentials are not configured.',
      );
    }

    const url = new URL(
      '/validator/api/validationserverAPI.php',
      this.getApiBaseUrl(),
    );
    url.searchParams.set('val_id', validationId);
    url.searchParams.set('store_id', storeId);
    url.searchParams.set('store_passwd', storePassword);
    url.searchParams.set('format', 'json');

    const response = await this.gatewayFetch(url);
    if (!response.ok)
      throw new BadGatewayException('SSLCOMMERZ payment validation failed.');
    const result = (await response.json()) as GatewayTransaction;
    if (!['VALID', 'VALIDATED'].includes((result.status ?? '').toUpperCase())) {
      throw new BadRequestException(
        'SSLCOMMERZ did not validate this payment as successful.',
      );
    }
    return result;
  }

  private assertPaidTransactionMatches(
    order: Order,
    transaction: GatewayTransaction,
  ): void {
    if (transaction.tran_id !== order.orderNumber) {
      throw new BadRequestException(
        'Validated transaction ID does not match this order.',
      );
    }
    const expectedAmount = Number(order.total);
    const amount = Number(transaction.amount);
    const currencyAmount = Number(transaction.currency_amount);

    if (
      !Number.isFinite(expectedAmount) ||
      !Number.isFinite(amount) ||
      !Number.isFinite(currencyAmount) ||
      amount.toFixed(2) !== expectedAmount.toFixed(2) ||
      currencyAmount.toFixed(2) !== expectedAmount.toFixed(2)
    ) {
      throw new BadRequestException(
        'Validated payment amount does not match the order total.',
      );
    }
    if (
      transaction.currency_type?.toUpperCase() !== 'BDT' ||
      transaction.currency?.toUpperCase() !== 'BDT'
    ) {
      throw new BadRequestException('Validated payment currency is not BDT.');
    }
  }

  private asString(value: unknown): string | null {
    return typeof value === 'string' && value.trim().length > 0
      ? value.trim()
      : null;
  }
}
