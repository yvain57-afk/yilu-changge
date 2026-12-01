// Source-pixel geometry stays unchanged; runtime TextureProfile compensates UVs.
export function texturePolicy(key, width, height, requested='adaptive') {
  const protectedArt=!!key&&/night_|ui_|digits|finger|font|glyph|shadow/.test(key);
  const legacy=!!key&&!protectedArt;
  const scale=protectedArt||!key?1:requested==='adaptive'?(Math.max(width,height)>=768?.78:1):Number(requested);
  if(!Number.isFinite(scale)||scale<=0||scale>1)throw Error('Invalid texture scale');
  return {scale,quality:protectedArt?92:legacy?78:92,alphaQuality:100,protectedArt,
    width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
