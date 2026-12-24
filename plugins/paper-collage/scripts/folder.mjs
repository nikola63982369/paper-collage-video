// The files in a folder, without the ones the computer puts there by itself when someone looks into it (macOS: .DS_Store, Windows: Thumbs.db and desktop.ini)
import { readdirSync } from 'node:fs';

const BY_ITSELF = ['.ds_store', 'thumbs.db', 'desktop.ini'];

export const filesIn = (folder) => readdirSync(folder).filter((name) => !BY_ITSELF.includes(name.toLowerCase()));
