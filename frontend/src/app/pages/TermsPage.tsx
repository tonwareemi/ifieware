import { useEffect } from "react";
import LegalPage from "../components/LegalPage";
import { termsDocument } from "../data/legalContent";

export default function TermsPage() {
  useEffect(() => {
    document.title = "Terms of Service · ifieware";
  }, []);

  return <LegalPage document={termsDocument} />;
}
