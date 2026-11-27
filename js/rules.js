// Shared rules used by the authoritative sim and by clients (placement preview etc.)
import { BUILDINGS } from './config.js';

export function footprint(size, cx, cz) {
  const ox = Math.round(cx - size / 2), oz = Math.round(cz - size / 2);
  return { ox, oz, w: size, h: size, cx: ox + size / 2, cz: oz + size / 2 };
}

export function snapBuilding(type, x, z) {
  const fp = footprint(BUILDINGS[type].size, x, z);
  return { x: fp.cx, z: fp.cz };
}

// Returns {ok, cells:[bool]} for a building footprint on a grid.
export function placementCheck(grid, type, cx, cz, entities = null, pid = -1) {
  const size = BUILDINGS[type].size;
  const fp = footprint(size, cx, cz);
  const cells = [];
  let ok = true;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const free = !grid.blocked(fp.ox + i, fp.oz + j);
    cells.push(free);
    if (!free) ok = false;
  }
  // enemy units standing on the footprint block placement
  if (ok && entities) {
    for (const e of entities) {
      if (e.kind !== 'unit' || e.dead || e.inside || e.owner === pid) continue;
      if (e.x > fp.ox - 0.3 && e.x < fp.ox + size + 0.3 && e.z > fp.oz - 0.3 && e.z < fp.oz + size + 0.3) { ok = false; break; }
    }
  }
  return { ok, cells, fp };
}

export function rectDist(x, z, fp) {
  const dx = Math.max(fp.ox - x, 0, x - (fp.ox + fp.w));
  const dz = Math.max(fp.oz - z, 0, z - (fp.oz + fp.h));
  return Math.hypot(dx, dz);
}

export function isEnemy(a, b) {
  return a !== b && a >= 0 && b >= 0;
}

export function armorReduction(a) {
  return a >= 0 ? (a * 0.06) / (1 + 0.06 * a) : -(1 - Math.pow(0.94, -a));
}
