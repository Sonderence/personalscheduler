import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { THEMES } from '../shared/validation.js';
const luminance=hex=>{
  const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
};
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);};
test('all nine themes meet AA text contrast and 3:1 control boundaries',async()=>{
  const css=await readFile(new URL('../src/account.css',import.meta.url),'utf8');
  const themes=[...css.matchAll(/:root\[data-theme="(\w+)"\]\s*\{([^}]+)\}/g)];
  assert.deepEqual(themes.map(t=>t[1]).sort(),[...THEMES].sort());
  for(const [,name,body] of themes){const vars=Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[\da-f]{6})/g)].map(m=>[m[1],m[2]]));
    for(const fg of ['text','muted','accent'])for(const bg of ['bg','panel','card','raised','event-bg'])assert.ok(contrast(vars[fg],vars[bg])>=4.5,`${name} ${fg}/${bg}`);
    if(vars.secondary)for(const bg of ['bg','panel','card','raised','event-bg'])assert.ok(contrast(vars.secondary,vars[bg])>=4.5,`${name} secondary/${bg}`);
    assert.ok(contrast(vars['on-accent'],vars.accent)>=4.5,`${name} button text`);
    for(const bg of ['bg','panel','card','raised'])assert.ok(contrast(vars.border,vars[bg])>=3,`${name} border/${bg}`);
    for(const bg of ['bg','panel'])assert.ok(contrast('#ffb5b5',vars[bg])>=3,`${name} destructive button boundary`);
  }
  assert.ok(contrast('#ffffff','#b42332')>=4.5,'destructive button text');
  assert.ok(contrast('#ffffff','#941c28')>=4.5,'destructive button hover text');
});
