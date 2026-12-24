from backend.compare import compareSolvers
from backend.scramble import scrambleCube

# Reproducible benchmark cases across all 4 supported cube sizes
DEFAULT_CASES = [
    (2, 2, 101),
    (2, 3, 102),
    (3, 2, 201),
    (3, 3, 202),
    (4, 2, 301),
    (5, 2, 401),
]


# Run BFS, DFS, and Reverse on each benchmark case and collect summary rows
def runBenchmarks(cases=None, maxSeconds=5.0, maxStates=50000):
    testCases = DEFAULT_CASES if cases is None else cases
    rows = []

    for size, length, seed in testCases:
        cube, scramble = scrambleCube(size, length=length, seed=seed)
        report = compareSolvers(
            cube,
            historyMoves=scramble,
            maxDepth=length,
            maxSeconds=maxSeconds,
            maxStates=maxStates,
        )

        for item in report["summary"]:
            rows.append({
                "size": size,
                "scrambleLength": length,
                "scramble": " ".join(scramble),
                "method": item["method"],
                "status": item["status"],
                "moveCount": item["moveCount"],
                "explored": item["explored"],
                "seconds": item["seconds"],
            })

    return rows


# Format benchmark rows into a clean Markdown table
def formatBenchmarkTable(rows):
    lines = [
        "| Cube | Scramble | Method | Status | Moves | Explored | Time (ms) |",
        "| --- | --- | --- | --- | ---: | ---: | ---: |",
    ]

    for row in rows:
        timeMs = row["seconds"] * 1000
        lines.append(
            f"| {row['size']}x{row['size']} "
            f"| {row['scrambleLength']} ({row['scramble']}) "
            f"| {row['method'].upper()} "
            f"| {row['status']} "
            f"| {row['moveCount']} "
            f"| {row['explored']} "
            f"| {timeMs:.2f} |"
        )

    return "\n".join(lines)


if __name__ == "__main__":
    benchmarkRows = runBenchmarks()
    assert len(benchmarkRows) == len(DEFAULT_CASES) * 3
    print(formatBenchmarkTable(benchmarkRows))
