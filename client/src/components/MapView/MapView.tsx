import { useEffect, useRef } from "react";
import { MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import styles from './MapView.module.css';

setWorkerUrl(workerUrl);

export function MapView() {
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const map = new MapLibreMap({
            container: containerRef.current!,
            style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
            center: [0, 20],
            zoom: 1.5,
        });

    return () => map.remove();
    }, [])

    return  <div ref={containerRef} className={styles.map}></div>
}