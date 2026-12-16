import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private email: EmailService,
  ) {}

  /**
   * 04:00 — un paiement dont le client a fermé la fenêtre PayPal ou abandonné
   * le formulaire de carte reste « en attente » pour toujours et pollue la page
   * Ventes du photographe. Au-delà de 24 h, il est marqué abandonné.
   */
  @Cron('0 4 * * *')
  async expireStalePayments() {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const { count } = await this.prisma.payment.updateMany({
      where: { status: 'pending', createdAt: { lt: cutoff } },
      data: { status: 'abandoned' },
    });
    if (count) this.logger.log(`${count} paiement(s) sans suite marqué(s) abandonné(s)`);
  }

  /** 08:00 — warn clients whose gallery expires within 3 days. */
  @Cron('0 8 * * *')
  async sendExpiryWarnings() {
    const now = new Date();
    const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    const expiringSoon = await this.prisma.gallery.findMany({
      where: {
        clientEmail: { not: null },
        expiresAt: { gt: now, lte: in3Days },
      },
    });

    if (!expiringSoon.length) return;

    // Sans envoi configuré, cette tâche ne faisait rien tout en journalisant
    // « Avertissements expiration envoyés ». Le photographe doit savoir que
    // c'est à lui de prévenir, pas croire que c'est fait.
    if (!this.email.actif) {
      this.logger.warn(
        `${expiringSoon.length} galerie(s) expirent sous 3 jours, mais l'envoi d'emails n'est pas activé : ` +
          `aucun client n'a été prévenu. Le bandeau de l'espace photographe les signale.`,
      );
      return;
    }

    let envoyes = 0;
    for (const g of expiringSoon) {
      const url = `${process.env.APP_URL}/g/${g.slug}`;
      if (await this.email.sendGalleryExpiryWarning(g.clientEmail!, g.title, g.expiresAt!, url)) envoyes++;
    }
    this.logger.log(`Avertissements expiration : ${envoyes}/${expiringSoon.length} envoyé(s)`);
  }

  /** 03:00 — delete galleries past their expiry date. */
  @Cron('0 3 * * *')
  async purgeExpiredGalleries() {
    const expired = await this.prisma.gallery.findMany({
      where: { expiresAt: { lt: new Date() } },
      include: { photos: true },
    });

    for (const g of expired) {
      await Promise.all(
        g.photos.flatMap((p) => [
          this.storage.delete(p.originalKey),
          this.storage.delete(p.previewKey),
          this.storage.delete(p.watermarkKey),
        ]),
      );
      await this.prisma.gallery.delete({ where: { id: g.id } });
    }

    if (expired.length) {
      this.logger.log(`Purge : ${expired.length} galerie(s) expirée(s) supprimée(s)`);
    }
  }
}
