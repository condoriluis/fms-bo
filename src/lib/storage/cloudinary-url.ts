export type CloudinaryResourceType = 'image' | 'video' | 'raw';

export interface CloudinaryAsset {
  cloudName: string;
  resourceType: CloudinaryResourceType;
  publicId: string;
}

/**
 * Obtiene el identificador exacto de un archivo a partir de su URL
 * (https://res.cloudinary.com/{cloud}/{tipo}/upload/v123/{public_id}.{ext}).
 * En los archivos "raw" la extensión, si existe, forma parte del public_id.
 */
export function parseCloudinaryUrl(fileUrl: string): CloudinaryAsset | null {
  try {
    const url = new URL(fileUrl);
    if (url.hostname !== 'res.cloudinary.com') return null;

    const match = url.pathname.match(/^\/([^/]+)\/(image|video|raw)\/upload\/(?:v\d+\/)?(.+)$/);
    if (!match) return null;

    const [, cloudName, type, encodedPath] = match;
    const path = decodeURIComponent(encodedPath!);
    const publicId = type === 'raw' ? path : path.replace(/\.[^./]+$/, '');
    if (!publicId) return null;

    return { cloudName: cloudName!, resourceType: type as CloudinaryResourceType, publicId };
  } catch {
    return null;
  }
}
