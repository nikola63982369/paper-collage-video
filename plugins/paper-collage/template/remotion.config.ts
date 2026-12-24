import { Config } from '@remotion/cli/config';

Config.setEntryPoint('./src/index.ts');
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setOverwriteOutput(true);
Config.setColorSpace('bt709'); // the standard color space for video, so phones and social apps show the right colors

// Keeps the file light enough for phones and ordinary connections. The paper texture changes every 2 frames, and with --crf=18 alone the bitrate reached 34 Mbps
// Only for the H.264 encoder, because Config.setEncodingMaxRate() breaks rendering in VP8, VP9 and AV1
const CAP = ['-maxrate', '8M', '-bufsize', '12M']; // YouTube recommends 8 Mbps for 1080p at 24–30 fps
Config.overrideFfmpegCommand(({ args }) =>
  args.includes('libx264') && !args.includes('-maxrate') ? [...args.slice(0, -1), ...CAP, ...args.slice(-1)] : args);
Config.setGopSize(48); // a keyframe every 2 seconds, so seeking is instant
