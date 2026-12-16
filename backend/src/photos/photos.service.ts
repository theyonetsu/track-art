import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ImageProcessingService } from '../image-processing/image-processing.service';
import { GalleriesService } from '../galleries/galleries.service';

import { Actor, ownerWhere, requireUserId } from '../auth/actor';

@Injectable()
export class PhotosService {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
    private imageProcessing: ImageProcessingService,
    private galleries: GalleriesService,
  ) {}

  private async ownedGallery(galleryId: string, actor: Actor) {
    const g = await this.prisma.gallery.findFirst({ where: { id: galleryId, ...ownerWhere(actor) } });
    if (!g) throw new NotFoundException('Galerie introuvable');
    return g;
  }

  private async ownedPhoto(id: string, actor: Actor) {
    const p = await this.prisma.photo.findUnique({ where: { id }, include: { gallery: true } });
    if (!p || (actor.role !== 'SUPERADMIN' && p.gallery.userId !== requireUserId(actor))) throw new NotFoundException('Photo introuvable');
    return p;
  }

  async uploadToGallery(galleryId: string, actor: Actor, files: Express.Multer.File[]) {
    const gallery = await this.ownedGallery(galleryId, actor);
    const settings = await this.galleries.effectiveSettings(gallery);
    const last = await this.prisma.photo.findFirst({ where: { galleryId }, orderBy: { sortOrder: 'desc' } });
    const order = (last?.sortOrder ?? 0) + 1;

    /**
     * Les photos étaient traitées une par une : pour chacune, le serveur
     * attendait sharp, puis attendait Cloudflare, pendant que le client ne
     * faisait rien. Sur un lot de 20, ces attentes s'additionnaient.
     *
     * On en traite 3 de front. Pas davantage : une photo de reflex décompressée
     * occupe plus de 70 Mo en mémoire, et sharp sature le processeur. Trois est
     * le compromis entre le gain et le risque de faire tomber le conteneur.
     *
     * L'ordre d'affichage est figé AVANT de paralléliser, à partir de l'index
     * du fichier : sans ça, les photos arriveraient dans l'ordre où elles
     * finissent, et le photographe retrouverait sa série mélangée.
     */
    const EN_PARALLELE = 3;
    const results: Awaited<ReturnType<typeof this.prisma.photo.create>>[] = new Array(files.length);

    const traiter = async (file: Express.Multer.File, index: number) => {
      const photoId = randomUUID();
      const base = `galleries/${galleryId}/${photoId}`;
      const [preview, watermark, meta] = await Promise.all([
        this.imageProcessing.generatePreview(file.buffer),
        this.imageProcessing.generateWatermark(file.buffer, settings.watermarkText),
        this.imageProcessing.metadata(file.buffer),
      ]);
      await Promise.all([
        this.storage.upload(`${base}-original`, file.buffer, file.mimetype),
        this.storage.upload(`${base}-preview`, preview, 'image/jpeg'),
        this.storage.upload(`${base}-watermark`, watermark, 'image/jpeg'),
      ]);
      results[index] = await this.prisma.photo.create({
        data: {
          id: photoId, galleryId,
          originalKey: `${base}-original`, previewKey: `${base}-preview`, watermarkKey: `${base}-watermark`,
          filename: file.originalname?.slice(0, 200) ?? null,
          width: meta.width ?? null, height: meta.height ?? null,
          price: settings.extraPhotoPrice,
          sortOrder: order + index,
        },
      });
    };

    let curseur = 0;
    const ouvrier = async () => {
      while (curseur < files.length) {
        const i = curseur++;
        await traiter(files[i], i);
      }
    };
    await Promise.all(Array.from({ length: Math.min(EN_PARALLELE, files.length) }, ouvrier));
    if (!gallery.coverPhotoId && results.length) {
      await this.prisma.gallery.update({ where: { id: galleryId }, data: { coverPhotoId: results[0].id } });
    }
    return results;
  }

  /** Public — watermark uniquement ; original si déverrouillée ET téléchargement HD autorisé. */
  async findByGallery(galleryId: string, token?: string) {
    const gallery = await this.galleries.assertPublicAccess(galleryId, token);
    const photos = await this.prisma.photo.findMany({ where: { galleryId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    return Promise.all(
      photos.map(async (photo, i) => ({
        id: photo.id,
        galleryId: photo.galleryId,
        unlocked: photo.unlocked,
        price: photo.price,
        width: photo.width,
        height: photo.height,
        createdAt: photo.createdAt,
        watermarkUrl: await this.storage.getSignedUrl(photo.watermarkKey),
        filename: photo.filename ?? `photo-${String(i + 1).padStart(3, '0')}.jpg`,
        originalUrl: photo.unlocked && gallery.allowHdDownload
          ? await this.storage.getSignedUrl(photo.originalKey, 3600, { filename: photo.filename ?? `photo-${String(i + 1).padStart(3, '0')}.jpg` })
          : null,
        isCover: gallery.coverPhotoId === photo.id,
      })),
    );
  }

  /** Photographe — toutes les URLs. */
  async findByGalleryAdmin(galleryId: string, actor: Actor) {
    const gallery = await this.ownedGallery(galleryId, actor);
    const photos = await this.prisma.photo.findMany({ where: { galleryId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    return Promise.all(
      photos.map(async (photo) => {
        const [previewUrl, watermarkUrl, originalUrl] = await Promise.all([
          this.storage.getSignedUrl(photo.previewKey),
          this.storage.getSignedUrl(photo.watermarkKey),
          this.storage.getSignedUrl(photo.originalKey),
        ]);
        return { ...photo, previewUrl, watermarkUrl, originalUrl, isCover: gallery.coverPhotoId === photo.id };
      }),
    );
  }

  async unlock(id: string, actor: Actor) {
    await this.ownedPhoto(id, actor);
    return this.prisma.photo.update({ where: { id }, data: { unlocked: true, paid: false } });
  }

  async lock(id: string, actor: Actor) {
    await this.ownedPhoto(id, actor);
    return this.prisma.photo.update({ where: { id }, data: { unlocked: false, paid: false } });
  }

  async updatePrice(id: string, actor: Actor, price: number) {
    await this.ownedPhoto(id, actor);
    const n = Number(price);
    if (!Number.isInteger(n) || n < 0 || n > 10000) throw new BadRequestException('Prix invalide');
    return this.prisma.photo.update({ where: { id }, data: { price: n } });
  }

  async reorder(galleryId: string, actor: Actor, ids: string[]) {
    await this.ownedGallery(galleryId, actor);
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.photo.updateMany({ where: { id, galleryId }, data: { sortOrder: i } })));
    return { success: true };
  }

  async deleteWithStorage(id: string, actor: Actor) {
    const photo = await this.ownedPhoto(id, actor);
    await Promise.all([this.storage.delete(photo.originalKey), this.storage.delete(photo.previewKey), this.storage.delete(photo.watermarkKey)]);
    if (photo.gallery.coverPhotoId === id) await this.prisma.gallery.update({ where: { id: photo.galleryId }, data: { coverPhotoId: null } });
    return this.prisma.photo.delete({ where: { id } });
  }
}
