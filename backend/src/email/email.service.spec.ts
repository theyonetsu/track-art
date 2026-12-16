import { EmailService } from './email.service';

/**
 * Défaut d'origine : `actif` se contentait de constater que SMTP_HOST et
 * SMTP_USER étaient renseignés. En production ils l'étaient, mais l'hébergeur
 * bloque le port SMTP sortant : l'interface proposait donc un bouton « envoyer
 * le lien » condamné à échouer, et la galerie répondait « envoyé » sans que
 * rien ne parte. Ces tests verrouillent la nouvelle règle : actif est vrai si,
 * et seulement si, un transport a réellement été prouvé joignable.
 */
describe('EmailService', () => {
  const envInitial = { ...process.env };
  const vraiFetch = global.fetch;

  beforeEach(() => {
    for (const k of ['BREVO_API_KEY', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'SMTP_PORT']) delete process.env[k];
  });
  afterAll(() => { process.env = envInitial; global.fetch = vraiFetch; });

  it('est inactif sans aucune configuration', async () => {
    const svc = new EmailService();
    await svc.onModuleInit();
    expect(svc.actif).toBe(false);
  });

  it('reste inactif quand le SMTP est renseigné mais injoignable', async () => {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'a@b.fr';
    const svc = new EmailService();
    (svc as any).transporter = { verify: jest.fn().mockRejectedValue(new Error('Connection timeout')) };
    await svc.onModuleInit();
    expect(svc.actif).toBe(false);
  });

  it('devient actif quand une connexion SMTP aboutit vraiment', async () => {
    process.env.SMTP_HOST = 'localhost';
    process.env.SMTP_USER = 'a@b.fr';
    const svc = new EmailService();
    (svc as any).transporter = { verify: jest.fn().mockResolvedValue(true) };
    await svc.onModuleInit();
    expect(svc.actif).toBe(true);
  });

  it('est actif dès qu\'une clé Brevo est présente, sans tester le SMTP', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test';
    process.env.SMTP_FROM = 'contact@trackart.fr';
    const svc = new EmailService();
    const verify = jest.fn();
    (svc as any).transporter = { verify };
    await svc.onModuleInit();
    expect(svc.actif).toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });

  it('envoie par l\'API HTTP de Brevo et non par SMTP', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test';
    process.env.SMTP_FROM = 'contact@trackart.fr';
    const svc = new EmailService();
    const sendMail = jest.fn();
    (svc as any).transporter = { sendMail };
    global.fetch = jest.fn().mockResolvedValue({ ok: true }) as any;

    await (svc as any).envoyer({ to: 'client@exemple.fr', subject: 'Sujet', html: '<p>x</p>' });

    expect(sendMail).not.toHaveBeenCalled();
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as any)['api-key']).toBe('xkeysib-test');
    expect(JSON.parse(init.body).sender.email).toBe('contact@trackart.fr');
  });

  it('remonte une erreur quand Brevo refuse l\'envoi', async () => {
    process.env.BREVO_API_KEY = 'xkeysib-test';
    const svc = new EmailService();
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 401, text: async () => 'clé révoquée' }) as any;
    await expect((svc as any).envoyer({ to: 'a@b.fr', subject: 's', html: 'h' }))
      .rejects.toThrow(/401/);
  });

  it('renvoie faux plutôt que de prétendre avoir envoyé', async () => {
    const svc = new EmailService();
    await svc.onModuleInit();
    await expect(svc.sendGalleryLink('a@b.fr', 'Titre', 'https://x', 'Studio')).resolves.toBe(false);
  });
});

/** Les journaux ne doivent jamais contenir une adresse complète. */
describe('masquage des adresses dans les journaux', () => {
  const masque = (email: string) => {
    const [local, domaine] = String(email).split('@');
    if (!domaine) return '***';
    const visible = local.length > 1 ? `${local[0]}***${local[local.length - 1]}` : `${local}***`;
    return `${visible}@${domaine}`;
  };

  it('ne laisse que la première et la dernière lettre', () => {
    expect(masque('camille.durand@studio.fr')).toBe('c***d@studio.fr');
  });

  it('gère une adresse d\'une seule lettre', () => {
    expect(masque('a@b.fr')).toBe('a***@b.fr');
  });

  it('ne laisse rien passer pour une valeur qui n\'est pas une adresse', () => {
    expect(masque('pas-une-adresse')).toBe('***');
  });
});
