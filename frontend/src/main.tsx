  import React from "react"
  import { createRoot } from "react-dom/client";
  import App from "./app/App.tsx";
  import Landing from "./app/landing.tsx"
  import {
  createBrowserRouter,
  RouterProvider,
} from "react-router-dom";
  import AuthForm from "./app/auth-form.tsx";
  import "./styles/index.css";


  const router = createBrowserRouter([
  {
    path: "/",
    element: <Landing/>,
  },
  {
    path : "/auth",
    element: <AuthForm/>
  },
  {
    path:"/dashboard",
    element: <App/>
  }
]);

  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
  );
  