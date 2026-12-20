// Slot order is part of the saved game and the host's start packet.
export const sites = [
  0, 1, 3, 4, 6, 7, 9, 11, 13, 14, 16, 17, 18, 20, 22, 23, 25, 27, 28, 31,
];
export function shuffleSites() {
  const layout = [...sites];
  for (let i = layout.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [layout[i], layout[j]] = [layout[j], layout[i]];
  }
  return layout;
}
export function validLayout(layout) {
  return (
    Array.isArray(layout) &&
    layout.length === sites.length &&
    sites.every((n) => layout.includes(n))
  );
}
