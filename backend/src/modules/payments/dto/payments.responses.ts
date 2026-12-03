import { ApiProperty } from '@nestjs/swagger';

export class PaymentResponse {
  @ApiProperty()
  id!: number;

  @ApiProperty()
  saleId!: number;

  @ApiProperty()
  provider!: string;

  @ApiProperty()
  providerOrderId!: string;

  @ApiProperty({ nullable: true })
  captureId!: string | null;

  @ApiProperty()
  amount!: number;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class CreateOrderResponse {
  @ApiProperty()
  paymentId!: number;

  @ApiProperty()
  approvalUrl!: string;
}

export { PaymentResponse as PaymentResponseDto, CreateOrderResponse as CreateOrderResponseDto };
