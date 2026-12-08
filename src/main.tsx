import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { defaults, type Settings } from './types.ts';
import { convert, decodeFile, parseHex } from './conversion.ts';
import { makeSample } from './sample.ts';
import { renderGrid } from './rendering.ts';
import { createPositions, step } from './animation.ts';
import { mountPlayer } from './player.ts';
import { exportArtwork } from './exports.ts';
import { startSession, cutout as cutOut, type Mask, type Session } from './subject.ts';
import './style.css';
function Slider({ label, value, min, max, onChange, unit = '' }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void; unit?: string }) { return <label className="slider-field"><span>{label}<output>{value}{unit}</output></span><input aria-label={label} type="range" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} style={{ '--fill': `${(value - min) / (max - min) * 100}%` } as React.CSSProperties}/></label>; }
function ColorField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); }, [value]);
  const valid = parseHex(text) !== null;
  return <div className="color-field">
    <input type="color" aria-label="Pick output color" value={value} onChange={e => onChange(e.target.value)}/>
    <input type="text" aria-label="Output color code" aria-invalid={!valid} spellCheck={false} maxLength={7} value={text} placeholder="#ffffff"
      onChange={e => { setText(e.target.value); const hex = parseHex(e.target.value); if (hex) onChange(hex); }}
      onBlur={() => setText(value)}/>
  </div>;
}
function PickCanvas({ source, mask, points, onPick }: { source: HTMLCanvasElement; mask: Mask | null; points: [number, number][]; onPick: (x: number, y: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; c.width = source.width; c.height = source.height; const ctx = c.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    if (mask) { const shade = ctx.getImageData(0, 0, c.width, c.height); for (let i = 0; i < mask.data.length; i++) if (!mask.data[i]) { const j = i * 4; shade.data[j] *= .22; shade.data[j + 1] *= .22; shade.data[j + 2] *= .22; } ctx.putImageData(shade, 0, 0); }
    const r = Math.max(5, Math.min(c.width, c.height) / 90);
    for (const [x, y] of points) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = r / 2.5; ctx.strokeStyle = '#000'; ctx.stroke(); }
  }, [source, mask, points]);
  return <canvas ref={ref} className="pick-canvas" aria-label="Click the subject to keep" onClick={e => { const b = e.currentTarget.getBoundingClientRect(); onPick((e.clientX - b.left) / b.width * source.width, (e.clientY - b.top) / b.height * source.height); }}/>;
}
function App() {
  const [source, setSource] = useState(makeSample);
  const [cutout, setCutout] = useState<{ for: typeof source; canvas: HTMLCanvasElement } | null>(null);
  const [subjectOnly, setSubjectOnly] = useState(false), [cutting, setCutting] = useState<number | null>(null);
  const [picking, setPicking] = useState(false), [points, setPoints] = useState<[number, number][]>([]), [mask, setMask] = useState<Mask | null>(null), [segmenting, setSegmenting] = useState(false);
  const session = useRef<{ for: typeof source; session: Session } | null>(null);
  const [settings, setSettings] = useState<Settings>(defaults);
  const [mode, setMode] = useState<'static' | 'interactive'>('static');
  const [format, setFormat] = useState<'png' | 'txt' | 'html'>('png');
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [drag, setDrag] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches), [motionAllowed, setMotionAllowed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), input = useRef<HTMLInputElement>(null), request = useRef(0);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings(s => ({ ...s, [key]: value }));
  const shown = subjectOnly && cutout?.for === source ? { ...source, canvas: cutout.canvas, width: cutout.canvas.width, height: cutout.canvas.height } : source;
  const grid = useMemo(() => convert(shown.canvas, shown.width, shown.height, settings), [shown.canvas, settings.density, settings.brightness, settings.contrast, settings.charset, settings.invert, settings.color, settings.foreground, settings.background]);
  const interactive = mode === 'interactive' && (!reduced || motionAllowed);
  async function load(file?: File) { if (!file) return; const id = ++request.current; setBusy(true); setError(''); setNotice(''); try { const next = await decodeFile(file); if (id === request.current) { setSource(next); setSubjectOnly(false); } } catch (e) { if (id === request.current) setError((e as Error).message); } finally { if (id === request.current) setBusy(false); } }
  useEffect(() => { const paste = (e: ClipboardEvent) => { const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/')); if (item) { e.preventDefault(); void load(item.getAsFile() || undefined); } }; window.addEventListener('paste', paste); return () => window.removeEventListener('paste', paste); }, []);
  useEffect(() => { const media = matchMedia('(prefers-reduced-motion: reduce)'); const update = () => { setReduced(media.matches); setMotionAllowed(false); }; media.addEventListener('change', update); return () => media.removeEventListener('change', update); }, []);
  useEffect(() => { if (canvas.current) return mountPlayer(canvas.current, grid, { interactive, radius: settings.radius, strength: settings.strength }, renderGrid, createPositions, step); }, [grid, interactive, settings.radius, settings.strength]);
  useEffect(() => { if (notice) { const timer = setTimeout(() => setNotice(''), 4000); return () => clearTimeout(timer); } }, [notice]);
  const cutRequest = useRef(0);
  async function startPicking() {
    setError(''); setPicking(true); setSubjectOnly(false);
    if (session.current?.for === source) return;
    const id = ++cutRequest.current, target = source; setPoints([]); setMask(null); setCutting(0);
    try { const next = await startSession(target.canvas, f => { if (id === cutRequest.current) setCutting(f); }); if (id === cutRequest.current) session.current = { for: target, session: next }; }
    catch (e) { console.error(e); if (id === cutRequest.current) { setPicking(false); setError('Couldn’t load the subject tool. Check your connection for the one-time ~21 MB download, then try again.'); } }
    finally { if (id === cutRequest.current) setCutting(null); }
  }
  async function pick(next: [number, number][]) {
    setPoints(next); if (!session.current || session.current.for !== source) return;
    const id = ++cutRequest.current; setSegmenting(true);
    try { const m = await session.current.session.segment(next); if (id === cutRequest.current) setMask(m); }
    catch (e) { console.error(e); if (id === cutRequest.current) setError('Couldn’t find a subject there. Try clicking another spot.'); }
    finally { if (id === cutRequest.current) setSegmenting(false); }
  }
  function keepSubject() { if (!mask) return; try { setCutout({ for: source, canvas: cutOut(source.canvas, mask) }); setSubjectOnly(true); setPicking(false); } catch (e) { setError((e as Error).message); } }
  function cancelPicking() { cutRequest.current++; setCutting(null); setSegmenting(false); setPicking(false); if (cutout?.for === source) setSubjectOnly(true); }
  useEffect(() => { cutRequest.current++; setCutting(null); setSegmenting(false); setPicking(false); setPoints([]); setMask(null); }, [source]);
  async function save() { setError(''); try { await exportArtwork(format, grid, settings, source.name); setNotice(`${format.toUpperCase()} downloaded.`); } catch (e) { setError((e as Error).message); } }
  return <div className="app" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }} onDrop={e => { e.preventDefault(); setDrag(false); void load(e.dataTransfer.files[0]); }}>
    <main>
      <header className="page-header"><h1>Image to ASCII</h1><span>Processed on your device</span></header>
      <div className="workspace">
        <section className="preview-panel" aria-label="Artwork preview">
          <div className="preview-toolbar"><div className="mode-buttons" role="group" aria-label="Preview mode">{(['static', 'interactive'] as const).map(value => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'static' ? 'Static' : 'Interactive'}</button>)}</div><button className="text-button" onClick={() => input.current?.click()}>Open image</button></div>
          <div className="artboard"><div className="canvas-fit" style={{ aspectRatio: picking ? `${source.canvas.width}/${source.canvas.height}` : `${grid.width}/${grid.height}`, '--image-ratio': picking ? source.canvas.width / source.canvas.height : grid.width / grid.height } as React.CSSProperties}><canvas ref={canvas} aria-label={`${mode} ASCII artwork of ${source.name}`} style={{ aspectRatio: `${grid.width}/${grid.height}`, touchAction: interactive ? 'none' : 'auto', visibility: picking ? 'hidden' : 'visible' }}/>{picking && <PickCanvas source={source.canvas} mask={mask} points={points} onPick={(x, y) => { if (cutting === null) void pick([...points, [x, y]]); }}/>}</div>
          {mode === 'interactive' && reduced && !motionAllowed && <button className="motion-enable" onClick={() => setMotionAllowed(true)}>Enable motion for this preview</button>}</div>
          <div className="preview-footer"><span className="filename">{source.name}</span><span>{grid.cols} × {grid.rows}</span></div>
          <p className="preview-help">{busy ? 'Reading image…' : picking ? (cutting !== null ? 'Getting the subject tool ready…' : segmenting ? 'Finding the subject…' : mask ? 'Click more of the subject to add it, then press Keep subject.' : 'Click the thing you want to keep, like the laptop or the tree.') : interactive ? 'Move your cursor or drag across the image to scatter the characters.' : 'Drop an image anywhere, or paste with ⌘V / Ctrl V.'}</p>
        </section>
        <aside className="controls" aria-label="Image settings">
          <section className="control-section"><div className="section-heading"><h2>Image</h2><button className="text-button" onClick={() => { request.current++; setBusy(false); setError(''); setSource(makeSample()); setSubjectOnly(false); }}>Try sample</button></div><button className="upload" onClick={() => input.current?.click()}>Choose image <span aria-hidden="true">↑</span></button><p className="help">JPG, PNG, WebP, AVIF, GIF, SVG · max 40 MB</p>{picking ? <div className="pick-panel">
            <p className="pick-status">{cutting !== null ? (cutting > 0 && cutting < 1 ? `Downloading subject tool… ${Math.round(cutting * 100)}%` : 'Analysing image…') : segmenting ? 'Finding subject…' : mask ? `Subject selected · ${points.length} click${points.length === 1 ? '' : 's'}` : 'Click the subject in the preview'}</p>
            <button className="download" onClick={keepSubject} disabled={!mask || segmenting}>Keep subject <span aria-hidden="true">✓</span></button>
            <div className="pick-actions"><button className="text-button" onClick={() => void pick(points.slice(0, -1))} disabled={!points.length || cutting !== null}>Undo click</button><button className="text-button" onClick={() => { cutRequest.current++; setSegmenting(false); setPoints([]); setMask(null); }} disabled={!points.length}>Clear</button><button className="text-button" onClick={cancelPicking}>Cancel</button></div>
          </div> : subjectOnly && cutout?.for === source ? <><button className="subject-toggle" aria-pressed="true" onClick={() => setSubjectOnly(false)}>Subject only · Show full image <span aria-hidden="true">✓</span></button><button className="text-button reselect" onClick={() => void startPicking()}>Change selection</button></>
          : <button className="subject-toggle" aria-pressed="false" onClick={() => cutout?.for === source ? setSubjectOnly(true) : void startPicking()} disabled={busy}>{cutout?.for === source ? 'Show subject only' : 'Remove background'} <span aria-hidden="true">✂</span></button>}
          {!picking && <p className="help">Click the subject you want, like a laptop or a tree, and everything else is removed. Runs on your device.</p>}<input ref={input} type="file" accept="image/*" hidden onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }}/></section>
          <section className="control-section"><h2 id="characters-label">Characters</h2><div className="character-buttons" role="group" aria-labelledby="characters-label"><button aria-pressed={settings.charset === 'standard'} onClick={() => set('charset', 'standard')}><span>Letters & symbols</span><code>Aa # @</code></button><button aria-pressed={settings.charset === 'binary'} onClick={() => set('charset', 'binary')}><span>Binary 01</span><code>010101</code></button></div></section>
          <section className="control-section"><div className="section-heading"><h2>Adjustments</h2><button className="text-button" aria-label="Reset settings" onClick={() => setSettings({ ...defaults })}>Reset</button></div><Slider label="Character density" min={40} max={220} value={settings.density} onChange={v => set('density', v)}/><Slider label="Brightness" min={-100} max={100} value={settings.brightness} onChange={v => set('brightness', v)}/><Slider label="Contrast" min={-100} max={100} value={settings.contrast} onChange={v => set('contrast', v)}/><label className="checkbox-label"><input type="checkbox" checked={settings.invert} onChange={e => set('invert', e.target.checked)}/>Invert tones</label></section>
          <section className="control-section"><div className="section-heading"><h2>Color</h2>{settings.foreground !== defaults.foreground && <button className="text-button" aria-label="Reset color to white" onClick={() => set('foreground', defaults.foreground)}>White</button>}</div><ColorField value={settings.foreground} onChange={v => set('foreground', v)}/><p className="help">Type any hex code, like #00ff66, or use the picker. Default is white on black.</p></section>
          {mode === 'interactive' && <section className="control-section"><h2>Interaction</h2><Slider label="Scatter strength" min={10} max={100} value={settings.strength} onChange={v => set('strength', v)}/><Slider label="Cursor radius" min={30} max={220} value={settings.radius} onChange={v => set('radius', v)}/></section>}
          <section className="control-section"><h2>Export</h2><div className="export-options" role="group" aria-label="Export format">{(['png', 'txt', 'html'] as const).map(f => <button key={f} aria-pressed={format === f} onClick={() => setFormat(f)}>{f.toUpperCase()}</button>)}</div><p className="help export-help">{format === 'html' ? 'Interactive page. Works offline.' : format === 'txt' ? 'Plain text. Open in a monospace font.' : 'Static image, saved as PNG.'}</p><button className="download" onClick={save} disabled={busy}>Download {format.toUpperCase()} <span aria-hidden="true">↓</span></button></section>
        </aside>
      </div>
      {error && <div className="message" role="alert">{error}<button aria-label="Dismiss error" onClick={() => setError('')}>Dismiss</button></div>}{notice && <div className="message" role="status">{notice}</div>}
    </main>
    {drag && <div className="drop-overlay" style={{ pointerEvents: 'none' }}>Drop image to open</div>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
