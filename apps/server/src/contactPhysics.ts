import initJolt from 'jolt-physics';
import {
  CONFIG,
  PUSH_BODY_RADIUS,
  pushDrive,
  sameTeam,
  skate,
  type Player,
  type Room,
} from '../../../packages/shared/src/index.js';

const J = await initJolt();

// One synchronous scratch world for this server process. No per-room WASM heaps,
// listeners or retained player references. Every step replaces all six transforms,
// velocities and contact caches before running the solver.
function createSolver() {
  const settings = new J.JoltSettings();
  settings.mMaxBodies = 64;
  settings.mMaxBodyPairs = 128;
  settings.mMaxContactConstraints = 64;
  settings.mMaxWorkerThreads = 0;
  const pairs = new J.ObjectLayerPairFilterTable(1);
  pairs.EnableCollision(0, 0);
  const layers = new J.BroadPhaseLayerInterfaceTable(1, 1);
  const layer = new J.BroadPhaseLayer(0);
  layers.MapObjectToBroadPhaseLayer(0, layer);
  J.destroy(layer);
  settings.mObjectLayerPairFilter = pairs;
  settings.mBroadPhaseLayerInterface = layers;
  settings.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(
    layers,
    1,
    pairs,
    1,
  );
  const world = new J.JoltInterface(settings);
  J.destroy(settings);
  const system = world.GetPhysicsSystem();
  const bodies = system.GetBodyInterface();
  const zero = new J.Vec3(0, 0, 0);
  const position = new J.RVec3(0, 0, 0);
  const velocity = new J.Vec3(0, 0, 0);
  const rotation = new J.Quat(0, 0, 0, 1);
  system.SetGravity(zero);
  const shape = new J.SphereShape(PUSH_BODY_RADIUS);
  const options = new J.BodyCreationSettings(shape, position, rotation, J.EMotionType_Dynamic, 0);
  options.mAllowedDOFs = J.EAllowedDOFs_TranslationX | J.EAllowedDOFs_TranslationZ;
  options.mLinearDamping = 0;
  options.mFriction = 0;
  options.mAllowSleeping = false;
  const slots = Array.from({ length: CONFIG.maxPlayers }, () => {
    const body = bodies.CreateBody(options);
    const id = body.GetID();
    bodies.AddBody(id, J.EActivation_Activate);
    return { body, id, vx: 0, vy: 0, team: undefined as Player['team'] };
  });
  J.destroy(options);
  // Keep actual contact pairs across all substeps, including short glancing blows.
  const indices = new Map(slots.map(({ body }, i) => [J.getPointer(body), i]));
  const contacts = new Uint8Array(slots.length);
  const listener = new J.ContactListenerJS();
  // Reject friendly contacts before Jolt applies impulses. Bomb transfers,
  // dash interruption and eliminations all consume this same contact set.
  listener.OnContactValidate = (a: number, b: number) =>
    sameTeam(slots[indices.get(a)!], slots[indices.get(b)!])
      ? J.ValidateResult_RejectAllContactsForThisBodyPair
      : J.ValidateResult_AcceptAllContactsForThisBodyPair;
  listener.OnContactRemoved = () => {};
  listener.OnContactAdded = listener.OnContactPersisted = (a: number, b: number) => {
    const i = indices.get(a)!,
      j = indices.get(b)!;
    contacts[i] |= 1 << j;
    contacts[j] |= 1 << i;
  };
  system.SetContactListener(listener);
  return { world, slots, bodies, position, velocity, rotation, zero, contacts, listener };
}

let solver: ReturnType<typeof createSolver> | undefined;
export function spawnCircle(room: Room) {
  solver ??= createSolver();
  const playing = room.players.filter((p) => p.playing && p.eligible && p.alive);
  playing.forEach((p, i) => {
    const angle = Math.PI + (i * 2 * Math.PI) / playing.length;
    p.faceX = -Math.cos(angle);
    p.faceY = -Math.sin(angle);
    p.x = 6 - p.faceX * 2.28;
    p.y = 4 - p.faceY * 2.28;
    p.push = { x: 0, y: 0, hitAt: 0 };
  });
}

export function solveContacts(room: Room, live: Player[], now: number, seconds: number) {
  const { world, slots, bodies, position, velocity, rotation, zero, contacts } = (solver ??=
    createSolver());
  contacts.fill(0);
  const skating = room.game === 'ice';
  const ice = skating || (room.game === 'push' && room.vote?.selected === 1);
  const dt = Math.min(0.05, Math.max(0, seconds));
  for (let i = 0; i < slots.length; i++) {
    const { body, id } = slots[i];
    const p = live[i];
    slots[i].team = p?.team;
    if (p) {
      const motion = (p.push ??= { x: 0, y: 0, hitAt: 0 });
      const dash = now < p.dashUntil;
      if (dash) delete motion.by;
      const input = p.connected && now - p.inputAt <= CONFIG.inputTtl ? p.input : { x: 0, y: 0 };
      if (!dash && (input.x || input.y)) {
        p.faceX = input.x;
        p.faceY = input.y;
      }
      // An unopposed dash brakes at its end. A transferred impulse keeps sliding.
      if (!dash && p.dashSteppedAt !== undefined) {
        if (!skating) motion.x = motion.y = 0;
        delete p.dashSteppedAt;
      }
      const v = skating ? skate(motion, dash ? { x: p.dashX, y: p.dashY } : input, dt, dash) : pushDrive(
        motion,
        dash ? { x: p.dashX, y: p.dashY } : input,
        dt,
        ice,
        dash,
        room.bomb?.holder === p.color,
      );
      motion.x = v.x;
      motion.y = v.y;
      slots[i].vx = v.x;
      slots[i].vy = v.y;
      velocity.Set(v.x, 0, v.y);
      position.Set(p.x, 0, p.y);
      body.SetRestitution(ice ? 0.48 : 0.92);
    } else {
      position.Set(-20 - i * 2, 0, 0);
      velocity.Set(0, 0, 0);
    }
    bodies.SetPositionRotationAndVelocity(id, position, rotation, velocity, zero);
    bodies.InvalidateContactCache(id);
  }
  if (dt > 0) world.Step(dt, Math.ceil(dt * 60));
  return solver;
}
