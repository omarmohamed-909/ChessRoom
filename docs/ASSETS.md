# Asset provenance

The checked-in runtime uses ten Meshopt-compressed GLBs wrapped in gzip. After exporting from Blender, run `npm run models:pack` to validate scene names and animation counts and regenerate `apps/web/public/models/*.glb.gz`. Run `npm run covers:pack` after rendering the four arena PNGs to refresh `art/previews/*.webp`. A normal build uses the packed files directly. Blender backups, raw exports and full-resolution PNGs stay local.

The lobby preloads the first arena in the current playlist. Round standings prepare the next scene. The browser shares model bytes across views, and each renderer owns its own mutable scene.

The studio preview and online match attach the same look to Bolt's Helmet node. The default skin uses the original antennae. Wardrobe drag and the two rotation buttons are available independently of automatic motion. When WebGL is unavailable the interface keeps its SVG previews.

The home orbit, lobby, wardrobe turntable, podium and six Bolt accessories are authored in Blender 5.3.1. Source projects and locally rendered Cycles stills live in `art/studio`. The GLBs under `apps/web/public/models` include the sets and moving props. The client dresses and animates the cast using room colors, saved skins, ready states and final ranks. The four arena cards use the existing Blender renders through Next Image.

To rebuild, export Bolt first, then run `blender -b --factory-startup --python-exit-code 1 -P art/studio/build.py -- looks` followed by the same command with `home`, `wardrobe`, `lobby` and `podium`. Each run replaces the selected assets. Preserve manual edits separately.

Volt Foundry, Solar Vault and Moon Garden are original Blender 5.3 scenes. The editable projects and Cycles stills are in `art/arenas`. The corresponding GLBs in `apps/web/public/models` contain scenery and reusable geometry. Live pickups, dock, danger indicators, symbols and safe bounds follow the room clock and snapshots. The staged Blender previews illustrate one moment and are excluded from game downloads.

To rebuild a scene, run `blender -b --factory-startup --python-exit-code 1 -P art/arenas/build.py -- batteries` from the root. Substitute `doors` or `zone` for the other scenes. Requires the exported Bolt GLB and the shared primitives in `art/geometry.py`. Back up manual edits first, as this overwrites the selected blend, GLB and PNG.

- Skyfall at `/playground/tiles` was built in Blender 5.3.1 using original geometry and materials. `art/skyfall/Skyfall.blend` includes a staged collapse with Bolt at frame 20. The game instances the single Cartridge from `apps/web/public/models/skyfall.glb.gz` 96 times and drives it with the shared tile rules. The game uses real-time lights, while the still uses Cycles and compositor glow.
- Rebuild from the root with `blender -b --factory-startup --python-exit-code 1 -P art/skyfall/build.py` after exporting Bolt. This overwrites Skyfall.blend, skyfall.glb and skyfall.png. Keep manual edits in a separate copy.

The character vector, scene compositions, floor tiles, battery/door graphics, logo, visual effects, share cards, and synthesized sound/music were authored procedurally in this repository. They do not depend on downloaded game art, remote font CDNs, or an image-generation service.

- Character SVG: `Avatar` component; matching Phaser geometry in `GameBoard`.
- The solo `/playground` route uses Bolt, an original articulated character created in Blender 5.3.1. The editable scene, 16-frame run cycle and studio render live in `art/bolt`. Three.js loads `apps/web/public/models/bolt.glb.gz` with the animated joints and material colors. The arena is procedural.
- To regenerate the initial Bolt assets from the repository root, run `blender -b --factory-startup --python-exit-code 1 -P art/bolt/build.py`. This replaces the blend, GLB and PNG files. Save manual edits separately before rebuilding. For manual exports select Bolt and its descendants, enable Apply Modifiers and export scene animation as glTF Binary with Selected Objects.
- Landing dash illustration and miniature arenas use the DashScene and Art components.
- UI icons: `lucide-react`, ISC license; retain its distributed license.
- Emoji and universal symbols: rendered by the visitor's system fonts.
- Cairo and Space Grotesk variable fonts are bundled locally through Fontsource under the SIL Open Font License 1.1. Both notices ship in apps/web/public/licenses.
- Frameworks and libraries retain their respective upstream licenses through npm packages.

Future purchased or commissioned art/audio must have documented commercial usage rights here before inclusion. Keep silhouettes, collision size, player-color visibility and warning contrast consistent across cosmetics.

