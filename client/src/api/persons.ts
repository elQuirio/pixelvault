import { API_BASE } from "../config/api";
import { throwIfNotOk } from "./apiHelpers";
import type { Item, Person } from "../types/types";

export async function getPersons(options: {hidden?: boolean} = {}) {
    const params = new URLSearchParams();
    if (options.hidden) params.set('hidden', String(options.hidden));

    const res = await fetch(`${API_BASE}/persons?${params}`, {
        method: "GET",
        credentials: "include",
    });

    await throwIfNotOk(res, 'Error fetching persons');

    const {data} = await res.json() as {data: {persons: Person[] }};

    return data.persons;
}


export async function getPersonItems({personId}: {personId: string}) {

    const res = await fetch(`${API_BASE}/persons/${personId}/items`, {
        method: "GET",
        credentials: "include",
    });

    await throwIfNotOk(res, 'Error fetching person items');

    const {data} = await res.json() as {data: {items: Item[] }};

    return data.items;
}
