import { useState, useEffect } from "react";
import type { Person } from "../types/types.ts";
import { useToast } from "../context/useToast.tsx";
import { getPersons } from '../api/persons.ts';


export function usePersons({showHidden} : {showHidden: boolean} = {showHidden: false}) {
    const [state, setState] = useState<{hidden: boolean, persons: Person[]} | null>(null);

    const { showToast } = useToast();

    function loadPersons() {
        getPersons({hidden: showHidden}).then((res) => {
            setState({persons: res, hidden: showHidden});
        }).catch((err) => {
            console.error(err);
            showToast('Error loading persons', 'error');
        })
    }

    useEffect(() => {
        loadPersons();
    }, [showHidden]);


    const loading = state === null || state.hidden !== showHidden;
    const persons = loading ? null : state.persons;

    return { persons, loading, reload: loadPersons };
}
