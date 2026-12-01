import test from 'node:test';
import assert from 'node:assert/strict';
// Build-time JS policy is deliberately shared with the package probe.
// @ts-ignore
import {texturePolicy} from '../tools/player-feedback-20261029/texture-policy.mjs';
import {textureSourceSize} from '../assets/scripts/formal/TextureProfile';
test('night animation, HUD text, digit and hand masks preserve exact dimensions',()=>{
 for(const key of ['night_hero_v7','night_mount_chitu','night_ally_zhao','ui_panels','gate_digits','r27_fingers']){
  const p=texturePolicy(key,1536,1280);assert.equal(p.scale,1);assert.equal(p.width,1536);assert.equal(p.height,1280);assert.equal(p.alphaQuality,100);
 }
});
test('legacy sheet resizing keeps source-pixel UVs and authored body-height geometry',()=>{
 const p=texturePolicy('ios_added',2048,1937);assert.equal(p.width,1597);assert.equal(p.height,1511);
 (globalThis as any).__YILU_TEXTURE_PROFILE__={sizes:{ios_added:[2048,1937]}};
 const size=textureSourceSize('ios_added')!;assert.deepEqual(size,[2048,1937]);
 const rect=[120,80,260,350],u=rect[0]/size[0],v=rect[1]/size[1];assert.equal(rect[0]*(p.width/size[0])/p.width,u);assert.equal(rect[1]*(p.height/size[1])/p.height,v);
 delete (globalThis as any).__YILU_TEXTURE_PROFILE__;
});
test('small authored sprites are not downsampled and invalid scales fail',()=>{
 assert.equal(texturePolicy('legacy_icon',512,512).scale,1);assert.throws(()=>texturePolicy('legacy',2048,1024,'0'));assert.throws(()=>texturePolicy('legacy',2048,1024,'NaN'));
});
