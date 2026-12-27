import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { unpack } from '../apps/web/src/lib/models';
import { readFile } from 'node:fs/promises';
import { expect, it, vi, afterEach } from 'vitest';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  ImageLoader,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PointLight,
  Scene,
  Vector3,
} from 'three';
import { particles } from '../apps/web/src/components/arenaEffects';
import { ballot, buildWorld } from '../apps/web/src/components/arenaWorlds';
import { botLabelY, startOffset } from '../apps/web/src/components/onlineArena';
import { createRoom } from '../apps/server/src/engine';
import { makePlayer, safeZone, snapshot, type GameKind } from '../packages/shared/src/index';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('stacks nearby bot names without moving the player label or flickering at the boundary', () => {
  const placed = [{ x: 4000, y: 5000 }];
  const first = botLabelY(4100, 5000, placed, false);
  expect(first).toBeLessThan(4500);
  expect(botLabelY(5300, 5000, placed, true)).toBe(first);
  expect(botLabelY(5500, 5000, placed, true)).toBe(5000);
  placed.push({ x: 4100, y: first });
  expect(botLabelY(4200, 5000, placed, false)).toBeLessThan(first - 500);
  expect(placed[0].y).toBe(5000);
  expect(botLabelY(4100, 500, [{ x: 4000, y: 500 }], false)).toBeGreaterThanOrEqual(310);
});

async function arena(kind: GameKind) {
  const model = kind === 'tiles' ? 'skyfall' : kind;
  const bytes = await readFile('apps/web/public/models/' + model + '.glb.gz');
  const asset = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(await unpack(Uint8Array.from(bytes).buffer), '');
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => ({ fillText: vi.fn() }) }),
  });
  vi.spyOn(ImageLoader.prototype, 'load').mockImplementation((_url, loaded) => {
    const image = {} as HTMLImageElement;
    loaded?.(image);
    return image;
  });
  const result = buildWorld(kind, asset.scene);
  const room = createRoom('ABCDEF', 'a', 'First', 'classic', 0);
  room.game = kind;
  room.phase = 'playing';
  const state = snapshot(room, 0);
  return {
    ...result,
    scenery: result.world,
    world: result.world.getObjectByName('Gameplay')!,
    state,
    draw: (serverNow: number) => result.update({ serverNow, state, playerId: 'a', reduced: true }),
  };
}

it('fans out six overlapping door spawns without changing physical positions', () => {
  const players = Array.from({ length: 6 }, (_, i) => ({
    ...makePlayer(String(i), 'Player', i, 'classic', 0),
    playing: true,
    x: 6,
    y: 6.8,
  }));
  const offsets = players.map((p) => startOffset(p, players));
  expect(new Set(offsets).size).toBe(6);
  expect(players.every((p) => p.x === 6)).toBe(true);
  players[0].y = 1.5;
  expect(startOffset(players[0], players)).toBe(0);
});

it('uses the current viewer stage and responds to symbol swaps', async () => {
  const { world, state, draw } = await arena('doors');
  state.doors = [
    { clue: null, symbols: [0, 1, 2] },
    { clue: 3, symbols: [3, 4, 5] },
  ];
  state.players[0].doorStage = 1;
  const gates = world.children.filter((o) => o instanceof Mesh && o.material.map) as Mesh[];
  const symbols = () => gates.map((g) => Math.round(g.geometry.attributes.uv.getX(0) * 6));
  draw(0);
  expect(symbols()).toEqual([3, 4, 5]);
  state.doors[1].symbols = [5, 3, 4];
  draw(1500);
  expect(symbols()).toEqual([5, 3, 4]);
});

it('shows only active batteries and moves the deposit bay on schedule', async () => {
  const { world, state, draw } = await arena('batteries');
  state.batteries = [{ id: 0, active: true, value: 2, x: 1, y: 1, respawnAt: 0 }];
  draw(0);
  const layer = world.children.find(
    (o) => o instanceof InstancedMesh && o.instanceColor,
  ) as InstancedMesh;
  const bay = world.children.find((o) => o instanceof Mesh && o.material.opacity === 0.27)!;
  expect(layer.count).toBe(1);
  expect(bay.position.x).toBe(-3);
  state.batteries[0].active = false;
  draw(12000);
  expect(layer.count).toBe(0);
  expect(bay.position.x).toBe(3);
});

it('keeps the lake boundary aligned with the safe zone as it shrinks', async () => {
  const { world, draw } = await arena('zone');
  const edge = world.children.find(
    (o) => o instanceof Mesh && o.material.color.getHex() === 0x70ff9d,
  )!;
  for (const ms of [0, 8100, 22000, 30000]) {
    draw(ms);
    const zone = safeZone(ms, 0);
    expect(edge.position.x).toBeCloseTo(zone.x - 6 - zone.halfWidth);
    expect(edge.scale.y).toBeCloseTo(zone.halfHeight * 2);
  }
});

it('uses the same pads for the live position and the server reveal, then clears the arena', async () => {
  const { state, draw, world } = await arena('zone');
  const scene = new Scene();
  const update = ballot(scene);
  const pads = scene.children[0];
  const lights = pads.children.filter((child): child is PointLight => child instanceof PointLight);
  expect(lights).toHaveLength(2);
  const render = () => {
    draw(0);
    update({ state, playerId: 'a', reduced: true, serverNow: 0 });
  };
  Object.assign(state.players[0], { playing: true, eligible: true, alive: true, x: 2, y: 4 });
  state.phase = 'vote';
  render();
  expect(world.visible).toBe(false);
  expect(lights[0].intensity).toBeGreaterThan(lights[1].intensity);
  state.phase = 'reveal';
  state.vote = { counts: [1, 2], selected: 1, minority: ['a'], tied: false };
  render();
  expect(pads.visible).toBe(true);
  expect(lights[1].intensity).toBeGreaterThan(lights[0].intensity);
  state.phase = 'playing';
  render();
  expect(pads.visible).toBe(false);
  expect(world.visible).toBe(true);
});

it('emits once per pickup or deposit and clears trails and trap shake on reduced motion', async () => {
  const { state } = await arena('batteries');
  const scene = new Scene();
  const fx = particles(scene);
  const sparks = scene.children[0] as InstancedMesh;
  fx.draw(state, 0, 'a', false);
  const pickup = structuredClone(state);
  pickup.players[0].carried = [1];
  fx.draw(pickup, 100, 'a', false);
  fx.draw(structuredClone(pickup), 120, 'a', false);
  expect(sparks.count).toBe(12);
  const deposit = structuredClone(state);
  deposit.players[0].feedback = { kind: 'deposit', at: 600, value: 1 };
  fx.draw(deposit, 600, 'a', false);
  expect(sparks.count).toBe(24);
  const trap = structuredClone(deposit);
  trap.players[0].trapUntil = 1900;
  fx.trail(new Vector3(), 700, 0);
  expect(fx.draw(trap, 700, 'a', false)).not.toBe(0);
  expect(sparks.count).toBe(26);
  expect(fx.draw(trap, 701, 'a', true)).toBe(0);
  expect(sparks.count).toBe(0);
});

it.each(['tiles', 'batteries', 'doors', 'zone'] as const)(
  'projects %s detail onto batched paving only',
  async (kind) => {
    const { scenery } = await arena(kind);
    const floors = scenery.children.filter(
      (node): node is InstancedMesh => node instanceof InstancedMesh && !!node.material.map,
    );
    expect(floors.length).toBe(kind === 'tiles' ? 1 : 2);
    const maps = new Set(floors.map((f) => (f.material as MeshStandardMaterial).map));
    expect(maps.size).toBe(1);
    expect([...maps][0]).not.toHaveProperty('isDataTexture', true);
    for (const panel of floors) {
      const uv = panel.geometry.getAttribute('uv');
      expect(uv.count).toBe(panel.geometry.getAttribute('position').count);
      for (const v of uv.array) if (!(v >= 0 && v <= 1)) throw Error('Invalid surface UV');
    }
  },
);

it('batches simultaneous tile pulses, caps them and clears the batch on reduced motion', async () => {
  const { state } = await arena('tiles');
  const scene = new Scene();
  const fx = particles(scene);
  const batch = scene.children.find(
    (node) => node instanceof Mesh && !(node instanceof InstancedMesh),
  ) as Mesh;
  state.tiles = Array.from({ length: 20 }, (_, i) => ({
    x: i % 12,
    y: Math.floor(i / 12),
    fallsAt: 100,
  }));
  fx.draw(state, 0, 'a', true);
  expect(batch.material).toHaveProperty('map', null);
  fx.draw(state, 120, 'a', false);
  expect(batch.visible).toBe(true);
  expect(batch.geometry.drawRange.count).toBe(12 * 6);
  fx.draw(state, 200, 'a', true);
  fx.draw(state, 210, 'a', false);
  expect(batch.visible).toBe(false);
});

it('keeps a door pulse at the gate after teleport and expires it without replay', async () => {
  const { state } = await arena('doors');
  const scene = new Scene();
  const fx = particles(scene);
  const batch = scene.children.find(
    (node) => node instanceof Mesh && !(node instanceof InstancedMesh),
  ) as Mesh;
  Object.assign(state.players[0], { x: 9, y: 1.8, playing: true });
  fx.draw(state, 0, 'a', false);
  const reset = structuredClone(state);
  Object.assign(reset.players[0], {
    x: 6,
    y: 6.8,
    feedback: { kind: 'correctDoor', value: 1, at: 80 },
  });
  fx.draw(reset, 100, 'a', false);
  expect(batch.visible).toBe(true);
  const pos = batch.geometry.getAttribute('position');
  expect((pos.getX(0) + pos.getX(1)) / 2).toBeCloseTo(3);
  fx.draw(structuredClone(reset), 600, 'a', false);
  expect(batch.visible).toBe(false);
});

it.each(['classic','comet','polar','pulse'] as const)('limits %s dash sparks at high refresh rates and clears the batch between rounds', async (trail) => {
  const { state } = await arena('tiles');
  const scene = new Scene();
  const fx = particles(scene);
  const sparks = scene.children.find((node) => node instanceof InstancedMesh) as InstancedMesh;
  const origin = new Vector3();
  fx.draw(state, 0, 'a', false);
  for (let t = 0; t < 150; t += 5) fx.trail(origin, t, 0, trail, 1, 0);
  fx.draw(state, 150, 'a', false);
  expect(sparks.count).toBe(10);
  fx.draw({ ...state, round: state.round + 1 }, 155, 'a', false);
  expect(sparks.count).toBe(0);
});
