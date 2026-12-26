import * as T from 'three';
import { COLORS, type Snapshot, type Trail } from '@chaos/shared';
import { trailColors } from './characters';
import { arenaPulses } from './arenaPulses';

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
  const trailAt = new Float64Array(COLORS.length).fill(-Infinity);
  let previousTime = 0;
  const pool: Burst[] = [];
  let active = 0;
  const sparks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({ toneMapped: false }),
    192,
  );
  sparks.frustumCulled = false;
  sparks.count = 0;
  scene.add(sparks);
  const pulses = arenaPulses(scene);
  let last: Snapshot | undefined,
    particlesUntil = 0,
    shake = 0,
    cursor = 0;
  const matrix = new T.Matrix4();
  const colors = COLORS.map((c) => new T.Color(c));
  const pair = (palette: readonly string[]) => palette.map((c) => new T.Color(c));
  const trails = { comet: pair(trailColors.comet), polar: pair(trailColors.polar), pulse: pair(trailColors.pulse) };
  const gold = new T.Color(0xffc331),
    green = new T.Color(0xbfff5f);
  sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  sparks.setColorAt(0, green);
  sparks.instanceColor!.setUsage(T.DynamicDrawUsage);
  const position = new T.Vector3();
  const dangerBurst = new T.Color(0xff5733), iceBurst = new T.Color(0x88faff);
  function emit(origin: T.Vector3, now: number, color: T.Color, amount: number, life: number, lift?: number) {
    particlesUntil = Math.max(particlesUntil, now + life);
    for (let i = 0; i < amount; i++) {
      const a = (2 * Math.PI * i) / amount + now * 0.01;
      const speed = amount > 3 ? 1.6 + Math.random() * 1.5 : 0.81;
      const part = (pool[cursor] ??= {
        origin: new T.Vector3(),
        velocity: new T.Vector3(),
        start: now,
        life,
        color,
      });
      part.origin.copy(origin);
      part.start = now;
      part.life = life;
      part.color = color;
      if (lift !== undefined) part.velocity.set(0, lift, 0);
      else part.velocity.set(Math.cos(a) * speed, 1 + Math.random() * 2, Math.sin(a) * speed);
      active = Math.max(active, cursor + 1);
      cursor = (cursor + 1) % sparks.instanceMatrix.count;
    }
  }
  return {
    trail(origin: T.Vector3, time: number, color: number, style: Trail = 'classic', dx = 0, dz = 1) {
      const gap = time - trailAt[color];
      if (gap < 30) return;
      const palette = style === 'classic' ? null : trails[style];
      if (gap > 180) pulses.emit(origin.x, origin.z, time, palette?.[0] ?? colors[color], 1.58, 285);
      trailAt[color] = time;
      position.copy(origin);
      position.y += 0.19;
      if (!palette) {
        emit(position, time, colors[color], 2, 205);
        return;
      }
      // The same two sparks as the base trail, arranged in local dash space.
      const spread = style === 'pulse' ? Math.sin(time * 0.036) * 0.28 : style === 'polar' ? 0.23 : 0.045;
      const wave = style === 'pulse' ? Math.cos(time * 0.036) : 0;
      for (let i = 0; i < 2; i++) {
        const offset = i ? spread : -spread;
        const tail = style === 'comet' && !i ? 0.36 : 0;
        position.set(origin.x - dz * offset - dx * tail, origin.y + 0.19, origin.z + dx * offset - dz * tail);
        const lift = style === 'polar' ? 0.94 : style === 'pulse' ? 1.6 + (i ? wave : -wave) : undefined;
        emit(position, time, palette[i], 1, 205, lift);
      }
    },
    draw(state: Snapshot, now: number, me: string, reduced: boolean) {
      if (
        reduced ||
        (state.game === 'push' && now < previousTime) ||
        (state.game === 'bomb' && now < previousTime - 60) ||
        last?.matchId !== state.matchId ||
        last?.round !== state.round ||
        last?.phase !== state.phase
      ) {
        active = cursor = shake = particlesUntil = 0;
        pulses.reset();
        trailAt.fill(-Infinity);
        if (!reduced && state.phase === 'reveal' && state.vote && last?.phase === 'vote')
          pulses.emit(
            state.vote.selected ? 3.15 : -3.15,
            -0.3,
            state.phaseStartedAt,
            state.vote.selected ? 0xbb8cff : 0xbaff57,
            4.4,
            600,
          );
      } else if (last && state !== last && state.phase === 'playing') {
        if (state.game !== 'tiles')
          for (const p of state.players) {
            const prior = last.players.find((old) => old.id === p.id);
            if (!prior) continue;
            if (p.feedback && p.feedback.at !== prior.feedback?.at &&
                ['coin', 'steal', 'checkpoint', 'scorched', 'lava', 'frozen'].includes(p.feedback.kind)) {
              const bad = p.feedback.kind === 'scorched' || p.feedback.kind === 'lava';
              const color = bad ? dangerBurst : state.game === 'ice' ? iceBurst :
                state.game === 'coins' ? gold : green;
              position.set((bad ? prior.x : p.x) - 6, 0.35, (bad ? prior.y : p.y) - 4);
              pulses.emit(position.x, position.z, now, color, bad ? 2.3 : 1.4, 350);
              emit(position, now, color, bad ? 10 : 5, 350);
            }
            if (state.game === 'push' && p.push?.hitAt && p.push.hitAt !== prior.push?.hitAt) {
              const attacker = state.players.find(q => q.color === p.push?.by);
              // One two-stage Effekseer burst at the contact point, in the existing batch.
              const struck = state.players.some(q => q.push?.by === p.color && q.push.hitAt === p.push?.hitAt);
              if (!struck || (attacker && attacker.color < p.color)) {
                const x = attacker ? (p.x + attacker.x) / 2 : p.x;
                const z = attacker ? (p.y + attacker.y) / 2 : p.y;
                position.set(x - 6, 0.48, z - 4);
                pulses.emit(position.x, position.z, p.push.hitAt, 0xfff1bb, 2.1, 220);
                pulses.emit(position.x, position.z, p.push.hitAt + 38, colors[p.color], 3.75, 460);
                emit(position, now, gold, 14, 345);
                emit(position, now, colors[p.color], 7, 435);
              }
              if (p.id === me) shake = now + 95;
            }
            if (state.game === 'push' && prior.alive && !p.alive && p.push) {
              pulses.emit(p.x - 6, p.y - 4, now, 0xff723b, 2.4, 355);
            }
            if (
              state.game === 'doors' &&
              (p.feedback?.kind === 'correctDoor' || p.feedback?.kind === 'wrongDoor') &&
              p.feedback.at !== prior.feedback?.at
            ) {
              // The server has already teleported the player to the start line.
              const gate = Math.round((prior.x - 6) / 3) * 3;
              if (prior.y < 3 && Math.abs(gate) <= 3)
                pulses.emit(
                  gate,
                  -2.45,
                  p.feedback.at,
                  p.feedback.kind === 'correctDoor' ? 0x5affc4 : 0xff484d,
                  2.4,
                  490,
                );
            }
            if (
              state.game === 'zone' &&
              p.id === me &&
              p.alive &&
              (p.outsideZoneSince == null) !== (prior.outsideZoneSince == null)
            )
              pulses.emit(
                p.x - 6,
                p.y - 4,
                now,
                p.outsideZoneSince == null ? 0x70ff9d : 0xff497d,
                1.75,
              );
            if (state.game !== 'batteries') continue;
            const deposited =
              p.feedback?.kind === 'deposit' && p.feedback.at !== prior.feedback?.at;
            if (p.carried.length > prior.carried.length || deposited) {
              position.set(p.x - 6, 0.6, p.y - 4);
              pulses.emit(
                position.x,
                position.z,
                now,
                deposited || p.carried.at(-1) === 2 ? gold : green,
                deposited ? 2.85 : 1.45,
                deposited ? 530 : 310,
              );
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
        for (const tile of state.tiles) {
          if (tile.fallsAt > previousTime && tile.fallsAt <= now && now - tile.fallsAt < 150)
            pulses.emit(tile.x - 5.5, tile.y - 3.5, tile.fallsAt, 0xff7329, 1.3, 280);
          if (
            p &&
            tile.fallsAt <= now &&
            now - tile.fallsAt < 130 &&
            Math.hypot(tile.x + 0.5 - p.x, tile.y + 0.5 - p.y) < 2.25
          )
            shake = Math.max(shake, tile.fallsAt + 130);
        }
      }
      if (!reduced && state.game === 'bomb' && state.bomb && state !== last) {
        const bomb = state.bomb;
        if (bomb.blastAt && bomb.blastAt !== last?.bomb?.blastAt && now - bomb.blastAt < 500) {
          const out = state.players.find(q => q.color === bomb.blastColor);
          if (out) {
            position.set(out.x - 6, 0.5, out.y - 4);
            pulses.emit(position.x, position.z, now, 0xff5836, 4.8, 550);
            pulses.emit(position.x, position.z, now, gold, 2.8, 305);
            emit(position, now, gold, 24, 440);
            emit(position, now, colors[out.color], 12, 525);
            if (out.id === me && state.endsAt > now) shake = now + 140;
          }
        } else if (bomb.holder !== last?.bomb?.holder && now >= previousTime) {
          const receiver = state.players.find(q => q.color === bomb.holder);
          if (receiver) pulses.emit(receiver.x - 6, receiver.y - 4, now, 0xff9954, 2.8, 320);
        }
      }
      last = state;
      previousTime = now;
      if (!reduced) pulses.draw(now);
      sparks.count = 0;
      if (now >= particlesUntil) active = cursor = 0;
      for (let i = 0; i < active; i++) {
        const part = pool[i];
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
