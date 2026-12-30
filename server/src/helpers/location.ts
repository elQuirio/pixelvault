import type { ItemType } from "../types/types.js";

type Location = { latitude: number | null, longitude: number | null };

const ISO6709 = /^([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/;

export const NO_LOCATION: Location = { latitude: null, longitude: null };

export function extractLocation(metadata: unknown, itemType: ItemType): Location {
    let lat: unknown;
    let lng: unknown;
    const m = (metadata ?? {}) as Record<string, unknown>;

    if (itemType === 'image') {
        lat = m.latitude;
        lng = m.longitude;
    }

    if (itemType === 'video') {
        const format = m.format as Record<string, unknown> | undefined;
        const tags = format?.tags as Record<string, unknown> | undefined;
        const match = Object.entries(tags ?? {}).find(([key, value]) => key.toLowerCase().includes('location') && typeof value === 'string' && ISO6709.test(value));

        if (match) {
            const matchValue = (match[1] as string).match(ISO6709);
            if (matchValue) {
                lat = Number(matchValue[1]);
                lng = Number(matchValue[2]);
            }
        }
    }

    if (typeof lat !== 'number' || typeof lng !== 'number') return NO_LOCATION;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return NO_LOCATION;
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return NO_LOCATION;
    if (lat === 0 && lng === 0) return NO_LOCATION;

    return {latitude: lat, longitude: lng};
}