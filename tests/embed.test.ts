import assert from 'node:assert/strict';
import { test } from 'node:test';
import { toHtml } from '../src/lib/files/embed';
import type { FileItem } from '../src/lib/files/types';

const file = (patch: Partial<FileItem>) =>
  ({ name_file: 'Foto', extension_file: 'png', type_file: 'image/png', url_file: 'https://x.invalid/a.png', ...patch }) as FileItem;

test('HTML según el tipo, con el nombre escapado', () => {
  assert.equal(toHtml(file({ name_file: 'a "b" <c> & d' })), '<img src="https://x.invalid/a.png" alt="a &quot;b&quot; &lt;c&gt; &amp; d">');
  assert.equal(toHtml(file({ type_file: 'application/pdf', extension_file: 'pdf' })), '<a href="https://x.invalid/a.png">Foto.pdf</a>');
  assert.match(toHtml(file({ type_file: 'video/mp4', url_file: 'https://vimeo.com/123/abc9' })), /^<iframe src="https:\/\/player\.vimeo\.com\/video\/123\?h=abc9" title="Foto\.png"/);
});
