import { useState, useEffect } from "react";
import type { Item } from "../types/types.ts";
import { useToast } from "../context/useToast.tsx";
import { getPersonItems } from '../api/persons.ts';


export function usePersonItems({personId} : {personId: string}) {
    const [state, setState] = useState<{items: Item[], personId: string } | null>(null);

    const { showToast } = useToast();

    function loadPersonItems() {
        getPersonItems({personId}).then((res) => {
            setState({items: res, personId});
        }).catch((err) => {
            console.error(err);
            showToast('Error loading person items', 'error');
        })
    }

    useEffect(() => {
        loadPersonItems();
    }, [personId]);


    const loading = state === null || state.personId !== personId;
    const items = loading ? null : state.items;

    return { items, loading, reload: loadPersonItems };
}
