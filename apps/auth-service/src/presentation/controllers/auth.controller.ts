import { Controller, Post, Body, HttpCode, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import { AuthService } from '../../application/auth.service';
import { ApiResponse } from '@omnichannel/shared-types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/login
   * Autentica usuário — retorna JWT + refresh token (httpOnly cookie)
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: { email: string; password: string },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse> {
    const tokens = await this.authService.login(body.email, body.password);

    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return {
      success: true,
      data: { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn },
    };
  }

  /**
   * POST /auth/refresh
   * Renova access token via refresh token (httpOnly cookie)
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body() body: { refreshToken: string },
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResponse> {
    const tokens = await this.authService.refresh(body.refreshToken);

    res.cookie('refresh_token', tokens.refreshToken, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return {
      success: true,
      data: { accessToken: tokens.accessToken, expiresIn: tokens.expiresIn },
    };
  }

  /**
   * POST /auth/logout
   * Invalida refresh token
   */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Body() body: { refreshToken: string },
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.authService.logout(body.refreshToken);
    res.clearCookie('refresh_token');
  }
}
