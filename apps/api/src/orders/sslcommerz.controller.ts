import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';

import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { SslcommerzService } from './sslcommerz.service.js';

@Controller('payments/sslcommerz')
export class SslcommerzController {
  private readonly logger = new Logger(SslcommerzController.name);

  constructor(
    private readonly sslcommerzService: SslcommerzService,
    private readonly configService: ConfigService,
  ) {}

  @Post('orders/:orderId/session')
  @UseGuards(JwtAuthGuard)
  createPaymentSession(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.sslcommerzService.createPaymentSession(orderId, request.user);
  }

  @Post('ipn')
  @HttpCode(HttpStatus.OK)
  async ipn(@Body() payload: Record<string, unknown>) {
    await this.sslcommerzService.processNotification(payload);
    return { received: true };
  }

  @Post('success')
  async success(
    @Body() payload: Record<string, unknown>,
    @Res() response: Response,
  ) {
    return this.redirectAfterNotification(payload, response);
  }

  @Post('fail')
  async fail(
    @Body() payload: Record<string, unknown>,
    @Res() response: Response,
  ) {
    return this.redirectAfterNotification(payload, response);
  }

  @Post('cancel')
  async cancel(
    @Body() payload: Record<string, unknown>,
    @Res() response: Response,
  ) {
    return this.redirectAfterNotification(payload, response);
  }

  private async redirectAfterNotification(
    payload: Record<string, unknown>,
    response: Response,
  ) {
    const frontendUrl =
      this.configService.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
    const target = new URL('/account/orders', frontendUrl);

    try {
      const result = await this.sslcommerzService.processNotification(payload);
      target.searchParams.set('payment', result.outcome);
      target.searchParams.set('placed', result.orderNumber);
    } catch (error) {
      const transactionId = payload.tran_id;

      this.logger.warn(
        `SSLCOMMERZ browser callback could not be verified: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );

      target.searchParams.set('payment', 'pending');

      // Display-only reference. Never use this value to confirm payment.
      if (
        typeof transactionId === 'string' &&
        /^VLT-[A-F0-9]{20}$/.test(transactionId)
      ) {
        target.searchParams.set('placed', transactionId);
      }
    }

    return response.redirect(302, target.toString());
  }
}
