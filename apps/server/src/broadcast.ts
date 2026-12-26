// Split each snapshot period in half to spread encoding and socket writes.
// Keep a room in the same half when other rooms come and go.
export function broadcastSchedule<T>(rate: number) {
  const groups = [new Set<T>(), new Set<T>()];
  const last: (number | undefined)[] = [];
  let step = 0;
  return {
    intervalMs: 1000 / (rate * groups.length),
    add(item: T) {
      const [a, b] = groups;
      (a.size <= b.size ? a : b).add(item);
    },
    remove(item: T) {
      for (const group of groups) group.delete(item);
    },
    next(now = Date.now()) {
      const index = step % groups.length;
      const group = groups[index];
      const gapMs = now - (last[index] ?? now);
      last[index] = now;
      const heartbeat = step < groups.length;
      step = (step + 1) % (rate * groups.length);
      return { group, heartbeat, gapMs };
    },
  };
}
