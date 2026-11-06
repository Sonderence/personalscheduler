import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const file=path=>readFile(new URL(`../${path}`,import.meta.url));
const paths=text=>[...text.matchAll(/<path\s+d="([^"]+)"/g)].map(m=>m[1]);

test('shared logo and favicon preserve all five approved paths without added rotation',async()=>{
  const master=(await file('public/brand/symbol.svg')).toString();
  const component=(await file('src/SpiketailLogo.jsx')).toString();
  const favicon=(await file('public/favicon.svg')).toString();
  assert.equal(paths(master).length,5);
  assert.deepEqual(paths(component),paths(master));
  assert.deepEqual(paths(favicon),paths(master));
  for(const source of [master,component]){
    assert.match(source,/viewBox="0 0 256 256"/);
    assert.doesNotMatch(source,/transform=|rotate\(|scale\(/);
  }
  assert.match(favicon,/viewBox="0 0 256 256"/);
  assert.deepEqual([...favicon.matchAll(/transform="([^"]+)"/g)].map(match=>match[1]),['translate(32 32) scale(0.75)']);
  assert.match(component,/var\(--accent/);
});
test('manifest and browser metadata point to correctly sized supplied icons',async()=>{
  const html=(await file('index.html')).toString();
  const manifest=JSON.parse(await file('public/site.webmanifest'));
  assert.equal(manifest.name,'Spiketail');assert.equal(manifest.start_url,'/');assert.equal(manifest.scope,'/');
  for(const icon of manifest.icons){
    const image=await file(`public${icon.src}`);
    assert.equal(image.toString('ascii',1,4),'PNG');
    assert.equal(`${image.readUInt32BE(16)}x${image.readUInt32BE(20)}`,icon.sizes);
    assert.equal(icon.purpose,'any maskable');
  }
  const apple=await file('public/apple-touch-icon.png');assert.equal(apple.readUInt32BE(16),180);assert.equal(apple.readUInt32BE(20),180);
  const ico=await file('public/favicon.ico');assert.equal(ico.readUInt16LE(2),1);
  assert.deepEqual(Array.from({length:ico.readUInt16LE(4)},(_,i)=>ico[6+i*16]),[16,32,48]);
  for(const asset of ['/favicon.svg','/favicon.ico','/apple-touch-icon.png','/site.webmanifest'])assert.ok(html.includes(`href="${asset}"`));
  assert.match(html,/<title>Spiketail<\/title>/);
});
