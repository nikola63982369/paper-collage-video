// Runs ffmpeg / ffprobe: first the copy that comes with Remotion in the project, then the one installed on the computer
// With neither, it uses Remotion from the folder you are in, and says so, because that means running a program from that folder
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './root.mjs';

const remotionIn = (dir) => [path.join(dir, 'node_modules', '@remotion', 'cli', 'remotion-cli.js')].find((file) => existsSync(file));
const own = remotionIn(ROOT);
let told = false;

/** tool = 'ffmpeg' or 'ffprobe'. Returns what spawnSync returns */
export const ffmpeg = (tool, args, options = {}) => {
  const settings = { maxBuffer: 1 << 28, ...options };
  const through = (remotion) => spawnSync(process.execPath, [remotion, tool, ...args], settings);
  let done = own ? through(own) : spawnSync(tool, args, settings);
  if (done.error?.code === 'ENOENT') {
    const nearby = remotionIn(process.cwd());
    if (!nearby) throw new Error(`Can't find ${tool}. Run this command in a project folder where you've run npm install, or install ffmpeg from https://ffmpeg.org/download.html`);
    if (!told) console.error(`There is no ffmpeg on this computer. Using the one that comes with Remotion in ${process.cwd()}`);
    told = true;
    done = through(nearby);
  }
  if (done.error) throw done.error;
  return done;
};
