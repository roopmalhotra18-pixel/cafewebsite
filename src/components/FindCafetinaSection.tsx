import { useCallback, useEffect, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { Clock, Compass, ExternalLink, MapPin, Navigation, Phone, Settings } from 'lucide-react';
import type { CafeLocationConfig } from '../types/cafetina';

interface FindCafetinaSectionProps {
  location: CafeLocationConfig;
  onOpenAdminLocation: () => void;
}

interface GoogleMapsPolyline {
  setOptions: (opts: { strokeColor?: string; strokeWeight?: number }) => void;
  setMap: (map: unknown) => void;
}

interface GoogleMapsGlobal {
  maps?: {
    LatLngBounds?: new () => {
      extend: (latLng: { lat: number; lng: number }) => void;
    };
  };
}

function useAdvancedMarkerRef() {
  const [marker, setMarker] = useState<HTMLElement | null>(null);
  const refCallback = useCallback((m: unknown) => {
    setMarker((m as HTMLElement | null) ?? null);
  }, []);
  return [refCallback, marker] as const;
}

function CafeMapContent({
  location,
  userOrigin,
  onRouteResult,
  onRouteError,
}: {
  location: CafeLocationConfig;
  userOrigin: { lat: number; lng: number } | null;
  onRouteResult: (summary: string) => void;
  onRouteError: (msg: string) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(true);

  const cafePos = {
    lat: location.lat ?? 0,
    lng: location.lng ?? 0,
  };

  useEffect(() => {
    if (!map || !routesLib || !userOrigin || location.lat === null || location.lng === null) return;
    let active = true;
    let polylines: GoogleMapsPolyline[] = [];

    const compute = async () => {
      try {
        const RouteClass = (routesLib as unknown as {
          Route?: {
            computeRoutes: (req: Record<string, unknown>) => Promise<{
              routes?: Array<{
                localizedValues?: { distance?: { text?: string }; duration?: { text?: string } };
                createPolylines?: () => GoogleMapsPolyline[];
              }>;
            }>;
          };
        }).Route;

        if (!RouteClass?.computeRoutes) return;

        const resp = await RouteClass.computeRoutes({
          origin: userOrigin,
          destination: { lat: location.lat, lng: location.lng },
          travelMode: 'DRIVING',
          fields: ['path', 'localizedValues'],
        });

        if (!active) return;
        const route = resp.routes?.[0];
        if (!route) {
          onRouteError('No driving route found from your current location.');
          return;
        }
        const dist = route.localizedValues?.distance?.text || '';
        const dur = route.localizedValues?.duration?.text || '';
        onRouteResult(`${dur}${dist ? ` (${dist})` : ''}`);

        if (typeof route.createPolylines === 'function') {
          polylines = route.createPolylines();
          polylines.forEach((p) => {
            p.setOptions({ strokeColor: '#465a24', strokeWeight: 5 });
            p.setMap(map);
          });
        }
        const gMaps = (window as unknown as { google?: GoogleMapsGlobal }).google?.maps;
        if (gMaps?.LatLngBounds) {
          const bounds = new gMaps.LatLngBounds();
          bounds.extend(userOrigin);
          bounds.extend({ lat: location.lat!, lng: location.lng! });
          map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], 64);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteError('Could not calculate in-map route. You can still open directions in Google Maps.');
      }
    };

    compute();
    return () => {
      active = false;
      polylines.forEach((p) => p.setMap(null));
    };
  }, [map, routesLib, userOrigin, location.lat, location.lng, onRouteResult, onRouteError]);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={cafePos}
        title={location.name}
        onClick={() => setInfoOpen(true)}
      >
        <Pin background="#465a24" borderColor="#1c2218" glyphColor="#ffffff" scale={1.25} />
      </AdvancedMarker>

      {userOrigin && (
        <AdvancedMarker position={userOrigin} title="Your Location">
          <Pin background="#2563eb" borderColor="#ffffff" glyphColor="#ffffff" scale={1.0} />
        </AdvancedMarker>
      )}

      {infoOpen && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setInfoOpen(false)} maxWidth={240}>
          <div className="p-1 text-[#1c2218]">
            <div className="font-semibold text-sm">{location.name}</div>
            <div className="text-xs text-[#4a5343] mt-0.5">{location.address}</div>
            <div className="text-[11px] text-[#6f7866] mt-1">{location.openingHours}</div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function FindCafetinaSection({ location, onOpenAdminLocation }: FindCafetinaSectionProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [userOrigin, setUserOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState('');
  const [routeSummary, setRouteSummary] = useState('');

  const handleUseMyLocation = () => {
    setGeoStatus('');
    if (!navigator.geolocation) {
      setGeoStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGeoStatus('Requesting location permission...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoStatus('');
        setUserOrigin({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setGeoStatus('Location permission was declined or unavailable.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const directionsHref =
    location.configured && location.lat !== null && location.lng !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${location.lat},${location.lng}${
          userOrigin ? `&origin=${userOrigin.lat},${userOrigin.lng}` : ''
        }`
      : '#';

  return (
    <section
      id="visit"
      className="py-20 md:py-28 bg-[#faf8f3] dark:bg-[#121510] border-t border-[#465a24]/10 dark:border-[#9cb36b]/15"
    >
      <div className="max-w-6xl mx-auto px-6 md:px-10">
        <div className="max-w-2xl mb-12">
          <div className="text-xs font-medium tracking-[0.14em] text-[#465a24] dark:text-[#9cb36b] mb-2">
            Find CAFETINA
          </div>
          <h2
            className="font-display text-3xl sm:text-5xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]"
            style={{ textWrap: 'balance' }}
          >
            Join Us for Coffee &amp; Warm Pastry.
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Left: Details */}
          <div className="lg:col-span-4 p-7 rounded-2xl bg-white dark:bg-[#191d16] border border-[#465a24]/14 dark:border-[#9cb36b]/20 flex flex-col justify-between space-y-6 shadow-xs">
            <div className="space-y-5">
              <div>
                <div className="text-xs text-[#6f7866] dark:text-[#939b8a]">
                  Pasticceria &amp; Caffè
                </div>
                <div className="font-display text-2xl font-semibold text-[#1f2419] dark:text-[#f7f8f3] mt-0.5">
                  {location.name}
                </div>
              </div>

              <div className="flex items-start gap-3 text-sm text-[#4a5343] dark:text-[#c5cbbd]">
                <MapPin className="w-4 h-4 text-[#465a24] dark:text-[#9cb36b] shrink-0 mt-0.5" />
                <span>
                  {location.configured && location.address
                    ? location.address
                    : 'Address awaiting owner configuration in the Owner Console.'}
                </span>
              </div>

              <div className="flex items-start gap-3 text-sm text-[#4a5343] dark:text-[#c5cbbd]">
                <Clock className="w-4 h-4 text-[#465a24] dark:text-[#9cb36b] shrink-0 mt-0.5" />
                <span>{location.openingHours}</span>
              </div>

              <div className="flex items-start gap-3 text-sm text-[#4a5343] dark:text-[#c5cbbd]">
                <Phone className="w-4 h-4 text-[#465a24] dark:text-[#9cb36b] shrink-0 mt-0.5" />
                <span>{location.phone || 'Contact number not yet set'}</span>
              </div>

              {routeSummary && (
                <div className="p-3 rounded-xl bg-[#465a24]/10 dark:bg-[#9cb36b]/14 border border-[#465a24]/30 text-xs text-[#1f2419] dark:text-[#f7f8f3]">
                  Estimated drive from your location: <strong>{routeSummary}</strong>
                </div>
              )}

              {geoStatus && (
                <div className="text-xs text-[#6f7866] dark:text-[#c5cbbd]">{geoStatus}</div>
              )}
            </div>

            {location.configured && location.lat !== null && location.lng !== null ? (
              <div className="space-y-2.5 pt-4 border-t border-[#465a24]/12 dark:border-[#9cb36b]/15">
                <button
                  onClick={handleUseMyLocation}
                  className="w-full py-3 px-4 rounded-full text-xs font-semibold border border-[#465a24]/25 dark:border-[#9cb36b]/35 text-[#1f2419] dark:text-[#f7f8f3] hover:border-[#465a24] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#465a24] dark:text-[#9cb36b]" />
                  <span>Route From My Location</span>
                </button>
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Get Directions</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ) : (
              <div className="pt-4 border-t border-[#465a24]/12 dark:border-[#9cb36b]/15">
                <button
                  onClick={onOpenAdminLocation}
                  className="w-full py-3 px-4 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510] hover:bg-[#465a24] flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Configure Café Location in Admin</span>
                </button>
              </div>
            )}
          </div>

          {/* Right: Interactive Map or Unconfigured Placeholder */}
          <div className="lg:col-span-8 min-h-[440px] rounded-2xl border border-[#465a24]/15 dark:border-[#9cb36b]/25 overflow-hidden bg-white dark:bg-[#191d16] shadow-xs">
            {!location.configured || location.lat === null || location.lng === null ? (
              <div className="w-full h-full min-h-[440px] flex flex-col items-center justify-center p-8 text-center space-y-4">
                <Compass className="w-10 h-10 text-[#465a24] dark:text-[#9cb36b]" />
                <h3 className="font-display text-3xl font-semibold text-[#1f2419] dark:text-[#f7f8f3]">
                  Location Not Yet Configured
                </h3>
                <p className="text-sm text-[#4a5343] dark:text-[#c5cbbd] max-w-md">
                  No placeholder or invented map pin is displayed. Open the Owner Console to set CAFETINA&apos;s verified street address and map coordinates.
                </p>
                <button
                  onClick={onOpenAdminLocation}
                  className="px-6 py-2.5 rounded-full text-xs font-semibold border border-[#465a24] dark:border-[#9cb36b] text-[#465a24] dark:text-[#9cb36b] hover:bg-[#465a24]/10 cursor-pointer"
                >
                  Set Location in Owner Console
                </button>
              </div>
            ) : !apiKey ? (
              <div className="w-full h-full min-h-[440px] flex flex-col items-center justify-center p-8 text-center space-y-3">
                <MapPin className="w-9 h-9 text-[#465a24] dark:text-[#9cb36b]" />
                <div className="font-display text-2xl text-[#1f2419] dark:text-[#f7f8f3]">
                  Google Maps API Key Required
                </div>
                <p className="text-xs text-[#4a5343] dark:text-[#c5cbbd] max-w-md">
                  Coordinates saved ({location.lat.toFixed(4)}, {location.lng.toFixed(4)}). Enable Google Maps Platform in AI Studio Secrets (`VITE_GOOGLE_MAPS_API_KEY`) to render the live interactive map.
                </p>
                <a
                  href={directionsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-2.5 rounded-full text-xs font-semibold bg-[#1f2419] dark:bg-[#9cb36b] text-white dark:text-[#121510]"
                >
                  Open in Google Maps
                </a>
              </div>
            ) : (
              <APIProvider apiKey={apiKey} libraries={['marker', 'routes']} language="en" region="US">
                <div className="w-full h-[440px]">
                  <GoogleMap
                    defaultCenter={{ lat: location.lat, lng: location.lng }}
                    center={{ lat: location.lat, lng: location.lng }}
                    defaultZoom={15}
                    mapId="DEMO_MAP_ID"
                    gestureHandling="greedy"
                    internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                    style={{ width: '100%', height: '100%' }}
                  >
                    <CafeMapContent
                      location={location}
                      userOrigin={userOrigin}
                      onRouteResult={setRouteSummary}
                      onRouteError={setGeoStatus}
                    />
                  </GoogleMap>
                </div>
              </APIProvider>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
