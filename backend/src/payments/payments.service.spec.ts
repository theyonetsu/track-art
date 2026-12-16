import { BadRequestException } from '@nestjs/common';
import { PaymentsService } from './payments.service';

/**
 * Règles d'argent. Aucune base, aucun réseau : Prisma et `fetch` sont
 * remplacés par des doubles. Ce qui est verrouillé ici :
 *   - le partage commission / net au centime près ;
 *   - la découpe photos incluses / photos payantes (défaut d'origine : un
 *     quota de 30 pouvait livrer 60 photos gratuites) ;
 *   - le contrôle du montant et de la devise réellement encaissés chez PayPal
 *     (défaut d'origine : seul le statut était vérifié, donc une capture
 *     partielle ou en dollars passait pour un paiement complet).
 */
describe('PaymentsService', () => {
  function build(prisma: any = {}) {
    const email = { actif: false, sendPaymentConfirmation: jest.fn() } as any;
    const galleries = { assertPublicAccess: jest.fn(), effectiveSettings: jest.fn() } as any;
    return new PaymentsService(prisma, galleries, email);
  }

  describe('split (commission)', () => {
    const split = (amount: number, rate: number) => (build() as any).split(amount, rate);

    it('partage 100 EUR a 15 % sans perdre de centime', () => {
      const r = split(100, 15);
      expect(r).toEqual({ commissionRate: 15, platformFee: 15, netAmount: 85 });
      expect(r.platformFee + r.netAmount).toBeCloseTo(100, 2);
    });

    it('arrondit au centime sur un montant non rond', () => {
      const r = split(33.33, 15);
      expect(r.platformFee).toBeCloseTo(5, 2);
      expect(r.platformFee + r.netAmount).toBeCloseTo(33.33, 2);
    });

    it('laisse tout au photographe quand la commission vaut zéro', () => {
      expect(split(49.9, 0)).toEqual({ commissionRate: 0, platformFee: 0, netAmount: 49.9 });
    });

    it('ne rend jamais un net négatif sur de petits montants', () => {
      for (const montant of [0.01, 0.1, 1, 2.5, 7.77]) {
        const r = split(montant, 15);
        expect(r.netAmount).toBeGreaterThanOrEqual(0);
        expect(r.platformFee + r.netAmount).toBeCloseTo(montant, 2);
      }
    });
  });

  describe('splitSelection (photos incluses / payantes)', () => {
    function prismaAvec(maxSelection: number, dejaDeverrouillees: number, photos: any[]) {
      return {
        gallery: { findUnique: jest.fn().mockResolvedValue({ id: 'g1', maxSelection, expiresAt: null }) },
        photo: {
          findMany: jest.fn().mockResolvedValue(photos),
          count: jest.fn().mockResolvedValue(dejaDeverrouillees),
        },
      } as any;
    }
    const photo = (id: string, price = 5) => ({ id, price, galleryId: 'g1', unlocked: false });

    it('rend tout gratuit tant que le quota n\'est pas atteint', async () => {
      const svc: any = build(prismaAvec(3, 0, [photo('a'), photo('b')]));
      const r = await svc.splitSelection('g1', ['a', 'b']);
      expect(r.included.map((p: any) => p.id)).toEqual(['a', 'b']);
      expect(r.extras).toHaveLength(0);
      expect(r.total).toBe(0);
    });

    it('fait payer ce qui dépasse le quota', async () => {
      const svc: any = build(prismaAvec(1, 0, [photo('a'), photo('b', 7), photo('c', 3)]));
      const r = await svc.splitSelection('g1', ['a', 'b', 'c']);
      expect(r.included.map((p: any) => p.id)).toEqual(['a']);
      expect(r.extras.map((p: any) => p.id)).toEqual(['b', 'c']);
      expect(r.total).toBe(10);
    });

    it('tient compte des photos déjà offertes', async () => {
      const svc: any = build(prismaAvec(3, 3, [photo('a', 4)]));
      const r = await svc.splitSelection('g1', ['a']);
      expect(r.included).toHaveLength(0);
      expect(r.total).toBe(4);
    });

    it('ne rend jamais un quota restant négatif', async () => {
      const svc: any = build(prismaAvec(2, 5, [photo('a', 4)]));
      const r = await svc.splitSelection('g1', ['a']);
      expect(r.included).toHaveLength(0);
      expect(r.extras).toHaveLength(1);
    });

    it('conserve l\'ordre de sélection du client', async () => {
      const svc: any = build(prismaAvec(1, 0, [photo('b'), photo('a'), photo('c')]));
      const r = await svc.splitSelection('g1', ['c', 'a', 'b']);
      expect(r.included.map((p: any) => p.id)).toEqual(['c']);
      expect(r.extras.map((p: any) => p.id)).toEqual(['a', 'b']);
    });

    it('refuse une galerie expirée', async () => {
      const prisma = prismaAvec(3, 0, [photo('a')]);
      prisma.gallery.findUnique.mockResolvedValue({ id: 'g1', maxSelection: 3, expiresAt: new Date(Date.now() - 1000) });
      const svc: any = build(prisma);
      await expect(svc.splitSelection('g1', ['a'])).rejects.toThrow(BadRequestException);
    });

    it('refuse une sélection sans photo valide', async () => {
      const svc: any = build(prismaAvec(3, 0, []));
      await expect(svc.splitSelection('g1', ['inconnu'])).rejects.toThrow(BadRequestException);
    });
  });

  describe('captureOrder (contrôle du montant encaissé)', () => {
    const vraiFetch = global.fetch;
    afterEach(() => { global.fetch = vraiFetch; });

    function svcAvecCapture(amount: any, montantAttendu = 10) {
      process.env.PAYPAL_CLIENT_ID = 'id';
      process.env.PAYPAL_CLIENT_SECRET = 'secret';
      const prisma = {
        payment: {
          findUnique: jest.fn().mockResolvedValue({ id: 'p1', amount: montantAttendu, status: 'pending', paypalId: 'o1', photoIds: ['a'] }),
        },
      } as any;
      global.fetch = jest.fn()
        .mockResolvedValueOnce({ json: async () => ({ access_token: 'tok' }) })
        .mockResolvedValueOnce({ json: async () => ({ status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ amount }] } }] }) }) as any;
      const svc: any = build(prisma);
      svc.applyPayment = jest.fn().mockResolvedValue({ success: true });
      return svc;
    }

    it('accepte une capture du bon montant en euros', async () => {
      const svc = svcAvecCapture({ value: '10.00', currency_code: 'EUR' });
      await expect(svc.captureOrder('o1', 'p1')).resolves.toEqual({ success: true });
    });

    it('refuse une capture partielle', async () => {
      const svc = svcAvecCapture({ value: '1.00', currency_code: 'EUR' });
      await expect(svc.captureOrder('o1', 'p1')).rejects.toThrow(BadRequestException);
      expect(svc.applyPayment).not.toHaveBeenCalled();
    });

    it('refuse une autre devise, même pour le bon nombre', async () => {
      const svc = svcAvecCapture({ value: '10.00', currency_code: 'USD' });
      await expect(svc.captureOrder('o1', 'p1')).rejects.toThrow(BadRequestException);
    });

    it('tolère un centime d\'arrondi', async () => {
      const svc = svcAvecCapture({ value: '10.01', currency_code: 'EUR' });
      await expect(svc.captureOrder('o1', 'p1')).resolves.toEqual({ success: true });
    });

    it('refuse une commande PayPal qui ne correspond pas au paiement', async () => {
      const svc = svcAvecCapture({ value: '10.00', currency_code: 'EUR' });
      await expect(svc.captureOrder('autre-commande', 'p1')).rejects.toThrow(BadRequestException);
    });

    it('ne rejoue pas un paiement déjà complété', async () => {
      const prisma = {
        payment: { findUnique: jest.fn().mockResolvedValue({ id: 'p1', amount: 10, status: 'completed', paypalId: 'o1', photoIds: ['a', 'b'] }) },
      } as any;
      global.fetch = jest.fn() as any;
      const svc: any = build(prisma);
      await expect(svc.captureOrder('o1', 'p1')).resolves.toEqual({ success: true, photoIds: ['a', 'b'] });
      expect(global.fetch).not.toHaveBeenCalled();
    });
  });
});
