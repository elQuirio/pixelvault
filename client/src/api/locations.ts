import { API_BASE } from "../config/api";
import { throwIfNotOk } from "./apiHelpers";
import type { Item, MapLocation } from "../types/types";

export async function getLocations() {

    const resp = await fetch(`${API_BASE}/locations`, {
        method: 'GET',
        credentials: 'include',
    });

    await throwIfNotOk(resp, 'Error getting locations');

    const jsonResp = await resp.json() as {data: { locations: MapLocation[] }}

    return jsonResp.data.locations;
}


export async function getLocationItems({minLatitude, maxLatitude, minLongitude, maxLongitude}: {minLatitude: number, maxLatitude: number, minLongitude: number, maxLongitude: number}) {

    const params = new URLSearchParams();
    params.set('minLatitude', String(minLatitude));
    params.set('maxLatitude', String(maxLatitude));
    params.set('minLongitude', String(minLongitude));
    params.set('maxLongitude', String(maxLongitude));

    const resp = await fetch(`${API_BASE}/locations/items?${params}`, {
        method: 'GET',
        credentials: 'include',
    });

    await throwIfNotOk(resp, 'Error getting location items');

    const jsonResp = await resp.json() as {data: { items: Item[] }}

    return jsonResp.data.items;
}
