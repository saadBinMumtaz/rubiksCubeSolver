# Shared guided-replay sampler (<= ~60 key moments) and real per-depth stats tracker.

MAX_KEY_STEPS = 60


class DepthStatsTracker:
    """Tracks exact per-depth counts (generated, duplicates, pruned) during a solve."""

    def __init__(self):
        self._byDepth = {}

    def _bucket(self, depth):
        d = int(depth)
        entry = self._byDepth.get(d)
        if entry is None:
            entry = {"depth": d, "generated": 0, "duplicates": 0, "pruned": 0}
            self._byDepth[d] = entry
        return entry

    def recordGenerated(self, depth, count=1):
        self._bucket(depth)["generated"] += count

    def recordDuplicate(self, depth, count=1):
        self._bucket(depth)["duplicates"] += count

    def recordPruned(self, depth, count=1):
        self._bucket(depth)["pruned"] += count

    def toList(self):
        return [self._byDepth[d] for d in sorted(self._byDepth.keys())]

    def totals(self):
        gen = 0
        dup = 0
        prn = 0
        for row in self._byDepth.values():
            gen += row["generated"]
            dup += row["duplicates"]
            prn += row["pruned"]
        return {"generated": gen, "duplicates": dup, "pruned": prn}


def renumberEvents(events):
    for idx, ev in enumerate(events):
        ev["step"] = idx + 1
    return events


def capKeyEvents(events, maxSteps=MAX_KEY_STEPS):
    """Trim non-milestone sample events first if events exceed maxSteps, preserving start & end."""
    if len(events) <= maxSteps:
        return renumberEvents(events)

    # Always keep index 0 and the final event; prefer keeping important milestones
    mustKeep = {0, len(events) - 1}
    important = {"start", "new_depth", "meet", "phase1_done", "solved"}

    kept = []
    for idx, ev in enumerate(events):
        if idx in mustKeep or ev.get("milestone") in important:
            kept.append((idx, ev))

    if len(kept) < maxSteps:
        keptSet = {idx for idx, _ in kept}
        remaining = maxSteps - len(kept)
        extras = [(idx, ev) for idx, ev in enumerate(events) if idx not in keptSet]
        if len(extras) <= remaining:
            kept.extend(extras)
        else:
            # Evenly sample extras across the search timeline
            step = len(extras) / remaining
            for i in range(remaining):
                kept.append(extras[int(i * step)])

    kept.sort(key=lambda pair: pair[0])
    trimmed = [ev for _, ev in kept[:maxSteps]]
    if trimmed[-1] is not events[-1]:
        trimmed[-1] = events[-1]
    return renumberEvents(trimmed)
