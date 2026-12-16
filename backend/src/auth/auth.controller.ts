import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt.guard';
import { Throttle } from '@nestjs/throttler';

/**
 * Plafonds serrés sur les points d'authentification. Sans eux, un mot de passe
 * peut être essayé des milliers de fois par minute, et le code à six chiffres
 * de la double authentification se devine par force brute en quelques minutes.
 * Les valeurs sont volontairement larges pour un humain qui se trompe, et
 * étroites pour un script.
 */
const PLAFOND_CONNEXION = { court: { ttl: 60_000, limit: 10 }, long: { ttl: 900_000, limit: 40 } };
const PLAFOND_INSCRIPTION = { court: { ttl: 60_000, limit: 3 }, long: { ttl: 3_600_000, limit: 10 } };
const PLAFOND_CODE = { court: { ttl: 60_000, limit: 8 }, long: { ttl: 900_000, limit: 25 } };

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Throttle(PLAFOND_INSCRIPTION)
  @Post('register')
  register(@Body() body: { email: string; password: string; name?: string; studioName?: string; phone?: string }) {
    return this.authService.register(body);
  }

  @Throttle(PLAFOND_CONNEXION)
  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    const user = await this.authService.validateUser(body.email, body.password);
    return this.authService.login(user);
  }

  @UseGuards(JwtAuthGuard)
  @Throttle(PLAFOND_CONNEXION)
  @Post('change-password')
  changePassword(@Req() req, @Body() body: { current: string; next: string }) {
    return this.authService.changePassword(req.user.sub, body.current, body.next);
  }

  @UseGuards(JwtAuthGuard)
  @Post('setup-2fa')
  setup2fa(@Req() req) { return this.authService.setupTotp(req.user.sub); }

  @UseGuards(JwtAuthGuard)
  @Throttle(PLAFOND_CODE)
  @Post('verify-2fa')
  verify2fa(@Req() req, @Body() body: { token: string }) { return this.authService.verifyTotp(req.user.sub, body.token); }

  /**
   * Deuxième étape de connexion. Volontairement SANS JwtAuthGuard : le jeton
   * présenté ici est le jeton intermédiaire `totp-pending`, que le guard
   * refuse à dessein. C'est loginWithTotp qui le vérifie.
   */
  @Throttle(PLAFOND_CODE)
  @Post('login-2fa')
  login2fa(@Body() body: { totp_token: string; code: string }) {
    return this.authService.loginWithTotp(body.totp_token, body.code);
  }
}
