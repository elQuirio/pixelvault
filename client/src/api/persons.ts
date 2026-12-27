import { API_BASE } from "../config/api";
import { throwIfNotOk } from "./apiHelpers";
import type { Item, Person, PersonSuggestion } from "../types/types";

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

export async function renamePerson({personId, name}: {personId: string, name: string}) {

    const res = await fetch(`${API_BASE}/persons/${personId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({name}),
    });

    await throwIfNotOk(res, 'Error updating person name');

    const {data} = await res.json() as {data: { id: string, name: string }};

    return data;
}


export async function setPersonHidden({personId, hidden}: {personId: string, hidden: boolean}) {

    const res = await fetch(`${API_BASE}/persons/${personId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({hidden}),
    });

    await throwIfNotOk(res, 'Error updating person visibility');

    const {data} = await res.json() as {data: { id: string, name: string | null, hidden: boolean }};

    return data;
}


export async function splitPersonItem({personId, itemId}: {personId: string, itemId: string}) {

    const res = await fetch(`${API_BASE}/persons/${personId}/items/${itemId}/split`, {
        method: "POST",
        credentials: "include",
    });

    await throwIfNotOk(res, 'Error splitting person item');

    const {data} = await res.json() as {data: {id: string, name: null }};

    return data;
}

export async function getPersonNames() {

    const res = await fetch(`${API_BASE}/persons/names`, {
        method: "GET",
        credentials: "include",
    });

    await throwIfNotOk(res, 'Error getting person names');

    const {data} = await res.json() as {data: {persons: PersonSuggestion[] }};

    return data.persons;
}


export async function mergePersonNames({sourceId, targetId}: {sourceId: string, targetId: string}) {

    const res = await fetch(`${API_BASE}/persons/${sourceId}/merge`, {
        method: "POST",
        credentials: "include",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({targetId}),
    });

    await throwIfNotOk(res, 'Error merging person names');

    const {data} = await res.json() as {data: {id: string, name: string | null }};

    return data;
}