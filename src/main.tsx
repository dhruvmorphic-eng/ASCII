import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { defaults, type Settings } from './types.ts';
import { convert, decodeFile, parseHex } from './conversion.ts';
import { makeSample } from './sample.ts';
import { renderGrid } from './rendering.ts';
import { createPositions, step } from './animation.ts';
import { mountPlayer } from './player.ts';
import { exportArtwork } from './exports.ts';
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
function App() {
  const [source, setSource] = useState(makeSample);
  const [settings, setSettings] = useState<Settings>(defaults);
  const [mode, setMode] = useState<'static' | 'interactive'>('static');
  const [format, setFormat] = useState<'png' | 'txt' | 'html'>('png');
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false), [drag, setDrag] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches), [motionAllowed, setMotionAllowed] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), input = useRef<HTMLInputElement>(null), request = useRef(0);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setSettings(s => ({ ...s, [key]: value }));
  const grid = useMemo(() => convert(source.canvas, source.width, source.height, settings), [source, settings.density, settings.brightness, settings.contrast, settings.charset, settings.invert, settings.color, settings.foreground, settings.background]);
  const interactive = mode === 'interactive' && (!reduced || motionAllowed);
  async function load(file?: File) { if (!file) return; const id = ++request.current; setBusy(true); setError(''); setNotice(''); try { const next = await decodeFile(file); if (id === request.current) setSource(next); } catch (e) { if (id === request.current) setError((e as Error).message); } finally { if (id === request.current) setBusy(false); } }
  useEffect(() => { const paste = (e: ClipboardEvent) => { const item = Array.from(e.clipboardData?.items || []).find(i => i.type.startsWith('image/')); if (item) { e.preventDefault(); void load(item.getAsFile() || undefined); } }; window.addEventListener('paste', paste); return () => window.removeEventListener('paste', paste); }, []);
  useEffect(() => { const media = matchMedia('(prefers-reduced-motion: reduce)'); const update = () => { setReduced(media.matches); setMotionAllowed(false); }; media.addEventListener('change', update); return () => media.removeEventListener('change', update); }, []);
  useEffect(() => { if (canvas.current) return mountPlayer(canvas.current, grid, { interactive, radius: settings.radius, strength: settings.strength }, renderGrid, createPositions, step); }, [grid, interactive, settings.radius, settings.strength]);
  useEffect(() => { if (notice) { const timer = setTimeout(() => setNotice(''), 4000); return () => clearTimeout(timer); } }, [notice]);
  async function save() { setError(''); try { await exportArtwork(format, grid, settings, source.name); setNotice(`${format.toUpperCase()} downloaded.`); } catch (e) { setError((e as Error).message); } }
  return <div className="app" onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }} onDrop={e => { e.preventDefault(); setDrag(false); void load(e.dataTransfer.files[0]); }}>
    <main>
      <header className="page-header"><h1>Image to ASCII</h1><span>Processed on your device</span></header>
      <div className="workspace">
        <section className="preview-panel" aria-label="Artwork preview">
          <div className="preview-toolbar"><div className="mode-buttons" role="group" aria-label="Preview mode">{(['static', 'interactive'] as const).map(value => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'static' ? 'Static' : 'Interactive'}</button>)}</div><button className="text-button" onClick={() => input.current?.click()}>Open image</button></div>
          <div className="artboard"><div className="canvas-fit" style={{ aspectRatio: `${grid.width}/${grid.height}`, '--image-ratio': grid.width / grid.height } as React.CSSProperties}><canvas ref={canvas} aria-label={`${mode} ASCII artwork of ${source.name}`} style={{ aspectRatio: `${grid.width}/${grid.height}`, touchAction: interactive ? 'none' : 'auto' }}/></div>
          {mode === 'interactive' && reduced && !motionAllowed && <button className="motion-enable" onClick={() => setMotionAllowed(true)}>Enable motion for this preview</button>}</div>
          <div className="preview-footer"><span className="filename">{source.name}</span><span>{grid.cols} × {grid.rows}</span></div>
          <p className="preview-help">{busy ? 'Reading image…' : interactive ? 'Move your cursor or drag across the image to scatter the characters.' : 'Drop an image anywhere, or paste with ⌘V / Ctrl V.'}</p>
        </section>
        <aside className="controls" aria-label="Image settings">
          <section className="control-section"><div className="section-heading"><h2>Image</h2><button className="text-button" onClick={() => { request.current++; setBusy(false); setError(''); setSource(makeSample()); }}>Try sample</button></div><button className="upload" onClick={() => input.current?.click()}>Choose image <span aria-hidden="true">↑</span></button><p className="help">JPG, PNG, WebP, AVIF, GIF, SVG · max 40 MB</p><input ref={input} type="file" accept="image/*" hidden onChange={e => { void load(e.target.files?.[0]); e.target.value = ''; }}/></section>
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
