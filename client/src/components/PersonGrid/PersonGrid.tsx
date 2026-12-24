import styles from "./PersonGrid.module.css";
import type { Person } from "../../types/types.ts";
import { API_BASE } from "../../config/api";
import { File } from 'lucide-react';

type PersonGridProps = {
    persons: Person[];
    onSelect: (p: Person) => void;
};

export function PersonGrid({ persons, onSelect }: PersonGridProps) {


    return (<div>
                {persons.length > 0 ?
                <div className={styles.gridContainer}>
                    {persons.map((p) => (
                        <div key={p.id} className={styles.thumbnailContainer}>
                            <div className={styles.thumbnailWrapper}>
                                <img className={styles.thumbnail} src={`${API_BASE}${p.thumbnail}`} alt={p.id} onClick={() => {onSelect(p)}}/>
                                {
                                // persons actions <ItemActions item={u} onRename={onRename} onMove={onMoveBulk} onDelete={onDelete} />
                                }
                            </div>
                            <div className={styles.personName}>{p.name ?? 'No name'}</div>
                            <div className={styles.itemSize}><File size={13}/>{p.itemCount}</div>
                        </div>
                    ))}
                </div>
                : <div className={styles.emptyList}>No persons to show</div>}
            </div>);
}
