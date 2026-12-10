import React from "react";
import { Outlet } from "react-router";
import NavigationBar from "./NavigationBar";

export default function WorkspaceLayout() {
  return (
    <div className="workspace">
      <NavigationBar />
      <main className="content">
        <Outlet />
        <footer>
          Invoice Desk <span>React + server validation · synthetic data</span>
        </footer>
      </main>
    </div>
  );
}
