import { readFile } from 'node:fs/promises';
import { GAME_TITLE } from '../src/game-title.ts';

export async function readGameHtml(path) {
  return (await readFile(path, 'utf8')).replaceAll('{{GAME_TITLE}}', GAME_TITLE);
}
