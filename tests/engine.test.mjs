import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, DIRECTIONS, createState, movePlayer, gateOpen, sameTile } from '../engine.mjs';

// Find a route using actual moves, leaving the partner in place. This exercises
// switch occupancy, changing gate states, and heart collection along the route.
function walkTo(state, player, target) {
  const queue = [{ state: structuredClone(state), route: [] }];
  const seen = new Set();
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const current = queue[cursor];
    if (sameTile(current.state.players[player], target)) {
      for (const direction of current.route) assert.equal(movePlayer(state, player, direction).moved, true);
      return;
    }
    for (const direction of Object.keys(DIRECTIONS)) {
      const next = structuredClone(current.state);
      if (!movePlayer(next, player, direction).moved) continue;
      const key = `${next.players[player]}:${next.collected}`;
      if (seen.has(key)) continue;
      seen.add(key); queue.push({ state: next, route: [...current.route, direction] });
    }
  }
  assert.fail(`No route to ${target} in garden ${state.levelIndex + 1}`);
}

for (let index = 0; index < LEVELS.length; index++) {
  test(`garden ${index + 1}: a real cooperative route collects every heart and reaches the picnic`, () => {
    const state = createState(index), level = LEVELS[index];
    level.hearts.forEach((heart, heartIndex) => {
      if (!level.gates.some(gate => gate.heart === heartIndex)) walkTo(state, 0, heart);
    });
    let helper = 0;
    for (const gate of level.gates) {
      assert.equal(gateOpen(state, gate), false);
      walkTo(state, helper, gate.plate);
      assert.equal(gateOpen(state, gate), true);
      walkTo(state, 1 - helper, level.hearts[gate.heart]);
      assert.ok(state.collected & 1 << gate.heart);
      helper = 1 - helper;
    }
    assert.equal(state.won, false, 'collecting the hearts alone does not finish the level');
    walkTo(state, 0, [level.exit[0] - 1, level.exit[1]]);
    walkTo(state, 1, level.exit);
    assert.equal(state.collected, 7);
    assert.equal(state.won, true);
    assert.equal(movePlayer(state, 0, 'left').moved, false, 'completed games wait for the next level');
  });
}

test('gates require a partner, close when released, and stay open after their heart', () => {
  const state = createState(), gate = LEVELS[0].gates[0];
  state.players[1] = [9, 5];
  assert.equal(movePlayer(state, 1, 'right').moved, false);
  state.players[0] = [...gate.plate];
  assert.equal(gateOpen(state, gate), true);
  movePlayer(state, 0, 'left');
  assert.equal(gateOpen(state, gate), false);
  state.players[0] = [...gate.plate];
  assert.equal(movePlayer(state, 1, 'right').moved, true);
  movePlayer(state, 0, 'left');
  assert.equal(gateOpen(state, gate), true, 'a gate does not close on a puppy');
  assert.equal(movePlayer(state, 1, 'right').moved, true);
  assert.equal(gateOpen(state, gate), false);
  walkTo(state, 1, LEVELS[0].hearts[2]);
  assert.equal(gateOpen(state, gate), true, 'matching heart latches gate open');
});

test('hedges, borders, invalid inputs, and fresh starts preserve valid state', () => {
  const state = createState(); state.players[0] = [1, 1];
  assert.equal(movePlayer(state, 0, 'left').moved, false);
  assert.equal(movePlayer(state, 0, 'up').moved, false);
  assert.equal(movePlayer(state, 2, 'right').moved, false);
  assert.equal(movePlayer(state, 0, 'diagonal').moved, false);
  assert.equal(state.moves, 0);
  state.players[0] = [3, 3];
  assert.equal(movePlayer(state, 0, 'up').moved, false);
  assert.deepEqual(createState().players, LEVELS[0].starts);
});

test('a heart counts once and either puppy can collect it', () => {
  const state = createState(); state.players[1] = [5, 3];
  assert.equal(movePlayer(state, 1, 'right').heart, true);
  movePlayer(state, 1, 'left');
  assert.equal(movePlayer(state, 1, 'right').heart, false);
  assert.equal(state.collected, 1);
});
