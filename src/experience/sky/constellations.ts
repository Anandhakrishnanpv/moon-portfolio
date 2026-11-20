/**
 * Constellation figures: each a list of stars (name, right ascension in hours, declination in °, visual
 * magnitude; J2000, rounded catalogue values) and the lines between them (pairs of indices). Drawn as
 * faint lines across the true stars (Sky.tsx). The landing site is at 42.9° S, so the southern figures
 * (Crux, Centaurus, Scorpius, Sagittarius, …) climb high; the far-northern ones never rise there.
 */
export type Figure = { name: string; stars: [string, number, number, number][]; lines: [number, number][] }

export const FIGURES: Figure[] = [
  {
    name: 'Orion',
    stars: [
      ['Betelgeuse', 5.919, 7.41, 0.5],
      ['Bellatrix', 5.418, 6.35, 1.64],
      ['Alnitak', 5.679, -1.94, 1.77],
      ['Alnilam', 5.604, -1.2, 1.69],
      ['Mintaka', 5.533, -0.3, 2.23],
      ['Saiph', 5.796, -9.67, 2.09],
      ['Rigel', 5.242, -8.2, 0.13],
      ['Meissa', 5.585, 9.93, 3.39],
    ],
    lines: [
      [7, 0],
      [7, 1],
      [0, 1],
      [0, 2],
      [1, 4],
      [2, 3],
      [3, 4],
      [2, 5],
      [4, 6],
    ],
  },
  {
    name: 'Canis Major',
    stars: [
      ['Sirius', 6.752, -16.72, -1.46],
      ['Mirzam', 6.378, -17.96, 1.98],
      ['Muliphein', 7.063, -15.63, 4.11],
      ['Wezen', 7.14, -26.39, 1.83],
      ['Adhara', 6.977, -28.97, 1.5],
      ['Aludra', 7.402, -29.3, 2.45],
      ['Furud', 6.338, -30.06, 3.02],
    ],
    lines: [
      [1, 0],
      [0, 2],
      [0, 3],
      [3, 4],
      [4, 6],
      [3, 5],
    ],
  },
  {
    name: 'Crux',
    stars: [
      ['Acrux', 12.443, -63.1, 0.76],
      ['Mimosa', 12.795, -59.69, 1.25],
      ['Gacrux', 12.519, -57.11, 1.64],
      ['Imai', 12.252, -58.75, 2.79],
    ],
    lines: [
      [2, 0],
      [1, 3],
    ],
  },
  {
    name: 'Centaurus',
    stars: [
      ['Rigil Kentaurus', 14.66, -60.83, -0.27],
      ['Hadar', 14.064, -60.37, 0.61],
      ['Menkent', 14.111, -36.37, 2.06],
      ['Muhlifain', 12.692, -48.96, 2.17],
      ['Epsilon Cen', 13.665, -53.47, 2.3],
      ['Eta Cen', 14.592, -42.16, 2.31],
      ['Zeta Cen', 13.926, -47.29, 2.55],
    ],
    lines: [
      [0, 1],
      [1, 4],
      [4, 6],
      [6, 5],
      [6, 2],
      [4, 3],
    ],
  },
  {
    name: 'Scorpius',
    stars: [
      ['Graffias', 16.091, -19.81, 2.62],
      ['Dschubba', 16.006, -22.62, 2.29],
      ['Pi Sco', 15.981, -26.11, 2.89],
      ['Sigma Sco', 16.353, -25.59, 2.89],
      ['Antares', 16.49, -26.43, 0.96],
      ['Tau Sco', 16.598, -28.22, 2.82],
      ['Epsilon Sco', 16.836, -34.29, 2.29],
      ['Mu Sco', 16.864, -38.05, 3.0],
      ['Zeta Sco', 16.91, -42.36, 3.62],
      ['Eta Sco', 17.203, -43.24, 3.33],
      ['Sargas', 17.622, -43.0, 1.86],
      ['Iota Sco', 17.793, -40.13, 2.99],
      ['Kappa Sco', 17.708, -39.03, 2.39],
      ['Shaula', 17.56, -37.1, 1.62],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [1, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
      [10, 11],
      [11, 12],
      [12, 13],
    ],
  },
  {
    name: 'Sagittarius',
    stars: [
      ['Alnasl', 18.097, -30.42, 2.98],
      ['Kaus Media', 18.35, -29.83, 2.7],
      ['Kaus Australis', 18.403, -34.38, 1.85],
      ['Kaus Borealis', 18.466, -25.42, 2.81],
      ['Phi Sgr', 18.761, -26.99, 3.17],
      ['Nunki', 18.921, -26.3, 2.05],
      ['Tau Sgr', 19.116, -27.67, 3.32],
      ['Ascella', 19.044, -29.88, 2.6],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
      [1, 3],
      [3, 4],
      [4, 1],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [7, 2],
    ],
  },
  {
    name: 'Leo',
    stars: [
      ['Regulus', 10.14, 11.97, 1.35],
      ['Eta Leo', 10.122, 16.76, 3.52],
      ['Algieba', 10.333, 19.84, 2.08],
      ['Adhafera', 10.278, 23.42, 3.44],
      ['Rasalas', 9.879, 26.01, 3.88],
      ['Epsilon Leo', 9.764, 23.77, 2.98],
      ['Zosma', 11.235, 20.52, 2.56],
      ['Denebola', 11.818, 14.57, 2.14],
      ['Chertan', 11.237, 15.43, 3.33],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [2, 6],
      [6, 7],
      [7, 8],
      [8, 0],
    ],
  },
  {
    name: 'Gemini',
    stars: [
      ['Castor', 7.577, 31.89, 1.58],
      ['Pollux', 7.755, 28.03, 1.14],
      ['Mebsuta', 6.732, 25.13, 3.06],
      ['Tejat', 6.383, 22.51, 2.87],
      ['Wasat', 7.335, 21.98, 3.53],
      ['Mekbuda', 7.068, 20.57, 3.79],
      ['Alhena', 6.629, 16.4, 1.93],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [2, 3],
      [1, 4],
      [4, 5],
      [5, 6],
    ],
  },
  {
    name: 'Taurus',
    stars: [
      ['Aldebaran', 4.599, 16.51, 0.86],
      ['Elnath', 5.438, 28.61, 1.65],
      ['Zeta Tau', 5.627, 21.14, 3.0],
      ['Theta Tau', 4.477, 15.87, 3.4],
      ['Gamma Tau', 4.33, 15.63, 3.65],
      ['Delta Tau', 4.382, 17.54, 3.76],
      ['Epsilon Tau', 4.477, 19.18, 3.53],
    ],
    lines: [
      [4, 5],
      [5, 6],
      [6, 1],
      [4, 3],
      [3, 0],
      [0, 2],
    ],
  },
  {
    name: 'Corvus',
    stars: [
      ['Gienah', 12.263, -17.54, 2.59],
      ['Algorab', 12.498, -16.52, 2.94],
      ['Kraz', 12.573, -23.4, 2.65],
      ['Minkar', 12.169, -22.62, 3.0],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
  },
  {
    name: 'Triangulum Australe',
    stars: [
      ['Atria', 16.811, -69.03, 1.91],
      ['Beta TrA', 15.919, -63.43, 2.85],
      ['Gamma TrA', 15.315, -68.68, 2.87],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 0],
    ],
  },
  {
    name: 'Aquila',
    stars: [
      ['Altair', 19.846, 8.87, 0.77],
      ['Tarazed', 19.771, 10.61, 2.72],
      ['Alshain', 19.922, 6.41, 3.71],
      ['Delta Aql', 19.425, 3.11, 3.36],
      ['Lambda Aql', 19.104, -4.88, 3.43],
      ['Zeta Aql', 19.09, 13.86, 2.99],
      ['Theta Aql', 20.188, -0.82, 3.24],
    ],
    lines: [
      [1, 0],
      [0, 2],
      [0, 3],
      [3, 4],
      [1, 5],
      [2, 6],
    ],
  },
  {
    name: 'Cygnus',
    stars: [
      ['Deneb', 20.69, 45.28, 1.25],
      ['Sadr', 20.37, 40.26, 2.23],
      ['Albireo', 19.512, 27.96, 3.05],
      ['Gienah Cyg', 20.77, 33.97, 2.48],
      ['Delta Cyg', 19.75, 45.13, 2.87],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [4, 1],
      [1, 3],
    ],
  },
  {
    name: 'Pegasus',
    stars: [
      ['Markab', 23.079, 15.21, 2.49],
      ['Scheat', 23.063, 28.08, 2.42],
      ['Alpheratz', 0.14, 29.09, 2.06],
      ['Algenib', 0.22, 15.18, 2.83],
      ['Enif', 21.736, 9.88, 2.38],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [0, 4],
    ],
  },
  {
    name: 'Grus',
    stars: [
      ['Alnair', 22.137, -46.96, 1.74],
      ['Tiaki', 22.711, -46.88, 2.07],
      ['Gamma Gru', 21.899, -37.36, 3.0],
      ['Delta Gru', 22.488, -43.5, 3.97],
    ],
    lines: [
      [2, 3],
      [3, 1],
      [3, 0],
    ],
  },
  {
    name: 'Carina',
    stars: [
      ['Canopus', 6.399, -52.7, -0.74],
      ['Avior', 8.375, -59.51, 1.86],
      ['Aspidiske', 9.285, -59.28, 2.21],
      ['Miaplacidus', 9.22, -69.72, 1.67],
      ['Theta Car', 10.716, -64.39, 2.76],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 4],
      [4, 3],
      [3, 1],
    ],
  },
]

/**
 * The P: a figure of our own, a letter P drawn in stars, placed beside Earth so it's in view from the
 * start. Points as (elevation, azimuth offset from Earth's azimuth), degrees; the stem, then the bowl.
 */
export const P_FIGURE = {
  points: [
    [16, 0], // foot of the stem
    [22, 0],
    [28, 0],
    [34, 0], // top of the stem
    [34.6, 4],
    [33.4, 7.6],
    [30.6, 9.2], // the bowl's outer edge
    [27.8, 7.6],
    [26.8, 4],
    [27.4, 0], // back to the stem
  ] as [number, number][],
  lines: [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 8],
    [8, 9],
  ] as [number, number][],
  azimuthFromEarth: -30, // degrees from Earth's azimuth (west of it: in the opening view)
}
