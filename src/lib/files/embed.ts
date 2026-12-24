import { vimeoPlayerUrl } from '@/lib/vimeo';
import { fullName, type FileItem } from './types';

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Código para pegar en una página web: la imagen, el reproductor o un enlace. */
export function toHtml(file: FileItem): string {
  const url = escapeHtml(file.url_file);
  const name = escapeHtml(fullName(file));
  const player = vimeoPlayerUrl(file.url_file);
  if (player) {
    return `<iframe src="${escapeHtml(player)}" title="${name}" width="640" height="360" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
  }
  if (file.type_file.startsWith('image/')) return `<img src="${url}" alt="${escapeHtml(file.name_file)}">`;
  if (file.type_file.startsWith('video/')) return `<video src="${url}" controls></video>`;
  if (file.type_file.startsWith('audio/')) return `<audio src="${url}" controls></audio>`;
  return `<a href="${url}">${name}</a>`;
}
