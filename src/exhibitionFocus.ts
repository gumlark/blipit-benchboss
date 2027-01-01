export function focusOffset(
  rect: Pick<DOMRect, "top" | "bottom">,
  headerBottom: number,
  layoutHeight: number,
  viewport: Pick<VisualViewport, "offsetTop" | "height"> | null,
) {
  // A phone resize can update the layout and visual viewports in separate frames.
  // Leave space for the focus ring inside their intersection.
  const start = viewport?.offsetTop ?? 0;
  const top = Math.max(start, headerBottom) + 8;
  const bottom = Math.min(layoutHeight, start + (viewport?.height ?? layoutHeight)) - 8;
  if (rect.top >= top && rect.bottom <= bottom) return 0;
  return (rect.top + rect.bottom - top - bottom) / 2;
}

export function watchExhibitionFocus(form: HTMLFormElement | null) {
  if (!form) return;
  const header = document.querySelector(".sports-header");
  const viewport = window.visualViewport;
  let frame = 0;
  function reveal() {
    frame = 0;
    const field = document.activeElement;
    if (!field || !form?.contains(field)) return;
    const offset = focusOffset(
      field.getBoundingClientRect(),
      header?.getBoundingClientRect().bottom ?? 0,
      document.documentElement.clientHeight,
      viewport,
    );
    if (offset) window.scrollBy({ top: offset, behavior: "instant" });
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(reveal);
  }

  // Text scaling can move a field after native focus scrolling has finished.
  // Watch layout changes, not scrolling, so players can still scroll away.
  const observer = new ResizeObserver(schedule);
  observer.observe(form);
  if (header) observer.observe(header);
  form.addEventListener("focusin", schedule);
  window.addEventListener("resize", schedule);
  viewport?.addEventListener("resize", schedule);
  return () => {
    observer.disconnect();
    form.removeEventListener("focusin", schedule);
    window.removeEventListener("resize", schedule);
    viewport?.removeEventListener("resize", schedule);
    cancelAnimationFrame(frame);
  };
}
