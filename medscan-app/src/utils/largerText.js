// "Visual simples": the small texts of every screen grow, the big ones stay.
export function largerText(styles) {
  return Object.fromEntries(Object.entries(styles).map(([name, style]) => {
    const size = style?.fontSize;
    if (!size || size > 17) return [name, style];
    const fontSize = Math.max(13, Math.round(size * 1.14 * 2) / 2);
    return [name, { ...style, fontSize, ...(style.lineHeight ? { lineHeight: Math.round(style.lineHeight * fontSize / size) } : {}) }];
  }));
}
