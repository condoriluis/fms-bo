import type { QueuedFile } from '@/lib/constants/typeFile';
import type { StorageFolder } from '@/lib/storage/rules';

export interface UploadResult {
  url: string;
  mailchimpId?: number;
}

export interface UploadOptions {
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
}

export class UploadCancelled extends Error {}

/** Fallo de conexión: a diferencia de un rechazo, se puede reanudar. */
class NetworkError extends Error {}

interface CloudinarySignature {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  publicId: string;
  resourceType: 'image' | 'video' | 'raw';
}

interface S3PresignedUpload {
  uploadUrl: string;
  publicUrl: string;
}

interface VimeoUploadTicket {
  uploadLink: string;
  url: string;
}

function sendWithProgress(
  method: string,
  url: string,
  body: FormData | Blob,
  headers: Record<string, string> = {},
  { onProgress, signal }: UploadOptions = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new UploadCancelled());
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    Object.entries(headers).forEach(([key, value]) => xhr.setRequestHeader(key, value));

    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(xhr.responseText);
        return;
      }

      let message = `Error ${xhr.status}: ${xhr.statusText}`;
      try {
        const parsed = JSON.parse(xhr.responseText);
        // Cloudinary anida el motivo en error.message
        const reason = parsed?.error?.message ?? parsed?.error;
        if (typeof reason === 'string') message = reason;
      } catch {
        // respuesta sin JSON
      }
      reject(new Error(message));
    };

    const abort = () => xhr.abort();
    signal?.addEventListener('abort', abort);
    xhr.onloadend = () => signal?.removeEventListener('abort', abort);
    xhr.onabort = () => reject(new UploadCancelled());
    xhr.onerror = () => reject(new NetworkError('Se perdió la conexión durante la subida'));
    xhr.send(body);
  });
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    throw signal?.aborted ? new UploadCancelled() : new NetworkError('No hay conexión con el servidor');
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error || `Error ${res.status} al contactar ${url}`);
  }
  return data as T;
}

// Server y Mailchimp: el archivo pasa por la API (archivos pequeños)
async function uploadViaApi(
  endpoint: string,
  file: File,
  options: UploadOptions
): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await sendWithProgress('POST', endpoint, formData, {}, options);
  const data = JSON.parse(response);
  if (!data?.url) throw new Error('No se obtuvo la URL del archivo subido');
  return { url: data.url, mailchimpId: data.id };
}

// Cloudinary: nuestra API firma los parámetros, el navegador sube directo
async function uploadToCloudinary(
  file: File,
  mimeType: string,
  options: UploadOptions
): Promise<UploadResult> {
  const sig = await postJson<CloudinarySignature>(
    '/api/storage/cloudinary',
    { fileName: file.name, mimeType, size: file.size },
    options.signal
  );

  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', sig.apiKey);
  formData.append('timestamp', String(sig.timestamp));
  formData.append('folder', 'files');
  formData.append('public_id', sig.publicId);
  formData.append('signature', sig.signature);

  const response = await sendWithProgress(
    'POST',
    `https://api.cloudinary.com/v1_1/${sig.cloudName}/${sig.resourceType}/upload`,
    formData,
    {},
    options
  );

  const data = JSON.parse(response);
  if (!data.secure_url) throw new Error('No se obtuvo la URL de Cloudinary');
  return { url: data.secure_url };
}

// AWS S3: nuestra API genera una presigned URL, el navegador hace PUT directo
async function uploadToS3(
  file: File,
  mimeType: string,
  options: UploadOptions
): Promise<UploadResult> {
  const presigned = await postJson<S3PresignedUpload>(
    '/api/storage/s3',
    { fileName: file.name, mimeType, size: file.size },
    options.signal
  );

  await sendWithProgress(
    'PUT',
    presigned.uploadUrl,
    file,
    {
      'Content-Type': mimeType,
      'x-amz-acl': 'public-read',
    },
    options
  );

  return { url: presigned.publicUrl };
}

/** Bytes que Vimeo ya recibió, según el protocolo tus. */
async function getTusOffset(uploadLink: string): Promise<number> {
  const head = await fetch(uploadLink, { method: 'HEAD', headers: { 'Tus-Resumable': '1.0.0' } });
  const offset = Number(head.headers.get('upload-offset') ?? NaN);
  if (!head.ok || !Number.isFinite(offset)) {
    throw new NetworkError('Vimeo no confirmó el estado de la subida');
  }
  return offset;
}

const TUS_RETRY_DELAYS_MS = [1000, 3000, 8000];

// Vimeo: nuestra API crea el video y devuelve el ticket tus (autenticado por
// sí mismo), el navegador envía los bytes con PATCH. El token nunca se expone.
async function uploadToVimeo(
  file: File,
  mimeType: string,
  name: string,
  options: UploadOptions
): Promise<UploadResult> {
  const ticket = await postJson<VimeoUploadTicket>(
    '/api/storage/vimeo',
    { fileName: name, mimeType, size: file.size },
    options.signal
  );
  if (!ticket.url) throw new Error('No se obtuvo la URL de Vimeo');

  let offset = 0;
  for (let attempt = 0; ; attempt++) {
    try {
      if (attempt > 0) offset = await getTusOffset(ticket.uploadLink);
      if (offset < file.size) {
        const start = offset;
        await sendWithProgress(
          'PATCH',
          ticket.uploadLink,
          start ? file.slice(start) : file,
          {
            'Tus-Resumable': '1.0.0',
            'Upload-Offset': String(start),
            'Content-Type': 'application/offset+octet-stream',
          },
          {
            signal: options.signal,
            onProgress: (percent) =>
              options.onProgress?.(
                Math.round(((start + ((file.size - start) * percent) / 100) / file.size) * 100)
              ),
          }
        );
        // La subida está completa solo cuando Upload-Offset alcanza el tamaño total
        offset = await getTusOffset(ticket.uploadLink);
      }
      if (offset === file.size) return { url: ticket.url };
      throw new NetworkError('Vimeo no confirmó la subida completa del video');
    } catch (error) {
      if (options.signal?.aborted) throw new UploadCancelled();
      const canRetry = error instanceof NetworkError || error instanceof TypeError;
      const delay = TUS_RETRY_DELAYS_MS[attempt];
      if (!canRetry || delay === undefined) throw error;
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function uploadToStorage(
  folder: StorageFolder,
  file: QueuedFile,
  options: UploadOptions = {}
): Promise<UploadResult> {
  const original = file.__originalFile;

  switch (folder) {
    case 'Server':
      return uploadViaApi('/api/storage/server', original, options);
    case 'AWS S3':
      return uploadToS3(original, file.type_file, options);
    case 'Cloudinary':
      return uploadToCloudinary(original, file.type_file, options);
    case 'Mailchimp':
      return uploadViaApi('/api/storage/mailchimp', original, options);
    case 'Vimeo':
      return uploadToVimeo(original, file.type_file, file.name_file, options);
  }
}
