/** Ancienne fiche /app/formations/:courseId : la page publique /formations/:slug porte désormais l'édition. */
import { Navigate, useParams } from "react-router";

export default function ToCourse() {
  const { courseId } = useParams();
  return <Navigate to={`/formations/${courseId ?? ""}`} replace />;
}
