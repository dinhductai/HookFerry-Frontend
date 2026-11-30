import { useEffect, type RefObject } from "react";
import { NavigationType, useNavigationType } from "react-router";

/**
 * Moves keyboard and screen-reader focus to a screen's heading when the user navigated to it with a link (a push or
 * replace), so they hear where they are. A page load or Back/Forward (a pop) leaves focus where the browser puts it.
 */
export function useFocusOnNavigation(heading: RefObject<HTMLElement | null>) {
  const navigationType = useNavigationType();
  useEffect(() => {
    if (navigationType !== NavigationType.Pop) {
      heading.current?.focus();
    }
    // Only when the screen mounts: later renders (polling) must never move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
