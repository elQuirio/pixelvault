import { useEffect, useRef, useState } from "react";
import { useLocations } from "../../hooks/useLocations";
import { MapLibreMap, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl';
import type { Point } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import styles from './MapView.module.css';
import { useToast } from "../../context/useToast";
import type { Item, ItemType } from "../../types/types";
import { getLocationItems } from "../../api/locations";
import { ItemGrid } from "../ItemGrid/ItemGrid";
import { ArrowLeft } from 'lucide-react';

setWorkerUrl(workerUrl);

export function MapView() {
    const containerRef = useRef<HTMLDivElement>(null);
    const {locations} = useLocations();
    const [visibleCount, setVisibleCount] = useState(0);
    const [items, setItems] = useState<Item[] | null>(null);
    const [itemType, setItemType] = useState<ItemType | 'all'>('all');
    const { showToast } = useToast();
    const mapRef = useRef<MapLibreMap | null>(null);

    const shown = (items ?? []).filter((i) => itemType === 'all' || i.itemType === itemType);

    useEffect(() => {
        if (!locations) return;

        const map = new MapLibreMap({
            container: containerRef.current!,
            style: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
            center: [0, 20],
            zoom: 1.5,
        });

        mapRef.current = map;

        map.on('load', () => {

            // create data source definition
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
                cluster: true,
                clusterRadius: 50,
                clusterMaxZoom: 14,
            });

            // add clusters circles
            map.addLayer({
                id: 'clusters',
                type: 'circle',
                source: 'locations',
                filter: ['has', 'point_count'],
                paint: {
                    'circle-color': '#a855f7',
                    'circle-opacity': 0.85,
                    'circle-radius': ['step', ['get', 'point_count'], 16, 10, 22, 50, 30], // shows bigger groups as a bigger circle
                    'circle-stroke-color': '#ffffff',
                    'circle-stroke-width': 2,
                },
            });

            // add clusters items count
            map.addLayer({
                id: 'cluster-count',
                type: 'symbol',
                source: 'locations',
                filter: ['has', 'point_count'],
                layout: {
                    'text-field': ['get', 'point_count_abbreviated'],
                    'text-font': ['Open Sans Bold'],
                    'text-size': 13,
                },
                paint: { 'text-color': '#ffffff' },
            });

            map.addLayer({
                id: 'points',
                type: 'circle',
                source: 'locations',
                filter: ['!', ['has', 'point_count']],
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

        map.on('click', 'clusters', async (e) => {
            const feature = e.features?.[0];
            if (!feature) return;
            const source = map.getSource('locations') as GeoJSONSource;
            const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
            map.easeTo({ center: (feature.geometry as Point).coordinates as [number, number], zoom });
        });

        map.on('mouseenter', 'clusters', () => { map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'clusters', () => { map.getCanvas().style.cursor = ''; });

        map.on('moveend', () => {
            const b = map.getBounds();
            setVisibleCount(locations.filter((l) => b.contains([l.longitude, l.latitude])).length);
        });

    return () => map.remove();
    }, [locations]);

    async function handleViewGrid() {
        const bounds = mapRef.current?.getBounds();
        if (!bounds) return;

        try {
            const resp = await getLocationItems({minLatitude: bounds.getSouth(), maxLatitude: bounds.getNorth(), minLongitude: bounds.getWest(), maxLongitude: bounds.getEast()});
            setItems(resp);
        } catch (err) {
            console.error(err);
            showToast('Error loading items', 'error');
        }
    }

    return  <div className={styles.mapWrapper}>
                <button className={`${styles.visibleItemsButton} ${visibleCount === 0 ? styles.disabled : ''}`} onClick={() => handleViewGrid()}><div className={styles.visibleItemsPill}>View {visibleCount}</div></button>
                {items &&   <div className={styles.gridPanel}>
                                <button className={styles.backButton} onClick={() => {setItems(null); setItemType('all')}}><ArrowLeft size={16} />Back</button>
                                <ItemGrid items={shown} isLoading={false} itemType={itemType} setItemType={setItemType} typeOptions={['image', 'video']}/>
                            </div>}
                <div ref={containerRef} className={styles.map}></div>
            </div>
}