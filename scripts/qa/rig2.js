// Labelled close-ups of the suspension and the mounts (dev/rover-parts.html).
for (let i = 0; i < 60 && !window.__ok; i++) await sleep(250)
const susp = [1, 2, 25, 36, 18, 22, 44, 51, 53, 70, 71, 74, 80, 82, 86, 9, 13, 16, 20, 26, 30, 33, 37, 42, 45, 46, 54, 59, 66, 67, 76, 78, 60, 91, 92, 77, 50, 81, 83, 88, 94, 61, 62, 29, 85, 52, 17, 89, 93, 96, 75]
const wheels = [8, 19, 35, 5, 38, 31, 11, 7, 10, 24, 48, 15, 23, 64, 6, 14, 32]
only([...susp, ...wheels]); look([0.05, -0.9, 0.35], [0, 0.08, 0], 32); await sleep(300); await shot('under')
only([...susp, ...wheels]); look([0.0, 0.12, 1.3], [0, 0.1, 0], 30); await sleep(300); await shot('side')
only([...susp, ...wheels]); look([1.3, 0.12, 0.0001], [0, 0.1, 0], 30); await sleep(300); await shot('front')
only(null); look([-0.25, 0.42, 0.5], [-0.2, 0.36, 0], 30); await sleep(300); await shot('dishmount')
only(null); look([0.25, 0.33, 0.45], [0.24, 0.3, 0], 30); await sleep(300); await shot('mastmount')
return { ok: true }
