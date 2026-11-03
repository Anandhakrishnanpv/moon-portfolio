import type { Vec3 } from './ephemeris'

/**
 * The brightest stars: name, right ascension (hours), declination (°), visual magnitude, B−V colour
 * index, J2000. Entered from the standard catalogue values (Yale Bright Star Catalogue / Hipparcos),
 * rounded; they have not yet been checked line by line against the catalogue file itself (docs/SKY.md).
 * Fainter stars are generated (see Sky.tsx), spread like the real ones: denser toward the Milky Way.
 */
export const BRIGHT_STARS: [string, number, number, number, number][] = [
  ['Sirius', 6.7525, -16.716, -1.46, 0.0],
  ['Canopus', 6.3992, -52.696, -0.74, 0.15],
  ['Rigil Kentaurus', 14.6601, -60.834, -0.27, 0.71],
  ['Arcturus', 14.261, 19.182, -0.05, 1.23],
  ['Vega', 18.6156, 38.784, 0.03, 0.0],
  ['Capella', 5.2782, 45.998, 0.08, 0.8],
  ['Rigel', 5.2423, -8.202, 0.13, -0.03],
  ['Procyon', 7.655, 5.225, 0.34, 0.42],
  ['Achernar', 1.6286, -57.237, 0.46, -0.16],
  ['Betelgeuse', 5.9195, 7.407, 0.5, 1.85],
  ['Hadar', 14.0637, -60.373, 0.61, -0.23],
  ['Altair', 19.8464, 8.868, 0.77, 0.22],
  ['Acrux', 12.4433, -63.099, 0.76, -0.24],
  ['Aldebaran', 4.5987, 16.509, 0.86, 1.54],
  ['Antares', 16.4901, -26.432, 0.96, 1.83],
  ['Spica', 13.4199, -11.161, 0.97, -0.23],
  ['Pollux', 7.7553, 28.026, 1.14, 1.0],
  ['Fomalhaut', 22.9608, -29.622, 1.16, 0.09],
  ['Deneb', 20.6905, 45.28, 1.25, 0.09],
  ['Mimosa', 12.7953, -59.689, 1.25, -0.23],
  ['Regulus', 10.1395, 11.967, 1.35, -0.11],
  ['Adhara', 6.9771, -28.972, 1.5, -0.21],
  ['Castor', 7.5767, 31.888, 1.58, 0.03],
  ['Shaula', 17.5601, -37.104, 1.62, -0.22],
  ['Gacrux', 12.5194, -57.113, 1.63, 1.6],
  ['Bellatrix', 5.4189, 6.35, 1.64, -0.22],
  ['Elnath', 5.4382, 28.608, 1.65, -0.13],
  ['Miaplacidus', 9.22, -69.717, 1.68, 0.07],
  ['Alnilam', 5.6036, -1.202, 1.69, -0.18],
  ['Alnair', 22.1372, -46.961, 1.74, -0.13],
  ['Alnitak', 5.6793, -1.943, 1.77, -0.21],
  ['Alioth', 12.9005, 55.96, 1.77, -0.02],
  ['Dubhe', 11.0621, 61.751, 1.79, 1.07],
  ['Mirfak', 3.4054, 49.861, 1.79, 0.48],
  ['Wezen', 7.1399, -26.393, 1.83, 0.68],
  ['Kaus Australis', 18.4029, -34.385, 1.85, -0.03],
  ['Avior', 8.3752, -59.51, 1.86, 1.28],
  ['Sargas', 17.6219, -42.998, 1.86, 0.4],
  ['Alkaid', 13.7923, 49.313, 1.86, -0.19],
  ['Menkalinan', 5.9921, 44.948, 1.9, 0.08],
  ['Atria', 16.8111, -69.028, 1.91, 1.44],
  ['Alhena', 6.6285, 16.399, 1.93, 0.0],
  ['Peacock', 20.4275, -56.735, 1.94, -0.2],
  ['Alsephina', 8.7451, -54.709, 1.96, 0.04],
  ['Mirzam', 6.3783, -17.956, 1.98, -0.23],
  ['Alphard', 9.4598, -8.659, 1.98, 1.44],
  ['Polaris', 2.5303, 89.264, 1.98, 0.6],
  ['Hamal', 2.1196, 23.462, 2.0, 1.15],
  ['Diphda', 0.7265, -17.987, 2.04, 1.02],
  ['Nunki', 18.9211, -26.297, 2.05, -0.13],
  ['Menkent', 14.1114, -36.37, 2.06, 1.01],
  ['Mirach', 1.1622, 35.621, 2.06, 1.58],
  ['Alpheratz', 0.1398, 29.091, 2.06, -0.11],
  ['Rasalhague', 17.5822, 12.56, 2.07, 0.15],
  ['Kochab', 14.8451, 74.156, 2.08, 1.47],
  ['Saiph', 5.7959, -9.67, 2.09, -0.18],
  ['Denebola', 11.8177, 14.572, 2.14, 0.09],
]

/** J2000 equatorial unit vector from right ascension (hours) and declination (°). */
export function radec(raH: number, decDeg: number): Vec3 {
  const a = (raH * 15 * Math.PI) / 180,
    d = (decDeg * Math.PI) / 180
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
}

/** The galactic north pole and centre (J2000), for spreading the generated stars like the Milky Way's. */
export const GALACTIC_POLE = radec(192.85948 / 15, 27.12825)
export const GALACTIC_CENTRE = radec(266.405 / 15, -28.936)

/** Approximate star colour (linear RGB, max 1) from its B−V index, via its temperature. */
export function starColour(bv: number): [number, number, number] {
  // Ballesteros (2012): T = 4600 (1/(0.92 BV + 1.7) + 1/(0.92 BV + 0.62)).
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62))
  // A blackbody's colour, coarse fit over 3000–30000 K.
  const t = T / 100
  const r = t <= 66 ? 1 : Math.min(1, 1.292936 * Math.pow(t - 60, -0.1332047592))
  const g = t <= 66 ? Math.min(1, Math.max(0, 0.3900815788 * Math.log(t) - 0.6318414438)) : Math.min(1, 1.129890861 * Math.pow(t - 60, -0.0755148492))
  const b = t >= 66 ? 1 : t <= 19 ? 0 : Math.min(1, Math.max(0, 0.5432067891 * Math.log(t - 10) - 1.1962540891))
  // sRGB-ish values → linear.
  const lin = (c: number) => Math.pow(c, 2.2)
  return [lin(r), lin(g), lin(b)]
}
