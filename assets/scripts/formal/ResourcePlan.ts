import {MANIFEST} from './manifest';
import {isTextureEnabled} from './TextureProfile';

export type ResourceScope='home'|'menu'|'battle'|'night'|'all';
const HOME=['gate_digits','ui_full_components','gen_weapon_icons','c20_icons'];
// Menu portraits, ready-pose equipment and the live campaign-map position marker.
const MENU=HOME.concat(['gen_hero_run','c20_characters_a','c20_characters_b','c20_hero_weapons','c20_sites','formal_mounted','formal_props','gen_enemy_lubu','gen_hero_spear','gen_treasure_icons','ios_added','ios_details','ios_enemies','ios_fronts','pr2_portraits','r27_character_gaits','r27_crossbows','r27_oldmounts','r3_hero-guandao','r3_hero-recover','r3_mount-chitu','r3_mount-dilu','r3_mounted-finger-caps','r3_rider-crossbow','regression_held_parts','regression_mount_sockets']);
const NIGHT=HOME.concat(['gate_digits','battle20260925_gate-parts','battle20260925_grass','battlefix2_actions','battlefix2_blade','battlefix2_environment','battlefix2_shadow','battlefix2_wall-middle','battlefix2_waves','battlefix2_zhao','bf_enemies','bf_special_casualties','c20_characters_a','c20_characters_b','c20_enemies','formal_props','gen_enemy_lubu','gen_gate_parts2','gen_treasure_icons','gen_troops','ios_added','ios_owners','pr2_portraits','r27_crossbows','r3_boss-recover','regression_held_parts']);
/** Gameplay uses authored atlases; moving between modes changes residency only. */
export function scopeSheets(scope:ResourceScope):string[]{
 const all=Object.keys(MANIFEST.sheets);
 const keys=scope==='home'?HOME:scope==='menu'?MENU:scope==='night'?NIGHT.concat(all.filter(k=>k.startsWith('night_'))):all.filter(k=>!/^c20_map_[0-4]$/.test(k)&&(scope==='all'||!k.startsWith('night_')));
 return Array.from(new Set(keys)).filter(k=>!!MANIFEST.sheets[k]&&isTextureEnabled(k));
}
