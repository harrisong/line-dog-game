# Better Together

A cozy, three-garden local co-op browser game for a couple. Original white Maltese and brown puppy illustrations inspired by the Moonlab character pairing. This is an unofficial fan-inspired project, not affiliated with Moonlab Studio.

## Run

Requires Node.js 18 or newer. No dependencies or build step.

```sh
npm start
```

Open **http://localhost:3000**. To choose a different port, use `PORT=8080 npm start` in a Unix shell. The game can also be hosted on any static web host. Google Fonts is optional; system fonts are used when offline.

## Play

- **Maltese:** W A S D
- **Brown pup:** arrow keys
- **Touchscreens:** two on-screen direction pads, with simultaneous touch support
- Stand on a flower switch to open its letter-matched gate for your partner.
- Collect the matching heart beyond a gate to keep it open permanently.
- Collect all three hearts in each garden, then move both puppies onto the checkered picnic blanket.
- The circular arrow restarts the current garden. Sound is optional. Opening instructions pauses movement.

Play together on one device, or control each puppy in turn on your own. No timer, combat, lives, or online multiplayer.

## Checks

```sh
npm test
```

`engine.mjs` holds the testable puzzle rules and garden layouts. `game.mjs` provides canvas illustration, animation, audio, and inputs. `style.css` and `index.html` provide the responsive interface.
