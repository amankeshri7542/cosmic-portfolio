import { Fragment, type CSSProperties, type ElementType, type ReactElement } from "react";

// Split text for the lab effects, rendered on the server with no client JavaScript.
// - <Wobble>: headings; every letter wobbles, about one in five also melts. `*word*` marks the accent word.
// - <Drip>: small caps and labels; words settle in and some melt with a colour split. Short tokens
//   such as numbers ("14", "3rd") still split by letter.
// - <Melt>: paragraphs stay still and readable; a few meaningful words (tool names, numbers, `*marked*`
//   words) melt. A name of several words ("AWS Solutions Architect") melts as one unit, in step.
//
// Three rules keep the effects honest:
// 1. Text is never hidden. Letters start a little raised and tilted, then settle; without animation they just stand.
// 2. Timing comes from a few shared classes (w0–w7 wobble phase, m0–m5 melt rhythm) and :nth-child staggers in
//    styles/acid.css, not from an inline style on every letter. That was 47 KB of HTML on the home page.
// 3. Each host carries `.fx`. SiteMotion turns its animations on only while it is on screen (`.fx.on`), so a long
//    page never runs hundreds of them at once. It may add that class before React has hydrated a late-streamed
//    part of the page, which is why the hosts carry suppressHydrationWarning: the class is ours, not React's.
// Split letters are aria-hidden next to a visually hidden copy, so screen readers and search engines read whole words.
// Randomness is seeded from the text itself, so server and client always agree.

function seeded(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WOBBLES = 8; // .w0 … .w7
const MELTS = 6; // .m0 … .m5
const pick = (rnd: () => number, n: number) => Math.floor(rnd() * n);
const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(" ");

type WobbleProps = {
  text: string | string[];
  as?: ElementType;
  className?: string;
  id?: string;
  melt?: number;
  /** Override what screen readers and search engines read (defaults to the text). */
  label?: string;
  lineClasses?: string[];
  /** Draw four coloured outline echoes behind each line. They stay put while the letters wobble: tracers. */
  echo?: boolean;
};

/** A heading whose letters wobble. Pass an array for explicit lines. */
export function Wobble({ text, as: Tag = "h2", className, id, melt = 0.2, label, lineClasses, echo }: WobbleProps) {
  const lines = Array.isArray(text) ? text : [text];
  const plain = lines.join(" ").replace(/\*/g, "");
  const rnd = seeded(plain);
  return (
    <Tag id={id} className={cx("fx", className)} suppressHydrationWarning>
      <span className="sr">{label ?? plain}</span>
      {lines.map((line, n) => (
        <span className={cx("line", lineClasses?.[n])} aria-hidden="true" key={n}>
          {echo && (
            <span className="echoes">
              {[1, 2, 3, 4].map((e) => <span key={e} className={`echo e${e}`}>{line.replace(/\*/g, "")}</span>)}
            </span>
          )}
          {line.split(" ").map((w, i, all) => {
            const accent = w.includes("*");
            const word = w.replace(/\*/g, "");
            return (
              <Fragment key={i}>
                <span className={accent ? "word em" : "word"}>
                  {Array.from(word).map((c, k) => {
                    const phase = `w${pick(rnd, WOBBLES)}`;
                    const m = rnd() < melt;
                    return <span key={k} className={m ? `wob ${phase} mlt m${pick(rnd, MELTS)}` : `wob ${phase}`}>{c}</span>;
                  })}
                </span>
                {i < all.length - 1 ? " " : null}
              </Fragment>
            );
          })}
        </span>
      ))}
    </Tag>
  );
}

type DripProps = { text: string; as?: ElementType; className?: string; style?: CSSProperties; id?: string };

/** Small text and numbers: words settle in and some melt. A short single token splits by letter. */
export function Drip({ text, as: Tag = "span", className, style, id }: DripProps) {
  const rnd = seeded(text);
  const piece = (content: string, key: number) => {
    const m = rnd() < 0.25;
    return <span key={key} className={m ? `dr mlt m${pick(rnd, MELTS)}` : "dr"}>{content}</span>;
  };
  if (text.length <= 6 && !text.includes(" ")) {
    return (
      <Tag className={cx("fx", className)} style={style} id={id} suppressHydrationWarning>
        <span className="sr">{text}</span>
        <span aria-hidden="true" className="word">{Array.from(text).map((c, k) => piece(c, k))}</span>
      </Tag>
    );
  }
  const words = text.split(" ");
  // one wrapper, so the spaces between words survive inside flex containers such as pills and kickers
  return (
    <Tag className={cx("fx", className)} style={style} id={id} suppressHydrationWarning>
      <span className="run">
        {words.map((w, i) => (
          <Fragment key={i}>
            {piece(w, i)}
            {i < words.length - 1 ? " " : null}
          </Fragment>
        ))}
      </span>
    </Tag>
  );
}

type MeltProps = { text: string; as?: ElementType; className?: string; style?: CSSProperties; id?: string };

// A word worth melting: a tool or proper name mid-sentence (PostgreSQL, AWS, Vartalaap) or anything with a digit.
const keyword = (w: string, prev: string | undefined) => {
  const bare = w.replace(/^[(“"']+|[)”"'.,;:!?…]+$/g, "");
  if (bare.length < 2 || /^I[’']/.test(bare)) return false;
  if (/\d/.test(bare)) return true;
  return /^[A-Z]/.test(bare) && prev !== undefined && !/[.!?:]$/.test(prev);
};

/** Neighbouring picks form one run, so "Shiv Cement Store" or "AWS Solutions Architect" is treated as one name. */
function runs(indices: number[], words: string[]) {
  const out: number[][] = [];
  for (const i of indices) {
    const last = out[out.length - 1];
    const joins = last && last[last.length - 1] === i - 1 && last.length < 4 && !/[.,;:!?…]$/.test(words[i - 1]);
    if (joins) last.push(i);
    else out.push([i]);
  }
  return out;
}

/** Paragraphs: the copy stays still; a few keywords (or `*marked*` words) melt with a colour split. */
export function Melt({ text, as: Tag = "p", className, style, id }: MeltProps) {
  const rnd = seeded(text);
  const words = text.split(" ");
  const marked = text.includes("*");
  const pool = runs(
    words.map((w, i) => ((marked ? w.includes("*") : keyword(w, words[i - 1])) ? i : -1)).filter((i) => i >= 0),
    words,
  );
  const chosen = new Map<number, string>(); // word index → shared melt rhythm
  const take = (run: number[]) => {
    const rhythm = `m${pick(rnd, MELTS)}`;
    run.forEach((i) => chosen.set(i, rhythm));
  };
  if (marked) pool.forEach(take);
  else {
    const want = Math.min(pool.length, Math.floor(words.length / 9));
    const left = [...pool];
    for (let n = 0; n < want; n++) take(left.splice(pick(rnd, left.length), 1)[0]);
  }
  const out: (string | ReactElement)[] = [];
  let run: string[] = [];
  words.forEach((raw, i) => {
    const w = marked ? raw.replace(/\*/g, "") : raw;
    const rhythm = chosen.get(i);
    if (!rhythm) { run.push(w); return; }
    if (run.length) out.push(run.join(" ") + " ");
    run = [];
    out.push(<span key={i} className={`mw mm ${rhythm}`}>{w}</span>);
    if (i < words.length - 1) out.push(" ");
  });
  if (run.length) out.push(run.join(" "));
  return <Tag className={cx("fx mlp", className)} style={style} id={id} suppressHydrationWarning>{out}</Tag>;
}
