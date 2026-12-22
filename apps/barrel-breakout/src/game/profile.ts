import { WEAPONS } from './data';

/** Deathmatch progress kept on this device: credits, owned weapons and the one you spawn with. */
export interface Profile { credits: number; owned: number[]; equipped: number; wins: number; matches: number }
const KEY = 'bb-arena-profile';
const fresh = (): Profile => ({ credits: 300, owned: [0, 1, 2], equipped: 2, wins: 0, matches: 0 });

export function loadProfile(): Profile {
  try {
    const p = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } as Profile;
    if (!p.owned.includes(p.equipped)) p.equipped = p.owned[0] ?? 0;
    return p;
  } catch { return fresh(); }
}
export function saveProfile(p: Profile) { localStorage.setItem(KEY, JSON.stringify(p)); }

export const priceOf = (i: number) => (i < 3 ? 0 : Math.round((120 * Math.pow(1.042, i)) / 10) * 10);

/** Damage per second a weapon deals in the arena, before upgrades. */
export function arenaDps(i: number) {
  const w = WEAPONS[i]; const shot = arenaShotDamage(i, 0);
  return (shot * w.shots) / w.fireRate;
}
export function arenaShotDamage(i: number, level: number) {
  const w = WEAPONS[i];
  const ratio = w.damage / (3.2 * Math.pow(1.03, i)); // fire rate × family weight ÷ pellets
  return ratio * 34 * (1 + 0.018 * i) * (w.splash > 0 ? 1.12 : 1) * (1 + 0.15 * level);
}

export const DIFF_PAY = [0.7, 1, 1.4, 1.9];

/** Pays out a finished match and, on a win, unlocks a weapon a little above what you own. */
export function rewardMatch(p: Profile, won: boolean, frags: number, diffIdx: number): { credits: number; reward: number | null } {
  const credits = Math.round((frags * 40 + (won ? 400 : 60)) * DIFF_PAY[diffIdx]);
  p.credits += credits; p.matches += 1;
  let reward: number | null = null;
  if (won) {
    p.wins += 1;
    const top = Math.max(...p.owned);
    const pool = WEAPONS.map((_, i) => i).filter(i => !p.owned.includes(i) && i <= Math.min(WEAPONS.length - 1, top + 14));
    if (pool.length) { reward = pool[Math.floor(Math.random() * pool.length)]; p.owned.push(reward); }
    else p.credits += 500;
  }
  saveProfile(p);
  return { credits, reward };
}
