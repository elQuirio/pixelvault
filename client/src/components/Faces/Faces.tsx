import { useState } from "react";
//import styles from './Storage.module.css'
//import { StorageStats } from "./StorageStats.tsx";
//import { useToast } from "../../context/useToast.tsx";
import styles from './Faces.module.css';
import { usePersons } from "../../hooks/usePersons.ts";
import { PersonGrid } from '../PersonGrid/PersonGrid.tsx';
import type { Person } from '../../types/types.ts'
import { PersonItems } from "../PersonItems/PersonItems.tsx";
import { renamePerson, setPersonHidden } from '../../api/persons.ts';
import { useToast } from '../../context/useToast';
import { PersonNameModal } from '../PersonNameModal/PersonNameModal.tsx';
import { mergePersonNames } from "../../api/persons.ts";
import { SearchBar } from "../SearchBar/SearchBar.tsx";

type FacesTabValues = 'named' | 'unnamed' | 'hidden';

export function Faces() {
    const [tab, setTab] = useState<FacesTabValues>('named');
    const visible = usePersons({showHidden: false});
    const hidden = usePersons({showHidden: true});
    const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
    const [renaming, setRenaming] = useState<Person | null>(null);
    const {showToast} = useToast();
    const [query, setQuery] = useState('');

    const named = (visible.persons ?? []).filter((p) => p.name !== null);
    const q = query.trim().toLowerCase();
    const filteredNamed = named.filter((p) => p.name?.toLowerCase().includes(q));

    const unnamed = (visible.persons ?? []).filter((p) => p.name === null);

    const personGridList = (tab === 'named') ? filteredNamed : (tab === 'unnamed') ? unnamed : (hidden.persons ?? []);

    function changeTab(next: FacesTabValues) {
        setTab(next);
        setQuery('');
    }

    function reloadAll() {
        visible.reload();
        hidden.reload();
    }

    async function handleConfirmRename(newName: string) {
        try {
            if (!renaming) return;
            await renamePerson({personId: renaming.id, name: newName});
            if (selectedPerson) setSelectedPerson({...selectedPerson, name: newName});
            setRenaming(null);
            reloadAll();
        } catch (err) {
            console.error(err);
            showToast((err as Error).message, 'error');
        }
    }

    async function handleConfirmMerge(targetId: string) {
    try {
        if (!renaming) return;
        const target = await mergePersonNames({sourceId: renaming.id, targetId});
        setSelectedPerson({...renaming, id: target.id, name: target.name});
        setRenaming(null);
        reloadAll();
    } catch (err) {
        console.error(err);
        showToast((err as Error).message, 'error');
    }
}

    function handleOnBack() {
        setSelectedPerson(null);
        reloadAll();
    }

    async function handleToggleHidden(p: Person, isHidden: boolean) {
        try {
            await setPersonHidden({personId: p.id, hidden: !isHidden});
            reloadAll();
        } catch (err) {
            console.error(err);
            showToast((err as Error).message, 'error');
        }
    }

    return  <div>
                {
                //Faces stats ? <FacesStats stats={details}/>
                }
                {(selectedPerson === null) &&  (<div className={styles.tabs}>
                    <button className={`${styles.tab} ${tab === 'named' ? styles.active : ''}`} onClick={() => changeTab('named')}>Persons<div>{named.length}</div></button>
                    <button className={`${styles.tab} ${tab === 'unnamed' ? styles.active : ''}`} onClick={() => changeTab('unnamed')}>Unnamed<div>{unnamed.length}</div></button>
                    <button className={`${styles.tab} ${tab === 'hidden' ? styles.active : ''}`} onClick={() => changeTab('hidden')}>Hidden<div>{(hidden.persons ?? []).length}</div></button>
                </div>)}
                {selectedPerson === null && tab === 'named' && <SearchBar value={query} setValue={setQuery}/>}
                {(visible.loading || hidden.loading) ? <p>Loading...</p> : selectedPerson ? <PersonItems person={selectedPerson} onBack={handleOnBack} onRename={setRenaming}/> : <PersonGrid persons={personGridList} onSelect={setSelectedPerson} onRename={setRenaming} onToggleHidden={handleToggleHidden} isHidden={tab === 'hidden'}/>}
                {renaming && <PersonNameModal person={renaming} onRename={handleConfirmRename} onMerge={handleConfirmMerge} onClose={() => setRenaming(null)}/>}
            </div>
}