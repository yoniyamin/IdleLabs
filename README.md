# Idle Labs

A single-page parody landing site for a fictional company that sells deliberately slow AI. Pick a request in the live demo and watch Doug the sloth and Shelly the turtle bicker about it, load a tool that makes no sense, and eventually answer. SlothBot, an agent who stays on his phone, is on hand for the tasks.

Live site: https://yoniyamin.github.io/IdleLabs/

The page itself is one HTML file: `ThrottleFleet landing page - Tortoise landing page.html`. A GitHub Actions workflow publishes it to GitHub Pages as `index.html`, together with the `assets/` folder, on every push to `main`.

## The turtle crossing (3D)

The hero card and the pinned "Slow is how you get across" section show a small turtle crossing a busy road while the fast "instant" cars queue up for him. It is built with three.js and CC0 GLB models, loaded lazily from `assets/`. It is hidden when WebGL is missing or the visitor prefers reduced motion.

- Scene source: `src/road3d.js`
- Rebuild the bundle: `npm i three esbuild`, then `npx esbuild src/road3d.js --bundle --format=esm --minify --outfile=assets/road3d.bundle.js`
- After rebuilding, bump the `?v=` number on the bundle URL in the HTML so browsers fetch the new file.

Models (CC0): turtle from [kernelCAD](https://kernelcad.com/catalog/characters/turtle/), cars and tree from [Kenney](https://kenney.nl/).
