/** Suppression complète d'une formation (document + sous-collections + supports), écritures directes admin. */
import { collection, deleteDoc, doc, getDocs, writeBatch } from "firebase/firestore";
import { paths } from "@shared/models";
import { db } from "~/lib/firebase";

const SUBCOLLECTIONS = ["modules", "lessons", "content", "quizzes", "quizAnswers", "drafts"] as const;

export async function deleteCourse(courseId: string) {
  const fs = db();
  const refs = [];
  for (const sub of SUBCOLLECTIONS) refs.push(...(await getDocs(collection(fs, `${paths.course(courseId)}/${sub}`))).docs.map((d) => d.ref));
  for (const deck of (await getDocs(collection(fs, `${paths.course(courseId)}/decks`))).docs) {
    refs.push(...(await getDocs(collection(fs, paths.slides(courseId, deck.id)))).docs.map((d) => d.ref));
    refs.push(...(await getDocs(collection(fs, paths.deckAssets(courseId, deck.id)))).docs.map((d) => d.ref));
    refs.push(deck.ref);
  }
  for (let i = 0; i < refs.length; i += 400) {
    const b = writeBatch(fs);
    refs.slice(i, i + 400).forEach((r) => b.delete(r));
    await b.commit();
  }
  await deleteDoc(doc(fs, paths.course(courseId)));
}
