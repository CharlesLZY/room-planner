export const minLength = 10;
export const palette = {
  Sand: "#e6c9a7", Clay: "#e8ad96", Rose: "#e4bac1",
  Sage: "#b6c9ad", Mist: "#afc9d8", Stone: "#c7c3bc"
};

export function isCut(type) {
  return type === "door" || type === "opening";
}

export function horizontal(side) {
  return side === "top" || side === "bottom";
}

export function parsePlan(text) {
  const plan = JSON.parse(text);
  if (plan?.version !== 1 || !Array.isArray(plan.rectangles)) {
    throw new Error("Invalid plan");
  }
  return plan.rectangles.map(item => {
    const { type, x, y, w, h } = item;
    if (isCut(type)) {
      const { wall, side, offset, width } = item;
      const host = plan.rectangles[wall];
      if (![wall, offset, width].every(Number.isSafeInteger) ||
          !["room", "solid"].includes(host?.type) || !["top", "bottom", "left", "right"].includes(side) ||
          offset < 0 || width <= 0 || offset + width > (horizontal(side) ? host.w : host.h)) {
        throw new Error("Invalid wall opening");
      }
      return { type, wall, side, offset, width };
    }
    // An outlet's zero dimension identifies its axis; thickness is screen-only.
    const validSize = type === "outlet"
      ? (w >= minLength && h === 0) || (h >= minLength && w === 0)
      : ["room", "solid", "overhang", "furniture"].includes(type) && w > 0 && h > 0;
    if (!validSize || ![x, y, w, h, x + w, y + h].every(Number.isSafeInteger)) {
      throw new Error("Invalid plan item");
    }
    if (type === "furniture") {
      const { angle, color, name } = item;
      if (!Number.isFinite(angle) || angle < 0 || angle >= 360 || typeof name !== "string" ||
          typeof color !== "string" || !Object.hasOwn(palette, color)) {
        throw new Error("Invalid furniture");
      }
      return { type, x, y, w, h, angle, color, name };
    }
    return { type, x, y, w, h };
  });
}

export function serialize(rectangles) {
  return JSON.stringify({ version: 1, rectangles });
}
