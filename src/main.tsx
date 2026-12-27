import "@fontsource-variable/overpass";
import "@fontsource-variable/overpass-mono";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { Fallback } from "./ui/Fallback.tsx";

// Each page loads on its own, so the landing page never waits for the 3D code.
const Landing = lazy(() => import("./pages/Landing.tsx"));
const Play = lazy(() => import("./pages/Play.tsx"));
const Merchant = lazy(() => import("./pages/Merchant.tsx"));
const Seller = lazy(() => import("./pages/Seller.tsx"));

const pages: Record<string, typeof Landing> = { "/play": Play, "/merchant": Merchant, "/seller": Seller };
const Page = pages[location.pathname.replace(/\/+$/, "")] ?? Landing;

// A tab from before an update asks for files that no longer exist. Loading the page
// again fetches the new ones; at most once a minute, so it can never go round in circles.
addEventListener("vite:preloadError", (event) => {
  const last = Number(sessionStorage.getItem("mampir.reloaded"));
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem("mampir.reloaded", String(Date.now()));
  event.preventDefault();
  location.reload();
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Fallback>
      <Suspense fallback={<p className="opening" role="status">Opening Ngalamverse</p>}>
        <Page />
      </Suspense>
    </Fallback>
  </StrictMode>,
);
