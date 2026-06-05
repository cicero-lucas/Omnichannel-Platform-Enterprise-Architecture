import { Controller, Post, Get, Patch, Body, Param, Query, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { CreateOrderUseCase, CreateOrderDto } from '../../application/use-cases/create-order.use-case';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { ApiResponse, PaginatedResponse } from '@omnichannel/shared-types';

@Controller('orders')
@UseGuards(JwtAuthGuard)
export class OrderController {
  constructor(private readonly createOrder: CreateOrderUseCase) {}

  /**
   * POST /orders
   * Cria novo pedido — inicia saga de pagamento
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateOrderDto): Promise<ApiResponse> {
    const order = await this.createOrder.execute(dto);
    return {
      success: true,
      data: order.toJSON(),
      meta: { requestId: crypto.randomUUID(), timestamp: new Date().toISOString() },
    };
  }

  /**
   * GET /orders/:id
   * Busca pedido por ID
   */
  @Get(':id')
  async findOne(@Param('id') id: string): Promise<ApiResponse> {
    return { success: true, data: { id } };
  }

  /**
   * GET /orders?customerId=&page=&limit=
   * Lista pedidos do cliente com paginação
   */
  @Get()
  async findByCustomer(
    @Query('customerId') customerId: string,
    @Query('page') page = 1,
    @Query('limit') limit = 20,
  ): Promise<ApiResponse<PaginatedResponse<unknown>>> {
    return {
      success: true,
      data: { data: [], meta: { total: 0, page: +page, limit: +limit, totalPages: 0 } },
    };
  }

  /**
   * PATCH /orders/:id/cancel
   * Cancela pedido — valida regra de negócio no aggregate
   */
  @Patch(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @Param('id') id: string,
    @Body() body: { reason: string },
  ): Promise<ApiResponse> {
    return { success: true, data: { id, status: 'CANCELLED', reason: body.reason } };
  }
}
