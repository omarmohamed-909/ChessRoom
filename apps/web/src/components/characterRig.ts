import * as T from 'three';
import { isHelmet, REWARDS, type Skin } from '@chaos/shared';
import { helmetLook } from './helmetLooks';

// Creature roots stand on the floor. Accessories use Bolt's helmet space.
export function characterRig(source: T.Group) {
  const group = new T.Group();
  const tint = new T.MeshStandardMaterial({ metalness: 0.08, roughness: 0.29 });
  let current: Skin | undefined;
  let body: T.Object3D | undefined;
  const joints: T.Object3D[] = [];
  return {
    group,
    pose(
      skin: Skin,
      color: string,
      time: number,
      moving: boolean,
      reduced: boolean,
      jump = 0,
      mood: 'idle' | 'dash' | 'surprise' | 'happy' = 'idle',
    ) {
      if (current !== skin) {
        current = skin;
        group.clear();
        joints.length = 0;
        if (isHelmet(skin)) {
          body = undefined;
          group.add(helmetLook(source, skin));
          return false;
        }
        body = source.children.find((child) => child.name === skin)?.clone();
        if (body) {
          group.add(body);
          body.traverse((part) => {
            if (part instanceof T.Mesh && /^Player[ _]tint$/.test(part.material.name))
              part.material = tint;
            if (/^(Wing|Flop|Tail|Tendril|Bloom|Step|Pupil|Glint)/.test(part.name)) {
              part.userData.rest = part.scale.y;
              joints.push(part);
            }
          });
        }
      }
      if (!body || skin in REWARDS) return false;
      tint.color.set(color);
      const t = reduced ? 0 : time;
      const stride = Math.sin(t * (moving ? 13 : 3));
      const hop = Math.abs(stride);
      body.position.y = jump;
      body.rotation.z = stride * 0.045;
      if (skin === 'bunny') body.position.y += hop ** 2 * (moving ? 0.28 : 0.095);
      if (skin === 'headphones' || skin === 'ninja')
        body.position.y += 0.055 + 0.09 * Math.sin(t * 3);
      if (skin === 'sprout') {
        body.scale.y = 1 + stride * 0.036;
        body.rotation.z = stride * (moving ? 0.18 : 0.09);
        body.position.y += moving ? hop * 0.09 : 0;
      }
      const eyeHeight =
        mood === 'surprise'
          ? 1.42
          : mood === 'dash'
            ? 0.45
            : mood === 'happy'
              ? 0.67
              : !reduced && t % 3.8 < 0.11
                ? 0.08
                : 1;
      let tentacle = 0;
      for (const part of joints) {
        const n = part.name;
        const side = n.endsWith('L') ? 1 : -1;
        if (n.startsWith('Wing'))
          part.rotation.y = side * (0.25 + Math.sin(t * (moving ? 16 : 7)) * 0.74);
        else if (n.startsWith('Flop')) part.rotation.z = side * (0.3 + stride * 0.22);
        else if (n.startsWith('Tail')) part.rotation.z = Math.sin(t * 4) * 0.52;
        else if (n.startsWith('Tendril'))
          part.rotation.z = Math.sin(t * 4 + tentacle++ * 0.82) * 0.32;
        else if (n.startsWith('Bloom')) part.rotation.z = stride * 0.37;
        else if (n.startsWith('Step')) part.rotation.x = moving ? side * stride * 0.66 : 0;
        else {
          part.scale.y = part.userData.rest * eyeHeight;
          part.rotation.z = mood === 'dash' ? Math.sign(part.position.x) * 0.46 : 0;
          if (n.startsWith('Glint')) part.visible = eyeHeight > 0.5;
        }
      }
      return true;
    },
  };
}
