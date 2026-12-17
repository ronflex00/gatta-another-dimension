"""Foot curves from two in-game recordings (before / after), as one PNG.

    RAW=a.json node tools/record-avatar-motion.mjs avant ...   (and the same for "apres")
    python3 tools/plot-feet.py raw-avant.json raw-apres.json out.png

Rows: sole height (walk and run, seen from the back), sole drift on the ground per segment, and the
lateral gap between the two feet (walk and run, back view: the motion is along -Z, so the lateral axis
is X; a negative gap means a foot crossed the midline).
"""
import json
import math
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

BEFORE, AFTER = "#257de0", "#f47230"  # categorical slots 1 and 2 (validated pair)
INK, INK2, GRID = "#191919", "#666666", "#e6e6e6"
GROUND = 0.01  # a sole point counts as on the ground within 1 cm of the segment's lowest one


def load(path):
    segs = {}
    for s in json.load(open(path)):
        segs.setdefault(s["seg"], []).append(s)
    return segs


def t0(seg):
    return [(s["t"] - seg[0]["t"]) / 1000 for s in seg]


def sole_height(seg, side):
    return [min(p[1] for p in s[side]) - s["root"][1] for s in seg]


def lateral_gap(seg):
    mid = lambda s, k: (s[k][0][0] + s[k][1][0]) / 2  # noqa: E731
    return [mid(s, "sr") - mid(s, "sl") for s in seg]


def ground_drift(seg):
    """largest horizontal travel of a sole point during one ground contact (m)"""
    lo = min(p[1] for s in seg for p in s["sl"] + s["sr"])
    worst = 0.0
    for side in ("sl", "sr"):
        for j in (0, 1):
            start = prev = None
            for s in seg:
                p = s[side][j]
                if prev and math.hypot(p[0] - prev[0], p[2] - prev[2]) > 0.5:
                    start = None  # a teleport (the shot is set up at the court), not a slide
                prev = p
                if p[1] < lo + GROUND:
                    start = start or p
                    worst = max(worst, math.hypot(p[0] - start[0], p[2] - start[2]))
                else:
                    start = None
    return worst


def style(ax, title, ylabel):
    ax.set_title(title, loc="left", fontsize=11, color=INK)
    ax.set_ylabel(ylabel, color=INK2, fontsize=9)
    ax.tick_params(colors=INK2, labelsize=8)
    ax.grid(axis="y", color=GRID, linewidth=0.8)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color(GRID)


def main(before_path, after_path, out):
    a, b = load(before_path), load(after_path)
    fig, axes = plt.subplots(3, 2, figsize=(13, 11), constrained_layout=True)
    fig.suptitle("Pieds en jeu — avant (étape 2) / après (étape 3)", fontsize=14, color=INK, x=0.01, ha="left")

    for col, name in enumerate(("walk-back", "run-back")):
        ax = axes[0][col]
        ax.axhspan(-1, 1, color="#efefef", zorder=0)
        ax.axhline(0, color=INK2, linewidth=0.8)
        for segs, color, label in ((a, BEFORE, "avant"), (b, AFTER, "après")):
            seg = segs[name]
            ax.plot(t0(seg), [h * 100 for h in sole_height(seg, "sl")], color=color, linewidth=2, label=label)
        style(ax, f"Hauteur de la semelle gauche — {'marche' if col == 0 else 'course'}", "cm au-dessus du sol")
        ax.set_xlabel("s", color=INK2, fontsize=9)
        ax.text(0.99, 0.02, "bande grise : ±1 cm — palier à ~2 cm : poussée sur la pointe, devant le pivot mesuré",
                transform=ax.transAxes, ha="right", fontsize=8, color=INK2)
        ax.legend(frameon=False, fontsize=9, loc="upper right")

    ax = axes[1][0]
    names = [n for n in b if n not in ("setup", "pause") and n in a]
    x = range(len(names))
    va = [ground_drift(a[n]) * 100 for n in names]
    vb = [ground_drift(b[n]) * 100 for n in names]
    w = 0.38
    ax.bar([i - w / 2 - 0.01 for i in x], va, w, color=BEFORE, label="avant")
    ax.bar([i + w / 2 + 0.01 for i in x], vb, w, color=AFTER, label="après")
    ax.axhline(1, color=INK2, linewidth=0.8, linestyle="--")
    ax.set_xticks(list(x))
    ax.set_xticklabels(names, rotation=60, ha="right", fontsize=8)
    style(ax, "Glissement d'une semelle posée (max par appui)", "cm")
    ax.text(len(names) - 0.5, 1.15, "1 cm", ha="right", fontsize=8, color=INK2)
    ax.legend(frameon=False, fontsize=9)
    for i, v in enumerate(vb):
        if v >= 1:
            ax.text(i + w / 2, v + 0.1, f"{v:.1f}", ha="center", fontsize=7, color=INK)

    ax = axes[1][1]
    va = [min(min(p[1] for p in s["sl"] + s["sr"]) - s["root"][1] for s in a[n]) * 100 for n in names]
    vb = [min(min(p[1] for p in s["sl"] + s["sr"]) - s["root"][1] for s in b[n]) * 100 for n in names]
    ax.bar([i - w / 2 - 0.01 for i in x], va, w, color=BEFORE, label="avant")
    ax.bar([i + w / 2 + 0.01 for i in x], vb, w, color=AFTER, label="après")
    ax.axhspan(-1, 1, color="#efefef", zorder=0)
    ax.axhline(0, color=INK2, linewidth=0.8)
    ax.set_xticks(list(x))
    ax.set_xticklabels(names, rotation=60, ha="right", fontsize=8)
    style(ax, "Point de semelle le plus bas par segment (négatif = dans le sol)", "cm")
    ax.text(0.99, 0.02, "bande grise : ±1 cm", transform=ax.transAxes, ha="right", fontsize=8, color=INK2)
    ax.legend(frameon=False, fontsize=9)

    for col, name in enumerate(("walk-back", "run-back")):
        ax = axes[2][col]
        ax.axhline(0, color=INK2, linewidth=0.8)
        for segs, color, label in ((a, BEFORE, "avant"), (b, AFTER, "après")):
            seg = segs[name]
            g = [v * 100 for v in lateral_gap(seg)]
            ax.plot(t0(seg), g, color=color, linewidth=2, label=f"{label} (min {min(g):.1f} cm)")
        style(ax, f"Écart latéral entre les pieds — {'marche' if col == 0 else 'course'}", "cm (droite − gauche)")
        ax.set_xlabel("s", color=INK2, fontsize=9)
        ax.text(0.99, 0.03, "sous 0 : un pied passe la ligne médiane", transform=ax.transAxes, ha="right", fontsize=8, color=INK2)
        ax.legend(frameon=False, fontsize=9, loc="upper right")

    fig.savefig(out, dpi=110, facecolor="white")


if __name__ == "__main__":
    main(*sys.argv[1:4])
