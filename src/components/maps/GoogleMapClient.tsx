"use client";

import { MapBusiness, RestaurantProspect, calculateGeoapifyRoute, fetchLiveRestaurantProspects } from "@/actions/map";
import { restoreBusiness } from "@/actions/businesses";
import { getDistrictCoordinates } from "@/lib/district-resolver";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { createRouteLine, getRouteLines } from "@/lib/route-line";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useToast } from "@/components/ui/Toast";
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
    google: any;
    initGoogleMapCallback: () => void;
  }
}

interface GoogleMapProps {
  initialBusinesses: MapBusiness[];
  initialProspects?: RestaurantProspect[];
  categories: string[];
  districts: string[];
  areas: string[];
  apiKey?: string;
  mapId?: string;
  focusId?: string;
  canAddBusiness?: boolean;
}

function clientMarkerTitle(pt: UnifiedMapPoint) {
  return pt.markerColor === "yellow"
    ? `${pt.name} (🟡 ${pt.pendingOrderCount} Pending - ${pt.orderCount} Orders)`
    : `${pt.name} (🟢 Ordered - ${pt.orderCount} Orders)`;
}

export { type UnifiedMapPoint } from "./BusinessMapFilters";

export default function GoogleMapClient({
  initialBusinesses,
  initialProspects,
  categories,
  districts,
  areas,
  apiKey,
  mapId,
  focusId,
  canAddBusiness = true,
}: GoogleMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapCanvasRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const clientMarkersRef = useRef<any[]>([]);
  const prospectMarkersRef = useRef<any[]>([]);
  const activeInfoWindowRef = useRef<any>(null);
  const singleInfoWindowRef = useRef<any>(null);
  const iconCacheRef = useRef<Map<string, any>>(new Map());
  const markersMapRef = useRef<Map<string, { marker: any; point: UnifiedMapPoint }>>(new Map());
  const userMarkerRef = useRef<any>(null);
  const userCircleRef = useRef<any>(null);
  const routeOverlayRef = useRef<any>(null);
  const directionsRendererRef = useRef<any>(null);
  const pendingSelectedPointIdRef = useRef<string | null>(null);
  const handledFocusIdRef = useRef<string | null>(null);
  const currentOpenPointIdRef = useRef<string | null>(null);
  const flightAnimationRef = useRef<number | null>(null);

  const router = useRouter();
  const toast = useToast();
  const [isPending, startTransition] = useTransition();
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoringTarget, setRestoringTarget] = useState<UnifiedMapPoint | null>(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Live Prospects / Leads State (Red Markers)
  const [prospects, setProspects] = useState<RestaurantProspect[]>(initialProspects || []);
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  // Add business from map modal preset
  const [addFromMapPreset, setAddFromMapPreset] = useState<MapPointPreset | null>(null);
  const [conversionSuccess, setConversionSuccess] = useState<string | null>(null);

  // User live location state
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);


  const userLocationRef = useRef<{ lat: number; lng: number } | null>(null);
  userLocationRef.current = userLocation;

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
        if (mapInstanceRef.current && window.google?.maps?.event) {
          window.google.maps.event.trigger(mapInstanceRef.current, "resize");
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
      if (mapInstanceRef.current && window.google?.maps?.event) {
        window.google.maps.event.trigger(mapInstanceRef.current, "resize");
      }
      window.dispatchEvent(new Event("resize"));
    }, 60);

    const timer2 = setTimeout(() => {
      if (mapInstanceRef.current && window.google?.maps?.event) {
        window.google.maps.event.trigger(mapInstanceRef.current, "resize");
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


  // Filters state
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

  // Prospect points transformed to unified points (Red or Gray Markers)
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
        isClient: !p.isArchived && p.isClient,
        isArchived: p.isArchived,
        orderCount: p.orderCount || 0,
        markerColor: p.isArchived ? ("gray" as const) : ("red" as const),
        externalPlaceId: p.id,
      }));
  }, [prospects]);

  // Combined candidate points strictly filtered by non-search filters (Category, District, Marker Color)
  // These are both rendered on the map and used for search autocomplete suggestions!
  const candidatePoints = useMemo(() => {
    const combined = [...clientPoints, ...prospectPoints];
    return combined.filter((pt) => {
      // Order color filter
      if (filters.orderColor === "GREEN" && pt.markerColor !== "green") return false;
      if (filters.orderColor === "YELLOW" && pt.markerColor !== "yellow") return false;
      if (filters.orderColor === "GRAY" && pt.markerColor !== "gray") return false;
      if (filters.orderColor === "RED" && pt.markerColor !== "red") return false;

      // Category filter
      if (
        filters.category !== "ALL" &&
        !pt.category.toLowerCase().includes(filters.category.toLowerCase())
      ) {
        return false;
      }

      // District filter: only apply to DB clients — prospect/red markers are geo-scanned
      // around the district center so they naturally belong there; hardcoded district field
      // on them is always "Dhaka" regardless of where they are.
      if (filters.district !== "ALL" && pt.isClient && pt.district !== filters.district) {
        return false;
      }

      return true;
    });
  }, [clientPoints, prospectPoints, filters.orderColor, filters.category, filters.district]);

  // Points displayed on map (respects the active combined filters)
  const displayedPoints = candidatePoints;

  const greenCount = displayedPoints.filter((p) => p.markerColor === "green").length;
  const yellowCount = displayedPoints.filter((p) => p.markerColor === "yellow").length;
  const grayCount = displayedPoints.filter((p) => p.markerColor === "gray").length;
  const redCount = displayedPoints.filter((p) => p.markerColor === "red").length;
  const unlocatedClients = initialBusinesses.filter((b) => b.latitude == null || b.longitude == null);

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


  // Place pulsing dot on user location
  const placePulsingDot = useCallback((map: any, lat: number, lng: number) => {
    if (userMarkerRef.current) {
      userMarkerRef.current.setMap(null);
      userMarkerRef.current = null;
    }
    if (userCircleRef.current) {
      userCircleRef.current.setMap(null);
      userCircleRef.current = null;
    }

    // Crisp native blue location dot (no semi-transparent overlay circle)
    const marker = new window.google.maps.Marker({
      position: { lat, lng },
      map,
      title: "You are here",
      icon: {
        path: window.google.maps.SymbolPath.CIRCLE,
        scale: 8,
        fillColor: "#2563eb",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 2.5,
      },
      zIndex: 9999,
    });

    const infoWindow = new window.google.maps.InfoWindow({
      content: `<div class="map-popup-inner" style="min-width:auto;padding:6px 10px;"><span style="font-size:12px;font-weight:600;">📍 You are here</span></div>`,
    });

    infoWindow.addListener("closeclick", () => {
      if (activeInfoWindowRef.current === infoWindow) {
        activeInfoWindowRef.current = null;
      }
    });

    marker.addListener("click", () => {
      if (activeInfoWindowRef.current === infoWindow) {
        infoWindow.close();
        activeInfoWindowRef.current = null;
        return;
      }
      if (activeInfoWindowRef.current) {
        activeInfoWindowRef.current.close();
        activeInfoWindowRef.current = null;
      }
      activeInfoWindowRef.current = infoWindow;
      infoWindow.open(map, marker);
    });

    userMarkerRef.current = marker;
  }, []);

  // Smooth cinematic flyTo animation for Google Maps (matches MapLibre flyTo experience)
  const flyToGoogleMap = useCallback(
    (
      map: any,
      targetLat: number,
      targetLng: number,
      targetZoom: number = 16,
      options?: {
        duration?: number;
        onComplete?: () => void;
      }
    ) => {
      if (!map || !window.google) return;

      // Cancel any running flight animation
      if (flightAnimationRef.current !== null) {
        cancelAnimationFrame(flightAnimationRef.current);
        flightAnimationRef.current = null;
      }

      const startCenter = map.getCenter();
      if (!startCenter) {
        map.setCenter({ lat: targetLat, lng: targetLng });
        map.setZoom(targetZoom);
        options?.onComplete?.();
        return;
      }

      const startLat = startCenter.lat();
      const startLng = startCenter.lng();
      const startZoom = typeof map.getZoom === "function" ? map.getZoom() : 14;

      const dLat = targetLat - startLat;
      const dLng = targetLng - startLng;
      const distanceDeg = Math.sqrt(dLat * dLat + dLng * dLng);

      // If already at the exact spot and zoom, complete immediately
      if (distanceDeg < 0.00005 && Math.abs(targetZoom - startZoom) < 0.3) {
        options?.onComplete?.();
        return;
      }

      // Dynamic duration based on travel distance (600ms - 1300ms)
      const duration =
        options?.duration ||
        (distanceDeg > 0.3 ? 1250 : distanceDeg > 0.05 ? 950 : 650);

      // Parabolic zoom curve: zoom out slightly mid-flight for bird's-eye perspective (like MapLibre)
      const isFar = distanceDeg > 0.015;
      const minZoom = Math.min(startZoom, targetZoom);
      let dipZoom = minZoom;
      if (distanceDeg > 0.4) {
        dipZoom = Math.max(7, minZoom - 4);
      } else if (distanceDeg > 0.1) {
        dipZoom = Math.max(9, minZoom - 2.5);
      } else if (isFar) {
        dipZoom = Math.max(11, minZoom - 1.5);
      }

      const startTime = performance.now();

      // Smooth cubic ease-in-out curve
      const easeInOutCubic = (t: number) =>
        t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      const animate = (currentTime: number) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = easeInOutCubic(progress);

        const curLat = startLat + dLat * ease;
        const curLng = startLng + dLng * ease;

        let curZoom = startZoom + (targetZoom - startZoom) * ease;
        if (isFar) {
          if (progress < 0.5) {
            const p = easeInOutCubic(progress * 2);
            curZoom = startZoom + (dipZoom - startZoom) * p;
          } else {
            const p = easeInOutCubic((progress - 0.5) * 2);
            curZoom = dipZoom + (targetZoom - dipZoom) * p;
          }
        }

        if (typeof map.moveCamera === "function") {
          map.moveCamera({
            center: { lat: curLat, lng: curLng },
            zoom: curZoom,
          });
        } else {
          map.setCenter({ lat: curLat, lng: curLng });
          map.setZoom(Math.round(curZoom));
        }

        if (progress < 1) {
          flightAnimationRef.current = requestAnimationFrame(animate);
        } else {
          flightAnimationRef.current = null;
          if (typeof map.moveCamera === "function") {
            map.moveCamera({ center: { lat: targetLat, lng: targetLng }, zoom: targetZoom });
          } else {
            map.setCenter({ lat: targetLat, lng: targetLng });
            map.setZoom(targetZoom);
          }
          options?.onComplete?.();
        }
      };

      flightAnimationRef.current = requestAnimationFrame(animate);
    },
    []
  );

  // Fly/pan to user's real location, reset filters, and scan 3km around (Scan Nearby Area)
  // While a route is being followed, this button only brings the map back to the user
  const handleMyLocation = () => {
    const map = mapInstanceRef.current;
    if (map && userMarkerRef.current && (trip?.status === "live" || trip?.status === "rerouting")) {
      map.panTo(userMarkerRef.current.getPosition());
      return;
    }
    handleLocateMe();
  };

  const handleLocateMe = () => {
    if (!mapInstanceRef.current || !window.google) return;
    const map = mapInstanceRef.current;

    // User explicitly triggered current location: dismiss lingering InfoWindow & prevent auto-snap back
    handledFocusIdRef.current = focusId || "__USER_NAVIGATED__";
    if (activeInfoWindowRef.current) {
      activeInfoWindowRef.current.close();
      activeInfoWindowRef.current = null;
      currentOpenPointIdRef.current = null;
    }

    // Reset all filters so that all nearby client businesses and leads are visible
    setFilters({
      q: "",
      category: "ALL",
      district: "ALL",
      area: "ALL",
      orderColor: "ALL",
    });
    handleClearRoute();

    const executeLocateAndScan = (lat: number, lng: number) => {
      setUserLocation({ lat, lng });
      placePulsingDot(map, lat, lng);
      window.google.maps.event.trigger(map, "resize");
      flyToGoogleMap(map, lat, lng, 15, {
        onComplete: () => {
          handleScanArea(lat, lng, 3000);
        },
      });
    };

    if (userLocation) {
      executeLocateAndScan(userLocation.lat, userLocation.lng);
    }

    if (navigator.geolocation) {
      setIsLocating(true);
      setLocationError(null);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setIsLocating(false);
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (!map) return;
          // Re-scan only if we didn't have userLocation or if moved by >50 meters
          if (!userLocation || Math.abs(userLocation.lat - lat) > 0.0005 || Math.abs(userLocation.lng - lng) > 0.0005) {
            executeLocateAndScan(lat, lng);
          } else {
            placePulsingDot(map, lat, lng);
          }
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
    } else if (!userLocation) {
      setLocationError("⚠️ Geolocation is not supported by your browser.");
    }
  };

  // Draws the route above the pins; Google's own Polyline always sits below them
  const showRouteLine = useCallback(
    (map: any, lines: [number, number][][], start: [number, number], end: [number, number]) => {
      routeOverlayRef.current?.setMap(null);
      const { svg, draw } = createRouteLine(lines, start, end);
      const overlay = new window.google.maps.OverlayView();
      // This pane is above the pins and below the info windows
      overlay.onAdd = () => overlay.getPanes().overlayMouseTarget.appendChild(svg);
      overlay.draw = () => {
        const projection = overlay.getProjection();
        draw(([lng, lat]) => projection.fromLatLngToDivPixel(new window.google.maps.LatLng(lat, lng)));
      };
      overlay.onRemove = () => svg.remove();
      overlay.setMap(map);
      routeOverlayRef.current = overlay;
    },
    []
  );

  const { trip, start: startTrip, stop: stopTrip } = useLiveRoute({
    onMove: (lat, lng) => {
      const map = mapInstanceRef.current;
      if (!map || !window.google) return;
      const marker = userMarkerRef.current;
      if (!marker) {
        placePulsingDot(map, lat, lng);
      } else {
        const projection = routeOverlayRef.current?.getProjection();
        const pixel = (position: any) => projection.fromLatLngToContainerPixel(position);
        const next = new window.google.maps.LatLng(lat, lng);
        const previous = marker.getPosition();
        marker.setPosition(next);
        if (projection) {
          const { clientWidth: width, clientHeight: height } = map.getDiv();
          if (leftView(pixel(previous), pixel(next), { width, height, top: mapTopInset(map.getDiv()) })) map.panTo(next);
        }
      }
      setUserLocation({ lat, lng });
    },
    draw: (lines, start, end) => {
      if (mapInstanceRef.current) showRouteLine(mapInstanceRef.current, lines, start, end);
    },
  });

  // Helper to execute Google / Geoapify road route calculation
  const executeGoogleRoute = useCallback(
    async (startLat: number, startLng: number, pt: UnifiedMapPoint, follow = true) => {
      const map = mapInstanceRef.current;
      if (!map || !window.google) return;

      setIsRouting(true);
      const destLat = pt.latitude;
      const destLng = pt.longitude;

      // Clear previous route line and renderer
      if (routeOverlayRef.current) {
        routeOverlayRef.current.setMap(null);
        routeOverlayRef.current = null;
      }
      if (directionsRendererRef.current) {
        directionsRendererRef.current.setMap(null);
      }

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

          const bounds = new window.google.maps.LatLngBounds();
          lines.forEach((line) => line.forEach(([lng, lat]) => bounds.extend({ lat, lng })));
          bounds.extend({ lat: startLat, lng: startLng });
          bounds.extend({ lat: destLat, lng: destLng });
          map.fitBounds(bounds, routePadding(map.getDiv()));
          return;
        }
      } catch (err: any) {
        console.warn("Server road route had issue, checking DirectionsService fallback...", err);
      }

      try {
        if (window.google.maps.DirectionsService) {
          const directionsService = new window.google.maps.DirectionsService();
          if (!directionsRendererRef.current) {
            directionsRendererRef.current = new window.google.maps.DirectionsRenderer({
              map,
              suppressMarkers: false,
              suppressPolylines: true, // drawn above the pins by showRouteLine instead
            });
          } else {
            directionsRendererRef.current.setMap(map);
          }

          directionsService.route(
            {
              origin: { lat: startLat, lng: startLng },
              destination: { lat: destLat, lng: destLng },
              travelMode: window.google.maps.TravelMode.DRIVING,
            },
            (result: any, status: any) => {
              if (status === window.google.maps.DirectionsStatus.OK) {
                directionsRendererRef.current.setDirections(result);
                const path: [number, number][] = result.routes[0].overview_path.map((p: any) => [p.lng(), p.lat()]);
                showRouteLine(map, [path], [startLng, startLat], [destLng, destLat]);
                const leg = result.routes[0].legs[0];
                startTrip(
                  { name: pt.name, lat: destLat, lng: destLng },
                  { lines: [path], meters: leg.distance.value, seconds: leg.duration.value },
                  follow
                );
              }
            }
          );
        }
      } catch (err: any) {
        alert("Route error: " + err.message);
      } finally {
        setIsRouting(false);
      }
    },
    [showRouteLine, startTrip]
  );

  // Road Route calculation starting from current user location
  const handleCalculateRoute = useCallback(
    async (pt: UnifiedMapPoint) => {
      if (!mapInstanceRef.current || !window.google) return;

      const currentUserLocation = userLocationRef.current;
      // If userLocation is already available, calculate directly from user's current location!
      if (currentUserLocation) {
        executeGoogleRoute(currentUserLocation.lat, currentUserLocation.lng, pt);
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
            executeGoogleRoute(lat, lng, pt);
          },
          () => {
            const center = mapInstanceRef.current?.getCenter();
            const fallbackLat = center ? (typeof center.lat === "function" ? center.lat() : center.lat) : 23.7405;
            const fallbackLng = center ? (typeof center.lng === "function" ? center.lng() : center.lng) : 90.3846;
            executeGoogleRoute(fallbackLat, fallbackLng, pt, false);
          },
          { enableHighAccuracy: true, timeout: 6000 }
        );
      } else {
        executeGoogleRoute(23.7405, 90.3846, pt, false);
      }
    },
    [executeGoogleRoute, placePulsingDot]
  );

  const handleClearRoute = () => {
    stopTrip();
    if (routeOverlayRef.current) {
      routeOverlayRef.current.setMap(null);
      routeOverlayRef.current = null;
    }
    if (directionsRendererRef.current) {
      directionsRendererRef.current.setMap(null);
    }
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
        const entry = markersMapRef.current.get(target.id);
        if (entry && window.google) {
          entry.point.markerColor = "green";
          entry.point.isArchived = false;
          entry.point.isClient = true;
          entry.marker.setIcon(getMarkerIcon("green", entry.point.category));
          entry.marker.setTitle(`${target.name} (🟢 Ordered - ${entry.point.orderCount} Orders)`);
          if (currentOpenPointIdRef.current === target.id) openPointInfoWindow(entry.point, entry.marker);
        }
        setRestoringTarget(null);
        router.refresh();
      }
    });
  };


  // Helper: Create custom Google Map pin icon (cached by markerColor + icon emoji)
  const getMarkerIcon = useCallback((markerColor: UnifiedMapPoint["markerColor"], category: string) => {
    if (!window.google) return undefined;

    const isYellow = markerColor === "yellow";
    const isGreen = markerColor === "green" || isYellow; // any active client
    const isGray = markerColor === "gray";
    const catLower = category.toLowerCase();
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

    const cacheKey = `${markerColor}_${icon}`;
    if (iconCacheRef.current.has(cacheKey)) {
      return iconCacheRef.current.get(cacheKey);
    }

    const color = isYellow ? "#facc15" : isGreen ? "#10b981" : isGray ? "#64748b" : "#ef4444";
    const size = isGreen ? 28 : 26;
    const radius = isGreen ? 12 : 11;

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="${color}" stroke="#ffffff" stroke-width="2.5"/>
        <text x="${size / 2}" y="${size / 2 + 4}" font-size="${isGreen ? 12 : 11}" font-weight="bold" fill="#ffffff" text-anchor="middle" dominant-baseline="central" font-family="system-ui, -apple-system, sans-serif">${icon}</text>
      </svg>
    `;

    const iconObj = {
      url: "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg.trim()),
      scaledSize: new window.google.maps.Size(size, size),
      anchor: new window.google.maps.Point(size / 2, size / 2),
    };

    iconCacheRef.current.set(cacheKey, iconObj);
    return iconObj;
  }, []);

  // Initialize Google Map
  useEffect(() => {
    window.initGoogleMapCallback = () => {
      if (!window.google || !mapContainerRef.current || mapInstanceRef.current) return;

      const targetPoint = focusId ? initialBusinesses.find((b) => b.id === focusId) : null;
      const initialCenter =
        targetPoint && targetPoint.latitude != null && targetPoint.longitude != null
          ? { lat: Number(targetPoint.latitude), lng: Number(targetPoint.longitude) }
          : { lat: 23.7405, lng: 90.3846 };
      const initialZoom = targetPoint ? 16 : 13;

      const mapOptions: any = {
        center: initialCenter,
        zoom: initialZoom,
        isFractionalZoomEnabled: true,
        mapTypeControl: false,
        streetViewControl: false,
        fullscreenControl: false,
        // One finger moves the map on phones, where it fills the screen
        gestureHandling: window.matchMedia("(max-width: 1023px)").matches ? "greedy" : "auto",
      };
      if (mapId && mapId !== "DEMO_MAP_ID") {
        mapOptions.mapId = mapId;
      }

      const map = new window.google.maps.Map(mapContainerRef.current, mapOptions);

      // Close any active info window when clicking map background
      map.addListener("click", () => {
        if (activeInfoWindowRef.current) {
          activeInfoWindowRef.current.close();
          activeInfoWindowRef.current = null;
          currentOpenPointIdRef.current = null;
        }
      });

      // Cancel running flight animation if user interacts / drags map
      map.addListener("dragstart", () => {
        if (flightAnimationRef.current !== null) {
          cancelAnimationFrame(flightAnimationRef.current);
          flightAnimationRef.current = null;
        }
      });

      mapInstanceRef.current = map;
      setMapLoaded(true);

      // Check user location on initial load and scan 3km around (only pan to user if no focusId)
      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            setUserLocation({ lat, lng });
            placePulsingDot(map, lat, lng);
            if (!focusId) {
              flyToGoogleMap(map, lat, lng, 15, {
                onComplete: () => {
                  handleScanArea(lat, lng, 3000);
                },
              });
            }
          },
          () => {
            if (!focusId) {
              handleScanArea(23.7405, 90.3846, 3000);
            }
          },
          { enableHighAccuracy: true, timeout: 5000 }
        );
      } else if (!focusId) {
        handleScanArea(23.7405, 90.3846, 3000);
      }
    };

    if (window.google?.maps && mapContainerRef.current && !mapInstanceRef.current) {
      window.initGoogleMapCallback();
    }
  }, [mapId, placePulsingDot, flyToGoogleMap]);

  // Single reusable InfoWindow opener with custom close & route listeners
  const openPointInfoWindow = useCallback(
    (pt: UnifiedMapPoint, marker: any, isDirectMarkerClick: boolean = false) => {
      if (!mapInstanceRef.current || !window.google) return;
      const map = mapInstanceRef.current;

      // 1. Toggle off ONLY when directly clicking the map pin that is already open
      if (isDirectMarkerClick && activeInfoWindowRef.current && currentOpenPointIdRef.current === pt.id) {
        activeInfoWindowRef.current.close();
        activeInfoWindowRef.current = null;
        currentOpenPointIdRef.current = null;
        return;
      }

      // 2. Close any other open popup
      if (activeInfoWindowRef.current) {
        activeInfoWindowRef.current.close();
        activeInfoWindowRef.current = null;
      }

      // 3. Ensure single InfoWindow instance exists
      if (!singleInfoWindowRef.current) {
        singleInfoWindowRef.current = new window.google.maps.InfoWindow({
          maxWidth: 280,
          disableAutoPan: true, // Google does not know about our floating search bar, so we pan ourselves
        });
        singleInfoWindowRef.current.addListener("closeclick", () => {
          activeInfoWindowRef.current = null;
          currentOpenPointIdRef.current = null;
        });
      }

      const infoWindow = singleInfoWindowRef.current;
      const closePopup = () => {
        infoWindow.close();
        if (activeInfoWindowRef.current === infoWindow) {
          activeInfoWindowRef.current = null;
          currentOpenPointIdRef.current = null;
        }
      };
      const content = buildMapPopup(pt, {
        canAddBusiness,
        onView: () => {
          closePopup();
          leaveFullscreen();
          router.push(`/dashboard/businesses/${pt.id}`);
        },
        onRoute: () => {
          closePopup();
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
      });

      // Google's own close button is hidden by our styles
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "map-popup-close-btn";
      closeBtn.textContent = "✕";
      closeBtn.setAttribute("aria-label", "Close");
      closeBtn.onclick = (e) => {
        e.stopPropagation();
        closePopup();
      };
      content.append(closeBtn);

      infoWindow.setContent(content);

      if (marker) {
        marker.setVisible(true);
        if (!marker.getMap()) {
          marker.setMap(map);
        }
      }

      window.google.maps.event.addListenerOnce(infoWindow, "domready", () => {
        requestAnimationFrame(() => {
          const box = content.closest<HTMLElement>(".gm-style-iw-c");
          if (!box) return;
          const [x, y] = panToFit(map.getDiv(), box);
          if (x !== 0 || y !== 0) map.panBy(x, y);
        });
      });
      infoWindow.setPosition({ lat: pt.latitude, lng: pt.longitude });

      if (marker) {
        infoWindow.open({
          map,
          anchor: marker,
          shouldFocus: false,
        });
      } else {
        infoWindow.open({
          map,
          shouldFocus: false,
        });
      }

      activeInfoWindowRef.current = infoWindow;
      currentOpenPointIdRef.current = pt.id;
    },
    [handleCalculateRoute, canAddBusiness, router] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Render / sync green DB client markers (reconciled differentially to preserve open popups)
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !window.google) return;
    const map = mapInstanceRef.current;

    const currentIds = new Set(clientPoints.map((p) => p.id));

    // Clear only client markers that are no longer in clientPoints AND not currently active in popup
    const remainingMarkers: any[] = [];
    clientMarkersRef.current.forEach((m) => {
      const ptId = (m as any).__pointId;
      if (ptId && !currentIds.has(ptId) && ptId !== currentOpenPointIdRef.current) {
        m.setMap(null);
        markersMapRef.current.delete(ptId);
      } else {
        remainingMarkers.push(m);
      }
    });
    clientMarkersRef.current = remainingMarkers;

    clientPoints.forEach((pt) => {
      const existing = markersMapRef.current.get(pt.id);
      if (!existing) {
        const iconConfig = getMarkerIcon(pt.markerColor, pt.category);
        const marker = new window.google.maps.Marker({
          position: { lat: pt.latitude, lng: pt.longitude },
          map,
          title: clientMarkerTitle(pt),
          icon: iconConfig,
          zIndex: 100, // Client markers always stay on top of prospect pins
        });
        (marker as any).__pointId = pt.id;

        marker.addListener("click", (e: any) => {
          e?.stop?.();
          // Read the current point: its orders may have changed since the pin was drawn
          openPointInfoWindow(markersMapRef.current.get(pt.id)?.point ?? pt, marker, true);
        });

        clientMarkersRef.current.push(marker);
        markersMapRef.current.set(pt.id, { marker, point: pt });
      } else {
        (existing.marker as any).__pointId = pt.id;
        existing.marker.setIcon(getMarkerIcon(pt.markerColor, pt.category));
        existing.marker.setTitle(clientMarkerTitle(pt));
        existing.point = pt;
        if (!existing.marker.getMap()) {
          existing.marker.setMap(map);
        }
      }
    });
  }, [mapLoaded, clientPoints, getMarkerIcon, openPointInfoWindow]);

  // Render / sync red live prospect and gray archived markers
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !window.google) return;
    const map = mapInstanceRef.current;

    const currentIds = new Set(prospectPoints.map((p) => p.id));

    // Clear only prospect markers that are no longer in prospectPoints AND not currently active in popup
    const remainingMarkers: any[] = [];
    prospectMarkersRef.current.forEach((m) => {
      const ptId = (m as any).__pointId;
      if (ptId && !currentIds.has(ptId) && ptId !== currentOpenPointIdRef.current) {
        m.setMap(null);
        markersMapRef.current.delete(ptId);
      } else {
        remainingMarkers.push(m);
      }
    });
    prospectMarkersRef.current = remainingMarkers;

    prospectPoints.forEach((pt) => {
      const existing = markersMapRef.current.get(pt.id);
      if (!existing) {
        const iconConfig = getMarkerIcon(pt.markerColor, pt.category);
        const marker = new window.google.maps.Marker({
          position: { lat: pt.latitude, lng: pt.longitude },
          map,
          title:
            pt.markerColor === "gray"
              ? `${pt.name} (📁 Archived - ${pt.orderCount} Past Orders)`
              : `${pt.name} (🔴 0 Orders - Hospitality Lead)`,
          icon: iconConfig,
          zIndex: pt.markerColor === "gray" ? 50 : 10,
        });
        (marker as any).__pointId = pt.id;

        marker.addListener("click", (e: any) => {
          e?.stop?.();
          openPointInfoWindow(pt, marker, true);
        });

        prospectMarkersRef.current.push(marker);
        markersMapRef.current.set(pt.id, { marker, point: pt });
      } else {
        (existing.marker as any).__pointId = pt.id;
        existing.point = pt;
        if (!existing.marker.getMap()) {
          existing.marker.setMap(map);
        }
      }
    });
  }, [mapLoaded, prospectPoints, getMarkerIcon, openPointInfoWindow]);

  // Instantly toggle marker visibility based on active filters (fast, no re-instantiation!)
  useEffect(() => {
    if (!mapLoaded) return;

    markersMapRef.current.forEach(({ marker, point: pt }) => {
      let isVisible = true;

      // Order color filter
      if (filters.orderColor === "GREEN" && pt.markerColor !== "green") isVisible = false;
      if (filters.orderColor === "YELLOW" && pt.markerColor !== "yellow") isVisible = false;
      if (filters.orderColor === "GRAY" && pt.markerColor !== "gray") isVisible = false;
      if (filters.orderColor === "RED" && pt.markerColor !== "red") isVisible = false;

      // Category filter
      if (
        filters.category !== "ALL" &&
        !pt.category.toLowerCase().includes(filters.category.toLowerCase())
      ) {
        isVisible = false;
      }

      // District filter (only applies to DB clients)
      if (filters.district !== "ALL" && pt.isClient && pt.district !== filters.district) {
        isVisible = false;
      }

      marker.setVisible(isVisible);

      if (!isVisible && activeInfoWindowRef.current && currentOpenPointIdRef.current === pt.id) {
        activeInfoWindowRef.current.close();
        activeInfoWindowRef.current = null;
        currentOpenPointIdRef.current = null;
      }
    });
  }, [mapLoaded, filters]);

  // Auto-open InfoWindow when focusId or search dropdown item is selected
  useEffect(() => {
    if (!mapLoaded || !mapInstanceRef.current || !window.google) return;
    const map = mapInstanceRef.current;

    const isFocusTarget = Boolean(focusId && handledFocusIdRef.current !== focusId);
    const targetId = pendingSelectedPointIdRef.current || (isFocusTarget ? focusId : null);
    if (!targetId) return;

    const entry = markersMapRef.current.get(targetId);
    if (entry) {
      if (isFocusTarget && targetId === focusId) {
        handledFocusIdRef.current = focusId;
        if (typeof window !== "undefined" && window.history && window.location.search) {
          const url = new URL(window.location.href);
          url.searchParams.delete("focus");
          window.history.replaceState(null, "", url.pathname + (url.search ? url.search : ""));
        }
      }
      entry.marker.setVisible(true);
      flyToGoogleMap(map, entry.point.latitude, entry.point.longitude, 16, {
        onComplete: () => {
          openPointInfoWindow(entry.point, entry.marker, false);
        },
      });
      pendingSelectedPointIdRef.current = null;
    }
  }, [mapLoaded, focusId, prospectPoints, openPointInfoWindow, flyToGoogleMap]);

  // Focus on business selected from search dropdown & open its InfoWindow
  const handleSelectBusinessFromSearch = useCallback(
    (pt: UnifiedMapPoint) => {
      if (!mapInstanceRef.current || !window.google) return;
      const map = mapInstanceRef.current;

      // Reset any active filters that would hide this business
      setFilters((prev) => {
        const next = { ...prev };
        let changed = false;
        if (pt.isClient && prev.district !== "ALL" && pt.district !== prev.district) {
          next.district = "ALL";
          changed = true;
        }
        if (prev.orderColor === "GREEN" && pt.markerColor !== "green") {
          next.orderColor = "ALL";
          changed = true;
        }
        if (prev.orderColor === "YELLOW" && pt.markerColor !== "yellow") {
          next.orderColor = "ALL";
          changed = true;
        }
        if (prev.orderColor === "GRAY" && pt.markerColor !== "gray") {
          next.orderColor = "ALL";
          changed = true;
        }
        if (prev.orderColor === "RED" && pt.markerColor !== "red") {
          next.orderColor = "ALL";
          changed = true;
        }
        if (prev.category !== "ALL" && !pt.category.toLowerCase().includes(prev.category.toLowerCase())) {
          next.category = "ALL";
          changed = true;
        }
        return changed ? next : prev;
      });

      // Check if marker already exists by id OR by close coordinates
      let record = markersMapRef.current.get(pt.id);
      if (!record) {
        for (const entry of markersMapRef.current.values()) {
          if (
            Math.abs(entry.point.latitude - pt.latitude) < 0.0001 &&
            Math.abs(entry.point.longitude - pt.longitude) < 0.0001
          ) {
            record = entry;
            break;
          }
        }
      }

      if (!record) {
        // Business doesn't have a rendered marker yet.
        // Instantiate marker immediately on Google Map so user gets instant response
        const iconConfig = getMarkerIcon(pt.markerColor, pt.category);
        const newMarker = new window.google.maps.Marker({
          position: { lat: pt.latitude, lng: pt.longitude },
          map,
          title:
            pt.markerColor === "green" || pt.markerColor === "yellow"
              ? clientMarkerTitle(pt)
              : pt.markerColor === "gray"
              ? `${pt.name} (📁 Archived - ${pt.orderCount} Past Orders)`
              : `${pt.name} (🔴 0 Orders - Hospitality Lead)`,
          icon: iconConfig,
          zIndex: pt.isClient ? 100 : pt.markerColor === "gray" ? 50 : 10,
        });
        (newMarker as any).__pointId = pt.id;

        newMarker.addListener("click", (e: any) => {
          e?.stop?.();
          openPointInfoWindow(pt, newMarker, true);
        });

        markersMapRef.current.set(pt.id, { marker: newMarker, point: pt });
        record = { marker: newMarker, point: pt };

        if (pt.isClient) {
          clientMarkersRef.current.push(newMarker);
        } else {
          prospectMarkersRef.current.push(newMarker);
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

      pendingSelectedPointIdRef.current = null;
      record.marker.setVisible(true);

      // Smooth cinematic fly to destination, then open InfoWindow
      flyToGoogleMap(map, pt.latitude, pt.longitude, 16, {
        onComplete: () => {
          if (record?.marker) {
            record.marker.setVisible(true);
            openPointInfoWindow(record.point, record.marker, false);
          }
        },
      });
    },
    [getMarkerIcon, openPointInfoWindow, flyToGoogleMap]
  );

  // Filter change handler — intercepts district changes to pan Google Map to district center
  const handleFiltersChange = useCallback((newFilters: MapFiltersState) => {
    setFilters(newFilters);

    // When district changes: fly Google Map to district center & scan nearby prospects
    if (newFilters.district !== filters.district && newFilters.district !== "ALL") {
      handledFocusIdRef.current = focusId || "__USER_NAVIGATED__";
      if (activeInfoWindowRef.current) {
        activeInfoWindowRef.current.close();
        activeInfoWindowRef.current = null;
        currentOpenPointIdRef.current = null;
      }

      const coords = getDistrictCoordinates(newFilters.district);
      if (coords && mapInstanceRef.current) {
        flyToGoogleMap(mapInstanceRef.current, coords.lat, coords.lng, 12, {
          onComplete: () => {
            handleScanArea(coords.lat, coords.lng, 8000);
          },
        });
      }
    }
  }, [filters.district, flyToGoogleMap, focusId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-4 animate-fade-in">
      {apiKey && (
        <Script
          src={`https://maps.googleapis.com/maps/api/js?key=${apiKey}&callback=initGoogleMapCallback&libraries=places,geometry`}
          strategy="afterInteractive"
        />
      )}

      {/* Universal Shared Filters with Autocomplete Dropdown */}
      <div className={isFullscreen ? "hidden" : "space-y-4"}>
        <BusinessMapFilters
        filters={filters}
        onChange={handleFiltersChange}
        categories={categories}
        districts={districts}
        areas={areas}
        candidateBusinesses={candidatePoints}
        onSelectBusiness={handleSelectBusinessFromSearch}
        stats={{
          total: displayedPoints.length,
          located: displayedPoints.length,
          unlocated: unlocatedClients.length,
          green: greenCount,
          yellow: yellowCount,
          gray: grayCount,
          red: redCount,
        }}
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
        <div
          ref={mapCanvasRef}
          className={`overflow-hidden max-lg:fixed max-lg:inset-x-0 max-lg:top-0 max-lg:bottom-(--mobile-nav-height) max-lg:z-10 lg:relative lg:rounded-2xl lg:border border-slate-200 dark:border-slate-800 lg:shadow-lg lg:min-h-135 ${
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

          {!apiKey && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/90 dark:bg-slate-950/90 backdrop-blur-md p-6 sm:p-8 text-center space-y-4 z-30">
              <span className="text-4xl">🔑</span>
              <h3 className="text-lg md:text-xl font-bold text-slate-900 dark:text-slate-100">
                Google Maps API Key Required
              </h3>
              <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 max-w-md">
                Add <code className="text-blue-600 dark:text-blue-400 font-mono bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 rounded border border-blue-100 dark:border-transparent">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> to{" "}
                <code className="text-blue-600 dark:text-blue-400 font-mono bg-blue-50 dark:bg-blue-500/10 px-2 py-0.5 rounded border border-blue-100 dark:border-transparent">.env.local</code> to render Google Map tiles.
              </p>
              <Link
                href="/dashboard/map/geoapify"
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-semibold shadow-sm transition-all"
              >
                Switch to Open Street Map →
              </Link>
            </div>
          )}

          {/* Floating Action Button: Scan Nearby Area */}
          {/* On phones the search bar is at the top and the route card needs the bottom */}
          <div className={`absolute left-4 z-20 max-lg:bottom-8 lg:top-4 ${trip ? "max-lg:hidden" : ""}`}>
            <button
              onClick={handleLocateMe}
              disabled={isScanning || isLocating}
              className="px-4 py-2.5 rounded-xl bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 shadow-xl backdrop-blur-md text-xs font-bold transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
              title="Pan to your current location and scan 3km nearby area"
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
              activeInfoWindowRef.current?.close();
              activeInfoWindowRef.current = null;
              currentOpenPointIdRef.current = null;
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
