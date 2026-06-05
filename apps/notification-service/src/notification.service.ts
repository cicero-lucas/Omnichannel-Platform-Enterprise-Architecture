import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { OmnichannelKafkaClient } from '@omnichannel/kafka-client';
import { KafkaEvent, OrderCreatedPayload, PaymentApprovedPayload } from '@omnichannel/shared-types';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

@Injectable()
export class NotificationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationService.name);
  private readonly ses = new SESClient({ region: process.env.AWS_REGION ?? 'us-east-1' });
  private readonly sns = new SNSClient({ region: process.env.AWS_REGION ?? 'us-east-1' });

  constructor(private readonly kafka: OmnichannelKafkaClient) {}

  async onModuleInit(): Promise<void> {
    await this.kafka.connect();
    await this.subscribeToOrderCreated();
    await this.subscribeToPaymentApproved();
  }

  async onModuleDestroy(): Promise<void> {
    await this.kafka.disconnect();
  }

  private async subscribeToOrderCreated(): Promise<void> {
    await this.kafka.consume({
      topic: 'order.created',
      dlqTopic: 'order.created.DLQ',
      handler: async (event: KafkaEvent<OrderCreatedPayload>) => {
        const { customerId, orderId, totalAmount } = event.payload;
        this.logger.log({ customerId, orderId }, 'Sending order confirmation');
        await this.sendEmail({
          to: 'customer@example.com',  // buscado do customer-service em produção
          subject: `Pedido #${orderId} confirmado`,
          body: `Seu pedido de R$ ${totalAmount.toFixed(2)} foi recebido com sucesso!`,
        });
      },
    });
  }

  private async subscribeToPaymentApproved(): Promise<void> {
    await this.kafka.consume({
      topic: 'payment.approved',
      dlqTopic: 'payment.approved.DLQ',
      handler: async (event: KafkaEvent<PaymentApprovedPayload>) => {
        const { orderId, amount } = event.payload;
        this.logger.log({ orderId }, 'Sending payment confirmation');
        await this.sendSms({
          phoneNumber: '+5511999999999',  // buscado do customer-service em produção
          message: `Pagamento de R$ ${amount.toFixed(2)} aprovado para o pedido #${orderId}`,
        });
      },
    });
  }

  private async sendEmail(params: { to: string; subject: string; body: string }): Promise<void> {
    await this.ses.send(new SendEmailCommand({
      Source: process.env.SES_FROM_EMAIL!,
      Destination: { ToAddresses: [params.to] },
      Message: {
        Subject: { Data: params.subject },
        Body: { Text: { Data: params.body } },
      },
    }));
  }

  private async sendSms(params: { phoneNumber: string; message: string }): Promise<void> {
    await this.sns.send(new PublishCommand({
      PhoneNumber: params.phoneNumber,
      Message: params.message,
    }));
  }
}
