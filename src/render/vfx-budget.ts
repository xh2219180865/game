// Fixed slots include delayed shots. The remainder pays for effects drawn directly
// from the battle clock (wind, dust, skin trails and short combat accents).
export const VFX_LIMITS={impacts:24,projectiles:20,strategy:24,strategyRefund:12,field:32} as const;
export const BARRAGE_FLIGHT_MS=280;
export const HIT_MS=150;
export const CITY_FLIGHT_MS={tower:300,stone:425,fire:0,volley:240} as const;
export const CITY_HIT_MS={tower:700,stone:850,fire:750} as const;
