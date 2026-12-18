"""Curves of an idle recording (tools/record-idle.mjs), before and after, one place.
   python3 tools/plot-idle.py <before.json> <after.json> <place> <out.png> [scenario]"""
import json, sys
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

before, after, place, out = sys.argv[1:5]
what = sys.argv[5] if len(sys.argv) > 5 else 'après une marche'
INK, SUB, GRID = '#1a1a1a', '#5b5b5b', '#e6e6e6'
BLUE, ORANGE = '#2a6fdb', '#d9822b'
fig, axes = plt.subplots(4, 2, figsize=(13, 10), sharex=True)
for col, (path, title) in enumerate([(before, 'avant'), (after, 'après')]):
    S = json.load(open(path))[place]['samples']
    t = [s['t'] for s in S]
    b0 = S[0]['body']
    ax = axes[0][col]
    ax.plot(t, [1000 * (s['body'][0] - S[-1]['body'][0]) for s in S], color=BLUE, lw=1.5, label='x')
    ax.plot(t, [1000 * (s['body'][2] - S[-1]['body'][2]) for s in S], color=ORANGE, lw=1.5, label='z')
    ax.set_ylabel('capsule x, z\n− position finale (mm)')
    ax.set_title(f'{title} — {place}', color=INK, loc='left')
    ax.set_ylim(-60, 60)
    ax = axes[1][col]
    ax.plot(t, [1000 * s['body'][1] for s in S], color=BLUE, lw=1.5, label='capsule y')
    ax.plot(t, [1000 * s['rise'] for s in S], color=ORANGE, lw=1.5, label='rehausse avatar')
    ax.set_ylabel('hauteur (mm)')
    ax = axes[2][col]
    for k, (c, n) in enumerate([(BLUE, 'semelle G'), (ORANGE, 'semelle D')]):
        ax.plot(t, [1000 * min(s['soles'][k][0][1], s['soles'][k][1][1]) for s in S], color=c, lw=1.5, label=n)
    ax.set_ylabel('point bas semelle y (mm)')
    ax = axes[3][col]
    for k, (c, n) in enumerate([(BLUE, 'G'), (ORANGE, 'D')]):
        ax.plot(t, [100 * s['lock'][k]['slip'] for s in S], color=c, lw=1.5, label=f'glissement {n} (cm)')
        steps = [s['t'] for i, s in enumerate(S) if i and s['lock'][k]['step'] and not S[i - 1]['lock'][k]['step']]
        for x in steps: ax.axvline(x, color=c, lw=1, ls='--')
    ax.axhline(6, color=SUB, lw=1, ls=':')
    ax.text(t[-1], 6.2, 'seuil de pas 6 cm', color=SUB, ha='right', fontsize=8)
    ax.plot(t, [10 * s['speed'] for s in S], color=SUB, lw=1, label='vitesse ×10 (m/s)')
    ax.set_ylabel('glissement / vitesse')
    ax.set_xlabel('temps depuis le relâchement de la touche (s)')
for row in axes:
    for ax in row:
        ax.grid(color=GRID, lw=0.8); ax.tick_params(colors=SUB)
        for sp in ax.spines.values(): sp.set_color(GRID)
    row[0].legend(loc='upper right', fontsize=8, frameon=False)
fig.suptitle(f'Idle sans entrée {what} — pointillés : pas déclenchés', color=INK)
fig.tight_layout()
fig.savefig(out, dpi=110)
