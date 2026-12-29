
import { FolderPen, CircleEllipsis, EyeOff, Eye } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import type { Person } from "../../types/types.ts";
import styles from './PersonActions.module.css';
import type { ReactNode } from "react";

type PersonActionsProps = {
    person: Person;
    onRename?: (person: Person) => void;
    onToggleHidden?: (person: Person) => void;
    isHidden: boolean;
}

export function PersonActions({person, onRename, onToggleHidden, isHidden}: PersonActionsProps) {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);
    let body : ReactNode;

    const toggleMenu = () => {
        setIsOpen((prev) => !prev);
    }

    useEffect(() => {
        if (!isOpen) return;
        function handleClickOutside(e: MouseEvent) {
            if (!wrapperRef.current?.contains(e.target as Node)) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                setIsOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        }

    }, [isOpen]);

    const handleRename = () => {
        onRename?.(person);
        setIsOpen(false);
    }

    const handleToggleHidden = () => {
        onToggleHidden?.(person);
        setIsOpen(false);
    }

    if (onRename || onToggleHidden) {
        body = (<div className={styles.actionMenuWrapper}>
                    {onRename && <button className={styles.renameButton} onClick={handleRename}><FolderPen size={14}/><div className={styles.buttonLabel}>{person.name ? 'Rename' : 'Set name'}</div></button>}
                    {(onToggleHidden && isHidden === false) && <button className={styles.menuButton} onClick={handleToggleHidden}><EyeOff size={14}/><div className={styles.buttonLabel}>Hide</div></button>}
                    {(onToggleHidden && isHidden === true) && <button className={styles.menuButton} onClick={handleToggleHidden}><Eye size={14}/><div className={styles.buttonLabel}>Unhide</div></button>}
                </div>)
    } else {
        body = null;
    }

    return <div ref={wrapperRef} className={styles.actionBtnWrapper}>
                {body && <button className={styles.actionMenuButton} onClick={toggleMenu}><CircleEllipsis size={20}/></button>}
                {isOpen && body}
            </div>
}