import styles from "./PersonGrid.module.css";
import type { Person } from "../../types/types.ts";
import { API_BASE } from "../../config/api";
import { File } from 'lucide-react';
import { PersonActions } from "../PersonActions/PersonActions.tsx";

type PersonGridProps = {
    persons: Person[];
    onSelect: (p: Person) => void;
    onRename: (p: Person) => void;
    onToggleHidden: (p: Person, isHidden: boolean ) => void;
    isHidden: boolean;
};

export function PersonGrid({ persons, onSelect, onRename, onToggleHidden, isHidden }: PersonGridProps) {

    return (<div>
                {persons.length > 0 ?
                <div className={styles.gridContainer}>
                    {persons.map((p) => (
                        <div key={p.id} className={styles.thumbnailContainer}>
                            <div className={styles.thumbnailWrapper}>
                                <img className={styles.thumbnail} src={`${API_BASE}${p.thumbnail}`} alt={p.id} onClick={() => onSelect(p)}/>
                                <PersonActions person={p} onRename={() => onRename(p)} onToggleHidden={() => onToggleHidden(p, isHidden)} isHidden={isHidden}/>
                            </div>
                            <div className={styles.personName}>{p.name ?? 'No name'}</div>
                            <div className={styles.itemSize}><File size={13}/>{p.itemCount}</div>
                        </div>
                    ))}
                </div>
                : <div className={styles.emptyList}>No persons to show</div>}
            </div>);
}
