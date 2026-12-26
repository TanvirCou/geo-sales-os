"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { calculateGeoapifyRoute } from "@/actions/map";
import { getRouteLines } from "@/lib/route-line";
import { metersBetween, progressOnRoute } from "@/lib/route-progress";

type LngLat = [number, number];

export interface Destination {
  name: string;
  lat: number;
  lng: number;
}

export interface Trip {
  destination: Destination;
  meters: number;
  seconds: number;
  /** "fixed" means the start was not the user's GPS position, so nothing moves */
  status: "fixed" | "live" | "rerouting" | "arrived";
}

interface RouteData {
  lines: LngLat[][];
  meters: number;
  seconds: number;
}

const ARRIVED_WITHIN_M = 30;
const OFF_ROUTE_M = 60;
/** This far away, one reading is enough to ask for a new route */
const FAR_OFF_ROUTE_M = 200;
const REROUTE_GAP_MS = 15_000;

/**
 * Follows the phone's GPS along a route: shortens the line, counts down the
 * distance and time, and asks for a new route when the user leaves the road.
 */
export function useLiveRoute(handlers: {
  onMove: (lat: number, lng: number) => void;
  draw: (lines: LngLat[][], start: LngLat, end: LngLat) => void;
}) {
  const [trip, setTrip] = useState<Trip | null>(null);
  const handlersRef = useRef(handlers);
  const cleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    handlersRef.current = handlers;
  });

  const unfollow = useCallback(() => {
    cleanupRef.current?.();
    cleanupRef.current = null;
  }, []);

  const stop = useCallback(() => {
    unfollow();
    setTrip(null);
  }, [unfollow]);

  useEffect(() => unfollow, [unfollow]);

  const start = useCallback(
    (destination: Destination, initial: RouteData, follow: boolean) => {
      unfollow();
      const { meters, seconds } = initial;
      const canFollow = follow && typeof navigator !== "undefined" && !!navigator.geolocation;
      setTrip({ destination, meters, seconds, status: canFollow ? "live" : "fixed" });
      if (!canFollow) return;

      const end: LngLat = [destination.lng, destination.lat];
      let route = { points: initial.lines.flat(), meters, seconds };
      let active = true;
      let rerouting = false;
      let lastReroute = 0;
      let offCount = 0;

      // Keep the screen on, as a phone stops reporting its position once it locks
      let wakeLock: WakeLockSentinel | null = null;
      const keepAwake = async () => {
        if (document.visibilityState !== "visible") return;
        try {
          const lock = await navigator.wakeLock?.request("screen");
          if (active) wakeLock = lock ?? null;
          else lock?.release();
        } catch {
          // Refused (for example on low battery): tracking still works while the screen is on
        }
      };
      keepAwake();
      document.addEventListener("visibilitychange", keepAwake);

      const reroute = async (position: LngLat) => {
        rerouting = true;
        lastReroute = Date.now();
        setTrip((current) => current && { ...current, status: "rerouting" });
        try {
          const res = await calculateGeoapifyRoute({
            originLat: position[1],
            originLon: position[0],
            destLat: destination.lat,
            destLon: destination.lng,
            mode: "drive",
          });
          if (!active) return;
          if (res.success && res.geojson) {
            const lines = getRouteLines(res.geojson);
            const next = {
              points: lines.flat(),
              meters: res.geojson.properties?.distance || 0,
              seconds: res.geojson.properties?.time || 0,
            };
            route = next;
            handlersRef.current.draw(lines, position, end);
            setTrip({ destination, meters: next.meters, seconds: next.seconds, status: "live" });
            return;
          }
        } catch (err) {
          console.warn("Could not get a new route:", err);
        } finally {
          rerouting = false;
        }
        // No new route: keep the old one and try again after the usual gap
        if (active) setTrip((current) => current && { ...current, status: "live" });
      };

      const watchId = navigator.geolocation.watchPosition(
        ({ coords }) => {
          // A very rough reading would make the dot and the distance jump around
          if (!active || coords.accuracy > 150) return;
          const position: LngLat = [coords.longitude, coords.latitude];
          handlersRef.current.onMove(coords.latitude, coords.longitude);

          if (metersBetween(position, end) <= Math.max(ARRIVED_WITHIN_M, Math.min(coords.accuracy, 50))) {
            setTrip({ destination, meters: 0, seconds: 0, status: "arrived" });
            unfollow();
            return;
          }
          if (rerouting || route.points.length < 2) return;

          const { offRoute, ahead, share } = progressOnRoute(route.points, position);
          if (offRoute > Math.max(OFF_ROUTE_M, coords.accuracy)) {
            offCount += 1;
            if ((offCount > 1 || offRoute > FAR_OFF_ROUTE_M) && Date.now() - lastReroute > REROUTE_GAP_MS) {
              offCount = 0;
              reroute(position);
            }
            return;
          }
          offCount = 0;
          handlersRef.current.draw([ahead], position, end);
          setTrip({ destination, meters: route.meters * share, seconds: route.seconds * share, status: "live" });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setTrip((current) => current && { ...current, status: "fixed" });
            unfollow();
          }
        },
        { enableHighAccuracy: true, maximumAge: 2000 }
      );

      cleanupRef.current = () => {
        active = false;
        navigator.geolocation.clearWatch(watchId);
        document.removeEventListener("visibilitychange", keepAwake);
        wakeLock?.release().catch(() => {});
      };
    },
    [unfollow]
  );

  return { trip, start, stop };
}

/** True when the user's dot has just moved out of the clear part of the map. */
export function leftView(
  before: { x: number; y: number },
  after: { x: number; y: number },
  size: { width: number; height: number; top: number }
) {
  // The search bar can cover the top, and the route card sits at the bottom
  const inside = (p: { x: number; y: number }) =>
    p.x > 30 && p.x < size.width - 30 && p.y > size.top + 60 && p.y < size.height - 220;
  return inside(before) && !inside(after);
}
