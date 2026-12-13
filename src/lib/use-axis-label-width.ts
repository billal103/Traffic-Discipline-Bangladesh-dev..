"use client";

import { useEffect, useState } from "react";

/** Category-axis width for horizontal bar charts: narrow on phones so the bars stay visible. */
export function useAxisLabelWidth(wide = 230, narrow = 112) {
  const [width, setWidth] = useState(wide);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 640px)");
    const update = () => setWidth(query.matches ? narrow : wide);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [wide, narrow]);
  return width;
}
