import { useState, useEffect } from "react";
import type { MapLocation } from "../types/types.ts";
import { useToast } from "../context/useToast.tsx";
import { getLocations } from "../api/locations.ts";


export function useLocations() {
    const [locations, setLocations] = useState<MapLocation[] | null>(null);

    const { showToast } = useToast();

    function loadLocations() {
        getLocations().then((res) => {
            setLocations(res);
        }).catch((err) => {
            console.error(err);
            showToast('Error loading locations', 'error');
        })
    }

    useEffect(() => {
        loadLocations();
    }, []);


    const loading = locations === null;

    return { locations, loading, reload: loadLocations };
}
