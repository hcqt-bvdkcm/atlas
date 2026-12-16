const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

export function mountViewport(element, paper, highlight, zoomValue, resetSelection, onScale = () => {}) {
  let width = 0;
  let height = 0;
  let scale = 1;
  let x = 0;
  let y = 0;
  let fitted = true;
  let bounds = element.getBoundingClientRect();
  const pointers = new Map();

  function fitScale() {
    const margin = bounds.width < 600 ? 24 : 54;
    return Math.min(Math.max(1, bounds.width - margin) / width, Math.max(1, bounds.height - margin) / height, 1);
  }

  function paint() {
    if (!width || bounds.width < 25) return;
    // Keep a useful strip of the sheet reachable at every scale.
    const visibleX = Math.min(48, bounds.width / 2);
    const visibleY = Math.min(48, bounds.height / 2);
    x = clamp(x, Math.min(0, visibleX - width * scale), bounds.width - visibleX);
    y = clamp(y, Math.min(0, visibleY - height * scale), bounds.height - visibleY);
    paper.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    zoomValue.value = `${Math.round(scale * 100 / fitScale())}%`;
    onScale(scale);
  }

  function center(imageX, imageY) {
    x = bounds.width / 2 - imageX * scale;
    y = bounds.height / 2 - imageY * scale;
    paint();
  }

  function reset() {
    if (!width) return;
    fitted = true;
    scale = fitScale();
    center(width / 2, height / 2);
    highlight.hidden = true;
  }

  function setSheet(newWidth, newHeight) {
    width = newWidth;
    height = newHeight;
    bounds = element.getBoundingClientRect();
    paper.style.width = `${width}px`;
    paper.style.height = `${height}px`;
    reset();
  }

  function zoomAt(ratio, localX = bounds.width / 2, localY = bounds.height / 2, anchorX = localX, anchorY = localY) {
    if (!width || paper.hidden) return;
    const targetScale = clamp(scale * ratio, fitScale() * .65, 2);
    x = localX - (anchorX - x) * targetScale / scale;
    y = localY - (anchorY - y) * targetScale / scale;
    scale = targetScale;
    fitted = false;
    paint();
  }

  function native() {
    zoomAt(1 / scale);
  }

  function focus(rect, emphasize = false) {
    if (!width) return;
    const [left, top, right, bottom] = rect;
    const regionWidth = (right - left) * width;
    const regionHeight = (bottom - top) * height;
    scale = clamp(Math.min(bounds.width * .84 / regionWidth, bounds.height * .82 / regionHeight), fitScale(), emphasize ? 1.35 : 1.15);
    fitted = false;
    center((left + right) * width / 2, (top + bottom) * height / 2);
    highlight.hidden = !emphasize;
    if (emphasize) {
      const padding = 5 / scale;
      const stroke = 2 / scale;
      Object.assign(highlight.style, {
        left: `${left * width - padding}px`, top: `${top * height - padding}px`,
        width: `${regionWidth + 2 * padding}px`, height: `${regionHeight + 2 * padding}px`,
        borderWidth: `${stroke}px`
      });
    }
  }

  function local(event) {
    return {x: event.clientX - bounds.left, y: event.clientY - bounds.top};
  }

  function midpoint(a, b) {
    return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2};
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  element.addEventListener("wheel", event => {
    if (paper.hidden || event.deltaY === 0 || event.target.closest(".pan-controls")) return;
    event.preventDefault();
    bounds = element.getBoundingClientRect();
    const point = local(event);
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? bounds.height : 1;
    const delta = clamp(event.deltaY * unit, -180, 180);
    zoomAt(Math.exp(-delta * .0025), point.x, point.y);
  }, {passive: false});

  element.addEventListener("pointerdown", event => {
    if (paper.hidden || event.button !== 0 || pointers.size >= 2 || event.target.closest(".pan-controls")) return;
    bounds = element.getBoundingClientRect();
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, local(event));
    element.classList.add("dragging");
  });

  element.addEventListener("pointermove", event => {
    if (!pointers.has(event.pointerId)) return;
    const previous = pointers.get(event.pointerId);
    const next = local(event);
    pointers.set(event.pointerId, next);
    if (pointers.size === 2) {
      const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
      const start = midpoint(previous, other);
      const finish = midpoint(next, other);
      zoomAt(distance(next, other) / Math.max(1, distance(previous, other)), finish.x, finish.y, start.x, start.y);
      return;
    }
    fitted = false;
    x += next.x - previous.x;
    y += next.y - previous.y;
    paint();
  });

  function endPointer(event) {
    pointers.delete(event.pointerId);
    if (!pointers.size) element.classList.remove("dragging");
  }
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
    element.addEventListener(name, endPointer);
  }

  element.addEventListener("dblclick", event => {
    if (event.target.closest(".pan-controls")) return;
    bounds = element.getBoundingClientRect();
    const point = local(event);
    zoomAt(1.6, point.x, point.y);
  });

  function pan(horizontal, vertical) {
    if (paper.hidden) return;
    x += horizontal * Math.max(36, bounds.width * .18);
    y += vertical * Math.max(36, bounds.height * .18);
    fitted = false;
    paint();
  }

  element.addEventListener("keydown", event => {
    if (paper.hidden || event.ctrlKey || event.metaKey || event.altKey || event.target !== element) return;
    const shifts = {ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]};
    const shift = shifts[event.key];
    if (shift) {
      pan(...shift);
    } else if (event.key === "0" || event.key === "Home") {
      resetSelection();
    } else if (event.key === "+" || event.key === "=") {
      zoomAt(1.4);
    } else if (event.key === "-") {
      zoomAt(1 / 1.4);
    } else {
      return;
    }
    event.preventDefault();
  });

  new ResizeObserver(() => {
    const previous = bounds;
    bounds = element.getBoundingClientRect();
    if (!width) return;
    if (fitted) {
      reset();
      return;
    }
    x += (bounds.width - previous.width) / 2;
    y += (bounds.height - previous.height) / 2;
    paint();
  }).observe(element);

  return {setSheet, reset, zoomAt, native, focus, pan};
}
