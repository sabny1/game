import { useEffect } from "react";

/** Repeats a request while the tab is visible, never overlapping itself. */
export function usePolling(
  task: () => Promise<void>,
  everyMs: number,
  report: (online: boolean) => void,
) {
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (!document.hidden) {
        await task().then(
          () => report(true),
          () => report(false),
        );
      }
      if (!stopped) timer = setTimeout(loop, everyMs);
    };
    void loop();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [task, everyMs, report]);
}
