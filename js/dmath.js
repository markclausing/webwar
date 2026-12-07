// Math that gives the same bits in every browser.
// Math.hypot, Math.sin, Math.cos and Math.atan2 may differ in the last bit from one browser to the next
// (Chrome and Safari do), and a match grows that bit into another match. A replay recorded in one browser
// has to give the same match in any other, so the simulation (and the map it is built on) uses these:
// they only add, multiply, divide and take square roots, which every browser does to the bit the same.
// (sin, cos and atan follow fdlibm, the library most browsers took theirs from)

export const hypot = (x, y) => Math.sqrt(x * x + y * y);

const PI = 3.141592653589793, PI_LO = 1.2246467991473532e-16, PIO2 = 1.5707963267948966;
const AT_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const AT_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];

export function atan(v) {
  if (v !== v) return v;
  const neg = v < 0;
  let x = neg ? -v : v, id;
  if (x >= 7.378697629483821e19) return neg ? -(AT_HI[3] + AT_LO[3]) : AT_HI[3] + AT_LO[3]; // 2^66: as good as pi/2
  if (x < 0.4375) {
    if (x < 7.450580596923828e-9) return v; // 2^-27
    id = -1;
  } else if (x < 1.1875) {
    if (x < 0.6875) { id = 0; x = (2 * x - 1) / (2 + x); } else { id = 1; x = (x - 1) / (x + 1); }
  } else if (x < 2.4375) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); } else { id = 3; x = -1 / x; }
  const z = x * x, w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) { const r = x - x * (s1 + s2); return neg ? -r : r; }
  const r = AT_HI[id] - ((x * (s1 + s2) - AT_LO[id]) - x);
  return neg ? -r : r;
}

export function atan2(y, x) {
  if (x !== x || y !== y) return x + y;
  if (y === 0) return x > 0 || (x === 0 && 1 / x > 0) ? y : y > 0 || 1 / y > 0 ? PI : -PI;
  if (x === 0) return y > 0 ? PIO2 : -PIO2;
  const z = atan(Math.abs(y / x));
  if (x > 0) return y > 0 ? z : -z;
  return y > 0 ? PI - (z - PI_LO) : (z - PI_LO) - PI;
}

// sin and cos: bring the angle back to [-pi/4, pi/4] (with the bits that fall off kept in a tail), then a polynomial
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
const INV_PIO2 = 6.36619772367581382433e-01, PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11,
  PIO2_2 = 6.07710050630396597660e-11, PIO2_2T = 2.02226624879595063154e-21;

function kSin(x, y) {
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x - ((z * (0.5 * y - v * r) - y) - v * S1);
}
function kCos(x, y) {
  const z = x * x, r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  return 1 - (0.5 * z - (z * r - x * y));
}
// x = n * pi/2 + (y0 + y1), for |x| up to about a million (an angle in a game never comes near)
let y0 = 0, y1 = 0;
function reduce(x) {
  const n = Math.round(x * INV_PIO2);
  let r = x - n * PIO2_1, w = n * PIO2_1T;
  y0 = r - w;
  if (Math.abs(y0) < 1e-6 * Math.abs(x)) { // much cancelled: take the next bits of pi/2 as well
    const t = r;
    w = n * PIO2_2; r = t - w; w = n * PIO2_2T - ((t - r) - w);
    y0 = r - w;
  }
  y1 = (r - y0) - w;
  return n & 3;
}

export function sin(x) {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  if (Math.abs(x) <= 0.7853981633974483) return Math.abs(x) < 7.450580596923828e-9 ? x : kSin(x, 0);
  switch (reduce(x)) {
    case 0: return kSin(y0, y1);
    case 1: return kCos(y0, y1);
    case 2: return -kSin(y0, y1);
    default: return -kCos(y0, y1);
  }
}

export function cos(x) {
  if (x !== x || x === Infinity || x === -Infinity) return NaN;
  if (Math.abs(x) <= 0.7853981633974483) return Math.abs(x) < 7.450580596923828e-9 ? 1 : kCos(x, 0);
  switch (reduce(x)) {
    case 0: return kCos(y0, y1);
    case 1: return -kSin(y0, y1);
    case 2: return -kCos(y0, y1);
    default: return kSin(y0, y1);
  }
}

// b ** e for b > 0 with ln b given: whole powers by multiplying, the fraction by a short series of e^x
// (|x| stays below |ln b|, so a few terms give every bit)
export function powLn(b, lnB, e) {
  let n = Math.floor(e), r = 1, p = b;
  const f = e - n;
  if (n < 0) { n = -n; p = 1 / b; }
  while (n > 0) { if (n & 1) r *= p; p *= p; n >>>= 1; }
  const x = f * lnB;
  let term = 1, sum = 1;
  for (let k = 1; k < 18 && Math.abs(term) > 1e-17; k++) { term *= x / k; sum += term; }
  return r * sum;
}
