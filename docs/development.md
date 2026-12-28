# Developing Circuit City

Start with the [local setup](../README.md#run-locally). The checked-in assets let you work on the world with just Node.js, npm and a browser. Blender and FFmpeg are production tools for changing the models and films.

## How a chip becomes a building

Start in [layout.js](../src/world/layout.js). Each board has a local coordinate system. The district registry describes its components, positions and destinations. [catalog.js](../src/world/catalog.js) assembles the registries and assigns hardware legends to the footprints.

1. At altitude, [etching.js](../src/world/etching.js) draws the boards, [silicon.js](../src/world/silicon.js) supplies packages and [routing.js](../src/world/routing.js) connects them. The packed traces are in [board-routes.json](../src/world/board-routes.json).
2. [lens.js](../src/play/lens.js) directs the descent. [city.js](../src/world/city.js) assembles the districts and updates the shared world as the viewpoint changes.
3. At street level the same part can be selected in [Board view](../src/play/board/) or reached by the courier. [Omarchy](../src/world/omarchy/) and [the other six districts](../src/world/districts/) keep the architecture near their component registries.
4. [The player](../src/play/game.js) coordinates walking, flight, rides and overlays. The [avatar](../src/world/avatar/), [tram](../src/world/transit.js), [cab](../src/world/cab/) and [pedestrians](../src/world/commuters.js) share the scene.

Try selecting SXM 02 in DGX District. Compare its location on both layers, fly to it and look back from the air. After changing a footprint, test the flight and the street approach. With the development server running, `npm run pack:routes` regenerates the route data. Use `node tools/models/board-routes.mjs --check` to compare without rewriting.

## Models and rendering

The [Blender sources](../art/claude/) include the tower, station, tram and cab. The JSON files beside the exports contain measurements used by the runtime, including the lobby footprint and door pivots. Update those measurements with any change in geometry. The source scenes used Blender 5.3.1.

- Run `node tools/models/pack.mjs --out work/models` to inspect a packed set, or `npm run pack:models` to update [public/models](../public/models/).
- [stage.js](../src/render/stage.js) sets up the renderer. [parts.js](../src/render/parts.js) batches repeated shapes. Check new materials in both WebGPU and WebGL 2, including at street level on Performance.
- The graphics menu changes rendering quality during play. Reload to also reallocate the initial texture sizes. Reloading starts a new trip.

## Verification

Run `npm test` for simulation, geometry, interaction, film, browser edition and theme tests. For the browser test, install Chrome or run `npx playwright install chromium`. You can also set `BROWSER_PATH` to the executable. Use Chrome with H.264 playback for the film checks.

With the development server running on port 5180, choose a check for the area you changed.

```sh
GPU=gl node tools/tour-check.mjs
GPU=gl node tools/guide-check.mjs
GPU=gl node tools/ride-check.mjs
GPU=gl node tools/studio-check.mjs
GPU=gl node tools/verify-parts.mjs --strict --touch
```

With a production build running on port 4180, check the real keys, links, chapter buttons and video playback.

```sh
PORT=4180 GPU=gl node tools/keyboard-check.mjs
node tools/release/check-films.mjs
node tools/release/startup.mjs
```

After `npm run pack:browser`, run `GPU=gl node tools/release/static-check.mjs` to test the static ZIP under a subdirectory. These browser checks save local diagnostics under `work/`.

## Films

The player and game load the four published video files on demand. Development builds fetch their local copies with [media.mjs](../tools/release/media.mjs). The [manifest](../tools/release/media.json) pins file names, lengths and SHA-256 digests. An existing mismatched file fails the check and is left in place. Move it aside to restore the release copy. When testing your own encodes set `CC_SKIP_MEDIA=1`.

| Material | Location |
| --- | --- |
| Short film camera path and edit | [tools/film](../tools/film/) |
| Tour camera path, titles and shot list | [tools/social](../tools/social/) |
| In-game UI captures used for the tour | [art/social/inserts](../art/social/inserts/) |
| Final stereo mixes | [circuit-city-film-mixes.zip](https://github.com/marcho78/circuit-city/releases/download/v1.0.0/circuit-city-film-mixes.zip) |
| English subtitles and chapters | [public/films](../public/films/) |

The tour uses 17 chapters and the trailer uses 10. To change their pages, edit [the player template](../tools/social/player.html) or [the chapter list](../tools/social/chapters.mjs). Run `npm run media` and then `npm run build:films` with FFmpeg installed. This regenerates the pages, thumbnails, fonts and caption files from the finished videos. Commit those generated web files with the source changes.

For film editing, extract the optional mixes archive in the repo root so the WAVs land under `art/film` and `art/social`. The final pictures use the same Three.js scene as the game, with 32 samples per frame for the short and 48 for the tour. The desktop ending shows an isolated Omarchy session using the exported theme. The repository omits raw frame caches, recording sessions and intermediate renders.

## Hosting

Run `npm run build` and publish the contents of `dist/` over HTTP or HTTPS. Keep the directory tree intact. A subdirectory URL needs a trailing slash. The static pages are `trailer.html` and `tour.html`. [vercel.json](../vercel.json) also serves the clean URLs `/trailer` and `/tour`. Use a host with byte-range support for video seeking. The file [api/studio/status.json](../public/api/studio/status.json) tells the browser to process themes locally.

`npm run pack:browser` produces both a static upload ZIP and a self-contained browser edition under `renders/`. The latter includes a small loopback server for playing offline. It uses Node.js and needs no npm packages.

Hosted themes require no API key. The optional development middleware is described in [Omarchy Studio](../README.md#omarchy-studio). Never place credentials in browser source or in a variable prefixed with `VITE_`. The static deployment ships no inference endpoint.
