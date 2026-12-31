import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { FX_DEPTH } from '../config/looks';
import { THEME } from '../config/theme';
import type { PropConfig, PropLayer, SceneConfig, TransitionType } from '../types';
import { impactOf, lightOf } from '../utils/effects';
import { labelSizeOf } from '../utils/heroSize';
import { useLook } from '../utils/look';
import { SceneStart, usePaperTime } from '../utils/motion';
import { markDepth } from '../utils/marks';
import { LABEL_DELAY, STICKER_DELAY } from '../utils/sound';
import { transitionFramesOf } from '../utils/timeline';
import { GlowWord, Plate } from './AnimeText';
import { Beams, Drift, Flare, Haze, SpeedLines, Steam } from './Effects';
import { MarkerLine } from './Marks';
import { Newspaper } from './Newspaper';
import { PaperPiece } from './PaperPiece';
import { HeroWord, PaperStrip } from './PaperText';
import { Shot } from './Picture';
import { TransitionWrapper } from './TransitionWrapper';

interface DepthSceneProps {
  scene: SceneConfig;
  /** The frame at which the scene begins on the overall timeline */
  from: number;
  prevTransition: TransitionType | null;
  prevTransitionFrames: number;
}

export const DepthScene: React.FC<DepthSceneProps> = ({ from, ...rest }) => (
  <SceneStart.Provider value={from}>
    <SceneLayers {...rest} />
  </SceneStart.Provider>
);

const SceneLayers: React.FC<Omit<DepthSceneProps, 'from'>> = ({ scene, prevTransition, prevTransitionFrames }) => {
  const { durationInFrames } = useVideoConfig();
  const frame = useCurrentFrame();
  const { look, depth: depths, propDepth, smoothCamera, trembles } = useLook();
  const { pFrame } = usePaperTime(scene.isFlashBeat); // in the paper look a scene runs at 12fps, for the stop-motion feel
  const air = smoothCamera ? frame : pFrame;
  const along = (a: number, b: number) =>
    interpolate(air, [0, durationInFrames], [a, b], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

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

  const { fx = {} } = scene;
  const light = lightOf(scene, look);
  const from = fx.lightFrom ?? 'right';
  // Paper has its white edge. Only drawn characters get an edge of light
  const rim = look === 'anime' && fx.rim ? { color: light, wrap: fx.hazeColor ?? light, from, strength: fx.rim } : undefined;
  const tremble = (own: number | undefined, normal: number) => own ?? (scene.isFlatLay ? 0.25 : normal) * (trembles ? 1 : 0);

  const renderProps = (which: PropLayer, only: (depth: number) => boolean = () => true) =>
    scene.props
      ?.filter((p) => (p.layer ?? 'front') === which && only(p.depth ?? propDepth[which]))
      .map((prop: PropConfig) => (
        <AbsoluteFill key={prop.id} style={layer(prop.depth ?? propDepth[which])}>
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
            jitterIntensity={tremble(prop.jitterIntensity, 0.6)}
            floatAmp={prop.floatAmp}
            floatSpeed={prop.floatSpeed}
            driftX={prop.driftX}
            driftY={prop.driftY}
            tornBorder={prop.tornBorder}
            frame={prop.frame}
            texts={prop.texts}
            smooth={scene.isFlashBeat}
            drawings={prop.drawings}
            moves={prop.moves}
            breath={prop.breath}
            sway={prop.sway}
            shadow={prop.shadow}
            rim={prop.rim ? rim : undefined}
          />
        </AbsoluteFill>
      ));

  const Label = look === 'anime' ? Plate : PaperStrip;
  const hit = fx.impactAt === undefined ? null : impactOf(frame - fx.impactAt);

  const picture = (
    <>
      {/* LAYER 0: background (with spare edges for the camera move and for the blur of a whip pan) */}
      <AbsoluteFill style={layer(depths.background, 1.2)}>
        <Shot src={scene.bgSrc} at={air} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </AbsoluteFill>

      {/* LAYER 1: clouds, skylines, landmarks */}
      {scene.midgroundSrc && (
        <AbsoluteFill style={layer(depths.midground)}>
          <Shot
            src={scene.midgroundSrc}
            at={air}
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
      {fx.haze ? (
        <>
          {renderProps('back', (depth) => depth <= FX_DEPTH.haze)}
          <AbsoluteFill style={layer(FX_DEPTH.haze)}>
            <Haze color={fx.hazeColor ?? light} strength={fx.haze} />
          </AbsoluteFill>
          {renderProps('back', (depth) => depth > FX_DEPTH.haze)}
        </>
      ) : renderProps('back')}
      {fx.beams && (
        <AbsoluteFill style={layer(FX_DEPTH.beams)}>
          <Beams color={light} strength={fx.beams} from={from} />
        </AbsoluteFill>
      )}
      {fx.speedLines && (
        <AbsoluteFill style={layer(FX_DEPTH.speedLines)}>
          <SpeedLines {...fx.speedLines} light={light} seed={scene.id} />
        </AbsoluteFill>
      )}

      {/* LAYER 2: big word, hidden behind the subject */}
      {(scene.heroWord || scene.subtitleTop) && (
        <AbsoluteFill style={layer(depths.word)}>
          {look === 'anime' ? <GlowWord scene={scene} /> : <HeroWord scene={scene} />}
        </AbsoluteFill>
      )}

      {/* LAYER 3: subject, over the lower edge of the big word */}
      {renderProps('mid')}
      {scene.fgSrc && (
        <AbsoluteFill style={layer(depths.subject)}>
          <PaperPiece
            seed={`${scene.id}-fg`}
            src={scene.fgSrc}
            xPercent={scene.fgXPercent ?? 50}
            bottomPercent={scene.fgBottomPercent ?? -2}
            widthPercent={(scene.fgScale ?? 0.92) * 100}
            rotateDeg={scene.fgRotateDeg}
            entry={scene.fgEntry ?? 'NONE'}
            delayFrames={scene.fgDelay ?? 0}
            jitterIntensity={tremble(scene.fgJitterIntensity, 0.7)}
            tornBorder={scene.fgTornBorder}
            frame={scene.fgFrame}
            texts={scene.fgTexts}
            smooth={scene.isFlashBeat}
            {...scene.fgLife}
            shadow={scene.fgShadow}
            rim={rim}
          />
        </AbsoluteFill>
      )}
      {scene.newspaper && (
        <AbsoluteFill style={layer(depths.subject)}>
          <Newspaper config={scene.newspaper} seed={`${scene.id}-news`} />
        </AbsoluteFill>
      )}

      {fx.steam?.map((s, i) => (
        <AbsoluteFill key={i} style={layer(FX_DEPTH.steam)}>
          <Steam {...s} id={`steam-${scene.id}-${i}`} />
        </AbsoluteFill>
      ))}

      {/* LAYER 4: decoration at the front, price tags and secondary text */}
      {renderProps('front')}
      {scene.stickers?.map((s) => (
        <AbsoluteFill key={s.id} style={layer(depths.label)}>
          <div
            style={{
              position: 'absolute',
              left: `${s.xPercent}%`,
              top: `${s.yPercent}%`,
              transform: 'translate(-50%, -50%)',
            }}
          >
            <Label
              seed={`${scene.id}-${s.id}`}
              light={light}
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

      {scene.marks?.map((m) => (
        <AbsoluteFill key={m.id} style={layer(markDepth(m, { depth: depths }))}>
          <MarkerLine mark={m} seed={`${scene.id}-${m.id}`} />
        </AbsoluteFill>
      ))}

      {/* LAYER 5: what is close to the lens */}
      {fx.flare && <Flare {...fx.flare} color={light} />}
      {fx.drift && (
        <AbsoluteFill style={layer(FX_DEPTH.drift)}>
          <Drift {...fx.drift} seed={`${scene.id}-drift`} />
        </AbsoluteFill>
      )}
      {scene.subtitleBottom && (
        <AbsoluteFill
          style={{
            justifyContent: 'flex-end',
            alignItems: 'center',
            paddingBottom: scene.subtitleBottomPx ?? THEME.safe.bottom + 14,
            pointerEvents: 'none',
          }}
        >
          <Label
            seed={`${scene.id}-label`}
            light={light}
            text={scene.subtitleBottom}
            size={labelSizeOf(scene)}
            rotateDeg={trembles ? -1.2 : 0}
            delayFrames={scene.subtitleBottomDelay ?? LABEL_DELAY}
          />
        </AbsoluteFill>
      )}
    </>
  );

  return (
    <TransitionWrapper
      id={scene.id}
      transitionOut={scene.transitionOut}
      outFrames={transitionFramesOf(scene)}
      prevTransition={prevTransition}
      prevTransitionFrames={prevTransitionFrames}
    >
      {fx.impactAt === undefined ? picture : (
        <AbsoluteFill style={hit ? { filter: hit.filter, transform: `translate(${hit.x}px, ${hit.y}px) scale(${hit.scale})` } : undefined}>{picture}</AbsoluteFill>
      )}
    </TransitionWrapper>
  );
};
