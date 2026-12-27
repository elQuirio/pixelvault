import type { Person, ItemType } from "../../types/types";
import { usePersonItems } from "../../hooks/usePersonItems";
import { useState } from "react";
import { ItemGrid } from '../ItemGrid/ItemGrid';
import { ArrowLeft, SquarePen } from "lucide-react";
import { deleteItemsBulk, getItemCount } from '../../api/items.ts';
import { useToast } from "../../context/useToast.tsx";
import { ConfirmModal } from "../ConfirmModal/ConfirmModal.tsx";
import { splitPersonItem } from "../../api/persons.ts";
import styles from './PersonItems.module.css';

type PersonItemsProps = {
    person: Person;
    onBack: () => void;
    onRename: (p: Person) => void;
};


export function PersonItems({ person, onBack, onRename }: PersonItemsProps) {
    const { items, loading, reload } = usePersonItems({ personId: person.id });
    const [itemType, setItemType] = useState<ItemType | 'all'>('all');
    const { showToast } = useToast();
    const [modal, setModal] = useState< {mode:'confirm', action:'soft', count: number, ids: string[]} | null > (null);

    const shown = (items ?? []).filter((i) => itemType === 'all' || i.itemType === itemType);

    async function handleDeleteConfirm(ids: string[]) {
        try {
            await deleteItemsBulk(ids);
            reload();
            setModal(null);
        } catch (err) {
            console.error(err);
            showToast('Delete failed', 'error');
        }
    }

    async function handleDeleteClick(ids: string[]) {
        try {
            const count = await getItemCount({mode:'soft', selectedIds: ids});
            setModal({mode: 'confirm', action:'soft', count, ids});
        } catch (err) {
            console.error(err);
            showToast('Delete failed', 'error');
        }
    }

    async function handleSplitPersonItem(itemId: string) {
        try {
            await splitPersonItem({personId: person.id, itemId});
            reload();
        } catch (err) {
            console.error(err);
            showToast((err as Error).message, 'error');
        }
    }

    return  <div>
                <div>
                    <button onClick={onBack}><ArrowLeft size={16} /></button>
                    <div className={styles.nameWrapper}>
                        <div>{person.name ?? 'No name'}</div>
                        <button onClick={() => onRename(person)}><SquarePen size={20}/></button>
                    </div>
                </div>
                {(modal?.mode === 'confirm') && <ConfirmModal mode={modal.action} itemCount={modal.count} onConfirm={() => handleDeleteConfirm(modal.ids)} onClose={() => setModal(null)} />}
                <ItemGrid items={shown} isLoading={loading} itemType={itemType} setItemType={setItemType} typeOptions={['image', 'video']} onDelete={handleDeleteClick} onDeleteBulk={handleDeleteClick} onSplitPersonItem={(items?.length ?? 0) > 1 ? handleSplitPersonItem : undefined}/>
            </div>;
}
