/** Devuelve la clave del objeto solo si la URL pertenece al bucket indicado. */
export function parseS3Key(fileUrl: string, bucket: string): string | null {
  try {
    const { hostname, pathname } = new URL(fileUrl);
    const isBucketHost =
      hostname.startsWith(`${bucket}.s3.`) && hostname.endsWith('.amazonaws.com');
    if (!isBucketHost) return null;
    return decodeURIComponent(pathname.slice(1)) || null;
  } catch {
    return null;
  }
}
