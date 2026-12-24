import { useState } from "react";
//import styles from './Storage.module.css'
//import { StorageStats } from "./StorageStats.tsx";
//import { useToast } from "../../context/useToast.tsx";
import styles from './Faces.module.css';
import { usePersons } from "../../hooks/usePersons.ts";
import { PersonGrid } from '../PersonGrid/PersonGrid.tsx';
import type { Person } from '../../types/types.ts'
import { PersonItems } from "../PersonItems/PersonItems.tsx";
import { renamePerson } from '../../api/persons.ts';
import { useToast } from '../../context/useToast';
import { InputModal } from '../InputModal/InputModal.tsx';

type FacesTabValues = 'named' | 'unnamed' | 'hidden';

export function Faces() {
    const [tab, setTab] = useState<FacesTabValues>('named');
    const visible = usePersons({showHidden: false});
    const hidden = usePersons({showHidden: true});
    const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
    const [renaming, setRenaming] = useState<Person | null>(null);
    const {showToast} = useToast();


    const named = (visible.persons ?? []).filter((p) => p.name !== null);
    const unnamed = (visible.persons ?? []).filter((p) => p.name === null);

    const personGridList = (tab === 'named') ? named : (tab === 'unnamed') ? unnamed : (hidden.persons ?? []);

    function changeTab(next: FacesTabValues) {
        setTab(next);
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

    return  <div>
                {
                //Faces stats ? <FacesStats stats={details}/>
                }
                {(selectedPerson === null) &&  (<div className={styles.tabs}>
                    <button className={`${styles.tab} ${tab === 'named' ? styles.active : ''}`} onClick={() => changeTab('named')}>Persons<div>{named.length}</div></button>
                    <button className={`${styles.tab} ${tab === 'unnamed' ? styles.active : ''}`} onClick={() => changeTab('unnamed')}>Unnamed<div>{unnamed.length}</div></button>
                    <button className={`${styles.tab} ${tab === 'hidden' ? styles.active : ''}`} onClick={() => changeTab('hidden')}>Hidden<div>{(hidden.persons ?? []).length}</div></button>
                </div>)}
                {(visible.loading || hidden.loading) ? <p>Loading...</p> : selectedPerson ? <PersonItems person={selectedPerson} onBack={() => setSelectedPerson(null)} onRename={setRenaming}/> : <PersonGrid persons={personGridList} onSelect={setSelectedPerson} onRename={setRenaming}/>}
                {renaming && <InputModal initialValue={renaming.name ?? ''} mode="rename" confirmBtnLabel="Save" onConfirm={handleConfirmRename} onClose={() => setRenaming(null)} />}
            </div>
}