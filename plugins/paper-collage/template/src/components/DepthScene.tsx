import React from 'react';
import { AbsoluteFill, Img, interpolate, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import type { PropConfig, PropLayer, SceneConfig, TransitionType } from '../types';
import { WORD_DEPTH, labelSizeOf } from '../utils/heroSize';
import { SceneStart, backdropBleed, resolveSrc, usePaperTime } from '../utils/motion';
import { LABEL_DELAY, STICKER_DELAY } from '../utils/sound';
import { transitionFramesOf } from '../utils/timeline';
import { Newspaper } from './Newspaper';
import { PaperPiece } from './PaperPiece';
import { HeroWord, PaperStrip } from './PaperText';
import { TransitionWrapper } from './TransitionWrapper';

interface DepthSceneProps {
  scene: SceneConfig;
  /** The frame at which the scene begins on the overall timeline */
  from: number;
  prevTransition: TransitionType | null;
  prevTransitionFrames: number;
}

/** How much of the camera move each layer follows. The farther away, the less it moves */
export const DEPTH = { background: 0.35, midground: 0.65, word: WORD_DEPTH, subject: 1 } as const;
export const PROP_DEPTH: Record<PropLayer, number> = { back: 0.75, mid: 0.94, front: 1.25 };

export const DepthScene: React.FC<DepthSceneProps> = ({ from, ...rest }) => (
  <SceneStart.Provider value={from}>
    <SceneLayers {...rest} />
  </SceneStart.Provider>
);

const SceneLayers: React.FC<Omit<DepthSceneProps, 'from'>> = ({ scene, prevTransition, prevTransitionFrames }) => {
  const { durationInFrames } = useVideoConfig();
  const { pFrame } = usePaperTime(scene.isFlashBeat); // a scene runs at 12fps, for the stop-motion feel
  const along = (a: number, b: number) =>
    interpolate(pFrame, [0, durationInFrames], [a, b], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const { camera } = scene;
  const camScale = along(camera.scaleFrom, camera.scaleTo);
  const camX = along(camera.panXFrom ?? 0, camera.panXTo ?? 0);
  const camY = along(camera.panYFrom ?? 0, camera.panYTo ?? 0);
  const camRot = along(camera.rotateFrom ?? 0, camera.rotateTo ?? 0);

  /** What the camera does at a given depth (in a scene seen from above everything lies on the same table, so it all moves almost equally) */
  const layer = (depth: number, extra = 1): React.CSSProperties => {
    const k = scene.isFlatLay ? 1 - (1 - depth) * 0.2 : depth;
    const rot = scene.isFlatLay ? camRot : camRot * k;
    return {
      pointerEvents: 'none',
      transform: `translate3d(${camX * k}px, ${camY * k}px, 0) scale(${(1 + (camScale - 1) * k) * extra}) rotate(${rot}deg)`,
    };
  };

  const renderProps = (which: PropLayer) =>
    scene.props
      ?.filter((p) => (p.layer ?? 'front') === which)
      .map((prop: PropConfig) => (
        <AbsoluteFill key={prop.id} style={layer(prop.depth ?? PROP_DEPTH[which])}>
          <PaperPiece
            seed={`${scene.id}-${prop.id}`}
            src={prop.src}
            xPercent={prop.xPercent}
            yPercent={prop.yPercent}
            widthPercent={prop.widthPercent}
            rotateDeg={prop.rotateDeg}
            flipX={prop.flipX}
            entry={prop.entry ?? 'SNAP_POP'}
            delayFrames={prop.delayFrames ?? 6}
            jitterIntensity={prop.jitterIntensity ?? (scene.isFlatLay ? 0.25 : 0.6)}
            floatAmp={prop.floatAmp}
            floatSpeed={prop.floatSpeed}
            driftX={prop.driftX}
            driftY={prop.driftY}
            tornBorder={prop.tornBorder}
            frame={prop.frame}
            texts={prop.texts}
            smooth={scene.isFlashBeat}
          />
        </AbsoluteFill>
      ));

  return (
    <TransitionWrapper
      id={scene.id}
      transitionOut={scene.transitionOut}
      outFrames={transitionFramesOf(scene)}
      prevTransition={prevTransition}
      prevTransitionFrames={prevTransitionFrames}
    >
      {(sceneScale) => (
        <>
          {/* LAYER 0: background (with spare edges for the camera move and for the blur of a whip pan) */}
          <AbsoluteFill style={layer(DEPTH.background, 1.2 * backdropBleed(sceneScale))}>
            <Img src={resolveSrc(scene.bgSrc)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </AbsoluteFill>

          {/* LAYER 1: clouds, skylines, landmarks */}
          {scene.midgroundSrc && (
            <AbsoluteFill style={layer(DEPTH.midground)}>
              <Img
                src={resolveSrc(scene.midgroundSrc)}
                style={{
                  position: 'absolute',
                  left: '50%',
                  width: `${scene.midgroundWidthPercent ?? 125}%`,
                  maxWidth: 'none',
                  height: 'auto',
                  marginTop: `${scene.midgroundYPercent ?? 18}%`,
                  transform: `translateX(calc(-50% + ${along(0, scene.midgroundDriftX ?? 0)}px))`,
                }}
              />
            </AbsoluteFill>
          )}
          {renderProps('back')}

          {/* LAYER 2: big word, hidden behind the subject */}
          {(scene.heroWord || scene.subtitleTop) && (
            <AbsoluteFill style={layer(DEPTH.word)}>
              <HeroWord scene={scene} />
            </AbsoluteFill>
          )}

          {/* LAYER 3: subject, over the lower edge of the big word */}
          {renderProps('mid')}
          {scene.fgSrc && (
            <AbsoluteFill style={layer(DEPTH.subject)}>
              <PaperPiece
                seed={`${scene.id}-fg`}
                src={scene.fgSrc}
                xPercent={scene.fgXPercent ?? 50}
                bottomPercent={scene.fgBottomPercent ?? -2}
                widthPercent={(scene.fgScale ?? 0.92) * 100}
                rotateDeg={scene.fgRotateDeg}
                entry={scene.fgEntry ?? 'NONE'}
                delayFrames={scene.fgDelay ?? 0}
                jitterIntensity={scene.fgJitterIntensity ?? (scene.isFlatLay ? 0.25 : 0.7)}
                tornBorder={scene.fgTornBorder}
                frame={scene.fgFrame}
                texts={scene.fgTexts}
                smooth={scene.isFlashBeat}
              />
            </AbsoluteFill>
          )}
          {scene.newspaper && (
            <AbsoluteFill style={layer(DEPTH.subject)}>
              <Newspaper config={scene.newspaper} seed={`${scene.id}-news`} />
            </AbsoluteFill>
          )}

          {/* LAYER 4: decoration at the front, price tags and secondary text */}
          {renderProps('front')}
          {scene.stickers?.map((s) => (
            <AbsoluteFill key={s.id} style={layer(1.05)}>
              <div
                style={{
                  position: 'absolute',
                  left: `${s.xPercent}%`,
                  top: `${s.yPercent}%`,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <PaperStrip
                  seed={`${scene.id}-${s.id}`}
                  text={s.text}
                  size={s.size}
                  tone={s.tone ?? 'cream'}
                  font={s.font}
                  rotateDeg={s.rotateDeg}
                  delayFrames={s.delayFrames ?? STICKER_DELAY}
                />
              </div>
            </AbsoluteFill>
          ))}
          {scene.subtitleBottom && (
            <AbsoluteFill
              style={{
                justifyContent: 'flex-end',
                alignItems: 'center',
                paddingBottom: scene.subtitleBottomPx ?? THEME.safe.bottom + 14,
                pointerEvents: 'none',
              }}
            >
              <PaperStrip
                seed={`${scene.id}-label`}
                text={scene.subtitleBottom}
                size={labelSizeOf(scene)}
                rotateDeg={-1.2}
                delayFrames={scene.subtitleBottomDelay ?? LABEL_DELAY}
              />
            </AbsoluteFill>
          )}
        </>
      )}
    </TransitionWrapper>
  );
};
