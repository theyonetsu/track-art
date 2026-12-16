import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

/**
 * Les journaux d'un hébergeur sont conservés et consultables : y écrire une
 * adresse email en clair, c'est enregistrer une donnée personnelle sans
 * nécessité. On garde juste de quoi reconnaître une adresse pendant un
 * dépannage : « camille.durand@studio.fr » devient « c***d@studio.fr ».
 */
function masque(email: string) {
  const [local, domaine] = String(email).split('@');
  if (!domaine) return '***';
  const visible = local.length > 1 ? `${local[0]}***${local[local.length - 1]}` : `${local}***`;
  return `${visible}@${domaine}`;
}

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter;

  /**
   * Vrai seulement si une connexion SMTP a RÉELLEMENT abouti au démarrage.
   *
   * Se contenter de « SMTP_HOST et SMTP_USER sont renseignés » était faux : en
   * production ils le sont (smtp.gmail.com), mais l'hébergeur bloque le port et
   * aucune connexion n'aboutit jamais. L'interface croyait donc l'envoi
   * possible et proposait un bouton condamné à échouer.
   */
  private smtpOperationnel = false;

  /**
   * Railway bloque les connexions SMTP sortantes (vérifié le 16/12/2026 : les
   * ports 587 ET 465 expirent en « Connection timeout », quel que soit le
   * fournisseur). Aucun serveur SMTP n'est donc joignable depuis la production.
   * On envoie par l'API HTTP de Brevo, qui passe par le port 443 comme
   * n'importe quelle requête web. Le SMTP reste branché pour le développement
   * local, où il fonctionne très bien.
   */
  private get viaBrevo() {
    return !!process.env.BREVO_API_KEY;
  }

  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT ?? '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
    });
  }

  async onModuleInit() {
    if (this.viaBrevo) {
      this.logger.log(`Envoi des emails par l'API Brevo, expéditeur ${masque(this.fromAddress)}`);
      return;
    }
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
      this.logger.warn("Aucun envoi d'email configuré. En production, renseignez BREVO_API_KEY : le SMTP sortant est bloqué par l'hébergeur.");
      return;
    }
    try {
      await this.transporter.verify();
      this.smtpOperationnel = true;
      this.logger.log(`SMTP connecté : ${process.env.SMTP_HOST}:${process.env.SMTP_PORT}`);
    } catch (err) {
      this.smtpOperationnel = false;
      this.logger.error(
        `Impossible de se connecter au serveur SMTP : ${err.message}. ` +
          `Aucun email ne partira. Sur un hébergeur qui bloque le SMTP sortant, utilisez BREVO_API_KEY.`,
      );
    }
  }

  private get fromAddress() {
    return process.env.SMTP_FROM ?? process.env.SMTP_USER ?? '';
  }

  /** Point de passage unique : c'est ici qu'on choisit le transport. */
  private async envoyer(options: { to: string; subject: string; html: string }) {
    if (!this.viaBrevo) {
      await this.transporter.sendMail({ from: this.from, ...options });
      return;
    }
    const reponse = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY!,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Track.Art', email: this.fromAddress },
        to: [{ email: options.to }],
        subject: options.subject,
        htmlContent: options.html,
      }),
    });
    if (!reponse.ok) {
      // Le corps d'erreur de Brevo dit précisément ce qui cloche (expéditeur
      // non validé, clé révoquée, quota) : le perdre rendrait le dépannage aveugle.
      const detail = await reponse.text().catch(() => '');
      throw new Error(`Brevo a refusé l'envoi (${reponse.status}) ${detail.slice(0, 300)}`);
    }
  }

  private get from() {
    return `"Track.Art" <${process.env.SMTP_FROM ?? process.env.SMTP_USER}>`;
  }

  private isConfigured() {
    return this.actif;
  }

  /**
   * Public, parce que les appelants doivent pouvoir le savoir AVANT d'agir.
   * Sans ça, sendLink répondait « { sent: true } » alors que rien n'était parti
   * et l'interface affichait « Lien envoyé » : le pire des cas, un échec
   * silencieux présenté comme un succès.
   */
  get actif() {
    return this.viaBrevo || this.smtpOperationnel;
  }

  async sendGalleryLink(to: string, galleryTitle: string, galleryUrl: string, studioName?: string): Promise<boolean> {
    if (!this.isConfigured()) {
      this.logger.warn("Envoi d'email non configuré — lien de galerie non envoyé");
      return false;
    }
    try {
      await this.envoyer({
        to,
        subject: `Votre galerie photo : ${galleryTitle}`,
        html: this.wrapTemplate(`
          <h1 style="color:#1a1a1a;font-size:24px;margin-bottom:16px;">Votre galerie photo est prête</h1>
          <p style="color:#444;line-height:1.6;">Bonjour,</p>
          <p style="color:#444;line-height:1.6;">${studioName ? `<strong>${studioName}</strong> a` : 'Votre photographe a'} partagé la galerie <strong>${galleryTitle}</strong> avec vous.</p>
          <p style="margin:32px 0;">
            <a href="${galleryUrl}" style="background:#221B18;color:#EFE6DA;padding:14px 28px;text-decoration:none;font-weight:bold;letter-spacing:1px;display:inline-block;">
              Voir ma galerie
            </a>
          </p>
          <p style="color:#888;font-size:14px;">Ce lien est personnel. La galerie reste ouverte pendant une durée limitée à partir de votre première visite.</p>
        `),
      });
      this.logger.log(`Lien galerie envoyé à ${masque(to)}`);
      return true;
    } catch (err) {
      this.logger.error(`Échec envoi email à ${masque(to)} : ${err.message}`);
      return false;
    }
  }

  async sendGalleryExpiryWarning(to: string, galleryTitle: string, expiresAt: Date, galleryUrl: string): Promise<boolean> {
    if (!this.isConfigured()) return false;
    const days = Math.ceil((expiresAt.getTime() - Date.now()) / 86400000);
    try {
      await this.envoyer({
        to,
        subject: `Votre galerie "${galleryTitle}" expire dans ${days} jour${days > 1 ? 's' : ''}`,
        html: this.wrapTemplate(`
          <h1 style="color:#c0392b;font-size:24px;margin-bottom:16px;">Votre galerie expire bientôt</h1>
          <p style="color:#444;line-height:1.6;">La galerie <strong>${galleryTitle}</strong> expire dans <strong>${days} jour${days > 1 ? 's' : ''}</strong>.</p>
          <p style="color:#444;line-height:1.6;">Sélectionnez et téléchargez vos photos avant cette date.</p>
          <p style="margin:32px 0;">
            <a href="${galleryUrl}" style="background:#221B18;color:#EFE6DA;padding:14px 28px;text-decoration:none;font-weight:bold;letter-spacing:1px;display:inline-block;">
              Accéder à ma galerie
            </a>
          </p>
        `),
      });
      this.logger.log(`Avertissement expiration envoyé à ${masque(to)}`);
      return true;
    } catch (err) {
      this.logger.error(`Échec envoi expiration à ${masque(to)} : ${err.message}`);
      return false;
    }
  }

  async sendPaymentConfirmation(to: string, galleryTitle: string, galleryUrl: string, photoCount: number): Promise<boolean> {
    if (!this.isConfigured()) return false;
    try {
      await this.envoyer({
        to,
        subject: `Paiement confirmé — ${galleryTitle}`,
        html: this.wrapTemplate(`
          <h1 style="color:#27ae60;font-size:24px;margin-bottom:16px;">Paiement confirmé ✓</h1>
          <p style="color:#444;line-height:1.6;"><strong>${photoCount} photo${photoCount > 1 ? 's' : ''}</strong> de la galerie <strong>${galleryTitle}</strong> ont été déverrouillées.</p>
          <p style="margin:32px 0;">
            <a href="${galleryUrl}" style="background:#221B18;color:#EFE6DA;padding:14px 28px;text-decoration:none;font-weight:bold;letter-spacing:1px;display:inline-block;">
              Télécharger mes photos
            </a>
          </p>
        `),
      });
      this.logger.log(`Confirmation paiement envoyée à ${masque(to)}`);
      return true;
    } catch (err) {
      this.logger.error(`Échec envoi confirmation à ${masque(to)} : ${err.message}`);
      return false;
    }
  }

  private wrapTemplate(content: string): string {
    return `
      <div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;padding:32px;background:#EFE6DA;color:#221B18;">
        ${content}
        <hr style="border:none;border-top:1px solid #eee;margin:32px 0;">
        <p style="color:#7C6C62;font-size:12px;text-align:center;letter-spacing:2px;">TRACK.ART — GALERIES PRIVÉES POUR PHOTOGRAPHES</p>
      </div>`;
  }
}
