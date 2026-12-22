export type SoundStyle = 'light' | 'heavy' | 'shotgun' | 'cannon' | 'laser' | 'plasma' | 'beam';
export type Shape = 'bullet' | 'tracer' | 'slug' | 'sabot' | 'lance' | 'mortar' | 'plasma' | 'orb';

export interface Weapon {
  name: string; fireRate: number; damage: number; shots: number; spread: number;
  color: number; css: string; speed: number; size: number; shape: Shape; sound: SoundStyle; shell: boolean;
}

const w = (name: string, fireRate: number, damage: number, shots: number, spread: number, css: string, speed: number, size: number, shape: Shape, sound: SoundStyle, shell: boolean): Weapon =>
  ({ name, fireRate, damage, shots, spread, color: parseInt(css.slice(1), 16), css, speed, size, shape, sound, shell });

export const WEAPONS: Weapon[] = [
  w('Pistol Mk.I', 0.34, 1.0, 1, 0, '#fde68a', 54, 1, 'bullet', 'light', true),
  w('Tactical SMG', 0.24, 1.1, 1, 0.05, '#fcd34d', 58, 1, 'tracer', 'light', true),
  w('Burst Carbine', 0.22, 1.25, 1, 0.08, '#fbbf24', 60, 1, 'tracer', 'light', true),
  w('Assault Rifle', 0.2, 1.45, 1, 0.1, '#f59e0b', 64, 1.1, 'bullet', 'light', true),
  w('Battle Rifle', 0.21, 1.9, 1, 0.09, '#f97316', 68, 1.2, 'bullet', 'heavy', true),
  w('Heavy LMG', 0.16, 1.7, 1, 0.14, '#ea580c', 66, 1.2, 'tracer', 'heavy', true),
  w('Twin Uzis', 0.14, 1.35, 2, 0.2, '#fb923c', 62, 0.95, 'tracer', 'light', true),
  w('Tactical Shotgun', 0.32, 1.85, 2, 0.28, '#fef08a', 56, 1.15, 'slug', 'shotgun', true),
  w('Auto-Shotgun', 0.26, 1.9, 2, 0.32, '#fdba74', 58, 1.15, 'slug', 'shotgun', true),
  w('Drum Striker', 0.22, 2.0, 2, 0.3, '#f87171', 62, 1.2, 'slug', 'shotgun', true),
  w('Precision DMR', 0.23, 3.1, 1, 0.06, '#ffe4e6', 80, 1.35, 'sabot', 'heavy', true),
  w('Semi-Auto Sniper', 0.28, 4.8, 1, 0.05, '#fca5a5', 86, 1.45, 'sabot', 'heavy', true),
  w('Anti-Materiel Rifle', 0.3, 6.2, 1, 0.05, '#ef4444', 90, 1.6, 'sabot', 'cannon', true),
  w('Railcarbine', 0.19, 3.6, 1, 0.1, '#bae6fd', 86, 1.25, 'lance', 'laser', false),
  w('Rotary Minigun', 0.13, 2.35, 1, 0.18, '#f59e0b', 70, 1.15, 'tracer', 'heavy', true),
  w('Dual Miniguns', 0.12, 2.55, 2, 0.24, '#ea580c', 72, 1.2, 'tracer', 'heavy', true),
  w('Flak Cannon', 0.26, 3.8, 2, 0.26, '#f97316', 60, 1.45, 'mortar', 'cannon', true),
  w('Grenade Launcher', 0.3, 5.5, 1, 0.2, '#84cc16', 50, 1.7, 'mortar', 'cannon', false),
  w('Cluster Mortar', 0.28, 5.8, 2, 0.28, '#22c55e', 52, 1.7, 'mortar', 'cannon', false),
  w('Incendiary Blaster', 0.16, 3.6, 2, 0.24, '#ff4500', 66, 1.4, 'plasma', 'cannon', false),
  w('Cryo Cannon', 0.165, 3.9, 2, 0.22, '#67e8f9', 68, 1.4, 'plasma', 'plasma', false),
  w('Arc Tesla Gun', 0.155, 4.1, 2, 0.24, '#93c5fd', 80, 1.3, 'lance', 'laser', false),
  w('Pulse Rifle', 0.145, 4.3, 2, 0.18, '#38bdf8', 82, 1.3, 'lance', 'laser', false),
  w('Plasma Repeater', 0.14, 4.6, 2, 0.2, '#0ea5e9', 78, 1.45, 'plasma', 'plasma', false),
  w('Twin Plasma', 0.135, 4.9, 2, 0.26, '#2dd4bf', 80, 1.45, 'plasma', 'plasma', false),
  w('Heavy Fusion Cannon', 0.175, 6.4, 2, 0.22, '#a78bfa', 76, 1.75, 'plasma', 'plasma', false),
  w('Railgun', 0.185, 7.4, 1, 0.12, '#c084fc', 96, 1.85, 'sabot', 'beam', false),
  w('Gauss Lance', 0.175, 7.8, 2, 0.16, '#818cf8', 98, 1.85, 'lance', 'beam', false),
  w('Photon Beam', 0.13, 6.0, 2, 0.22, '#fef08a', 100, 1.55, 'lance', 'beam', false),
  w('Antimatter Rifle', 0.145, 7.2, 2, 0.24, '#f472b6', 94, 1.7, 'orb', 'plasma', false),
  w('Singularity Cannon', 0.15, 8.6, 2, 0.26, '#c026d3', 90, 1.9, 'orb', 'beam', false),
  w('Omega Hyper-Beam', 0.12, 9.5, 2, 0.28, '#38bdf8', 104, 1.95, 'orb', 'beam', false),
];

/** human = rigged soldier model, monster = grey-skinned beast, demon = horned, glowing infernal. */
export type EnemyKind = 'human' | 'monster' | 'demon';
export interface Archetype {
  name: string; scale: number; hp: number; speed: number; kind: EnemyKind; skin: string; glow: string; horns: boolean; elite: boolean;
}
const a = (name: string, scale: number, hp: number, speed: number, kind: EnemyKind, skin: string, glow: string, horns = false, elite = false): Archetype =>
  ({ name, scale, hp, speed, kind, skin, glow, horns, elite });

export const ENEMIES: Archetype[] = [
  a('Ghoul Scout', 0.82, 1.0, 3.4, 'monster', '#6b7a5a', '#d9f99d'),
  a('Bandit Raider', 0.92, 1.3, 2.7, 'human', '#7c4a2a', '#fbbf24'),
  a('Forest Brigand', 0.95, 1.6, 3.0, 'human', '#3f5a2b', '#fde047'),
  a('Bone Skirmisher', 0.95, 1.8, 2.9, 'monster', '#d6d3c4', '#ef4444'),
  a('Rust Cultist', 0.98, 2.2, 2.4, 'human', '#7c2d12', '#fb923c'),
  a('Bog Ghoul', 0.85, 2.0, 3.2, 'monster', '#4d5d2a', '#bef264'),
  a('Spear Militia', 1.0, 2.6, 2.5, 'human', '#334155', '#e2e8f0'),
  a('Ember Imp', 0.8, 2.4, 3.6, 'demon', '#7a1d0a', '#ff7a1a', true),
  a('Ash Wraith', 1.0, 2.7, 2.8, 'monster', '#57534e', '#fdba74'),
  a('Shield Marauder', 1.12, 4.5, 2.0, 'human', '#475569', '#f59e0b', false, true),
  a('Iron Footman', 1.08, 4.2, 2.2, 'human', '#1e3a8a', '#93c5fd'),
  a('Plague Acolyte', 1.04, 3.6, 2.6, 'monster', '#556b2f', '#d9f99d'),
  a('Frost Stalker', 1.08, 4.4, 2.7, 'monster', '#9cc6dd', '#38bdf8'),
  a('Dune Revenant', 1.02, 3.9, 2.9, 'monster', '#a07848', '#fef08a'),
  a('Dire Brute', 1.3, 6.8, 1.9, 'monster', '#5c4033', '#f87171', false, true),
  a('War Orc', 1.3, 7.4, 2.0, 'monster', '#3f5f1a', '#fde047', true, true),
  a('Cursed Knight', 1.24, 8.2, 2.1, 'human', '#1e1b4b', '#f43f5e', false, true),
  a('Blood Berserker', 1.28, 8.8, 2.4, 'demon', '#7f1d1d', '#f97316', true, true),
  a('Stone Golem', 1.5, 13, 1.5, 'monster', '#5f5a55', '#38bdf8', false, true),
  a('Bronze Automaton', 1.44, 12.2, 1.7, 'monster', '#8a5a22', '#22d3ee', false, true),
  a('Shadow Assassin', 1.08, 7.6, 3.4, 'demon', '#2a1240', '#e879f9', true, true),
  a('Magma Hulk', 1.58, 15.5, 1.6, 'demon', '#3a0d02', '#ff4500', true, true),
  a('Frost Giant', 1.72, 18, 1.5, 'monster', '#b9d7ea', '#e0f2fe', false, true),
  a('Siege Ogre', 1.78, 21, 1.45, 'monster', '#4b5d22', '#ef4444', true, true),
  a('Fallen Templar', 1.52, 19.5, 1.9, 'human', '#8a6d12', '#38bdf8', false, true),
  a('Void Reaver', 1.62, 22, 2.2, 'demon', '#1a0b2e', '#a855f7', true, true),
  a('Iron Juggernaut', 1.92, 29, 1.35, 'monster', '#2b3440', '#f97316', false, true),
  a('Bone Colossus', 2.02, 33, 1.35, 'monster', '#cfccc0', '#fde047', true, true),
  a('Thunder Warden', 1.88, 31, 1.65, 'demon', '#0f1b2e', '#22d3ee', true, true),
  a('Abyssal Warlord', 2.15, 42, 1.4, 'demon', '#2a0636', '#e11d48', true, true),
  a('Obsidian Titan', 2.35, 52, 1.25, 'demon', '#0b0b10', '#c084fc', true, true),
  a('Archdemon Malgoroth', 3.4, 85, 1.0, 'demon', '#2a0503', '#ff3b0a', true, true),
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

/** Weapon tiers reachable in a stage, spread over 5 stages so progression lasts. */
export const tierRange = (stage: number) => {
  const lo = Math.min(31, (stage - 1) * 5);
  return { lo, hi: Math.min(31, lo + 7) };
};
