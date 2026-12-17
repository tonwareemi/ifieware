import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

// Legacy route handler: keeps old `?book=true&userId=...` links working by
// redirecting them to the new /book/:userId page.
export default function App() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (searchParams.get("book") === "true") {
      const userId = searchParams.get("userId") || "";
      const appt = searchParams.get("appt");
      navigate(`/book/${userId}${appt ? `?appt=${appt}` : ""}`, {
        replace: true,
      });
      return;
    }
    navigate("/dashboard", { replace: true });
  }, [navigate, searchParams]);

  return null;
}
