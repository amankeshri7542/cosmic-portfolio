"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { usePathname, useRouter } from "next/navigation";
import { closeRide, night, watchRide } from "./night";

// The one place the kite ride is mounted, whatever asked for it (the window on the home page, the button in the
// header, a link). The ride's code is fetched the first time it is wanted, never with the page.

type RideProps = { onExit: (href?: string) => void };
let rideLoad: Promise<ComponentType<RideProps> | null> | null = null;
/** Start fetching the ride (on hover or focus of anything that opens it), so the click itself is instant. */
export const loadRide = () => (rideLoad ??= import("./Ride").then((m) => m.default as ComponentType<RideProps>).catch(() => ((rideLoad = null), null)));

export function RideHost() {
  const wanted = useSyncExternalStore(watchRide, () => night.rideWanted, () => false);
  const router = useRouter();
  const [Ride, setRide] = useState<ComponentType<RideProps> | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!wanted || Ride) return;
    let alive = true;
    void loadRide().then((Comp) => {
      if (!alive) return;
      if (Comp) setRide(() => Comp);
      else {
        // the download failed: say so, and let the next press try again
        setFailed(true);
        closeRide();
      }
    });
    return () => {
      alive = false;
    };
  }, [wanted, Ride]);

  useEffect(() => {
    if (!failed) return;
    const id = window.setTimeout(() => setFailed(false), 6000);
    return () => clearTimeout(id);
  }, [failed]);

  // If this layout is put away while the ride is open (leaving the public site), it comes back closed.
  useEffect(() => () => closeRide(), []);

  // The ride belongs to the page it was opened on: Back, Forward or any other change of page lands it.
  const pathname = usePathname();
  const was = useRef(pathname);
  useEffect(() => {
    if (was.current === pathname) return;
    was.current = pathname;
    closeRide();
  }, [pathname]);

  const onExit = useCallback(
    (href?: string) => {
      closeRide();
      if (href) router.push(href);
    },
    [router],
  );

  return (
    <>
      {wanted && Ride && <Ride onExit={onExit} />}
      {failed && <p className="ride-fail" role="status">The kite did not load. Check the connection and try again.</p>}
    </>
  );
}
