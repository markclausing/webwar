// Wonders (#59): every faction has one, and they are equally strong; they differ only in how they look.
// Design: docs/wonderen.md
//
// A wonder needs the faction's great main building, costs gold, lumber and stardust, and takes `time` seconds however
// many workers build it (a Woudclans wonder grows by itself in that time, like their other buildings). At most one per
// player, standing or going up. Everyone sees it from the first stone (`reveal` cells around it, also in the fog), and
// everyone is told when one starts, stands, has a minute left and falls. Standing `hold` seconds after it is finished
// wins the game for its builder and their team. Wonders can be switched off in the lobby (Sim option `wonders`).
export const WONDER = {
  cost: { gold: 1000, lumber: 600, stardust: 100 },
  hp: 5000, armor: 5, size: 5, time: 150,
  hold: 300,   // seconds it has to stand once finished
  reveal: 8,   // cells around it that every player sees
  warn: 60,    // everyone hears when this many seconds are left
  mend: 0.5,   // a spell mends a wonder only this well (Oplappen: six lavasmiths kept one standing too long, see the abuse test)
};

// the building definition of a faction's wonder
export function wonder(name, desc, requires, height) {
  return {
    name, desc: `${desc} Een wonder: staat het ${WONDER.hold / 60} minuten nadat het af is, dan win je. Iedereen ziet het en hoort ervan. Hoogstens één tegelijk.`,
    hp: WONDER.hp, armor: WONDER.armor, size: WONDER.size, food: 0, cost: { ...WONDER.cost }, time: WONDER.time, sight: 10, height,
    requires, wonder: true,
  };
}
