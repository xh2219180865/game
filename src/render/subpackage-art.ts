/** WeChat Mini Game subpackage manifest: keeps main package fast (<2 MiB) while allowing up to 30 MiB total art. */
export const WECHAT_SUBPACKAGE_NAME = 'art-hd';
export const WECHAT_SUBPACKAGE_ROOT = 'subpackages/art-hd';

/** Secondary battlefield terrains, desk backdrops, and heavy troop/camp atlases shipped in the subpackage. */
export const SUBPACKAGE_ART_PATHS: readonly string[] = [
  'assets/art/cities.png',
  'assets/art/cities-snow.png',
  'assets/art/field-snow.jpg',
  'assets/art/field-desert.jpg',
  'assets/art/field-marsh.jpg',
  'assets/art/field-autumn.jpg',
  'assets/art/field-night.jpg',
  'assets/art/field-tent.jpg',
  'assets/art/war-table.jpg',
  'assets/art/order-archive.jpg',
  'assets/art/rank-banners.png',
  'assets/art/warfront-landforms.png',
  'assets/art/siege-camps.png',
  'assets/art/warfront-infantry.png',
  'assets/art/warfront-foot.png',
  'assets/art/warfront-cavalry.png',
];

const SUBPACKAGE_SET = new Set<string>(SUBPACKAGE_ART_PATHS);
export function isSubpackageArt(path: string): boolean {
  return SUBPACKAGE_SET.has(path.split('?')[0]!);
}
