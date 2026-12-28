# Circuit City

**[Play in your browser](https://cc.devsecai.sh/) · [Watch the 45-second trailer](https://cc.devsecai.sh/trailer) · [Take the three-minute tour](https://cc.devsecai.sh/tour) · [Downloads](https://github.com/marcho78/circuit-city/releases/latest)**

[![Circuit City title screen with etched copper traces and the Dell XPS motherboard](docs/screenshots/title.jpg)](https://cc.devsecai.sh/)

What if you could walk inside your computer? Follow a pulse down to the CPU on a laptop motherboard. Its socket becomes Omarchy Tower, copper traces become streets, and a train pulls into the station below.

Explore **seven connected boards** on foot, by tram, in a two-seat Cybercab or in flight. Every one of the **418 selectable components** has a place in the city. Take a photo from the Sky Gallery and use its colors to build an Omarchy theme, right in the browser.

| The board | Omarchy Tower | On the platform |
| --- | --- | --- |
| [![Laptop board with twin cooling fans](docs/screenshots/board.jpg)](docs/screenshots/board.jpg) | [![Omarchy Tower rises between the fans](docs/screenshots/tower.jpg)](docs/screenshots/tower.jpg) | [![Third-person gameplay at Omarchy Central](docs/screenshots/platform.jpg)](docs/screenshots/platform.jpg) |

## Play or watch

Choose **Enter city** for the descent or **Skip to platform** to start walking. Use a recent browser with hardware acceleration. Three.js uses WebGPU when available and falls back to WebGL 2. Try [forcing WebGL 2](https://cc.devsecai.sh/?webgl) or selecting Performance in settings on a slower device.

The [guided tour](https://cc.devsecai.sh/tour) visits all seven districts with narration, music and English captions. Jump to [Board View](https://cc.devsecai.sh/tour#board-view), [the Cybercab](https://cc.devsecai.sh/tour#cybercab) or [Theme Studio](https://cc.devsecai.sh/tour#theme-studio). The tour and [trailer](https://cc.devsecai.sh/trailer) play without loading the 3D world. **Watch film** inside the game plays a separate 90-second short.

## Run locally

Use Node.js 22.13 or newer and npm. The game includes the packed models, fonts and sound. **You can play and export themes without Blender, an account or an LLM key.**

```sh
git clone https://github.com/marcho78/circuit-city.git
cd circuit-city
npm ci
npm run dev
```

Open [localhost on port 5180](http://127.0.0.1:5180/). The first run downloads about 425 MB of films from the [v1.0.0 release](https://github.com/marcho78/circuit-city/releases/tag/v1.0.0) and verifies them against [the media manifest](tools/release/media.json). Later runs reuse those files. To work on the game without downloading films, run `CC_SKIP_MEDIA=1 npm run dev`. Run `npm run media` when you want video playback.

For a production build, run `npm run build` and then `npm run preview`. Open [port 4180](http://127.0.0.1:4180/). To use the prebuilt offline edition, download **circuit-city-browser.zip** from [Releases](https://github.com/marcho78/circuit-city/releases/latest), extract it and run `node play.mjs` inside the Circuit City folder.

## A first trip

1. Choose **Enter city** and follow the pulse to the laptop's CPU. Watch its socket become Omarchy Tower. You land behind the courier at Omarchy Central. Press **B** to look through their eyes or return to the shoulder camera. Use **E** on the platform to call the tram.
2. Use **I** to open Board view. Select a part, switch between Hardware and City, and choose **Fly to building**. The same identifier connects the footprint, rooftop and street destination. There are 418 selectable parts across seven boards.
3. Press **K**, select Central Arcade and Vision Plaza, and call the Cybercab. It defaults to two passengers. Inspect the cabin, board with **E** and select the cabin camera with **B** to see both occupants. A solo booking is also available.
4. Open the City guide with **G**. Try the Glasshouse, Halo Pavilion and Orbital Exchange. Go back to Omarchy Tower for the lift to the Sky Gallery. Press **T** on the terrace to turn the view into a theme. Check the proposed changes and apply them to the city before exporting.

| Control | Action |
| --- | --- |
| WASD · hold X · hold Shift | Move · walk slowly in third person · sprint |
| Drag · arrow keys · scroll | Look around · turn · change follow distance |
| E · B | Interact or ride · switch first/third person or change ride camera |
| F · Space · Q | Fly or land · ascend · descend |
| M · 1–7 | Open the district map · choose a board on the map |
| I · G · K | Board view · City guide · Cybercab phone |
| T · C · P | Theme Studio · Crash Clinic · Plugin Workshop |
| V · H · R | Save a PNG · hide controls · return to the station |
| Esc | Go back or open settings and sound controls |

On touchscreens use the left stick to move and drag the view to look. Tap **First person** or **Third person** to change perspective. The action buttons change as you approach a stop or exhibit.

Sound starts when you enter. The speaker button mutes it. Open settings to change music and city volume separately, skip tracks, adjust graphics or reduce motion. The browser remembers these choices and the walking camera. Night Relay, Gold Line and Afterglow share a five-minute loop. The courier's pack responds to the bass and to your chosen theme. Listen for fans, water, footsteps and the arriving tram as you move.

## Where to go

| District | Hardware inspiration | A detail to look for |
| --- | --- | --- |
| Omarchy City | Dell XPS 15 | Street-level workshops, tower lift and live theme preview |
| Windows | HP Z8 workstation | Each of the 24 Glasshouse petals lights a corresponding memory blade |
| Mac | Apple silicon | The Sound Lab and the Light Room's working iris |
| DGX District | NVIDIA DGX H100 | A workload moving between eight accelerator towers |
| AMD Halo | Ryzen AI Halo | Sixteen copper fins unfold over the pavilion |
| Autonomy Bay | Tesla FSD computer | Two synchronized processors and the six-stop Gold Loop |
| Starlink Port | SpaceX AI and Starlink | An uplink carried through the satellite network |

The islands are artistic interpretations. The hardware locations, vehicle autonomy, people and travel times are fictional. The city has walkable exteriors, public rooms and exhibit interiors. Some office and shop interiors are displays behind glass.

## From chip to street

Press **I**, choose **DGX District** and select **SXM 02**. Switch between **Hardware** and **City** to see the H100 package become Compute Tower 2. Its gold corner marks stay in place across both views. **Fly to building** takes you down to the tower.

| Hardware | City |
| --- | --- |
| [![H100 package selected on the DGX board](docs/screenshots/dgx-hardware.jpg)](docs/screenshots/dgx-hardware.jpg) | [![Compute Tower 2 selected on the matching city footprint](docs/screenshots/dgx-city.jpg)](docs/screenshots/dgx-city.jpg) |

## Omarchy Studio

The normal experience runs locally. Theme Studio samples the current rendered image, tests the colors against the simulated departure board and adjusts low contrast. Applying the result updates the city and stores the selection in this browser. Undo restores the previous palette. The ZIP includes a wallpaper, preview, `colors.toml` and installation instructions. The app never changes the host desktop.

Crash Clinic offers three simulated diagnostic cases. Plugin Workshop generates a standalone HTML transit widget. The compute and orbital sequences visualize workloads and signals. They use the city's own simulation.

The development and preview servers can optionally refine a palette with an OpenAI-compatible chat endpoint. Configure `CC_STUDIO_API_KEY`, `CC_STUDIO_MODEL` and optionally `CC_STUDIO_API_URL` in the server process. Keep credentials out of the browser and the Vite public environment. AI Assist requires explicit opt-in. It sends the request text, location label, palette mode, sampled hex colors and simulated departure data. The captured image stays local. The server validates the result and the local contrast checks still run.

For an AI-enabled deployment, route `GET /api/studio/status.json` and `POST /api/studio/palette` to [the middleware](server/studio.mjs) before serving static files. When hosting under a subdirectory, strip that prefix before passing requests to the middleware. The hosted game and both downloadable editions use local processing.

## Gallery

These views come from the playable Three.js scene. The films use the same models, lights and animation with cinematic camera paths and extra samples per frame.

| [Windows Glasshouse](https://cc.devsecai.sh/tour#glasshouse) | [Silicon Quay](https://cc.devsecai.sh/tour#silicon-quay) | [Compute Exchange](https://cc.devsecai.sh/tour#compute-exchange) |
| --- | --- | --- |
| [![Illuminated petals](docs/screenshots/glasshouse.jpg)](docs/screenshots/glasshouse.jpg) | [![A waterfront on Apple silicon](docs/screenshots/quay.jpg)](docs/screenshots/quay.jpg) | [![The DGX accelerator towers](docs/screenshots/compute.jpg)](docs/screenshots/compute.jpg) |
| [**Halo Pavilion**](https://cc.devsecai.sh/tour#halo-pavilion) | [**Cybercab**](https://cc.devsecai.sh/tour#cybercab) | [**Starlink Port**](https://cc.devsecai.sh/tour#starlink-port) |
| [![The copper fins opening](docs/screenshots/halo.jpg)](docs/screenshots/halo.jpg) | [![A golden cab at Vision Plaza](docs/screenshots/cybercab.jpg)](docs/screenshots/cybercab.jpg) | [![A satellite over the port](docs/screenshots/starlink.jpg)](docs/screenshots/starlink.jpg) |

## Build and contribute

- [Developer guide](docs/development.md) covers the scene, Blender assets, checks, films and hosting.
- [Contributing](CONTRIBUTING.md) explains how to test a change and what to include in a pull request.
- [Asset credits](public/notices/credits.txt) and [third-party licenses](public/notices/) identify the artwork, fonts and libraries.

[![The Omarchy City skyline at dusk](docs/screenshots/skyline.jpg)](docs/screenshots/skyline.jpg)

Built by [devsec_ai](https://x.com/devsec_ai) · [Project page](https://devsecai.sh/app/circuit-city) · [MIT License](LICENSE)

This is an independent, fictional interpretation of the hardware, systems and vehicles shown. Product names belong to their respective owners. Third-party materials retain their own licenses.
