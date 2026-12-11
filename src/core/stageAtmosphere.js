// The look of the sky, fog and light is part of what a request describes ("misty", "dusk", "overcast").
// The AI states it once per new generation; this module only validates and clamps its numbers, and the
// renderer applies them. No theme maps to a fixed look here, and a stage without it renders as before.

export const ATMOSPHERE_SCHEMA = { type: 'object', properties: {
  mode: { type: 'string', enum: ['preserve', 'custom'], description: '指示や参考画像に空気感（霧・夕暮れ・夜・曇り・晴天・屋内の照明など）の描写がなければpreserve。あればcustom' },
  horizon_color: { type: 'string', description: '地平線と霧の色 #RRGGBB。遠景がこの色へ溶ける' },
  zenith_color: { type: 'string', description: '空の頂点の色 #RRGGBB' },
  fog_amount: { type: 'number', description: '霧の濃さ0〜1。0は遠景まで見え、1は近くから白く霞む。霧・靄・朝霧の指示なら0.6以上' },
  sun_color: { type: 'string', description: '主光源の色 #RRGGBB' },
  sun_elevation: { type: 'number', description: '主光源の高さ角度。3(地平近く・夕暮れ)〜85(真上)' },
  sun_azimuth: { type: 'number', description: '主光源の方位角度0〜360' },
  brightness: { type: 'number', description: '全体の明るさ0.25〜1.5。1が標準、夜や暗い場所は低く、明るい晴天は高く' },
}, required: ['mode'] };

const HEX = /^#[0-9a-fA-F]{6}$/;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const number = (v, lo, hi, fallback) => Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const colour = (v, fallback) => typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : fallback;

// Returns the stored form ({mode:'custom', ...}) or null for preserve / missing / unusable input.
export function normalizeAtmosphere(input) {
  if (!input || typeof input !== 'object' || input.mode !== 'custom') return null;
  const horizon = colour(input.horizon_color, null);
  if (!horizon) return null;
  return {
    mode: 'custom',
    horizon_color: horizon,
    zenith_color: colour(input.zenith_color, horizon),
    fog_amount: number(input.fog_amount, 0, 1, 0.25),
    sun_color: colour(input.sun_color, '#fff1d8'),
    sun_elevation: number(input.sun_elevation, 3, 85, 55),
    sun_azimuth: number(input.sun_azimuth, 0, 360, 225),
    brightness: number(input.brightness, 0.25, 1.5, 1),
  };
}

// Stored atmosphere (possibly from an old or hand-edited file) -> values the renderer uses, or null.
export function resolveAtmosphere(rationale) {
  return normalizeAtmosphere(rationale?.generation_atmosphere);
}

// Direction toward the sun as a unit vector (Y up). Azimuth 0 = +Z, 90 = +X.
export function sunDirection({ sun_elevation, sun_azimuth }) {
  const el = sun_elevation * Math.PI / 180, az = sun_azimuth * Math.PI / 180;
  return [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
}

// fog_amount 0 keeps the stage's own distances. At 1 the haze reaches full strength about one stage-diagonal
// away, so a thick fog still leaves the stage itself readable from the overview camera.
export function atmosphereFog(atmosphere, base, span) {
  const amount = atmosphere.fog_amount;
  if (amount <= 0.02) return base;
  return { ...base, fogNear: Math.min(base.fogNear, span * (1.2 - amount)), fogFar: Math.min(base.fogFar, span * (2.5 - 1.5 * amount)) };
}
