export const COLS = 20;
export const ROWS = 12;
export const DIRECTIONS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const border = () => {
  const walls = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) walls.push([x, y]);
  }
  return walls;
};
const vertical = (x, gap, from = 1, to = 10) => Array.from({ length: to - from + 1 }, (_, i) => [x, i + from]).filter(([, y]) => y !== gap);

export const LEVELS = [
  {
    title: 'The first hello', subtitle: 'Every lovely thing starts with a little hello.',
    starts: [[3, 4], [4, 7]],
    walls: [...border(), ...vertical(10, 5), [3, 2], [4, 2], [5, 2], [3, 9], [4, 9], [15, 2], [16, 2], [17, 2], [15, 9]],
    gates: [{ at: [10, 5], plate: [7, 8], heart: 2, color: '#be9372', label: 'A' }],
    hearts: [[6, 3], [3, 7], [14, 5]], exit: [16, 8],
    hint: 'Try the peach flower switch. Your person can cross the gate.'
  },
  {
    title: 'Meet me halfway', subtitle: 'A little give. A little take. A lot of us.',
    starts: [[2, 3], [3, 6]],
    walls: [...border(), ...vertical(7, 4), ...vertical(13, 7), [3, 2], [4, 2], [9, 8], [10, 8], [16, 2], [17, 2], [16, 7]],
    gates: [{ at: [7, 4], plate: [4, 8], heart: 1, color: '#be9372', label: 'A' }, { at: [13, 7], plate: [10, 3], heart: 2, color: '#98a0bd', label: 'B' }],
    hearts: [[4, 4], [10, 6], [16, 4]], exit: [17, 9],
    hint: 'Two gates, two little favors. Start with the peach switch.'
  },
  {
    title: 'Our happy place', subtitle: 'Home is wherever we end up together.',
    starts: [[3, 3], [8, 3]],
    walls: [...border(), ...Array.from({ length: 18 }, (_, i) => [i + 1, 6]).filter(([x]) => x !== 6), ...vertical(12, 9, 7), [2, 2], [3, 2], [10, 2], [11, 2], [15, 3], [16, 3], [3, 9], [4, 9], [15, 7]],
    gates: [{ at: [6, 6], plate: [4, 4], heart: 1, color: '#be9372', label: 'A' }, { at: [12, 9], plate: [9, 8], heart: 2, color: '#98a0bd', label: 'B' }],
    hearts: [[16, 4], [8, 9], [16, 8]], exit: [17, 9],
    hint: 'One last garden. Take turns helping each other find the way.'
  }
];

export const sameTile = (a, b) => a[0] === b[0] && a[1] === b[1];
export function createState(levelIndex = 0) {
  return { levelIndex, players: LEVELS[levelIndex].starts.map(p => [...p]), collected: 0, won: false, moves: 0 };
}
export function gateOpen(state, gate) {
  return Boolean(state.collected & (1 << gate.heart)) || state.players.some(p => sameTile(p, gate.plate) || sameTile(p, gate.at));
}
export function onPicnic(position, exit) {
  return position[0] >= exit[0] - 1 && position[0] <= exit[0] && position[1] >= exit[1] - 1 && position[1] <= exit[1];
}
export function movePlayer(state, playerIndex, direction) {
  if (state.won || !DIRECTIONS[direction] || (playerIndex !== 0 && playerIndex !== 1)) return { moved: false, heart: false };
  const level = LEVELS[state.levelIndex];
  const from = state.players[playerIndex];
  const delta = DIRECTIONS[direction];
  const next = [from[0] + delta[0], from[1] + delta[1]];
  if (next[0] < 0 || next[0] >= COLS || next[1] < 0 || next[1] >= ROWS || level.walls.some(w => sameTile(w, next))) return { moved: false, heart: false };
  const gate = level.gates.find(g => sameTile(g.at, next));
  if (gate && !gateOpen(state, gate)) return { moved: false, heart: false };
  state.players[playerIndex] = next;
  state.moves++;
  const before = state.collected;
  level.hearts.forEach((heart, index) => {
    if (sameTile(next, heart)) state.collected |= 1 << index;
  });
  state.won = state.collected === (1 << level.hearts.length) - 1 && state.players.every(p => onPicnic(p, level.exit));
  return { moved: true, heart: state.collected !== before };
}
