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
