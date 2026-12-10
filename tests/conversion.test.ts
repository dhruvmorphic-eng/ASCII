import { keepClicked } from '../src/mask.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensions, characterFor } from '../src/conversion.ts';
import { defaults } from '../src/types.ts';
import { createPositions, step } from '../src/animation.ts';
import { textOutput, htmlOutput } from '../src/exports.ts';
const grid = { cols: 2, rows: 2, width: 16, height: 32, cellW: 8, cellH: 16, background: '#101113', glyphs: [{ char: 'A', color: '#fff', x: 0, y: 0 }, { char: ' ', color: '#fff', x: 8, y: 0 }, { char: 'B', color: '#fff', x: 0, y: 16 }, { char: '@', color: '#fff', x: 8, y: 16 }] };
test('tonal mapping handles black, white, inversion, and brightness', () => { assert.equal(characterFor(0, 0, 0, defaults), ' '); assert.equal(characterFor(255, 255, 255, defaults), '@'); assert.equal(characterFor(0, 0, 0, { ...defaults, invert: true }), '@'); assert.equal(characterFor(128, 128, 128, { ...defaults, brightness: -100 }), ' '); });
test('grid respects aspect ratio and maximum character budget', () => { for (const [w,h] of [[1000,500],[500,1000],[1,1],[10,100000],[100000,10],[8000,6000],[1,1000000]]) { const d = dimensions(w,h,220); assert.ok(d.cols * d.rows <= 24000); assert.ok(d.cols >= 1 && d.rows >= 1); if (w/h < 10 && w/h > .1) assert.ok(Math.abs(d.cols * 8 / (d.rows * 16) - w/h) < .05); } });
test('characters scatter, remain finite at pointer center, and return', () => { const p = createPositions(grid); for (let i=0;i<20;i++) step(grid,p,{x:4,y:8},100,65,16.667); assert.notEqual(p[0],0); assert.ok([...p].every(Number.isFinite)); for(let i=0;i<500;i++) step(grid,p,null,100,65,16.667); assert.equal(p[0],0); assert.equal(p[1],0); });
test('plain text preserves spaces, row widths, and newlines', () => { assert.equal(textOutput(grid), 'A \nB@'); });
test('HTML embeds animation and data without dependencies or unsafe script text', () => { const html = htmlOutput(grid,defaults); assert.ok(html.includes('prefers-reduced-motion')); assert.ok(html.includes('requestAnimationFrame')); assert.ok(!html.includes('src="http')); const escaped = htmlOutput({...grid,glyphs:[{...grid.glyphs[0],char:'</script>'}]},defaults); assert.ok(escaped.includes('\\u003c/script>')); });
test('binary output contains only zero, one, and spaces across the tonal range', () => { const result = Array.from({length:256}, (_,n) => characterFor(n,n,n,{...defaults,charset:'binary'})).join(''); assert.match(result,/^[01 ]+$/); assert.ok(result.includes('0') && result.includes('1')); assert.equal(defaults.color,false); assert.equal(defaults.foreground,'#242520'); assert.equal(defaults.background,'#f5f5f0'); });
test('hex color codes normalize with or without # and short form', async () => { const { parseHex } = await import('../src/conversion.ts'); assert.equal(parseHex('#00FF66'), '#00ff66'); assert.equal(parseHex('ff0000'), '#ff0000'); assert.equal(parseHex('#0f6'), '#00ff66'); assert.equal(parseHex(' abc '), '#aabbcc'); assert.equal(parseHex('#12345'), null); assert.equal(parseHex('red'), null); assert.equal(parseHex('#gggggg'), null); });
test('subject mask keeps only the clicked region and drops stray specks', async () => { const { keepClicked } = await import('../src/subject.ts'); const w = 6, h = 3; const data = new Uint8Array([1,1,0,0,0,1, 1,1,0,0,0,0, 0,0,0,1,0,0]); const out = keepClicked({ data, width: w, height: h }, [[0, 0]]); assert.deepEqual([...out.data], [1,1,0,0,0,0, 1,1,0,0,0,0, 0,0,0,0,0,0]); const miss = keepClicked({ data, width: w, height: h }, [[3, 0]]); assert.equal(miss.data.reduce((a, b) => a + b, 0), 4); });
test('fragmented masks do not overflow the argument stack when selecting the largest region', () => { const width = 600, height = 600; const data = Uint8Array.from({length:width*height},(_,i)=>(Math.floor(i/width)+i%width)%2); const selected = keepClicked({width,height,data},[]); assert.equal(selected.data.reduce((sum,n)=>sum+n,0),1); });
test('custom characters preserve order, ignore non-ASCII, and fall back when empty', () => {
  const custom={...defaults,charset:'custom' as const,customCharacters:'AZ!'};
  assert.equal(characterFor(255,255,255,custom),'!');assert.equal(characterFor(0,0,0,custom),' ');
  assert.equal(characterFor(255,255,255,{...custom,customCharacters:'\n😀'}),'@');
  const result=Array.from({length:256},(_,v)=>characterFor(v,v,v,custom)).join('');assert.match(result,/^[ AZ!]+$/);
});
test('motion presets are distinct, finite, and return after the cursor leaves', () => {
  const results=[];
  for(const preset of ['scatter','attract','ripple'] as const){const positions=createPositions(grid);for(let n=0;n<30;n++)step(grid,positions,{x:4,y:8},100,65,16.667,preset,n*16.667);assert.ok([...positions].every(Number.isFinite));results.push(positions[0]);for(let n=0;n<500;n++)step(grid,positions,null,100,65,16.667,preset,n*16.667);assert.equal(positions[0],0);assert.equal(positions[1],0);assert.ok(htmlOutput(grid,{...defaults,motion:preset}).includes(`motion:"${preset}"`));}
  assert.equal(new Set(results).size,3);
});
test('wake bridges fast pointer movement, cools completely, and sends a ring without a pointer', () => {
  const positions = createPositions(grid);
  const state: import('../src/animation.ts').WakeState = { heat: new Float32Array(4), previous: {x:-100,y:8}, ring:null, trail:0.2 };
  step(grid,positions,{x:100,y:8},30,65,16.667,'wake',0,state);
  assert.ok(state.heat[0] > 0.9); assert.equal(state.heat[1],0);
  for(let i=0;i<500;i++) step(grid,positions,null,30,65,16.667,'wake',i*16.667,state);
  assert.ok([...state.heat].every(v=>v===0));assert.equal(positions[0],0);
  state.ring={x:4,y:8,time:9000};
  assert.ok(step(grid,positions,null,30,65,16.667,'wake',9020,state));
  assert.ok(state.heat[2]>0);assert.ok([...positions].every(Number.isFinite));
  for(let i=0;i<500;i++) step(grid,positions,null,30,65,16.667,'wake',9020+i*16.667,state);
  assert.equal(state.ring,null);assert.ok([...state.heat].every(v=>v===0));
});
