import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
// App owns demo sign-in state and closes its SDK client when the workspace unmounts.
createRoot(document.getElementById("root")).render(<App />);
