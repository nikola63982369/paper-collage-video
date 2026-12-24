// Runs ffmpeg / ffprobe: first the copy that comes with Remotion in the project, then the one installed on the computer
// With neither, it uses Remotion from the folder you are in, and says so, because that means running a program from that folder
import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from './root.mjs';

const remotionIn = (dir) => [path.join(dir, 'node_modules', '@remotion', 'cli', 'remotion-cli.js')].find((file) => existsSync(file));
const own = remotionIn(ROOT);
let told = false;

const canRun = (file) => {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
};

/**
 * The full path of a program installed on the computer, or null. Only the folders in PATH count, and not the folder you are in:
 * Windows would look there first, and so would an empty or relative entry in PATH, so a downloaded folder could pass off a file of its own as ffmpeg
 */
export const installed = (tool, { PATH = process.env.PATH ?? '', platform = process.platform, exists = canRun } = {}) => {
  const { delimiter, isAbsolute, join } = platform === 'win32' ? path.win32 : path.posix;
  const folders = PATH.split(delimiter).map((dir) => dir.replace(/^"(.*)"$/, '$1')).filter((dir) => isAbsolute(dir));
  return folders.map((dir) => join(dir, platform === 'win32' ? `${tool}.exe` : tool)).find((file) => exists(file)) ?? null;
};

/** tool = 'ffmpeg' or 'ffprobe'. Returns what spawnSync returns */
export const ffmpeg = (tool, args, options = {}) => {
  const settings = { maxBuffer: 1 << 28, ...options };
  const through = (remotion) => spawnSync(process.execPath, [remotion, tool, ...args], settings);
  const program = own ? null : installed(tool);
  let done;
  if (own) done = through(own);
  else if (program) done = spawnSync(program, args, settings);
  else {
    const nearby = remotionIn(process.cwd());
    if (!nearby) throw new Error(`Can't find ${tool}. Run this command in a project folder where you've run npm install, or install ffmpeg from https://ffmpeg.org/download.html`);
    if (!told) console.error(`There is no ffmpeg on this computer. Using the one that comes with Remotion in ${process.cwd()}`);
    told = true;
    done = through(nearby);
  }
  if (done.error) throw done.error;
  return done;
};
