import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from './auth/jwt.guard';
import { SuperAdminGuard } from './auth/roles.guard';
import { PrismaService } from './prisma/prisma.service';
import { EmailService } from './email/email.service';

/**
 * Valeurs qui « remplissent » une variable sans la configurer : gabarits laissés
 * dans le fichier d'exemple, domaines de documentation. Les compter comme
 * configurées faisait mentir la sonde — /health annonçait « smtp: configured »
 * alors que SMTP_HOST valait smtp.example.com et qu'aucun e-mail ne partait.
 */
const PLACEHOLDER = /^(ton_|votre_|your_|xxx|changeme|<)|example\.(com|org)$|^$/i;

function state(value: string | undefined, extra?: (v: string) => boolean) {
  const v = (value ?? '').trim();
  if (!v) return 'missing';
  if (PLACEHOLDER.test(v)) return 'placeholder';
  if (extra && !extra(v)) return 'invalid';
  return 'configured';
}

/**
 * Sonde de santé.
 *
 * `/health` est forcément public : l'hébergeur et les sondes de disponibilité
 * l'interrogent sans jeton. Il ne doit donc rien révéler de l'installation —
 * l'ancienne version publiait à qui voulait l'état de PayPal, de Stripe, du
 * stockage, du courrier et le mode (`live` ou `sandbox`), c'est-à-dire une
 * carte des points faibles de la plateforme.
 *
 * Le détail passe sous `/health/detail`, réservé au super-administrateur.
 */
@Controller('health')
export class HealthController {
  constructor(private prisma: PrismaService, private email: EmailService) {}

  /** Public, volontairement muet : juste de quoi dire « ça répond ». */
  @Get()
  async check() {
    let db = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'error';
    }
    return { status: db === 'ok' ? 'ok' : 'degraded', time: new Date().toISOString() };
  }

  /** Diagnostic complet, réservé à l'administration de la plateforme. */
  @Get('detail')
  @UseGuards(JwtAuthGuard, SuperAdminGuard)
  async detail() {
    let db = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      db = 'error';
    }

    const paypal = state(process.env.PAYPAL_CLIENT_ID);
    const paypalSecret = state(process.env.PAYPAL_CLIENT_SECRET);
    // L'hebergeur bloque le SMTP sortant : en production c'est l'API HTTP de
    // Brevo qui fait foi, le SMTP ne sert qu'en developpement local.
    const brevo = state(process.env.BREVO_API_KEY);
    const expediteur = state(process.env.SMTP_FROM);
    // On rapporte ce qui marche vraiment, pas ce qui est renseigne : des
    // variables SMTP completes mais injoignables affichaient « configured »
    // alors qu'aucun e-mail ne pouvait partir.
    const smtp = this.email.actif
      ? (brevo === 'configured' && expediteur !== 'configured' ? expediteur : 'configured')
      : brevo === 'configured'
        ? brevo
        : 'unreachable';
    const smtpUser = 'configured';
    const storage = process.env.R2_ENDPOINT ? 'r2' : 'minio';

    return {
      status: db === 'ok' ? 'ok' : 'degraded',
      db,
      paypal: paypal === 'configured' && paypalSecret === 'configured' ? 'configured' : paypal === 'configured' ? paypalSecret : paypal,
      stripe: state(process.env.STRIPE_SECRET_KEY, (v) => v.startsWith('sk_')),
      smtp: smtp === 'configured' && smtpUser === 'configured' ? 'configured' : smtp === 'configured' ? smtpUser : smtp,
      storage,
      email: brevo === 'configured' ? 'brevo-api' : this.email.actif ? 'smtp' : 'none',
      mode: process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox',
      time: new Date().toISOString(),
    };
  }
}
