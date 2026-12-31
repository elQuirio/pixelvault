
import styles from "./Layout.module.css";
import { useState } from "react";
import { Gallery } from "../Gallery/Gallery";
import { Trash } from "../Trash/Trash";
import { formatSize } from "../../helpers/helpers";
import { getStorage } from "../../api/storage";
import { SidePanel } from "../SidePanel/SidePanel";
import { Drive } from '../Drive/Drive';
import { Duplicates } from '../Duplicates/Duplicates'; 
import { Storage } from "../Storage/Storage";
import { MobilePanel } from '../MobilePanel/MobilePanel'
import { Faces } from '../Faces/Faces';
import { MapView } from '../MapView/MapView';

export type ViewType = "gallery" | "drive" | "trash" | "duplicates" | "storage" | "faces" | "map";

export function Layout() {
  const [spaceUsed, setSpaceUsed] = useState("");
  const [view, setView] = useState<ViewType>("gallery");
  let viewComponent : React.JSX.Element = <div></div>;


  async function getSpaceUsed() {
    const resp = await getStorage();
    const spaceString = formatSize(resp) as string;
    setSpaceUsed(spaceString);
  }

  if (view === 'gallery') viewComponent = <Gallery getSpaceUsed={getSpaceUsed}/>; 
  else if (view === 'trash') viewComponent = <Trash getSpaceUsed={getSpaceUsed}/>;
  else if (view === 'drive') viewComponent = <Drive getSpaceUsed={getSpaceUsed}/>;
  else if (view === 'duplicates') viewComponent = <Duplicates getSpaceUsed={getSpaceUsed}/>;
  else if (view === 'faces') viewComponent = <Faces />;
  else if (view === 'map') viewComponent = <MapView />;
  else if (view === 'storage') viewComponent = <Storage />;

  return (
    <div className={styles.layoutContainer}>
      <SidePanel setView={setView} spaceUsed={spaceUsed} getSpaceUsed={getSpaceUsed}/>
      <main className={styles.mainContainer}>{viewComponent}</main>
      <MobilePanel view={view} setView={setView} spaceUsed={spaceUsed}/>
    </div>
  );
}
