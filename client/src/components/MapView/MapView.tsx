import { useEffect, useRef } from "react";
import { useLocations } from "../../hooks/useLocations";
import { MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import styles from './MapView.module.css';

setWorkerUrl(workerUrl);

export function MapView() {
    const containerRef = useRef<HTMLDivElement>(null);
    const {locations} = useLocations();

    useEffect(() => {
        if (!locations) return;

        const map = new MapLibreMap({
            container: containerRef.current!,
            style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
            center: [0, 20],
            zoom: 1.5,
        });

        map.on('load', () => {

            map.addSource('locations', {
                type: 'geojson',
                data: {
                    type: 'FeatureCollection',
                    features: locations.map((l) => ({
                        type: 'Feature',
                        geometry: { type: 'Point', coordinates: [l.longitude, l.latitude] },
                        properties: { id: l.id, thumbnail: l.thumbnail, itemType: l.itemType },
                    })),
                },
            });

            map.addLayer({
                id: 'points',
                type: 'circle',
                source: 'locations',
                paint: { 'circle-color': '#a855f7', 'circle-radius': 6 },
            });

            if (locations.length > 0) {
                const lngs = locations.map((l) => l.longitude);
                const lats = locations.map((l) => l.latitude);

                map.fitBounds(
                    [[Math.min(...lngs), Math.min(...lats)],    // corner south-west
                    [Math.max(...lngs), Math.max(...lats)]],   // corner north-east
                    { padding: 180, maxZoom: 12 }
                );
            }
        })

    return () => map.remove();
    }, [locations])

    return  <div ref={containerRef} className={styles.map}></div>
}