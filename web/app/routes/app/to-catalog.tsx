/** Ancien tableau de bord /app : le site épuré n'a qu'un catalogue, la progression est affichée sur chaque formation. */
import { Navigate } from "react-router";

export default function ToCatalog() {
  return <Navigate to="/formations" replace />;
}
