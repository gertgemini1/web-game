export type SoundStyle = 'light' | 'heavy' | 'shotgun' | 'cannon' | 'laser' | 'plasma' | 'beam';
export type Shape = 'bullet' | 'tracer' | 'slug' | 'sabot' | 'lance' | 'mortar' | 'plasma' | 'orb' | 'grenade' | 'rocket' | 'missile';
/** How a round travels: straight, lobbed in an arc, a high mortar lob, an accelerating rocket, a homing missile or a weaving energy wave. */
export type Path = 'straight' | 'arc' | 'lob' | 'rocket' | 'homing' | 'wave';

export interface Weapon {
  name: string; family: string; gen: number; fireRate: number; damage: number; shots: number; spread: number;
  color: number; css: string; speed: number; size: number; shape: Shape; sound: SoundStyle; shell: boolean;
  path: Path; splash: number; mount: 'hand' | 'shoulder'; pierce: boolean;
}

interface Family { name: string; hue: number; sat: number; fireRate: number; shots: number; spread: number; speed: number; size: number; shape: Shape; sound: SoundStyle; shell: boolean; path: Path; splash: number; mount: 'hand' | 'shoulder'; pierce?: boolean; mul: number }
const F = (f: Family) => f;
const FAMILIES: Family[] = [
  F({ name: 'Sidearm', hue: 45, sat: 90, fireRate: 0.32, shots: 1, spread: 0.02, speed: 56, size: 1, shape: 'bullet', sound: 'light', shell: true, path: 'straight', splash: 0, mount: 'hand', mul: 1 }),
  F({ name: 'SMG', hue: 40, sat: 95, fireRate: 0.12, shots: 1, spread: 0.1, speed: 60, size: 0.95, shape: 'tracer', sound: 'light', shell: true, path: 'straight', splash: 0, mount: 'hand', mul: 0.95 }),
  F({ name: 'Assault Rifle', hue: 30, sat: 95, fireRate: 0.17, shots: 1, spread: 0.07, speed: 66, size: 1.1, shape: 'bullet', sound: 'heavy', shell: true, path: 'straight', splash: 0, mount: 'hand', mul: 1.05 }),
  F({ name: 'Shotgun', hue: 52, sat: 95, fireRate: 0.38, shots: 3, spread: 0.32, speed: 56, size: 1.1, shape: 'slug', sound: 'shotgun', shell: true, path: 'straight', splash: 0, mount: 'hand', mul: 1.1 }),
  F({ name: 'Marksman Rifle', hue: 0, sat: 85, fireRate: 0.42, shots: 1, spread: 0.02, speed: 92, size: 1.4, shape: 'sabot', sound: 'cannon', shell: true, path: 'straight', splash: 0, mount: 'hand', pierce: true, mul: 1.15 }),
  F({ name: 'Minigun', hue: 22, sat: 95, fireRate: 0.08, shots: 1, spread: 0.16, speed: 70, size: 1.1, shape: 'tracer', sound: 'heavy', shell: true, path: 'straight', splash: 0, mount: 'hand', mul: 1 }),
  F({ name: 'Grenade Launcher', hue: 90, sat: 70, fireRate: 0.55, shots: 1, spread: 0.1, speed: 26, size: 1.6, shape: 'grenade', sound: 'cannon', shell: false, path: 'arc', splash: 2.2, mount: 'hand', mul: 0.9 }),
  F({ name: 'Shoulder Rockets', hue: 15, sat: 100, fireRate: 0.6, shots: 2, spread: 0.12, speed: 48, size: 1.5, shape: 'rocket', sound: 'cannon', shell: false, path: 'rocket', splash: 2.0, mount: 'shoulder', mul: 0.95 }),
  F({ name: 'Seeker Pod', hue: 190, sat: 90, fireRate: 0.5, shots: 2, spread: 0.5, speed: 34, size: 1.3, shape: 'missile', sound: 'laser', shell: false, path: 'homing', splash: 1.4, mount: 'shoulder', mul: 0.9 }),
  F({ name: 'Plasma Caster', hue: 175, sat: 85, fireRate: 0.18, shots: 1, spread: 0.08, speed: 74, size: 1.4, shape: 'plasma', sound: 'plasma', shell: false, path: 'straight', splash: 0.8, mount: 'hand', mul: 1.05 }),
  F({ name: 'Tesla Arc', hue: 215, sat: 90, fireRate: 0.15, shots: 2, spread: 0.22, speed: 58, size: 1.3, shape: 'lance', sound: 'laser', shell: false, path: 'wave', splash: 0, mount: 'hand', mul: 1.1 }),
  F({ name: 'Railgun', hue: 275, sat: 80, fireRate: 0.55, shots: 1, spread: 0.01, speed: 120, size: 1.8, shape: 'sabot', sound: 'beam', shell: false, path: 'straight', splash: 0, mount: 'hand', pierce: true, mul: 1.25 }),
  F({ name: 'Siege Mortar', hue: 70, sat: 60, fireRate: 0.9, shots: 1, spread: 0.12, speed: 20, size: 1.9, shape: 'mortar', sound: 'cannon', shell: false, path: 'lob', splash: 3.2, mount: 'shoulder', mul: 0.95 }),
  F({ name: 'Singularity Projector', hue: 310, sat: 85, fireRate: 0.4, shots: 1, spread: 0.05, speed: 30, size: 1.8, shape: 'orb', sound: 'beam', shell: false, path: 'homing', splash: 2.4, mount: 'hand', pierce: true, mul: 1 }),
];
const GENS = ['Rusted', 'Field', 'Tactical', 'Veteran', 'Elite', 'Prototype', 'Masterwork', 'Mythic', 'Omega'];
export const WEAPON_COUNT = 120;

function hsl(h: number, s: number, l: number) {
  s /= 100; l /= 100; const k = (n: number) => (n + h / 30) % 12; const a = s * Math.min(l, 1 - l);
  const f = (n: number) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** 120 weapons: 14 families × 9 generations, each step up worth about 3% more firepower. */
export const WEAPONS: Weapon[] = Array.from({ length: WEAPON_COUNT }, (_, i) => {
  const fam = FAMILIES[i % FAMILIES.length]; const gen = Math.floor(i / FAMILIES.length);
  const dps = 3.2 * Math.pow(1.03, i);
  const shots = fam.shots + (gen >= 5 && fam.shots > 1 ? 1 : 0);
  const damage = (dps * fam.fireRate * fam.mul) / shots / (fam.splash > 0 ? 1.4 : 1);
  const css = hsl((fam.hue + gen * 9) % 360, fam.sat, 58 + gen * 2);
  return {
    name: `${GENS[gen]} ${fam.name}`, family: fam.name, gen, fireRate: fam.fireRate * (1 - gen * 0.025), damage, shots, spread: fam.spread,
    color: parseInt(css.slice(1), 16), css, speed: fam.speed * (1 + gen * 0.03), size: fam.size * (1 + gen * 0.05),
    shape: fam.shape, sound: fam.sound, shell: fam.shell, path: fam.path, splash: fam.splash * (1 + gen * 0.06), mount: fam.mount, pierce: !!fam.pierce,
  };
});

/** human = rigged soldier model, monster = grey-skinned beast, demon = horned, glowing infernal. */
export type EnemyKind = 'human' | 'monster' | 'demon';
/** Gear bolted onto the rig so each enemy has its own silhouette. */
export type Gear = 'spikes' | 'crystals' | 'plates' | 'crest' | 'halo' | 'crown' | 'tusks' | 'hood' | 'antlers' | 'flames';
export interface Archetype {
  name: string; scale: number; hp: number; speed: number; kind: EnemyKind; skin: string; glow: string; horns: number; elite: boolean;
  /** 0–1: how readily it sidesteps incoming fire */ agility: number; ranged: boolean; gear: Gear[]; bulk: [number, number, number];
}
interface Base { name: string; kind: EnemyKind; scale: number; hp: number; speed: number; horns: number; agility: number; ranged: boolean; bulk: [number, number, number]; gear: Gear[] }
const BASES: Base[] = [
  { name: 'Ghoul', kind: 'monster', scale: 0.85, hp: 1, speed: 3.5, horns: 0, agility: 0.35, ranged: false, bulk: [0.9, 1.05, 0.9], gear: [] },
  { name: 'Raider', kind: 'human', scale: 0.95, hp: 1.4, speed: 2.9, horns: 0, agility: 0.3, ranged: false, bulk: [1, 1, 1], gear: ['hood'] },
  { name: 'Imp', kind: 'demon', scale: 0.78, hp: 2, speed: 3.8, horns: 1, agility: 0.6, ranged: true, bulk: [0.95, 0.9, 0.95], gear: [] },
  { name: 'Marksman', kind: 'human', scale: 1, hp: 2.2, speed: 2.5, horns: 0, agility: 0.4, ranged: true, bulk: [0.95, 1.05, 0.95], gear: [] },
  { name: 'Spitter', kind: 'monster', scale: 1, hp: 3, speed: 2.6, horns: 0, agility: 0.3, ranged: true, bulk: [1.15, 0.95, 1.15], gear: ['spikes'] },
  { name: 'Stalker', kind: 'monster', scale: 1.05, hp: 3.8, speed: 3.4, horns: 2, agility: 0.75, ranged: false, bulk: [0.85, 1.1, 0.85], gear: [] },
  { name: 'Assassin', kind: 'human', scale: 1.05, hp: 4, speed: 3.7, horns: 0, agility: 0.85, ranged: false, bulk: [0.9, 1.05, 0.9], gear: ['hood'] },
  { name: 'Trooper', kind: 'human', scale: 1.15, hp: 4.6, speed: 2.2, horns: 0, agility: 0.25, ranged: true, bulk: [1.15, 1, 1.15], gear: ['plates'] },
  { name: 'Brute', kind: 'monster', scale: 1.35, hp: 7, speed: 2.1, horns: 1, agility: 0.15, ranged: false, bulk: [1.3, 0.95, 1.25], gear: ['tusks'] },
  { name: 'Knight', kind: 'human', scale: 1.25, hp: 8, speed: 2.2, horns: 0, agility: 0.2, ranged: false, bulk: [1.15, 1.05, 1.1], gear: ['plates', 'crest'] },
  { name: 'Hellknight', kind: 'demon', scale: 1.4, hp: 10, speed: 2.3, horns: 3, agility: 0.35, ranged: true, bulk: [1.15, 1.05, 1.1], gear: ['plates'] },
  { name: 'Golem', kind: 'monster', scale: 1.55, hp: 14, speed: 1.6, horns: 0, agility: 0.05, ranged: false, bulk: [1.4, 0.95, 1.35], gear: ['crystals'] },
  { name: 'Reaver', kind: 'demon', scale: 1.6, hp: 19, speed: 2.4, horns: 2, agility: 0.55, ranged: false, bulk: [1.05, 1.1, 1.05], gear: ['spikes'] },
  { name: 'Colossus', kind: 'monster', scale: 2.0, hp: 30, speed: 1.4, horns: 1, agility: 0.05, ranged: true, bulk: [1.35, 1, 1.3], gear: ['plates', 'spikes'] },
  { name: 'Titan', kind: 'demon', scale: 2.3, hp: 44, speed: 1.35, horns: 3, agility: 0.2, ranged: true, bulk: [1.25, 1.05, 1.2], gear: ['flames'] },
];
const VARIANTS: { prefix: string; skin: string; glow: string; hp: number; speed: number; gear: Gear[]; horns?: number }[] = [
  { prefix: 'Ashen', skin: '#5b5550', glow: '#fdba74', hp: 1, speed: 1, gear: ['hood'] },
  { prefix: 'Bog', skin: '#4d5d2a', glow: '#bef264', hp: 1.05, speed: 0.95, gear: ['antlers'] },
  { prefix: 'Bone', skin: '#d6d3c4', glow: '#ef4444', hp: 1.1, speed: 1.05, gear: ['spikes'], horns: 2 },
  { prefix: 'Frost', skin: '#9cc6dd', glow: '#38bdf8', hp: 1.15, speed: 1, gear: ['crystals'] },
  { prefix: 'Venom', skin: '#3f5f1a', glow: '#a3e635', hp: 1.2, speed: 1.1, gear: ['spikes', 'tusks'] },
  { prefix: 'Iron', skin: '#2b3440', glow: '#f97316', hp: 1.35, speed: 0.9, gear: ['plates', 'crest'] },
  { prefix: 'Storm', skin: '#0f1b2e', glow: '#22d3ee', hp: 1.4, speed: 1.15, gear: ['crest', 'halo'] },
  { prefix: 'Blood', skin: '#7f1d1d', glow: '#f43f5e', hp: 1.5, speed: 1.15, gear: ['tusks', 'flames'], horns: 1 },
  { prefix: 'Gilded', skin: '#8a6d12', glow: '#fde047', hp: 1.65, speed: 1, gear: ['crown', 'plates'] },
  { prefix: 'Void', skin: '#1a0b2e', glow: '#c084fc', hp: 1.85, speed: 1.1, gear: ['halo', 'flames'], horns: 3 },
];
/** 150 foes (15 bodies × 10 bloodlines), weakest first. */
export const ENEMIES: Archetype[] = BASES.flatMap(b => VARIANTS.map(v => ({
  name: `${v.prefix} ${b.name}`, kind: b.kind, scale: b.scale * (0.96 + v.hp * 0.04), hp: b.hp * v.hp, speed: b.speed * v.speed,
  skin: v.skin, glow: v.glow, horns: Math.max(b.horns, v.horns ?? 0), elite: b.hp * v.hp >= 6, agility: Math.min(0.95, b.agility * (0.9 + v.speed * 0.15)),
  ranged: b.ranged, gear: [...new Set([...b.gear, ...v.gear])], bulk: b.bulk,
}))).sort((x, y) => x.hp - y.hp);
export const BOSS: Archetype = { name: 'Archdemon Malgoroth', scale: 3.4, hp: 85, speed: 1, kind: 'demon', skin: '#2a0503', glow: '#ff3b0a', horns: 3, elite: true, agility: 0.3, ranged: true, gear: ['crown', 'flames', 'spikes'], bulk: [1.2, 1, 1.15] };

/** 20 playable characters, worn by your squad's riflemen and by you in the duel arena. */
export type Headgear = 'none' | 'helmet' | 'beret' | 'hood' | 'visor' | 'mohawk';
export interface Hero { name: string; title: string; tint: string; accent: string; head: Headgear; pack: boolean; pads: boolean; model: 'soldier' | 'xbot' }
const h = (name: string, title: string, tint: string, accent: string, head: Headgear, pack: boolean, pads: boolean, model: 'soldier' | 'xbot' = 'soldier'): Hero => ({ name, title, tint, accent, head, pack, pads, model });
export const HEROES: Hero[] = [
  h('Kade', 'Rifleman', '#ffffff', '#fbbf24', 'none', false, false),
  h('Mara', 'Ranger', '#6b8a3a', '#a3e635', 'beret', true, false),
  h('Brock', 'Breacher', '#475569', '#f97316', 'helmet', true, true),
  h('Ines', 'Scout', '#a07848', '#fde68a', 'hood', false, false),
  h('Dax', 'Grenadier', '#4b5320', '#84cc16', 'helmet', true, false),
  h('Sable', 'Night Ops', '#1f2430', '#22d3ee', 'visor', false, true),
  h('Rook', 'Sapper', '#7c4a2a', '#fb923c', 'helmet', true, true),
  h('Vega', 'Pilot', '#1e3a8a', '#38bdf8', 'visor', false, false),
  h('Juno', 'Medic', '#e5e7eb', '#f43f5e', 'beret', true, false),
  h('Talon', 'Sniper', '#3f5a2b', '#fde047', 'hood', false, false),
  h('Ash', 'Survivor', '#57534e', '#fdba74', 'mohawk', true, false),
  h('Nova', 'Vanguard', '#8a6d12', '#fef08a', 'helmet', false, true),
  h('Grim', 'Reaper', '#111114', '#ef4444', 'hood', false, true),
  h('Frost', 'Arctic Ops', '#cfe3f0', '#7dd3fc', 'helmet', true, false),
  h('Ember', 'Pyro', '#7c2d12', '#ff7a1a', 'visor', true, true),
  h('Echo', 'Recon', '#334155', '#c084fc', 'beret', false, false),
  h('Titan-7', 'Exo Trooper', '#2b2e33', '#f97316', 'none', false, true, 'xbot'),
  h('Unit-K', 'Combat Android', '#9ca3af', '#22d3ee', 'none', false, false, 'xbot'),
  h('Wraith', 'Spectre', '#1a0b2e', '#e879f9', 'none', true, false, 'xbot'),
  h('Aurum', 'Golden Guard', '#b8860b', '#fde047', 'none', false, true, 'xbot'),
];

export type Difficulty = 'recruit' | 'soldier' | 'veteran' | 'nightmare';
export interface DifficultyDef { id: Difficulty; label: string; hint: string; hp: number; count: number; speed: number; fire: number; dodge: number; track: number; skill: number }
export const DIFFICULTIES: DifficultyDef[] = [
  { id: 'recruit', label: 'Recruit', hint: 'Learning the ropes', hp: 0.85, count: 0.9, speed: 0.9, fire: 0.6, dodge: 0.4, track: 0.8, skill: 0.85 },
  { id: 'soldier', label: 'Soldier', hint: 'A real fight', hp: 1.25, count: 1.1, speed: 1.05, fire: 1, dodge: 0.75, track: 1.05, skill: 1 },
  { id: 'veteran', label: 'Veteran', hint: 'Enemies dodge, flank and return fire', hp: 1.6, count: 1.3, speed: 1.15, fire: 1.4, dodge: 1, track: 1.25, skill: 1.25 },
  { id: 'nightmare', label: 'Nightmare', hint: 'Relentless, smart and numerous', hp: 2.2, count: 1.55, speed: 1.25, fire: 2, dodge: 1.35, track: 1.5, skill: 1.6 },
];

export interface Biome {
  name: string; tagline: string; hdr: string; road: string; side: string;
  fog: number; fogDensity: number; sun: number; sunIntensity: number; sunDir: [number, number, number]; exposure: number;
  groundTint: number; roadTint: number; foliage: number; lamp: number; envIntensity: number;
  weather: 'none' | 'embers' | 'snow' | 'fireflies' | 'ash' | 'rain';
  clouds: { color: number; cover: number; speed: number; opacity: number };
  /** grass blade colour, or null for no grass (snow, lava) */
  grass: number | null; grade: { contrast: number; saturation: number; tint: [number, number, number] };
}
const B = (b: Biome) => b;
export const BIOMES: Biome[] = [
  B({ name: 'Golden Valley', tagline: 'Where the march begins', hdr: 'kloofendal_48d_partly_cloudy_puresky', road: 'brown_mud_leaves_01', side: 'forest_ground_04', fog: 0xc9d6de, fogDensity: 0.009, sun: 0xfff1d6, sunIntensity: 3.4, sunDir: [14, 26, 10], exposure: 0.95, groundTint: 0xffffff, roadTint: 0xffffff, foliage: 0x2f4a24, lamp: 0xffb347, envIntensity: 1, weather: 'none', clouds: { color: 0xffffff, cover: 0.45, speed: 0.6, opacity: 0.7 }, grass: 0x6b8a3a, grade: { contrast: 1.06, saturation: 1.08, tint: [1.02, 1.0, 0.96] } }),
  B({ name: 'Crimson Canyon', tagline: 'Dust, blood and dusk', hdr: 'qwantani_dusk_2_puresky', road: 'red_dirt_mud_01', side: 'red_sand', fog: 0xc98a6a, fogDensity: 0.012, sun: 0xffa060, sunIntensity: 3.6, sunDir: [-20, 10, -30], exposure: 0.9, groundTint: 0xffffff, roadTint: 0xffffff, foliage: 0x4a2a14, lamp: 0xff7a1a, envIntensity: 1, weather: 'embers', clouds: { color: 0xffb08a, cover: 0.4, speed: 0.8, opacity: 0.65 }, grass: 0x8a6a3a, grade: { contrast: 1.1, saturation: 1.12, tint: [1.06, 0.98, 0.9] } }),
  B({ name: 'Frost Fjord', tagline: 'The cold does not forgive', hdr: 'snow_field_2_puresky', road: 'snow_02', side: 'snow_03', fog: 0xdbe7f0, fogDensity: 0.016, sun: 0xeaf4ff, sunIntensity: 2.8, sunDir: [10, 20, -10], exposure: 0.85, groundTint: 0xffffff, roadTint: 0xd8e2ea, foliage: 0x22352f, lamp: 0x7dd3fc, envIntensity: 1.1, weather: 'snow', clouds: { color: 0xeef4fa, cover: 0.65, speed: 0.4, opacity: 0.8 }, grass: null, grade: { contrast: 1.04, saturation: 0.9, tint: [0.95, 1.0, 1.06] } }),
  B({ name: 'Infernal Wastes', tagline: 'The sky itself is burning', hdr: 'the_sky_is_on_fire', road: 'burned_ground_01', side: 'rock_ground', fog: 0x4a1a10, fogDensity: 0.018, sun: 0xff6a2a, sunIntensity: 3.2, sunDir: [-10, 14, -30], exposure: 1.0, groundTint: 0x9a7a70, roadTint: 0xffffff, foliage: 0x1a0a06, lamp: 0xff3b0a, envIntensity: 0.9, weather: 'ash', clouds: { color: 0xff6a3a, cover: 0.55, speed: 1.2, opacity: 0.6 }, grass: null, grade: { contrast: 1.14, saturation: 1.15, tint: [1.1, 0.95, 0.85] } }),
  B({ name: 'Emerald Highlands', tagline: 'Golden light on green hills', hdr: 'rosendal_park_sunset_puresky', road: 'rocky_trail', side: 'leafy_grass', fog: 0xd9c4a0, fogDensity: 0.01, sun: 0xffc880, sunIntensity: 3.4, sunDir: [-16, 12, -24], exposure: 0.9, groundTint: 0xffffff, roadTint: 0xffffff, foliage: 0x24452a, lamp: 0xffc46b, envIntensity: 1, weather: 'fireflies', clouds: { color: 0xffd8b0, cover: 0.35, speed: 0.5, opacity: 0.6 }, grass: 0x5d8a2c, grade: { contrast: 1.06, saturation: 1.12, tint: [1.04, 1.0, 0.94] } }),
  B({ name: 'Twilight Marsh', tagline: 'Something moves in the mire', hdr: 'qwantani_moonrise_puresky', road: 'muddy_tracks', side: 'mud_forest', fog: 0x5a6a78, fogDensity: 0.022, sun: 0xb8c8ff, sunIntensity: 2.0, sunDir: [12, 16, -26], exposure: 1.15, groundTint: 0xd0d8d0, roadTint: 0xffffff, foliage: 0x1c2a22, lamp: 0x9be7ff, envIntensity: 0.9, weather: 'fireflies', clouds: { color: 0x8a98b8, cover: 0.55, speed: 0.5, opacity: 0.6 }, grass: 0x3a4a2a, grade: { contrast: 1.08, saturation: 0.95, tint: [0.92, 0.98, 1.08] } }),
  B({ name: 'Stormfront', tagline: 'Thunder rolls over the wastes', hdr: 'wasteland_clouds_puresky', road: 'gravel_road', side: 'withered_grass', fog: 0x8a8c90, fogDensity: 0.017, sun: 0xdfe6f0, sunIntensity: 2.4, sunDir: [6, 24, 8], exposure: 0.95, groundTint: 0xffffff, roadTint: 0xffffff, foliage: 0x2a3326, lamp: 0xfff1c0, envIntensity: 1, weather: 'rain', clouds: { color: 0x7a7e86, cover: 0.85, speed: 1.6, opacity: 0.85 }, grass: 0x7a7a4a, grade: { contrast: 1.12, saturation: 0.82, tint: [0.97, 1.0, 1.04] } }),
  B({ name: 'Starfall Peaks', tagline: 'The last stand beneath the stars', hdr: 'qwantani_night_puresky', road: 'rocky_terrain_02', side: 'rock_ground_02', fog: 0x1a2238, fogDensity: 0.016, sun: 0x9fb4ff, sunIntensity: 1.6, sunDir: [-8, 20, -20], exposure: 1.5, groundTint: 0xc8d0e0, roadTint: 0xffffff, foliage: 0x121a22, lamp: 0xc084fc, envIntensity: 1.2, weather: 'fireflies', clouds: { color: 0x5a6a9a, cover: 0.3, speed: 0.3, opacity: 0.45 }, grass: 0x2a3a3a, grade: { contrast: 1.1, saturation: 1.05, tint: [0.95, 0.96, 1.1] } }),
];

/** Squad ranks: every 8 of one rank merge into one of the next. */
export interface Rank { name: string; value: number; model: 'soldier' | 'xbot'; scale: number; tint: number | null; emissive: number; glow: number; metal: number }
export const RANKS: Rank[] = [
  { name: 'Rifleman', value: 1, model: 'soldier', scale: 1, tint: null, emissive: 0x000000, glow: 0, metal: 0.3 },
  { name: 'Veteran', value: 8, model: 'soldier', scale: 1.2, tint: 0x8a6a3a, emissive: 0xffb347, glow: 2.5, metal: 0.55 },
  { name: 'Champion', value: 64, model: 'soldier', scale: 1.45, tint: 0x2a3a5a, emissive: 0x38bdf8, glow: 4, metal: 0.8 },
  { name: 'Titan', value: 512, model: 'xbot', scale: 2.0, tint: 0x2b2e33, emissive: 0xff6a1a, glow: 5, metal: 0.9 },
];
export const MAX_SQUAD = 2000;
/** Split a squad count into how many of each rank (base-8 digits, Titans uncapped). */
export function rankBreakdown(count: number) {
  const out = [0, 0, 0, 0];
  let n = count;
  out[3] = Math.floor(n / 512); n %= 512;
  out[2] = Math.floor(n / 64); n %= 64;
  out[1] = Math.floor(n / 8); out[0] = n % 8;
  return out;
}

/** Weapon tiers reachable in a stage: about two dozen per stage, so the full 120 take five stages. */
export const tierRange = (stage: number) => {
  const lo = Math.min(WEAPON_COUNT - 1, (stage - 1) * 22);
  return { lo, hi: Math.min(WEAPON_COUNT - 1, lo + 26) };
};
