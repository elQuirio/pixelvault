import { API_BASE } from "../config/api";
import { throwIfNotOk } from "./apiHelpers";
import type { MapLocation } from "../types/types";

export async function getLocations() {

    const resp = await fetch(`${API_BASE}/locations`, {
        method: 'GET',
        credentials: 'include',
    });

    await throwIfNotOk(resp, 'Error getting locations');

    const jsonResp = await resp.json() as {data: { locations: MapLocation[] }}

    return jsonResp.data.locations;
}