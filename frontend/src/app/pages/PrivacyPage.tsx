import { useEffect } from "react";
import LegalPage from "../components/LegalPage";
import { privacyDocument } from "../data/legalContent";

export default function PrivacyPage() {
  useEffect(() => {
    document.title = "Privacy Policy · ifieware";
  }, []);

  return <LegalPage document={privacyDocument} />;
}
