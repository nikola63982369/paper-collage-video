import React from 'react';
import { AbsoluteFill, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { THEME } from '../config/theme';
import type { WrapperConfig } from '../types';
import { firstSeen, resolveSrc } from '../utils/motion';
import { HERO_DELAY, LABEL_DELAY, STICKER_DELAY } from '../utils/sound';
import type { TimelineItem } from '../utils/timeline';

interface OuterWrapperProps {
  config: WrapperConfig;
  items: TimelineItem[];
  children: React.ReactNode;
}

const VIEW = { width: 615, height: 1093, top: 372, right: 40 } as const; // 9:16
const TOP_SHIFT = 44; // moves the whole set down, clear of the app's top bar
const PANEL: React.CSSProperties = {
  backgroundColor: 'rgba(18, 20, 26, 0.86)',
  border: '1px solid rgba(255,255,255,0.16)',
  boxShadow: '0 18px 44px rgba(0,0,0,0.42)',
  color: '#FFFFFF',
};

const Pill: React.FC<{ color: string; style: React.CSSProperties; children: React.ReactNode }> = ({
  color,
  style,
  children,
}) => (
  <div
    style={{
      position: 'absolute',
      backgroundColor: color,
      color: '#FFFFFF',
      fontSize: 27,
      fontWeight: 700,
      lineHeight: 1.45,
      padding: '7px 20px 8px',
      borderRadius: 999,
      whiteSpace: 'nowrap',
      boxShadow: '0 10px 24px rgba(0,0,0,0.35)',
      ...style,
    }}
  >
    {children}
  </div>
);

/** The frame of a scene at which its first word appears. null = a scene without words */
export const firstWordAt = ({ scene, from }: Pick<TimelineItem, 'scene' | 'from'>): number | null => {
  const word = scene.heroWordDelay ?? HERO_DELAY;
  const delays = [
    ...(scene.heroWord ? [word] : []),
    ...(scene.subtitleTop ? [word + 3] : []),
    ...(scene.subtitleBottom ? [scene.subtitleBottomDelay ?? LABEL_DELAY] : []),
    ...(scene.newspaper ? [scene.newspaper.delayFrames ?? 0] : []),
    ...(scene.fgTexts ? [scene.fgDelay ?? 0] : []),
    ...(scene.props ?? []).filter((p) => p.texts).map((p) => p.delayFrames ?? 6),
    ...(scene.stickers ?? []).map((s) => s.delayFrames ?? STICKER_DELAY),
  ];
  if (!delays.length) return null;
  const first = Math.min(...delays);
  return Math.max(0, scene.isFlashBeat ? first : firstSeen(first, from));
};

/** The timeline at the bottom: every clip and every sound mark comes from the video's real timeline, so none of it is decoration */
const MiniTimeline: React.FC<{ items: TimelineItem[]; labels: WrapperConfig['labels'] }> = ({ items, labels }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const pct = (f: number) => (f / durationInFrames) * 100;
  const tracks = [
    { label: labels.text, color: THEME.colors.cursorOrange, starts: firstWordAt },
    { label: labels.pictures, color: THEME.colors.cursorBlue, starts: () => 0 },
  ];
  const lane: React.CSSProperties = {
    position: 'relative',
    flex: 1,
    height: 44,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 8,
    overflow: 'hidden',
  };
  const label: React.CSSProperties = { width: 158, fontSize: 27, fontWeight: 600, color: 'rgba(255,255,255,0.78)' };

  return (
    <div
      style={{
        position: 'absolute',
        top: 1500,
        left: 40,
        right: 40,
        height: 218,
        borderRadius: 24,
        padding: '22px 26px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        ...PANEL,
      }}
    >
      {tracks.map((track) => (
        <div key={track.label} style={{ display: 'flex', alignItems: 'center' }}>
          <div style={label}>{track.label}</div>
          <div style={lane}>
            {items.map((item, i) => {
              const end = items[i + 1]?.from ?? durationInFrames;
              const start = track.starts(item);
              if (start === null) return null;
              return (
                <div
                  key={item.scene.id}
                  style={{
                    position: 'absolute',
                    left: `${pct(item.from + start)}%`,
                    width: `calc(${pct(end - item.from - start)}% - 4px)`,
                    top: 4,
                    bottom: 4,
                    borderRadius: 6,
                    backgroundColor: track.color,
                    opacity: frame >= item.from && frame < end ? 1 : 0.6,
                  }}
                />
              );
            })}
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <div style={label}>{labels.sound}</div>
        <div style={lane}>
          {items.flatMap((item) =>
            (item.scene.sfx ?? []).map((cue, i) => (
              <div
                key={`${item.scene.id}-${i}`}
                style={{
                  position: 'absolute',
                  left: `${pct(item.from + cue.atFrame)}%`,
                  width: 6,
                  height: `${30 + (cue.volume ?? 0.6) * 90}%`,
                  bottom: 0,
                  borderRadius: 3,
                  backgroundColor: THEME.colors.checkGreen,
                }}
              />
            )),
          )}
        </div>
      </div>
      <div style={{ position: 'absolute', top: 10, bottom: 10, left: 184, right: 26 }}>
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${pct(frame)}%`,
            width: 5,
            marginLeft: -2,
            borderRadius: 3,
            backgroundColor: '#FFFFFF',
            boxShadow: '0 0 12px rgba(255,255,255,0.8)',
          }}
        />
      </div>
    </div>
  );
};

/** The BEFORE / AFTER frame that looks like a desk (mode AI_WORKSPACE). Mode NONE is the full-screen video */
export const OuterWrapper: React.FC<OuterWrapperProps> = ({ config, items, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (config.mode === 'NONE') return <AbsoluteFill>{children}</AbsoluteFill>;

  const bob = Math.sin(frame / 10) * 8;
  const typed = Array.from(new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(config.promptText));
  const shown = Math.round(interpolate(frame, [4, 44], [0, typed.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));

  return (
    <AbsoluteFill style={{ backgroundColor: THEME.colors.desk, ...THEME.fonts.ui, overflow: 'hidden' }}>
      <Img
        src={resolveSrc(config.backdropSrc)}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <AbsoluteFill style={{ top: TOP_SHIFT }}>
      {/* Comment card */}
      <div
        style={{
          position: 'absolute',
          top: 92,
          left: 90,
          right: 90,
          borderRadius: 26,
          padding: '20px 32px 18px',
          ...PANEL,
        }}
      >
        <div style={{ fontSize: 28, lineHeight: 1.4, color: 'rgba(255,255,255,0.66)' }}>@{config.commentUser}</div>
        <div style={{ fontSize: 42, fontWeight: 700, lineHeight: 1.4 }}>{config.commentText}</div>
        <div
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTop: '1px solid rgba(255,255,255,0.16)',
            fontSize: 34,
            lineHeight: 1.4,
            fontWeight: 700,
            color: '#FDBA74',
          }}
        >
          {config.replyText}
        </div>
      </div>

      {/* Left column: prompt + checklist + BEFORE card */}
      <div
        style={{ position: 'absolute', top: 384, left: 40, width: 366, display: 'flex', flexDirection: 'column', gap: 30 }}
      >
        <div style={{ borderRadius: 24, padding: '20px 24px 24px', ...PANEL }}>
          <div style={{ fontSize: 27, lineHeight: 1.5, fontWeight: 700, color: '#FB923C' }}>{config.badgeText}</div>
          <div style={{ fontSize: 33, fontWeight: 600, lineHeight: 1.42, height: 33 * 1.42 * 3, marginBottom: 18, whiteSpace: 'pre-line' }}>
            {typed.slice(0, shown).map((s) => s.segment).join('')}
            <span style={{ opacity: shown < typed.length || frame % 24 < 12 ? 1 : 0, color: '#FB923C' }}>|</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {config.checklist.map((item, idx) => {
              const s = spring({ frame: Math.max(0, frame - (52 + idx * 16)), fps, config: THEME.springs.SNAP_POP });
              return (
                <div key={item} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 29, lineHeight: 1.4 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      flex: 'none',
                      borderRadius: '50%',
                      border: '2px solid rgba(255,255,255,0.35)',
                      position: 'relative',
                    }}
                  >
                    <svg
                      viewBox="0 0 34 34"
                      style={{ position: 'absolute', inset: -2, width: 34, height: 34, transform: `scale(${s})` }}
                    >
                      <circle cx="17" cy="17" r="17" fill={THEME.colors.checkGreen} />
                      <path d="M9 17.5l5.5 5.5L25.5 12" fill="none" stroke="#052E16" strokeWidth="4" />
                    </svg>
                  </div>
                  <span>{item}</span>
                </div>
              );
            })}
          </div>
        </div>

        {config.beforeSketchSrc && (
          <div
            style={{
              backgroundColor: THEME.colors.tornWhite,
              borderRadius: 18,
              padding: '8px 14px 14px',
              width: 330,
              alignSelf: 'center',
              transform: 'rotate(-4deg)',
              boxShadow: '0 20px 40px rgba(0,0,0,0.45)',
              color: THEME.colors.charcoal,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 27, lineHeight: 1.6, fontWeight: 800 }}>
              <span>BEFORE</span>
              <span style={{ opacity: 0.6, fontWeight: 600 }}>{config.labels.sketch}</span>
            </div>
            <Img
              src={resolveSrc(config.beforeSketchSrc)}
              style={{ display: 'block', width: '100%', height: 470, objectFit: 'cover', objectPosition: '50% 23%', borderRadius: 10 }}
            />
          </div>
        )}
      </div>

      {/* AFTER screen, 9:16 */}
      <div
        style={{
          position: 'absolute',
          top: VIEW.top,
          right: VIEW.right,
          width: VIEW.width,
          height: VIEW.height,
          borderRadius: 34,
          boxShadow: '0 0 0 4px rgba(255,255,255,0.42), 0 28px 70px rgba(0,0,0,0.62)',
          overflow: 'hidden',
          backgroundColor: '#000000',
        }}
      >
        <div
          style={{
            position: 'relative',
            width: 1080,
            height: 1920,
            transform: `scale(${VIEW.width / 1080})`,
            transformOrigin: 'top left',
          }}
        >
          {children}
        </div>
      </div>

      <Pill color="rgba(18,20,26,0.92)" style={{ top: VIEW.top - 26, right: VIEW.right + VIEW.width / 2 - 62 }}>
        AFTER
      </Pill>
      <Pill color={THEME.colors.cursorBlue} style={{ top: 1272 + bob, right: 22 }}>
        {config.labels.camera} · {THEME.timing.posterizeFps}fps
      </Pill>
      <Pill color="#EA580C" style={{ top: 1374 - bob * 0.8, right: 520 }}>
        {config.labels.layers}
      </Pill>

      <MiniTimeline items={items} labels={config.labels} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
