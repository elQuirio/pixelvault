import type { Person, ItemType } from "../../types/types";
import { usePersonItems } from "../../hooks/usePersonItems";
import { useState } from "react";
import { ItemGrid } from '../ItemGrid/ItemGrid';
import { ArrowLeft } from "lucide-react";

type PersonItemsProps = {
    person: Person;
    onBack: () => void;
};

export function PersonItems({ person, onBack }: PersonItemsProps) {
    const { items, loading } = usePersonItems({ personId: person.id });
    const [itemType, setItemType] = useState<ItemType | 'all'>('all');

    const shown = (items ?? []).filter((i) => itemType === 'all' || i.itemType === itemType);

    return  <div>
                <div>
                    <button onClick={onBack}><ArrowLeft size={16} /></button>
                    <span>{person.name ?? 'No name'}</span>
                </div>
                <ItemGrid items={shown} isLoading={loading} itemType={itemType} setItemType={setItemType} typeOptions={['image', 'video']} onDeleteBulk={() => {}} />
            </div>;
}