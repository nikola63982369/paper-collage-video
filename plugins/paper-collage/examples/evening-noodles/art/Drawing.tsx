import React, { useEffect, useState } from 'react';
import { Artifact, Composition, cancelRender, continueRender, delayRender, registerRoot } from 'remotion';
import { pieces } from './pieces.mjs';

type Props = { name: string };
const drawings = pieces as Record<string, () => string>;
const sizeOf = (svg: string) => ({ width: Number(svg.match(/width="(\d+)"/)![1]), height: Number(svg.match(/height="(\d+)"/)![1]) });

/** The drawing as a WebP file with a transparent background. A screenshot would do too, but its quality can't be set, and soft skies turn blocky */
const toWebp = async (svg: string): Promise<Uint8Array> => {
  const { width, height } = sizeOf(svg);
  const picture = new Image();
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await picture.decode();
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext('2d')!.drawImage(picture, 0, 0);
  const file = await canvas.convertToBlob({ type: 'image/webp', quality: 0.95 });
  return new Uint8Array(await file.arrayBuffer());
};

/** Hands one drawing over to scripts/draw.mjs, which writes it to public/assets/ */
const Drawing: React.FC<Props> = ({ name }) => {
  const [handle] = useState(() => delayRender(`Drawing ${name}`));
  const [file, setFile] = useState<Uint8Array | null>(null);
  useEffect(() => {
    toWebp(drawings[name]()).then(setFile, cancelRender);
  }, [name]);
  useEffect(() => {
    if (file) continueRender(handle);
  }, [file, handle]);
  return file && <Artifact filename={`${name}.webp`} content={file} />;
};

registerRoot(() => (
  <Composition
    id="Drawing"
    component={Drawing}
    defaultProps={{ name: Object.keys(drawings)[0] }}
    calculateMetadata={({ props }) => sizeOf(drawings[props.name]())}
    durationInFrames={1}
    fps={24}
    width={1080}
    height={1920}
  />
));
