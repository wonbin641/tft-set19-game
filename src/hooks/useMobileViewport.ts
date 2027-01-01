import { useEffect, useState } from "react";

export interface ViewportInfo {
  isMobile: boolean;
  isLandscapeMobile: boolean;
  isPortraitMobile: boolean;
  width: number;
  height: number;
}

function readViewport(): ViewportInfo {
  if (typeof window === "undefined") {
    return {
      isMobile: false,
      isLandscapeMobile: false,
      isPortraitMobile: false,
      width: 1440,
      height: 900,
    };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const coarse =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  const isMobile = width <= 960 || height <= 560 || (coarse && Math.min(width, height) <= 820);
  const isPortraitMobile = isMobile && height >= width;
  const isLandscapeMobile = isMobile && width > height;

  return {
    isMobile,
    isLandscapeMobile,
    isPortraitMobile,
    width,
    height,
  };
}

export function useMobileViewport(): ViewportInfo {
  const [vp, setVp] = useState<ViewportInfo>(() => readViewport());

  useEffect(() => {
    const onResize = () => setVp(readViewport());
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  return vp;
}
