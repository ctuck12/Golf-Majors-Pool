import { createContext, useContext, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

// Each major's name-only lettering (the official wordmark with the golfer, map, seal, trophy and
// jug taken out), as on the tournament tabs. `white` is the all-white copy for colored headers.
const WORDMARK_ASPECT: Record<string, number> = { players: 10.34, masters: 5.04, pga: 3.29, 'us-open': 4.27, open: 2.05 };

// The marks differ a lot in weight: PGA's heavy block letters read big, the thin one-line Players
// lettering reads small. These even them out inside the same box.
const WORDMARK_SCALE: Record<string, number> = { players: 1.15, masters: 1, pga: 0.8, 'us-open': 0.95, open: 1 };

// How far above the image's bottom edge the letters sit (the clear margin under the last letter),
// as a share of the image height. Used to stand a wordmark on the same baseline as text.
const WORDMARK_BASELINE_GAP: Record<string, number> = { players: 0.0517, masters: 0.0504, pga: 0.0636, 'us-open': 0.0659, open: 0.05 };

export function wordmarkSrc(id: string, white = false) {
  return WORDMARK_ASPECT[id] ? `/tab-wordmarks/${white ? 'white/' : ''}${id}.png` : undefined;
}

// The drawn size of a wordmark fitted inside a width × height box.
// `overflow` lets a mark scaled up (Players) run a little past the box width: fine in the popup
// headers, which have room beside the name; elsewhere marks stay inside their box.
export function wordmarkSize(id: string, width: number, height: number, scale = 1, overflow = false) {
  const aspect = WORDMARK_ASPECT[id] ?? 3;
  const s = (WORDMARK_SCALE[id] ?? 1) * scale;
  const w = Math.min(overflow ? Infinity : width * scale, width * s, height * s * aspect);
  return { width: Math.round(w), height: Math.round(w / aspect) };
}

// `onBaseline`: in a row with alignItems 'baseline', the browser lines the image's bottom edge up
// with the text's baseline; this drops the image by its clear bottom margin so the letters
// themselves sit on that baseline, whatever font the text is drawn in.
export function TournamentWordmark({ id, white = false, width, height, scale = 1, alt = '', style, onBaseline = false }: {
  id: string;
  onBaseline?: boolean;
  white?: boolean;
  width: number;
  height: number;
  scale?: number;
  alt?: string;
  style?: CSSProperties;
}) {
  const founder = useContext(FounderLeagueContext);
  const src = wordmarkSrc(id, white);
  if (!src) return null;
  if (!founder) return <TournamentNameFit id={id} width={width} height={height} scale={scale} label={alt} style={{ ...(white ? { filter: 'brightness(0) invert(1)' } : {}), ...style }} />;
  const size = wordmarkSize(id, width, height, scale, white);
  // The Masters script carries its weight low (tall swash M over small letters), so centered it
  // reads low next to text and buttons; nudge it up a touch.
  const nudge = onBaseline
    ? `translateY(${(size.height * (WORDMARK_BASELINE_GAP[id] ?? 0.05)).toFixed(2)}px)`
    : id === 'masters' ? `translateY(${-Math.round(size.height * 0.1)}px)` : undefined;
  return <img src={src} alt={alt} width={size.width} height={size.height} style={{ display: 'block', flexShrink: 0, width: size.width, height: size.height, transform: nudge, ...style }} />;
}

const NAME_IMG_ASPECT: Record<string, number> = { masters: 5.822, pga: 3.422 };


// Headings ("Masters Leaderboard", Commish "Pick Submissions") use the tournament-tab lettering,
// drawn so its capitals are exactly as tall as the heading's own capitals and stand on the same
// baseline. `size` is the font size of the heading text next to it (weight 900). The heights are
// measured on the device, so they hold with whatever system font the phone or browser uses.
const HEADING_SCALE = 0.0513;
// The stacked THE / OPEN is two lines tall, so it keeps its tab proportions, a little smaller.
const OPEN_HEADING_ADJ = 0.8;
// Rows of the lettering images that hold letters (top, bottom), as a share of the image height.
const IMG_INK: Record<string, [number, number]> = { masters: [3 / 180, 176 / 180], pga: [2 / 180, 178 / 180] };
const capCache = new Map<string, number>();
function capRatio(font: string, ch: string): number | null {
  const key = `${font}|${ch}`;
  const hit = capCache.get(key);
  if (hit) return hit;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  ctx.font = font;
  const r = ctx.measureText(ch).actualBoundingBoxAscent / 100;
  if (!(r > 0.4 && r < 1)) return null;
  capCache.set(key, r);
  return r;
}
export function TournamentNameText({ id, size, style }: { id: string; size: number; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  // Cap height per unit of font size: the heading font (weight 900) and the serif THE PLAYERS uses.
  const [caps, setCaps] = useState<{ text: number; serif: number }>({ text: 0.72, serif: 0.69 });
  useLayoutEffect(() => {
    let alive = true;
    const measure = () => {
      const el = ref.current;
      if (!alive || !el) return;
      const family = getComputedStyle(el).fontFamily;
      const text = capRatio(`900 100px ${family}`, 'L');
      const serif = capRatio(`600 100px ${SERIF}`, 'H');
      if (text && serif) setCaps((c) => (c.text === text && c.serif === serif ? c : { text, serif }));
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    return () => { alive = false; };
  }, []);
  const tab = TAB_SIZE[id];
  if (!tab) return null;
  const cap = size * caps.text;
  const wrap: CSSProperties = { display: 'inline-block', lineHeight: 1, verticalAlign: 'baseline', flexShrink: 0, whiteSpace: 'nowrap', ...style };
  const inner: CSSProperties = { display: 'inline-block', margin: 0, verticalAlign: 'baseline' };
  let name;
  if (IMG_INK[id]) {
    const [top, bottom] = IMG_INK[id];
    const h = Math.round((cap / (bottom - top)) * 100) / 100;
    name = <img src={`/tab-names/${id}.png`} alt={id === 'pga' ? 'PGA' : 'Masters'} width={Math.round(h * NAME_IMG_ASPECT[id])} height={h} style={{ display: 'inline-block', verticalAlign: 'baseline', width: 'auto', height: h, marginBottom: -Math.round((1 - bottom) * h * 100) / 100 }} />;
  } else if (id === 'players') {
    name = <NameText id={id} f={Math.round((cap / caps.serif) * 100) / 100} style={{ ...inner, letterSpacing: '0.02em' }} />;
  } else if (id === 'us-open') {
    // Same font and weight as the heading, so the same font size gives the same capitals.
    name = <NameText id={id} f={size} style={inner} />;
  } else {
    name = <NameText id={id} f={Math.round(tab[1] * size * HEADING_SCALE * OPEN_HEADING_ADJ * 10) / 10} style={inner} />;
  }
  return <span ref={ref} style={wrap}>{name}</span>;
}

// The name inside a sentence ("Entry fee for the MASTERS: $30"), sized to the surrounding text.
export function TournamentNameInline({ id, fallback, white = false, noThe = false }: { id: string; fallback: string; white?: boolean; noThe?: boolean }) {
  const tab = TAB_SIZE[id];
  if (!tab) return <>{fallback}</>;
  const the = id === 'masters' || id === 'pga' || id === 'us-open';
  // In a line of text, THE OPEN sits on one line (same serif and colour as its tab), and THE PLAYERS
  // is drawn a bit larger than its tab proportion so it is readable at body-text size.
  if (id === 'open') return <span style={{ whiteSpace: 'nowrap', fontFamily: SERIF, color: white ? '#fff' : '#181839', fontSize: '1.05em' }}>THE OPEN</span>;
  const f = id === 'players' ? 0.9 : Math.round(tab[1] * HEADING_SCALE * 1000) / 1000;
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {the && !noThe ? 'the ' : null}
      <NameText id={id} f={f} em white={white} style={{ display: 'inline-block', margin: 0, verticalAlign: 'baseline' }} />
    </span>
  );
}

// Leagues other than the founder league show each major's name as text instead of the official
// lettering. The page sets this from the league being viewed; anything outside it gets the text.
export const FounderLeagueContext = createContext(false);

// The names: drawn at font size f, in each major's color. The Open stacks THE over OPEN, like its
// tab always has; the US Open reads USOPEN in red and navy; Masters and PGA use drawn lettering.
const SERIF = "Georgia, 'Times New Roman', serif";
// Width of each name per unit of font size, and the height its capitals take, to fit a box.
// Masters and PGA are images (width = cap height × image aspect).
const NAME_EM_WIDTH: Record<string, number> = { players: 8.3, masters: 0.85 * 5.822, pga: 0.75 * 3.422, 'us-open': 3.8, open: 2.65 };
const NAME_EM_HEIGHT: Record<string, number> = { players: 0.75, masters: 0.85, pga: 0.75, 'us-open': 0.78, open: 1.25 };
// Evens out their weight: PGA's three letters fill a box far more than THE PLAYERS does.
const NAME_SCALE: Record<string, number> = { players: 1, masters: 0.95, pga: 0.68, 'us-open': 0.9, open: 0.9 };

// `em`: f is in ems of the surrounding text instead of pixels (for names inside a sentence).
// `white`: the all-white version, for names drawn on a colored pop-up header.
function NameText({ id, f, style, em = false, white = false }: { id: string; f: number; style?: CSSProperties; em?: boolean; white?: boolean }) {
  const u = (n: number) => (em ? `${Math.round(n * 1000) / 1000}em` : n);
  const c = (color: string) => (white ? '#fff' : color);
  const imgWhite: CSSProperties = white ? { filter: 'brightness(0) invert(1)' } : {};
  const base: CSSProperties = { display: 'block', lineHeight: 1, whiteSpace: 'nowrap', margin: '0 auto', ...style };
  const sp = style?.letterSpacing ?? (!em && f < 11 ? '0.06em' : '0.12em');
  switch (id) {
    case 'players':
      return <span style={{ ...base, fontFamily: SERIF, fontWeight: 600, fontSize: u(f), letterSpacing: sp, color: c('#1f3a68') }}>THE PLAYERS</span>;
    case 'masters':
    case 'pga': {
      // Drawn lettering (public/tab-names), sized like text: height = cap height at font size f.
      const h = Math.round(f * NAME_EM_HEIGHT[id] * 1000) / 1000;
      const alt = id === 'pga' ? 'PGA' : 'Masters';
      if (em) return <img src={`/tab-names/${id}.png`} alt={alt} style={{ ...base, ...imgWhite, width: 'auto', height: u(h) }} />;
      return <img src={`/tab-names/${id}.png`} alt={alt} width={Math.round(h * NAME_IMG_ASPECT[id])} height={h} style={{ ...base, ...imgWhite, width: 'auto', height: h }} />;
    }
    case 'us-open':
      return (
        <span style={{ ...base, fontWeight: 900, fontSize: u(f), letterSpacing: '-0.06em' }}>
          <span style={{ color: c('#d01828') }}>US</span><span style={{ color: c('#083a5f') }}>OPEN</span>
        </span>
      );
    case 'open':
      return (
        <span style={{ ...base, fontFamily: SERIF, fontWeight: 400, color: c('#181839'), textAlign: 'center' }}>
          <span style={{ display: 'block', fontSize: u(f / 2), lineHeight: 0.95 }}>THE</span>
          <span style={{ display: 'block', fontSize: u(f), lineHeight: 0.9 }}>OPEN</span>
        </span>
      );
    default:
      return null;
  }
}

// The name fitted inside a width × height box, centered.
export function TournamentNameFit({ id, width, height, scale = 1, label, style }: { id: string; width: number; height: number; scale?: number; label?: string; style?: CSSProperties }) {
  if (!NAME_EM_WIDTH[id]) return null;
  const f = Math.max(6, Math.min(width / NAME_EM_WIDTH[id], height / NAME_EM_HEIGHT[id]) * scale * (NAME_SCALE[id] ?? 1));
  return (
    <span role={label ? 'img' : undefined} aria-label={label || undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: width, height, flexShrink: 0, ...style }}>
      <NameText id={id} f={Math.round(f * 10) / 10} />
    </span>
  );
}

// The tournament tab strip's names (fixed sizes tuned for the tabs).
const TAB_SIZE: Record<string, [number, number]> = { players: [8.5, 12.5], masters: [12, 17], pga: [16, 23], 'us-open': [14, 20], open: [18, 26] };
// `scale` enlarges or shrinks one name from its tab size (the reports draw THE PLAYERS a bit larger).
export function TournamentTabName({ id, isMobile, scale = 1, white = false, style }: { id: string; isMobile: boolean; scale?: number; white?: boolean; style?: CSSProperties }) {
  const size = TAB_SIZE[id];
  if (!size) return null;
  return <NameText id={id} f={Math.round(size[isMobile ? 0 : 1] * scale * 10) / 10} white={white} style={style} />;
}
