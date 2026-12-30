# Whole Lawn World

A first-person mowing game on a small round planet. Open `index.html` through any web server.

- `world.js` planet and grass, `models.js` objects, `critters.js` wildlife, `move.js` walking on a ball, `audio.js` sound, `game.js` rules and screens
- `net.js` connects players: directly when their networks allow it, otherwise through a public message relay with everything encrypted by the planet code. Built from `net-source.js` with esbuild. It bundles [Trystero](https://github.com/dmotz/trystero) (MIT).
- `three.module.min.js` is [three.js](https://threejs.org) (MIT).
