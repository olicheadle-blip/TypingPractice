import React, { useCallback, useEffect, useMemo, useState } from "react";

/**
 * Typing Practice — React + TypeScript
 * - Soft error blip on wrong key
 * - 2s hold on correct completion (image + full spelling stay visible), then advance
 * - Special-key buttons removed from on-screen keyboard (hardware keys still work)
 * - Images preloaded; quick fade-in between targets
 */

const QWERTY = ["qwertyuiop", "asdfghjkl", "zxcvbnm"] as const;
const ABC = ["abcdefghi", "jklmnopqr", "stuvwxyz"] as const;

type Item = { word: string; src: string };

const ITEMS: Item[] = [
  { word: "ball",  src: "/Ball.png"  },
  { word: "book",  src: "/Book.png"  },
  { word: "cat",   src: "/Cat.png"   },
  { word: "chair", src: "/Chair.png" },
  { word: "cloud", src: "/Cloud.png" },
  { word: "key",   src: "/Key.png"   },
  { word: "shoes", src: "/Shoes.png" },
  { word: "table", src: "/Table.png" },
  { word: "tree",  src: "/Tree.png"  },
  { word: "apple", src: "/Apple.png" },
];

/* ---------- Audio ---------- */
declare global { interface Window { webkitAudioContext?: typeof AudioContext } }

function getCtx(): AudioContext | null {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  // @ts-expect-error cache on function
  if (!getCtx.ctx || getCtx.ctx.state === "closed") getCtx.ctx = new Ctx();
  // @ts-expect-error
  return getCtx.ctx as AudioContext;
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = "sine",
  volume = 0.08
) {
  const ctx = getCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(volume, t0 + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + durationMs / 1000 + 0.02);
}

function playSuccessChime() {
  const base = 0.08;
  playTone(523.25, 180, "sine", base * 0.9);                 // C5
  setTimeout(() => playTone(659.25, 180, "sine", base * 0.8), 120); // E5
  setTimeout(() => playTone(783.99, 200, "sine", base * 0.85), 240); // G5
}

// very quiet, short, non-abrasive blip
function playErrorBlip() {
  playTone(320, 90, "sine", 0.03);
}

/* ---------- Keyboard ---------- */
type KeyButtonProps = {
  label: string;
  code?: string;
  onPress: (codeOrLabel: string) => void;
  active?: boolean;
  wrong?: boolean;
  hit?: boolean;
};
function KeyButton({ label, code, onPress, active, wrong, hit }: KeyButtonProps) {
  return (
    <button
      className={[
        "select-none rounded-2xl border text-2xl md:text-3xl font-black tracking-wide",
        "min-w-[3.25rem] md:min-w-[3.5rem] h-16 md:h-20 px-4 md:px-5",
        "bg-white text-neutral-900 border-neutral-300 shadow-sm",
        active ? "outline outline-4 outline-sky-400 ring-8 ring-sky-200/40" : "",
        wrong ? "animate-[shake_.18s_linear_1] bg-red-100 border-red-300" : "",
        hit ? "bg-emerald-100 border-emerald-300" : "",
      ].join(" ")}
      onClick={(e) => { e.preventDefault(); onPress(code ?? label); }}
    >
      {label}
      <style>{`@keyframes shake{25%{transform:translateX(-2px)}50%{transform:translateX(2px)}75%{transform:translateX(-2px)}}`}</style>
    </button>
  );
}

type KeyboardProps = {
  layoutRows: readonly string[];
  nextChar?: string;
  guideOn: boolean;
  onChar: (ch: string) => void;
  feedback: { wrongKey: string | null; hitKey: string | null };
};
function Keyboard({ layoutRows, nextChar, guideOn, onChar, feedback }: KeyboardProps) {
  return (
    <div className="grid gap-3">
      {layoutRows.map((row, i) => (
        <div key={i} className="flex gap-3 justify-center">
          {[...row].map((ch) => (
            <KeyButton
              key={ch}
              label={ch.toUpperCase()}
              code={ch}
              onPress={onChar}
              active={guideOn && nextChar === ch}
              wrong={feedback.wrongKey === ch}
              hit={feedback.hitKey === ch}
            />
          ))}
        </div>
      ))}
      {/* Special key buttons removed by request */}
    </div>
  );
}

/* ---------- App ---------- */
export default function App() {
  const [items] = useState<Item[]>(ITEMS);
  useEffect(() => { document.title = "Typing Practice"; }, []);

  const [idx, setIdx] = useState(0);
  const [typed, setTyped] = useState("");
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [streak, setStreak] = useState(0);
  const [guideOn, setGuideOn] = useState(true);
  const [qwerty, setQwerty] = useState(true);
  const [reveal, setReveal] = useState(false);
  const [feedback, setFeedback] = useState<{ wrongKey: string | null; hitKey: string | null }>({ wrongKey: null, hitKey: null });
  const [locked, setLocked] = useState(false); // lock input during 2s hold after success

  // Preload images for snappy transitions
  useEffect(() => {
    ITEMS.forEach(({ src }) => { const img = new Image(); img.src = src; });
  }, []);

  // image fade-in
  const [imgLoaded, setImgLoaded] = useState(false);
  useEffect(() => { setImgLoaded(false); }, [idx]);

  const current = items[idx];
  const target = current.word;
  const nextChar = target[typed.length];

  const layoutRows = useMemo(() => (qwerty ? QWERTY : ABC), [qwerty]);
  const accuracy = useMemo(() => {
    const t = hits + misses;
    return t ? Math.round((hits / t) * 100) : 100;
  }, [hits, misses]);

  const clearFeedback = () => setFeedback({ wrongKey: null, hitKey: null });

  const setRandomNext = useCallback(() => {
    setIdx((i) => {
      if (items.length <= 1) return i;
      let j = i;
      while (j === i) j = Math.floor(Math.random() * items.length);
      return j;
    });
  }, [items.length]);

  const handleChar = useCallback((ch: string) => {
    if (locked) return;
    const expected = target[typed.length];
    if (!expected) return;
    if (!/^[a-z]$/i.test(ch)) return;

    if (ch.toLowerCase() === expected) {
      setTyped((t) => t + expected);
      setHits((h) => h + 1);
      setFeedback({ wrongKey: null, hitKey: expected });
      setTimeout(clearFeedback, 120);
    } else {
      setMisses((m) => m + 1);
      setStreak(0);
      setFeedback({ wrongKey: ch.toLowerCase(), hitKey: null });
      playErrorBlip(); // quiet error sound
      setTimeout(clearFeedback, 180);
    }
  }, [locked, target, typed.length]);

  const finishWord = useCallback(() => {
    // full word typed correctly
    setStreak((s) => s + 1);
    setHits((h) => h + 1);
    setFeedback({ wrongKey: null, hitKey: null });
    playSuccessChime();

    // lock input and hold for 2s while showing image + completed spelling
    setLocked(true);
    setTimeout(() => {
      setRandomNext();
      setTyped("");
      clearFeedback();
      setLocked(false);
    }, 2000);
  }, [setRandomNext]);

  // Physical keyboard handling (Backspace/Enter still work, but we don't render their buttons)
  const handleSpecial = useCallback((code: string) => {
    if (locked) return;
    if (code === "Backspace") {
      setTyped((t) => t.slice(0, -1));
      return;
    }
    if (code === "Enter") {
      setRandomNext();
      setTyped("");
      clearFeedback();
      return;
    }
  }, [locked, setRandomNext]);

  useEffect(() => {
    if (!locked && typed && typed.length === target.length) {
      finishWord();
    }
  }, [typed, target.length, finishWord, locked]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === "Backspace" || k === "Enter") {
        e.preventDefault(); handleSpecial(k); return;
      }
      if (/^[a-z]$/i.test(k)) {
        e.preventDefault(); handleChar(k.toLowerCase());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleSpecial, handleChar]);

  const nextWord = () => { if (locked) return; setRandomNext(); setTyped(""); clearFeedback(); };
  const prevWord = nextWord; // same randomized behavior

  return (
    <div className="min-h-screen w-full bg-slate-900 text-slate-100 px-4 py-5">
      <div className="mx-auto max-w-4xl grid gap-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-sm">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
            Typing Practice
          </span>
          <div className="flex flex-wrap gap-2">
            <button disabled={locked} className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 font-semibold disabled:opacity-50" onClick={prevWord}>◀ Prev</button>
            <button disabled={locked} className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 font-semibold disabled:opacity-50" onClick={nextWord}>Next ▶</button>
            <button className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 font-semibold" onClick={() => setQwerty((v) => !v)}>
              Layout: <span className="ml-1 font-bold">{qwerty ? "QWERTY" : "ABC"}</span>
            </button>
            <button className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 font-semibold" onClick={() => setGuideOn((g) => !g)}>
              Guide: <span className="ml-1 font-bold">{guideOn ? "On" : "Off"}</span>
            </button>
            <button className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 font-semibold" onClick={() => setReveal((r) => !r)}>
              {reveal ? "Hide word" : "Show word"}
            </button>
          </div>
        </div>

        {/* Image */}
        <div className="rounded-2xl border border-slate-800 bg-slate-950/40 p-4 shadow-xl text-center">
          <div className="flex items-center justify-center">
            <img
              key={current.src}
              src={current.src}
              alt={current.word}
              loading="eager"
              decoding="sync"
              onLoad={() => setImgLoaded(true)}
              className={[
                "max-h-[180px] object-contain rounded-md bg-white/5 transition-opacity duration-150",
                imgLoaded ? "opacity-100" : "opacity-0"
              ].join(" ")}
              onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
            />
          </div>
          <div className="mt-2 text-sm text-slate-400">TYPE THE NAME OF THIS ITEM</div>
        </div>

        {/* Typed display */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900 px-4 py-4 text-center text-3xl tracking-[0.2em]">
          {typed.split("").map((ch, i) => (
            <span key={i} className={ch === target[i] ? "text-emerald-400" : "rounded bg-red-900/30 px-1 text-red-200"}>
              {ch.toUpperCase()}
            </span>
          ))}
          {typed.length < target.length && (
            reveal ? (
              <>
                <span className={guideOn ? "underline decoration-4 underline-offset-6" : "text-slate-500"}>
                  {target[typed.length].toUpperCase()}
                </span>
                <span className="text-slate-500">
                  {target.slice(typed.length + 1).toUpperCase()}
                </span>
              </>
            ) : (
              <span
                className={guideOn ? "underline decoration-4 underline-offset-6" : ""}
                style={{ display: "inline-block", width: "0.65em" }}
              >
                &nbsp;
              </span>
            )
          )}
          {/* During the 2s hold, the whole word remains visible because `typed` is full length */}
        </div>

        {/* Keyboard (no special-key row) */}
        <Keyboard
          layoutRows={layoutRows}
          nextChar={nextChar}
          guideOn={guideOn}
          onChar={handleChar}
          feedback={feedback}
        />

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-slate-300">
          <div>STREAK: <span className="font-bold text-slate-100">{streak}</span></div>
          <div>ACCURACY: <span className="font-bold text-slate-100">{accuracy}%</span></div>
        </div>
      </div>
    </div>
  );
}
