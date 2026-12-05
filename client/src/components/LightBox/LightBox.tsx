import type { Item } from "../../types/types.ts";
import styles from "./LightBox.module.css";
import { useEffect } from "react";
import { API_BASE } from "../../config/api";
import { formatSize } from "../../helpers/helpers";
import { useRef } from "react";
import { downloadOne } from '../../api/download';
import { registerView } from "../../api/items.ts";
import { TagEditor } from "../TagEditor/TagEditor.tsx";


type LightBoxTypes = {
  items: Item[];
  lightBoxIndex: number;
  setLightBoxIndex: (i: number) => void;
  onDelete?: (ids: string[]) => void;
  onRestore?: (ids: string[]) => void;
  onClose: () => void;
  trackViews?: boolean;
};

export function LightBox({ items, lightBoxIndex, setLightBoxIndex, onClose, onDelete, onRestore, trackViews }: LightBoxTypes) {
  const item = items[lightBoxIndex];
  const pointerDownRef = useRef<null | {x: number, y:number}>(null);
  const swipedRef = useRef<boolean>(false);
  const clickedDownRef = useRef<boolean>(false);
  const firstRef = useRef<boolean>(true);

  const goLeft = () => {
    if (lightBoxIndex === 0) {
      onClose();
    } else {
      setLightBoxIndex(lightBoxIndex - 1);
    }
  };

  const goRight = () => {
    if (lightBoxIndex === items.length - 1) {
      onClose();
    } else {
      setLightBoxIndex(lightBoxIndex + 1);
    }
  }

  function handleOnClose() {
    if (!clickedDownRef.current) return;
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }
    onClose();
  }

  function handleOnPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return;
    clickedDownRef.current = e.target === e.currentTarget;
    pointerDownRef.current = {x: e.clientX, y: e.clientY};
    swipedRef.current = false;
  }

  function handleOnPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) return;
    if (pointerDownRef.current === null) return;

    const dx = pointerDownRef.current.x - e.clientX;
    const dy = pointerDownRef.current.y - e.clientY;
    if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) {
      swipedRef.current = true;
      if (dx > 0) {
        goRight();
      } else {
        goLeft();
      }
    }
    pointerDownRef.current = null;
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft") {
        goLeft();
      } else if (e.key === "ArrowRight") {
        goRight();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose, setLightBoxIndex, lightBoxIndex]);

  useEffect(() => {
    if (!trackViews) return;
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    const id = items[lightBoxIndex]?.id;
    if (!id) return;

    const timer = setTimeout(() => registerView({itemUUID: id}), 5000);
    return () => clearTimeout(timer);
  }, [lightBoxIndex, trackViews]);

  if(!item) return null;

  return (
    <div className={styles.overlay} onClick={handleOnClose} onPointerDown={handleOnPointerDown} onPointerUp={handleOnPointerUp}>
      <div className={styles.detailsContainer} onClick={(e)=> e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <p>Item name: {item.originalName}</p>
        <p>Weight: {formatSize(item.size)}{!! item.metadata?.ExifImageHeight && ` - Resolution: ${String(item.metadata.ExifImageWidth)} x ${String(item.metadata?.ExifImageHeight)}`}</p>
        <p>Created at: {new Date(item.createdAt).toLocaleDateString("it-IT", {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
          ,{" "}
          {new Date(item.createdAt).toLocaleTimeString("it-IT", {
            hour12: false,
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })}
        </p>

        {!! item.metadata?.Make && <p>{String(item.metadata.Make)} {String(item.metadata?.Model)}</p>}
        <TagEditor item={item}/>
      </div>
      {item.itemType === 'video' ? (<video key={item.id} className={styles.image} src={`${API_BASE}${item.url}`} controls autoPlay muted={true} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()} onLoadedMetadata={(e) => {if (item.matchTime) {e.currentTarget.currentTime = item.matchTime}}}></video>) : (<img key={item.id} className={styles.image} src={`${API_BASE}${item.url}`} alt={item.id} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}/>)}
      <div>
          {onDelete && <button className={styles.deleteButton} onClick={(e) => {onDelete([item.id]); e.stopPropagation()}} >Delete</button>}
          <button className={styles.downloadButton} onClick={() => downloadOne({url: item.url})}>Download</button>
          {onRestore && (<button onClick={() => onRestore([item.id])}>Restore</button>)}
      </div>
    </div>
  );
}
