export function download(projectName: string, extension: 'json' | 'md', content: string) {
  const type = extension === 'json' ? 'application/json' : 'text/markdown';
  const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  // Characters that Windows, macOS or Linux refuse in file names.
  const safe = projectName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '_');
  link.download = `${safe.slice(0, 80)}.${extension}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
