"use client";

import { MapBusiness, RestaurantProspect, calculateGeoapifyRoute, fetchLiveRestaurantProspects } from "@/actions/map";
import { restoreBusiness } from "@/actions/businesses";
import { getDistrictCoordinates } from "@/lib/district-resolver";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { createRouteLine, getRouteLines } from "@/lib/route-line";
import { useToast } from "@/components/ui/Toast";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import AddBusinessFromMapModal, { MapPointPreset } from "./AddBusinessFromMapModal";
import RestoreBusinessFromMapModal from "./RestoreBusinessFromMapModal";
import BusinessMapFilters, { MapFiltersState, UnifiedMapPoint } from "./BusinessMapFilters";
import { buildMapPopup } from "./map-popup";
import { leftView, useLiveRoute } from "@/lib/use-live-route";
import { RouteCard } from "./RouteCard";
import { MapNotice } from "./MapNotice";
import { mapTopInset, panToFit, routePadding } from "./map-view";

declare global {
  interface Window {
    maplibregl: any;
  }
}

interface GeoapifyMapProps {
  initialBusinesses: MapBusiness[];
  initialProspects?: RestaurantProspect[];
  categories: string[];
  districts: string[];
  areas?: string[];
  apiKey?: string;
  focusId?: string;
  canAddBusiness?: boolean;
}

export { type UnifiedMapPoint } from "./BusinessMapFilters";

/** Moves the map just enough to show a popup that opened partly outside it (common on phones). */
function panToFitPopup(map: any, popup: any) {
  const [x, y] = panToFit(map.getContainer(), popup.getElement());
  if (x !== 0 || y !== 0) map.panBy([x, y], { duration: 300 });
}

/** The same, once the map has finished flying to the pin. */
function fitPopupAfterMove(map: any, popup: any) {
  map.once("moveend", () => {
    if (popup.isOpen()) panToFitPopup(map, popup);
  });
}

export default function GeoapifyMapClient({
  initialBusinesses,
  initialProspects,
  categories,
  districts,
  areas,
  apiKey,
  focusId,
  canAddBusiness = true,
}: GeoapifyMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const clientMarkersRef = useRef<any[]>([]);
  const prospectMarkersRef = useRef<any[]>([]);
  const locationMarkerRef = useRef<any>(null);
  const removeRouteLineRef = useRef<(() => void) | null>(null);
  const activePopupRef = useRef<any>(null);
  const popupsMapRef = useRef<Map<string, { popup: any; point: UnifiedMapPoint }>>(new Map());
  const isInitializingRef = useRef(false);
  const pendingSelectedPointIdRef = useRef<string | null>(null);
  const handledFocusIdRef = useRef<string | null>(null);
  const currentOpenPointIdRef = useRef<string | null>(null);

  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoringTarget, setRestoringTarget] = useState<UnifiedMapPoint | null>(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Live Prospects / Leads State (Red & Gray Markers)
  const [prospects, setProspects] = useState<RestaurantProspect[]>(initialProspects || []);
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);

  // Add-from-map modal
  const [addFromMapPreset, setAddFromMapPreset] = useState<MapPointPreset | null>(null);
  const [conversionSuccess, setConversionSuccess] = useState<string | null>(null);

  // Filter state
  const [filters, setFilters] = useState<MapFiltersState>({
    q: "",
    category: "ALL",
    district: "ALL",
    area: "ALL",
    orderColor: "ALL",
  });

  // Live converted clients from map
  const [convertedClients, setConvertedClients] = useState<UnifiedMapPoint[]>([]);

  // Client DB businesses transformed to unified points
  const clientPoints: UnifiedMapPoint[] = useMemo(() => {
    const base = initialBusinesses
      .filter((b) => b.latitude != null && b.longitude != null)
      .map((b) => {
        return {
          id: b.id,
          name: b.name,
          category: b.category || "Hospitality",
          area: b.area || "Dhaka",
          district: b.district || "",
          address: b.address || "Address on record",
          phoneRaw: b.phoneRaw,
          latitude: Number(b.latitude),
          longitude: Number(b.longitude),
          isClient: true,
          orderCount: b.orderCount || 0,
          pendingOrderCount: b.pendingOrderCount,
          markerColor: b.markerColor, // Yellow while an order is pending, otherwise green
        };
      });
    return [...base, ...convertedClients];
  }, [initialBusinesses, convertedClients]);

  // Prospect points transformed to unified points (Red & Gray Markers)
  const prospectPoints: UnifiedMapPoint[] = useMemo(() => {
    return prospects
      .filter((p) => !p.isClient || p.isArchived)
      .map((p) => ({
        id: p.clientBusinessId || p.id,
        name: p.name,
        category: p.category || "Restaurant",
        area: "Dhaka",
        district: "Dhaka",
        address: p.address || "Dhaka, Bangladesh",
        phoneRaw: p.phoneRaw || null,
        latitude: p.latitude,
        longitude: p.longitude,
        isClient: p.isClient,
        isArchived: p.isArchived,
        orderCount: p.orderCount || 0,
        markerColor: p.isArchived ? ("gray" as const) : ("red" as const),
        externalPlaceId: p.id,
      }));
  }, [prospects]);

  // Candidate points strictly filtered by non-search filters (Category, District, Marker Color)
  // These are both rendered on the map and used for search autocomplete suggestions!
  const candidatePoints = useMemo(() => {
    const combined = [...clientPoints, ...prospectPoints];
    return combined.filter((pt) => {
      if (filters.orderColor === "GREEN" && pt.markerColor !== "green") return false;
      if (filters.orderColor === "YELLOW" && pt.markerColor !== "yellow") return false;
      if (filters.orderColor === "GRAY" && pt.markerColor !== "gray") return false;
      if (filters.orderColor === "RED" && pt.markerColor !== "red") return false;
      if (filters.category !== "ALL" && !pt.category.toLowerCase().includes(filters.category.toLowerCase())) return false;
      // District filter: only apply to DB clients — prospect/red markers are geo-scanned
      // around the district center so they naturally belong there; hardcoded district field
      // on them is always "Dhaka" regardless of where they are.
      if (filters.district !== "ALL" && pt.isClient && pt.district !== filters.district) return false;
      return true;
    });
  }, [clientPoints, prospectPoints, filters.orderColor, filters.category, filters.district]);

  // Points displayed on map (respects the active combined filters)
  const displayedPoints = candidatePoints;

  const { greenCount, yellowCount, grayCount, redCount } = useMemo(() => {
    let green = 0;
    let yellow = 0;
    let gray = 0;
    let red = 0;
    for (let i = 0; i < displayedPoints.length; i++) {
      const col = displayedPoints[i].markerColor;
      if (col === "green") green++;
      else if (col === "yellow") yellow++;
      else if (col === "gray") gray++;
      else if (col === "red") red++;
    }
    return { greenCount: green, yellowCount: yellow, grayCount: gray, redCount: red };
  }, [displayedPoints]);

  const unlocatedClientsCount = useMemo(() => {
    return initialBusinesses.filter((b) => b.latitude == null || b.longitude == null).length;
  }, [initialBusinesses]);

  const filterStats = useMemo(() => ({
    total: displayedPoints.length,
    located: displayedPoints.length,
    unlocated: unlocatedClientsCount,
    green: greenCount,
    yellow: yellowCount,
    gray: grayCount,
    red: redCount,
  }), [displayedPoints.length, unlocatedClientsCount, greenCount, yellowCount, grayCount, redCount]);

  // Helper: place the blue pulsing dot on a map instance with single-popup enforcement
  const placePulsingDot = useCallback((map: any, lat: number, lng: number) => {
    if (locationMarkerRef.current) {
      locationMarkerRef.current.remove();
      locationMarkerRef.current = null;
    }

    const el = document.createElement("div");
    el.style.cssText = `
      width: 20px;
      height: 20px;
      border-radius: 50%;
      background: #3b82f6;
      border: 3px solid #ffffff;
      box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.6);
      animation: locationPulse 2s ease-out infinite;
      position: relative;
      cursor: pointer;
    `;

    if (!document.getElementById("location-pulse-style")) {
      const style = document.createElement("style");
      style.id = "location-pulse-style";
      style.textContent = `
        @keyframes locationPulse {
          0%   { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7); }
          70%  { box-shadow: 0 0 0 14px rgba(59, 130, 246, 0); }
          100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
        }
      `;
      document.head.appendChild(style);
    }

    const popup = new window.maplibregl.Popup({
      offset: 16,
      closeButton: false,
      closeOnClick: true,
      className: "current-location-popup",
    }).setHTML(
      `<div class="map-popup-inner" style="min-width: unset; max-width: unset; padding: 7px 12px; font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; white-space: nowrap; line-height: 1.3;"><span>📍 You are here</span></div>`
    );

    popup.on("close", () => {
      if (activePopupRef.current === popup) {
        activePopupRef.current = null;
      }
    });

    el.addEventListener("click", (e) => {
      e.stopPropagation();

      // If clicked while already open, toggle off
      if (activePopupRef.current === popup && popup.isOpen()) {
        popup.remove();
        activePopupRef.current = null;
        return;
      }

      // Close any other open popup
      if (activePopupRef.current) {
        try {
          activePopupRef.current.remove();
        } catch (err) {}
        activePopupRef.current = null;
      }

      // Remove lingering popups
      const popups = mapContainerRef.current?.querySelectorAll(".maplibregl-popup");
      popups?.forEach((p) => p.remove());

      popup.setLngLat([lng, lat]).addTo(map);
      activePopupRef.current = popup;
    });

    const marker = new window.maplibregl.Marker({ element: el })
      .setLngLat([lng, lat])
      .addTo(map);

    locationMarkerRef.current = marker;
  }, []);

  // Scan live area for BD hospitality businesses (Hotels, Parlours, Food) within radius (default 3000m / 3km)
  const handleScanArea = async (customLat?: number, customLon?: number, customRadius: number = 3000) => {
    setIsScanning(true);
    setScanMessage(null);

    let lat: number = customLat ?? userLocation?.lat ?? 23.7405;
    let lon: number = customLon ?? userLocation?.lng ?? 90.3846;

    if (customLat == null && !userLocation && mapInstanceRef.current) {
      const center = mapInstanceRef.current.getCenter();
      lat = typeof center.lat === "function" ? center.lat() : center.lat;
      lon = typeof center.lng === "function" ? center.lng() : center.lng;
    }

    try {
      const result = await fetchLiveRestaurantProspects({
        lat,
        lon,
        radiusMeters: customRadius,
      });

      if (result.error) {
        setScanMessage(`⚠️ ${result.error}`);
      } else if (result.prospects) {
        setProspects(result.prospects);
        // Places that are already clients are not shown as leads, so do not count them
        const leads = result.prospects.filter((p) => !p.isClient).length;
        setScanMessage(
          leads
            ? `✅ Found ${leads} ${leads === 1 ? "lead" : "leads"} within 3 km. Look for the red pins.`
            : "✅ No leads found within 3 km."
        );
      }
    } catch (err: any) {
      setScanMessage(`❌ Scan failed: ${err.message}`);
    } finally {
      setIsScanning(false);
    }
  };

  // Fly to user's current location, place pulsing blue dot, and scan 3km around
  // Fly to user's real location and scan 3km around (Scan Nearby Area)
  // While a route is being followed, this button only brings the map back to the user
  const handleMyLocation = () => {
    const map = mapInstanceRef.current;
    if (map && locationMarkerRef.current && (trip?.status === "live" || trip?.status === "rerouting")) {
      map.easeTo({ center: locationMarkerRef.current.getLngLat() });
      return;
    }
    handleLocateMe();
  };

  const handleLocateMe = () => {
    if (!mapInstanceRef.current || !window.maplibregl) return;
    const map = mapInstanceRef.current;

    // User explicitly triggered current location: dismiss lingering popup & prevent auto-snap back
    handledFocusIdRef.current = focusId || "__USER_NAVIGATED__";
    if (activePopupRef.current) {
      try {
        activePopupRef.current.remove();
      } catch (e) {}
      activePopupRef.current = null;
    }
    currentOpenPointIdRef.current = null;

    setFilters({
      q: "",
      category: "ALL",
      district: "ALL",
      area: "ALL",
      orderColor: "ALL",
    });
    handleClearRoute();

    // If userLocation is already cached, immediately fly there and scan
    if (userLocation) {
      placePulsingDot(map, userLocation.lat, userLocation.lng);
      map.flyTo({
        center: [userLocation.lng, userLocation.lat],
        zoom: 15,
        speed: 1.4,
      });
      handleScanArea(userLocation.lat, userLocation.lng, 3000);
    }

    if (!navigator.geolocation) {
      if (!userLocation) {
        setLocationError("⚠️ Geolocation is not supported by your browser.");
      }
      return;
    }

    setIsLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        if (!map) return;

        placePulsingDot(map, latitude, longitude);
        setUserLocation({ lat: latitude, lng: longitude });

        map.flyTo({
          center: [longitude, latitude],
          zoom: 15,
          speed: 1.4,
          curve: 1.4,
        });

        setIsLocating(false);
        handleScanArea(latitude, longitude, 3000);
      },
      (err) => {
        setIsLocating(false);
        if (!userLocation) {
          if (err.code === 1) {
            setLocationError("⚠️ Location permission denied. Please allow location access in your browser.");
          } else {
            setLocationError(`⚠️ Could not get your location: ${err.message}`);
          }
        }
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };


  // Initialize MapLibre Map — loads English-only style to prevent broken Bengali ligatures
  const initMap = async () => {
    if (!window.maplibregl || !mapContainerRef.current || mapInstanceRef.current || isInitializingRef.current) return;
    isInitializingRef.current = true;

    let styleConfig: any = apiKey
      ? `https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=${apiKey}`
      : {
          version: 8,
          sources: {
            "osm-tiles": {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
            },
          },
          layers: [
            {
              id: "osm-tiles-layer",
              type: "raster",
              source: "osm-tiles",
              minzoom: 0,
              maxzoom: 19,
            },
          ],
        };

    // If Geoapify apiKey is available, fetch the style JSON and remove {name:nonlatin}
    // so that all place and road names display cleanly in English without broken Bengali ligatures
    if (apiKey) {
      try {
        const res = await fetch(`https://maps.geoapify.com/v1/styles/osm-bright/style.json?apiKey=${apiKey}`);
        if (res.ok) {
          const styleJson = await res.json();
          if (styleJson && Array.isArray(styleJson.layers)) {
            styleJson.layers.forEach((layer: any) => {
              if (layer.layout && typeof layer.layout["text-field"] === "string") {
                layer.layout["text-field"] = layer.layout["text-field"]
                  .replace(/\s*\{name:nonlatin\}/g, "")
                  .trim();
              }
            });
            styleConfig = styleJson;
          }
        }
      } catch (err) {
        console.warn("Could not customize Geoapify style to English-only:", err);
      }
    }

    // Helper: finish building map once we have a starting coordinate
    const buildMap = (centerLat: number, centerLng: number, isRealLocation: boolean) => {
      if (!mapContainerRef.current || mapInstanceRef.current) {
        isInitializingRef.current = false;
        return;
      }

      const map = new window.maplibregl.Map({
        container: mapContainerRef.current,
        style: styleConfig,
        center: [centerLng, centerLat],
        zoom: 14,
        attributionControl: false, // the credit the map licence requires is written below the map
      });

      map.addControl(new window.maplibregl.NavigationControl(), "top-right");

      // Global click handler: close any active popup when clicking map background
      map.on("click", () => {
        if (activePopupRef.current) {
          try {
            activePopupRef.current.remove();
          } catch (e) {}
          activePopupRef.current = null;
        }
        currentOpenPointIdRef.current = null;
      });

      map.on("load", () => {
        mapInstanceRef.current = map;
        isInitializingRef.current = false;
        setMapLoaded(true);

        if (isRealLocation) {
          placePulsingDot(map, centerLat, centerLng);
        }

        // Enforce visible default system cursor on canvas (prevents Windows Chromium grab cursor drop bug)
        const canvas = map.getCanvas();
        if (canvas) {
          canvas.style.cursor = "default";
        }

        // Always scan 3km around starting coordinates on map load
        handleScanArea(centerLat, centerLng, 3000);
      });
    };

    const targetPoint = focusId ? initialBusinesses.find((b) => b.id === focusId) : null;
    if (targetPoint && targetPoint.latitude != null && targetPoint.longitude != null) {
      buildMap(Number(targetPoint.latitude), Number(targetPoint.longitude), false);
      return;
    }

    // Try to get real location first
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setUserLocation({ lat, lng });
          buildMap(lat, lng, true);
        },
        () => {
          // Permission denied or error → fallback to Dhaka center
          buildMap(23.7405, 90.3846, false);
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      buildMap(23.7405, 90.3846, false);
    }
  };

  // ── Mount / Unmount lifecycle ────────────────────────────────────────────────
  // Fix: on mount, if library is already in memory, init with container readiness check.
  // On unmount, fully destroy the map and clear state so returning to this route re-inits cleanly.
  useEffect(() => {
    if (typeof window !== "undefined" && window.maplibregl) {
      const timer = setTimeout(() => {
        if (mapContainerRef.current && !mapInstanceRef.current) {
          initMap();
        }
      }, 60);
      return () => clearTimeout(timer);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      removeRouteLineRef.current?.();
      if (mapInstanceRef.current) {
        try {
          mapInstanceRef.current.remove();
        } catch (e) {
          console.warn("Map remove error:", e);
        }
        mapInstanceRef.current = null;
      }
      isInitializingRef.current = false;
      setMapLoaded(false);
      clientMarkersRef.current.forEach((m) => m.remove());
      clientMarkersRef.current = [];
      if (locationMarkerRef.current) {
        locationMarkerRef.current.remove();
        locationMarkerRef.current = null;
      }
      if (activePopupRef.current) {
        try {
          activePopupRef.current.remove();
        } catch (e) {}
        activePopupRef.current = null;
      }
    };
  }, []);

  // True Fullscreen Toggle Handler (Native Screen API + CSS Stacking Override)
  /** The add and restore windows sit outside the map, so they are hidden while it fills the screen. */
  const leaveFullscreen = () => {
    setIsFullscreen(false);
    document.body.classList.remove("map-fullscreen-active");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  };

  const handleToggleFullscreen = async () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      document.body.classList.add("map-fullscreen-active");
      const el = mapCanvasRef.current;
      if (el && !document.fullscreenElement) {
        try {
          if (el.requestFullscreen) {
            await el.requestFullscreen();
          } else if ((el as any).webkitRequestFullscreen) {
            await (el as any).webkitRequestFullscreen();
          }
        } catch (err) {
          console.warn("Native fullscreen request failed, using CSS fallback", err);
        }
      }
    } else {
      setIsFullscreen(false);
      document.body.classList.remove("map-fullscreen-active");
      if (document.fullscreenElement) {
        try {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if ((document as any).webkitExitFullscreen) {
            await (document as any).webkitExitFullscreen();
          }
        } catch (err) {
          console.warn("Native exit fullscreen failed", err);
        }
      }
    }
  };

  // Synchronize native fullscreen changes & Escape key
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isNativeFull = Boolean(document.fullscreenElement || (document as any).webkitFullscreenElement);
      if (!isNativeFull && isFullscreen) {
        setIsFullscreen(false);
        document.body.classList.remove("map-fullscreen-active");
      }
      setTimeout(() => {
        if (mapInstanceRef.current && typeof mapInstanceRef.current.resize === "function") {
          mapInstanceRef.current.resize();
        }
        window.dispatchEvent(new Event("resize"));
      }, 100);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isFullscreen) {
        handleToggleFullscreen();
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    window.addEventListener("keydown", handleKeyDown);

    const timer1 = setTimeout(() => {
      if (mapInstanceRef.current && typeof mapInstanceRef.current.resize === "function") {
        mapInstanceRef.current.resize();
      }
      window.dispatchEvent(new Event("resize"));
    }, 60);

    const timer2 = setTimeout(() => {
      if (mapInstanceRef.current && typeof mapInstanceRef.current.resize === "function") {
        mapInstanceRef.current.resize();
      }
      window.dispatchEvent(new Event("resize"));
    }, 250);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.classList.remove("map-fullscreen-active");
    };
  }, [isFullscreen]);

  // Draws the route above the pins and keeps it in place while the map moves
  const showRouteLine = (
    map: any,
    lines: [number, number][][],
    start: [number, number],
    end: [number, number]
  ) => {
    removeRouteLineRef.current?.();
    const { svg, draw } = createRouteLine(lines, start, end);
    const redraw = () => draw((point) => map.project(point));
    const container: HTMLElement = map.getCanvasContainer();
    container.style.isolation = "isolate"; // keeps the line below popups, which sit outside this container
    container.appendChild(svg);
    map.on("move", redraw);
    map.on("resize", redraw);
    redraw();
    removeRouteLineRef.current = () => {
      map.off("move", redraw);
      map.off("resize", redraw);
      svg.remove();
      removeRouteLineRef.current = null;
    };
  };

  const { trip, start: startTrip, stop: stopTrip } = useLiveRoute({
    onMove: (lat, lng) => {
      const map = mapInstanceRef.current;
      if (!map) return;
      const marker = locationMarkerRef.current;
      if (!marker) {
        placePulsingDot(map, lat, lng);
      } else {
        const before = map.project(marker.getLngLat());
        const { clientWidth: width, clientHeight: height } = map.getContainer();
        marker.setLngLat([lng, lat]);
        if (leftView(before, map.project([lng, lat]), { width, height, top: mapTopInset(map.getContainer()) })) map.panTo([lng, lat]);
      }
      setUserLocation({ lat, lng });
    },
    draw: (lines, start, end) => {
      if (mapInstanceRef.current) showRouteLine(mapInstanceRef.current, lines, start, end);
    },
  });

  // Helper to execute Geoapify route calculation
  const executeGeoapifyRoute = async (startLat: number, startLng: number, pt: UnifiedMapPoint, follow = true) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const destLng = pt.longitude;
    const destLat = pt.latitude;

    setIsRouting(true);

    try {
      const res = await calculateGeoapifyRoute({
        originLat: startLat,
        originLon: startLng,
        destLat: destLat,
        destLon: destLng,
        mode: "drive",
      });

      if (res.success && res.geojson) {
        const lines = getRouteLines(res.geojson);
        showRouteLine(map, lines, [startLng, startLat], [destLng, destLat]);
        startTrip(
          { name: pt.name, lat: destLat, lng: destLng },
          {
            lines,
            meters: res.geojson.properties?.distance || 0,
            seconds: res.geojson.properties?.time || 0,
          },
          follow
        );

        const bounds = new window.maplibregl.LngLatBounds();
        lines.forEach((line) => line.forEach((p) => bounds.extend(p)));
        bounds.extend([startLng, startLat]);
        bounds.extend([destLng, destLat]);
        map.fitBounds(bounds, {
          padding: routePadding(map.getContainer()),
          maxZoom: 16,
        });
      } else {
        alert(res.error || "Could not calculate road route from Geoapify.");
      }
    } catch (err: any) {
      alert("Route error: " + err.message);
    } finally {
      setIsRouting(false);
    }
  };

  // Route calculation — routes directly from user's current location to selected business
  const handleCalculateRoute = async (pt: UnifiedMapPoint) => {
    if (!mapInstanceRef.current) return;

    // If userLocation is already available, calculate directly from user's current location!
    if (userLocation) {
      executeGeoapifyRoute(userLocation.lat, userLocation.lng, pt);
      return;
    }

    // If userLocation is not yet set, obtain current position first then calculate route
    if (navigator.geolocation) {
      setIsRouting(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setUserLocation({ lat, lng });
          if (mapInstanceRef.current) {
            placePulsingDot(mapInstanceRef.current, lat, lng);
          }
          executeGeoapifyRoute(lat, lng, pt);
        },
        () => {
          // If denied, fallback to map center
          const center = mapInstanceRef.current?.getCenter();
          const fallbackLat = center ? (typeof center.lat === "function" ? center.lat() : center.lat) : 23.7405;
          const fallbackLng = center ? (typeof center.lng === "function" ? center.lng() : center.lng) : 90.3846;
          executeGeoapifyRoute(fallbackLat, fallbackLng, pt, false);
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      executeGeoapifyRoute(23.7405, 90.3846, pt, false);
    }
  };

  const handleClearRoute = () => {
    stopTrip();
    removeRouteLineRef.current?.();
  };

  const handleConfirmRestore = () => {
    if (!restoringTarget) return;
    const target = restoringTarget;
    setIsRestoring(true);
    startTransition(async () => {
      const res = await restoreBusiness(target.id);
      setIsRestoring(false);
      if (res?.error) {
        toast.error(res.error);
      } else {
        toast.success(`‘${target.name}’ has been successfully restored!`);
        setProspects((prev) =>
          prev.map((p) =>
            p.clientBusinessId === target.id || p.id === target.id
              ? { ...p, isArchived: false, markerColor: "green", isClient: true }
              : p
          )
        );
        setRestoringTarget(null);
        router.refresh();
      }
    });
  };


  // Render Markers on MapLibre with Rich Interactive Popups
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !window.maplibregl) return;

    const map = mapInstanceRef.current;

    // Store which point should remain open (either pending search selection or currently open point)
    const openPointId = pendingSelectedPointIdRef.current || currentOpenPointIdRef.current;

    // Clear old activePopupRef ONLY if there is no point that should remain open
    if (activePopupRef.current && !openPointId) {
      try {
        activePopupRef.current.remove();
      } catch (e) {}
      activePopupRef.current = null;
    }
    if (!openPointId) {
      const lingeringPopups = mapContainerRef.current?.querySelectorAll(".maplibregl-popup");
      lingeringPopups?.forEach((p) => p.remove());
    }

    const currentIds = new Set(displayedPoints.map((p) => p.id));

    // Remove only markers that no longer exist in displayedPoints (fast reconciliation!)
    popupsMapRef.current.forEach((entry, id) => {
      if (!currentIds.has(id)) {
        if (id !== currentOpenPointIdRef.current) {
          try {
            (entry as any).marker?.remove();
          } catch (e) {}
          popupsMapRef.current.delete(id);
        } else {
          // If this point is currently open, just hide marker DOM
          const mEl = (entry as any).marker?.getElement();
          if (mEl) mEl.style.display = "none";
        }
      }
    });

    displayedPoints.forEach((pt) => {
      let existing = popupsMapRef.current.get(pt.id);
      // The pin and popup are drawn for one status: redraw them when an order update changes it
      if (
        existing &&
        (existing.point.markerColor !== pt.markerColor ||
          existing.point.orderCount !== pt.orderCount ||
          existing.point.pendingOrderCount !== pt.pendingOrderCount)
      ) {
        const wasOpen = currentOpenPointIdRef.current === pt.id;
        existing.popup.remove(); // closing clears the open pin, so put it back for the new popup
        if (wasOpen) currentOpenPointIdRef.current = pt.id;
        (existing as any).marker?.remove();
        popupsMapRef.current.delete(pt.id);
        existing = undefined;
      }
      if (existing) {
        existing.point = pt;
        const mEl = (existing as any).marker?.getElement();
        if (mEl && mEl.style.display === "none") {
          mEl.style.display = "";
        }

        // Check if this existing marker needs to open its popup
        const isPendingFromSearch = pendingSelectedPointIdRef.current === pt.id;
        const isFocusFromUrl = Boolean(focusId && pt.id === focusId && handledFocusIdRef.current !== focusId);
        const shouldKeepOpen = currentOpenPointIdRef.current === pt.id;

        if (isPendingFromSearch || isFocusFromUrl || shouldKeepOpen) {
          if (isPendingFromSearch) pendingSelectedPointIdRef.current = null;
          if (isFocusFromUrl) {
            handledFocusIdRef.current = focusId!;
            if (typeof window !== "undefined" && window.history && window.location.search) {
              const url = new URL(window.location.href);
              url.searchParams.delete("focus");
              window.history.replaceState(null, "", url.pathname + (url.search ? url.search : ""));
            }
          }
          currentOpenPointIdRef.current = pt.id;
          if (activePopupRef.current && activePopupRef.current !== existing.popup) {
            try { activePopupRef.current.remove(); } catch (err) {}
            activePopupRef.current = null;
          }
          existing.popup.setLngLat([pt.longitude, pt.latitude]).addTo(map);
          activePopupRef.current = existing.popup;

          if (isPendingFromSearch || isFocusFromUrl) {
            map.flyTo({
              center: [pt.longitude, pt.latitude],
              zoom: 16,
              speed: 1.4,
            });
            fitPopupAfterMove(map, existing.popup);
          }
        }
        return;
      }
      const isYellow = pt.markerColor === "yellow";
      const isGreen = pt.markerColor === "green" || isYellow; // any active client
      const isGray = pt.markerColor === "gray" || pt.isArchived;
      const catLower = pt.category.toLowerCase();
      const icon = isYellow
        ? "⏳"
        : isGreen
        ? "✓"
        : isGray
        ? "📁"
        : catLower.includes("hotel") || catLower.includes("accommodation")
        ? "🏨"
        : catLower.includes("parlour") || catLower.includes("salon") || catLower.includes("beauty") || catLower.includes("hair")
        ? "💇"
        : catLower.includes("cafe")
        ? "☕"
        : "🍽️";

      const el = document.createElement("div");
      el.className = `custom-map-pin ${isGreen ? "ordered-pin" : isGray ? "archived-pin" : "unopened-pin"}`;
      el.style.width = isGreen ? "26px" : "24px";
      el.style.height = isGreen ? "26px" : "24px";
      el.style.borderRadius = "50%";
      el.style.backgroundColor = isYellow ? "#facc15" : isGreen ? "#10b981" : isGray ? "#64748b" : "#ef4444";
      el.style.border = isGreen ? "3px solid #ffffff" : isGray ? "2px solid #ffffff" : "2px solid #ffffff";
      el.style.boxShadow = isYellow
        ? "0 0 14px rgba(250, 204, 21, 0.9), 0 2px 6px rgba(0,0,0,0.3)"
        : isGreen
        ? "0 0 14px rgba(16, 185, 129, 0.85), 0 2px 6px rgba(0,0,0,0.3)"
        : isGray
        ? "0 0 10px rgba(100, 116, 139, 0.85), 0 2px 4px rgba(0,0,0,0.2)"
        : "0 0 12px rgba(239, 68, 68, 0.85), 0 2px 4px rgba(0,0,0,0.2)";
      el.style.cursor = "pointer";
      el.style.userSelect = "none";
      (el.style as any).webkitUserSelect = "none";
      el.style.display = "flex";
      el.style.alignItems = "center";
      el.style.justifyContent = "center";
      el.style.color = "#ffffff";
      el.style.fontSize = isGreen ? "12px" : "11px";
      el.style.fontWeight = "bold";
      el.innerHTML = icon;
      el.title = isYellow
        ? `${pt.name} (🟡 ${pt.pendingOrderCount} Pending - ${pt.orderCount} Orders)`
        : isGreen
        ? `${pt.name} (🟢 Ordered - ${pt.orderCount} Orders)`
        : isGray
        ? `${pt.name} (📁 Archived Client - ${pt.orderCount} Orders)`
        : `${pt.name} (🔴 0 Orders - Hospitality Lead)`;

      const popup = new window.maplibregl.Popup({
        offset: 16,
        closeButton: true,
        closeOnClick: true,
        maxWidth: "280px",
      });

      popup.on("close", () => {
        if (activePopupRef.current === popup) {
          activePopupRef.current = null;
        }
        if (currentOpenPointIdRef.current === pt.id) {
          currentOpenPointIdRef.current = null;
        }
      });

      popup.setDOMContent(
        buildMapPopup(pt, {
          canAddBusiness,
          onView: () => {
            popup.remove();
            leaveFullscreen();
            router.push(`/dashboard/businesses/${pt.id}`);
          },
          onRoute: () => {
            popup.remove();
            handleCalculateRoute(pt);
          },
          onConvert: () => {
            leaveFullscreen();
            setAddFromMapPreset({
              name: pt.name,
              category: pt.category,
              address: pt.address,
              area: pt.area,
              district: pt.district,
              latitude: pt.latitude,
              longitude: pt.longitude,
              phoneRaw: pt.phoneRaw,
            });
          },
          onRestore: () => {
            leaveFullscreen();
            setRestoringTarget(pt);
          },
        })
      );

      const marker = new window.maplibregl.Marker({ element: el })
        .setLngLat([pt.longitude, pt.latitude])
        .addTo(map);

      el.addEventListener("click", (e) => {
        e.stopPropagation();

        // 1. If this exact popup is already open, toggle it closed
        if (activePopupRef.current === popup && popup.isOpen()) {
          popup.remove();
          activePopupRef.current = null;
          currentOpenPointIdRef.current = null;
          return;
        }

        // 2. Close any other popup that might currently be open
        if (activePopupRef.current) {
          try {
            activePopupRef.current.remove();
          } catch (err) {}
          activePopupRef.current = null;
        }

        // 3. Remove any remaining popup DOM elements from map container
        const currentPopups = mapContainerRef.current?.querySelectorAll(".maplibregl-popup");
        currentPopups?.forEach((p) => p.remove());

        // 4. Open this popup at the marker's coordinates
        popup.setLngLat([pt.longitude, pt.latitude]).addTo(map);
        panToFitPopup(map, popup);
        activePopupRef.current = popup;
        currentOpenPointIdRef.current = pt.id;
      });

      if (isGreen) {
        clientMarkersRef.current.push(marker);
      } else {
        prospectMarkersRef.current.push(marker);
      }

      popupsMapRef.current.set(pt.id, { popup, point: pt, marker } as any);

      // If this is the focused business from URL OR pending selected from search OR previously open point, open/keep popup!
      const isPendingFromSearch = pendingSelectedPointIdRef.current === pt.id;
      const isFocusFromUrl = Boolean(focusId && pt.id === focusId && handledFocusIdRef.current !== focusId);
      const shouldKeepOpen = currentOpenPointIdRef.current === pt.id;

      if (isPendingFromSearch || isFocusFromUrl || shouldKeepOpen) {
        if (isPendingFromSearch) {
          pendingSelectedPointIdRef.current = null;
        }
        if (isFocusFromUrl) {
          handledFocusIdRef.current = focusId!;
          if (typeof window !== "undefined" && window.history && window.location.search) {
            const url = new URL(window.location.href);
            url.searchParams.delete("focus");
            window.history.replaceState(null, "", url.pathname + (url.search ? url.search : ""));
          }
        }

        currentOpenPointIdRef.current = pt.id;

        if (activePopupRef.current && activePopupRef.current !== popup) {
          try {
            activePopupRef.current.remove();
          } catch (err) {}
          activePopupRef.current = null;
        }

        popup.setLngLat([pt.longitude, pt.latitude]).addTo(map);
        activePopupRef.current = popup;

        // Fly to location on initial focus or pending search, NOT on background prospect updates!
        if (isPendingFromSearch || isFocusFromUrl) {
          map.flyTo({
            center: [pt.longitude, pt.latitude],
            zoom: 16,
            speed: 1.4,
          });
          fitPopupAfterMove(map, popup);
        }
      }
    });
  }, [mapLoaded, displayedPoints, focusId]);

  // Focus on business selected from search dropdown & open its popup
  const handleSelectBusinessFromSearch = useCallback((pt: UnifiedMapPoint) => {
    if (!mapInstanceRef.current || !window.maplibregl) return;
    const map = mapInstanceRef.current;

    // Check if marker already exists by id OR by close coordinates
    let record = popupsMapRef.current.get(pt.id);
    if (!record) {
      for (const entry of popupsMapRef.current.values()) {
        if (
          Math.abs(entry.point.latitude - pt.latitude) < 0.0001 &&
          Math.abs(entry.point.longitude - pt.longitude) < 0.0001
        ) {
          record = entry;
          break;
        }
      }
    }

    if (record) {
      pendingSelectedPointIdRef.current = null;
      currentOpenPointIdRef.current = pt.id;
      map.flyTo({ center: [pt.longitude, pt.latitude], zoom: 16, speed: 1.4, essential: true });
      map.once("moveend", () => {
        if (activePopupRef.current && activePopupRef.current !== record!.popup) {
          try { activePopupRef.current.remove(); } catch (err) {}
        }
        record!.popup.setLngLat([pt.longitude, pt.latitude]).addTo(map);
        activePopupRef.current = record!.popup;
        panToFitPopup(map, record!.popup);
      });
    } else {
      pendingSelectedPointIdRef.current = pt.id;
      currentOpenPointIdRef.current = pt.id;
      map.flyTo({ center: [pt.longitude, pt.latitude], zoom: 16, speed: 1.4, essential: true });

      if (!pt.isClient) {
        setProspects((prev) => {
          if (prev.some((p) => p.id === pt.id || (Math.abs(p.latitude - pt.latitude) < 0.0001 && Math.abs(p.longitude - pt.longitude) < 0.0001))) {
            return prev;
          }
          return [
            ...prev,
            {
              id: pt.id,
              name: pt.name,
              category: pt.category,
              address: pt.address,
              phoneRaw: pt.phoneRaw || undefined,
              latitude: pt.latitude,
              longitude: pt.longitude,
              isClient: false,
              orderCount: 0,
              markerColor: "red",
            },
          ];
        });
      }
    }
  }, [handleCalculateRoute]);


  // Filter change handler — intercepts district changes to fly map to district center
  const handleFiltersChange = useCallback((newFilters: MapFiltersState) => {
    setFilters(newFilters);

    // When district changes: fly to that district & scan nearby prospects
    if (newFilters.district !== filters.district && newFilters.district !== "ALL") {
      handledFocusIdRef.current = focusId || "__USER_NAVIGATED__";
      if (activePopupRef.current) {
        try {
          activePopupRef.current.remove();
        } catch (e) {}
        activePopupRef.current = null;
      }
      currentOpenPointIdRef.current = null;

      const coords = getDistrictCoordinates(newFilters.district);
      if (coords && mapInstanceRef.current) {
        mapInstanceRef.current.flyTo({
          center: [coords.lng, coords.lat],
          zoom: 12,
          speed: 1.4,
          curve: 1.3,
          essential: true,
        });
        // Scan prospects in that district area
        handleScanArea(coords.lat, coords.lng, 8000);
      }
    }
  }, [filters.district, focusId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4 animate-fade-in">
      <Script
        src="https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.js"
        onLoad={initMap}
      />
      <link
        rel="stylesheet"
        href="https://unpkg.com/maplibre-gl@3.6.2/dist/maplibre-gl.css"
      />

      {/* Filter and Overview Controls with Autocomplete Dropdown */}
      <div className={isFullscreen ? "hidden" : "space-y-4"}>
      <BusinessMapFilters
        filters={filters}
        onChange={handleFiltersChange}
        categories={categories}
        districts={districts}
        areas={areas || []}
        candidateBusinesses={candidatePoints}
        onSelectBusiness={handleSelectBusinessFromSearch}
        stats={filterStats}
      />
      </div>

      <MapNotice
        message={conversionSuccess || scanMessage || locationError}
        onClose={() => {
          setScanMessage(null);
          setConversionSuccess(null);
          setLocationError(null);
        }}
      />

      {/* Map */}
      <div className="grid grid-cols-1 lg:min-h-130">
        {/* Map Canvas */}
        <div className="flex flex-col gap-1.5 min-w-0">
        <div
          ref={mapCanvasRef}
          className={`overflow-hidden max-lg:fixed max-lg:inset-x-0 max-lg:top-0 max-lg:bottom-(--mobile-nav-height) max-lg:z-10 lg:relative lg:flex-1 lg:rounded-2xl lg:border border-slate-200 dark:border-slate-800 lg:shadow-lg lg:min-h-135 ${
            isFullscreen
              ? "map-canvas-fullscreen"
              : ""
          }`}
        >
          <div
            ref={mapContainerRef}
            className={`w-full bg-slate-100 dark:bg-slate-900 ${
              isFullscreen ? "h-screen min-h-screen" : "h-full lg:min-h-135"
            }`}
          />

          {/* Floating Action Button: Scan Nearby Area */}
          {/* On phones the search bar is at the top and the route card needs the bottom */}
          <div className={`absolute left-4 z-20 max-lg:bottom-8 lg:top-4 ${trip ? "max-lg:hidden" : ""}`}>
            <button
              onClick={handleLocateMe}
              disabled={isScanning || isLocating}
              className="px-4 py-2.5 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xl backdrop-blur-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
              title="Fly to your current location and scan 3km nearby area"
            >
              {isScanning || isLocating ? (
                <>
                  <svg className="animate-spin w-4 h-4 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="12" />
                  </svg>
                  <span>Scanning…</span>
                </>
              ) : (
                <>
                  <span className="text-sm">📡</span>
                  <span>Scan Nearby Area</span>
                </>
              )}
            </button>
          </div>

          {/* My Location Button — bottom-right */}
          <button
            onClick={handleMyLocation}
            disabled={isLocating}
            className="absolute bottom-4 max-lg:bottom-8 right-4 z-20 w-11 h-11 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xl backdrop-blur-md transition-all flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50"
            title="Show my location"
          >
            {isLocating ? (
              <svg className="animate-spin w-4 h-4 text-blue-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" strokeDasharray="32" strokeDashoffset="12" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-5 h-5 text-blue-600 dark:text-blue-400"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                <circle cx="12" cy="12" r="8" strokeOpacity="0.3" />
              </svg>
            )}
          </button>

          {/* Top-Right: Exit Fullscreen button (only shown when in fullscreen mode; mobile shows icon only) */}
          {isFullscreen && (
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="absolute top-4 right-4 z-30 h-10 sm:h-auto px-3 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 text-white border border-slate-700 shadow-2xl backdrop-blur-md text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
              title="Exit Fullscreen (Esc)"
            >
              <span className="text-rose-400 font-bold text-sm">✕</span>
              <span className="hidden sm:inline">Exit Fullscreen</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] bg-slate-800 text-slate-300 rounded border border-slate-700">ESC</kbd>
            </button>
          )}

          {/* Bottom-Left: Enter Fullscreen Button (hidden when in fullscreen mode; mobile shows icon only) */}
          {!isFullscreen && (
            <div className="absolute bottom-4 left-4 z-20 hidden lg:flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="h-10 sm:h-11 px-3 sm:px-3.5 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xl backdrop-blur-md transition-all flex items-center justify-center gap-2 text-xs font-bold cursor-pointer active:scale-95"
                title="Full Screen Map"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
                >
                  <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
                </svg>
                <span className="hidden sm:inline font-semibold">Full Screen</span>
              </button>
            </div>
          )}

          {/* Floating Route Information Card */}
          {trip && (
            <RouteCard
              trip={trip}
              from={trip.status === "fixed" && !userLocation ? "Central Hub (Dhaka)" : "📍 Your location"}
              onClose={handleClearRoute}
            />
          )}
        </div>
        <p className="text-right max-lg:fixed max-lg:right-0 max-lg:bottom-(--mobile-nav-height) max-lg:z-10 max-lg:px-1.5 max-lg:rounded-tl-md max-lg:bg-white/75 text-[10px] text-slate-600 lg:px-1 lg:text-[11px] lg:text-slate-500 lg:dark:text-slate-400">
          <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer" className="hover:underline">
            Powered by Geoapify
          </a>{" "}
          | ©{" "}
          <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer" className="hover:underline">
            OpenMapTiles
          </a>{" "}
          ©{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="hover:underline">
            OpenStreetMap
          </a>{" "}
          contributors
        </p>
        </div>
      </div>

      {/* Add Business from Map Modal */}
      {addFromMapPreset && (
        <AddBusinessFromMapModal
          preset={addFromMapPreset}
          onClose={() => setAddFromMapPreset(null)}
          onSuccess={(name, newId, phone) => {
            setConversionSuccess(`✅ "${name}" has been converted to client successfully!`);
            // Remove from prospect leads
            setProspects((prev) => prev.filter((p) => p.name.toLowerCase() !== name.toLowerCase()));
            // Add as registered DB client (0 orders -> red marker)
            if (addFromMapPreset) {
              const newClientPoint: UnifiedMapPoint = {
                id: newId || `client_${Date.now()}`,
                name: name,
                category: addFromMapPreset.category || "Hospitality",
                area: addFromMapPreset.area || "Dhaka",
                district: addFromMapPreset.district || "Dhaka",
                address: addFromMapPreset.address || "Address on record",
                phoneRaw: phone || addFromMapPreset.phoneRaw || null,
                latitude: addFromMapPreset.latitude,
                longitude: addFromMapPreset.longitude,
                isClient: true,
                orderCount: 0,
                markerColor: "green",
              };
              setConvertedClients((prev) => [...prev, newClientPoint]);
              // Swap the lead's popup for the new client's
              activePopupRef.current?.remove();
              pendingSelectedPointIdRef.current = newClientPoint.id;
            }
          }}
        />
      )}

      {/* Restore Business Confirmation Modal */}
      <RestoreBusinessFromMapModal
        business={restoringTarget}
        isOpen={!!restoringTarget}
        isPending={isRestoring}
        onClose={() => setRestoringTarget(null)}
        onConfirm={handleConfirmRestore}
      />
    </div>
  );
}
