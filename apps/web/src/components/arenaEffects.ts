import * as T from 'three';
import { COLORS, type Snapshot } from '@chaos/shared';

export function expression(kind: 'happy' | 'fall' | 'dash') {
  const group = new T.Group();
  const glow = new T.MeshBasicMaterial({
    color: kind === 'dash' ? 0xffed74 : 0x89ffff,
    toneMapped: false,
  });
  for (const s of [-1, 1]) {
    if (kind === 'fall') {
      const circle = new T.Mesh(new T.RingGeometry(0.052, 0.088, 24), glow);
      circle.position.set(0.155 * s, 0.014, 0.484);
      group.add(circle);
    } else {
      for (const edge of [-1, 1]) {
        const line = new T.Mesh(new T.BoxGeometry(0.113, 0.036, 0.015), glow);
        line.position.set(0.155 * s + 0.035 * edge, 0.013, 0.484);
        line.rotation.z = kind === 'happy' ? -edge * 0.84 : s * 0.49;
        group.add(line);
      }
    }
  }
  if (kind === 'fall') {
    const lip = new T.Mesh(new T.BoxGeometry(0.098, 0.025, 0.015), glow);
    lip.position.set(0, -0.087, 0.485);
    group.add(lip);
  }
  return group;
}

type Burst = {
  origin: T.Vector3;
  velocity: T.Vector3;
  start: number;
  life: number;
  color: T.Color;
};
export function particles(scene: T.Scene) {
  const pool: Burst[] = [];
  const sparks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({ toneMapped: false }),
    192,
  );
  sparks.frustumCulled = false;
  sparks.count = 0;
  scene.add(sparks);
  let last: Snapshot | undefined,
    shake = 0,
    cursor = 0;
  const matrix = new T.Matrix4();
  const colors = COLORS.map((c) => new T.Color(c));
  const gold = new T.Color(0xffc331),
    green = new T.Color(0xbfff5f);
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.setColorAt(0, green);
  sparks.instanceColor!.setUsage(T.DynamicDrawUsage);
  const position = new T.Vector3();
  function emit(origin: T.Vector3, now: number, color: T.Color, amount: number, life: number) {
    for (let i = 0; i < amount; i++) {
      const a = (2 * Math.PI * i) / amount + now * 0.01;
      const speed = amount > 3 ? 1.6 + Math.random() * 1.5 : 0.81;
      pool[cursor] = {
        origin: origin.clone(),
        start: now,
        life,
        color,
        velocity: new T.Vector3(Math.cos(a) * speed, 1 + Math.random() * 2, Math.sin(a) * speed),
      };
      cursor = (cursor + 1) % sparks.instanceMatrix.count;
    }
  }
  return {
    trail(origin: T.Vector3, time: number, color: number) {
      position.copy(origin);
      position.y += 0.19;
      emit(position, time, colors[color], 2, 205);
    },
    draw(state: Snapshot, now: number, me: string, reduced: boolean) {
      if (
        reduced ||
        last?.matchId !== state.matchId ||
        last?.round !== state.round ||
        last?.phase !== state.phase
      ) {
        pool.length = cursor = shake = 0;
      } else if (last && state !== last && state.phase === 'playing') {
        if (state.game === 'batteries')
          for (const p of state.players) {
            const prior = last.players.find((old) => old.id === p.id);
            if (!prior) continue;
            const deposited =
              p.feedback?.kind === 'deposit' && p.feedback.at !== prior.feedback?.at;
            if (p.carried.length > prior.carried.length || deposited) {
              position.set(p.x - 6, 0.6, p.y - 4);
              emit(
                position,
                now,
                deposited || p.carried.at(-1) === 2 ? gold : green,
                deposited ? 24 : 12,
                deposited ? 540 : 365,
              );
            }
            if (p.id === me && p.trapUntil > prior.trapUntil) shake = now + 150;
          }
      }
      if (!reduced && state.game === 'tiles' && state.phase === 'playing') {
        const p = state.players.find((p) => p.id === me && p.playing);
        if (p)
          for (const tile of state.tiles) {
            if (
              tile.fallsAt <= now &&
              now - tile.fallsAt < 130 &&
              Math.hypot(tile.x + 0.5 - p.x, tile.y + 0.5 - p.y) < 2.25
            )
              shake = Math.max(shake, tile.fallsAt + 130);
          }
      }
      last = state;
      sparks.count = 0;
      for (const part of pool) {
        const age = Math.max(0, now - part.start),
          u = age / part.life;
        if (u >= 1) continue;
        const size = 0.064 * (1 - u);
        position.copy(part.origin).addScaledVector(part.velocity, age / 1000);
        position.y -= 4.9 * (age / 1000) ** 2;
        sparks.setMatrixAt(sparks.count, matrix.makeScale(size, size, size).setPosition(position));
        sparks.setColorAt(sparks.count++, part.color);
      }
      if (sparks.count > 0) {
        sparks.instanceMatrix.clearUpdateRanges();
        sparks.instanceMatrix.addUpdateRange(0, sparks.count * 16);
        sparks.instanceMatrix.needsUpdate = true;
        if (sparks.instanceColor) {
          sparks.instanceColor.clearUpdateRanges();
          sparks.instanceColor.addUpdateRange(0, sparks.count * 3);
          sparks.instanceColor.needsUpdate = true;
        }
      }
      return reduced
        ? 0
        : T.MathUtils.clamp((shake - now) / 150, 0, 1) * 0.059 * Math.sin(now * 0.126);
    },
  };
}
