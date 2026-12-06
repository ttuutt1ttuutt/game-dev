const versions = new WeakMap<HTMLElement, number>();
export function animateVisibility(node: HTMLElement, visible: boolean) {
  const version = (versions.get(node) ?? 0) + 1;
  versions.set(node, version);
  node.getAnimations().forEach((a) => a.cancel());
  if (visible) node.hidden = false;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    node.hidden = !visible;
    return;
  }
  const animation = node.animate(
    visible
      ? [
          { opacity: 0, transform: "scale(.06)" },
          { opacity: 1, transform: "scale(1)" },
        ]
      : [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0, transform: "scale(.06)" },
        ],
    {
      duration: visible ? 280 : 200,
      easing: "cubic-bezier(.2,.8,.2,1)",
      fill: "both",
    },
  );
  animation.finished
    .then(() => {
      if (versions.get(node) !== version) return;
      node.hidden = !visible;
      animation.cancel();
    })
    .catch(() => {});
}
