import { createContext, useContext, type CSSProperties } from 'react';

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

// The tournament name as plain bold text in the app font, in each major's own color, for leagues
// other than the founder league (which keeps the official lettering).
const NAME_TEXT: Record<string, { parts: { text: string; color: string }[]; weight?: number }> = {
  players: { parts: [{ text: 'The Players', color: '#1f3a5f' }] },
  masters: { parts: [{ text: 'The Masters', color: '#006747' }] },
  pga: { parts: [{ text: 'The PGA', color: '#b09858' }] },
  'us-open': { parts: [{ text: 'US', color: '#d01828' }, { text: 'Open', color: '#083a5f' }] },
  open: { parts: [{ text: 'The Open', color: '#181839' }] },
};

// Masters and PGA use our drawn lettering (public/tab-names) instead of text: an image whose height is
// the capitals' height at font size `size`, sitting on the text baseline.
const LETTERING_CAP = 0.74;
function NameLettering({ id, size, style }: { id: string; size: number; style?: CSSProperties }) {
  const h = Math.round(size * LETTERING_CAP * 10) / 10;
  const w = Math.round(h * NAME_IMG_ASPECT[id]);
  return <img src={`/tab-names/${id}.png`} alt={id === 'pga' ? 'PGA' : 'Masters'} width={w} height={h} style={{ display: 'inline-block', width: w, height: h, verticalAlign: 'baseline', flexShrink: 0, ...style }} />;
}

export function TournamentNameText({ id, size, style }: { id: string; size: number; style?: CSSProperties }) {
  if (NAME_IMG_ASPECT[id]) return <NameLettering id={id} size={size} style={style} />;
  const name = NAME_TEXT[id];
  if (!name) return null;
  return (
    <span style={{ fontSize: size, fontWeight: 900, lineHeight: 1, whiteSpace: 'nowrap', ...style }}>
      {name.parts.map((p) => <span key={p.text} style={{ color: p.color }}>{p.text}</span>)}
    </span>
  );
}

// The same colored name inside a sentence ("Entry fee for The Masters: $30"): bold at the
// surrounding text size. The US Open reads "the USOpen", with a plain lowercase "the".
export function TournamentNameInline({ id, fallback }: { id: string; fallback: string }) {
  const name = NAME_TEXT[id];
  if (!name) return <>{fallback}</>;
  // Lettering images scale with the surrounding text (1em = its font size).
  if (NAME_IMG_ASPECT[id]) {
    return (
      <span style={{ whiteSpace: 'nowrap' }}>
        <span style={{ color: '#111', fontWeight: 400 }}>the </span>
        <img src={`/tab-names/${id}.png`} alt={id === 'pga' ? 'PGA' : 'Masters'} style={{ height: `${LETTERING_CAP}em`, width: 'auto', verticalAlign: 'baseline' }} />
      </span>
    );
  }
  return (
    <strong style={{ whiteSpace: 'nowrap' }}>
      {id === 'us-open' ? <span style={{ color: '#111', fontWeight: 400 }}>the </span> : null}
      {name.parts.map((p) => <span key={p.text} style={{ color: p.color, fontWeight: 800 }}>{p.text}</span>)}
    </strong>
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

function NameText({ id, f, style }: { id: string; f: number; style?: CSSProperties }) {
  const base: CSSProperties = { display: 'block', lineHeight: 1, whiteSpace: 'nowrap', margin: '0 auto', ...style };
  const sp = f < 11 ? '0.06em' : '0.12em';
  switch (id) {
    case 'players':
      return <span style={{ ...base, fontFamily: SERIF, fontWeight: 600, fontSize: f, letterSpacing: sp, color: '#1f3a68' }}>THE PLAYERS</span>;
    case 'masters':
    case 'pga': {
      // Drawn lettering (public/tab-names), sized like text: height = cap height at font size f.
      const h = Math.round(f * NAME_EM_HEIGHT[id] * 10) / 10;
      return <img src={`/tab-names/${id}.png`} alt="" width={Math.round(h * NAME_IMG_ASPECT[id])} height={h} style={{ ...base, width: 'auto', height: h }} />;
    }
    case 'us-open':
      return (
        <span style={{ ...base, fontWeight: 900, fontSize: f, letterSpacing: '-0.06em' }}>
          <span style={{ color: '#d01828' }}>US</span><span style={{ color: '#083a5f' }}>OPEN</span>
        </span>
      );
    case 'open':
      return (
        <span style={{ ...base, fontFamily: SERIF, fontWeight: 400, color: '#181839', textAlign: 'center' }}>
          <span style={{ display: 'block', fontSize: f / 2, lineHeight: 0.95 }}>THE</span>
          <span style={{ display: 'block', fontSize: f, lineHeight: 0.9 }}>OPEN</span>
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
export function TournamentTabName({ id, isMobile, style }: { id: string; isMobile: boolean; style?: CSSProperties }) {
  const size = TAB_SIZE[id];
  if (!size) return null;
  return <NameText id={id} f={size[isMobile ? 0 : 1]} style={style} />;
}
