import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
const fixture = (width: number, height: number) => ({ name: 'test-image.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g"><stop stop-color="#ffffff"/><stop offset="1" stop-color="#467a9e"/></linearGradient></defs><rect width="70%" height="100%" fill="url(#g)"/></svg>`) });
test('preview, animation, controls, and all downloads', async ({ page }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('/'); await expect(page.getByRole('heading', {name: /Image to ASCII/})).toBeVisible();
  const canvas = page.locator('canvas'); await expect(canvas).toBeVisible();
  if (info.project.name === 'chrome') await page.screenshot({path: 'preview.png', fullPage:true});
  await expect.poll(() => canvas.evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(300);
  const still = await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.getByRole('button', { name: 'Interactive', exact: true }).click();
  const box = (await canvas.boundingBox())!; await page.mouse.move(box.x + box.width * .5, box.y + box.height * .5); await page.waitForTimeout(300);
  expect(await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL())).not.toBe(still);
  await page.mouse.move(0,0); await page.getByRole('button',{name:'Static', exact:true}).click();
  expect(await canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL())).toBe(still);
  await expect(page.locator('select')).toHaveCount(0);
  await page.getByRole('button',{name:'Style',exact:true}).click();
  await page.getByLabel('Invert tones', {exact:true}).check();
  await page.getByRole('button',{name:'Binary 01'}).click();
  await expect(page.getByRole('button',{name:'Binary 01'})).toHaveAttribute('aria-pressed','true');
  await page.getByRole('button',{name:'TXT',exact:true}).click();
  const binaryDownload = page.waitForEvent('download'); await page.getByRole('button',{name:'Download TXT',exact:true}).click();
  const binaryText = await fs.readFile((await (await binaryDownload).path())!, 'utf8'); expect(binaryText).toMatch(/^[01 \n]+$/); expect(binaryText).toContain('0'); expect(binaryText).toContain('1');
  await page.getByLabel('Reset settings').click(); await expect(page.getByRole('button',{name:'Letters & symbols'})).toHaveAttribute('aria-pressed','true');
  for (const format of ['PNG','TXT','HTML']) {
    await page.getByRole('button',{name: format, exact: true}).click();
    const event = page.waitForEvent('download'); await page.getByRole('button',{name:`Download ${format}`}).click(); const download = await event;
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`));
    const path = (await download.path())!; const bytes = await fs.readFile(path); expect(bytes.length).toBeGreaterThan(100);
    if(format === 'PNG') expect(bytes.subarray(1,4).toString()).toBe('PNG');
    if(format === 'TXT') { const lines = bytes.toString().split('\n'); expect(lines).toHaveLength(49); expect(lines[0]).toHaveLength(130); }
    if(format === 'HTML') {
      const exported = await page.context().newPage(); const exportErrors: string[] = []; exported.on('pageerror',e=>exportErrors.push(e.message));
      await exported.route('**/*', route => route.abort());
      await exported.setContent(bytes.toString()); await expect(exported.getByRole('button',{name:'Pause interaction'})).toBeVisible();
      await exported.waitForTimeout(200); const ec = exported.locator('canvas'); const before = await ec.evaluate((c:HTMLCanvasElement)=>c.toDataURL());
      const eb = (await ec.boundingBox())!; await exported.mouse.move(eb.x+eb.width/2,eb.y+eb.height/2); await exported.waitForTimeout(300);
      expect(await ec.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(before); expect(exportErrors).toEqual([]); await exported.close();
    }
  }
  expect(errors).toEqual([]);
});
test('uploads, unsupported inputs, mobile layout, and reduced motion', async ({page}) => {
  await page.goto('/');
  for (const [w,h] of [[300,700],[900,300],[1,1],[8000,6000]]) { await page.locator('input[type=file]').setInputFiles(fixture(w,h)); await expect(page.locator('.filename')).toHaveText('test-image.svg'); await expect(page.getByRole('alert')).toHaveCount(0); }
  await page.locator('input[type=file]').setInputFiles({name:'bad.png',mimeType:'image/png',buffer:Buffer.from('broken')}); await expect(page.getByRole('alert')).toContainText('couldn’t read');
  await page.getByLabel('Dismiss error').click(); await page.getByRole('button',{name:'Try sample'}).click();
  await page.setViewportSize({width:390,height:844}); expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const preview = (await page.locator('.preview-panel').boundingBox())!, controls = (await page.locator('.controls').boundingBox())!; expect(controls.y).toBeGreaterThan(preview.y+preview.height);
  await page.emulateMedia({reducedMotion:'reduce'}); await page.getByRole('button',{name:'Interactive',exact:true}).click(); await expect(page.getByRole('button',{name:'Enable motion for this preview'})).toBeVisible(); await page.getByRole('button',{name:'Enable motion for this preview'}).click(); await expect(page.getByRole('button',{name:'Enable motion for this preview'})).toHaveCount(0);
});
test('paste, drop, and touch pointer input', async ({page}) => {
  await page.goto('/');
  await expect.poll(() => page.locator('canvas').evaluate((c: HTMLCanvasElement) => c.width)).toBeGreaterThan(300);
  await page.evaluate(() => { const blob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect width="400" height="200" fill="white"/></svg>'],{type:'image/svg+xml'}); const file = new File([blob],'pasted.svg',{type:'image/svg+xml'}); const data = new DataTransfer(); data.items.add(file); const event = new Event('paste',{bubbles:true,cancelable:true}); Object.defineProperty(event,'clipboardData',{value:data}); window.dispatchEvent(event); });
  await expect(page.locator('.filename')).toHaveText('pasted.svg');
  await page.evaluate(() => { const blob = new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><circle cx="100" cy="100" r="90" fill="white"/></svg>'],{type:'image/svg+xml'}); const data = new DataTransfer(); data.items.add(new File([blob],'dropped.svg',{type:'image/svg+xml'})); const event = new Event('drop',{bubbles:true,cancelable:true}); Object.defineProperty(event,'dataTransfer',{value:data}); document.querySelector('.app')!.dispatchEvent(event); });
  await expect(page.locator('.filename')).toHaveText('dropped.svg');
  await page.getByRole('button',{name:'Interactive',exact:true}).click(); const c = page.locator('canvas'); const before = await c.evaluate((c:HTMLCanvasElement)=>c.toDataURL()); const b = (await c.boundingBox())!;
  await c.dispatchEvent('pointermove',{pointerType:'touch',buttons:1,clientX:b.x+b.width/2,clientY:b.y+b.height/2}); await page.waitForTimeout(150); expect(await c.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(before);
});
test('panels keep export visible without scrolling, and hex typing is stable', async ({page}) => {
  const requests:string[]=[];page.on('request',r=>requests.push(r.url())); await page.goto('/');
  for(const [width,height] of [[1366,768],[390,844]]) {
    await page.setViewportSize({width,height});
    for(const name of ['Image','Style','Motion']) {
      await page.getByRole('button',{name,exact:true}).click();
      const layout=await page.evaluate(()=>{const p=document.querySelector('.settings-content')!; const b=document.querySelector('.export-section')!.getBoundingClientRect();return {overflow:document.documentElement.scrollHeight-innerHeight,panelOverflow:p.scrollHeight-p.clientHeight,exportBottom:b.bottom,height:innerHeight};});
      expect(layout.overflow).toBe(0);expect(layout.panelOverflow).toBeLessThanOrEqual(1);expect(layout.exportBottom).toBeLessThanOrEqual(layout.height);
    }
  }
  await page.getByRole('button',{name:'Style',exact:true}).click();
  const color=page.getByLabel('Output color code'); await color.fill(''); await color.pressSequentially('#aabbcc'); await expect(color).toHaveValue('#aabbcc'); await color.press('Enter'); await expect(page.getByLabel('Pick output color')).toHaveValue('#aabbcc');
  await color.fill('#123');await color.press('Enter');await expect(color).toHaveValue('#112233');
  await color.fill('#ff0000');await color.press('Escape');await color.press('Tab');await expect(color).toHaveValue('#112233');
  expect(requests.some(url=>/transformers|\.wasm|huggingface|subject.worker/.test(url))).toBe(false);
});
test('subject selection lifecycle with a deterministic worker', async ({page}) => {
  await page.addInitScript(()=>{
    class TestWorker {
      onmessage:((e:{data:unknown})=>void)|null=null; onerror=null; stopped=false; image:ImageData|null=null;
      postMessage(data:any){ if(data.type==='start')this.image=data.image;setTimeout(()=>{if(this.stopped)return;let result=null;if(data.type==='segment'&&data.points.length){const {width,height}=this.image!;const mask=new Uint8Array(width*height);for(let y=Math.floor(height*.3);y<height*.7;y++)for(let x=Math.floor(width*.3);x<width*.7;x++)mask[y*width+x]=1;result={width,height,data:mask};}this.onmessage?.({data:{id:data.id,result}});},data.type==='start'?300:150); }
      terminate(){this.stopped=true;}
    }
    (window as any).Worker=TestWorker;
  });
  await page.goto('/'); await page.getByRole('button',{name:'Remove background',exact:true}).click();
  await expect(page.getByRole('button',{name:'Download PNG'})).toBeDisabled();
  await page.getByRole('button',{name:'Cancel',exact:true}).click(); await expect(page.locator('.pick-canvas')).toHaveCount(0);
  await page.getByRole('button',{name:'Remove background',exact:true}).click();await expect(page.locator('.pick-status')).toHaveText('Click the subject in the preview');
  await page.locator('.pick-canvas').focus();await page.locator('.pick-canvas').press('Enter');await expect(page.getByRole('button',{name:'Keep subject'})).toBeEnabled();
  await page.getByRole('button',{name:'Keep subject'}).click(); await expect(page.getByRole('button',{name:/Show full image/})).toBeVisible();
  await page.getByRole('button',{name:'Change selection'}).click();await page.getByRole('button',{name:'Undo click'}).click();await expect(page.getByRole('button',{name:'Keep subject'})).toBeDisabled();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'Try sample'}).click();await expect(page.getByRole('button',{name:'Remove background',exact:true})).toBeVisible();
});
test('model startup failure leaves conversion and export usable', async ({page}) => {
  await page.route(/subject\.worker(?:-.*\.js|\.ts)/,route=>route.abort());
  await page.goto('/');await page.getByRole('button',{name:'Remove background',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('Couldn’t load the subject tool');
  await expect(page.locator('.pick-canvas')).toHaveCount(0);await expect(page.getByRole('button',{name:'Download PNG'})).toBeEnabled();
  await page.getByRole('button',{name:'Dismiss error'}).click();await page.getByRole('button',{name:'Style',exact:true}).click();await page.getByRole('button',{name:'Binary 01'}).click();await expect(page.getByRole('button',{name:'Binary 01'})).toHaveAttribute('aria-pressed','true');
});
test('custom text, all motion presets, and true transparent PNG export', async ({page}) => {
  await page.goto('/');await page.getByRole('button',{name:'Style',exact:true}).click();await page.getByRole('button',{name:'Custom',exact:true}).click();await page.getByLabel('Custom characters').fill('HELLO');
  await page.getByRole('button',{name:'TXT',exact:true}).click();let event=page.waitForEvent('download');await page.getByRole('button',{name:'Download TXT'}).click();const text=await fs.readFile((await (await event).path())!,'utf8');expect(text).toMatch(/^[ HELO\n]+$/);expect(text.trim().length).toBeGreaterThan(100);
  await page.getByRole('button',{name:'Motion',exact:true}).click();
  for(const name of ['scatter','attract','ripple','wake']){
    await page.getByRole('button',{name,exact:true}).click();await expect(page.getByRole('button',{name,exact:true})).toHaveAttribute('aria-pressed','true');
    const c=page.locator('.canvas-fit>canvas').first();await page.mouse.move(0,0);const b=(await c.boundingBox())!;const before=await c.evaluate((c:HTMLCanvasElement)=>c.toDataURL());await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.waitForTimeout(200);expect(await c.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(before);
  }
  await page.getByRole('button',{name:'HTML',exact:true}).click();event=page.waitForEvent('download');await page.getByRole('button',{name:'Download HTML'}).click();const html=await fs.readFile((await (await event).path())!,'utf8');expect(html).toContain('motion:"wake"');const exported=await page.context().newPage();const errors:string[]=[];exported.on('pageerror',e=>errors.push(e.message));await exported.route('**/*',r=>r.abort());await exported.setContent(html);await exported.waitForTimeout(150);expect(errors).toEqual([]);await exported.close();
  await page.getByRole('button',{name:'PNG',exact:true}).click();
  for(const transparent of [true,false]) {
    await page.getByLabel('Transparent background',{exact:true}).setChecked(transparent);event=page.waitForEvent('download');await page.getByRole('button',{name:'Download PNG'}).click();const bytes=await fs.readFile((await (await event).path())!);
    const result=await page.evaluate(async data=>{const image=new Image();image.src=data;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);const pixels=ctx.getImageData(0,0,c.width,c.height).data;let empty=0,ink=0;for(let i=3;i<pixels.length;i+=4){if(pixels[i]===0)empty++;if(pixels[i]>0)ink++;}return {empty,ink};},`data:image/png;base64,${bytes.toString('base64')}`);
    expect(result.ink).toBeGreaterThan(0);if(transparent)expect(result.empty).toBeGreaterThan(0);else expect(result.empty).toBe(0);
  }
  await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Style',exact:true}).click();expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBe(0);expect(await page.locator('.settings-content').evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1);
});
test('image underlay matches preview and exports, with optional characters-only PNG', async ({page}) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles({name:'overlay.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#1256ab"/><rect x="100" y="80" width="200" height="140" fill="#ffa000"/></svg>')});
  await expect(page.locator('.filename')).toHaveText('overlay.svg');
  const canvas=page.locator('.canvas-fit>canvas').first();
  const corner=()=>canvas.evaluate((c:HTMLCanvasElement)=>[...c.getContext('2d')!.getImageData(0,0,1,1).data]);
  const plain=await corner();await page.getByRole('button',{name:'Over image',exact:true}).click();await expect.poll(corner).toEqual([18,86,171,255]);
  await page.getByLabel('Image visibility',{exact:true}).fill('0');await expect.poll(corner).toEqual(plain);await page.getByLabel('Image visibility',{exact:true}).fill('100');
  const sharp=await canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL());await page.getByLabel('Soften image',{exact:true}).check();await expect.poll(()=>canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(sharp);await page.getByLabel('Soften image',{exact:true}).uncheck();
  for(const transparent of [false,true]) {
    await page.getByLabel('Transparent background',{exact:true}).setChecked(transparent);const event=page.waitForEvent('download');await page.getByRole('button',{name:'Download PNG'}).click();const bytes=await fs.readFile((await (await event).path())!);
    const pixel=await page.evaluate(async data=>{const image=new Image();image.src=data;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d')!;ctx.drawImage(image,0,0);return [...ctx.getImageData(0,0,1,1).data];},`data:image/png;base64,${bytes.toString('base64')}`);
    if(transparent)expect(pixel[3]).toBe(0);else expect(pixel).toEqual([18,86,171,255]);
  }
  await page.getByRole('button',{name:'HTML',exact:true}).click();const event=page.waitForEvent('download');await page.getByRole('button',{name:'Download HTML'}).click();const html=await fs.readFile((await (await event).path())!,'utf8');expect(html).toContain('data:image/png;base64,');const exported=await page.context().newPage();await exported.route('**/*',r=>r.abort());await exported.setContent(html);await expect.poll(()=>exported.locator('canvas').evaluate((c:HTMLCanvasElement)=>[...c.getContext('2d')!.getImageData(0,0,1,1).data])).toEqual([18,86,171,255]);await exported.close();
  await page.getByRole('button',{name:'PNG',exact:true}).click();
  for(const [width,height] of [[1366,768],[390,844]]) {await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBe(0);expect(await page.locator('.settings-content').evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1);}
  await page.setViewportSize({width:1440,height:1100});
  await page.getByRole('button',{name:'ASCII only',exact:true}).click();await expect.poll(corner).toEqual(plain);
});

test('wake fits mobile, reacts to press and touch drag, and respects reduced motion', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});await page.goto('/');
  await page.getByRole('button',{name:'Motion',exact:true}).click();
  await page.getByRole('button',{name:'wake',exact:true}).click();
  await expect(page.getByRole('button',{name:'Enable motion for this preview'})).toBeVisible();
  await page.getByRole('button',{name:'Enable motion for this preview'}).click();
  await expect(page.getByLabel('Trail length',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight)).toBe(0);
  expect(await page.locator('.settings-content').evaluate(e=>e.scrollHeight-e.clientHeight)).toBeLessThanOrEqual(1);
  const canvas=page.locator('.canvas-fit>canvas').first();const box=(await canvas.boundingBox())!;
  const before=await canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL());
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await canvas.dispatchEvent('pointermove',{pointerId:1,pointerType:'touch',buttons:1,clientX:box.x+box.width*0.6,clientY:box.y+box.height/2});
  await page.waitForTimeout(100);
  expect(await canvas.evaluate((c:HTMLCanvasElement)=>c.toDataURL())).not.toBe(before);
  await canvas.dispatchEvent('pointerup',{pointerId:1,pointerType:'touch'});
});
