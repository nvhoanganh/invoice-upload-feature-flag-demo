import React, { Fragment } from "react";
import { createLDReactProvider } from "@launchdarkly/react-sdk";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App";

const clientSideId = import.meta.env.VITE_LAUNCHDARKLY_CLIENT_SIDE_ID;
const LaunchDarklyProvider = clientSideId
  ? createLDReactProvider(clientSideId, { kind: "user", anonymous: true })
  : Fragment;

createRoot(document.getElementById("root")).render(
  <LaunchDarklyProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </LaunchDarklyProvider>,
);
