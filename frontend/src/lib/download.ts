const TYPES = { json: 'application/json', md: 'text/markdown', zip: 'application/zip' };

/** Characters that Windows, macOS or Linux refuse in file names. */
function safeName(name: string) {
  return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_').slice(0, 80);
}

function save(name: string, content: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function download(projectName: string, extension: keyof typeof TYPES, content: string | Uint8Array<ArrayBuffer>) {
  const charset = extension === 'zip' ? '' : ';charset=utf-8';
  save(`${safeName(projectName)}.${extension}`, content, TYPES[extension] + charset);
}

export function downloadText(fileName: string, content: string) {
  save(safeName(fileName), content, 'text/plain;charset=utf-8');
}
