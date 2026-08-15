const MASTER_MANIFEST_HREF = '/master-manifest.json';

export function ensureMasterManifest(): void {
  let link = document.querySelector<HTMLLinkElement>('link[rel="manifest"][data-app="master"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'manifest';
    link.setAttribute('data-app', 'master');
    document.head.appendChild(link);
  }
  if (link.href !== new URL(MASTER_MANIFEST_HREF, window.location.origin).href) {
    link.href = MASTER_MANIFEST_HREF;
  }
}
