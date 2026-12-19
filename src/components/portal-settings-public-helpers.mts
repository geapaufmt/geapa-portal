export { openChangelogDialog } from './changelog-viewer.mjs';

export function readEditorialVersionFromMetaSafe(doc: Document): string {
  const ed = doc.querySelector<HTMLMetaElement>('meta[name="geapa-editorial-release"]')?.content?.trim();
  if (ed) return ed;
  return doc.querySelector<HTMLMetaElement>('meta[name="geapa-release"]')?.content?.trim() || '';
}
