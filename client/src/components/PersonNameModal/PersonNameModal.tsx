import { useEffect, useState } from "react";
import { Modal } from "../Modal/Modal";
import styles from './PersonNameModal.module.css';
import type { PersonSuggestion, Person } from "../../types/types";
import { getPersonNames } from "../../api/persons";
import { useToast } from "../../context/useToast";
import { API_BASE } from "../../config/api";


type PersonNameModalProps = {
  person: Person,
  onRename: (newName: string) => void;
  onMerge: (targetId: string) => void;
  onClose: () => void;
}

export function PersonNameModal({person, onRename, onMerge, onClose}: PersonNameModalProps) {
  const [suggestions, setSuggestions] = useState<PersonSuggestion[]>([]);
  const [input, setInput] = useState(person.name ?? '');
  const { showToast } = useToast();
  const others = suggestions.filter((s) => s.id !== person.id);
  const match = others.find((o) => o.name.toLowerCase() === input.trim().toLowerCase());
  const confirmBtnLabel = match ? `Merge` : 'Save';
  const q = input.trim().toLowerCase();
  const pills = others.filter((o) => o.name.toLowerCase().includes(q)).slice(0, 5);

  useEffect(() => {
    getPersonNames().then((res) => {
      setSuggestions(res);
    }).catch((err) => {
      console.error(err);
      showToast('Error loading names', 'error');
    });
  }, [])

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!input.trim()) return;
    if (match) {
      onMerge(match.id);
    } else {
      onRename(input.trim());
    }
  }

  const modalContent = (<form onSubmit={handleSubmit} onClick={(e) => e.stopPropagation()} className={styles.modal}>
                            <div className={styles.modalWrapper}>
                              <label className={styles.modalLabel} htmlFor="input-value">{person.name ? 'Rename' : 'Who is this?'}</label>
                              <input className={styles.modalInput} id='input-value' type="text" value={input} onChange={(e) => setInput(e.target.value)} autoFocus autoComplete="off"></input>
                              {match && <div>{match.name} already exists. Saving will merge into {match.name}.</div>}
                              {pills.length >= 1 &&
                                  <div className={styles.chips}>{pills.map((i) => <button key={i.id} type='button' className={i.id === match?.id ? `${styles.tag} ${styles.selected}` : styles.tag} onClick={() => setInput(i.name)}>
                                      {i.thumbnail && <img className={styles.pillThumb} src={`${API_BASE}${i.thumbnail}`} />}
                                      {i.name}
                                      {i.hidden && <span> - hidden</span>}
                                  </button>)}
                                  </div>
                              }
                              <div className={styles.modalButtonsWrapper}>
                                <button type="submit">{confirmBtnLabel}</button>
                                <button type="button" onClick={onClose}>Cancel</button>
                              </div>
                            </div>
                        </form>);

    return <Modal onClose={onClose} modalContent={modalContent}/>
}



