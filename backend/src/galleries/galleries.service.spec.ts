import { BadRequestException } from '@nestjs/common';
import { GalleriesService } from './galleries.service';

/**
 * Confirmation gratuite d'une sélection. Défauts d'origine couverts ici :
 *   - le forfait pouvait être dépassé quand deux clients confirmaient en même
 *     temps (course sur le quota) : la transaction est sérialisable et une
 *     annulation Postgres P2034 est rejouée une fois ;
 *   - la tranche gratuite était prise dans un ordre non déterministe, donc
 *     deux appels identiques n'offraient pas les mêmes photos : l'ordre est
 *     désormais prix décroissant puis identifiant.
 */
describe('GalleriesService.confirmSelection', () => {
  function build(photos: any[], includedUsed: number, maxSelection: number, options: { echecsP2034?: number } = {}) {
    let echecs = options.echecsP2034 ?? 0;
    const updateMany = jest.fn().mockResolvedValue({ count: photos.length });
    const tx = {
      photo: {
        findMany: jest.fn().mockResolvedValue(photos),
        count: jest.fn().mockResolvedValue(includedUsed),
        updateMany,
      },
    };
    const prisma: any = {
      gallery: { findUnique: jest.fn().mockResolvedValue({ id: 'g1', slug: 's', maxSelection }) },
      $transaction: jest.fn(async (fn: any) => {
        if (echecs > 0) { echecs -= 1; throw Object.assign(new Error('serialization'), { code: 'P2034' }); }
        return fn(tx);
      }),
    };
    const svc: any = new GalleriesService(prisma, {} as any, {} as any, {} as any);
    svc.assertPublicAccess = jest.fn().mockResolvedValue({ id: 'g1', maxSelection });
    return { svc, prisma, tx, updateMany };
  }

  const photo = (id: string, price = 0) => ({ id, price });

  it('confirme une sélection qui tient dans le forfait', async () => {
    const { svc, updateMany } = build([photo('a'), photo('b')], 0, 3);
    await expect(svc.confirmSelection('s', ['a', 'b'])).resolves.toEqual({ success: true, photoIds: ['a', 'b'] });
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('refuse de débloquer gratuitement au-delà du forfait', async () => {
    const { svc, updateMany } = build([photo('a', 5), photo('b', 5)], 1, 2, {});
    // 1 incluse déjà consommée sur 2 : la seconde photo est payante
    await expect(svc.confirmSelection('s', ['a', 'b'])).rejects.toThrow(BadRequestException);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('refuse tout quand le forfait est épuisé', async () => {
    const { svc } = build([photo('a', 5)], 5, 3);
    await expect(svc.confirmSelection('s', ['a'])).rejects.toThrow(/payante/);
  });

  it('accepte au-delà du forfait les photos à zéro euro', async () => {
    const { svc, updateMany } = build([photo('a', 0), photo('b', 0)], 5, 1);
    await expect(svc.confirmSelection('s', ['a', 'b'])).resolves.toEqual({ success: true, photoIds: ['a', 'b'] });
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('demande bien une transaction sérialisable', async () => {
    const { svc, prisma } = build([photo('a')], 0, 3);
    await svc.confirmSelection('s', ['a']);
    expect(prisma.$transaction.mock.calls[0][1]).toEqual({ isolationLevel: 'Serializable' });
  });

  it('trie la tranche gratuite de façon déterministe', async () => {
    const { svc, tx } = build([photo('a')], 0, 3);
    await svc.confirmSelection('s', ['a']);
    expect(tx.photo.findMany.mock.calls[0][0].orderBy).toEqual([{ price: 'desc' }, { id: 'asc' }]);
  });

  it('ne recompte pas une photo débloquée entre-temps', async () => {
    const { svc, updateMany } = build([photo('a')], 0, 3);
    await svc.confirmSelection('s', ['a']);
    expect(updateMany.mock.calls[0][0].where.unlocked).toBe(false);
  });

  it('rejoue une fois une annulation de sérialisation', async () => {
    const { svc, prisma } = build([photo('a')], 0, 3, { echecsP2034: 1 });
    await expect(svc.confirmSelection('s', ['a'])).resolves.toEqual({ success: true, photoIds: ['a'] });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('abandonne si la seconde tentative échoue aussi', async () => {
    const { svc, prisma } = build([photo('a')], 0, 3, { echecsP2034: 2 });
    await expect(svc.confirmSelection('s', ['a'])).rejects.toThrow();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });

  it('refuse une sélection vide sans ouvrir de transaction', async () => {
    const { svc, prisma } = build([], 0, 3);
    await expect(svc.confirmSelection('s', [])).rejects.toThrow(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuse une sélection dont aucune photo n\'est valide', async () => {
    const { svc } = build([], 0, 3);
    await expect(svc.confirmSelection('s', ['inconnu'])).rejects.toThrow(BadRequestException);
  });
});
