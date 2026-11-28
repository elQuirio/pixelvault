import { UploadArea } from '../UploadArea/UploadArea.tsx'
import { ItemGrid } from "../ItemGrid/ItemGrid.tsx";
import { deleteItemsBulk, renameItem, getItemCount } from "../../api/items.ts";
//import styles from './Gallery.module.css';
import { useItems } from "../../hooks/useItems.ts";
import { useSearch } from '../../hooks/useSearch.ts';
import { SearchBar } from '../SearchBar/SearchBar.tsx';
import { useToast } from '../../context/useToast.tsx';
import { useState } from 'react';
import { InputModal } from '../InputModal/InputModal.tsx';
import { ConfirmModal } from '../ConfirmModal/ConfirmModal.tsx';
import type { ItemType } from '../../types/types.ts';
import { useUserTags } from '../../hooks/useUserTags.ts';

type GalleryProps = {
  getSpaceUsed: () => void;
}

export function Gallery({getSpaceUsed}: GalleryProps) {
  const [itemType, setItemType] = useState<ItemType | 'all'>('all');
  const {items, removeItems, sortBy, setSortBy, reload, patchItem, loading } = useItems({type: itemType === 'all' ? ['image', 'video'] : [itemType]});
  const {query, setQuery, filtered, runSemanticSearch, isSemantic, isSemanticLoading, tags, addSearchTag, removeSearchTag, clearSearch, tagCounts} = useSearch(items);
  const { userTags, reloadUserTags } = useUserTags();
  const [modal, setModal] = useState< {mode:'rename', item:{id: string, name: string}, } | {mode:'confirm', action:'soft', count: number, ids: string[]} | null > (null);

  const { showToast } = useToast();

  async function handleDeleteConfirm(ids: string[]) {
    try {
      await deleteItemsBulk(ids);
      removeItems(ids);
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

  async function handleConfirmRename(newName: string) {
    try {
      if (modal?.mode !== 'rename') return;
      await renameItem({id: modal.item.id, visibleName: newName.trim()});
      patchItem(modal.item.id, {visibleName: newName.trim()});
      setModal(null);
    } catch (err) {
      console.error(err);
      showToast('Rename failed', 'error');
    }
  }

  return (
    <>
      <UploadArea parentId={null} onComplete={() => { reload(); getSpaceUsed(); }}/>
      <SearchBar  value={query}
                  setValue={setQuery} 
                  runSemanticSearch={runSemanticSearch} 
                  isSemantic={isSemantic} 
                  isSemanticLoading={isSemanticLoading}
                  tags={tags}
                  userTags={userTags}
                  addSearchTag={addSearchTag}
                  removeSearchTag={removeSearchTag}
                  tagCounts={tagCounts}
                  clearSearch={clearSearch}
                  onFocus={reloadUserTags}
                  />
      {(modal?.mode === 'rename') && <InputModal initialValue={modal.item.name} mode={modal.mode} confirmBtnLabel={'Rename item'} onConfirm={handleConfirmRename} onClose={() => setModal(null)} />}
      {(modal?.mode === 'confirm') && <ConfirmModal mode={modal.action} itemCount={modal.count} onConfirm={() => handleDeleteConfirm(modal.ids)} onClose={() => setModal(null)} />}
      <ItemGrid
        items={filtered}
        isLoading={loading}
        onDelete={handleDeleteClick}
        onDeleteBulk={handleDeleteClick}
        sortBy={sortBy}
        setSortBy={setSortBy}
        query={query}
        itemType={itemType}
        setItemType={setItemType}
        typeOptions={['video', 'image']}
        onRename={(item) => setModal({mode:'rename', item})}
        trackViews={true}
      />
    </>
  );
}
