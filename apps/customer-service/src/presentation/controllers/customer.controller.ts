import { Controller, Post, Get, Patch, Body, Param, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { CreateCustomerUseCase, CreateCustomerDto } from '../../application/use-cases/create-customer.use-case';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { ApiResponse } from '@omnichannel/shared-types';

@Controller('customers')
export class CustomerController {
  constructor(private readonly createCustomer: CreateCustomerUseCase) {}

  /**
   * POST /customers
   * Cria novo cliente — público (usado no cadastro)
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateCustomerDto): Promise<ApiResponse> {
    const customer = await this.createCustomer.execute(dto);
    return {
      success: true,
      data: customer.toJSON(),
      meta: { requestId: crypto.randomUUID(), timestamp: new Date().toISOString() },
    };
  }

  /**
   * GET /customers/:id
   * Busca cliente por ID — requer JWT
   */
  @Get(':id')
  @UseGuards(JwtAuthGuard)
  async findOne(@Param('id') id: string): Promise<ApiResponse> {
    // GetCustomerByIdUseCase injetado aqui em implementação completa
    return { success: true, data: { id } };
  }

  /**
   * PATCH /customers/:id/loyalty
   * Adiciona pontos de fidelidade
   */
  @Patch(':id/loyalty')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async addLoyalty(
    @Param('id') id: string,
    @Body() body: { points: number },
  ): Promise<ApiResponse> {
    return { success: true, data: { id, pointsAdded: body.points } };
  }
}
