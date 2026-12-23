import React from 'react';
import { Img } from 'remotion';
import { THEME } from '../config/theme';
import type { FontRole, NewspaperConfig } from '../types';
import { emOf, stacked } from '../utils/heroSize';
import { getEntry, getPaperJitter, resolveSrc, usePaperTime } from '../utils/motion';
import { pieceOf } from '../utils/pieceOf';

const INK = '#231F1E';

/** ขนาดตัวอักษรและความสูงบรรทัด (cqw = % ของความกว้างแผ่น) */
interface Role { size: number; line: number; font: FontRole }
const TYPE = {
  kicker: { size: 3.6, line: 1.5, font: 'ui' },
  headline: { size: 14.6, line: 1.18, font: 'display' },
  caption: { size: 3.2, line: 1.6, font: 'ui' },
  heading: { size: 6, line: 1.36, font: 'display' },
  meta: { size: 3.9, line: 1.45, font: 'ui' },
  body: { size: 3.2, line: 1.45, font: 'ui' },
} satisfies Record<string, Role>;
const type = ({ size, line, font }: Role): React.CSSProperties => ({ ...THEME.fonts[font], fontSize: `${size}cqw`, lineHeight: line });
/** วรรณยุกต์ซ้อนสูงเกินบรรทัด ไม่เผื่อจะชนเส้นใต้หัวเล็ก */
const liftOf = (headline: string): number => (stacked(headline) ? 2.4 : 0);

/** ความสูงที่เหลือให้ภาพ (cqw) หลังวางข้อความครบ ประมาณจากความกว้างตัวอักษร ใช้เตือนในการทดสอบ */
export const photoRoomOf = ({ kicker, headline, photoCaption, columns }: Pick<NewspaperConfig, 'kicker' | 'headline' | 'photoCaption' | 'columns'>): number => {
  const tall = (text: string | undefined, { size, line, font }: Role, width: number) =>
    (text ?? '').split('\n').reduce((n, row) => n + (row ? Math.ceil((emOf(row, font) * size) / width) : 0), 0) * size * line;
  const page = 80.8;
  const column = 38.9;
  let used = 5.4 + liftOf(headline) + tall(kicker, TYPE.kicker, page) + tall(headline, TYPE.headline, page) + tall(photoCaption, TYPE.caption, page);
  for (let i = 0; i < columns.length; i += 2)
    used += 1.9 + Math.max(...columns.slice(i, i + 2).map((c) => tall(c.heading, TYPE.heading, column) + tall(c.meta, TYPE.meta, column) + tall(c.body, TYPE.body, column)));
  return 118.4 - used;
};

/** ภาพถ่ายและฉากหลังขยายเต็มช่อง ส่วนชิ้นตัดแปะ (ถ้วย ร้าน เรือ) ใส่ทั้งชิ้น ไม่ให้ถูกตัดหัวตัดท้าย */
export const photoFit = (src: string): 'cover' | 'contain' => (['fg', 'prop', 'wipe'].includes(pieceOf(src)?.kind ?? '') ? 'contain' : 'cover');

/** หน้าหนังสือพิมพ์: แผ่นกระดาษเป็นภาพ ส่วนพาดหัว คอลัมน์ และคำบรรยายภาพเป็นตัวหนังสือจริง (DOM) */
export const Newspaper: React.FC<{ config: NewspaperConfig; seed: string }> = ({ config, seed }) => {
  const { fps, pFrame, since } = usePaperTime();
  const e = getEntry('SNAP_POP', since(config.delayFrames ?? 0), fps);
  if (e.opacity <= 0) return null;
  const j = getPaperJitter(pFrame, fps, seed, 0.25, 8);
  const rule = `3px solid ${INK}`;

  return (
    <div
      style={{
        position: 'absolute',
        left: `${config.xPercent}%`,
        top: `${config.yPercent}%`,
        width: `${config.widthPercent}%`,
        containerType: 'inline-size',
        transform: `translate(calc(-50% + ${j.x}px), calc(-50% + ${j.y + e.y}px)) scale(${e.scale}) rotate(${config.rotateDeg + j.rotate}deg)`,
      }}
    >
      <Img src={resolveSrc(config.sheetSrc)} style={{ display: 'block', width: '100%' }} />
      {/* 1cqw = 1% ของความกว้างแผ่น จึงย่อขยายทั้งหน้าได้โดยสัดส่วนไม่เพี้ยน ข้อความยาวขึ้น ภาพหดลงเอง ข้อความจึงไม่ล้นกระดาษ */}
      <div
        style={{
          position: 'absolute',
          left: '9.6%',
          right: '9.6%',
          top: '6.4%',
          bottom: '4.4%',
          display: 'flex',
          flexDirection: 'column',
          color: INK,
          ...THEME.fonts.ui,
        }}
      >
        <div
          style={{
            borderTop: rule,
            borderBottom: `2px solid ${INK}`,
            padding: '0.7cqw 0',
            textAlign: 'center',
            ...type(TYPE.kicker),
          }}
        >
          {config.kicker}
        </div>
        <div
          style={{
            ...type(TYPE.headline),
            textAlign: 'center',
            whiteSpace: 'pre-line',
            padding: `${0.6 + liftOf(config.headline)}cqw 0 0.4cqw`,
          }}
        >
          {config.headline}
        </div>
        <div style={{ flex: '1 1 0', minHeight: 0, display: 'flex', flexDirection: 'column', borderTop: rule, paddingTop: '1.2cqw' }}>
          <Img
            src={resolveSrc(config.photoSrc)}
            style={{ flex: '1 1 0', minHeight: 0, width: '100%', boxSizing: 'border-box', objectFit: photoFit(config.photoSrc), border: `2px solid ${INK}` }}
          />
          <div style={{ ...type(TYPE.caption), textAlign: 'right' }}>{config.photoCaption}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: '3cqw', borderTop: rule }}>
          {config.columns.map((c, i) => (
            <div
              key={c.heading}
              style={{
                padding: '1cqw 0 0.9cqw',
                borderTop: i > 1 ? `2px solid ${INK}` : undefined,
                position: 'relative',
              }}
            >
              <div style={type(TYPE.heading)}>{c.heading}</div>
              <div style={{ ...type(TYPE.meta), fontWeight: 700, color: '#8E2A1D' }}>{c.meta}</div>
              {c.body && <div style={{ ...type(TYPE.body), fontWeight: 500, whiteSpace: 'pre-line' }}>{c.body}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
