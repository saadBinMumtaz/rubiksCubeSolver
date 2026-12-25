# Prebuild both 2x2 and 3x3 BFS pruning caches during deployment build
# so no user request ever pays the one-time table generation cost.
import time

from backend.dfs2x2 import get2x2Tables
from backend.dfs3x3 import getDfs3Tables
from backend.kociemba import getKociembaTables


def buildAllCaches():
    t0 = time.perf_counter()
    get2x2Tables()
    t2x2 = time.perf_counter() - t0
    print(f"2x2 pruning cache ready in {t2x2:.3f}s")

    t1 = time.perf_counter()
    getKociembaTables()
    t3x3 = time.perf_counter() - t1
    print(f"3x3 Kociemba pruning cache ready in {t3x3:.3f}s")

    t2 = time.perf_counter()
    getDfs3Tables()
    tDfs3 = time.perf_counter() - t2
    print(f"3x3 IDA* DFS pruning cache ready in {tDfs3:.3f}s")


if __name__ == "__main__":
    buildAllCaches()
